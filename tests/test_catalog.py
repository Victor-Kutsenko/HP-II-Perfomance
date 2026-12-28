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
        ref = drink["ingredients"][0]["ingredientId"]
        next(r for r in self.data["ingredients"] if r["id"] == ref)["name"] = "Новый продукт"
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

    def test_aliases_and_cordial_yields(self):
        items = resolve_catalogs(self.data)["preparation-recipes"]
        lookup = {p["legacyId"]: p for p in items if "legacyId" in p}
        self.assertEqual(len(lookup), 36)
        self.assertEqual(lookup["prep-29"]["id"], "gin-pepper")
        for key, name, ml in [("prep-16", "cordial-almond", 1060), ("prep-20", "cordial-pineapple", 1080)]:
            prep = lookup[key]
            self.assertEqual((prep["id"], prep["yieldQty"], prep["unit"]), (name, ml, "мл"))
            self.assertFalse(prep.get("measure"))
            self.assertNotIn("note", prep)

    def test_cordial_discrepancy_requires_measurement_and_ignores_drops(self):
        prep = next(p for p in self.data["preparation-recipes"] if p["id"] == "cordial-pineapple")
        prep["yieldQty"] = 1120
        with self.assertRaisesRegex(ValueError, "подтвердите выход кордиала"):
            resolve_catalogs(self.data)
        prep.update(measure=True, note="Сверить выход.")
        report = checklist(resolve_catalogs(self.data))
        self.assertIn("1080 мл, выход по ТТК 1120 мл", report)

    def test_build_uses_current_data(self):
        for name, items in resolve_catalogs(self.data).items():
            if name in ("cocktails", "signature-cocktails"):
                for item in items:
                    path = f'cocktail-photos/{item["id"]}.webp'
                    folder = {"cocktails": "cocktails/signature", "teas": "tea", "lemonades": "lemonades"}.get(
                        item.get("menuGroup"), "cocktails/classic")
                    photo = ROOT / "web/images" / folder / Path(path).name
                    digest = hashlib.sha256(photo.read_bytes()).hexdigest()[:16]
                    item["photo"] = f"{path}?v={digest}"
            self.assertEqual(json.loads((ROOT / "_site" / (name + ".json")).read_text(encoding="utf-8")), items)

    def test_premixes_are_optional_and_not_position_dependent(self):
        mix = self.data["premix-recipes"][0]
        self.data["premix-recipes"] = [mix]
        drink = next(row for row in self.data["signature-cocktails"] if row["id"] == mix["cocktailId"])
        self.data["ingredients"].append({"id": "juice", "name": "Сок"})
        drink["ingredients"].insert(1, {"ingredientId":"juice", "amount":"10 мл"})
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

    def test_sorbate_solution_and_doses(self):
        preps = {p["id"]: p for p in resolve_catalogs(self.data)["preparation-recipes"]}
        solution = preps["potassium-sorbate-solution"]
        self.assertEqual([(i["name"], i["quantity"], i["unit"]) for i in solution["ingredients"]],
                         [("Вода", 100, "мл"), ("Сорбат калия", 4, "г")])
        self.assertFalse(solution.get("measure"))
        self.assertEqual((solution["yieldQty"], solution["unit"]), (100, "мл"))
        self.assertEqual((solution.get("storage"), solution.get("life")), ("Холодильник", "14 дней"))
        doses = {key: (i["quantity"], i["unit"]) for key, prep in preps.items()
                 for i in prep["ingredients"] if i.get("preparationId") == solution["id"]}
        self.assertEqual(doses, {"lemon-superjuice": (50, "мл"), "sugar-syrup": (10, "мл"),
                                 "base-green": (10, "мл"), "base-yellow": (10, "мл"), "base-red": (10, "мл")})
        syrup = preps["sugar-syrup"]
        self.assertEqual([(i["name"], i["quantity"], i["unit"]) for i in syrup["ingredients"]],
                         [("Вода", 1000, "мл"), ("Сахар", 1000, "г"), ("Раствор сорбата калия", 10, "мл")])
        self.assertIn("раствор сорбата калия", syrup["method"])
        self.assertFalse(syrup.get("blockCalculation"))
        self.assertNotIn("note", syrup)

    def test_review_flags_and_coin(self):
        preps = {p["id"]: p for p in self.data["preparation-recipes"]}
        foam = preps["foam-banana-vanilla"]
        self.assertFalse(foam.get("blockCalculation"))
        self.assertNotIn("note", foam)
        self.assertIn("банановое молоко", foam["method"])
        self.assertIn("банановый сироп", foam["method"])
        self.assertNotRegex(foam["method"], "кокосов|красител")
        cherry = next(d for d in self.data["signature-cocktails"] if d["id"] == "cherry-sherry")
        self.assertEqual(cherry["garnishPreparationId"], "fondant-coin")
        coin = preps[cherry["garnishPreparationId"]]
        fondant = next(i for i in cherry["ingredients"] if i.get("ingredientId") == "mastika-sakharnaya")
        self.assertEqual(fondant["amount"], "8 г")
        self.assertIn(f'порции по {fondant["amount"]}.', coin["method"])
        self.assertNotIn("note", coin)
        self.assertNotIn("note", cherry)
        cherry["garnishPreparationId"] = "missing"
        with self.assertRaises(ValueError):
            resolve_catalogs(self.data)

    def test_fruit_chips_need_no_yield_measurement(self):
        result = resolve_catalogs(self.data)
        report = checklist(result).split("## Хранение")[0]
        for key in ("chip-kiwi", "chip-pineapple"):
            chip = next(r for r in self.data["preparation-recipes"] if r["id"] == key)
            self.assertTrue(chip.get("recipeOnly"), key)
            self.assertNotIn(key, report)
            chip["measure"] = True
            with self.assertRaisesRegex(ValueError, "recipeOnly"):
                resolve_catalogs(self.data)
            del chip["measure"]

    def test_kiwi_chip_sugar_is_added_by_eye(self):
        kiwi = next(r for r in self.data["preparation-recipes"] if r["id"] == "chip-kiwi")
        self.assertIn({"ingredientId": "sakharnaya-pudra", "byEye": True}, kiwi["ingredients"])
        self.assertIn("на глаз", kiwi["method"])
        self.assertNotIn("note", kiwi)
        sugar = next(i for i in kiwi["ingredients"] if i.get("byEye"))
        sugar.update(quantity=10, unit="г")
        with self.assertRaises(ValueError):
            resolve_catalogs(self.data)

    def test_warnings_follow_only_the_components_of_each_recipe(self):
        result = resolve_catalogs(self.data)
        drinks = {row["id"]: row for row in result["signature-cocktails"]}
        mixes = {row["cocktailId"]: row for row in result["premix-recipes"]}
        preps = {row["id"]: row for row in result["preparation-recipes"]}

        def ids(row):
            return [item["preparationId"] for item in row.get("reviews", [])]

        self.assertFalse(ids(drinks["spicy-daisy"]))
        self.assertFalse(ids(mixes["spicy-daisy"]))
        marmalade = preps["peach-marmalade"]
        water = next(i for i in marmalade["ingredients"] if i["name"] == "Вода")
        self.assertEqual((water["quantity"], water["unit"]), (120, "мл"))
        self.assertIn("желатин в 100 мл холодной воды", marmalade["method"])
        self.assertIn("пюре с сиропом и добавь 20 мл воды", marmalade["method"])
        self.assertNotIn("peach-marmalade", ids(drinks["blossom-spritz"]))
        whisky = preps["whisky-walnut"]
        nuts = next(i for i in whisky["ingredients"] if i["name"] == "Ядра грецкого ореха")
        self.assertEqual((nuts["quantity"], nuts["unit"]), (50, "г"))
        self.assertNotIn("перегородк", str(whisky).lower())
        chocolate = preps["walnut-chocolate"]
        self.assertIn({"ingredientId": "kandurin", "name": "Кандурин", "byEye": True}, chocolate["ingredients"])
        self.assertNotIn("note", chocolate)
        self.assertNotIn("walnut-chocolate", ids(drinks["nut-fashion"]))
        self.assertFalse(ids(mixes["nut-fashion"]))
        self.assertNotIn("ароматизатор", preps["rum-toasted-coconut"]["method"].lower())
        self.assertNotIn("chip-kiwi", ids(drinks["sage-sour"]))
        self.assertFalse(ids(drinks["toasted-highball"]))
        self.assertFalse(ids(mixes["toasted-highball"]))
        self.assertNotIn("fondant-coin", ids(drinks["cherry-sherry"]))
        self.assertFalse(ids(mixes["cherry-sherry"]))
        for key in ("sugar-syrup", "lemon-superjuice", "base-green", "base-yellow", "base-red"):
            self.assertNotIn("potassium-sorbate-solution", ids(preps[key]))
        self.assertFalse(ids(preps["tincture-apple"]))
        self.assertNotIn("blockCalculation", preps["tincture-apple"])
        self.assertNotIn("cordial-almond", ids(drinks["almond-rocks"]))
        self.assertNotIn("cordial-almond", ids(mixes["almond-rocks"]))

    def test_lemon_juice_fixed_yield(self):
        catalogs = resolve_catalogs(self.data)
        juice = next(r for r in catalogs["preparation-recipes"] if r["id"] == "lemon-fresh")
        self.assertEqual((juice.get("yieldQty"), juice["unit"]), (350, "мл"))
        self.assertEqual(juice["ingredients"], [{"ingredientId": "svezhie-limony", "name": "Свежие лимоны", "quantity": 1000, "unit": "г"}])
        self.assertEqual((juice.get("storage"), juice.get("life")), ("Холодильник", "2 дня"))
        self.assertNotIn("lemon-fresh", checklist(catalogs))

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
        self.assertFalse(row.get("reviews"))
        self.assertEqual([r["preparationId"] for r in row["pitcher"]["reviews"]], ["base-green"])
        self.assertEqual(row["pitcher"]["reviews"][0]["note"], base["note"])

    def test_checklist_uses_recorded_issues_and_clears_resolved_fields(self):
        report = checklist(resolve_catalogs(self.data))
        self.assertNotIn("peach-marmalade", report)
        self.assertNotIn("fondant-coin", report)
        self.assertNotIn("cordial-almond", report)
        self.assertNotIn("cordial-pineapple", report)
        self.assertIn("## Заваривание чая (0)", report)
        tea = next(row for row in self.data["signature-cocktails"] if row["menuGroup"] == "teas")
        del tea["method"]
        self.assertIn("Уточнить способ заваривания", checklist(resolve_catalogs(self.data)))
        fresh = next(row for row in self.data["preparation-recipes"] if row["id"] == "lemon-fresh")
        del fresh["life"]
        place = fresh.pop("storage")
        self.assertRegex(checklist(resolve_catalogs(self.data)), r"lemon-fresh.*срок хранения и условия хранения")
        fresh["storage"] = place
        storage = checklist(resolve_catalogs(self.data)).split("## Хранение")[1]
        self.assertRegex(storage, r"lemon-fresh.*срок хранения")
        self.assertNotRegex(storage, r"lemon-fresh.*условия хранения")
        self.assertNotIn("potassium-sorbate-solution", storage)

    def test_tea_water_is_added_to_the_final_volume(self):
        teas = [r for r in self.data["signature-cocktails"] if r["menuGroup"] == "teas"]
        for tea in teas:
            with self.subTest(tea=tea["id"]):
                self.assertEqual(tea["ingredients"][-1], {"ingredientId": "voda", "amount": "до 850 мл"})
                self.assertEqual(tea["method"], "Долей воду температурой 100 °C до общего объёма 850 мл. Провари смесь стимером.")
                self.assertNotIn("note", tea)
        teas[0]["ingredients"][-1]["amount"] = "до 900 мл"
        with self.assertRaisesRegex(ValueError, "amount"):
            resolve_catalogs(self.data)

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
            self.assertEqual(serving["ingredients"][-1], {"ingredientId": "sodovaya", "name": "Содовая", "amount": "доверху"})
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

class IngredientLibraryTests(unittest.TestCase):
    def test_library_drives_allergen_status_and_names(self):
        data = load_catalogs(DATA)
        milk = next(item for item in data["ingredients"] if item["name"] == "Сливки")
        milk["name"] = "Сливки для теста"
        menus = resolve_catalogs(data)
        alexander = next(row for row in menus["cocktails"] if row["id"] == "alexander")
        self.assertIn(milk["name"], [p["name"] for p in alexander["ingredients"]])
        self.assertEqual(alexander["allergenStatus"], "declared")
        self.assertIn("молоко", alexander["allergenNotice"]["declared"])
        data["ingredients"].remove(milk)
        with self.assertRaisesRegex(ValueError, "ingredientId"):
            resolve_catalogs(data)

    def test_every_serving_has_status(self):
        for rows in resolve_catalogs(load_catalogs(DATA)).values():
            for record in rows:
                for serving in [record, record.get("pitcher",record)]:
                    self.assertIn(serving["allergenStatus"], ("declared","check","unknown"))
                    self.assertEqual(set(serving["allergenNotice"]), {"declared", "risks", "check"})
