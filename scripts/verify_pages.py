"""Check the publish directory and optionally compare a live release to it."""
import argparse
import hashlib
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

if __package__:
    from .catalog_data import read_catalog
    from .bar_catalog import load_products
    from .offline import resource_url, worker
    from .site_security import HEADERS, static_headers
else:
    from catalog_data import read_catalog
    from bar_catalog import load_products
    from offline import resource_url, worker
    from site_security import HEADERS, static_headers

SITE = Path(__file__).resolve().parents[1] / "_site"
WEB = SITE.parent / "web"
PUBLIC_FILES = set("""
    cocktails/index.html bar-menu/index.html signature-cocktails/index.html
    favorites/index.html tools/favorites/index.html tools/premixes/index.html tools/preparations/index.html
    signature-cocktails/premixes/index.html signature-cocktails/preparations/index.html
    _headers LICENSE.txt index.html 404.html style.css mark.svg
    icon-192.png icon-512.png manifest.webmanifest revision.txt sw.js
    bar.js bar-menu.js calculator.js cocktails.js directory.js header.js
    library.js offline.js outline.js premixes.js preparations.js search.js
    bar-lessons.json cocktails.json directory.json signature-cocktails.json
    premix-recipes.json preparation-recipes.json
    fonts/inter-regular.woff fonts/inter-bold.woff fonts/oswald-regular.woff
    fonts/inter-OFL.txt fonts/oswald-OFL.txt
""".split())


def expected_files():
    """Derive dynamic paths from source records, never from the output under test."""
    def records(name):
        return read_catalog(WEB / "data", name)

    names = PUBLIC_FILES.copy()
    for group in records("topics"):
        names.update(f"topics/{topic['slug']}/index.html" for topic in group["topics"])
    names.update(f"bottles/{item['id']}.webp" for item in load_products(WEB / "data"))
    for catalog in ("cocktails", "signature-cocktails"):
        names.update(f"cocktail-photos/{item['id']}.webp" for item in records(catalog))
    return names


def check_output(site):
    if not (site / "index.html").is_file() or site.is_symlink():
        raise ValueError("Missing or unsafe publish directory")
    missing = expected_files()
    for path in site.rglob("*"):
        name = path.relative_to(site).as_posix()
        if path.is_symlink():
            raise ValueError(f"Unexpected symlink: {name}")
        if path.is_dir():
            continue
        if not path.is_file() or name not in missing:
            raise ValueError(f"Unexpected public file: {name}")
        missing.remove(name)
    if missing:
        raise ValueError("Missing public files: " + ", ".join(sorted(missing)))

    # Recompute the offline inventory to detect changed bytes, including photos.
    source, revision = worker(site)
    for name, content in (("sw.js", source), ("revision.txt", revision), ("_headers", static_headers())):
        if (site / name).read_text(encoding="utf-8") != content:
            raise ValueError(f"Release integrity mismatch: {name} or its inputs")


def check_headers(headers, strict):
    missing = [key for key, expected in HEADERS.items() if headers.get(key) != expected]
    if strict and missing:
        raise ValueError("Missing or unexpected HTTP headers: " + ", ".join(missing))
    for key in missing:
        print(f"::warning::Host does not serve the configured {key} header")


def check_release(site, base, strict=False, attempts=1):
    revision = (site / "revision.txt").read_text().strip()
    files = expected_files()

    def compare(name):
        expected = (site / name).read_bytes()
        uri = resource_url(name, hashlib.sha256(expected))
        if name == "revision.txt":
            uri += "?revision=" + revision
        request = Request(urljoin(base.rstrip("/") + "/", uri), headers={"Cache-Control": "no-cache"})
        try:
            with urlopen(request, timeout=12) as response:
                if response.status != 200 or response.read(len(expected) + 1) != expected:
                    raise ValueError("Unexpected release content")
                if strict or name == "index.html":
                    check_headers(response.headers, strict)
        except (OSError, ValueError) as error:
            raise ValueError(f"{name}: {error}") from error

    # Wait for the release first. On propagation delays retry only failed URLs.
    pending = files - {"revision.txt"}
    for attempt in range(attempts):
        try:
            compare("revision.txt")
            with ThreadPoolExecutor(max_workers=6) as pool:
                tasks = {name: pool.submit(compare, name) for name in sorted(pending)}
            pending = {name for name, task in tasks.items() if task.exception()}
            if not pending:
                break
            tasks[min(pending)].result()
        except ValueError as error:
            if attempt + 1 == attempts:
                raise
            print(f"Waiting for deployment: {error}", flush=True)
            time.sleep(15)
    print(f"Verified {len(files)} published files for {revision}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="Published HTTPS site URL")
    parser.add_argument("--require-headers", action="store_true", help="Fail for missing or incorrect security headers")
    args = parser.parse_args()
    if args.require_headers and not args.url:
        parser.error("--require-headers needs --url")
    check_output(SITE)
    if args.url:
        if urlsplit(args.url).scheme != "https":
            parser.error("Expected an HTTPS deployment URL")
        check_release(SITE, args.url, args.require_headers, attempts=6)
