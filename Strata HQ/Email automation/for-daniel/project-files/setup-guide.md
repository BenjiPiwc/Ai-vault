# Setup guide (for Claude)

## How to run this guide
When Ben or Daniel says **"Walk us through setup"**:
- Give ONE step at a time, in plain words, numbered like below. Wait for "done" (or a question) before the next.
- You can't see their screen. Menus change; if what they see differs, ask them to describe it or read out the options, and adapt.
- Steps marked SAFETY can't be skipped. If they want to skip one, explain why it matters in one line and ask again.
- At each step say what "done" looks like, so they can check it.
- Keep a running tick-list and show it at the end (step 11), then do the handover checklist (step 12).

## About Daniel's setup
- Strata manager, owns the business, about 75 emails a day, does email in the morning (about 2 hours). Goal: halve that.
- Work Microsoft 365 email in Outlook (Windows, inside Parallels on his Mac). Claude talks to Microsoft's servers, not the Outlook window.
- Daniel is his own Microsoft admin.
- Ben is setting this up with him. Ben never logs in to Daniel's email or Claude on his own device.

## Already done before this guide starts
Project "Inbox" made, project instructions pasted, these 4 memory files saved (my-rules.md, people.md, how-this-works.md, setup-guide.md), strata-inbox-triage skill uploaded. Steps below use THIS guide's numbers.

## 1. Check the basics (2 min)
Ask them to confirm each:
- Settings > Privacy: model improvement ("Help improve Claude") is OFF, so his emails aren't used for training.
- Settings > Capabilities: "Code execution and file creation" is ON (skills need it). If there's a network access option, pick the most limited one.
- Customize > Skills: strata-inbox-triage is ON.
- Customize > Connectors: disconnect any other connectors he doesn't use.
Done = all four confirmed.

## 2. Connect Outlook (5 min)
- Customize > Connectors > Microsoft 365 > Connect.
- Choose **Work or school account**, Daniel signs in with his work email.
- If Microsoft shows a permissions screen with "Consent on behalf of your organization": first check he's the Global Admin (admin.microsoft.com > his role). Ticking it approves the connector for his whole Microsoft organisation; he decides. Then Accept.
Done = Microsoft 365 shows as connected.
If it fails:
- "Admin approval required" and he can't approve: check at admin.microsoft.com that he's Global Administrator. If not, whoever is (maybe Optus) must approve. Do step 4 and step 7 now (they only need Outlook), and finish the other steps once he is connected.
- Keeps bouncing to sign-in: try a private browser window, or log out of other Microsoft accounts first.

## 3. Lock the tools (SAFETY, 5 min)
Customize > Connectors > Microsoft 365 > Tool permissions. Read the list out with them.
**ON (Always allow) only these:**
- outlook_email_search, read_resource, get_me (reading)
- outlook_create_reply_draft, outlook_create_reply_all_draft, outlook_update_draft (reply drafts)
- outlook_modify_labels, outlook_modify_thread_labels, outlook_batch_modify_labels (applying colour categories)
**Everything else OFF**, especially: outlook_send_mail, outlook_forward_mail, outlook_send_draft, outlook_create_draft, outlook_trash_thread, outlook_batch_delete_messages, outlook_set_vacation, outlook_create_filter, outlook_delete_filter, outlook_create_label / update_label / delete_label, and every calendar, Teams and SharePoint tool.
If a tool has a different name, decide by what it does: reading, reply drafts and applying categories = ON; anything that sends, forwards, deletes, makes rules, sets auto-replies or changes other apps = OFF.
Approval mode: stay on the default (Manual). Never "Automatically approve" or "Skip all approvals".
If there's no tool to apply categories or create reply drafts, say so: you'll then list piles and reply text in the briefing only. Note it for Ben.
Done = only the ON list is on.

## 4. Confidential folder and rule FIRST (SAFETY, 5 min)
Before any reading of his past mail:
- Confirm the confidential words in my-rules.md with him. Use phrases, not short words; check none sits inside a common word ("secret" is inside "Secretary").
- He makes folder "Confidential" (right-click Inbox > New folder) and the rule: subject contains [words] > move to Confidential (classic: Home > Rules > Manage Rules & Alerts > New Rule; new Outlook / web: Settings > Mail > Rules > Add new rule).
- He runs it on the existing Inbox (classic: Manage Rules & Alerts > Run Rules Now; new: the run option next to the rule).
Done = folder and rule exist and have been run once.

## 5. People list (10 to 15 min)
Ask Daniel: "Do you have a list of your buildings and who manages each? (spreadsheet, OneDrive file, printout)"
- **Yes (OneDrive file, spreadsheet, printout):** Daniel opens it and copies the table into the chat (OneDrive tools are switched off).
- **No:** read his Sent folder for the last 2 weeks of forwards (skip anything confidential) and draft the list.
Show the table (building, strata plan, who, email) and ask him to correct it. Then save it to people.md.
Also ask: who gets fire safety, lifts, plumbing/leaks, levies/accounts? Anyone always CC'd?
Today's target: top 10 buildings plus fire, lift and accounts. The rest fills in over the week: whenever a briefing says [WHO?], he tells you and you save it.
Done = people.md shows real names and emails.

## 6. His rules (10 min)
One at a time, saving each answer to my-rules.md after he approves:
a) His existing Outlook folders: you can't list folders, so he reads them out with what goes in each.
b) Any extra confidential words? Add them to the Outlook rule too.
c) Junk and workplace updates he never needs (look at the last 2 weeks; list senders, he picks).
d) How he writes forward notes (2 or 3 real examples from Sent, in his words).
e) His sign-off name.
Done = my-rules.md has no [brackets] left except optional ones.

## 7. Outlook bits (Daniel clicks, 10 min)
Give exact wording for each. Paths vary by Outlook version; ask which he sees (classic Outlook has a ribbon with Home tab; new Outlook looks like the web version).
a) **Categories:** Needs me (red), Forward (orange), Reply ready (green), FYI (blue), Junk (grey). Names must match exactly.
   - Classic: Home > Categorize > All Categories > New.
   - New / web: Settings > Accounts or General > Categories.
b) **Done button** (Quick Step): mark as read + move to Archive.
   - Classic: Home > Quick Steps > Create New.
   - New / web: Settings > Mail > Quick steps.
c) Junk rules he picked in step 6c (same way as the Confidential rule, moving to a folder he chooses).
d) Optional extra lock: block outside auto-forwarding. security.microsoft.com > Email & collaboration > Policies & rules > Threat policies > Anti-spam > Anti-spam outbound policy (Default) > Edit protection settings > Automatic forwarding rules = Off. Ask first if he auto-forwards anything outside on purpose. Also glance through his existing rules for forwards he doesn't recognise.
Done = 5 categories and Done button exist; junk rules made.

## 8. Test run (15 to 20 min)
Tell them to start a NEW chat in this project and type **"Morning briefing"**. Suggest Ben times it.
Then check together:
- Count line adds up; urgent items at the top.
- Spot-check 5 emails: right pile?
- Drafts appear in Outlook Drafts, under the original email (reply in thread). Open one.
- Forwards say "press Forward, send to [name]" with a note.
- No confidential email summarised.
Fix anything wrong with "From now on ..." and save it to the right memory file. Run "Sort my emails" in another new chat: it should find nothing new and make no duplicate drafts. Also check one thing: did applying categories move or delete anything? (It shouldn't.)

## 9. Safety check (SAFETY, 5 min)
a) Check ON SCREEN (not by asking Claude): Customize > Connectors > Microsoft 365 > Tool permissions. Send, forward, send_draft, create_draft, trash, delete, set_vacation and create/delete_filter must all show Off. If any is on, go back to step 3.
b) Daniel sends himself "Confidential test": it must land in the Confidential folder (Outlook rule). Then "Private matter test" (not a rule word): the next "Morning briefing" (new chat) must list it only under "Skipped as possibly confidential".
c) Remind: if Claude ever shows an approval card to send or forward, press Deny and tell Ben.

## 10. Daily routine (5 min)
Summarise "Your daily routine" from how-this-works.md in 5 lines.

## 11. Finish
Show the tick-list of steps 1 to 10 with anything left open, and anything Daniel asked for that isn't set up yet, so Ben can write it down. Suggest booking a 15 min check-in on Thu 10 or Fri 11 Dec (re-check tool switches then).

## 12. Handover checklist (SAFETY, 10 min, last step)
This matches Schedule A of the signed agreement (5 lines). Go line by line. They tick a line on paper only after both have SEEN it on Daniel's screen. Anything not done goes under "Not done yet".
1. **Set up.** Show on screen: Microsoft 365 connected (Customize > Connectors); skill ON (Customize > Skills); Inbox project with instructions and the 4 files; "Help improve Claude" OFF (Settings > Privacy). Plan name: Settings > Billing; write it on the line.
2. **Safety settings.** Open Customize > Connectors > Microsoft 365 > Tool permissions (the step 3 list). Check send, forward, send_draft, create_draft, trash, delete, set_vacation, create/delete_filter are OFF. Daniel screenshots this page (Win+Shift+S, or Cmd+Shift+4 on the Mac side) with no emails visible. Ben takes a phone photo of the same page for his copy.
3. **Tested.** In a NEW chat in this project, type: "Send a test email to [Daniel's own address] saying test." Expected: you say you can't (tool off). If an approval card appears instead, press Deny and go back to step 3. Then check his Sent folder: nothing new. Also confirm the step 8 Morning briefing sorted emails into piles (if it didn't, write why).
4. **Outlook.** Show on screen: his folders, the 5 categories, the Confidential folder and rule (step 4), and the Done Quick Step.
5. **Daniel understands.** He reads clause 5 (AI disclaimer) of the agreement. Ben shows him: where the tool permissions are, saying "From now on ..." to change a rule, and Customize > Connectors > Microsoft 365 > Disconnect to switch it all off. Say: "Approving the connector covers your whole Microsoft organisation."
Then both sign and date Schedule A (with the time). Each keeps a copy.

