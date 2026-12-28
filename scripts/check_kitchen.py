"""Сверить блюда и показать затронутые напитки без изменения справочника."""
import argparse
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

if __package__:
    from .bar_catalog import DATA, load_bar_menu
    from .check_menu import URL
else:
    from bar_catalog import DATA, load_bar_menu
    from check_menu import URL


def normalize(name):
    return re.sub(r"\W+", "", name.casefold().replace("ё", "е"))


class KitchenParser(HTMLParser):
    """Tilda links a dish's image, portions, prices and name to one popup."""

    def __init__(self):
        super().__init__()
        self.active = self.finished = False
        self.tag = None
        self.names = {}

    def handle_starttag(self, tag, attrs):
        if self.finished:
            return
        if tag == "a" and self.active:
            href = dict(attrs).get("href") or ""
            if not href.startswith("#popup:"):
                return
            self.popup = href.removeprefix("#popup:")
            self.names.setdefault(self.popup, set())
        elif tag != "h2":
            return
        self.tag = tag
        self.parts = []

    def handle_data(self, data):
        if self.tag:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag != self.tag:
            return
        self.tag = None
        name = " ".join(" ".join(self.parts).split())
        if tag == "h2":
            if name.upper() == "ЗАКУСКИ":
                self.active = True
            elif self.active and name.upper() == "АВТОРСКИЕ КОКТЕЙЛИ":
                self.finished = True
        elif name and not re.fullmatch(r"[\d\s]+(?:г|₽)?", name, re.I):
            self.names[self.popup].add(name)


def parse_dishes(html):
    parser = KitchenParser()
    parser.feed(html)
    parser.close()
    if not parser.finished or not parser.names:
        raise ValueError("Не удалось прочитать раздел кухни. Проверьте разметку меню.")
    dishes = {}
    for popup, names in parser.names.items():
        if not popup or len(names) != 1:
            raise ValueError(f"Проверьте название блюда по ссылке #popup:{popup} — {sorted(names)}")
        dishes[popup] = next(iter(names))
    return dishes


def drinks_by_dish(dishes, groups):
    drinks = {key: [] for key in dishes}
    for group in groups:
        for item in group["items"]:
            for key in item["dishIds"]:
                drinks[key].append(item["name"])
    return drinks


def validate_sources(dishes, sources):
    if not isinstance(sources, dict) or sources.keys() != dishes.keys():
        raise ValueError("Проверьте идентификаторы блюд в menuSource")
    seen = set()
    for key, ref in sources.items():
        if not isinstance(ref, dict) or set(ref) - {"popup", "name"}:
            raise ValueError(f"Проверьте поля в menuSource для {key}")
        popup = ref.get("popup")
        if not isinstance(popup, str) or not popup.strip() or popup in seen:
            raise ValueError(f"Проверьте ссылку в menuSource для {key}")
        if "name" in ref and (not isinstance(ref["name"], str) or not ref["name"].strip()):
            raise ValueError(f"Проверьте название в menuSource для {key}")
        seen.add(popup)
    return seen


def compare(actual, dishes, sources, drinks):
    seen = validate_sources(dishes, sources)
    diff = []
    for key, name in dishes.items():
        ref = sources[key]
        popup = ref["popup"]
        previous = ref.get("name", name)
        affected = ", ".join(drinks[key]) or "нет"
        if popup not in actual:
            diff.append(f"Убрано из меню — {name} ({popup}). Напитки — {affected}.")
        elif normalize(actual[popup]) != normalize(previous):
            diff.append(f"Переименовано — {previous} ({popup}) → {actual[popup]}. Напитки — {affected}.")
    for popup, name in actual.items():
        if popup not in seen:
            diff.append(f"Новое блюдо — {name} ({popup}).")
    return diff


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--html", type=Path, help="Сохранённая копия меню")
    source.add_argument("--local", action="store_true", help="Только проверка связей без сети")
    args = parser.parse_args()
    try:
        catalog = json.loads((DATA / "menu-pairings.json").read_text(encoding="utf-8"))
        dishes = catalog["dishes"]
        drinks = drinks_by_dish(dishes, load_bar_menu())
        unused = [name for key, name in dishes.items() if not drinks[key]]
        print(f"Блюд в справочнике — {len(dishes)}, в сочетаниях — {len(dishes) - len(unused)}.")
        for name in unused:
            print(f"Без сочетаний — {name}.")
        if args.local:
            validate_sources(dishes, catalog["menuSource"])
            return 0
        if args.html:
            html = args.html.read_text(encoding="utf-8")
        else:
            with urlopen(URL, timeout=25) as response:
                html = response.read().decode("utf-8")
        actual = parse_dishes(html)
        diff = compare(actual, dishes, catalog["menuSource"], drinks)
    except (OSError, ValueError, KeyError) as error:
        parser.error(str(error))
    print(f"Блюд в меню — {len(actual)}. Расхождений — {len(diff)}.")
    if diff:
        print(*diff, sep="\n")
        print("Согласуйте изменения с командой бара. Справочник не изменён.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
