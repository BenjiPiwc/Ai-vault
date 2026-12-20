"""One send() interface, three modes.

dryrun    : nothing leaves the computer. Default.
textmagic : real SMS through the TextMagic REST API v2. Needs env vars
            TEXTMAGIC_USERNAME and TEXTMAGIC_API_KEY. Never put keys in config.json.
existing  : placeholder for the pharmacy's current SMS provider, once we know who it is.

test_mode (config) sends every real text to test_phone instead of the patient.
"""
from __future__ import annotations

import os
import uuid

import requests

TM_BASE = "https://rest.textmagic.com/api/v2"
TIMEOUT = 15


class SendError(Exception):
    pass


def _tm_headers() -> dict:
    user, key = os.environ.get("TEXTMAGIC_USERNAME"), os.environ.get("TEXTMAGIC_API_KEY")
    if not user or not key:
        raise SendError("Set TEXTMAGIC_USERNAME and TEXTMAGIC_API_KEY environment variables first.")
    return {"X-TM-Username": user, "X-TM-Key": key}


def destination(cfg: dict, patient_phone: str) -> str:
    if cfg["sender_mode"] != "dryrun" and cfg.get("test_mode", True):
        if not cfg.get("test_phone"):
            raise SendError("test_mode is on but test_phone is empty in config.json.")
        from core import normalise_phone
        tp = normalise_phone(cfg["test_phone"])
        if not tp:
            raise SendError("test_phone in config.json isn't a valid AU mobile.")
        return tp
    return patient_phone


def send(cfg: dict, phone: str, text: str) -> tuple[str, str]:
    """Returns (status, provider_message_id). status is 'dryrun' or 'sent'. Raises SendError on failure."""
    mode = cfg["sender_mode"]
    if mode == "dryrun":
        return "dryrun", f"dry-{uuid.uuid4().hex[:8]}"
    to = destination(cfg, phone)
    if mode == "textmagic":
        try:
            r = requests.post(
                f"{TM_BASE}/messages",
                headers=_tm_headers(),
                data={"text": text, "phones": to.lstrip("+")},
                timeout=TIMEOUT,
            )
        except requests.RequestException as e:
            raise SendError(f"Network error: {e}") from e
        if r.status_code not in (200, 201):
            raise SendError(f"TextMagic {r.status_code}: {r.text[:200]}")
        body = r.json()
        return "sent", str(body.get("messageId") or body.get("id") or "")
    if mode == "existing":
        raise SendError("Existing-number provider not connected yet. Use dryrun or textmagic.")
    raise SendError(f"Unknown sender_mode {mode}")


def fetch_replies(cfg: dict) -> list[dict]:
    """Inbound replies as [{'phone': '+614...', 'text': '...', 'time': '...'}]. Only textmagic supports this."""
    if cfg["sender_mode"] != "textmagic":
        return []
    try:
        r = requests.get(f"{TM_BASE}/replies", headers=_tm_headers(), params={"limit": 100}, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise SendError(f"Network error: {e}") from e
    if r.status_code != 200:
        raise SendError(f"TextMagic {r.status_code}: {r.text[:200]}")
    out = []
    for item in r.json().get("resources", []):
        sender = str(item.get("sender", ""))
        out.append({
            "phone": sender if sender.startswith("+") else "+" + sender,
            "text": item.get("text", ""),
            "time": item.get("messageTime", ""),
            "id": str(item.get("id", "")),
        })
    return out
