# Nutricia reminders prototype (FAKE DATA ONLY)

Every name is invented. Every number is in ACMA's range reserved for fiction (0491 570 xxx to 0491 579 xxx). Nothing is texted: `sender_mode` is `dryrun`.

## Run the demo (3 steps)
1. Install Python 3.10 or newer (python.org). On Windows, tick "Add Python to PATH".
2. Double-click `start.bat` (Windows) or `start-mac.command` (Mac). This makes fresh fake data dated from today.
3. The dashboard opens at http://127.0.0.1:5050. Type initials, press **Send approved**, then add fake replies in section 2.

## What's in the folder
| File | Job |
|---|---|
| `sample_data/Master.xlsx` | Fake main sheet: extra columns plus a Call / No call column |
| `sample_data/Mirror.xlsx` | Second sheet: only the Call rows (Name, Phone, DueDate) |
| `sample_data/log.xlsx` | Every send and reply, plus review time. Made on first send |
| `macro/` | The Excel macro that fills the second sheet on save (see below) |
| `config.json` | Lead days (3), message wording, yes/no line, sender mode |
| `app.py`, `core.py`, `sender.py` | Dashboard, rules, SMS sending |

## Test the Excel macro (desktop Excel only)
1. Open `sample_data/Master.xlsx` and **Save As** an Excel Macro-Enabled Workbook (`Master.xlsm`) in the same folder.
2. Press Alt+F11 (Mac: Tools > Macro > Visual Basic Editor). Choose File > Import File and pick `macro/MirrorCallRows.bas`.
3. Double-click **ThisWorkbook** on the left and paste in the contents of `macro/ThisWorkbook.txt`.
4. Save. `Mirror.xlsx` now holds only the Call rows. Change someone to "No call", save again, and they disappear from the mirror.
5. On the real file, change the column numbers at the top of the macro to match the real sheet.

## Sender modes (config.json)
- `dryrun`: default. Nothing leaves the computer.
- `textmagic`: real SMS. Set the environment variables `TEXTMAGIC_USERNAME` and `TEXTMAGIC_API_KEY` (never put them in the config file). While `test_mode` is true, every text goes to `test_phone`.
- `existing`: placeholder for the pharmacy's current SMS number. It's wired up once we know the provider.

## Safety rules built in
- The pharmacist must tick each person and enter initials. Nothing sends automatically.
- The same patient can't be texted twice for the same due date.
- A STOP reply marks the patient as opted out, and they're blocked from then on. Staff should also set them to "No call".
- Landlines, bad numbers and missing dates are held back and listed under "Needs fixing".
- If the second sheet is more than 24 hours old, the dashboard warns you.
- The dashboard only runs on this computer (127.0.0.1). It's not on the internet.
- AI never touches patient data. This is a plain script.

## Not tested yet
- The Excel macro (it needs desktop Excel; check it with the steps above).
- TextMagic live sending and replies (written to their API v2 docs, but no account yet).
