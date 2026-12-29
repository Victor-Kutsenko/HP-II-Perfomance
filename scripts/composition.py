"""Validate the evidence for a specific bottle, independently of its tasting notes."""
from datetime import date
from urllib.parse import urlsplit

if __package__:
    from .catalog_data import require, text, words
else:
    from catalog_data import require, text, words

ORIGINS = {
    "manufacturer": "Производитель", "retailer": "Магазин", "supplier": "Поставщик",
    "catalog": "Каталог", "label": "Этикетка в баре", "spec": "Спецификация партии",
    "distributor": "Дистрибьютор в РФ", "category": "Сведения о категории",
}
STATUS = {"declared": "Подтверждено наличие", "priority": "Первоочередная сверка",
          "check": "Требуется уточнение", "unknown": "Нет подтверждённых данных"}
DISCLOSURES = {"declared", "check", "risks", "riskNote", "traces"}


def evidence(row):
    for source in row["composition"]["sources"]:
        kind = source["kind"]
        url = row["sources"].get("manufacturer") if kind == "manufacturer" else source.get("url")
        yield kind, url


def validate_composition(row):
    key, info = row["id"], row.get("composition")
    require(isinstance(info, dict) and info.keys() <= DISCLOSURES | {"status", "reviewed", "teamVerified", "sources"},
            f"{key}: composition")
    require(not {"allergens", "allergenStatement", "riskStatement", "riskFactors", "allergenSource",
                 "verifyAllergens", "allergenCrossCheck"} & row.keys(), f"{key}: use composition")
    require(text(info.get("reviewed")), f"{key}: composition.reviewed")
    date.fromisoformat(info["reviewed"])
    status = info.get("status")
    require(status in STATUS and type(info.get("teamVerified")) is bool, f"{key}: composition.status")
    require(("declared" in info) == (status == "declared")
            and bool(DISCLOSURES & info.keys()) == (status != "unknown"), f"{key}: contradictory status")
    for field in ("declared", "risks"):
        if field in info:
            words(info, field)
    for field in ("check", "riskNote", "traces"):
        if field in info:
            require(text(info[field]), f"{key}: {field}")
    require(not ("declared" in info and "check" in info), f"{key}: conflicting declarations")
    require(not ("risks" in info and "riskNote" in info), f"{key}: conflicting risks")
    refs = info.get("sources")
    require(isinstance(refs, list) and refs and all(isinstance(s, dict) and s.keys() <= {"kind", "url"}
            and s.get("kind") in ORIGINS for s in refs), f"{key}: composition.sources")
    require(len(refs) == 1 or status == "priority", f"{key}: conflicting sources")
    require(not info["teamVerified"] or (status not in {"priority", "unknown"} and
            refs[0]["kind"] in {"label", "spec"}), f"{key}: teamVerified")
    seen = set()
    for ref, (kind, url) in zip(refs, evidence(row)):
        if kind in {"label", "category"}:
            require(kind not in seen and "url" not in ref and (kind != "category" or status == "unknown"),
                    f"{key}: invalid or duplicate source {kind}")
            seen.add(kind)
            continue
        if kind == "manufacturer":
            require("url" not in ref, f"{key}: use sources.manufacturer")
        else:
            require(url in row["sources"]["materials"], f"{key}: unlisted composition source")
        require(text(url) and urlsplit(url).scheme == "https" and urlsplit(url).hostname
                and url not in seen, f"{key}: invalid source URL")
        seen.add(url)
    if "declared" in info or "risks" in info:
        require(refs[0]["kind"] in {"manufacturer", "spec", "label"}, f"{key}: secondary declaration")
