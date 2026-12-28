import unittest
from unittest.mock import patch

from scripts import build_pages


class CatalogDates(unittest.TestCase):
    def test_change_dates_are_scoped_to_data_and_never_guessed(self):
        with patch("subprocess.check_output", return_value="2026-12-24\n") as log:
            html = build_pages.catalog_updated("tools/premixes/")
            self.assertIn('datetime="2026-12-24">24.12.2026</time>', html)
            self.assertIn('web/data/premix-recipes.json', log.call_args.args[0])
            self.assertNotIn('web/data/menu-pairings.json', log.call_args.args[0])
            self.assertEqual(build_pages.catalog_updated("favorites/"), "")
        with patch("subprocess.check_output", side_effect=OSError):
            self.assertEqual(build_pages.catalog_updated("bar-menu/"), "")

    def test_sections_use_dates_of_different_materials(self):
        for route, label in [
            ("bar-menu/", "Сочетания с нашим меню"),
            ("signature-cocktails/", "Авторское меню"),
            ("tools/preparations/", "Заготовки"),
            ("tools/premixes/", "Премиксы"),
        ]:
            with self.subTest(route=route), patch("subprocess.check_output", return_value="2026-12-24"):
                self.assertIn(label, build_pages.catalog_updated(route))
