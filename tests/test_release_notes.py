import json
import unittest
from pathlib import Path
from scripts.release_notes import extract

class ReleaseNotesTests(unittest.TestCase):
    def test_select_exact_section(self):
        log = "# Changelog\n\n## v1.5.10 — Later\n- later\n\n## v1.5.1 — Current\n- current\n### Detail\n- detail\n\n## v1.4.0 — Older\n- older\n"
        self.assertEqual(extract(log, "1.5.1"), "## v1.5.1 — Current\n- current\n### Detail\n- detail\n")
        self.assertEqual(extract(log, "1.4.0"), "## v1.4.0 — Older\n- older\n")
    def test_prerelease_is_exact(self):
        log = "## v2.0.0-alpha.1 — Preview\n- preview\n\n## v2.0.0 — Stable\n- stable\n"
        self.assertIn("- preview", extract(log, "2.0.0-alpha.1"))
        self.assertNotIn("- stable", extract(log, "2.0.0-alpha.1"))
        self.assertIn("- stable", extract(log, "2.0.0"))
    def test_release_bundle_policy(self):
        root = Path(__file__).resolve().parents[1]
        config = json.loads((root / "src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
        self.assertEqual(config["bundle"]["targets"], ["nsis", "dmg"])
        self.assertNotIn("wix", config["bundle"]["windows"])
        self.assertNotIn("externalBin", config["bundle"])
        self.assertNotIn("resources", config["bundle"])
        workflow = (root / ".github/workflows/build.yml").read_text(encoding="utf-8")
        self.assertIn("bundles: nsis\n", workflow)
        self.assertIn("bundles: dmg\n", workflow)
        self.assertIn("artifact: nsis/*-setup.exe", workflow)
        self.assertIn("artifact: dmg/*.dmg", workflow)
        self.assertNotIn("msi", workflow.lower())
        self.assertNotIn("Build macOS bundled offline codec", workflow)
        self.assertIn("Windows installed-app upgrade and startup smoke", workflow)
        self.assertIn("macOS DMG signature, architecture and startup smoke", workflow)

    def test_absent_duplicate_or_empty_fails(self):
        for log in ["## v1.5.10\n- unrelated", "## v1.5.1\n- one\n## v1.5.1\n- two", "## v1.5.1\n\n## v1.4.0\n- old"]:
            with self.assertRaises(ValueError):
                extract(log, "1.5.1")

if __name__ == "__main__":
    unittest.main()

