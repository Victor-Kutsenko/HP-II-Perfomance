"""Build the portable static site from BEM blocks and editorial content."""
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
from datetime import date
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory

if __package__:
    from .catalog_data import load_catalogs, resolve_catalogs, validate_topics
    from .bar_catalog import bar_lessons, bar_menu, load_bar_menu
    from .directory import directory
    from .offline import generate, release_version
    from .site_security import CSP, HEADERS, static_headers
    from .verify_pages import check_output
else:
    from catalog_data import load_catalogs, resolve_catalogs, validate_topics
    from bar_catalog import bar_lessons, bar_menu, load_bar_menu
    from directory import directory
    from offline import generate, release_version
    from site_security import CSP, HEADERS, static_headers
    from verify_pages import check_output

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


def page(assets, route, title, description, script, content, *, error_root=None):
    learning = route == "" or route.startswith("topics/")
    is_tool = script in ("premixes", "preparations")
    header = block("header",
                   learn=ACTIVE if not route else LOCATION if learning else "",
                   classic=ACTIVE if route == "cocktails/" else "",
                   signature=ACTIVE if route == "signature-cocktails/" else "",
                   bar_menu=ACTIVE if route == "bar-menu/" else "",
                   tools=LOCATION if is_tool else "",
                   favorites=ACTIVE if route in ("favorites/", "tools/favorites/") else "")
    footer = block("footer", mark='<span class="brand__mark" aria-hidden="true"></span>' if learning else "")
    scripts = ["header", "bar", "search", "directory"]
    if is_tool:
        scripts.append("calculator")
    if script:
        scripts.append(script)
    scripts.append("offline")
    tags = [f'<script src="/{assets[name + ".js"]}" defer></script>' for name in scripts]
    html = block("page", header=header, footer=footer, content=content,
                 offline=block("offline", version=assets["release"]), directory=block("directory", index=assets["directory.json"]),
                 csp=CSP, referrer=HEADERS["Referrer-Policy"],
                 stylesheet=assets["style.css"], scripts="\n  ".join(tags),
                 title=f"{escape(title)} · {BRAND}" if title else BRAND, description=escape(description))
    # Keep one set of URLs for both root hosting and a repository subdirectory.
    prefix = "../" * route.count("/") or "./"
    if error_root is not None:
        # A missing address may be nested at any depth below the Pages project.
        prefix = error_root
        html = html.replace("<head>", '<head>\n  <meta name="robots" content="noindex">')
    return re.sub(r'((?:href|src|data-source|data-index)=")/(?!/)', r'\1' + prefix, html) + "\n"


def library(groups):
    filters, sections = [], []
    for group in groups:
        key, title = group["id"], escape(group["title"])
        filters.append(f'<button class="catalog-filters__button" type="button" aria-pressed="false" '
                       f'data-filter="{key}">{title}</button>')
        cards = "\n".join(block("topic-card", **{k: escape(v) for k, v in topic.items()})
                          for topic in group["topics"])
        sections.append(f'<section class="library__group" data-group="{key}">\n'
                        f'<h2 class="library__group-title">{title}</h2>\n'
                        f'<ul class="library__list">{cards}</ul>\n</section>')
    return block("library", filters="\n".join(filters), groups="\n".join(sections))


def banner(title, description="", group=""):
    crumb = ""
    if group:
        crumb = ('<nav class="banner__crumb" aria-label="Навигация по разделам">'
                 '<a href="/">Теория</a><span aria-hidden="true">/</span>'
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


def catalog_filters(classic):
    if classic:
        kind, label = "iba", "Группы коктейлей IBA"
        groups = [("unforgettables", "Unforgettables"), ("contemporary", "Contemporary"), ("new-era", "New era")]
    else:
        kind, label = "menu", "Разделы авторского меню"
        groups = [("cocktails", "Коктейли"), ("lemonades", "Лимонады"), ("teas", "Чай")]
    buttons = [f'<button class="catalog-filters__button" type="button" aria-pressed="false" '
               f'data-{kind}="{key}">{title}</button>' for key, title in groups]
    return block("catalog-filters", kind=kind, label=label, buttons="\n  ".join(buttons))


CATALOG_SOURCES = {
    "bar-menu/": ("Сочетания с нашим меню", ["menu-pairings.json"]),
    "signature-cocktails/": ("Авторское меню", ["signature-menu", "ingredients.json", "preparation-recipes.json"]),
    "tools/premixes/": ("Премиксы", ["premix-recipes.json", "ingredients.json", "preparation-recipes.json"]),
    "tools/preparations/": ("Заготовки", ["preparation-recipes.json", "ingredients.json"]),
}


def catalog_updated(route):
    """Use the last recorded data change, never the build time or checkout timestamp."""
    if route not in CATALOG_SOURCES:
        return ""
    label, sources = CATALOG_SOURCES[route]
    try:
        stamp = subprocess.check_output(
            ["git", "log", "-1", "--format=%cs", "--", *("web/data/" + path for path in sources)],
            cwd=ROOT, text=True, stderr=subprocess.DEVNULL,
        ).strip()
        changed = date.fromisoformat(stamp)
    except (OSError, ValueError, subprocess.CalledProcessError):
        return ""
    return (f'<p class="catalog__updated">{label} · Данные обновлены '
            f'<time datetime="{changed.isoformat()}">{changed:%d.%m.%Y}</time></p>')


def pages(assets, menu, entries):
    groups = json.loads((WEB / "data/topics.json").read_text(encoding="utf-8"))
    validate_topics(groups)
    topics = [dict(t, group=g["title"]) for g in groups for t in g["topics"]]
    yield "", page(assets, "", "Теория", "Материалы для барменов о происхождении, производстве и вкусе напитков",
                  "library", banner("Теория") + library(groups))
    for index, topic in enumerate(topics):
        route = f'topics/{topic["slug"]}/'
        yield route, page(assets, route, topic["title"], topic["description"], "outline", lesson(topics, index))

    yield "bar-menu/", page(assets, "bar-menu/", "Меню бара", "Алкоголь и винная карта, объёмы порций, цены и материалы для барменов",
                            "bar-menu", banner("Меню бара") + bar_menu(assets, block, menu, entries,
                                                                     updated=catalog_updated("bar-menu/")))
    sections = [
        ("cocktails/", "Классические коктейли", "Рецептуры из учебника и официального списка IBA.", "cocktails"),
        ("signature-cocktails/", "Авторское меню", "Коктейли, лимонады и чай Hookah Place Perfomance.", "cocktails"),
        ("tools/premixes/", "Калькулятор премиксов", "", "premixes"),
        ("favorites/", "Избранное", "", "favorites"),
        ("tools/preparations/", "Рецепты заготовок", "", "preparations"),
    ]
    for route, title, intro, name in sections:
        tabs = ""
        if name in ("premixes", "preparations"):
            tabs = block("tabs",
                         premixes=ACTIVE if name == "premixes" else "",
                         preparations=ACTIVE if name == "preparations" else "")
        if name == "cocktails":
            classic = route == "cocktails/"
            panel = block(name, source=assets[route.rstrip("/") + ".json"],
                          filters=catalog_filters(classic),
                          placeholder="Коктейль или ингредиент" if classic else "Напиток или ингредиент",
                          base_label="Алкогольная основа" if classic else "Основа",
                          empty="Коктейлей не найдено." if classic else "Напитков не найдено.",
                          back="Все коктейли" if classic else "К авторскому меню")
        elif name == "favorites":
            panel = block(name)
        else:
            source = "premix-recipes.json" if name == "premixes" else "preparation-recipes.json"
            panel = block(name, source=assets[source])
        content = (banner("Рабочие инструменты" if tabs else title) + f'<section class="wrap catalog" aria-label="{title}">\n'
                   f'{tabs}\n{panel}\n{catalog_updated(route)}</section>')
        html = page(assets, route, title, intro or title, None if name == "favorites" else name, content)
        yield route, html
        if name == "favorites":
            # The old address is one level deeper. Rebuild its relative links for offline use.
            alias = "tools/favorites/"
            yield alias, page(assets, alias, title, title, None, content)
        if tabs:
            # Old bookmarks still render without a network redirect, including fragments.
            yield f"signature-cocktails/{name}/", html


def build_assets(output, catalogs):
    assets = {}

    def register(path):
        version = hashlib.sha256(path.read_bytes()).hexdigest()[:16]
        name = path.relative_to(output).as_posix()
        assets[name] = f"{name}?v={version}"

    styles = [BLOCKS / "page/page.css"]
    styles.extend(p for p in sorted(BLOCKS.glob("*/*.css")) if p.stem != "page")
    css = "\n".join(path.read_text(encoding="utf-8") for path in styles)
    (output / "style.css").write_text(css, encoding="utf-8")
    for script in BLOCKS.glob("*/*.js"):
        shutil.copyfile(script, output / script.name)
    for folder, source in (("bottles", "bottles"), ("cocktail-photos", "cocktails/classic"),
                           ("cocktail-photos", "cocktails/signature"), ("cocktail-photos", "lemonades"),
                           ("cocktail-photos", "tea")):
        (output / folder).mkdir(exist_ok=True)
        for photo in (WEB / "images" / source).glob("*.webp"):
            target = output / folder / photo.name
            if target.exists():
                raise ValueError(f"Duplicate photo: {photo.name}")
            shutil.copyfile(photo, target)
            register(target)
    for name, records in catalogs.items():
        if name in ("cocktails", "signature-cocktails", "bar-lessons"):
            folder = "bottles" if name == "bar-lessons" else "cocktail-photos"
            for record in records:
                record["photo"] = assets[f'{folder}/{record["id"]}.webp']
        payload = json.dumps(records, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        (output / f"{name}.json").write_text(payload, encoding="utf-8")

    # Keep filenames stable for cached HTML and version each URL by the bytes served.
    for path in output.iterdir():
        if path.suffix in {".css", ".js", ".json"}:
            register(path)
    return assets


def install_output(output, site):
    """Keep directory and unchanged file identities stable across local rebuilds."""
    check_output(output)
    if site.is_symlink():
        raise ValueError(f"Unsafe publish directory: {site}")
    if not site.exists():
        output.rename(site)
        return
    # Only the generated tree is reconciled. Never write through a link.
    for path in sorted(site.rglob("*"), reverse=True):
        source = output / path.relative_to(site)
        if path.is_symlink():
            raise ValueError(f"Unexpected symlink: {path}")
        if path.is_dir():
            if not source.is_dir():
                path.rmdir()
        elif not source.is_file():
            path.unlink()
    for source in sorted(output.rglob("*")):
        target = site / source.relative_to(output)
        if source.is_dir():
            target.mkdir(exist_ok=True)
        elif not target.exists() or target.read_bytes() != source.read_bytes():
            source.replace(target)
    check_output(site)


def error_root():
    repo = os.environ.get("GITHUB_REPOSITORY", "").split("/")[-1]
    return f"/{repo}/" if repo and not repo.lower().endswith(".github.io") else "/"


def build():
    with TemporaryDirectory(dir=SITE.parent, suffix=".nosync") as folder:
        output = Path(folder) / "site"
        output.mkdir()
        menu = load_bar_menu()
        catalogs = resolve_catalogs(load_catalogs(WEB / "data"))
        catalogs["directory"] = directory(WEB, catalogs, menu)
        catalogs["bar-lessons"] = bar_lessons(menu, catalogs["directory"])
        assets = build_assets(output, catalogs)
        assets["release"] = release_version()
        (output / "_headers").write_text(static_headers(), encoding="utf-8")
        for route, html in pages(assets, menu, catalogs["directory"]):
            target = output / route / "index.html"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(html, encoding="utf-8")
        error = page(assets, "404.html", "Страница не найдена", "Вернуться к материалам бара",
                     None, block("not-found"), error_root=error_root())
        (output / "404.html").write_text(error, encoding="utf-8")
        shutil.copyfile(WEB / "images/common/mark.svg", output / "mark.svg")
        shutil.copytree(WEB / "fonts", output / "fonts", ignore=shutil.ignore_patterns(".*"))
        shutil.copyfile(ROOT / "LICENSE", output / "LICENSE.txt")
        generate(output, assets["release"])
        install_output(output, SITE)
    print(f"Built {len(list(SITE.rglob('index.html')))} pages in {SITE}")
    bar = (SITE / "bar-menu/index.html").read_bytes()
    print(f"Bar HTML: {sum(len(group['items']) for group in menu)} items, "
          f"{len(bar):,} bytes, {len(gzip.compress(bar)):,} bytes with gzip")


if __name__ == "__main__":
    build()
