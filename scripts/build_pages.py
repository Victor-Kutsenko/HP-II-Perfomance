"""Build the static GitHub Pages site without server-only routes or data."""

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SITE = ROOT / "_site"

# Only these assets and the selected pages below may enter the public artifact.
ASSETS = """
    mark.svg hero.webp style.css catalog.js reader.js
    fonts/inter-regular.woff fonts/inter-bold.woff fonts/inter-OFL.txt
    fonts/oswald-regular.woff fonts/oswald-OFL.txt
    cocktails.css cocktails.js cocktails.json signature-cocktails.json
    premixes.js premix-recipes.json
    preparations.css preparations.js preparation-recipes.json
""".split()
PAGES = [
    "index.html", "cocktails/index.html", "signature-cocktails/index.html",
    "signature-cocktails/premixes/index.html",
    "signature-cocktails/preparations/index.html",
    *(page.relative_to(WEB).as_posix() for page in sorted(WEB.glob("topics/*/index.html"))),
]
SERVER_LINK = re.compile(r'<a href="/(?:attest|results|schedule|checklists)/"[^>]*>[^<]*</a>')
LOCAL_URL = re.compile(r"""((?:href|src|data-source)=["']|url\(["']?)/(?!/)([^"')]*)""")


def render(name, files):
    content = (WEB / name).read_text(encoding="utf-8")
    if name.endswith(".html"):
        content = SERVER_LINK.sub("", content)
        content = content.replace(
            '</div></footer>',
            '<a href="/LICENSE.txt">Все права защищены</a></div></footer>',
        )
    prefix = "../" * name.count("/") or "./"

    def relative(match):
        attr, url = match.groups()
        path = url.split("#")[0].split("?")[0]
        target = path + "index.html" if not path or path.endswith("/") else path
        if target not in files:
            raise ValueError(f"{name} links to unpublished file /{url}")
        return attr + prefix + url

    return LOCAL_URL.sub(relative, content)


def build():
    if SITE.exists():
        shutil.rmtree(SITE)
    SITE.mkdir()
    shutil.copyfile(ROOT / "LICENSE", SITE / "LICENSE.txt")
    files = set(PAGES + ASSETS + ["LICENSE.txt"])
    for name in PAGES + ASSETS:
        source, target = WEB / name, SITE / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name.endswith((".html", ".css")):
            target.write_text(render(name, files), encoding="utf-8")
        else:
            if name.endswith(".json"):
                json.loads(source.read_text(encoding="utf-8"))
            shutil.copyfile(source, target)
    print(f"Built {len(PAGES)} pages, {len(files)} files in {SITE}")


if __name__ == "__main__":
    build()
