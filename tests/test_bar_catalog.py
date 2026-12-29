"""Price edits and lessons belong to independent catalogs joined by stable IDs."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.bar_catalog import DATA, load_bar_menu, load_products, rubles


class BarCatalogTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.menu = json.loads((DATA / "bar-menu.json").read_text(encoding="utf-8"))
        self.products = load_products()
        self.pairings = json.loads((DATA / "menu-pairings.json").read_text(encoding="utf-8"))
        (self.folder / "bar-products").mkdir()
        self.item = self.menu[0]["items"][0]
        self.product = next(row for row in self.products if row["id"] == self.item["id"])
        (self.folder / "preparation-recipes.json").write_bytes((DATA / "preparation-recipes.json").read_bytes())

    def load(self):
        for name, rows in (("bar-menu", self.menu), ("bar-products/test", self.products),
                           ("menu-pairings", self.pairings)):
            (self.folder / f"{name}.json").write_text(json.dumps(rows), encoding="utf-8")
        return load_bar_menu(self.folder)

    def test_menu_pairings_are_distinct_from_general_advice(self):
        item = self.load()[0]["items"][0]
        self.assertEqual(item["pairing"], self.product["pairing"])
        self.assertEqual(item["menuPairing"], [
            "Хрустящие креветки с соусом «Апельсиновый чили» — с тоником",
            "Страчателла с томатами — со льдом и содовой",
        ])
        for invalid in ([], [{"dish": "missing"}], [{"dish": "stracciatella", "note": " "}],
                        [{"dish": "stracciatella"}, {"dish": "stracciatella", "note": "ice"}],
                        [{"dish": key} for key in ("wings", "cheesecake", "salmon", "greek")]):
            self.pairings["drinks"][self.item["id"]] = invalid
            with self.assertRaisesRegex(ValueError, self.item["id"]):
                self.load()
        del self.pairings["drinks"][self.item["id"]]
        with self.assertRaisesRegex(ValueError, "menu-pairings"):
            self.load()

    def test_pairing_order_and_optional_notes(self):
        self.pairings["drinks"][self.item["id"]] = [
            {"dish": "salmon-pizza"}, {"dish": "greek", "note": "soda"}, {"dish": "wings"}
        ]
        item = self.load()[0]["items"][0]
        self.assertEqual(item["dishIds"], ["salmon-pizza", "greek", "wings"])
        self.assertEqual(item["dishNames"], [
            "Римская пицца с лососем", "Греческий салат", "Куриные крылья"
        ])
        self.assertEqual(item["menuPairing"], [
            "Римская пицца с лососем", "Греческий салат — с содовой", "Куриные крылья"
        ])

    def test_serving_notes_are_shared_and_validated(self):
        self.pairings["notes"]["tonic"] = "с другим тоником"
        items = {item["id"]: item for group in self.load() for item in group["items"]}
        for key in ("martini-fiero", "bombay-sapphire"):
            self.assertTrue(items[key]["menuPairing"][0].endswith(" — с другим тоником"))
        self.pairings["notes"]["tonic"] = " "
        with self.assertRaisesRegex(ValueError, "notes"):
            self.load()
        del self.pairings["notes"]["tonic"]
        with self.assertRaisesRegex(ValueError, "unknown.*tonic"):
            self.load()

    def test_pairings_use_standard_dishes_and_describe_the_drink(self):
        items = {item["id"]: item["menuPairing"] for group in self.load() for item in group["items"]}
        self.assertIn("Паста карбонара — в формате хайбола с содовой", items["dewars-12"])
        self.assertIn("Карпаччо из тунца — с охлаждённой водкой", items["grey-goose"])
        self.assertIn("Тыквенный пирог с цукатами и мороженым — с охлаждённым соджу",
                      items["jinro-peach"])
        for key, entries in self.pairings["drinks"].items():
            for entry in entries:
                note = self.pairings["notes"].get(entry.get("note"), "")
                self.assertNotRegex(note, r"^(?:немного |если )|с мягкой сальсой", key)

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

    def test_lesson_fields_and_wine_details_are_required(self):
        wine = next(row for row in self.products if row['type'] == 'Тихое вино')
        for row, fields in [
            (self.product, ('producer', 'materials', 'production', 'finish', 'pairing', 'guest')),
            (wine, ('temperature', 'acidity', 'tannins', 'appellation', 'sweetness')),
        ]:
            for field in fields:
                with self.subTest(field=field):
                    value = row.pop(field)
                    with self.assertRaisesRegex(ValueError, field):
                        self.load()
                    row[field] = value

    def test_edition_notes_are_separate_from_filter_values(self):
        self.product['strengthNote'] = 'Другой выпуск'
        with self.assertRaisesRegex(ValueError, 'conflicting strength'):
            self.load()
        del self.product['strengthNote']
        self.product['recipeIdeas'] = ['spritz', 'spritz']
        with self.assertRaisesRegex(ValueError, 'duplicate recipe'):
            self.load()

    def test_require_documented_product_sources(self):
        for field in ('photo', 'status', 'reviewed', 'materials'):
            with self.subTest(field=field):
                old = self.product['sources'].pop(field)
                with self.assertRaises(ValueError):
                    self.load()
                self.product['sources'][field] = old

    def test_allergens_need_a_reference(self):
        row = next(item for item in self.products if item['id'] == 'lab-40')
        row['sources'].pop('manufacturer', None)
        for field, value in [('declared', ['Молоко']), ('check', 'Сверь этикетку'),
                             ('risks', ['лактоза']), ('riskNote', 'Сверь выпуск')]:
            with self.subTest(field=field):
                row['composition'] = {'status': 'declared' if field == 'declared' else 'check',
                                      'sources': [{'kind':'manufacturer'}], 'teamVerified': False,
                                      'reviewed':'2026-12-27', field: value}
                with self.assertRaisesRegex(ValueError, 'invalid source URL'):
                    self.load()

    def test_secondary_source_supports_only_qualified_statements(self):
        row = next(item for item in self.products if item['id'] == 'carlo-alberto')
        row['sources'].pop('manufacturer', None)
        self.load()
        info = row['composition']
        info.update(declared=['яйцо'], status='declared')
        with self.assertRaisesRegex(ValueError, 'secondary declaration'):
            self.load()
        del info['declared']
        info['status'] = 'check'
        info['sources'][0]['url'] = 'https://example.org/unlisted'
        with self.assertRaisesRegex(ValueError, 'unlisted'):
            self.load()

    def test_conflicting_allergen_sources_must_be_distinct_and_listed_for_review(self):
        row = next(item for item in self.products if item['id'] == 'frapin-vs')['composition']
        first, second = row['sources']
        original = second['url']
        for invalid in [first['url'], 'https://example.org/unlisted']:
            second['url'] = invalid
            with self.assertRaisesRegex(ValueError, 'source'):
                self.load()
        second['url'] = original
        row['status'] = 'check'
        with self.assertRaisesRegex(ValueError, 'conflicting sources'):
            self.load()

    def test_allergen_statement_and_list_are_mutually_exclusive(self):
        row = next(item for item in self.products if item['id'] == 'bombay-sapphire')
        row['composition'].update(declared=['Молоко'], status='declared')
        with self.assertRaisesRegex(ValueError, 'conflicting declarations'):
            self.load()

    def test_validate_vintages(self):
        wine = next(row for row in self.products if row["id"] == "domini-veneti-valpolicella")
        records = wine["vintages"]
        first = records[0]
        for field, value in [("year", records[1]["year"]), ("year", "2024"), ("year", 0),
                             ("source", "javascript:void(0)"), ("source", ""), ("note", ""),
                             ("strength", 120), ("strength", True), ("approximate", "да")]:
            with self.subTest(field=field, value=value):
                records[0] = {**first, field: value}
                with self.assertRaises(ValueError):
                    self.load()
        records[0] = first
        self.product["vintages"] = records
        with self.assertRaisesRegex(ValueError, "vintages"):
            self.load()
        del self.product["vintages"]
        wine["strengthNote"] = "Сверить"
        with self.assertRaisesRegex(ValueError, "vintages"):
            self.load()

    def test_local_market_data(self):
        items = {r["id"]: r for group in self.load() for r in group["items"]}
        for key, strength in [("campari", 25), ("bombay-sapphire", 40), ("laphroaig-10", 40),
                              ("martini-asti", 7), ("martini-bianco", 14.9), ("martini-fiero", 15)]:
            self.assertEqual(items[key]["strength"], strength)
        for key, row in items.items():
            if key.startswith("martini-"):
                self.assertIn("E220", row["composition"]["riskNote"])
                self.assertIn(row["composition"]["sources"][0]["url"], row["sources"]["materials"])
            if key.startswith("fruko-schulz") and not key.endswith("-cacao"):
                self.assertEqual(row["region"], "Санкт-Петербург")
            if key == "soju" or key.startswith("jinro-"):
                self.assertIn("Ичхон", row["region"])
        self.assertIn("барбера", items["ginato"]["materials"])
        self.assertIn("санджовезе", items["ginato-pompelmo"]["materials"])
        self.assertEqual(items["domini-veneti-valpolicella"]["sweetness"], "Полусухое")
        self.assertEqual(items["paddle-creek-sauvignon-blanc"]["sweetness"], "Сухое")
