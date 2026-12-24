"""Contract of the editorial JSON and generated website."""
import hashlib
import json
import unittest
from pathlib import Path

from scripts.catalog_data import load_catalogs, resolve_catalogs
from scripts.check_recipes import checklist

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
            if name == "cocktails":
                for item in items:
                    path = f'cocktail-photos/{item["id"]}.webp'
                    digest = hashlib.sha256((ROOT / "web" / path).read_bytes()).hexdigest()[:16]
                    item["photo"] = f"{path}?v={digest}"
            self.assertEqual(json.loads((ROOT / "_site" / (name + ".json")).read_text(encoding="utf-8")), items)

    def test_premixes_are_optional_and_not_position_dependent(self):
        mix = self.data["premix-recipes"][0]
        self.data["premix-recipes"] = [mix]
        drink = next(row for row in self.data["signature-cocktails"] if row["id"] == mix["cocktailId"])
        drink["ingredients"].insert(1, {"ingredientId":"juice", "name":"Сок", "amount":"10 мл"})
        mix["ingredients"].append({"ingredientId":"juice", "ml":110})
        result = resolve_catalogs(self.data)
        self.assertEqual(result["premix-recipes"][0]["ingredients"][-1]["name"], "Сок")
        mix["ingredients"][-1]["ml"] = 111
        with self.assertRaisesRegex(ValueError, "пропорции"):
            resolve_catalogs(self.data)

    def test_bad_ingredient_reference_or_duplicate_is_rejected(self):
        mix = self.data["premix-recipes"][0]
        for extra in ({"ingredientId": "missing", "ml": 110}, mix["ingredients"][0]):
            mix["ingredients"].append(extra)
            with self.assertRaises(ValueError):
                resolve_catalogs(self.data)
            mix["ingredients"].pop()

    def test_validate_references_even_without_a_premix(self):
        drink = next(row for row in self.data["signature-cocktails"] if row["id"] == "spicy-daisy")
        mixes = self.data["premix-recipes"]
        mixes[:] = [row for row in mixes if row["cocktailId"] != drink["id"]]
        self.assertEqual(len(resolve_catalogs(self.data)["premix-recipes"]), len(mixes))
        first = drink["ingredients"][0]
        with self.subTest("duplicate"):
            drink["ingredients"].append(first.copy())
            with self.assertRaisesRegex(ValueError, "повтор ингредиента"):
                resolve_catalogs(self.data)
            drink["ingredients"].pop()
        first["ingredientId"] = "bad id"
        with self.assertRaisesRegex(ValueError, "ingredientId"):
            resolve_catalogs(self.data)

    def test_review_flags_and_coin(self):
        preps = {p["id"]: p for p in self.data["preparation-recipes"]}
        for key in ("sugar-syrup", "foam-banana-vanilla"):
            self.assertTrue(preps[key]["blockCalculation"])
            self.assertTrue(preps[key]["note"])
        cherry = next(d for d in self.data["signature-cocktails"] if d["id"] == "cherry-sherry")
        self.assertEqual(cherry["garnishPreparationId"], "fondant-coin")
        self.assertTrue(cherry["note"])
        cherry["garnishPreparationId"] = "missing"
        with self.assertRaises(ValueError):
            resolve_catalogs(self.data)

    def test_warnings_follow_only_the_components_of_each_recipe(self):
        result = resolve_catalogs(self.data)
        drinks = {row["id"]: row for row in result["signature-cocktails"]}
        mixes = {row["cocktailId"]: row for row in result["premix-recipes"]}
        preps = {row["id"]: row for row in result["preparation-recipes"]}

        def ids(row):
            return [item["preparationId"] for item in row.get("reviews", [])]

        self.assertEqual(ids(drinks["spicy-daisy"]), ["foam-banana-vanilla"])
        foam = drinks["spicy-daisy"]["reviews"][0]
        self.assertTrue(foam["blockCalculation"])
        self.assertEqual(foam["note"], preps["foam-banana-vanilla"]["note"])
        self.assertFalse(ids(mixes["spicy-daisy"]))
        self.assertEqual(ids(drinks["nut-fashion"]), ["whisky-walnut", "walnut-chocolate"])
        self.assertEqual(ids(mixes["nut-fashion"]), ["whisky-walnut"])
        self.assertFalse(mixes["nut-fashion"]["reviews"][0]["blockCalculation"])
        self.assertEqual(ids(drinks["cherry-sherry"]), ["fondant-coin"])
        self.assertFalse(ids(mixes["cherry-sherry"]))
        self.assertEqual(ids(preps["tincture-apple"]), ["sugar-syrup"])
        self.assertNotIn("blockCalculation", preps["tincture-apple"])
        self.assertTrue(mixes["almond-rocks"]["reviews"][0]["measure"])

    def test_nested_warnings_and_pitcher_are_resolved_separately(self):
        base = next(row for row in self.data["preparation-recipes"] if row["id"] == "base-green")
        base["note"] = "Сверить состав базы."
        drink = next(row for row in self.data["signature-cocktails"] if row.get("pitcher"))
        drink["pitcher"]["ingredients"] = [
            {"preparationId": "cordial-pear", "amount": "30 мл"},
            {"preparationId": "cordial-apple", "amount": "20 мл"},
        ]
        result = resolve_catalogs(self.data)
        row = next(r for r in result["signature-cocktails"] if r["id"] == drink["id"])
        self.assertEqual([r["preparationId"] for r in row["reviews"]], ["lemon-fresh"])
        self.assertEqual([r["preparationId"] for r in row["pitcher"]["reviews"]], ["base-green"])
        self.assertEqual(row["pitcher"]["reviews"][0]["note"], base["note"])

    def test_checklist_uses_recorded_issues_and_clears_resolved_fields(self):
        report = checklist(resolve_catalogs(self.data))
        self.assertIn("срок хранения и условия хранения", report)
        self.assertIn("оставшиеся 20 мл", report)
        self.assertEqual(report.count("Уточни массу мастики"), 1)
        self.assertIn("1060 мл, выход по ТТК 1120 мл", report)
        self.assertEqual(report.count("температура и время заваривания"), 4)
        fresh = next(row for row in self.data["preparation-recipes"] if row["id"] == "lemon-fresh")
        fresh["storage"] = "Тестовое значение"
        self.assertNotIn("условия хранения", checklist(resolve_catalogs(self.data)))

    def test_signature_menu_servings(self):
        menu = resolve_catalogs(self.data)["signature-cocktails"]
        lemonades = [row for row in menu if row["menuGroup"] == "lemonades"]
        teas = [row for row in menu if row["menuGroup"] == "teas"]
        self.assertEqual((len(lemonades), len(teas)), (4, 4))
        for row in lemonades:
            self.assertEqual((row["volume"], row["pitcher"]["volume"]), ("350 мл", "1 л"))
            self.assertEqual(row["pitcher"]["ingredients"][2]["name"], "Лимонный фреш")
        peach_lemonade = next(row for row in lemonades if "Персик" in row["russian"])
        for serving in (peach_lemonade, peach_lemonade["pitcher"]):
            self.assertEqual(serving["ingredients"][-1], {"name": "Содовая", "amount": "доверху"})
            self.assertNotIn("Тоник", [part["name"] for part in serving["ingredients"]])
        for row in teas:
            self.assertEqual(row["volume"], "850 мл")
            self.assertNotIn("abv", row)
        peach = next(row for row in teas if "Персик" in row["russian"])
        self.assertEqual(peach["ingredients"][1]["amount"], "50 г")
        source = next(r for r in self.data["signature-cocktails"] if r.get("pitcher"))
        source["pitcher"]["ingredients"][0]["amount"] = "0 мл"
        with self.assertRaisesRegex(ValueError, "amount"):
            resolve_catalogs(self.data)
