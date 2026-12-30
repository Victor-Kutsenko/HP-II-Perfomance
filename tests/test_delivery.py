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
            is_saved = page.parent.name == "favorites"
            is_tool = page.parent.name in ("premixes", "preparations")
            expected = "Рабочие инструменты" if is_tool else label.get(section, "Теория")
            self.assertEqual(active, [] if is_saved else [expected], page)
            self.assertNotIn("<details", header)
            self.assertIn('/tools/premixes/"', header)
            self.assertNotIn('/tools/favorites/', html)
            self.assertNotIn("Обучение", html)
            self.assertIn('class="header__favorites"', header)
            self.assertIn('/favorites/"' + (' aria-current="page"' if is_saved else '') + '>', header)
            self.assertEqual('class="tabs"' in html, is_tool)
            if is_tool:
                tabs = html.split('class="tabs"')[1].split('</nav>')[0]
                self.assertEqual(tabs.count('<a '), 2)
                self.assertIn(f'/tools/{page.parent.name}/" aria-current="page"', tabs)
                self.assertNotIn("Избранное", tabs)
            if section == "topics":
                self.assertIn('aria-controls="lesson-outline"', html)
                self.assertIn('id="lesson-outline"', html)
        home = (SITE / "index.html").read_text(encoding="utf-8")
        main = home.split('<main id="main">')[1].split("</main>")[0]
        self.assertNotIn("signature-cocktails/", main)
        self.assertNotIn("/tools/", main)
        self.assertNotIn("/favorites/", main)
        self.assertNotIn('class="hero"', home)
        self.assertFalse((SITE / "hero.webp").exists())
        self.assertIn('id="obuchenie"', main)
        self.assertEqual(main.count('<h2 class="library__group-title">'), 5)

    def test_checks_run_independently_and_gate_publication(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")
        jobs = dict(re.findall(r"^  (\w+):\n((?:    .*\n|\n)*)", workflow.split("jobs:\n")[1], re.M))
        for job, command in [
            ("data", "scripts/quality.py --report"),
            ("version", "scripts/quality.py --check-version"),
            ("security", "npm audit --audit-level=high"),
            ("ui", "npm run test:browser"),
            ("site", "scripts/verify_pages.py"),
        ]:
            self.assertIn(command, jobs[job])
            self.assertNotIn("needs:", jobs[job])
        self.assertNotIn("--check-version", jobs["data"])
        self.assertNotIn("--sync-version", workflow)
        self.assertIn("needs: [data, version, security, ui, site]", jobs["build"])
        self.assertIn("if: always()", jobs["build"])
        self.assertIn("needs.*.result", jobs["build"])
        self.assertIn('test "$result" = success || exit 1', jobs["build"])
        for job in ("package", "deploy", "verify"):
            self.assertIn("if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'", jobs[job])
        self.assertIn("needs: build", jobs["package"])
        self.assertIn("actions/upload-pages-artifact", jobs["package"])
        self.assertIn("needs: package", jobs["deploy"])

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
        self.assertEqual(workflow.count('fetch-depth: 0'), workflow.count('uses: actions/checkout@'))
        self.assertIn('node --check "$script"', workflow)
        self.assertLess(workflow.index("node --test"), workflow.index("actions/upload-pages-artifact"))
        self.assertIn("python3 -m unittest", workflow)
        self.assertLess(workflow.index("npm run test:browser"), workflow.index("actions/upload-pages-artifact"))
        self.assertIn("github-actions", (ROOT / ".github/dependabot.yml").read_text(encoding="utf-8"))
