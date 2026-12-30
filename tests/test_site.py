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
        self.assertEqual(len(pages), 28)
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
            for label in ("Теория", "Классические коктейли", "Авторское меню", "Меню бара", "Рабочие инструменты"):
                self.assertIn(label, header)

    def test_internal_links_and_topic_anchors(self):
        dynamic = {SITE / "tools/preparations/index.html": "preparation-recipes",
                   SITE / "cocktails/index.html": "cocktails",
                   SITE / "signature-cocktails/index.html": "signature-cocktails"}
        anchors = {path: {r["id"] for r in json.loads((SITE / f"{name}.json").read_text(encoding="utf-8"))}
                   for path, name in dynamic.items()}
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
                if target in anchors:
                    self.assertIn(url.fragment, anchors[target])
                else:
                    self.fail(f"Missing anchor {link} linked from {page}")

    def test_bar_selection_and_prices(self):
        from scripts.bar_catalog import load_bar_menu
        groups = load_bar_menu()
        items = {item["name"]: item for group in groups for item in group["items"]}
        self.assertNotIn("Настойки", {group["title"] for group in groups})
        for name in ("Tier", "Arette Reposado", "Bosford Gin", "Soju", "Mare", "Carlo Alberto", "Ginato", "UKIYO", "Frapin VS"):
            self.assertNotIn(name, items)
        for price, names in [
            (390, ["Jinro " + flavor for flavor in ("Grapefruit", "Green Grape", "Plum", "Strawberry", "Peach")]),
            (890, ["Beach House " + color + " Spiced" for color in ("Gold", "Pink", "White")]),
            (440, ["LAB №38 " + flavor for flavor in ("Ваниль — Бобы тонка", "Чёрная смородина — Бузина", "Клюква — Мята")]),
            (540, ["Fernet Branca", "Branca Menta"]),
            (790, ["Carlo Alberto Riserva White"]),
            (590, ["Dewar’s 8 Y.O. French Smooth"]),
            (940, ["Gin Mare Capri", "Ginato Melograno", "Ginato Pompelmo"]),
            (1290, ["UKIYO Japanese Blossom Gin", "UKIYO Japanese Yuzu Gin"]),
            (1490, ["Frapin VS 1270 Grande Champagne"]),
        ]:
            for name in names:
                with self.subTest(name=name):
                    self.assertEqual(items[name]["servings"], [{"ml": 40, "price": price}])
                    self.assertNotIn("assorted", items[name])
                    self.assertNotIn("example", items[name])

    def test_confirmed_bar_bottles(self):
        from scripts.bar_catalog import load_bar_menu
        items = {r["id"]: r for group in load_bar_menu() for r in group["items"]}
        self.assertEqual(items["macallan-12"]["strength"], 40)
        flavors = {r["name"].removeprefix("Fruko Schulz "): r for key, r in items.items()
                   if key.startswith("fruko-schulz")}
        self.assertEqual(set(flavors), {"Amaretto", "Blue Curaçao", "Coffee", "Triple Sec",
                                        "White Cacao", "Brown Cacao", "Crème de Cassis", "Green Mint",
                                        "Cherry Brandy", "Peach", "Apricot Brandy"})
        self.assertEqual(flavors["Amaretto"]["id"], "fruko-schulz")
        self.assertEqual(flavors["Crème de Cassis"]["strength"], 19)
        self.assertEqual(flavors["Cherry Brandy"]["strength"], 25)
        for row in flavors.values():
            self.assertEqual(row["country"], "Россия")
            self.assertEqual(row["servings"], [{"ml": 40, "price": 390}])
            self.assertNotIn("assorted", row)

    def test_bar_menu(self):
        from scripts.bar_catalog import load_bar_menu
        groups = load_bar_menu()
        html = (SITE / "bar-menu/index.html").read_text(encoding="utf-8")
        items = [item for group in groups for item in group["items"]]
        self.assertEqual(len(groups), 12)
        self.assertEqual(len(items), 99)
        self.assertEqual(Counter(s["ml"] for item in items for s in item["servings"]),
                         {40: 66, 80: 2, 125: 11, 187: 2, 750: 29})
        for ml, count in [(40, 66), (80, 2), (125, 11), (187, 2), (750, 29)]:
            self.assertEqual(html.count(f'class="bar-menu-item__volume">{ml} мл'), count)
        self.assertNotIn('Объём уточнить', html)
        data = (SITE / "bar-lessons.json").read_bytes()
        lessons = {record["id"]: record for record in json.loads(data)}
        self.assertEqual(set(lessons), {item["id"] for item in items})
        self.assertIn(f'../bar-lessons.json?v={hashlib.sha256(data).hexdigest()[:16]}', html)
        self.assertEqual(html.count('class="bar-menu-item__card"'), len(items))
        self.assertEqual(len(set(row["about"] for row in items)), len(items))
        for item in items:
            path = SITE / "bottles" / (item["id"] + ".webp")
            self.assertEqual(path.read_bytes()[8:12], b"WEBP")
            lesson = lessons[item["id"]]
            self.assertEqual(lesson["photo"], f'bottles/{path.name}?v={hashlib.sha256(path.read_bytes()).hexdigest()[:16]}')
            self.assertEqual(lesson["about"], item["about"])
            self.assertNotIn(item["about"], html)

    def test_complete_recipe_data_and_unique_ids(self):
        for name in ("cocktails", "signature-cocktails", "premix-recipes", "preparation-recipes"):
            source = WEB / "data" / f"{name}.json"
            sources = list((WEB / "data/signature-menu").glob("*.json")) if name == "signature-cocktails" else [source]
            count = sum(len(json.loads(path.read_text(encoding="utf-8"))) for path in sources)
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

    def test_drink_photos(self):
        paths = set()
        for catalog in ("cocktails", "signature-cocktails"):
            for drink in json.loads((SITE / f"{catalog}.json").read_text(encoding="utf-8")):
                path = f'cocktail-photos/{drink["id"]}.webp'
                self.assertNotIn(path, paths)
                paths.add(path)
                data = (SITE / path).read_bytes()
                self.assertEqual(data[8:12], b"WEBP", path)
                self.assertEqual(drink["photo"], f"{path}?v={hashlib.sha256(data).hexdigest()[:16]}")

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
            expected = 7 + int(has_calculator) - int(page.parent.name == "favorites")
            self.assertEqual(len(links), expected, page)
            self.assertIn("header.js?", links[1])
            self.assertIn("bar.js?", links[2])
            self.assertIn("search.js?", links[3])
            self.assertIn("directory.js?", links[4])
            self.assertIn("offline.js?", links[-1])
            if has_calculator:
                self.assertIn("calculator.js?", links[5])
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
        for name in ("directory", "offline", "header", "bar", "search", "bar-menu", "library", "outline", "cocktails", "calculator", "premixes", "preparations"):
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
                    content = path.read_text(encoding="utf-8")
                    if path.suffix == ".html":
                        # External references (e.g. IWSC /results/) are not routes on this site.
                        content = re.sub(r'<a href="https://[^"]+" target="_blank" rel="noopener noreferrer"',
                                         '<a', content)
                    self.assertNotRegex(content, r"/(api|attest|results|schedule|checklists)/")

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
