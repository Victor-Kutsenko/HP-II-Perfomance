import copy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from datetime import date
from scripts import bar_catalog as bar
from scripts import quality


class QualityTests(unittest.TestCase):
    def test_composition_status_and_provenance(self):
        items = {x["id"]: x for x in bar.load_products()}
        self.assertEqual(len([x for x in items.values() if x["composition"]["status"] == "priority"]), 9)
        for key, field, invalid in [
            ("baileys", "status", "unknown"), ("baileys", "reviewed", "2026-02-31"),
            ("torres-10", "sources", [{"kind":"label"}]*2), ("baileys", "sources", []), ("baileys", "declared", [" "]),
            ("torres-10", "teamVerified", True), ("frapin-vs", "status", "check")
        ]:
            with self.subTest(key=key, field=field):
                item = copy.deepcopy(items[key])
                item["composition"][field] = invalid
                with self.assertRaises(ValueError):
                    bar.validate_sources(item)

    def test_zip_fallback_and_lock_mismatch(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "package.json").write_text('{"version":"1.0.0"}')
            lock = root / "package-lock.json"
            lock.write_text('{"version":"1.0.0","packages":{"":{"version":"0.9.9"}}}')
            with self.assertRaisesRegex(ValueError, "package-lock"):
                quality.check_versions(root)
            quality.check_versions(root, sync=True)
            quality.check_versions(root)
            self.assertEqual(json.loads(lock.read_text())["packages"][""]["version"], "1.0.0")

    def test_budget_boundary(self):
        self.assertFalse(quality.warnings(120, 100, 100))
        self.assertIn("20%", " ".join(quality.warnings(121, 100, 100)))
        self.assertTrue(quality.warnings(10, 10, 1_000_000))

    def test_report_and_versions(self):
        quality.check_versions()
        report = quality.report(date(2028, 1, 1))
        for word in ("Baileys", "Torres 10", "Классические коктейли", "Премиксы",
                     "Заготовки", "Теория", "Срок повторной проверки", "Команда", "срок истёк"):
            self.assertIn(word, report)
