"""Refresh the marked README section from the same source data as the site."""
import argparse
import json
from collections import Counter
from pathlib import Path

if __package__:
    from .catalog_data import load_catalogs
else:
    from catalog_data import load_catalogs

ROOT = Path(__file__).resolve().parents[1]
START = "<!-- menu-stats -->"
END = "<!-- /menu-stats -->"


def summary():
    folder = ROOT / "web/data"
    data = load_catalogs(folder)
    topics = json.loads((folder / "topics.json").read_text(encoding="utf-8"))
    menu = json.loads((folder / "bar-menu.json").read_text(encoding="utf-8"))
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    drinks = Counter(row["menuGroup"] for row in data["signature-cocktails"])
    sections = Counter(group["section"] for group in menu for item in group["items"])
    return f"""### Состав справочника · v{version}

| Раздел | Количество |
| --- | ---: |
| Пособия | {sum(len(g["topics"]) for g in topics)} |
| Классические коктейли | {len(data["cocktails"])} |
| Авторские коктейли | {drinks["cocktails"]} |
| Лимонады | {drinks["lemonades"]} |
| Чай | {drinks["teas"]} |
| Алкоголь, включая херес и портвейн | {sections["Алкоголь"]} |
| Винная карта | {sections["Винная карта"]} |
| Премиксы | {len(data["premix-recipes"])} |
| Заготовки | {len(data["preparation-recipes"])} |"""


def update(content):
    head, rest = content.split(START)
    _, tail = rest.split(END)
    return head + START + "\n" + summary() + "\n" + END + tail


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    path = ROOT / "README.md"
    current = path.read_text(encoding="utf-8")
    refreshed = update(current)
    if parser.parse_args().check:
        if current != refreshed:
            parser.error("Обнови статистику командой python3 scripts/menu_stats.py")
    elif refreshed != current:
        path.write_text(refreshed, encoding="utf-8")
