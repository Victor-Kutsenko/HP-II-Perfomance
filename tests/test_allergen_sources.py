import unittest

from scripts.bar_catalog import DATA, load_bar_menu
from scripts.bar_sources import render_review
from scripts.catalog_data import allergen_notice, ingredient_registry, load_catalogs, resolve_catalogs


class AllergenSourcesTests(unittest.TestCase):
    def test_partial_disclosures_are_checks_and_keep_product_references(self):
        groups = load_bar_menu()
        rows = {item["id"]: item for group in groups for item in group["items"]}
        for key, word in (("jim-beam", "глютен"), ("bombay-sapphire", "миндал"), ("becherovka", "Original")):
            item = rows[key]
            self.assertIn(word, item["allergenStatement"])
            self.assertNotIn("allergens", item)
            self.assertIn("https://", item["sources"]["manufacturer"])
        for key in ("maximin-riesling", "colterenzio-pfefferer"):
            item = rows[key]
            self.assertIn("2025", item["allergenStatement"])
            self.assertIn("сульфиты", item["allergenStatement"])
            self.assertIn(item["allergenSource"], item["sources"]["materials"])
            self.assertNotIn("allergens", item)

    def test_checks_are_specific_to_the_recipe(self):
        recipes = resolve_catalogs(load_catalogs(DATA))
        drinks = {row["id"]: row for row in recipes["cocktails"]}
        for key, label in (("old-cuban", "сульфиты"), ("vesper", "сульфиты"),
                           ("corpse-reviver-2", "сульфиты"), ("iba-tiki", "фундук")):
            self.assertEqual(drinks[key]["allergenStatus"], "check")
            self.assertIn(label, drinks[key]["allergenNotice"])
        self.assertNotIn("фундук", drinks["french-connection"]["allergenNotice"])
        foam = next(row for row in recipes["preparation-recipes"] if row["id"] == "foam-banana-vanilla")
        self.assertIn("Альбумин", foam["allergenNotice"])
        self.assertEqual(foam["allergenStatus"], "check")
        daisy = next(row for row in recipes["signature-cocktails"] if row["id"] == "spicy-daisy")
        self.assertIn("Альбумин", daisy["allergenNotice"])

    def test_walnut_garnish_declares_nut_and_still_requires_glaze_check(self):
        registry = ingredient_registry(load_catalogs(DATA)["ingredients"])
        status, notice = allergen_notice([{"ingredientId": "shokolad-s-gretskim-orekhom"}], registry)
        self.assertEqual(status, "declared")
        self.assertIn("грецкий орех", notice)
        self.assertIn("молоко и соя", notice)

    def test_ingredient_source_requires_a_check_and_a_valid_url(self):
        entry = {"id": "test", "name": "Test", "checkSource": "https://example.org/recipe"}
        ingredient_registry([{**entry, "check": ["test"]}])
        with self.assertRaises(ValueError):
            ingredient_registry([entry])
        with self.assertRaises(ValueError):
            ingredient_registry([{**entry, "check": ["test"], "checkSource": "http://example.org"}])

    def test_outstanding_work_tracks_bottle_and_ingredient_sources(self):
        groups = load_bar_menu()
        report = render_review(groups)
        missing = [row for group in groups for row in group["items"]
                   if not row.get("allergens") and not row.get("allergenStatement")]
        self.assertIn(f"Без отдельных сведений об аллергенах — {len(missing)}", report)
        for item in missing:
            self.assertIn(item["name"], report)
        self.assertIn("| Лилле Блан | сульфиты | Corpse Reviver #2, Vesper |", report)
        self.assertIn("| Шоколад с грецким орехом | молоко и соя | Nut Fashion |", report)
        self.assertIn("| Вустерширский соус | рыба | Bloody Mary, Сангрита |", report)
        for ingredient in load_catalogs(DATA)["ingredients"]:
            if "check" in ingredient:
                self.assertIn(ingredient["name"], report)
            if "checkSource" in ingredient:
                self.assertIn(ingredient["checkSource"], report)
