"""Join the bar's current price list with independently maintained product lessons."""
import json
from datetime import date
from urllib.parse import urlsplit
from html import escape
from pathlib import Path

if __package__:
    from .composition import ORIGINS, STATUS, DISCLOSURES, evidence, validate_composition
    from .catalog_data import index, require, text, validate_bar_menu, words
else:
    from composition import ORIGINS, STATUS, DISCLOSURES, evidence, validate_composition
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


def valid_strength(value):
    return type(value) in (float, int) and 0 < value <= 100


def validate_vintages(row):
    key = row["id"]
    require("strengthEdition" not in row, f"{key}: use vintages")
    if "vintages" not in row:
        return
    vintages = row["vintages"]
    require(row["type"] in WINE_TYPES and isinstance(vintages, list) and vintages
            and "strengthNote" not in row, f"{key}: vintages")
    years = set()
    for entry in vintages:
        require(isinstance(entry, dict), f"{key}: vintage")
        year = entry.get("year")
        require(type(year) is int and 1900 <= year <= 2100 and year not in years, f"{key}: vintage year")
        years.add(year)
        require(text(entry.get("source")), f"{key}: vintage source")
        require("strength" in entry or "note" in entry, f"{key}: empty vintage")
        if "note" in entry:
            require(text(entry["note"]), f"{key}: vintage note")
        if "strength" in entry:
            require(valid_strength(entry["strength"]), f"{key}: vintage strength")
        if "approximate" in entry:
            require(type(entry["approximate"]) is bool and "strength" in entry, f"{key}: approximate")
    require(any("strength" in v for v in vintages) or "strength" in row, f"{key}: missing strength")


def validate_sources(row):
    key = row["id"]
    sources = row.get("sources")
    require(isinstance(sources, dict), f"{key}: sources")
    require(sources.get("status") in {"reference", "manufacturer", "check-label"}, f"{key}: status")
    require(text(sources.get("reviewed")), f"{key}: reviewed")
    date.fromisoformat(sources["reviewed"])
    words(sources, "materials")
    urls = [*sources["materials"], sources.get("photo")]
    urls.extend(v["source"] for v in row.get("vintages", []))
    validate_composition(row)
    if "manufacturer" in sources or sources["status"] == "manufacturer":
        urls.append(sources.get("manufacturer"))
    for url in urls:
        require(text(url) and urlsplit(url).scheme == "https" and urlsplit(url).hostname
                and not any(c in url for c in " <>\n|"), f"{key}: invalid source URL")


def menu_pairing(key, entries, dishes, notes):
    require(isinstance(entries, list) and 1 <= len(entries) <= 3, f"{key}: expected 1–3 dishes")
    seen = set()
    result = []
    for entry in entries:
        require(isinstance(entry, dict) and set(entry) <= {"dish", "note"}, f"{key}: invalid pairing")
        dish = entry.get("dish")
        require(text(dish) and dish in dishes, f"{key}: unknown dish {dish}")
        name = dishes[dish]
        require(name not in seen, f"{key}: duplicate dish {dish}")
        seen.add(name)
        if "note" in entry:
            note = entry["note"]
            require(text(note) and note in notes, f"{key}: unknown pairing note {note}")
            name += " — " + notes[note].strip()
        result.append(name)
    return result


def load_bar_menu(data_dir=DATA):
    def read(name):
        return json.loads((data_dir / f"{name}.json").read_text(encoding="utf-8"))

    products = index(load_products(data_dir), "id", "bar-products")
    pairings = read("menu-pairings")
    dishes, drinks = pairings["dishes"], pairings["drinks"]
    require(isinstance(dishes, dict) and dishes and all(map(text, dishes.values())), "menu-pairings: dishes")
    notes = pairings.get("notes")
    require(isinstance(notes, dict) and all(text(k) and text(v) for k, v in notes.items()), "menu-pairings: notes")
    require(isinstance(drinks, dict) and drinks.keys() == products.keys(), "menu-pairings: drink IDs")
    groups = read("bar-menu")
    require(isinstance(groups, list) and groups, "bar-menu")
    for key, row in products.items():
        row["menuPairing"] = menu_pairing(key, drinks[key], dishes, notes)
        row["dishIds"] = [entry["dish"] for entry in drinks[key]]
        row["dishNames"] = [dishes[dish] for dish in row["dishIds"]]
        validate_vintages(row)
        validate_sources(row)
        require(not {"servings", "price", "ml", "section", "title"} & row.keys(), f"{key}: menu data in product")
        for field in ("name", "type", "country", "producer", "materials", "production", "finish", "pairing", "guest", "about", "service", "taste"):
            require(text(row.get(field)), f"{key}: {field}")
        require(any(field in row for field in ("strength", "strengthNote", "vintages")),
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
        if "strengthSource" in row:
            require(text(row["strengthSource"]) and "strength" in row and "manufacturer" in row["sources"],
                    f"{key}: strengthSource")
        if "strength" in row:
            require("strengthNote" not in row, f"{key}: conflicting strength")
            require(valid_strength(row["strength"]), f"{key}: strength")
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
    "type": "Тип напитка", "country": "Страна", "strength": "Крепость, %",
    "price": "Цена порции", "serving": "Подача", "composition": "Статус состава",
    "age": "Выдержка, лет", "color": "Цвет вина", "sweetness": "Сладость",
    "grape": "Сорт винограда", "dish": "Сочетается с блюдом",
}
FILTER_GROUPS = {
    "Основные": ("type", "country", "strength", "price", "serving", "composition"),
    "Дополнительные": ("age", "color", "sweetness", "grape"),
    "Гастрономия": ("dish",),
}


def serving_name(ml):
    return {125: "Бокал", 750: "Бутылка", None: "Объём уточнить"}.get(ml, f"{ml} мл")


def vintage_strengths(item):
    return sorted({v["strength"] for v in item.get("vintages", []) if "strength" in v})


def render_filters(items):
    values = {key: set() for key in FILTERS}
    dishes = {}
    for item in items:
        dishes.update(zip(item["dishIds"], item["dishNames"]))
        for field in (values.keys() & item.keys()) - {"composition"}:
            values[field].add(item[field])
        values["strength"].update(vintage_strengths(item))
        values["grape"].update(item.get("grapes", []))
        for serving in item["servings"]:
            values["price"].add(serving["price"])
            values["serving"].add(serving_name(serving["ml"]))
    controls = {}
    for field, label in FILTERS.items():
        options = ['<option value="">Все</option>']
        if field == "composition":
            for key, name in STATUS.items():
                options.append(f'<option value="{key}">{name}</option>')
        if field == "dish":
            for key, name in sorted(dishes.items(), key=lambda pair: pair[1]):
                options.append(f'<option value="{escape(key)}">{escape(name)}</option>')
        if field == "price":
            options.append('<option value="max-1000" aria-label="До 1 000 ₽ включительно">≤ 1 000 ₽</option>')
        for value in sorted(values[field]):
            title = rubles(value) if field == "price" else str(value).replace(".", ",")
            options.append(f'<option value="{escape(str(value))}">{escape(title)}</option>')
        controls[field] = (f'<label>{label}<select id="bar-{field}" data-filter="{field}">'
                           f'{"".join(options)}</select></label>')
    return "\n".join(f'<fieldset><legend>{title}</legend><div class="bar-menu__filters">'
                     + "".join(controls[key] for key in fields) + "</div></fieldset>"
                     for title, fields in FILTER_GROUPS.items())


def strength_text(values):
    bounds = [values[0]] if len(values) == 1 else [values[0], values[-1]]
    return "–".join(str(v).replace(".", ",") for v in bounds) + " %"


def render_vintages(item):
    if not item.get("vintages"):
        return ""
    rows = []
    for entry in sorted(item["vintages"], key=lambda v: v["year"], reverse=True):
        year = entry["year"]
        details = []
        if "strength" in entry:
            details.append(("≈ " if entry.get("approximate") else "") + strength_text([entry["strength"]]))
        if "note" in entry:
            details.append(escape(entry["note"]))
        rows.append(f'<div><dt>{year}</dt><dd>{" · ".join(details)} '
                    f'<a href="{escape(entry["source"])}" target="_blank" rel="noopener noreferrer" '
                    f'aria-label="Источник за {year} год">Источник</a></dd></div>')
    return ('<details class="bar-menu__vintages"><summary>Характеристики по годам урожая</summary>'
            '<p>Справочные данные. Год и крепость бутылки в баре сверь с этикеткой.</p>'
            f'<dl>{"".join(rows)}</dl></details>')


def product_facts(item):
    wine = item["type"] in WINE_TYPES
    facts = [("Страна", item["country"]), ("Категория", " · ".join(filter(None, (item["type"], item.get("color")))))]
    extra = [("Регион", item.get("region", item.get("regionNote", "Сверить по этикетке"))),
             ("Производитель", item["producer"]), ("Сырьё", item["materials"])]
    if wine:
        extra.append(("Аппелласьон", item["appellation"]))
    strength = item.get("strengthNote", "Сверить по этикетке")
    if "strength" in item:
        strength = strength_text([item["strength"]])
    elif "vintages" in item:
        strength = strength_text(vintage_strengths(item))
        if any(v.get("approximate") for v in item["vintages"]):
            strength = "≈ " + strength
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
    for label, keys in (("Используется в наших рецептах", named), ("Подходит для приготовления", ideas)):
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
    return "".join(sections), f'<div class="bar-menu__related">Теория · {topics}</div>' if topics else ""


def category_check(kind):
    """Category guidance is never a declaration about a particular bottle."""
    if kind in WINE_TYPES or kind == "Вермут":
        return "При аллергии на молоко или яйцо уточни, остались ли их белки после осветления вина."
    if kind in {"Бурбон", "Купажированный виски", "Зерновой виски", "Односолодовый виски"}:
        return "Злаки в сырье не подтверждают наличие глютена в дистилляте. Уточни состав добавок после перегонки."
    if kind in {"Ром", "Напиток на основе рома"}:
        return "Для пряного или ароматизированного рома уточни состав специй, экстрактов и ароматизаторов."
    if kind in {"Бренди", "Коньяк", "Кальвадос"}:
        return "Сведения о сульфитах в вине или сидре не описывают готовый дистиллят. Уточни состав после перегонки."
    if kind in {"Водка", "Текила"}:
        return "Если в напиток после перегонки добавляли настои или ароматизаторы, запроси их полный состав."
    if kind == "Джин":
        return "Уточни состав растительной смеси, в том числе использование миндаля, и добавки после перегонки."
    if kind == "Ликёр":
        return "В разных ликёрах используют молоко, яйцо или орехи. Уточни состав основы и ароматизаторов."
    if kind in {"Аперитив", "Биттер"}:
        return "Уточни состав травяных и фруктовых экстрактов, особенно если гость назвал конкретную пряность или фрукт."
    if kind == "Соджу":
        return "Уточни, есть ли в составе фруктовый сок, концентрат или только ароматизатор."
    return ""


def bottle_notice(item):
    info = item.get("composition", {})
    declared = info.get("declared", [])
    risks = info.get("riskNote", "")
    origin = ORIGINS[info["sources"][0]["kind"]] if info else "Сведения о категории"
    prefix = "По данным производителя — " if origin == "Производитель" else origin + " — "
    if info.get("risks"):
        risks = prefix + ", ".join(info["risks"]) + "."
    elif not risks and item["type"] in WINE_TYPES | {"Вермут"}:
        risks = "Проверь сульфиты (диоксид серы, E220) по маркировке этого выпуска."
    check = info.get("check", "")
    if not check and (item["type"] in WINE_TYPES | {"Вермут"} or not DISCLOSURES & info.keys()):
        check = category_check(item["type"])
    status = info.get("status", "check" if risks or check else "unknown")
    return status, {
        "declared": prefix + ", ".join(declared) + "." if declared else "",
        "risks": risks,
        "check": " ".join(filter(None, [info.get("traces"), check])),
    }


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
    if "strengthNote" in item or ("vintages" in item and "strength" not in item):
        reference = "Крепость дана для ориентира. Сверь её с этикеткой."
    if reference:
        reference = f'<p class="bar-menu__reference">{escape(reference)}</p>'
    prices, details = [], [escape(item["type"])]
    filters = {k: item[k] for k in FILTERS if k in item and k != "composition"}
    editions = [v for v in vintage_strengths(item) if v != item.get("strength")]
    if editions:
        filters["editions"] = editions
    filters["grape"] = item.get("grapes", [])
    filters["dish"] = item["dishIds"]
    filters["servings"] = []
    for serving in item["servings"]:
        ml = serving["ml"]
        filters["servings"].append([serving_name(ml), serving["price"]])
        volume = f"{ml} мл" if ml else "Объём уточнить"
        price = rubles(serving["price"])
        prices.append(f'<span class="bar-menu-item__volume">{volume}</span><b>{price}</b>')
        details.append(f'<span>{volume} · {price}</span>')
    facts, extra = product_facts(item)
    status, notice = bottle_notice(item)
    info = item["composition"]
    filters["composition"] = status
    links = []
    for kind, href in evidence(item):
        source = ORIGINS[kind]
        if href:
            host = escape(urlsplit(href).hostname.removeprefix("www."))
            source += f' · <a href="{escape(href)}" target="_blank" rel="noopener noreferrer">{host}</a>'
        links.append(f'<span>{source}</span>')
    reviewed = date.fromisoformat(info["reviewed"])
    team = " · Сверено командой" if info["teamVerified"] else ""
    links.append(f"<span>Проверка источников · {reviewed:%d.%m.%Y}{team}</span>")
    summary = STATUS[status]
    if status == "declared":
        summary = "Подтверждено · " + ", ".join(info["declared"])
    elif status == "check" and not info.get("check") and (info.get("risks") or info.get("riskNote")):
        summary = "Дополнительные факторы риска"
    card = block("bar-menu-item", key=item["id"], drink=escape(item["name"]), prices="".join(prices),
                 filters=escape(json.dumps(filters, ensure_ascii=False, separators=(",", ":"))),
                 meta=escape(" · ".join(meta)), details=" · ".join(details), aliases=escape(item["aliases"]),
                 image=assets["bottles/" + item["id"] + ".webp"], caption=caption, lesson=note,
                 facts=facts, extra=extra, allergenStatus=status, allergens=escape(json.dumps(notice, ensure_ascii=False)),
                 summary=escape(summary), allergenSource="".join(links), reference=reference, about=escape(item["about"]),
                 recipes=recipes, topics=topics, vintages=render_vintages(item),
                 production=escape(item["production"]), finish=escape(item["finish"]),
                 pairing=escape(item["pairing"]), guest=escape(item["guest"]),
                 dishes="".join(f"<li>{escape(name)}</li>" for name in item["menuPairing"]),
                 taste=escape(item["taste"]), service=escape(item["service"]), link=link)
    # Strip indentation repeated in every lesson, keeping whitespace between elements.
    return "\n".join(line.lstrip() for line in card.splitlines() if line.strip())


def bar_menu(assets, block, groups, rows, *, updated=""):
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
    return block("bar-menu", options="".join(options), sections="\n".join(panels), updated=updated,
                 filters=render_filters(item for group in groups for item in group["items"]))
