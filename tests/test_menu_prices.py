import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch

from scripts.check_menu import GIN, TEQUILA, TINCTURES, compare, differences, expand_ranges, extract


class ExternalMenuTests(unittest.TestCase):
    def compare_rows(self, sections, catalog=()):
        html = []
        for record, names in sections.items():
            html.append(f'<div class="t-rec" id="{record}">')
            for y, name in enumerate(names, 1):
                for x, text in ((300, name), (700, '40 мл'), (830, '340.-')):
                    html.append(f'<div data-elem-type="text" data-field-top-value="{y * 100}" '
                                f'data-field-left-value="{x}">{text}</div>')
            html.append('</div>')
        items = [{'name': name, 'id': name, 'servings': [{'ml': ml, 'price': price}]}
                 for name, ml, price in catalog]
        output = StringIO()
        with patch('scripts.check_menu.RECORDS', tuple(sections)), redirect_stdout(output), \
                patch('scripts.check_menu.load_bar_menu', return_value=[{'items': items}]):
            diff = compare(''.join(html))
        return diff, output.getvalue()

    def test_only_the_six_agreed_rows_are_reported_as_exceptions(self):
        sections = {TEQUILA: ['Tier', 'Arette Reposado'], GIN: ['Bosford Gin'],
                    TINCTURES: ['Сливовая', 'Смородиновая', 'Сливочная лимончелло']}
        diff, report = self.compare_rows(sections)
        self.assertEqual(diff, [])
        self.assertIn('Согласованные исключения во внешнем меню — 6', report)
        for names in sections.values():
            for name in names:
                self.assertIn(f'{name} — 40 мл, 340 ₽', report)

    def test_other_rows_and_real_changes_remain_differences(self):
        diff, report = self.compare_rows(
            {TINCTURES: ['Сливовая', 'Вишнёвая'], GIN: ['Tier', 'Bosford Gin Pink', 'Gin A', 'Gin B']},
            [('Gin A', 40, 390), ('Gin B', 50, 340), ('Gin C', 40, 340)])
        self.assertEqual({line.split()[0] for line in diff}, {'вишневая', 'tier', 'bosfordginpink', 'gina', 'ginb', 'ginc'})
        self.assertIn('Сливовая', report)
        self.assertNotIn('Смородиновая', report)

    def test_returning_to_the_catalog_restores_price_checks(self):
        diff, report = self.compare_rows({TEQUILA: ['Tier']}, [('Tier', 40, 940)])
        self.assertEqual(len(diff), 1)
        self.assertIn('940', diff[0])
        self.assertNotIn('исключения', report)

    def test_duplicate_exceptions_still_fail_validation(self):
        with self.assertRaisesRegex(ValueError, 'Повтор названия'):
            self.compare_rows({TEQUILA: ['Tier'], GIN: ['Tier']})


class PriceTests(unittest.TestCase):
    def test_range_price_applies_unless_a_flavor_has_its_own_price(self):
        from scripts.bar_catalog import load_bar_menu
        items = [item for group in load_bar_menu() for item in group['items']]
        prices = {'soju': [(40, 390)], 'jinropeach': [(40, 490)], 'fernetbranca': [(40, 540)]}
        expanded = expand_ranges(prices, items)
        self.assertNotIn('soju', expanded)
        self.assertEqual(expanded['jinroplum'], [(40, 390)])
        self.assertEqual(expanded['jinropeach'], [(40, 490)])
        self.assertEqual(expanded['fernetbranca'], [(40, 540)])
        self.assertEqual(expanded['brancamenta'], [(40, 540)])
        self.assertEqual(expand_ranges({'jinropeach': [(40, 490)]}, items), {'jinropeach': [(40, 490)]})

    def test_fruko_range_preserves_individual_prices(self):
        from scripts.bar_catalog import load_bar_menu
        items = [item for group in load_bar_menu() for item in group['items']]
        prices = expand_ranges({'frukoschulz': [(40, 390)], 'frukoschulzcoffee': [(40, 440)]}, items)
        self.assertEqual(len(prices), 11)
        self.assertEqual(prices['frukoschulzcoffee'], [(40, 440)])
        self.assertEqual(prices['frukoschulzcremedecassis'], [(40, 390)])
        self.assertNotIn('frukoschulz', prices)

    def test_menu_short_names_match_specific_bottles(self):
        from scripts.bar_catalog import load_bar_menu
        items = [item for group in load_bar_menu() for item in group['items']]
        prices = {'frapinvs': [(40, 1490)], 'ginato': [(40, 940)], 'ukiyo': [(40, 1290)]}
        self.assertEqual(expand_ranges(prices, items), {
            'frapinvs1270grandechampagne': [(40, 1490)],
            'ginatomelograno': [(40, 940)], 'ginatopompelmo': [(40, 940)],
            'ukiyojapaneseblossomgin': [(40, 1290)], 'ukiyojapaneseyuzugin': [(40, 1290)],
        })

    def test_el_candado_recognizes_menu_name_and_accents(self):
        def sherry(name, price=1390):
            return extract([(100, 300, name), (100, 700, '80 мл'), (100, 830, f'{price}.-')], False)

        expected = sherry('Valdespino El Candado Pedro Ximénez Sherry')
        for name in ('Pedro Ximenez', 'Pedro Ximénez', 'Valdespino El Candado Pedro Ximenez Sherry'):
            self.assertEqual(sherry(name), expected)
            self.assertEqual(len(differences(expected, sherry(name, 1490))), 1)
        self.assertNotEqual(sherry('Lustau San Emilio'), expected)

    def test_kopke_price_check_recognizes_menu_and_label_spellings(self):
        def port(name, price=990):
            return extract([(100, 300, name), (100, 700, '80 мл'), (100, 830, f'{price}.-')], False)

        expected = port('Kopke Fine Ruby Porto')
        for name in ('Kopke Porto', 'Kopke Fine Rubi Porto'):
            self.assertEqual(port(name), expected)
            self.assertEqual(len(differences(expected, port(name, 1000))), 1)
        self.assertNotEqual(port('Kopke Reserve Ruby'), expected)

    def test_confirmed_martini_servings_do_not_override_explicit_menu_values(self):
        for name in ('Martini ASTI DOC', 'Martini Asti DOCG', 'Martini Prosecco DOC'):
            cells = [(200, 300, name), (205, 780, '1080.-')]
            self.assertEqual(list(extract(cells, True).values()), [[(187, 1080)]])
            self.assertEqual(list(extract(cells + [(205, 700, '200 мл')], True).values()), [[(200, 1080)]])

    def test_asti_old_name_matches_without_hiding_price_changes(self):
        expected = extract([(200, 300, 'Martini Asti DOCG'), (205, 780, '1080.-')], True)
        old = (200, 300, 'Martini ASTI DOC')
        self.assertEqual(differences(expected, extract([old, (205, 780, '1080.-')], True)), [])
        self.assertEqual(len(differences(expected, extract([old, (205, 780, '1150.-')], True))), 1)

    def test_compare_without_rewriting(self):
        old = {'a': [(40, 350)], 'b': [(80, 450)]}
        new = {'a': [(40, 450)], 'c': [(125, 700), (750, 3700)]}
        self.assertEqual(len(differences(old, new)), 3)
        self.assertEqual(old['a'], [(40, 350)])

    def test_layout_and_unconfirmed_servings(self):
        prices = extract([(108, 830, '390.-'), (113, 760, '40мл'), (102, 300, 'Martini Fiero')], False)
        self.assertEqual(prices, {'martinifiero': [(40, 390)]})
        wines = extract([(200, 300, 'A'), (205, 780, '790.-/4400.-'),
                         (300, 300, 'B'), (305, 780, '1080.-')], True)
        self.assertEqual(wines, {'a': [(125, 790), (750, 4400)], 'b': [(None, 1080)]})
        with self.assertRaises(ValueError):
            extract([(108, 830, '390.-')], False)

    def test_old_spellings_still_identify_the_same_products(self):
        from scripts.check_menu import normalize
        for old, new in [('Sarti Rose', 'Sarti Rosa'), ('Espolon Anejo', 'Espolòn Añejo'),
                         ('Macallan 12', 'The Macallan Double Cask 12 Y.O.'),
                         ('The Macallan 12', 'The Macallan Double Cask 12 Y.O.'),
                         ('The Macallan 12 Y.O.', 'The Macallan Double Cask 12 Y.O.'),
                         ('Henri Borgeois "La Demoiselle De Bourgeois"', 'Henri Bourgeois La Demoiselle de Bourgeois'),
                         ('Geoffrey "Rose de Saignee"', 'Geoffroy Rosé de Saignée')]:
            self.assertEqual(normalize(old), normalize(new))
