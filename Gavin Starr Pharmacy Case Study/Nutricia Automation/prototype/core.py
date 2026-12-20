"""Core logic: read the mirror sheet, work out who is due, build messages, keep the log.

No patient data is ever sent anywhere except the SMS provider, and only after
pharmacist approval in the dashboard.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook, load_workbook

BASE = Path(__file__).resolve().parent

LOG_HEADERS = [
    "LoggedAt", "CycleID", "Name", "Phone", "DueDate", "Message", "Status",
    "ProviderMessageID", "ApprovedBy", "Reply", "ReplyStatus", "ReplyAt", "CycleSeconds",
]
SENT_STATUSES = {"sent", "dryrun"}


def load_config(path: Path | None = None) -> dict:
    with open(path or BASE / "config.json", encoding="utf-8") as f:
        cfg = json.load(f)
    if cfg.get("sender_mode") not in {"dryrun", "textmagic", "existing"}:
        raise ValueError("sender_mode must be dryrun, textmagic or existing")
    return cfg


def resolve(cfg_path: str) -> Path:
    p = Path(cfg_path)
    return p if p.is_absolute() else BASE / p


# ---------- phone + dates ----------

def normalise_phone(raw) -> str | None:
    """Australian mobile -> E.164 (+614XXXXXXXX). Returns None if not a valid AU mobile."""
    if raw is None:
        return None
    digits = re.sub(r"\D", "", str(raw))
    if digits.startswith("61") and len(digits) == 11:
        digits = "0" + digits[2:]
    if len(digits) == 9 and digits.startswith("4"):  # Excel dropped the leading 0
        digits = "0" + digits
    if len(digits) == 10 and digits.startswith("04"):
        return "+61" + digits[1:]
    return None


def parse_date(raw) -> date | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, datetime):
        return raw.date()
    if isinstance(raw, date):
        return raw
    s = str(raw).strip()
    for fmt in ("%d/%m/%Y", "%d/%m/%y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


# ---------- mirror ----------

@dataclass
class Patient:
    row: int
    name: str
    phone_raw: str
    phone: str | None
    due: date | None

    @property
    def first_name(self) -> str:
        return self.name.split()[0] if self.name else ""

    @property
    def problem(self) -> str | None:
        if not self.name:
            return "Missing name"
        if self.phone is None:
            return f"Bad phone number: {self.phone_raw or '(blank)'}"
        if self.due is None:
            return "Missing or unreadable due date"
        return None


def read_mirror(path: Path) -> tuple[list[Patient], datetime | None]:
    """Mirror.xlsx: sheet 'Mirror' (Name, Phone, DueDate from row 2), sheet 'Info' B1 = last updated."""
    if not path.exists():
        raise FileNotFoundError(f"Mirror file not found: {path}")
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        ws = wb["Mirror"]
        patients = []
        for i, row in enumerate(ws.iter_rows(min_row=2, max_col=3, values_only=True), start=2):
            name, phone, due = (list(row) + [None, None, None])[:3]
            if name is None and phone is None and due is None:
                continue
            name = str(name).strip() if name else ""
            phone_raw = "" if phone is None else str(phone).strip()
            patients.append(Patient(i, name, phone_raw, normalise_phone(phone), parse_date(due)))
        updated = None
        if "Info" in wb.sheetnames:
            v = wb["Info"]["B1"].value
            updated = v if isinstance(v, datetime) else None
    finally:
        wb.close()
    if updated is None:
        updated = datetime.fromtimestamp(path.stat().st_mtime)
    return patients, updated


def due_soon(patients: list[Patient], lead_days: int, today: date | None = None) -> list[Patient]:
    """Everyone due from today up to today + lead_days (inclusive), soonest first."""
    today = today or date.today()
    end = today + timedelta(days=lead_days)
    hits = [p for p in patients if p.due and today <= p.due <= end]
    return sorted(hits, key=lambda p: (p.due, p.name))


def build_message(cfg: dict, p: Patient) -> str:
    msg = cfg["message_template"].format(
        first_name=p.first_name,
        pharmacy=cfg["pharmacy_name"],
        due_date=p.due.strftime("%a %d %b") if p.due else "",
    )
    if cfg.get("ask_yes_no"):
        msg += cfg.get("yes_no_line", "")
    return msg


# ---------- replies ----------

YES = {"yes", "y", "yep", "yeah", "yea", "ok", "okay", "please", "confirm", "confirmed"}
NO = {"no", "n", "nope", "nah", "cancel"}
OPT_OUT = {"stop", "unsubscribe", "optout"}


def classify_reply(text: str) -> str:
    """Confirmed / Declined / Opt-out / Flagged. Anything not a clear yes or no goes to staff."""
    words = re.findall(r"[a-z]+", (text or "").lower())
    if not words:
        return "Flagged"
    if any(w in OPT_OUT for w in words):
        return "Opt-out"  # Spam Act: must stop texting them. Staff must update the main sheet.
    has_yes = any(w in YES for w in words)
    has_no = any(w in NO for w in words)
    if len(words) <= 3 and has_yes != has_no:
        return "Confirmed" if has_yes else "Declined"
    return "Flagged"


# ---------- log ----------

def _open_log(path: Path):
    if path.exists():
        wb = load_workbook(path)
        return wb, wb["Log"]
    wb = Workbook()
    ws = wb.active
    ws.title = "Log"
    ws.append(LOG_HEADERS)
    return wb, ws


def _save(wb, path: Path):
    try:
        wb.save(path)
    except PermissionError as e:
        raise PermissionError(f"Can't write the log. Is {path.name} open in Excel? Close it and try again.") from e


def read_log(path: Path) -> list[dict]:
    if not path.exists():
        return []
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = list(wb["Log"].iter_rows(min_row=2, values_only=True))
    finally:
        wb.close()
    return [dict(zip(LOG_HEADERS, r), _row=i) for i, r in enumerate(rows, start=2) if any(r)]


def already_texted(log: list[dict]) -> set[tuple[str, str]]:
    """(phone, due date) pairs that were already sent, so nobody gets a second text for the same supply."""
    return {(r["Phone"], str(r["DueDate"])) for r in log if r["Status"] in SENT_STATUSES}


def append_log(path: Path, entries: list[dict]):
    wb, ws = _open_log(path)
    for e in entries:
        ws.append([e.get(h, "") for h in LOG_HEADERS])
    _save(wb, path)


def opted_out(log: list[dict]) -> set[str]:
    return {r["Phone"] for r in log if r.get("ReplyStatus") == "Opt-out"}


def record_reply(path: Path, phone: str | None, text: str, when: datetime | None = None,
                 only_if_empty: bool = False) -> dict | None:
    """Attach a reply to the most recent sent row for that phone (phone=None: most recent sent row,
    used in test mode where every text went to the test phone). Returns the updated row or None."""
    if not path.exists():
        return None
    wb, ws = _open_log(path)
    col = {h: i + 1 for i, h in enumerate(LOG_HEADERS)}
    target = None
    for r in range(ws.max_row, 1, -1):
        if (phone is None or ws.cell(r, col["Phone"]).value == phone) and ws.cell(r, col["Status"]).value in SENT_STATUSES:
            target = r
            break
    if target is None or (only_if_empty and ws.cell(target, col["ReplyStatus"]).value):
        wb.close()
        return None
    status = classify_reply(text)
    ws.cell(target, col["Reply"]).value = text
    ws.cell(target, col["ReplyStatus"]).value = status
    ws.cell(target, col["ReplyAt"]).value = (when or datetime.now()).strftime("%Y-%m-%d %H:%M")
    _save(wb, path)
    return {"row": target, "status": status}


def _parse_logged(value) -> datetime | None:
    if isinstance(value, datetime):
        return value
    try:
        return datetime.strptime(str(value), "%Y-%m-%d %H:%M")
    except ValueError:
        return None


def no_reply(log: list[dict], hours: float, now: datetime | None = None) -> list[dict]:
    """Sent texts with no reply after `hours`, oldest first. Only the latest text per phone counts,
    and anyone who has replied to any later text is left out."""
    now = now or datetime.now()
    latest: dict[str, dict] = {}
    for r in log:
        if r["Status"] in SENT_STATUSES:
            latest[r["Phone"]] = r  # log is in send order, so the last one wins
    out = []
    for r in latest.values():
        sent = _parse_logged(r["LoggedAt"])
        if r.get("ReplyStatus") or sent is None:
            continue
        waited = (now - sent).total_seconds() / 3600
        if waited >= hours:
            out.append({**r, "HoursWaiting": int(waited)})
    return sorted(out, key=lambda r: -r["HoursWaiting"])


def age_unreplied(path: Path, hours: float):
    """DEMO ONLY: push unreplied sends back in time so the follow-up list can be shown today."""
    if not path.exists():
        return
    wb, ws = _open_log(path)
    col = {h: i + 1 for i, h in enumerate(LOG_HEADERS)}
    for r in range(2, ws.max_row + 1):
        sent = _parse_logged(ws.cell(r, col["LoggedAt"]).value)
        if sent and not ws.cell(r, col["ReplyStatus"]).value and ws.cell(r, col["Status"]).value in SENT_STATUSES:
            ws.cell(r, col["LoggedAt"]).value = (sent - timedelta(hours=hours)).strftime("%Y-%m-%d %H:%M")
    _save(wb, path)
