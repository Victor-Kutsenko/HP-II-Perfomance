"""Check the publish directory and optionally compare a live release to it."""
import argparse
import hashlib
import re
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

if __package__:
    from .site_security import HEADERS
else:
    from site_security import HEADERS

SITE = Path(__file__).resolve().parents[1] / "_site"
PUBLIC_FILES = set("""
    _headers LICENSE.txt index.html style.css mark.svg hero.webp
    icon-192.png icon-512.png manifest.webmanifest revision.txt sw.js
    bar.js bar-menu.js calculator.js cocktails.js directory.js header.js
    library.js offline.js outline.js premixes.js preparations.js
    cocktails.json directory.json signature-cocktails.json
    premix-recipes.json preparation-recipes.json
    fonts/inter-regular.woff fonts/inter-bold.woff fonts/oswald-regular.woff
    fonts/inter-OFL.txt fonts/oswald-OFL.txt
""".split())
PUBLIC_PATTERN = re.compile(
    r"(?:(?:cocktails|bar-menu|signature-cocktails|tools/favorites|topics/[a-z0-9-]+|"
    r"(?:signature-cocktails|tools)/(?:premixes|preparations))/index\.html|"
    r"(?:bottles|cocktail-photos)/[a-z0-9-]+\.webp)"
)


def check_output(site):
    if not (site / "index.html").is_file() or site.is_symlink():
        raise ValueError("Missing or unsafe publish directory")
    for path in site.rglob("*"):
        name = path.relative_to(site).as_posix()
        if path.is_symlink():
            raise ValueError(f"Unexpected symlink: {name}")
        if path.is_dir():
            continue
        if not path.is_file() or (name not in PUBLIC_FILES and not PUBLIC_PATTERN.fullmatch(name)):
            raise ValueError(f"Unexpected public file: {name}")


def check_release(site, base):
    # Check the revision first, then the main routes, scripts, data and sample media.
    files = ["revision.txt", "index.html", "bar-menu/index.html", "cocktails/index.html",
             "signature-cocktails/index.html", "tools/preparations/index.html",
             "tools/premixes/index.html", "tools/favorites/index.html"]
    files.extend(sorted(name for name in PUBLIC_FILES if name.endswith((".css", ".js", ".json", ".png", ".webmanifest"))))
    for pattern in ("topics/*/index.html", "bottles/*.webp", "cocktail-photos/*.webp", "fonts/*.woff"):
        files.append(min(site.glob(pattern)).relative_to(site).as_posix())

    revision = (site / "revision.txt").read_text().strip()
    for name in files:
        expected = (site / name).read_bytes()
        uri = name.removesuffix("index.html")
        if name.endswith((".js", ".css", ".json", ".webp")) and name != "sw.js":
            uri += "?v=" + hashlib.sha256(expected).hexdigest()[:16]
        elif name == "revision.txt":
            uri += "?revision=" + revision
        request = Request(urljoin(base.rstrip("/") + "/", uri), headers={"Cache-Control": "no-cache"})
        with urlopen(request, timeout=12) as response:
            if response.status != 200 or response.read(len(expected) + 1) != expected:
                raise ValueError(f"Unexpected release content for {name}")
            if name == "index.html":
                for header, value in HEADERS.items():
                    if response.headers.get(header) != value:
                        print(f"::warning::Host does not serve the configured {header} header")
    print(f"Verified {len(files)} published files for {revision}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="Published HTTPS site URL")
    args = parser.parse_args()
    check_output(SITE)
    if args.url:
        if urlsplit(args.url).scheme != "https":
            parser.error("Expected an HTTPS deployment URL")
        for attempt in range(6):
            try:
                check_release(SITE, args.url)
                break
            except (OSError, ValueError) as error:
                if attempt == 5:
                    raise
                print(f"Waiting for deployment: {error}", flush=True)
                time.sleep(15)
