"""Price edits and lessons belong to independent catalogs joined by stable IDs."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.bar_catalog import DATA, load_bar_menu, rubles


class BarCatalogTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.menu = json.loads((DATA / "bar-menu.json").read_text(encoding="utf-8"))
        self.products = json.loads((DATA / "bar-products.json").read_text(encoding="utf-8"))
        self.item = self.menu[0]["items"][0]
        self.product = self.products[0]
        (self.folder / "preparation-recipes.json").write_bytes((DATA / "preparation-recipes.json").read_bytes())

    def load(self):
        for name, rows in (("bar-menu", self.menu), ("bar-products", self.products)):
            (self.folder / f"{name}.json").write_text(json.dumps(rows), encoding="utf-8")
        return load_bar_menu(self.folder)

    def test_join_by_id_and_preserve_menu_order(self):
        self.products.reverse()
        self.item["servings"][0]["price"] = 12345
        resolved = self.load()[0]["items"][0]
        self.assertEqual(resolved["id"], self.item["id"])
        self.assertEqual(resolved["name"], self.product["name"])
        self.assertEqual(rubles(resolved["servings"][0]["price"]), "12 345 ₽")

    def test_reject_broken_references(self):
        self.products.append(self.product)
        with self.assertRaisesRegex(ValueError, "bar-products"):
            self.load()
        self.products.pop()
        self.menu[0]["items"].pop()
        with self.assertRaisesRegex(ValueError, "Unlisted"):
            self.load()
        self.item["id"] = "missing"
        with self.assertRaisesRegex(ValueError, "missing"):
            self.load()

    def test_reject_misplaced_or_invalid_fields(self):
        for row, field, value in [(self.item, "name", "test"), (self.product, "servings", []),
                                  (self.product, "strength", 104), (self.product, "age", True),
                                  (self.product, "grapes", [""])]:
            with self.subTest(field=field):
                row[field] = value
                with self.assertRaises(ValueError):
                    self.load()
                del row[field]
