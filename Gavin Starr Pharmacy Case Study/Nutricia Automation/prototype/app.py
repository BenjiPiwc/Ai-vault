"""Pharmacist review dashboard. Runs on this computer only (http://127.0.0.1:5050).

Start:  python app.py
"""
from __future__ import annotations

import secrets
import time
import uuid
from datetime import date, datetime

from flask import Flask, abort, flash, redirect, render_template, request, session, url_for

import core
import sender

app = Flask(__name__)
app.secret_key = secrets.token_hex(32)  # new each run; only protects forms on this machine


def _csrf() -> str:
    if "csrf" not in session:
        session["csrf"] = secrets.token_hex(16)
    return session["csrf"]


@app.before_request
def _check_csrf():
    if request.method == "POST" and request.form.get("csrf") != session.get("csrf"):
        abort(400, "Form expired. Reload the page.")


app.jinja_env.globals["csrf_token"] = _csrf


def _state():
    cfg = core.load_config()
    mirror_path, log_path = core.resolve(cfg["mirror_file"]), core.resolve(cfg["log_file"])
    patients, updated = core.read_mirror(mirror_path)
    log = core.read_log(log_path)
    return cfg, patients, updated, log, log_path


@app.get("/")
def dashboard():
    try:
        cfg, patients, updated, log, _ = _state()
    except Exception as e:  # missing file, bad config: show it rather than crash
        return render_template("error.html", error=str(e)), 500

    done = core.already_texted(log)
    stopped = core.opted_out(log)
    rows = []
    for p in core.due_soon(patients, cfg["lead_days"]):
        reason = p.problem
        if not reason and (p.phone, p.due.isoformat()) in done:
            reason = "Already texted for this due date"
        if not reason and p.phone in stopped:
            reason = "Opted out (replied STOP)"
        rows.append({"p": p, "msg": core.build_message(cfg, p), "blocked": reason})
    problems = [p for p in patients if p.problem and p not in [r["p"] for r in rows]]

    age_h = (datetime.now() - updated).total_seconds() / 3600 if updated else None
    today = date.today().isoformat()
    sent_today = [r for r in log if str(r["LoggedAt"]).startswith(today)]
    recent = sorted([r for r in log if r["Status"] in core.SENT_STATUSES],
                    key=lambda r: str(r["LoggedAt"]), reverse=True)[:30]
    return render_template(
        "dashboard.html", cfg=cfg, rows=rows, problems=problems, updated=updated,
        stale=age_h is None or age_h > cfg["stale_after_hours"], recent=recent,
        sent_today=len(sent_today), cycle_start=time.time(),
        follow_up=core.no_reply(log, cfg.get("follow_up_after_hours", 24)),
    )


@app.post("/send")
def send_approved():
    cfg, patients, _, log, log_path = _state()
    approver = request.form.get("approved_by", "").strip()[:40]
    chosen = set(request.form.getlist("pick"))
    if not approver:
        flash("Enter the pharmacist's initials before sending.", "err")
        return redirect(url_for("dashboard"))
    if not chosen:
        flash("Nothing ticked, so nothing was sent.", "err")
        return redirect(url_for("dashboard"))
    try:
        cycle_secs = max(0, round(time.time() - float(request.form.get("cycle_start", time.time()))))
        if cycle_secs > 4 * 3600:  # page left open for hours: not a real review time
            cycle_secs = ""
    except ValueError:
        cycle_secs = ""

    # Re-check everything server-side: never trust the ticked list alone.
    done, stopped = core.already_texted(log), core.opted_out(log)
    by_key = {f"{p.row}": p for p in core.due_soon(patients, cfg["lead_days"])}
    cycle_id, now = uuid.uuid4().hex[:8], datetime.now().strftime("%Y-%m-%d %H:%M")
    entries, ok, failed = [], 0, 0
    for key in chosen:
        p = by_key.get(key)
        if not p or p.problem or (p.phone, p.due.isoformat()) in done or p.phone in stopped:
            continue
        done.add((p.phone, p.due.isoformat()))
        msg = core.build_message(cfg, p)
        try:
            status, mid = sender.send(cfg, p.phone, msg)
            ok += 1
        except sender.SendError as e:
            status, mid = "failed", str(e)[:200]
            failed += 1
        entries.append({"LoggedAt": now, "CycleID": cycle_id, "Name": p.name, "Phone": p.phone,
                        "DueDate": p.due.isoformat(), "Message": msg, "Status": status,
                        "ProviderMessageID": mid, "ApprovedBy": approver, "CycleSeconds": cycle_secs})
    try:
        core.append_log(log_path, entries)
    except PermissionError as e:
        flash(f"{e} WARNING: {ok} texts went out but weren't logged.", "err")
        return redirect(url_for("dashboard"))
    label = "simulated (dry run, nothing actually sent)" if cfg["sender_mode"] == "dryrun" else "sent"
    flash(f"{ok} {label}, {failed} failed. Review took {cycle_secs}s.", "ok" if not failed else "err")
    return redirect(url_for("dashboard"))


@app.post("/simulate-reply")
def simulate_reply():
    cfg = core.load_config()
    phone, text = request.form.get("phone", ""), request.form.get("text", "").strip()[:300]
    if not text:
        flash("Type a reply to simulate.", "err")
    elif core.record_reply(core.resolve(cfg["log_file"]), phone, text):
        flash(f"Fake reply recorded: {core.classify_reply(text)}.", "ok")
    else:
        flash("No sent text found for that number.", "err")
    return redirect(url_for("dashboard") + "#replies")


@app.post("/check-replies")
def check_replies():
    cfg = core.load_config()
    try:
        replies = sender.fetch_replies(cfg)
    except sender.SendError as e:
        flash(str(e), "err")
        return redirect(url_for("dashboard") + "#replies")
    log_path, n = core.resolve(cfg["log_file"]), 0
    for r in replies:
        phone = None if cfg.get("test_mode", True) else r["phone"]  # test mode: all replies come from test phone
        if core.record_reply(log_path, phone, r["text"], only_if_empty=True):
            n += 1
    flash(f"{n} new replies matched." if cfg["sender_mode"] == "textmagic"
          else "Reply checking only works in textmagic mode. Use 'Fake reply' for the demo.", "ok")
    return redirect(url_for("dashboard") + "#replies")


@app.post("/pretend-day")
def pretend_day():
    cfg = core.load_config()
    if cfg["sender_mode"] != "dryrun":
        abort(403)
    core.age_unreplied(core.resolve(cfg["log_file"]), cfg.get("follow_up_after_hours", 24) + 1)
    flash("Demo: unanswered texts now look a day old.", "ok")
    return redirect(url_for("dashboard") + "#followup")


@app.post("/reset-demo")
def reset_demo():
    cfg = core.load_config()
    if cfg["sender_mode"] != "dryrun":
        abort(403)
    p = core.resolve(cfg["log_file"])
    if p.exists():
        p.unlink()
    flash("Demo log cleared.", "ok")
    return redirect(url_for("dashboard"))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
