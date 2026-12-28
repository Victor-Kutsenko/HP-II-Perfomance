"""Validate the editorial catalogs and expand their references for static clients."""
import json
import re
from copy import deepcopy
from fractions import Fraction
from urllib.parse import urlsplit

CATALOGS = ("cocktails", "signature-cocktails", "premix-recipes", "preparation-recipes")
BASES = set("Джин Виски Водка Ром Текила Мескаль Бренди Писко Кашаса Агуардьенте Граппа Вино Вермут Ликёр Биттер".split()) | {"Игристое вино"}
TASTES = set(("Кислый Сладкий Горький Сухой Пряный Травяной Цитрусовый Фруктовый Ягодный "
              "Цветочный Ореховый Сливочный Кофейный Дымный Острый Освежающий").split())
PREP_GROUPS = {"Базовые", "Кордиалы", "Б/А", "Алкоголь для коктейлей", "Ароматизаторы-спреи для бара",
               "Настойки", "Пены", "Гарниши"}
IBA_GROUPS = {"unforgettables", "contemporary", "new-era"}
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
AMOUNT = re.compile(
    r"(?:[1-9]\d*(?:[.,]\d+)?|0[.,]\d*[1-9]\d*|½)(?:–[1-9]\d*)? "
    r"(?:мл|г|шт\.?|барная ложка|барные ложки|ч\. л\.|дэш|дэша|кубик|ломтик|ломтика|тонких ломтика|"
    r"порция|щепотка|капля|капли|капель|веточки|веточек|кружка)|доверху|немного|несколько капель|по вкусу"
)


def read_catalog(folder, name):
    def read(path):
        return json.loads(path.read_text(encoding="utf-8"))

    if name != "signature-cocktails":
        return read(folder / f"{name}.json")
    drinks = []
    for group, filename in (("cocktails", "cocktails"), ("lemonades", "lemonades"), ("teas", "tea")):
        rows = read(folder / "signature-menu" / f"{filename}.json")
        require(all(row.get("menuGroup") == group for row in rows), f"{filename}: menuGroup")
        drinks.extend(rows)
    return drinks


def load_catalogs(folder):
    return {name: read_catalog(folder, name) for name in (*CATALOGS, "ingredients")}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def positive(value):
    # Outside this range JS may serialize a dose in exponent notation or lose integer precision.
    return type(value) in (float, int) and 0.000001 <= value <= 2**53 - 1


def words(row, field, choices=None, minimum=1):
    values = row.get(field)
    require(isinstance(values, list) and len(values) >= minimum and all(map(text, values)), field)
    if choices:
        require(set(values) <= choices, f"{field}: {values}")


def validate_drink(row, classic):
    group = "cocktails" if classic else row.get("menuGroup")
    require(group in ("cocktails", "lemonades", "teas"), "menuGroup")
    for field in ("russian", "source"):
        require(text(row.get(field)), field)
    if group != "teas":
        for field in ("glass", "garnish", "method"):
            require(text(row.get(field)), field)
    words(row, "aliases", minimum=0)
    words(row, "bases", BASES if group == "cocktails" else {"Без алкоголя"})
    words(row, "tastes", TASTES)
    words(row, "highlights" if classic else "tastingNotes", minimum=2)
    if classic:
        require(row.get("ibaGroup") in IBA_GROUPS, "ibaGroup")
    else:
        for field in ("profile", "description"):
            require(text(row.get(field)), field)
        if group == "cocktails":
            require(text(row.get("abv")), "abv")
        else:
            require("abv" not in row and text(row.get("volume")), "volume")
    if group == "lemonades":
        pitcher = row.get("pitcher")
        require(isinstance(pitcher, dict) and text(pitcher.get("glass"))
                and text(pitcher.get("volume")) and pitcher["volume"] != row["volume"], "pitcher")
    else:
        require("pitcher" not in row, "pitcher")
    if classic or "sourceUrl" in row:
        url = row.get("sourceUrl")
        require(text(url) and re.fullmatch(r"https://iba-world\.com/iba-cocktail/[a-z0-9-]+/", url), "sourceUrl")
    for item in row["ingredients"] + row.get("pitcher", {}).get("ingredients", []):
        amount = item.get("amount")
        if group == "teas" and item["name"] == "Вода" and amount == f"до {row['volume']}":
            amount = row["volume"]
        require(text(amount) and AMOUNT.fullmatch(amount), f"amount: {item['name']}")


def validate_prep(row):
    require(row.get("group") in PREP_GROUPS, "group")
    require(row.get("unit") in ("г", "мл"), "unit")
    require(text(row.get("method")), "method")
    for flag in ("measure", "blockCalculation", "recipeOnly"):
        require(isinstance(row.get(flag, False), bool), flag)
    if row.get("recipeOnly"):
        require(not row.get("measure") and not row.get("blockCalculation"), "recipeOnly")
    if row.get("blockCalculation"):
        require(text(row.get("note")), "Для заблокированного расчёта нужна причина")
    if "yieldQty" in row or not (row.get("measure") or row.get("recipeOnly")):
        require(positive(row.get("yieldQty")), "yieldQty")
    if "aliases" in row:
        words(row, "aliases", minimum=0)
    if not row.get("recipeOnly"):
        require(any(not item.get("byEye") for item in row["ingredients"]), "Нужен ингредиент для пересчёта")
    for item in row["ingredients"]:
        require(isinstance(item.get("byEye", False), bool), "byEye")
        if item.get("byEye"):
            require(not {"quantity", "unit", "label"}.intersection(item), "Для ингредиента на глаз не задавайте дозировку")
            continue
        require(item.get("unit") in {"г", "мл", "дэша", "капли", "капель", "палочки", "шт."}, "ingredient unit")
        require(positive(item.get("quantity")), f"quantity: {item['name']}")
    if row["group"] == "Кордиалы":
        # Sum only known volumes. Drops and solids are not millilitres of finished product.
        total = sum(i["quantity"] for i in row["ingredients"] if i.get("unit") == "мл")
        if total != row.get("yieldQty"):
            require(row.get("measure") and text(row.get("note")), "подтвердите выход кордиала")
            row["inputVolumeMl"] = total


def index(rows, field, label):
    require(isinstance(rows, list) and rows, label)
    result = {}
    for row in rows:
        key = row.get(field) if isinstance(row, dict) else None
        require(text(key) and SLUG.fullmatch(key) and key not in result, f"{label}: {field}={key}")
        result[key] = row
    return result


def validate_bar_menu(groups, prep_ids):
    require(isinstance(groups, list) and groups, "bar-menu")
    items = []
    titles = set()
    for group in groups:
        require(text(group.get("section")), "bar section")
        require(text(group.get("title")) and isinstance(group.get("items"), list) and group["items"], "bar group")
        require(group["title"] not in titles, "duplicate bar group")
        titles.add(group["title"])
        items.extend(group["items"])
    for key, row in index(items, "id", "bar-menu").items():
        for field in ("name", "aliases", "about", "taste", "service"):
            require(text(row.get(field)), f"{key}: {field}")
        servings = row.get("servings")
        require(isinstance(servings, list) and servings, f"{key}: servings")
        volumes = set()
        for serving in servings:
            require(isinstance(serving, dict) and "ml" in serving, f"{key}: serving")
            ml = serving["ml"]
            require((ml is None and len(servings) == 1) or (type(ml) is int and ml > 0), f"{key}: ml")
            require(ml not in volumes, f"{key}: duplicate volume")
            volumes.add(ml)
            require(type(serving.get("price")) is int and serving["price"] > 0, f"{key}: price")
        if "preparationId" in row:
            require(row["preparationId"] in prep_ids, f"{key}: preparationId")
        if row.get("assorted"):
            require(text(row.get("example")), f"{key}: example")


def validate_topics(groups):
    index(groups, "id", "categories")
    topics = []
    for group in groups:
        require(text(group.get("title")), "category title")
        require(isinstance(group.get("topics"), list) and group["topics"], "topics")
        topics.extend(group["topics"])
    index(topics, "slug", "topics")
    for topic in topics:
        require(text(topic.get("title")) and text(topic.get("description")), topic["slug"])


def ingredient_key(part):
    fields = [key for key in ("preparationId", "ingredientId") if key in part]
    require(len(fields) == 1, "укажите preparationId или ingredientId")
    field = fields[0]
    value = part[field]
    require(text(value) and SLUG.fullmatch(value), field)
    return field, value


def serving_ingredients(serving):
    available = {}
    for item in serving:
        if "ingredientId" in item or "preparationId" in item:
            key = ingredient_key(item)
            require(key not in available, f"повтор ингредиента {key[1]}")
            available[key] = item
    return available


def validate_premix(parts, available):
    require(len(parts) >= 2 and all(positive(i.get("ml")) for i in parts), "ml")
    ratios = set()
    for part in parts:
        key = ingredient_key(part)
        require(key in available, f"отсутствующий или повторный ингредиент {key[1]}")
        ingredient = available.pop(key)
        require("name" not in part, "название ингредиента берётся из коктейля")
        amount = ingredient["amount"]
        require(re.fullmatch(r"[0-9]+(?:[.,][0-9]+)? мл", amount), "для премикса нужен объём в мл")
        dose = Fraction(amount.split()[0].replace(",", "."))
        ratios.add(Fraction(str(part["ml"])) / dose)
    require(len(ratios) == 1, "пропорции премикса не совпадают с коктейлем")


def resolve_ingredients(parts, preps, key, registry):
    require(isinstance(parts, list) and parts and all(isinstance(i, dict) for i in parts), "ingredients")
    for part in parts:
        if "ingredientId" in part:
            _, ref = ingredient_key(part)
            require(ref in registry and "name" not in part, f"ingredientId: {ref}")
            part["name"] = registry[ref]["name"]
        elif "preparationId" not in part:
            raise ValueError("ingredientId or preparationId required")
        if "aliases" in part:
            words(part, "aliases", minimum=0)
        if "preparationId" in part:
            ref = part["preparationId"]
            require(text(ref) and ref in preps and ref != key and "name" not in part,
                    f"preparationId: {ref}")
            part["name"] = preps[ref]["name"]
            if preps[ref].get("aliases"):
                part["aliases"] = preps[ref]["aliases"]
        require(text(part.get("name")), "ingredient name")


def ingredient_registry(rows):
    registry = index(rows, "id", "ingredients")
    names = set()
    for entry in registry.values():
        require(text(entry.get("name")) and entry["name"].casefold() not in names, entry["id"])
        names.add(entry["name"].casefold())
        require(entry.keys() <= {"id", "name", "check", "declared", "riskCheck", "checkSource"}, entry["id"])
        if "checkSource" in entry:
            url = entry["checkSource"]
            require(("check" in entry or "riskCheck" in entry) and text(url) and urlsplit(url).scheme == "https"
                    and urlsplit(url).hostname and not re.search(r"[\s<>|()]", url),
                    f"{entry['id']}: checkSource")
        for field in ("declared", "check", "riskCheck"):
            if field in entry:
                words(entry, field)
    return registry


def allergen_notice(parts, registry):
    declared, check, risks = [], [], {}
    for part in parts:
        if "ingredientId" not in part:
            continue
        ingredient = registry[part["ingredientId"]]
        declared.extend(ingredient.get("declared", []))
        for risk in ingredient.get("riskCheck", []):
            risks.setdefault(risk, []).append(ingredient["name"])
        if "check" in ingredient:
            labels = ", ".join(ingredient["check"])
            check.append(f"{ingredient['name']} ({labels})")
    factors = [f'{risk} ({", ".join(dict.fromkeys(names))})' for risk, names in risks.items()]
    status = "declared" if declared else "check" if check or risks else "unknown"
    return status, {
        "declared": "По рецепту — " + ", ".join(dict.fromkeys(declared)) + "." if declared else "",
        "risks": "Проверь по этикетке — " + ", ".join(factors) + "." if factors else "",
        "check": "Сверь состав — " + ", ".join(dict.fromkeys(check)) + "." if check else "",
    }


def add_reviews(serving, preps, registry, garnish=None, garnish_id=None):
    """Keep warnings scoped to the components in this serving or batch."""
    reviews = []
    components = list(serving["ingredients"])
    if garnish_id:
        components.append({"ingredientId": garnish_id})
    seen = set()
    direct = {part.get("preparationId") for part in serving["ingredients"]} | {garnish}

    def visit(ref):
        if not ref or ref in seen:
            return
        seen.add(ref)
        prep = preps[ref]
        components.extend(prep["ingredients"])
        # A yield-only measurement matters when scaling this component.
        # Actual recipe discrepancies still propagate through nested preparations.
        if prep.get("note") or (prep.get("measure") and ref in direct):
            reviews.append({
                "preparationId": ref, "name": prep["name"],
                "note": prep.get("note") or "Для пересчёта измерь выход исходной партии.",
                "measure": prep.get("measure", False),
                "blockCalculation": prep.get("blockCalculation", False),
            })
        for item in prep["ingredients"]:
            visit(item.get("preparationId"))

    for item in serving["ingredients"]:
        visit(item.get("preparationId"))
    visit(garnish)
    serving["allergenStatus"], serving["allergenNotice"] = allergen_notice(components, registry)
    if reviews:
        serving["reviews"] = reviews


def resolve_catalogs(source):
    data = deepcopy(source)
    registry = ingredient_registry(data.pop("ingredients"))
    preps = index(data["preparation-recipes"], "id", "preparation-recipes")
    drinks = index(data["signature-cocktails"], "id", "signature-cocktails")
    index(data["cocktails"], "id", "cocktails")
    mixes = index(data["premix-recipes"], "cocktailId", "premix-recipes")
    require(mixes.keys() <= drinks.keys(), "Проверьте соответствие коктейлей и премиксов")
    servings = {}
    taken = set(preps)
    for key, prep in preps.items():
        if "legacyId" in prep:
            old = prep["legacyId"]
            require(text(old) and re.fullmatch(r"prep-\d+", old) and old not in taken, f"{key}: legacyId")
            taken.add(old)
    for catalog in CATALOGS:
        for row in data[catalog]:
            key = row.get("id", row.get("cocktailId"))
            try:
                parts = row.get("ingredients")
                require(isinstance(parts, list) and parts and all(isinstance(i, dict) for i in parts), "ingredients")
                if catalog == "premix-recipes":
                    drink = drinks[row["cocktailId"]]
                    require("name" not in row, "название берётся из авторского коктейля")
                    row["name"] = f'{drink["russian"]} / {drink["name"]}'
                    validate_premix(parts, servings[row["cocktailId"]].copy())
                if "garnishIngredientId" in row:
                    ref = row["garnishIngredientId"]
                    require(ref in registry and "garnish" not in row and "garnishPreparationId" not in row,
                            "garnishIngredientId")
                    row["garnish"] = registry[ref]["name"]
                if "garnishPreparationId" in row:
                    require(row["garnishPreparationId"] in preps, "garnishPreparationId")
                require(text(row.get("name")), "name")
                resolve_ingredients(parts, preps, key, registry)
                if "pitcher" in row:
                    require(isinstance(row["pitcher"], dict), "pitcher")
                    resolve_ingredients(row["pitcher"].get("ingredients"), preps, key, registry)
                if catalog == "preparation-recipes":
                    validate_prep(row)
                elif catalog != "premix-recipes":
                    validate_drink(row, catalog == "cocktails")
                    if catalog == "signature-cocktails":
                        servings[key] = serving_ingredients(parts)
            except (ValueError, KeyError, TypeError) as exc:
                raise ValueError(f"{catalog}/{key}: {exc}") from exc
    for catalog in CATALOGS:
        names = [row["name"].casefold().strip() for row in data[catalog]]
        require(len(set(names)) == len(names), f"{catalog}: повтор названия")
        for row in data[catalog]:
            add_reviews(row, preps, registry, row.get("garnishPreparationId"), row.get("garnishIngredientId"))
            if "pitcher" in row:
                add_reviews(row["pitcher"], preps, registry, row.get("garnishPreparationId"), row.get("garnishIngredientId"))
    urls = [row["sourceUrl"] for row in data["cocktails"]]
    require(len(set(urls)) == len(urls), "Повтор ссылки IBA")
    return data
