"""Write checked items to the managing team's original workbook."""

import logging
import os
import re
import sqlite3
import time
from collections import defaultdict
from contextlib import closing
from datetime import date
from threading import Event, Lock, Thread
from uuid import uuid4

import schedule_service as sheets

SCHEMA = """
CREATE TABLE IF NOT EXISTS checklist_sync_queue (
    day TEXT NOT NULL, stage TEXT NOT NULL, item INTEGER NOT NULL,
    label TEXT NOT NULL, checked INTEGER NOT NULL, generation TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 0,
    error TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (day, stage, item)
);
CREATE INDEX IF NOT EXISTS checklist_sync_due ON checklist_sync_queue(available);
"""
LOGGER = logging.getLogger(__name__)
SIGNAL = Event()
START_LOCK = Lock()
WORKER = None
TAB_NAME = re.compile(r"(0[1-9]|1[0-2])\.\d{2}")
COLUMNS = {"opening": (1, 2), "closing": (3, 4)}
HEADINGS = {"opening": "открытие смены", "closing": "закрытие смены"}


def config():
    target = os.getenv("CHECKLIST_SPREADSHEET_ID", "").strip()
    credentials = os.getenv("SCHEDULE_GOOGLE_CREDENTIALS_B64", "").strip()
    roster = os.getenv("SCHEDULE_SPREADSHEET_ID", "").strip()
    if credentials and re.fullmatch(r"[a-zA-Z0-9_-]+", target) and target != roster:
        return target, credentials
    return None


def enqueue(db, day, stage, item, label, checked):
    if not os.getenv("CHECKLIST_SPREADSHEET_ID", "").strip():
        return
    db.execute("""
        INSERT INTO checklist_sync_queue(day, stage, item, label, checked, generation)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(day, stage, item) DO UPDATE SET label = excluded.label, checked = excluded.checked,
            generation = excluded.generation, attempts = 0, available = 0, error = ''
    """, (day, stage, item, label, checked, uuid4().hex))


def status(db, month, day=None, stage=None):
    row = db.execute("""
        SELECT COUNT(*) AS pending, MAX(CASE WHEN error <> '' THEN error END) AS error
        FROM checklist_sync_queue
        WHERE substr(day, 1, 7) = ? AND (? IS NULL OR (day = ? AND stage = ?))
    """, (month, day, day, stage)).fetchone()
    return {"enabled": config() is not None, "pending": row["pending"], "error": row["error"]}


def normalize(value):
    clean = " ".join(value.casefold().replace("ё", "е").split())
    return clean.replace("включаить", "включить").replace("маталлические", "металлические")


def checkbox_map(grid, year_month):
    """Match only real boolean checkboxes inside a dated opening or closing block."""
    matches = defaultdict(list)
    dates_seen = defaultdict(int)
    current = None
    headings = set()
    for row_index, row in enumerate(grid.get("rowData", []), grid.get("startRow", 0) + 1):
        values = row.get("values", [])[:5]
        values = values + [{}] * (5 - len(values))
        first = values[0]
        cell_day = sheets.date_from_cell(first)
        if cell_day:
            day = cell_day.isoformat()
            current = day if day.startswith(year_month + "-") else None
            if current:
                dates_seen[current] += 1
            headings = set()
            continue
        if not current:
            continue
        if sheets.display(first).strip():
            current = None
            continue
        for stage, (label_column, box_column) in COLUMNS.items():
            label = normalize(sheets.display(values[label_column]))
            if label == HEADINGS[stage]:
                headings.add(stage)
                continue
            if stage not in headings or not label or label == "пункт":
                continue
            box = values[box_column]
            condition = box.get("dataValidation", {}).get("condition", {})
            if (condition.get("type") == "BOOLEAN" and not condition.get("values")
                    and "formulaValue" not in box.get("userEnteredValue", {})):
                matches[(current, stage, label)].append(f"{chr(65 + box_column)}{row_index}")
    return {key: cells[0] for key, cells in matches.items()
            if len(cells) == 1 and dates_seen[key[0]] == 1}


def report(db, job, error=None):
    if error is None:
        db.execute("DELETE FROM checklist_sync_queue WHERE generation = ?", (job["generation"],))
    else:
        delay = min(300, 10 * (2 ** min(job["attempts"], 5)))
        db.execute("""
            UPDATE checklist_sync_queue SET attempts = attempts + 1, available = ?, error = ?
            WHERE generation = ?
        """, (int(time.time()) + delay, error, job["generation"]))


def flush(db, settings):
    now = int(time.time())
    jobs = db.execute("""
        SELECT * FROM checklist_sync_queue WHERE available <= ?
        ORDER BY available, day, stage, item LIMIT 100
    """, (now,)).fetchall()
    if not jobs:
        return
    meta = sheets.google_request(settings, params={"fields": "sheets(properties(title))"})
    tabs = {row["properties"]["title"] for row in meta.get("sheets", [])}
    batches = defaultdict(list)
    for job in jobs:
        day = date.fromisoformat(job["day"])
        batches[day.strftime("%m.%y")].append(job)

    for name, items in batches.items():
        if name not in tabs or not TAB_NAME.fullmatch(name):
            with db:
                for job in items:
                    report(db, job, f"В исходной таблице нет листа «{name}».")
            continue
        expected_month = items[0]["day"][:7]
        try:
            grid = sheets.google_request(settings, params={
                "ranges": f"'{name}'!A1:E",
                "fields": "sheets(properties(title),data(startRow,rowData(values(formattedValue,effectiveValue,userEnteredValue,dataValidation))))",
            })
            found = grid.get("sheets", [])
            if len(found) != 1 or found[0]["properties"]["title"] != name or not found[0].get("data"):
                raise sheets.ScheduleError("502 Bad Gateway", "Google не вернул сетку чек-листов.")
            addresses = checkbox_map(found[0]["data"][0], expected_month)
            sent, missing, updates = [], [], []
            for job in items:
                addr = addresses.get((job["day"], job["stage"], normalize(job["label"])))
                if not addr:
                    missing.append(job)
                    continue
                sent.append(job)
                updates.append({"range": f"'{name}'!{addr}", "values": [[bool(job["checked"])]]})
            if updates:
                reply = sheets.google_request(settings, "POST", "/values:batchUpdate", body={
                    "valueInputOption": "RAW", "data": updates,
                })
                if reply.get("totalUpdatedCells") != len(updates):
                    raise sheets.ScheduleError("502 Bad Gateway", "Google не подтвердил все записи.")
        except sheets.ScheduleError:
            with db:
                for job in items:
                    report(db, job, "Google Таблицы не приняли запись. Проверь доступ редактора.")
            continue
        with db:
            for job in sent:
                report(db, job)
            for job in missing:
                report(db, job, f"Не найдена подходящая галочка на листе «{name}» за {job['day']}. Проверь дату и название пункта.")


def run(db_path):
    while True:
        SIGNAL.clear()
        settings = config()
        if not settings:
            return
        try:
            db_path.parent.mkdir(parents=True, exist_ok=True)
            with closing(sqlite3.connect(db_path, timeout=8)) as db:
                db.row_factory = sqlite3.Row
                db.executescript(SCHEMA)
                try:
                    flush(db, settings)
                except sheets.ScheduleError:
                    with db:
                        for job in db.execute("SELECT * FROM checklist_sync_queue WHERE available <= ?",
                                              (int(time.time()),)).fetchall():
                            report(db, job, "Google Таблицы недоступны. Проверь доступ редактора.")
        except (sqlite3.Error, OSError, ValueError, KeyError) as error:
            LOGGER.warning("Checklist synchronization postponed: %s", type(error).__name__)
        SIGNAL.wait(12)


def start(db_path):
    global WORKER
    if not config():
        return
    with START_LOCK:
        if WORKER is None or not WORKER.is_alive():
            WORKER = Thread(target=run, args=(db_path,), name="checklist-sheets-sync", daemon=True)
            WORKER.start()
