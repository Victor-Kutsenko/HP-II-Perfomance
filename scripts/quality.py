"""Release metadata, static size budgets and a staff report outside the public site."""
import argparse
import json
import subprocess
from datetime import date, timedelta
from pathlib import Path

if __package__:
    from .bar_catalog import DATA, load_bar_menu
    from .bar_sources import CONFIRMED
    from .catalog_data import load_catalogs, resolve_catalogs, require
    from .composition import STATUS, ORIGINS, evidence
    from .offline import archive_version, cached_files, release_version
else:
    from bar_catalog import DATA, load_bar_menu
    from bar_sources import CONFIRMED
    from catalog_data import load_catalogs, resolve_catalogs, require
    from composition import STATUS, ORIGINS, evidence
    from offline import archive_version, cached_files, release_version

ROOT = DATA.parents[1]
SITE = ROOT / "_site"
BASELINE = ROOT / "scripts/size-baseline.json"
REVIEW_DAYS = 90
BAR_LIMIT = 300_000
LESSONS_LIMIT = 300_000
OFFLINE_LIMIT = 15_000_000


def check_versions(root=ROOT, sync=False):
    """Git controls the site. Only the npm files need to agree with one another."""
    release = release_version(root)
    version = release if sync else archive_version(root)
    for name in ("package.json", "package-lock.json"):
        path = root / name
        data = json.loads(path.read_text(encoding="utf-8"))
        entries = [data] if name == "package.json" else [data, data["packages"][""]]
        if all(entry.get("version") == version for entry in entries):
            continue
        require(sync, f"{name} расходится с версией {version} в package.json")
        for entry in entries:
            entry["version"] = version
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return release, version


def warnings(size, baseline, bar, lessons):
    result = []
    if size * 5 > baseline * 6:
        result.append("Офлайн-копия выросла более чем на 20% относительно базового релиза.")
    if size > OFFLINE_LIMIT:
        result.append(f"Офлайн-копия превысила {OFFLINE_LIMIT} байт.")
    if bar > BAR_LIMIT:
        result.append(f"HTML меню бара превысил {BAR_LIMIT} байт.")
    if lessons > LESSONS_LIMIT:
        result.append(f"Размер bar-lessons.json превысил {LESSONS_LIMIT} байт.")
    return result


def last_change(*paths):
    try:
        stamp = subprocess.check_output(["git", "log", "-1", "--format=%cs", "--", *paths],
                                        cwd=ROOT, text=True, stderr=subprocess.DEVNULL).strip()
        return date.fromisoformat(stamp)
    except (OSError, ValueError, subprocess.CalledProcessError):
        return None


def report(today):
    rows = [item for group in load_bar_menu() for item in group["items"]]
    catalogs = resolve_catalogs(load_catalogs(DATA))
    topics = json.loads((DATA / "topics.json").read_text(encoding="utf-8"))
    lines = [f"# Сверка справочника · {today}", "",
             f"Срок повторной проверки — {REVIEW_DAYS} дней. Дата правки файла служит только ориентиром.",
             "Отсутствие сведений о составе не подтверждает отсутствие аллергенов.", "",
             "## Разделы и неполные данные", ""]

    def due(stamp):
        if not stamp:
            return "дата неизвестна"
        deadline = stamp + timedelta(days=REVIEW_DAYS)
        return f"срок истёк {deadline}" if deadline < today else f"до {deadline}"

    def section(title, count, paths, gaps):
        changed = last_change(*paths)
        lines.append(f"- **{title}** · {count} · изменение файлов {changed or 'неизвестно'} · {due(changed)}")
        for reason, names in gaps:
            if names:
                lines.append(f"  - {reason} ({len(names)}) — " + ", ".join(names))

    lessons = [t for group in topics for t in group["topics"]]
    section("Теория", len(lessons), ["web/topics", "web/data/topics.json"],
            [("Нет описания", [x["title"] for x in lessons if not x.get("description")])])
    for key, title, source in [
        ("cocktails", "Классические коктейли", "cocktails.json"),
        ("signature-cocktails", "Авторское меню", "signature-menu"),
        ("premix-recipes", "Премиксы", "premix-recipes.json"),
        ("preparation-recipes", "Заготовки", "preparation-recipes.json"),
    ]:
        entries = catalogs[key]
        gaps = {"Нет сведений по аллергенам": [], "Есть уточнения по составу": [], "Проверить рецептуру": []}
        for entry in entries:
            name = entry.get("russian", entry["name"])
            for part in [entry] + ([entry["pitcher"]] if "pitcher" in entry else []):
                label = name + (" · " + part["volume"] if "pitcher" in entry else "")
                if part["allergenStatus"] == "unknown":
                    gaps["Нет сведений по аллергенам"].append(label)
                if part["allergenNotice"]["check"] or part["allergenNotice"]["risks"]:
                    gaps["Есть уточнения по составу"].append(label)
                if part.get("reviews") or part.get("measure") or part.get("blockCalculation"):
                    gaps["Проверить рецептуру"].append(label)
        section(title, len(entries), ["web/data/" + source, "web/data/ingredients.json"], gaps.items())
    section("Меню бара", len(rows), ["web/data/bar-products", "web/data/bar-menu.json", "web/data/menu-pairings.json"], [
        ("Сверить этикетку", [x["name"] for x in rows if x["sources"]["status"] == "check-label"]),
        ("Первоочередная сверка", [x["name"] for x in rows if x["composition"]["status"] == "priority"]),
        ("Нет подтверждённых данных", [x["name"] for x in rows if x["composition"]["status"] == "unknown"]),
        ("Нет единой крепости", [x["name"] for x in rows if "strength" not in x]),
    ])
    expired = [item["name"] for item in rows
               if any(date.fromisoformat(item[field]["reviewed"]) + timedelta(days=REVIEW_DAYS) < today
                      for field in ("sources", "composition"))]
    lines.append(f"- **Пора перепроверить источники** · {len(expired)}")
    if expired:
        lines.append("  - " + ", ".join(expired))
    lines.extend(["", "## Проверка источников по каждой бутылке", "",
                  "| Напиток | Статус состава | Источники состава | Даты проверки карточки / состава | Следующая сверка | Команда подтвердила |",
                  "| --- | --- | --- | --- | --- | --- |"])
    for item in rows:
        info = item["composition"]
        stamp, reviewed = item["sources"]["reviewed"], info["reviewed"]
        sources = " · ".join(f"[{ORIGINS[k]}]({url})" if url else ORIGINS[k] for k, url in evidence(item))
        confirmed = " ".join(filter(None, [CONFIRMED.get(item["id"]), "Состав партии." if info["teamVerified"] else ""]))
        lines.append(f'| {item["name"]} | {STATUS[info["status"]]} | {sources} | {stamp} / {reviewed} | '
                     f'{due(date.fromisoformat(min(stamp, reviewed)))} | {confirmed or "—"} |')
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-version", action="store_true", help="Проверить версии без сборки")
    mode.add_argument("--sync-version", action="store_true", help="Обновить резервную версию в файлах npm")
    mode.add_argument("--report", type=Path, help="Сохранить отчёт по данным без сборки")
    mode.add_argument("--record-size", action="store_true")
    args = parser.parse_args()
    if args.check_version or args.sync_version:
        release, fallback = check_versions(sync=args.sync_version)
        print(f"Сборка v{release}. Резервная версия для архива v{fallback}.")
        return
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(report(date.today()), encoding="utf-8")
        return
    baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
    size = sum(path.stat().st_size for path in cached_files(SITE))
    bar = (SITE / "bar-menu/index.html").stat().st_size
    lessons = (SITE / "bar-lessons.json").stat().st_size
    print(f'Меню бара {bar} байт. Материалы {lessons} байт. Офлайн {size} байт. База v{baseline["release"]} · {baseline["bytes"]} байт.')
    for warning in warnings(size, baseline["bytes"], bar, lessons):
        print("::warning::" + warning)
    if args.record_size:
        BASELINE.write_text(json.dumps({"release": release_version(), "bytes": size}) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
