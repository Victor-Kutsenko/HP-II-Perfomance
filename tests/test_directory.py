import json
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / '_site'


class DirectoryTests(unittest.TestCase):
    def test_index_covers_all_records_and_has_valid_relations(self):
        rows = json.loads((SITE / 'directory.json').read_text(encoding='utf-8'))
        items = {row['key']: row for row in rows}
        self.assertEqual(len(items), 18 + 102 + 18 + 89 + 38 + 10)
        self.assertIn('prep:potassium-sorbate-solution', items['prep:sugar-syrup']['related'])
        self.assertEqual(len(items), len(rows))
        self.assertIn('bar:campari', items['classic:negroni']['related'])
        self.assertIn('classic:americano', items['bar:campari']['related'])
        self.assertIn('topic:amaro', items['bar:campari']['related'])
        self.assertIn('bar:bombay-sapphire', items['topic:gin']['related'])
        self.assertIn('classic:negroni', items['topic:gin']['related'])
        self.assertIn('classic:irish-coffee', items['topic:coffee']['related'])
        self.assertIn('classic:porto-flip', items['topic:fortified']['related'])
        for key, row in items.items():
            self.assertRegex(key, r'^(classic|signature|bar|prep|premix|topic):[a-z0-9-]+$')
            for other in row['related']:
                self.assertIn(key, items[other]['related'])
