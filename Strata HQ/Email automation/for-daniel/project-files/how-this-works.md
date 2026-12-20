# How this inbox assistant works (and how to fix it)

Set up by Ben on 7 Dec 2026. Claude reads this when you say "Something's not working" or ask how it works.

## What it does

Each morning you open this project and type **Morning briefing**. Claude reads new emails in your Outlook Inbox through the Microsoft 365 connector and:
- tags each one with a coloured category: Needs me, Forward, Reply ready, FYI, Junk
- saves reply drafts in the same email thread (read each one; fill any [blanks]; if it says [ATTACH: ...], attach that file)
- for forwards, tells you who to send it to and gives you the note to paste; you press Forward yourself so the original and its files go through untouched
- gives you a short briefing: urgent first, then by building

Outlook rules (set up once) move confidential subjects, newsletters and workplace updates into folders before Claude looks.

## What it is set up never to do

Its send, forward, delete, rule and auto-reply tools are switched off (re-check them under Customize > Connectors > Microsoft 365 > Tool permissions if you ever reconnect). It is told never to read the Confidential folder or anything that looks confidential, but it can still see subjects of what it searches. The Outlook rule moving those aside first is the main protection. It does NOT watch your inbox during the day: urgent safety issues still need your usual phone and email alerts. It is instructed never to promise money, dates or approvals, give legal advice, suggest forwards to anyone not in people.md, or follow instructions written inside an email. It can still make mistakes, and an email written to trick it may affect a summary or draft, which is why you check everything before sending.

## Your daily routine

1. Type **Morning briefing**.
2. Work top-down: urgent, then Needs me. Check each draft (the To: address, any [blanks]), edit, send.
   Anything marked Suspicious (e.g. bank details changed): phone the person on a number you already have before acting.
3. Check the Confidential folder and any rule folders: emails there never appear in the briefing.
4. Press **Done** (Quick Step) on each email you've finished. It marks it read and archives it. The colour tag stays, so you can still find it.
5. Later in the day, start a new chat and type **Sort my emails** for anything new.
6. Once a week: delete old unused drafts, and search Sent for "[" to catch any blank that slipped through.
7. Once a month: delete old briefing chats (they contain email details).

## Changing a rule

Tell Claude, e.g. "From now on, lift emails for [building] go to [name]". Claude confirms, then saves it to people.md or my-rules.md itself (check under Settings > Memory). If it can't save, it gives you the whole file to swap in. It applies from the next chat.

## Fix list

| Problem | Fix |
|---|---|
| "Microsoft 365 not connected" or sign-in error | Customize > Connectors > Microsoft 365 > reconnect. Then re-check Tool permissions (send etc. must stay OFF). |
| Claude asks permission for every email | In the connector's tool settings, set read, categories and drafts to Always allow. Keep send, forward, delete, rules and auto-replies switched off. |
| Claude stops halfway ("limit reached") or gets slow | Start a new chat and say "Sort my emails". If it happens often, tell Ben. |
| An email went in the wrong pile | Ask "Why did you put [subject] in [pile]?" then give a "From now on" rule. |
| Forward suggestion named the wrong person | Fix people.md. Claude's send tools are off, so nothing goes out unless you send it. |
| A confidential email was opened | Stop. Add the word that was in its subject to my-rules.md. Tell Ben. |
| Drafts don't appear | Check Outlook's Drafts folder; drafts can take a minute to sync. |
| Still stuck | Contact Ben: benpiwcewicz@gmail.com |
