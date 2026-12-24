"""Checks on the actual output, including deployment below a URL prefix."""
import hashlib
import json
import re
import unittest
from collections import Counter
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"
WEB = ROOT / "web"


class StaticSite(unittest.TestCase):
    def test_license_matches_source_and_readme(self):
        license_file = ROOT / "LICENSE"
        self.assertEqual((SITE / "LICENSE.txt").read_bytes(), license_file.read_bytes())
        authors = "Viktor Kutsenko & Artem Poluboyartsev"
        self.assertIn(authors, license_file.read_text(encoding="utf-8").splitlines()[0])
        self.assertIn(authors, (ROOT / "README.md").read_text(encoding="utf-8"))

    def test_sections_and_shared_menu(self):
        pages = list(SITE.rglob("index.html"))
        self.assertEqual(len(pages), 27)
        for name in ("premixes", "preparations"):
            canonical = SITE / "tools" / name / "index.html"
            old = SITE / "signature-cocktails" / name / "index.html"
            self.assertTrue(canonical.exists())
            self.assertEqual(canonical.read_bytes(), old.read_bytes())
        self.assertEqual(len(list(SITE.glob("topics/*/index.html"))), 18)
        for page in pages:
            html = page.read_text(encoding="utf-8")
            self.assertEqual(html.count("<h1"), 1, page)
            header = html.split("</header>")[0]
            self.assertEqual(header.count('class="header__link"'), 5, page)
            for label in ("Обучение", "Классические коктейли", "Авторское меню", "Меню бара", "Рабочие инструменты"):
                self.assertIn(label, header)

    def test_internal_links_and_topic_anchors(self):
        for page in SITE.rglob("index.html"):
            html = page.read_text(encoding="utf-8")
            base = "/bar/" + page.relative_to(SITE).as_posix()
            for link in re.findall(r'(?:href|src|data-source)="([^"]+)"', html):
                url = urlsplit(urljoin(base, link))
                if url.netloc:
                    continue
                self.assertTrue(url.path.startswith("/bar/"), (page, link))
                target = SITE / url.path[5:]
                if target.is_dir():
                    target /= "index.html"
                self.assertTrue(target.is_file(), (page, link))
                if not url.fragment or f'id="{url.fragment}"' in target.read_text(encoding="utf-8"):
                    continue
                if target == SITE / "tools/preparations/index.html":
                    # Individual cards are rendered from JSON after load.
                    recipes = json.loads((SITE / "preparation-recipes.json").read_text(encoding="utf-8"))
                    self.assertIn(url.fragment, {r["id"] for r in recipes})
                else:
                    self.fail(f"Missing anchor {link} linked from {page}")

    def test_bar_menu(self):
        from scripts.bar_catalog import load_bar_menu
        groups = load_bar_menu()
        html = (SITE / "bar-menu/index.html").read_text(encoding="utf-8")
        items = [item for group in groups for item in group["items"]]
        self.assertEqual(len(groups), 13)
        self.assertEqual(len(items), 84)
        self.assertEqual(Counter(s["ml"] for item in items for s in item["servings"]),
                         {40: 51, 80: 2, 125: 11, 750: 29, None: 2})
        for ml, count in [(40, 51), (80, 2), (125, 11), (750, 29)]:
            self.assertEqual(html.count(f'class="bar-menu-item__volume">{ml} мл'), count)
        self.assertEqual(html.count('class="bar-menu-item__volume">Объём уточнить'), 2)
        self.assertEqual(html.count("<template>"), len(items))
        self.assertEqual(len(set(row["about"] for row in items)), len(items))
        for item in items:
            path = SITE / "bottles" / (item["id"] + ".webp")
            self.assertEqual(path.read_bytes()[8:12], b"WEBP")
            self.assertIn(f'../bottles/{path.name}?v=', html)

    def test_complete_recipe_data_and_unique_ids(self):
        for name in ("cocktails", "signature-cocktails", "premix-recipes", "preparation-recipes"):
            source = WEB / "data" / f"{name}.json"
            self.assertTrue(source.is_file(), name)
            count = len(json.loads(source.read_text(encoding="utf-8")))
            self.assertGreater(count, 0)
            recipes = json.loads((SITE / source.name).read_text(encoding="utf-8"))
            self.assertEqual(len(recipes), count)
            field = "name" if name == "premix-recipes" else "id"
            self.assertEqual(len({record[field] for record in recipes}), count)
            for record in recipes:
                self.assertTrue(record["ingredients"])
                if name == "premix-recipes":
                    self.assertGreaterEqual(len(record["ingredients"]), 2)
                    self.assertTrue(all(i["ml"] > 0 for i in record["ingredients"]))

    def test_iba_groups_and_sources(self):
        classics = json.loads((SITE / "cocktails.json").read_text(encoding="utf-8"))
        groups = {r["id"]: r.get("ibaGroup") for r in classics}
        self.assertEqual(Counter(groups.values()), {"unforgettables": 34, "contemporary": 34, "new-era": 34})
        self.assertEqual(groups["dry-martini"], "unforgettables")
        self.assertEqual(groups["lemon-drop-martini"], "contemporary")
        self.assertEqual(groups["french-martini"], "new-era")
        urls = {r["sourceUrl"] for r in classics}
        self.assertEqual(len(urls), len(classics))
        for url in urls:
            self.assertTrue(url.startswith("https://iba-world.com/iba-cocktail/"), url)

    def test_iba_photos(self):
        classics = json.loads((SITE / "cocktails.json").read_text(encoding="utf-8"))
        for drink in classics:
            path = f'cocktail-photos/{drink["id"]}.webp'
            data = (SITE / path).read_bytes()
            self.assertEqual(data[8:12], b"WEBP", path)
            self.assertEqual(drink["photo"], f"{path}?v={hashlib.sha256(data).hexdigest()[:16]}")
        signature = json.loads((SITE / "signature-cocktails.json").read_text(encoding="utf-8"))
        self.assertFalse(any("photo" in drink for drink in signature))

    def test_iba_filters_only_in_classics(self):
        classic = (SITE / "cocktails/index.html").read_text(encoding="utf-8")
        signature = (SITE / "signature-cocktails/index.html").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r'data-iba="([^"]+)"', classic),
                         ["all", "unforgettables", "contemporary", "new-era"])
        self.assertNotIn("data-iba=", signature)
        self.assertEqual(re.findall(r'data-menu="([^"]+)"', signature),
                         ["all", "cocktails", "lemonades", "teas"])
        self.assertNotIn('data-menu=', classic)

    def test_preparation_links_and_card_details(self):
        def recipes(name):
            return json.loads((SITE / (name + ".json")).read_text(encoding="utf-8"))

        preps = recipes("preparation-recipes")
        names = {p["id"]: p["name"] for p in preps}
        self.assertEqual(len(set(names.values())), len(preps))
        for prep in preps:
            if prep["group"] == "Кордиалы":
                self.assertIn(prep["ingredients"][0]["name"], names.values())
        aliases = {alias for p in preps for alias in p.get("aliases", [])}
        self.assertTrue({"Джин с перцем", "Виски на корице", "Пена банан-ваниль"} <= aliases)
        drinks = recipes("signature-cocktails")
        mixes = {mix["name"]: mix for mix in recipes("premix-recipes")}
        for drink in drinks:
            self.assertEqual(len(drink["tastingNotes"]), 2)
            mix = mixes.get(drink["russian"] + " / " + drink["name"])
            if mix:
                self.assertTrue({i["name"] for i in mix["ingredients"]} <=
                                {i["name"] for i in drink["ingredients"]})
            for recipe in (drink, mix) if mix else (drink,):
                for part in recipe["ingredients"]:
                    if "preparationId" in part or part["name"] in names.values():
                        self.assertEqual(names[part["preparationId"]], part["name"])
        for drink in recipes("cocktails"):
            self.assertIn(len(drink["highlights"]), (2, 3))

    def test_asset_versions_match_built_files(self):
        for page in SITE.rglob("index.html"):
            html = page.read_text(encoding="utf-8")
            links = re.findall(r'(?:href|src)="([^"]+\.(?:css|js)(?:\?[^"]*)?)"', html)
            has_calculator = page.parent.name in ("premixes", "preparations")
            expected = 6 + int(has_calculator) - int(page.parent.name == "favorites")
            self.assertEqual(len(links), expected, page)
            self.assertIn("header.js?", links[1])
            self.assertIn("bar.js?", links[2])
            self.assertIn("directory.js?", links[3])
            self.assertIn("offline.js?", links[-1])
            if has_calculator:
                self.assertIn("calculator.js?", links[4])
            links.append(re.search(r'data-index="([^"]+)"', html)[1])
            if page.parent.name in ("cocktails", "signature-cocktails", "premixes", "preparations"):
                sources = re.findall(r'data-source="([^"]+)"', html)
                self.assertEqual(len(sources), 1, page)
                links.extend(sources)
            links.extend(re.findall(r'src="([^"]+\.webp\?[^"]*)"', html))
            for link in links:
                url = urlsplit(link)
                asset = page.parent / url.path
                digest = hashlib.sha256(asset.read_bytes()).hexdigest()[:16]
                self.assertEqual(url.query, f"v={digest}", (page, link))

    def test_block_scripts_and_styles_reach_the_browser(self):
        for name in ("directory", "offline", "header", "bar", "bar-menu", "library", "outline", "cocktails", "calculator", "premixes", "preparations"):
            script = WEB / "blocks" / name / f"{name}.js"
            self.assertTrue(script.is_file(), name)
            self.assertEqual(script.read_bytes(), (SITE / script.name).read_bytes())
        css = (SITE / "style.css").read_text(encoding="utf-8")
        for selector in (".recipe__title", ".premixes__result", ".preparations__card",
                         ".catalog-filters__button", ".cocktails__heading"):
            self.assertTrue(selector in css, selector)

    def test_only_static_sections_remain(self):
        for name in ("app.py", "checklist_service.py", "schedule_service.py", "checklist_sync.py",
                     "Dockerfile", "amvera.yaml", "questions.txt", "requirements.txt"):
            self.assertFalse((ROOT / name).exists(), name)
        for folder in ("attest", "results", "schedule", "checklists"):
            self.assertFalse((WEB / folder).exists(), folder)
            self.assertFalse((SITE / folder).exists(), folder)
        for path in SITE.rglob("*"):
            if path.is_file():
                if path == SITE / "_headers":
                    continue
                # Finder and Explorer can add metadata after a local build.
                if path.name in {".DS_Store", "Thumbs.db", "desktop.ini"}:
                    continue
                self.assertIn(path.suffix, {".json", ".html", ".js", ".css", ".woff", ".webp", ".svg", ".txt", ".webmanifest", ".png"}, path)
                if path.suffix in {".html", ".js"}:
                    self.assertNotRegex(path.read_text(encoding="utf-8"), r"/(api|attest|results|schedule|checklists)/")

    def test_navigation_covers_every_heading(self):
        for lesson in SITE.glob("topics/*/index.html"):
            html = lesson.read_text(encoding="utf-8")
            anchors = re.findall(r'<h[23] id="([^"]+)"', html.split('<article ')[1])
            self.assertGreater(len(anchors), 0)
            self.assertEqual(len(set(anchors)), len(anchors), lesson)
            self.assertEqual(re.findall(r'href="#(section-[^"]+)"', html), anchors, lesson)

    def test_build_root_has_normal_directory_permissions(self):
        # The staging directory itself is private, but the output must follow umask.
        self.assertEqual(SITE.stat().st_mode & 0o777, (SITE / "topics").stat().st_mode & 0o777)
