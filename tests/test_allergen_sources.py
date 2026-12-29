import unittest

from scripts.bar_catalog import DATA, DISCLOSURES, bottle_notice, load_bar_menu
from scripts.bar_sources import render_review
from scripts.catalog_data import allergen_notice, ingredient_registry, load_catalogs, resolve_catalogs


class AllergenSourcesTests(unittest.TestCase):
    def test_partial_disclosures_are_checks_and_keep_product_references(self):
        groups = load_bar_menu()
        rows = {item["id"]: item for group in groups for item in group["items"]}
        for key, word in (("jim-beam", "глютен"), ("bombay-sapphire", "миндал"), ("becherovka", "Original")):
            item = rows[key]
            self.assertIn(word, item["composition"].get("riskNote") or item["composition"]["check"])
            self.assertNotIn("declared", item["composition"])
            self.assertIn("https://", item["sources"]["manufacturer"])
        for key in ("maximin-riesling", "colterenzio-pfefferer"):
            item = rows[key]
            self.assertIn("2025", item["composition"]["riskNote"])
            self.assertIn("сульфиты", item["composition"]["riskNote"])
            self.assertIn(item["composition"]["sources"][0]["url"], item["sources"]["materials"])
            self.assertNotIn("declared", item["composition"])

    def test_checks_are_specific_to_the_recipe(self):
        recipes = resolve_catalogs(load_catalogs(DATA))
        drinks = {row["id"]: row for row in recipes["cocktails"]}
        for key in ("old-cuban", "vesper", "corpse-reviver-2"):
            self.assertEqual(drinks[key]["allergenStatus"], "check")
            self.assertIn("сульфиты", drinks[key]["allergenNotice"]["risks"])
        self.assertIn("ананас", drinks["iba-tiki"]["allergenNotice"]["declared"])
        self.assertIn("фундук", drinks["iba-tiki"]["allergenNotice"]["check"])
        self.assertNotIn("фундук", drinks["french-connection"]["allergenNotice"]["check"])
        foam = next(row for row in recipes["preparation-recipes"] if row["id"] == "foam-banana-vanilla")
        self.assertIn("Альбумин", foam["allergenNotice"]["check"])
        self.assertEqual(foam["allergenStatus"], "check")
        daisy = next(row for row in recipes["signature-cocktails"] if row["id"] == "spicy-daisy")
        self.assertIn("Альбумин", daisy["allergenNotice"]["check"])

    def test_walnut_garnish_declares_nut_and_still_requires_glaze_check(self):
        registry = ingredient_registry(load_catalogs(DATA)["ingredients"])
        status, notice = allergen_notice([{"ingredientId": "shokolad-s-gretskim-orekhom"}], registry)
        self.assertEqual(status, "declared")
        self.assertIn("грецкий орех", notice["declared"])
        self.assertIn("молоко и соя", notice["check"])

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
        rows = [row for group in groups for row in group["items"]]
        self.assertFalse([row["id"] for row in rows if not DISCLOSURES & row["composition"].keys()])
        self.assertNotIn("Только с подсказками по категории", report)
        for item in rows:
            if item["composition"]["status"] == "priority":
                self.assertIn(f'**{item["name"]}**', report)
        rows[0] = dict(rows[0], composition={"status":"unknown"})
        self.assertIn("Только с подсказками по категории — 1", render_review([{"title": "Бар", "items": rows}]))
        self.assertIn("| Лилле Блан | сульфиты | Corpse Reviver #2, Vesper |", report)
        self.assertIn("| Шоколад с грецким орехом | молоко и соя | Nut Fashion |", report)
        self.assertIn("| Вустерширский соус | рыба (анчоусы)", report)
        self.assertIn("глютен | Bloody Mary, Сангрита |", report)
        for ingredient in load_catalogs(DATA)["ingredients"]:
            if "check" in ingredient or "riskCheck" in ingredient:
                self.assertIn(ingredient["name"], report)
            if "checkSource" in ingredient:
                self.assertIn(ingredient["checkSource"], report)

    def test_declared_allergens_do_not_mix_with_risks_or_unverified_ingredients(self):
        items = {item["id"]: item for group in load_bar_menu() for item in group["items"]}
        status, milk = bottle_notice(items["baileys"])
        self.assertEqual(status, "declared")
        self.assertIn("молоко", milk["declared"])
        self.assertNotIn("лактоз", milk["declared"])
        self.assertIn("лактоза", milk["risks"])
        for key in ("martini-asti", "moet-brut-imperial", "bombay-sapphire", "grey-goose"):
            status, panel = bottle_notice(items[key])
            self.assertEqual(status, "check")
            self.assertFalse(panel["declared"])
        self.assertIn("сульфиты", bottle_notice(items["moet-brut-imperial"])[1]["risks"])
        self.assertIn("миндаль", bottle_notice(items["bombay-sapphire"])[1]["check"])
        status, rum = bottle_notice({"type": "Ром"})
        self.assertEqual(status, "check")
        self.assertIn("специй", rum["check"])
        self.assertFalse(rum["declared"])
        self.assertEqual(bottle_notice({"type": "Другая категория"})[0], "unknown")

    def test_category_checks_and_secondary_evidence_never_declare_ingredients(self):
        items = {item["id"]: item for group in load_bar_menu() for item in group["items"]}
        for item in items.values():
            status, panel = bottle_notice(item)
            self.assertNotEqual(status, "unknown", item["id"])
            if item["composition"]["sources"][0]["kind"] != "manufacturer" or not DISCLOSURES & item["composition"].keys():
                self.assertFalse(panel["declared"], item["id"])
        for key, part, phrase in [
            ("bruni-prosecco", "check", "осветления"),
            ("bruni-prosecco", "risks", "E220"),
            ("luigi-bosca-malbec", "risks", "2025"),
            ("ginato", "risks", "Weisshaus"),
            ("jinro-peach", "check", "350 мл"),
            ("fruko-schulz-coffee", "check", "молочного белка"),
            ("macallan-12", "risks", "глютена"),
        ]:
            self.assertIn(phrase, bottle_notice(items[key])[1][part])

    def test_bottle_specific_checks_are_not_allergen_declarations(self):
        items = {item["id"]: item for group in load_bar_menu() for item in group["items"]}
        for key, part, phrase in [
            ("torres-10", "check", "возможных следах"),
            ("pere-magloire-vsop", "check", "данные продавцов расходятся"),
            ("frapin-vs", "risks", "сульфиты"),
            ("espolon-anejo", "risks", "сульфиты"),
            ("fruko-schulz-white-cacao", "check", "российского выпуска"),
            ("fruko-schulz-brown-cacao", "check", "российского выпуска"),
            ("oakheart-black", "check", "какао"),
            ("oakheart-white", "check", "ароматизаторов"),
            ("observatory-20", "risks", "глютене"),
        ]:
            item = items[key]
            self.assertEqual(item["composition"]["status"], "priority", key)
            status, panel = bottle_notice(item)
            self.assertFalse(panel["declared"], key)
            self.assertEqual(status, "priority")
            self.assertIn(phrase, panel[part])
        for key in ("espolon-cristalino", "espolon-blanco", "espolon-reposado", "frapin-vsop"):
            self.assertNotIn("сульфиты", bottle_notice(items[key])[1]["risks"])

    def test_ingredient_checks_follow_recipes_and_garnishes(self):
        data = resolve_catalogs(load_catalogs(DATA))
        classic = {r["id"]: r["allergenNotice"] for r in data["cocktails"]}
        self.assertIn("миндаль", classic["zombie"]["check"])
        self.assertNotIn("миндаль", classic["zombie"]["declared"])
        self.assertIn("анчоусы", classic["bloody-mary"]["check"])
        self.assertIn("глютен", classic["bloody-mary"]["risks"])
        signature = {r["id"]: r for r in data["signature-cocktails"]}
        self.assertIn("кокос", signature["toasted-highball"]["allergenNotice"]["declared"])
        self.assertIn("киви", signature["sage-sour"]["allergenNotice"]["declared"])
        lemonade = signature["lemonade-pear-kiwi"]
        for serving in (lemonade, lemonade["pitcher"]):
            self.assertIn("груша", serving["allergenNotice"]["declared"])
            self.assertNotIn("киви", serving["allergenNotice"]["declared"])
            self.assertIn("киви", serving["allergenNotice"]["check"])
