import unittest
from scripts.check_menu import differences, expand_ranges, extract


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
