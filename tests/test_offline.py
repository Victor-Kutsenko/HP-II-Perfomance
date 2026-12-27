"""Offline publication and static artifact safeguards."""
import base64
import hashlib
import json
import re
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.offline import generate, release_version, worker
from scripts.verify_pages import SITE, check_output


class OfflineTests(unittest.TestCase):
    def test_release_follows_versioned_commit_subjects_only(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "package.json").write_text('{"version":"1.0.0"}')
            self.assertEqual(release_version(root), "1.0.0")
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            for subject, expected in [
                ("Initial commit", "1.0.0"),
                ("v1.1.0 — Обновление меню", "1.1.0"),
                ("v. 1.2.3", "1.2.3"),
                ("Update dependency to v9.9.9", "1.2.3"),
                ("v. 1.2.4-rc1", "1.2.3"),
                ("Правка описания\n\nv. 2.0.0", "1.2.3"),
            ]:
                subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                                "commit", "-q", "--allow-empty", "-m", subject], cwd=root, check=True)
                self.assertEqual(release_version(root), expected, subject)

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
            third = version()
            self.assertNotEqual(second, third)
            asset = site / "style.css"
            asset.write_text("abc")
            fourth = version()
            self.assertNotEqual(third, fourth)
            asset.write_text("xyz")
            self.assertNotEqual(fourth, version())

    def test_size_counts_only_cached_bytes_and_precedes_integrity_hashing(self):
        source = (SITE / "sw.js").read_text()
        inventory = json.loads(re.search(r"const assets = (\{.*?\});", source, re.S).group(1))
        total = 0
        for uri, integrity in inventory.items():
            path = SITE / uri.split("?")[0]
            if path.is_dir():
                path /= "index.html"
            data = path.read_bytes()
            total += len(data)
            digest = base64.b64encode(hashlib.sha256(data).digest()).decode()
            self.assertEqual(integrity, "sha256-" + digest, uri)
        size = f"{total / 1_000_000:.1f}".replace(".", ",")
        for page in SITE.rglob("*.html"):
            self.assertIn(f'<span class="offline__size">{size}</span>', page.read_text())
        self.assertEqual(worker(SITE)[0], source)

    def test_size_tracks_repeated_builds_when_assets_change(self):
        with TemporaryDirectory() as folder:
            site = Path(folder)
            page = site / "index.html"
            page.write_text('<span class="offline__size">0,0</span>')
            (site / "_headers").write_bytes(b"x" * 200_000)
            image = site / "hero.webp"
            image.write_bytes(b"x" * 1_000_000)
            generate(site)
            self.assertIn(">1,0<", page.read_text())
            image.write_bytes(b"x" * 10_000_000)
            generate(site)
            self.assertIn(">10,0<", page.read_text())
            source = (site / "sw.js").read_bytes()
            generate(site)
            self.assertEqual((site / "sw.js").read_bytes(), source)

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
