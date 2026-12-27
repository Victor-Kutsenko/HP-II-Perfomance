import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import bar_sources
from scripts.bar_catalog import load_bar_menu


class ReviewReportTests(unittest.TestCase):
    def setUp(self):
        self.groups = load_bar_menu()
        self.report = bar_sources.render_review(self.groups)

    def test_only_pending_products_in_catalog_order_with_sources_and_dates(self):
        self.assertEqual(self.report, bar_sources.REVIEW.read_text(encoding="utf-8"))
        pending = [item for group in self.groups for item in group["items"]
                   if item["sources"]["status"] == "check-label"]
        sections = self.report.split("\n### ")[1:]
        self.assertEqual([section.splitlines()[0] for section in sections], [item["name"] for item in pending])
        self.assertIn(f"`check-label` — {len(pending)}.", self.report)
        for item, section in zip(pending, sections):
            with self.subTest(product=item["id"]):
                refs = item["sources"]
                self.assertIn("**Проверьте**", section)
                self.assertIn(refs["reviewed"], section)
                links = [refs["photo"], *refs["materials"]]
                if "manufacturer" in refs:
                    links.append(refs["manufacturer"])
                links.extend(v["source"] for v in item.get("vintages", []))
                for url in links:
                    self.assertIn(f"]({url})", section)

    def test_confirmations_do_not_extend_to_unverified_labels(self):
        for flavor in ("White", "Brown"):
            section = self.report.split(f"### Fruko Schulz {flavor} Cacao\n")[1].split("\n##")[0]
            self.assertIn("**Команда подтвердила** российский выпуск, крепость 24 %", section)
            self.assertIn("чешский выпуск", section)
            self.assertIn("**Проверьте** состав", section)
            self.assertIn("фото российской бутылки", section)
        asti = self.report.split("### Martini Asti DOCG\n")[1].split("\n##")[0]
        self.assertIn("**Команда подтвердила** порцию 187 мл за 1 080 ₽.", asti)
        self.assertIn("**Проверьте** крепость", asti)
        self.assertIn("7,5 %", asti)
        self.assertIn("2019 (крепость не указана)", self.report)
        self.assertIn("2024 (≈ 10,5", self.report)

    def test_resolved_items_leave_the_report(self):
        item = next(item for group in self.groups for item in group["items"] if item["id"] == "martini-bianco")
        item["sources"]["status"] = "reference"
        self.assertNotIn("### Martini Bianco\n", bar_sources.render_review(self.groups))

    def test_check_does_not_create_or_overwrite_missing_or_stale_reports(self):
        with TemporaryDirectory() as tmp:
            doc = Path(tmp) / "bar-menu.md"
            review = Path(tmp) / "bar-review.md"
            doc.write_text("Guide\n\n" + bar_sources.render(self.groups), encoding="utf-8")
            with patch.multiple(bar_sources, DOC=doc, REVIEW=review):
                with self.assertRaisesRegex(SystemExit, "bar-review.md"):
                    bar_sources.update_reports(check=True)
                self.assertFalse(review.exists())
                review.write_text("stale", encoding="utf-8")
                with self.assertRaisesRegex(SystemExit, "bar-review.md"):
                    bar_sources.update_reports(check=True)
                self.assertEqual(review.read_text(encoding="utf-8"), "stale")
                bar_sources.update_reports(check=False)
                bar_sources.update_reports(check=True)
                self.assertEqual(review.read_text(encoding="utf-8"), self.report)
                self.assertTrue(doc.read_text(encoding="utf-8").startswith("Guide\n\n"))
