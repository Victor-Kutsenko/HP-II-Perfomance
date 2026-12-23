"""Contract of the editorial JSON and generated website."""
import json
import unittest
from pathlib import Path

from scripts.catalog_data import load_catalogs, resolve_catalogs

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web/data"


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.data = load_catalogs(DATA)

    def test_rename_propagates_through_references(self):
        preps = {r["id"]: r for r in self.data["preparation-recipes"]}
        preps["gin-pepper"]["name"] = "Тестовое название"
        preps["base-green"]["name"] = "Обновлённая база"
        result = resolve_catalogs(self.data)
        for key in ("signature-cocktails", "premix-recipes"):
            drink = next(r for r in result[key] if "Pepper Gimlet" in r["name"])
            self.assertEqual(drink["ingredients"][0]["name"], "Тестовое название")
        pear = next(r for r in result["preparation-recipes"] if r["id"] == "cordial-pear")
        self.assertEqual(pear["ingredients"][0]["name"], "Обновлённая база")

    def test_invalid_inputs_fail_before_publication(self):
        for catalog, part, field, value in [
            ("cocktails", False, "sourceUrl", "https://example.org/"),
            ("cocktails", False, "ibaGroup", "unknown"),
            ("cocktails", False, "tastes", [""]),
            ("cocktails", False, "bases", ["нет"]),
            ("cocktails", True, "amount", "0 мл"),
            ("cocktails", True, "amount", "5 ведер"),
            ("signature-cocktails", True, "preparationId", "missing"),
            ("signature-cocktails", True, "name", "Другое название"),
            ("preparation-recipes", False, "name", " "),
            ("preparation-recipes", True, "unit", "bad"),
            ("preparation-recipes", True, "quantity", -1),
            ("preparation-recipes", True, "quantity", float("nan")),
            ("preparation-recipes", True, "quantity", 1e-8),
            ("premix-recipes", True, "ml", 0),
            ("premix-recipes", True, "ml", 1),
        ]:
            with self.subTest(field=field, value=value):
                data = load_catalogs(DATA)
                row = data[catalog][0]
                (row["ingredients"][0] if part else row)[field] = value
                with self.assertRaises(ValueError):
                    resolve_catalogs(data)

    def test_premix_uses_name_from_serving_even_for_bottled_ingredients(self):
        drink = next(r for r in self.data["signature-cocktails"] if r["id"] == "spicy-daisy")
        drink["ingredients"][0]["name"] = "Новый продукт"
        result = resolve_catalogs(dict(reversed(list(self.data.items()))))
        mix = next(r for r in result["premix-recipes"] if r["cocktailId"] == drink["id"])
        self.assertEqual(mix["ingredients"][0]["name"], "Новый продукт")

    def test_topic_slugs_are_safe_and_unique(self):
        from scripts.catalog_data import validate_topics
        for slug in ("../outside", "coffee", ""):
            groups = json.loads((DATA / "topics.json").read_text(encoding="utf-8"))
            groups[0]["topics"][1]["slug"] = slug
            with self.assertRaises(ValueError):
                validate_topics(groups)

    def test_aliases_and_uncertain_yields(self):
        items = resolve_catalogs(self.data)["preparation-recipes"]
        lookup = {p["legacyId"]: p for p in items if "legacyId" in p}
        self.assertEqual(len(lookup), 36)
        self.assertEqual(lookup["prep-29"]["id"], "gin-pepper")
        for key, ml in [("prep-16", 1060), ("prep-20", 1080)]:
            prep = lookup[key]
            self.assertEqual(prep["inputVolumeMl"], ml)
            self.assertTrue(prep["measure"])
            self.assertEqual(prep["yieldQty"], 1120)

    def test_build_uses_current_data(self):
        for name, items in resolve_catalogs(self.data).items():
            self.assertEqual(json.loads((ROOT / "_site" / (name + ".json")).read_text(encoding="utf-8")), items)
