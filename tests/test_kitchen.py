"""Small offline sample of restaurant menu links, including unrelated sections."""
import json
import unittest

from scripts.bar_catalog import DATA, load_bar_menu
from scripts.check_kitchen import compare, drinks_by_dish, parse_dishes, validate_sources


HTML = """
<a href="#popup:promo">Реклама</a>
<h2 class="tn-atom">Закуски</h2>
<a href="#popup:SEPT2026-TUNA"><img></a>
<a href="#popup:SEPT2026-TUNA">180&nbsp;г</a>
<a href="#popup:SEPT2026-TUNA">850</a>
<a href="#popup:SEPT2026-TUNA">ТАР-ТАР <br/> ИЗ ТУНЦА</a>
<h2>САЛАТЫ</h2>
<a href="#popup:greek">Греческий</a>
<h2>Супы</h2>
<a href="#popup:ramen"><span>Рамен</span> с сыром</a>
<h2>АВТОРСКИЕ КОКТЕЙЛИ</h2>
<a href="#popup:spritz">Спритц</a>
"""


class KitchenTests(unittest.TestCase):
    def test_only_dish_names_between_headings(self):
        self.assertEqual(parse_dishes(HTML), {
            "SEPT2026-TUNA": "ТАР-ТАР ИЗ ТУНЦА", "greek": "Греческий", "ramen": "Рамен с сыром"
        })

    def test_do_not_report_removals_for_unreadable_menu(self):
        for html in ("", HTML.replace("Закуски", ""), HTML.replace("АВТОРСКИЕ КОКТЕЙЛИ", ""),
                     HTML.replace("#popup:", "#modal:"), HTML.replace("#popup:ramen", "#popup:greek"),
                     HTML.replace("ТАР-ТАР <br/> ИЗ ТУНЦА", "")):
            with self.subTest(html=html), self.assertRaises(ValueError):
                parse_dishes(html)

    def test_changes_by_popup_include_drink_names(self):
        dishes = {"tuna": "Тартар из тунца", "salad": "Греческий салат",
                  "steak": "Стейк", "herbs": "Зелень"}
        sources = {"tuna": {"popup": "SEPT2026-TUNA"}, "salad": {"popup": "greek", "name": "Греческий"},
                   "steak": {"popup": "steak"}, "herbs": {"popup": "herbs"}}
        drinks = {"tuna": ["Белое"], "salad": ["Розе", "Джин"], "steak": ["Красное"], "herbs": []}
        actual = parse_dishes(HTML.replace("Греческий", "Греческий с сыром"))
        diff = compare(actual, dishes, sources, drinks)
        self.assertEqual(len(diff), 4)
        self.assertRegex("\n".join(diff), r"Переименовано.*Греческий.*Греческий с сыром.*Розе, Джин")
        self.assertRegex("\n".join(diff), r"Убрано.*Стейк.*Красное")
        self.assertRegex("\n".join(diff), r"Убрано.*Зелень.*нет")
        self.assertRegex("\n".join(diff), r"Новое.*Рамен с сыром")
        actual["greek"] = "Греческий"
        self.assertEqual(len(compare(actual, dishes, sources, drinks)), 3)

    def test_real_catalog_has_valid_sources_and_preserves_unused_dishes(self):
        catalog = json.loads((DATA / "menu-pairings.json").read_text(encoding="utf-8"))
        dishes, sources = catalog["dishes"], catalog["menuSource"]
        drinks = drinks_by_dish(dishes, load_bar_menu())
        self.assertEqual([key for key, names in drinks.items() if not names], ["eggplant"])
        actual = {ref["popup"]: ref.get("name", dishes[key]) for key, ref in sources.items()}
        self.assertEqual(compare(actual, dishes, sources, drinks), [])
        for ref in ({"popup": sources["wings"]["popup"]}, {"popup": " "}, {"popup": "egg", "name": ""}, {}):
            sources["eggplant"] = ref
            with self.subTest(ref=ref), self.assertRaises(ValueError):
                validate_sources(dishes, sources)
        del sources["eggplant"]
        with self.assertRaises(ValueError):
            validate_sources(dishes, sources)
