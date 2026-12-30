import copy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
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

    def test_git_release_can_advance_without_editing_npm_metadata(self):
        with TemporaryDirectory() as folder, patch.object(quality, "release_version", return_value="1.2.3"):
            root = Path(folder)
            package = root / "package.json"
            lock = root / "package-lock.json"
            package.write_text('{"version":"1.0.0"}')
            lock.write_text('{"version":"1.0.0","packages":{"":{"version":"1.0.0"}}}')
            original = package.read_bytes(), lock.read_bytes()
            self.assertEqual(quality.check_versions(root), ("1.2.3", "1.0.0"))
            self.assertEqual((package.read_bytes(), lock.read_bytes()), original)
            quality.check_versions(root, sync=True)
            self.assertEqual(quality.check_versions(root), ("1.2.3", "1.2.3"))
            package.write_text('{"version":"bad"}')
            with self.assertRaisesRegex(ValueError, "package.json"):
                quality.check_versions(root)

    def test_report_needs_neither_release_metadata_nor_a_build(self):
        with TemporaryDirectory() as folder:
            target = Path(folder) / "quality.md"
            with patch("sys.argv", ["quality.py", "--report", str(target)]), \
                    patch.object(quality, "SITE", Path(folder)), \
                    patch.object(quality, "check_versions", side_effect=AssertionError):
                quality.main()
            self.assertIn("Сверка справочника", target.read_text())

    def test_budget_boundary(self):
        self.assertFalse(quality.warnings(120, 100, 300_000, 300_000))
        self.assertIn("20%", " ".join(quality.warnings(121, 100, 100, 100)))
        self.assertIn("HTML", " ".join(quality.warnings(10, 10, 300_001, 100)))
        self.assertIn("bar-lessons.json", " ".join(quality.warnings(10, 10, 100, 300_001)))

    def test_report(self):
        report = quality.report(date(2028, 1, 1))
        for word in ("Baileys", "Torres 10", "Классические коктейли", "Премиксы",
                     "Заготовки", "Теория", "Срок повторной проверки", "Команда", "срок истёк"):
            self.assertIn(word, report)
