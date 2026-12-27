"""Generate the staff source list and bottle checklist, retaining the editor guide."""
import argparse
from pathlib import Path

if __package__:
    from .bar_catalog import load_bar_menu, strength_text
else:
    from bar_catalog import load_bar_menu, strength_text

DOC = Path(__file__).resolve().parents[1] / "docs/bar-menu.md"
REVIEW = DOC.with_name("bar-review.md")
MARKER = "## Материалы и фотографии"
STATUSES = {"reference": "Справочно", "manufacturer": "Данные производителя", "check-label": "Сверить этикетку"}


def source_links(item):
    refs = item["sources"]
    official = refs.get("manufacturer")
    links = [f"[Производитель]({official})"] if official else []
    links.extend(f"[Источник {i}]({url})" for i, url in enumerate(refs["materials"], 1) if url != official)
    links.extend(f'[{v["year"]}]({v["source"]})' for v in item.get("vintages", []))
    return " · ".join(links)


def render(groups):
    lines = [MARKER, "", "Таблица обновляется командой `python3 scripts/bar_sources.py`. Дата относится к проверке записи и источников. Она не подтверждает наличие конкретной партии в баре.", "",
             "| Позиция | Материалы | Фото | Проверка | Статус |", "| --- | --- | --- | --- | --- |"]
    for group in groups:
        for item in group["items"]:
            refs = item["sources"]
            name = item["name"].replace("|", "&#124;")
            lines.append(f"| {name} | {source_links(item)} | [Фото]({refs['photo']}) | "
                         f"{refs['reviewed']} | {STATUSES[refs['status']]} |")
    return "\n".join(lines) + "\n"


# Staff confirmations in docs/bar-menu.md are independent of the catalog's reference values.
CACAO = ("fruko-schulz-white-cacao", "fruko-schulz-brown-cacao")
CONFIRMED = {
    "martini-asti": "порцию 187 мл за 1 080 ₽.",
    **{key: "российский выпуск, крепость 24 % и порцию 40 мл за 390 ₽." for key in CACAO},
}


def review_details(item):
    """Return the evidence and the fields to inspect, without inferring the current batch."""
    key = item["id"]
    if key in CACAO:
        return ("На фото чешский выпуск. Его состав нельзя переносить на российский.",
                "состав по контрэтикетке. Сделайте фото российской бутылки с обеих сторон.")
    if key in {"martini-fiero", "martini-bianco", "martini-asti"}:
        previous = {"martini-fiero": "14,9 %", "martini-bianco": "15 %",
                    "martini-asti": "[7,5 % для 187 мл](https://ast.wine/catalog/product/martini_asti_174750_46945/)"}
        return (f'Bacardi для России указывает {strength_text([item["strength"]])}. '
                f'Прежнее значение — {previous[key]}. Данные о сульфитах расходятся.',
                "крепость и сведения о сульфитах на этикетке.")
    if key == "sarti-rose":
        return ("Болонья указана как место основания дома Sarti.", "место производства.")
    if key == "oakheart-black":
        return ("В реестре указан изготовитель для выпуска 250 мл.",
                "объём бутылки, изготовителя и адрес производства.")

    if "vintages" in item:
        values = []
        for vintage in sorted(item["vintages"], key=lambda v: v["year"], reverse=True):
            strength = "крепость не указана"
            if "strength" in vintage:
                strength = ("≈ " if vintage.get("approximate") else "") + strength_text([vintage["strength"]])
            values.append(f'{vintage["year"]} ({strength})')
        reason = "Крепость по годам урожая — " + ", ".join(values) + "."
        fields = "год урожая и крепость."
        if key == "paddle-creek-sauvignon-blanc":
            reason += (f' В меню «{item["sweetness"]}», в [карточке 2025 года]'
                       '(https://simplewine.ru/catalog/product/paddle_creek_sauvignon_blanc_2025_075_160429/) '
                       'указано «Полусухое».')
            fields = "год урожая, крепость и категорию сладости."
        elif key == "nastl-gruner-veltliner":
            reason += (" Для урожая 2024 года [российский каталог]"
                       "(https://moivinoteki.ru/item/nastl-gruner-veltliner-klassik-3.htm) указывает 12,5 %.")
            fields = "год урожая, крепость и зону производства."
        elif key == "geoffroy-rose-de-saignee":
            reason += " Для 2019 года указан Extra Brut, для 2017 года — Brut."
            fields = "год урожая, крепость и категорию сладости."
        return reason, fields
    if "strengthNote" in item:
        fields = "год урожая и крепость." if item["type"] == "Тихое вино" else "выпуск и крепость."
        if key == "urban-riesling-sekt":
            fields = "выпуск, крепость и зону производства."
        return f'Справочная крепость — {item["strengthNote"]}.', fields
    raise ValueError(f'{key}: укажите причину и поля для сверки в review_details')


def render_review(groups):
    sections = []
    count = 0
    for group in groups:
        items = [item for item in group["items"] if item["sources"]["status"] == "check-label"]
        if not items:
            continue
        count += len(items)
        sections.extend([f'## {group["title"]}', ""])
        for item in items:
            refs = item["sources"]
            reason, fields = review_details(item)
            sections.extend([f'### {item["name"]}', ""])
            if item["id"] in CONFIRMED:
                sections.append(f'- **Команда подтвердила** {CONFIRMED[item["id"]]}')
            sections.extend([f"- {reason}", f"- **Проверьте** {fields}",
                             f'- Источники проверены {refs["reviewed"]} · {source_links(item)} · [Фото]({refs["photo"]})', ""])
    return "\n".join([
        "# Сверка бутылок для команды бара", "",
        f"Позиций со статусом `check-label` — {count}. Сверяйте этикетку и контрэтикетку бутылки в баре. "
        "Годы, крепость и фотографии из источников служат ориентирами. Дата относится к проверке источников.",
        "",
        "Отдельно отмечены [подтверждения команды](bar-menu.md). "
        "После сверки обновите карточку и источники в [каталоге](../web/data/bar-products/). "
        "Этот файл обновляется командой `python3 scripts/bar_sources.py`.", "",
        *sections,
    ])


def update_reports(check):
    original = DOC.read_text(encoding="utf-8")
    if original.count(MARKER) != 1:
        raise ValueError("Missing or repeated source list heading")
    groups = load_bar_menu()
    reports = {DOC: original.split(MARKER)[0] + render(groups), REVIEW: render_review(groups)}
    for path, result in reports.items():
        if path.exists() and path.read_text(encoding="utf-8") == result:
            continue
        if check:
            raise SystemExit(f"Обновите {path.name} командой python3 scripts/bar_sources.py")
        path.write_text(result, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    update_reports(parser.parse_args().check)
