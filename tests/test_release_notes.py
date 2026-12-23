import unittest
from scripts.release_notes import extract

class ReleaseNotesTests(unittest.TestCase):
    def test_select_exact_section(self):
        log = "# Changelog\n\n## v1.5.10 — Later\n- later\n\n## v1.5.1 — Current\n- current\n### Detail\n- detail\n\n## v1.4.0 — Older\n- older\n"
        self.assertEqual(extract(log, "1.5.1"), "## v1.5.1 — Current\n- current\n### Detail\n- detail\n")
        self.assertEqual(extract(log, "1.4.0"), "## v1.4.0 — Older\n- older\n")
    def test_absent_duplicate_or_empty_fails(self):
        for log in ["## v1.5.10\n- unrelated", "## v1.5.1\n- one\n## v1.5.1\n- two", "## v1.5.1\n\n## v1.4.0\n- old"]:
            with self.assertRaises(ValueError):
                extract(log, "1.5.1")

if __name__ == "__main__":
    unittest.main()
