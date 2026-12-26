"""Join the bar's current price list with independently maintained product lessons."""
import json
from datetime import date
from urllib.parse import urlsplit
from html import escape
from pathlib import Path

if __package__:
    from .catalog_data import index, require, text, validate_bar_menu, words
else:
    from catalog_data import index, require, text, validate_bar_menu, words

DATA = Path(__file__).resolve().parents[1] / "web/data"


WINE_TYPES = {"Тихое вино", "Игристое вино", "Портвейн", "Херес"}


def load_products(data_dir=DATA):
    products = []
    for path in sorted((data_dir / "bar-products").glob("*.json")):
        records = json.loads(path.read_text(encoding="utf-8"))
        require(isinstance(records, list) and records, f"bar-products/{path.name}")
        products.extend(records)
    return products


def validate_sources(row):
    key = row["id"]
    sources = row.get("sources")
    require(isinstance(sources, dict), f"{key}: sources")
    require(sources.get("status") in {"reference", "manufacturer", "check-label"}, f"{key}: status")
    require(text(sources.get("reviewed")), f"{key}: reviewed")
    date.fromisoformat(sources["reviewed"])
    words(sources, "materials")
    urls = [*sources["materials"], sources.get("photo")]
    if "allergens" in row:
        words(row, "allergens")
    if "allergenStatement" in row:
        require(text(row["allergenStatement"]) and "allergens" not in row, f"{key}: allergenStatement")
    if ("manufacturer" in sources or sources["status"] == "manufacturer"
            or {"allergens", "allergenStatement", "strengthEdition"} & row.keys()):
        urls.append(sources.get("manufacturer"))
    for url in urls:
        require(text(url) and urlsplit(url).scheme == "https" and urlsplit(url).hostname
                and not any(c in url for c in " <>\n|"), f"{key}: invalid source URL")


def load_bar_menu(data_dir=DATA):
    def read(name):
        return json.loads((data_dir / f"{name}.json").read_text(encoding="utf-8"))

    products = index(load_products(data_dir), "id", "bar-products")
    groups = read("bar-menu")
    require(isinstance(groups, list) and groups, "bar-menu")
    for key, row in products.items():
        validate_sources(row)
        require(not {"servings", "price", "ml", "section", "title"} & row.keys(), f"{key}: menu data in product")
        for field in ("type", "country", "producer", "materials", "production", "finish", "pairing", "guest"):
            require(text(row.get(field)), f"{key}: {field}")
        require(any(field in row for field in ("strength", "strengthNote", "strengthEdition")),
                f"{key}: missing strength or reference")
        if row["type"] in WINE_TYPES:
            for field in ("sweetness", "temperature", "acidity", "tannins", "appellation", "region"):
                require(text(row.get(field)), f"{key}: {field}")
            require("grapes" in row or text(row.get("blend")), f"{key}: grape composition")
        if "recipeIdeas" in row:
            words(row, "recipeIdeas")
            require(len(set(row["recipeIdeas"])) == len(row["recipeIdeas"]), f"{key}: duplicate recipe")

        for field in ("region", "sweetness", "color", "example", "lesson", "maturation", "blend", "cocktailNote", "strengthNote"):
            require(field not in row or text(row[field]), f"{key}: {field}")
        if "grapes" in row:
            words(row, "grapes")
        if "age" in row:
            require("maturation" not in row, f"{key}: conflicting age")
            require(type(row["age"]) is int and row["age"] > 0, f"{key}: age")
        if "strengthEdition" in row:
            edition = row["strengthEdition"]
            require(not {"strengthNote", "strength"} & row.keys() and isinstance(edition, dict)
                    and type(edition.get("value")) in (int, float) and 0 < edition["value"] <= 100
                    and type(edition.get("vintage")) is int and 1900 <= edition["vintage"] <= 2100
                    and type(edition.get("approximate")) is bool,
                    f"{key}: strengthEdition")
        if "strengthSource" in row:
            require(text(row["strengthSource"]) and "strength" in row and "manufacturer" in row["sources"],
                    f"{key}: strengthSource")
        if "strength" in row:
            require("strengthNote" not in row, f"{key}: conflicting strength")
            value = row["strength"]
            require(type(value) in (float, int) and 0 < value <= 100, f"{key}: strength")
    for group in groups:
        require(isinstance(group, dict) and set(group) == {"section", "title", "items"}, "bar group")
        require(isinstance(group["items"], list), "bar items")
        for item in group["items"]:
            require(isinstance(item, dict) and set(item) == {"id", "servings"}, "bar menu item")
            key = item["id"]
            require(text(key) and key in products, f"{key}: missing or duplicate product")
            item.update(products.pop(key))
    require(not products, f"Unlisted bar products: {', '.join(products)}")
    validate_bar_menu(groups, {p["id"] for p in read("preparation-recipes")})
    return groups


def rubles(value):
    return f"{value:,} ₽".replace(",", " ")


FILTERS = {
    "type": "Тип напитка", "country": "Страна", "age": "Выдержка, лет", "strength": "Крепость, %",
    "color": "Цвет вина", "sweetness": "Сладость", "grape": "Сорт винограда",
    "serving": "Подача", "price": "Цена порции",
}


def serving_name(ml):
    return {125: "Бокал", 750: "Бутылка", None: "Объём уточнить"}.get(ml, f"{ml} мл")


def render_filters(items):
    values = {key: set() for key in FILTERS}
    for item in items:
        for field in values.keys() & item.keys():
            values[field].add(item[field])
        if "strengthEdition" in item:
            values["strength"].add(item["strengthEdition"]["value"])
        values["grape"].update(item.get("grapes", []))
        for serving in item["servings"]:
            values["price"].add(serving["price"])
            values["serving"].add(serving_name(serving["ml"]))
    controls = []
    for field, label in FILTERS.items():
        options = ['<option value="">Все</option>']
        for value in sorted(values[field]):
            title = rubles(value) if field == "price" else str(value).replace(".", ",")
            options.append(f'<option value="{escape(str(value))}">{escape(title)}</option>')
        controls.append(f'<label>{label}<select id="bar-{field}" data-filter="{field}">'
                        f'{"".join(options)}</select></label>')
    return "\n".join(controls)


def product_facts(item):
    wine = item["type"] in WINE_TYPES
    facts = [("Страна", item["country"]), ("Категория", " · ".join(filter(None, (item["type"], item.get("color")))))]
    extra = [("Регион", item.get("region", item.get("regionNote", "Сверить по этикетке"))),
             ("Производитель", item["producer"]), ("Сырьё", item["materials"])]
    if wine:
        extra.append(("Аппелласьон", item["appellation"]))
    strength = item.get("strengthNote", "Сверить по этикетке")
    if "strength" in item:
        strength = str(item["strength"]).replace(".", ",") + " %"
    elif "strengthEdition" in item:
        edition = item["strengthEdition"]
        value = str(edition["value"]).replace(".", ",")
        strength = ("Около " if edition["approximate"] else "") + f'{value} % · {edition["vintage"]}'
    facts.append(("Крепость", strength))
    if "age" in item:
        years = item["age"]
        unit = "лет" if 11 <= years % 100 <= 14 else {1: "год", 2: "года", 3: "года", 4: "года"}.get(years % 10, "лет")
        facts.append(("Выдержка", f"{years} {unit}"))
    elif "maturation" in item:
        extra.append(("Выдержка", item["maturation"]))
    elif wine or item["type"] in {"Ром", "Коньяк", "Бренди", "Напиток на основе рома"}:
        extra.append(("Выдержка", "Уточнить по техническому листу выпуска"))
    if wine:
        facts.extend([("Температура подачи", item["temperature"]),
                      ("Сортовой состав", item.get("blend") or ", ".join(item["grapes"])),
                      ("Категория сладости", item["sweetness"])])
        extra.extend([("Кислотность", item["acidity"]), ("Танины", item["tannins"])])

    def render(fields):
        return "\n".join(f"<div><dt>{label}</dt><dd>{escape(value)}</dd></div>"
                         for label, value in fields)
    return render(facts), render(extra)


def lesson_links(item, entries):
    related = entries["bar:" + item["id"]]["related"]
    named = [key for key in related if key.startswith(("classic:", "signature:"))]
    ideas = ["classic:" + slug for slug in item.get("recipeIdeas", []) if "classic:" + slug not in named]
    sections = []
    for label, keys in (("Марка указана в рецепте", named), ("Подходит по стилю", ideas)):
        links = []
        for key in keys:
            require(key in entries, f'{item["id"]}: unknown cocktail {key}')
            kind, slug = key.split(":")
            path = "cocktails" if kind == "classic" else "signature-cocktails"
            title = entries[key]["title"].split(" / ")[0]
            links.append(f'<a href="/{path}/#{escape(slug)}">{escape(title)}</a>')
        if links:
            sections.append(f'<p>{label}</p><div class="bar-menu__recipes">{"".join(links)}</div>')
    if item.get("cocktailNote"):
        sections.append(f'<p>{escape(item["cocktailNote"])}</p>')
    if not sections:
        sections.append("<p>В рецептах каталога эта позиция не указана.</p>")
    topics = "".join(f'<a href="/topics/{key.split(":")[1]}/">{escape(entries[key]["title"])}</a>'
                     for key in related if key.startswith("topic:"))
    return "".join(sections), f'<div class="bar-menu__related">Обучение · {topics}</div>' if topics else ""


def render_item(item, assets, block, entries):
    prep = item.get("preparationId")
    link = f'<a href="/tools/preparations/#{prep}">Рецепт заготовки</a>' if prep else ""
    caption = "Пример на фото — " + escape(item["example"]) if item.get("example") else ""
    meta = [item[k] for k in ("type", "color", "sweetness", "country") if k in item]
    if item.get("assorted"):
        meta.append("В ассортименте")
    recipes, topics = lesson_links(item, entries)
    note = f'<p>{escape(item["lesson"])}</p>' if "lesson" in item else ""
    reference = item.get("strengthSource", "")
    if "strengthNote" in item or "strengthEdition" in item:
        reference = "Крепость дана для ориентира. Сверь её с этикеткой."
    if reference:
        reference = f'<p class="bar-menu__reference">{escape(reference)}</p>'
    prices, details = [], [escape(item["type"])]
    filters = {k: item[k] for k in FILTERS if k in item}
    if "strengthEdition" in item:
        filters["edition"] = item["strengthEdition"]["value"]
    filters["grape"] = item.get("grapes", [])
    filters["servings"] = []
    for serving in item["servings"]:
        ml = serving["ml"]
        filters["servings"].append([serving_name(ml), serving["price"]])
        volume = f"{ml} мл" if ml else "Объём уточнить"
        price = rubles(serving["price"])
        prices.append(f'<span class="bar-menu-item__volume">{volume}</span><b>{price}</b>')
        details.append(f'<span>{volume} · {price}</span>')
    facts, extra = product_facts(item)
    warning = "Полный состав не подтверждён. Сверь этикетку и документацию поставщика."
    source = ""
    if item.get("allergens") or item.get("allergenStatement"):
        warning = item.get("allergenStatement") or (
            "По данным производителя — " + ", ".join(item["allergens"]) + ". Сверь конкретный выпуск.")
        source = f'<a href="{escape(item["sources"]["manufacturer"])}" target="_blank" rel="noopener noreferrer">Данные производителя</a>'
    elif item["type"] in WINE_TYPES:
        warning = "Проверь сульфиты и другие аллергены по этикетке конкретного урожая."
    return block("bar-menu-item", key=item["id"], drink=escape(item["name"]), prices="".join(prices),
                 filters=escape(json.dumps(filters, ensure_ascii=False, separators=(",", ":"))),
                 meta=escape(" · ".join(meta)), details=" · ".join(details), aliases=escape(item["aliases"]),
                 image=assets["bottles/" + item["id"] + ".webp"], caption=caption, lesson=note,
                 facts=facts, extra=extra, allergens=escape(warning), allergenSource=source, reference=reference, about=escape(item["about"]),
                 recipes=recipes, topics=topics,
                 production=escape(item["production"]), finish=escape(item["finish"]),
                 pairing=escape(item["pairing"]), guest=escape(item["guest"]),
                 taste=escape(item["taste"]), service=escape(item["service"]), link=link)


def bar_menu(assets, block, groups, rows):
    entries_by_key = {row["key"]: row for row in rows}
    sections = {}
    for group in groups:
        section = escape(group["section"])
        title = escape(group["title"])
        cards = [render_item(item, assets, block, entries_by_key) for item in group["items"]]
        sections.setdefault(section, {})[title] = (
            f'<section class="bar-menu__group" data-group="{title}"><h3>{title} <span>{len(cards)}</span></h3>'
            f'<ul>{"".join(cards)}</ul></section>')
    options = [f'<option>{name}</option>' for name in sections]
    panels = []
    for name, entries in sections.items():
        choices = "".join(f'<option>{title}</option>' for title in entries)
        options.append(f'<optgroup label="{name}">{choices}</optgroup>')
        panels.append(f'<section class="bar-menu__section" data-section="{name}"><h2>{name}</h2>'
                      f'{"".join(entries.values())}</section>')
    return block("bar-menu", options="".join(options), sections="\n".join(panels),
                 filters=render_filters(item for group in groups for item in group["items"]))
