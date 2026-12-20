import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import core  # noqa: E402
import make_sample_data as msd  # noqa: E402


class Core(unittest.TestCase):
    def test_phone(self):
        self.assertEqual(core.normalise_phone("0491 570 006"), "+61491570006")
        self.assertEqual(core.normalise_phone("491570006"), "+61491570006")
        self.assertEqual(core.normalise_phone("+61 491 570 006"), "+61491570006")
        self.assertIsNone(core.normalise_phone("02 9555 0123"))
        self.assertIsNone(core.normalise_phone(""))

    def test_replies(self):
        for t, want in [("YES", "Confirmed"), ("yes please", "Confirmed"), ("y", "Confirmed"),
                        ("No thanks", "Declined"), ("STOP", "Opt-out"),
                        ("yes but can I get it friday", "Flagged"), ("yes no", "Flagged"), ("", "Flagged")]:
            self.assertEqual(core.classify_reply(t), want, t)

    def test_pipeline(self):
        today = date.today()
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            msd.make_master(d / "M.xlsx", today)
            msd.sync_mirror(d / "M.xlsx", d / "Mi.xlsx")
            pats, updated = core.read_mirror(d / "Mi.xlsx")
            self.assertIsNotNone(updated)
            names = {p.name for p in pats}
            self.assertNotIn("Noah Kowalski", names)  # No call never reaches the mirror
            self.assertEqual(len(pats), sum(1 for x in msd.PEOPLE if x[3] == "Call"))
            due = core.due_soon(pats, 3, today)
            dn = {p.name for p in due}
            self.assertIn("Oliver Rossi", dn)       # due today
            self.assertIn("Mia Patel", dn)          # exactly 3 days
            self.assertNotIn("Isla Chen", dn)       # 5 days
            self.assertNotIn("Henry Wilson", dn)    # overdue
            self.assertNotIn("William Ahmed", dn)   # no date
            leo = next(p for p in due if p.name == "Leo Fernandes")
            self.assertEqual(leo.phone, "+61491572549")
            sophie = next(p for p in due if p.name == "Sophie Tran")
            self.assertIsNotNone(sophie.problem)

            log = d / "log.xlsx"
            p = due[0]
            core.append_log(log, [{"Name": p.name, "Phone": p.phone, "DueDate": p.due.isoformat(), "Status": "dryrun"}])
            rows = core.read_log(log)
            self.assertIn((p.phone, p.due.isoformat()), core.already_texted(rows))
            self.assertEqual(core.record_reply(log, p.phone, "STOP")["status"], "Opt-out")
            self.assertIn(p.phone, core.opted_out(core.read_log(log)))
            self.assertIsNone(core.record_reply(log, p.phone, "yes", only_if_empty=True))

    def test_message(self):
        cfg = core.load_config()
        p = core.Patient(2, "Ava Thompson", "", "+61491570006", date(2026, 11, 20))
        m = core.build_message(cfg, p)
        self.assertIn("Hi Ava", m)
        self.assertIn("Reply YES", m)
        self.assertLessEqual(len(m), 160)  # one SMS segment = cheaper


if __name__ == "__main__":
    unittest.main()
