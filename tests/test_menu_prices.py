import unittest
from scripts.check_menu import differences, extract


class PriceTests(unittest.TestCase):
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
