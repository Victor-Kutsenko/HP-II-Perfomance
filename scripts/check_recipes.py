"""Print a Markdown checklist of unresolved recipe details for the bar team."""
from pathlib import Path

if __package__:
    from .catalog_data import load_catalogs, resolve_catalogs
else:
    from catalog_data import load_catalogs, resolve_catalogs


def checklist(catalogs):
    storage, discrepancies, measurements, teas = [], [], [], []
    for prep in catalogs["preparation-recipes"]:
        label = f'{prep["name"]} (`{prep["id"]}`)'
        missing = [title for field, title in (("life", "срок хранения"), ("storage", "условия хранения"))
                   if not prep.get(field)]
        if missing:
            storage.append(f'{label} — уточнить {" и ".join(missing)}.')
        if prep.get("note"):
            warning = "Расчёт недоступен. " if prep.get("blockCalculation") else ""
            discrepancies.append(f'{label} — {warning}{prep["note"]}')
        if prep.get("measure"):
            if prep.get("inputVolumeMl"):
                details = (f'до смешивания {prep["inputVolumeMl"]} мл, '
                           f'выход по ТТК {prep["yieldQty"]} {prep["unit"]}.')
            elif prep.get("fresh"):
                details = "взвесить лимоны и измерить объём сока при пробном отжиме."
            else:
                details = f'измерить выход партии в {prep["unit"]}.'
            measurements.append(f'{label} — {details}')
    for drink in catalogs["signature-cocktails"]:
        label = f'{drink["russian"]} (`{drink["id"]}`)'
        if drink["menuGroup"] == "teas" and not drink.get("method"):
            teas.append(f'{label} — {drink.get("note") or "Уточнить способ заваривания."}')
        elif drink.get("note") and not any(r["note"] == drink["note"] for r in drink.get("reviews", [])):
            discrepancies.append(f'{label} — {drink["note"]}')

    lines = ["# Сверка техкарт"]
    for title, items in (("Состав и технология", discrepancies), ("Замеры выхода", measurements),
                         ("Хранение", storage), ("Заваривание чая", teas)):
        lines.extend(["", f"## {title} ({len(items)})", ""])
        lines.extend(f"- [ ] {item}" for item in items)
    return "\n".join(lines)


if __name__ == "__main__":
    data = Path(__file__).resolve().parents[1] / "web/data"
    print(checklist(resolve_catalogs(load_catalogs(data))))
