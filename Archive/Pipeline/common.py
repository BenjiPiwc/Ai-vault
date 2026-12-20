"""Shared helpers for the lead pipeline. Standard library only, Python 3.9+."""
import csv
import json
import re
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
LEADS_CSV = DATA / "leads.csv"
RESEARCH_DIR = DATA / "research"
NOTES_DIR = HERE / "Leads"
DO_NOT_CONTACT = DATA / "do_not_contact.csv"

LEAD_FIELDS = [
    "place_id", "name", "address", "suburb", "phone", "website",
    "rating", "review_count", "group", "search_term", "stage", "email", "note",
]

USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"


def load_config():
    with open(HERE / "config.json", encoding="utf-8") as f:
        return json.load(f)


def load_keys():
    """Read KEY=value lines from keys.env (kept out of anything you share)."""
    keys = {}
    path = HERE / "keys.env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                keys[k.strip()] = v.strip().strip('"').strip("'")
    return keys


def read_leads():
    if not LEADS_CSV.exists():
        return []
    with open(LEADS_CSV, newline="", encoding="utf-8") as f:
        return [{k: row.get(k, "") for k in LEAD_FIELDS} for row in csv.DictReader(f)]


def write_leads(leads):
    DATA.mkdir(exist_ok=True)
    tmp = LEADS_CSV.with_suffix(".tmp")
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=LEAD_FIELDS)
        w.writeheader()
        for lead in leads:
            w.writerow({k: lead.get(k, "") for k in LEAD_FIELDS})
    tmp.replace(LEADS_CSV)


def read_do_not_contact():
    """Emails and domains that asked not to be contacted. One per line, column 'email'."""
    blocked = set()
    if DO_NOT_CONTACT.exists():
        with open(DO_NOT_CONTACT, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                value = (row.get("email") or "").strip().lower()
                if value:
                    blocked.add(value)
    return blocked


def is_blocked(email, blocked):
    email = email.lower()
    domain = email.split("@")[-1]
    return email in blocked or domain in blocked or ("@" + domain) in blocked


def http_request(url, data=None, headers=None, timeout=20, method=None):
    """Return (status, text). Never raises for HTTP errors or timeouts."""
    hdrs = {"User-Agent": USER_AGENT, "Accept-Language": "en-AU,en;q=0.9"}
    hdrs.update(headers or {})
    body = None
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=body, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ssl.create_default_context()) as resp:
            raw = resp.read(2_000_000)
            charset = resp.headers.get_content_charset() or "utf-8"
            return resp.status, raw.decode(charset, errors="replace")
    except urllib.error.HTTPError as e:
        try:
            return e.code, e.read().decode("utf-8", errors="replace")
        except Exception:
            return e.code, ""
    except Exception as e:  # DNS failure, timeout, bad certificate, etc.
        return 0, str(e)


def slugify(text):
    text = re.sub(r"[^\w\s-]", "", text).strip()
    return re.sub(r"\s+", " ", text)[:80] or "lead"


def polite_pause(seconds=1.0):
    time.sleep(seconds)
