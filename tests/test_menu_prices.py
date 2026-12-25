import unittest
from scripts.check_menu import differences, extract


class PriceTests(unittest.TestCase):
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
