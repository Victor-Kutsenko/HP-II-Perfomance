"""A release must contain exactly the expected files, including every photo."""
import shutil
import unittest
from collections import Counter
from contextlib import redirect_stdout
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import urlsplit

from scripts import build_pages, verify_pages

SITE = verify_pages.SITE


class ReleaseTests(unittest.TestCase):
    def test_repeat_build_keeps_unchanged_files_and_removes_numbered_copies(self):
        with TemporaryDirectory() as folder:
            site = Path(folder) / '_site'
            with patch.object(build_pages, 'SITE', site), redirect_stdout(StringIO()):
                build_pages.build()
                photo = site / 'cocktail-photos/negroni.webp'
                duplicate = photo.with_name('negroni 2.webp')
                shutil.copyfile(photo, duplicate)
                before = photo.stat()
                (site / 'bar.js').write_text('outdated')
                build_pages.build()
                self.assertFalse(duplicate.exists())
                self.assertEqual(photo.stat().st_mtime_ns, before.st_mtime_ns)
                self.assertEqual(photo.stat().st_ino, before.st_ino)
                self.assertEqual((site / 'bar.js').read_bytes(), (SITE / 'bar.js').read_bytes())
                verify_pages.check_output(site)

    def test_missing_extra_and_corrupt_assets_fail_locally(self):
        with TemporaryDirectory() as folder:
            site = Path(folder) / '_site'
            shutil.copytree(SITE, site)
            for name in ['topics/gin/index.html', 'bottles/campari.webp', 'cocktail-photos/negroni.webp',
                         'fonts/inter-regular.woff', '404.html', 'bar.js']:
                path = site / name
                original = path.read_bytes()
                path.unlink()
                with self.assertRaisesRegex(ValueError, name):
                    verify_pages.check_output(site)
                path.write_bytes(original)
            for name in ['bottles/unknown.webp', 'topics/gin/index 2.html']:
                (site / name).touch()
                with self.assertRaisesRegex(ValueError, name):
                    verify_pages.check_output(site)
                (site / name).unlink()
            (site / 'cocktail-photos/negroni.webp').write_bytes(b'truncated')
            with self.assertRaises(ValueError):
                verify_pages.check_output(site)

    def test_every_file_is_compared_on_host_under_project_prefix(self):
        seen = Counter()

        def respond(request, timeout):
            path = urlsplit(request.full_url).path
            self.assertTrue(path.startswith('/bar/'))
            name = path[len('/bar/'):] + ('index.html' if path.endswith('/') else '')
            seen[name] += 1
            stale = name == 'bottles/campari.webp' and seen[name] == 1
            body = BytesIO(b'stale' if stale else (SITE / name).read_bytes())
            body.status = 200
            body.headers = verify_pages.HEADERS
            return body

        with patch.object(verify_pages, 'urlopen', respond), patch.object(verify_pages.time, 'sleep'):
            with redirect_stdout(StringIO()) as log:
                verify_pages.check_release(SITE, 'https://example.org/bar/', attempts=2)
            self.assertIn('bottles/campari.webp', log.getvalue())
        expected = Counter(p.relative_to(SITE).as_posix() for p in SITE.rglob('*') if p.is_file())
        expected.update(['revision.txt', 'bottles/campari.webp'])
        self.assertEqual(seen, expected)
