"""Creates FAKE sample data: a main sheet like the pharmacy's and the second (mirror) sheet.

Names are invented. Phone numbers are from ACMA's range reserved for fiction
(0491 570 xxx-0491 579 xxx), so no real person can ever be texted.
Due dates are relative to today so the demo always has people due.

Also contains sync_mirror(), the Python twin of the Excel macro, so the demo
works without Excel. On the real file the macro does this job.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

BASE = Path(__file__).resolve().parent
OUT = BASE / "sample_data"

# Same column positions the macro uses (1-based). Change both together.
COL_NAME, COL_PHONE, COL_DUE, COL_CALL = 2, 4, 10, 11

HEADERS = ["Patient ID", "Name", "DOB", "Phone", "Address", "Product", "Qty",
           "Script No", "Prescriber", "Due Date", "Call Status", "Notes"]

# name, phone, due offset in days (None = blank), call status, note
PEOPLE = [
    ("Ava Thompson", "0491 570 006", 1, "Call", ""),
    ("Liam Nguyen", "0491 570 156", 2, "Call", ""),
    ("Mia Patel", "0491 570 157", 3, "Call", ""),
    ("Noah Kowalski", "0491 570 158", 3, "No call", "Picks up weekly"),
    ("Isla Chen", "0491 570 159", 5, "Call", ""),
    ("Oliver Rossi", "0491 570 110", 0, "Call", "Due today"),
    ("Grace Murphy", "0491 570 313", 8, "Call", ""),
    ("Jack O'Brien", "0491 570 737", 2, "No call", "Carer collects"),
    ("Chloe Haddad", "0491 571 266", 3, "Call", ""),
    ("Henry Wilson", "0491 571 491", -2, "Call", "Overdue"),
    ("Zoe Martin", "0491 571 804", 1, "Call", ""),
    ("Leo Fernandes", "491572549", 2, "Call", "Phone missing leading 0"),
    ("Ruby Singh", "0491 572 665", 14, "Call", ""),
    ("Lucas Brown", "0491 572 983", 3, "No call", ""),
    ("Sophie Tran", "02 9555 0123", 1, "Call", "Landline, can't SMS"),
    ("William Ahmed", "0491 573 087", None, "Call", "Due date missing"),
    ("Ella Davies", "0491 574 118", 21, "No call", ""),
    ("James Lee", "0491 574 632", 2, "Call", ""),
    ("Amelia Clarke", "0491 575 254", 4, "Call", ""),
    ("Ethan Walker", "0491 575 789", 3, "Call", ""),
    ("Harper Scott", "0491 576 398", 6, "No call", ""),
    ("Mason Kelly", "0491 576 801", 0, "Call", ""),
    ("Lily Robinson", "0491 577 426", 10, "Call", ""),
    ("Alexander Green", "0491 577 644", 1, "No call", ""),
    ("Charlotte King", "0491 578 957", 2, "Call", ""),
]


def make_master(path: Path, today: date):
    wb = Workbook()
    ws = wb.active
    ws.title = "Patients"
    ws.append(HEADERS)
    for c in ws[1]:
        c.font = Font(bold=True)
    for i, (name, phone, off, call, note) in enumerate(PEOPLE, start=1):
        due = today + timedelta(days=off) if off is not None else None
        ws.append([f"P{1000 + i}", name, date(1950 + i, (i % 12) + 1, (i % 27) + 1), phone,
                   f"{i} Sample St, Sydney NSW", "Nutricia (sample)", (i % 4) + 1,
                   f"S{50000 + i}", "Dr Example", due, call, note])
        if due:
            ws.cell(ws.max_row, COL_DUE).number_format = "dd/mm/yyyy"
        ws.cell(ws.max_row, 3).number_format = "dd/mm/yyyy"
    wb.save(path)


def sync_mirror(master: Path, mirror: Path):
    """Copy only 'Call' rows (Name, Phone, Due Date) into the mirror. Same rules as the Excel macro."""
    src = load_workbook(master, data_only=True)
    ws = src.worksheets[0]
    wb = Workbook()
    m = wb.active
    m.title = "Mirror"
    m.append(["Name", "Phone", "DueDate"])
    for row in ws.iter_rows(min_row=2, values_only=True):
        if row[COL_CALL - 1] is None or str(row[COL_CALL - 1]).strip().lower() != "call":
            continue
        m.append([row[COL_NAME - 1], row[COL_PHONE - 1], row[COL_DUE - 1]])
        if row[COL_DUE - 1]:
            m.cell(m.max_row, 3).number_format = "dd/mm/yyyy"
    info = wb.create_sheet("Info")
    info["A1"], info["B1"] = "Last updated", datetime.now().replace(microsecond=0)
    info["B1"].number_format = "dd/mm/yyyy hh:mm"
    wb.save(mirror)
    src.close()


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make_master(OUT / "Master.xlsx", date.today())
    sync_mirror(OUT / "Master.xlsx", OUT / "Mirror.xlsx")
    print(f"Made {OUT / 'Master.xlsx'} and {OUT / 'Mirror.xlsx'} (fake data).")
