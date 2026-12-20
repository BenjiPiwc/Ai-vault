# Nutricia reminder prototype: build plan (fake data only)

Stack: Python 3 + openpyxl (Excel), Flask (local dashboard), requests (SMS API). Runs on Windows/Mac. Excel macro in VBA.

1. sample_data/ : Master.xlsx (25 fake patients, extra junk columns, Call/No call column), Mirror.xlsx (Name, Phone, Due date). Fake numbers use ACMA fictional range 0491 570 xxx.
2. macro/MirrorCallRows.bas : on save, copies only "Call" rows (Name, Phone, Due) into Mirror.xlsx, stamps last-updated. Plus paste-in steps. Tested by Ben in desktop Excel (can't run VBA in cloud).
3. config.json : lead days 3, message template (with Reply YES/NO line toggle), sender mode = dryrun | textmagic | existing, test phone.
4. sender.py : one send() interface. dryrun = logs only. textmagic = real API. existing = stub until provider known.
5. app.py dashboard (localhost only): due-in-3-days list, message previews, tick boxes, "Send approved", mirror last-updated warning, replies panel (Confirmed/Declined/No reply/Flagged), "simulate reply" button for demo.
6. log.xlsx : date, patient, phone, due date, message, status, approved by, reply, cycle time. Blocks double-send for same patient + due date.
7. Test: filter, 3-day window, dedupe, reply parsing (yes/y/no/other), screenshot of dashboard.
8. README: how to run in 3 steps.

Not in prototype: real patient data, real sends (except optionally 1 text to Ben's phone once he gives a TextMagic key), scheduling.
