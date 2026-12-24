"""Join the bar's current price list with independently maintained product lessons."""
import json
from html import escape
from pathlib import Path

if __package__:
    from .catalog_data import index, require, text, validate_bar_menu, words
else:
    from catalog_data import index, require, text, validate_bar_menu, words

DATA = Path(__file__).resolve().parents[1] / "web/data"


def load_bar_menu(data_dir=DATA):
    def read(name):
        return json.loads((data_dir / f"{name}.json").read_text(encoding="utf-8"))

    products = index(read("bar-products"), "id", "bar-products")
    groups = read("bar-menu")
    require(isinstance(groups, list) and groups, "bar-menu")
    for key, row in products.items():
        require(not {"servings", "price", "ml", "section", "title"} & row.keys(), f"{key}: menu data in product")
        require(text(row.get("type")), f"{key}: type")
        for field in ("region", "country", "sweetness", "color", "example", "lesson"):
            require(field not in row or text(row[field]), f"{key}: {field}")
        if "grapes" in row:
            words(row, "grapes")
        if "age" in row:
            require(type(row["age"]) is int and row["age"] > 0, f"{key}: age")
        if "strength" in row:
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


def render_item(item, assets, block):
    prep = item.get("preparationId")
    link = f'<a href="/tools/preparations/#{prep}">Рецепт заготовки</a>' if prep else ""
    caption = "Пример на фото — " + escape(item["example"]) if item.get("example") else ""
    meta = [item[k] for k in ("type", "color", "sweetness", "country") if k in item]
    if item.get("assorted"):
        meta.append("В ассортименте")
    facts = []
    if "region" in item:
        facts.append(item["region"])
    if "grapes" in item:
        facts.append("Виноград — " + ", ".join(item["grapes"]))
    if "age" in item:
        facts.append(f'Выдержка — {item["age"]} лет')
    if "strength" in item:
        strength = str(item["strength"]).replace(".", ",")
        facts.append(f'Крепость по данным производителя — {strength} %. Сверь выпуск на этикетке.')
    lesson = f'<h3>Что запомнить</h3><p>{escape(item["lesson"])}</p>' if "lesson" in item else ""
    prices, details = [], [escape(item["type"])]
    filters = {k: item[k] for k in FILTERS if k in item}
    filters["grape"] = item.get("grapes", [])
    filters["servings"] = []
    for serving in item["servings"]:
        ml = serving["ml"]
        filters["servings"].append([serving_name(ml), serving["price"]])
        volume = f"{ml} мл" if ml else "Объём уточнить"
        price = rubles(serving["price"])
        prices.append(f'<span class="bar-menu-item__volume">{volume}</span><b>{price}</b>')
        details.append(f'<span>{volume} · {price}</span>')
    return block("bar-menu-item", key=item["id"], drink=escape(item["name"]), prices="".join(prices),
                 filters=escape(json.dumps(filters, ensure_ascii=False, separators=(",", ":"))),
                 meta=escape(" · ".join(meta)), details=" · ".join(details), aliases=escape(item["aliases"]),
                 image=assets["bottles/" + item["id"] + ".webp"], caption=caption, lesson=lesson,
                 facts=escape(" · ".join(meta[1:] + facts)), about=escape(item["about"]),
                 taste=escape(item["taste"]), service=escape(item["service"]), link=link)


def bar_menu(assets, block):
    groups = load_bar_menu()
    sections = {}
    for group in groups:
        section = escape(group["section"])
        title = escape(group["title"])
        cards = [render_item(item, assets, block) for item in group["items"]]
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
