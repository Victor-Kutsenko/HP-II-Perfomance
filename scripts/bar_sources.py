"""Generate the staff reference list from product records, retaining the editor guide."""
from pathlib import Path
import argparse

if __package__:
    from .bar_catalog import load_bar_menu
else:
    from bar_catalog import load_bar_menu

DOC = Path(__file__).resolve().parents[1] / "docs/bar-menu.md"
MARKER = "## Материалы и фотографии"
STATUSES = {"reference": "Справочно", "manufacturer": "Данные производителя", "check-label": "Сверить этикетку"}


def render(groups):
    lines = [MARKER, "", "Таблица обновляется командой `python3 scripts/bar_sources.py`. Дата относится к проверке записи и источников. Она не подтверждает наличие конкретной партии в баре.", "",
             "| Позиция | Материалы | Фото | Проверка | Статус |", "| --- | --- | --- | --- | --- |"]
    for group in groups:
        for item in group["items"]:
            refs = item["sources"]
            official = refs.get("manufacturer")
            links = [f"[Производитель]({official})"] if official else []
            links.extend(f"[Источник {i}]({url})" for i, url in enumerate(refs["materials"], 1) if url != official)
            links.extend(f'[{v["year"]}]({v["source"]})' for v in item.get("vintages", []))
            name = item["name"].replace("|", "&#124;")
            lines.append(f"| {name} | {' · '.join(links)} | [Фото]({refs['photo']}) | "
                         f"{refs['reviewed']} | {STATUSES[refs['status']]} |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    original = DOC.read_text(encoding="utf-8")
    if original.count(MARKER) != 1:
        raise ValueError("Missing or repeated source list heading")
    result = original.split(MARKER)[0] + render(load_bar_menu())
    if args.check:
        if result != original:
            raise SystemExit("Обновите источники командой python3 scripts/bar_sources.py")
    elif original != result:
        DOC.write_text(result, encoding="utf-8")
