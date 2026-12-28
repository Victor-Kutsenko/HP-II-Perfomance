import json
import unittest
from pathlib import Path

from scripts.bar_catalog import load_bar_menu
from scripts.bar_sources import DOC, MARKER, render
from scripts.catalog_data import load_catalogs, resolve_catalogs
from scripts.offline import release_version

ROOT = Path(__file__).resolve().parents[1]


class StaffTests(unittest.TestCase):
    def test_release(self):
        package = json.loads((ROOT / "package.json").read_text())
        lock = json.loads((ROOT / "package-lock.json").read_text())
        self.assertEqual(package["version"], lock["version"])
        self.assertEqual(package["version"], lock["packages"][""]["version"])
        release = release_version()
        self.assertIn("release: '" + release + "'", (ROOT / "_site/sw.js").read_text())

        for path in (ROOT / "_site").rglob("*.html"):
            button = path.read_text().split('class="offline__button offline__save"')[1].split("</button>")[0]
            self.assertIn(f"v{release} ·", button, path)

    def test_readme_matches_catalogs(self):
        from scripts.menu_stats import update
        content = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertEqual(update(content), content)

    def test_sources_current(self):
        self.assertEqual(MARKER + DOC.read_text().split(MARKER)[1], render(load_bar_menu()))

    def test_ingredient_notes_and_nested_recipes(self):
        menus = resolve_catalogs(load_catalogs(ROOT / 'web/data'))
        for rows in menus.values():
            for row in rows:
                self.assertEqual(set(row['allergenNotice']), {'declared', 'risks', 'check'})
        classic = {r['id']: r['allergenNotice']['declared'] for r in menus['cocktails']}
        self.assertIn('молоко', classic['alexander'])
        self.assertNotIn('молоко', classic['pina-colada'])
        self.assertIn('при добавлении белка', classic['illegal'])
        self.assertIn('сельдерей', classic['bloody-mary'])
        for key in ('signature-cocktails', 'premix-recipes'):
            nut = next(r for r in menus[key] if r.get('id', r.get('cocktailId')) == 'nut-fashion')
            self.assertIn('грецкий орех', nut['allergenNotice']['declared'])
