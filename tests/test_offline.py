"""Offline publication and static artifact safeguards."""
import json
import re
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.offline import generate
from scripts.verify_pages import SITE, check_output


class OfflineTests(unittest.TestCase):
    def test_scoped_manifest_icons_and_page_integration(self):
        manifest = json.loads((SITE / "manifest.webmanifest").read_text())
        self.assertEqual(manifest["scope"], "./")
        self.assertEqual(manifest["start_url"], "./")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual({icon["sizes"] for icon in manifest["icons"]}, {"192x192", "512x512"})
        for icon in manifest["icons"]:
            data = (SITE / icon["src"]).read_bytes()
            self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(icon["sizes"], "x".join(str(int.from_bytes(data[i:i+4], "big")) for i in (16, 20)))
        for page in SITE.rglob("index.html"):
            html = page.read_text(encoding="utf-8")
            self.assertIn('rel="manifest"', html)
            self.assertIn("offline.js?v=", html)
            self.assertIn("manifest-src 'self'", html)
            self.assertIn("worker-src 'self'", html)

    def test_cache_version_tracks_all_content(self):
        with TemporaryDirectory() as folder:
            site = Path(folder)

            def version():
                generate(site)
                worker = (site / "sw.js").read_text()
                return re.search(r"prefix \+ '([a-f0-9]{64})'", worker).group(1)

            first = version()
            self.assertEqual(version(), first)
            page = site / "index.html"
            page.write_text("one")
            second = version()
            self.assertNotEqual(first, second)
            page.write_text("two")
            self.assertNotEqual(second, version())

    def test_unexpected_files_and_links_cannot_be_published(self):
        with TemporaryDirectory() as folder:
            site = Path(folder)
            (site / "index.html").touch()
            with self.assertRaisesRegex(ValueError, "Missing public files"):
                check_output(site)
            private = site / "service-account.json"
            private.touch()
            with self.assertRaisesRegex(ValueError, "Unexpected public file"):
                check_output(site)
            private.unlink()
            (site / "style.css").symlink_to(site / "index.html")
            with self.assertRaisesRegex(ValueError, "Unexpected symlink"):
                check_output(site)

    def test_publication_stays_manual_and_verifies_the_deployed_url(self):
        workflow = (Path(__file__).resolve().parents[1] / ".github/workflows/pages.yml").read_text()
        guard = "if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'"
        self.assertIn("npm audit --audit-level=high", workflow)
        self.assertLess(workflow.index("scripts/verify_pages.py"), workflow.index("actions/upload-pages-artifact"))
        self.assertEqual(workflow.count(guard), 3)
        self.assertIn("needs.deploy.outputs.page_url", workflow)
        self.assertIn("scripts/verify_pages.py --url", workflow)
