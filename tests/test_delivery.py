"""Deployment, policy and shared navigation regression tests."""
import re
import unittest
from pathlib import Path

from scripts.site_security import HEADERS
from scripts.verify_pages import check_headers

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"


class DeliveryTests(unittest.TestCase):
    def test_strict_verification_rejects_missing_or_incorrect_headers(self):
        check_headers(HEADERS, True)
        for key in HEADERS:
            changed = dict(HEADERS)
            changed[key] = 'unexpected'
            with self.assertRaisesRegex(ValueError, key):
                check_headers(changed, True)
            del changed[key]
            with self.assertRaisesRegex(ValueError, key):
                check_headers(changed, True)

    def test_policy_on_every_page(self):
        for page in SITE.rglob("index.html"):
            head = page.read_text(encoding="utf-8").split("</head>")[0]
            self.assertIn('name="referrer" content="no-referrer"', head)
            self.assertIn('http-equiv="Content-Security-Policy"', head)
            self.assertLess(head.index("Content-Security-Policy"), head.index("<link "))
            for directive in ("default-src 'none'", "script-src 'self'", "base-uri 'none'", "object-src 'none'"):
                self.assertIn(directive, head)
            self.assertNotIn("frame-ancestors", head)
            self.assertNotIn("unsafe-inline", head)
        headers = (SITE / "_headers").read_text(encoding="utf-8")
        for rule in ("frame-ancestors 'none'", "X-Frame-Options: DENY",
                     "X-Content-Type-Options: nosniff", "Referrer-Policy: no-referrer",
                     "Permissions-Policy: camera=(), microphone=(), geolocation=()"):
            self.assertIn(rule, headers)

    def test_navigation(self):
        for page in SITE.rglob("index.html"):
            html = page.read_text(encoding="utf-8")
            section = page.relative_to(SITE).parts[0]
            label = {"cocktails": "Классические коктейли", "signature-cocktails": "Авторское меню",
                     "bar-menu": "Меню бара"}
            header = html.split("</header>")[0]
            active = re.findall(r'class="header__link"[^>]*aria-current="[^"]+">([^<]+)<', header)
            tools = {"favorites": "Избранное", "premixes": "Калькулятор премиксов", "preparations": "Рецепты заготовок"}
            current = tools.get(page.parent.name)
            self.assertEqual(active, ["Рабочие инструменты" if current else label.get(section, "Обучение")])
            for route, title in tools.items():
                state = ' aria-current="page"' if current == title else ''
                self.assertIn(f'/tools/{route}/"{state}>{title}</a>', header)
            self.assertEqual('class="tabs"' in html, bool(current))
            if section == "topics":
                self.assertIn('aria-controls="lesson-outline"', html)
                self.assertIn('id="lesson-outline"', html)
        home = (SITE / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("signature-cocktails/", home.split("</header>")[1])

    def test_ci_checks_both_suites_and_pins_actions(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")
        actions = re.findall(r'uses: (\S+)', workflow)
        self.assertTrue(actions)
        for action in actions:
            self.assertRegex(action, r'^actions/[-a-z]+@[a-f0-9]{40}$')
        self.assertIn('python3 scripts/check_repository.py', workflow)
        self.assertNotIn('pull_request_target:', workflow)
        self.assertIn('permissions:\n  contents: read', workflow)
        self.assertEqual(workflow.count('pages: write'), 1)
        self.assertEqual(workflow.count('persist-credentials: false'), workflow.count('uses: actions/checkout@'))
        self.assertIn('node --check "$script"', workflow)
        self.assertLess(workflow.index("node --test"), workflow.index("actions/upload-pages-artifact"))
        self.assertIn("python3 -m unittest", workflow)
        self.assertLess(workflow.index("npm run test:browser"), workflow.index("actions/upload-pages-artifact"))
        self.assertIn("github-actions", (ROOT / ".github/dependabot.yml").read_text(encoding="utf-8"))
