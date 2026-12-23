"""Build the portable static site from BEM blocks and editorial content."""
import hashlib
import json
import re
import shutil
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory

if __package__:
    from .catalog_data import load_catalogs, resolve_catalogs, validate_topics
    from .site_security import CSP, HEADERS, static_headers
else:
    from catalog_data import load_catalogs, resolve_catalogs, validate_topics
    from site_security import CSP, HEADERS, static_headers

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
BLOCKS = WEB / "blocks"
SITE = ROOT / "_site"
BRAND = "HP Perfomance Bar"
ACTIVE = ' aria-current="page"'
LOCATION = ' aria-current="location"'


def block(name, **values):
    template = (BLOCKS / name / f"{name}.html").read_text(encoding="utf-8")
    return Template(template).substitute(values).strip()


def page(assets, route, title, description, script, content):
    learning = route == "" or route.startswith("topics/")
    home = "/" if route else ""
    is_tool = script in ("premixes", "preparations")
    header = block("header", home=home,
                   learn=LOCATION if learning else "",
                   classic=ACTIVE if route == "cocktails/" else "",
                   signature=ACTIVE if route == "signature-cocktails/" else "",
                   tools=LOCATION if is_tool else "",
                   premixes=ACTIVE if script == "premixes" else "",
                   preparations=ACTIVE if script == "preparations" else "")
    footer = block("footer", home=home,
                   mark='<span class="brand__mark" aria-hidden="true"></span>' if learning else "",
                   label="К материалам" if learning else "К обучению")
    scripts = ["header", "bar"]
    if is_tool:
        scripts.append("calculator")
    scripts.append(script)
    tags = [f'<script src="/{assets[name + ".js"]}" defer></script>' for name in scripts]
    html = block("page", header=header, footer=footer, content=content,
                 csp=CSP, referrer=HEADERS["Referrer-Policy"],
                 stylesheet=assets["style.css"], scripts="\n  ".join(tags),
                 title=f"{escape(title)} · {BRAND}" if title else BRAND, description=escape(description))
    # Keep one set of URLs for both root hosting and a repository subdirectory.
    prefix = "../" * route.count("/") or "./"
    return re.sub(r'((?:href|src|data-source)=")/(?!/)', r'\1' + prefix, html) + "\n"


def library(groups):
    filters, sections = [], []
    for group in groups:
        key, title = group["id"], escape(group["title"])
        filters.append(f'<button class="library__filter" type="button" aria-pressed="false" '
                       f'data-filter="{key}">{title}</button>')
        cards = "\n".join(block("topic-card", **{k: escape(v) for k, v in topic.items()})
                          for topic in group["topics"])
        sections.append(f'<section class="library__group" data-group="{key}">\n'
                        f'<h3 class="library__group-title">{title}</h3>\n'
                        f'<ul class="library__list">{cards}</ul>\n</section>')
    return block("library", filters="\n".join(filters), groups="\n".join(sections))


def banner(title, description="", group=""):
    crumb = ""
    if group:
        crumb = ('<nav class="banner__crumb" aria-label="Навигация по разделам">'
                 '<a href="/#obuchenie">Обучение</a><span aria-hidden="true">/</span>'
                 f'<span>{escape(group)}</span></nav>')
    subtitle = f'<p class="banner__description">{escape(description)}</p>' if description else ""
    return block("banner", title=escape(title), crumb=crumb, subtitle=subtitle,
                 modifier="" if group else " banner__title_catalog")


def lesson(topics, index):
    topic = topics[index]
    body = (WEB / "topics" / f'{topic["slug"]}.html').read_text(encoding="utf-8")
    outline, neighbors = [], []
    for level, anchor, label in re.findall(r'<h([23]) id="([^"]+)">(.*?)</h\1>', body):
        nested = " outline__item_nested" if level == "3" else ""
        outline.append(f'<li class="outline__item{nested}"><a href="#{anchor}">{label}</a></li>')
    for pos, label in ((index - 1, "Предыдущая тема"), (index + 1, "Следующая тема")):
        if 0 <= pos < len(topics):
            other = topics[pos]
            neighbors.append(f'<a href="/topics/{other["slug"]}/"><span>{label}</span>'
                             f'<strong>{escape(other["title"])}</strong></a>')
    return banner(topic["title"], topic["description"], topic["group"]) + block(
        "reader", title=escape(topic["title"]), body=body, outline="\n".join(outline),
        next_links="\n".join(neighbors))


def pages(assets):
    groups = json.loads((WEB / "data/topics.json").read_text(encoding="utf-8"))
    validate_topics(groups)
    topics = [dict(t, group=g["title"]) for g in groups for t in g["topics"]]
    yield "", page(assets, "", "", "Обучающие материалы для барменов о происхождении, производстве и вкусе напитков",
                  "library", block("hero") + library(groups))
    for index, topic in enumerate(topics):
        route = f'topics/{topic["slug"]}/'
        yield route, page(assets, route, topic["title"], topic["description"], "outline", lesson(topics, index))

    sections = [
        ("cocktails/", "Классические коктейли", "Рецептуры из учебника и официального списка IBA.", "cocktails"),
        ("signature-cocktails/", "Авторские коктейли", "Актуальное меню Hookah Place Perfomance.", "cocktails"),
        ("tools/premixes/", "Калькулятор премиксов", "", "premixes"),
        ("tools/preparations/", "Рецепты заготовок", "", "preparations"),
    ]
    for route, title, intro, name in sections:
        tabs = ""
        if name in ("premixes", "preparations"):
            tabs = block("tabs", premixes=ACTIVE if name == "premixes" else "",
                         preparations=ACTIVE if name == "preparations" else "")
        if name == "cocktails":
            panel = block(name, source=assets[route.rstrip("/") + ".json"],
                          filters=block("iba-filters") if route == "cocktails/" else "")
        else:
            source = "premix-recipes.json" if name == "premixes" else "preparation-recipes.json"
            panel = block(name, source=assets[source])
        layout = "catalog" + (" catalog_narrow" if name == "preparations" else "")
        content = (banner(title, intro) + f'<section class="wrap {layout}" aria-label="{title}">\n'
                   f'{tabs}\n{panel}\n</section>')
        html = page(assets, route, title, intro or title, name, content)
        yield route, html
        if route.startswith("tools/"):
            # Old bookmarks still render without a network redirect, including fragments.
            yield f"signature-cocktails/{name}/", html


def build_assets(output):
    styles = [BLOCKS / "page/page.css"]
    styles.extend(p for p in sorted(BLOCKS.glob("*/*.css")) if p.stem != "page")
    css = "\n".join(path.read_text(encoding="utf-8") for path in styles)
    (output / "style.css").write_text(css, encoding="utf-8")
    for script in BLOCKS.glob("*/*.js"):
        shutil.copyfile(script, output / script.name)
    for name, records in resolve_catalogs(load_catalogs(WEB / "data")).items():
        payload = json.dumps(records, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        (output / f"{name}.json").write_text(payload, encoding="utf-8")

    # Keep filenames stable for cached HTML and version each URL by the bytes served.
    assets = {}
    for path in output.iterdir():
        if path.suffix in {".css", ".js", ".json"}:
            version = hashlib.sha256(path.read_bytes()).hexdigest()[:16]
            assets[path.name] = f"{path.name}?v={version}"
    return assets


def build():
    with TemporaryDirectory(dir=ROOT) as folder:
        output = Path(folder) / "site"
        output.mkdir()
        assets = build_assets(output)
        (output / "_headers").write_text(static_headers(), encoding="utf-8")
        for route, html in pages(assets):
            target = output / route / "index.html"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(html, encoding="utf-8")
        for name in ("mark.svg", "hero.webp"):
            shutil.copyfile(WEB / name, output / name)
        shutil.copytree(WEB / "fonts", output / "fonts", ignore=shutil.ignore_patterns(".*"))
        shutil.copyfile(ROOT / "LICENSE", output / "LICENSE.txt")
        if SITE.exists():
            shutil.rmtree(SITE)
        output.rename(SITE)
    print(f"Built {len(list(SITE.rglob('index.html')))} pages in {SITE}")


if __name__ == "__main__":
    build()
