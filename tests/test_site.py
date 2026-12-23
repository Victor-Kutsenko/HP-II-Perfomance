"""Checks on the actual output, including deployment below a URL prefix."""
import json
import re
import unittest
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"
WEB = ROOT / "web"


class StaticSite(unittest.TestCase):
    def test_sections_and_shared_menu(self):
        pages = list(SITE.rglob("index.html"))
        self.assertEqual(len(pages), 23)
        self.assertEqual(len(list(SITE.glob("topics/*/index.html"))), 18)
        for page in pages:
            html = page.read_text(encoding="utf-8")
            self.assertEqual(html.count("<h1"), 1, page)
            header = html.split("</header>")[0]
            self.assertEqual(header.count('class="header__link"'), 3, page)
            for label in ("Обучение", "Классические коктейли", "Авторские коктейли"):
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
                if url.fragment:
                    self.assertIn(f'id="{url.fragment}"', target.read_text(encoding="utf-8"))
