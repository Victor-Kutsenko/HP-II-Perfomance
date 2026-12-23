"""Private checklists for scheduled bar shifts."""

import calendar
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs

import checklist_sync as sync
import schedule_service as schedule

DB_PATH = Path(os.getenv("CHECKLIST_DB", "/data/checklists.sqlite3"))
POINTS = {'opening': ('Включить оборудование',
             'Включить льдогенератор на бэке',
             'Разобрать посуду с мойки',
             'Пополнить заготовки',
             'Открыть барные станции',
             'Протереть бар',
             'Протереть стену бара',
             'Очистить стулья щеткой',
             'Протереть подножье стульев',
             'Наполнить графины водой',
             'Поставить официантам бокалы',
             'Проверить стоп/старт лист',
             'Сделать фотографии и скинуть в чат'),
 'closing': ('Закрыть станции',
             'Убрать все заготовки в холодильники',
             'Замаркировать бутылки с вином',
             'Замыть соковыжималку, плиту, блендер',
             'Замыть кофетачку, бойлер, кофемолку',
             'Протереть все металлические стенки',
             'Выключить оборудование',
             'Проверить чистоту заготовочного цеха',
             'Вынести мусор и вставить новые мешки',
             'Выкинуть коробки',
             'Подмести и помыть пол',
             'Сделать списания',
             'Сделать фотографии и скинуть в чат')}
STATUSES = ("done", "problem", "na")
SCHEMA = """
CREATE TABLE IF NOT EXISTS checklist_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checklist_staff (
    name_key TEXT PRIMARY KEY, name TEXT NOT NULL, salt BLOB NOT NULL, pin BLOB NOT NULL,
    failures INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS checklist_sessions (
    token TEXT PRIMARY KEY, name_key TEXT NOT NULL REFERENCES checklist_staff(name_key),
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS checklist_runs (
    day TEXT NOT NULL, stage TEXT NOT NULL, state TEXT NOT NULL,
    updated TEXT NOT NULL, submitted_by TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (day, stage)
);
CREATE TABLE IF NOT EXISTS checklist_marks (
    day TEXT NOT NULL, stage TEXT NOT NULL, item INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '',
    review_note TEXT NOT NULL DEFAULT '', needs_fix INTEGER NOT NULL DEFAULT 0,
    revision INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, stage, item),
    FOREIGN KEY (day, stage) REFERENCES checklist_runs(day, stage)
);
"""

class ChecklistError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=8)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript(SCHEMA + sync.SCHEMA)
    return db


def today():
    return datetime.now(schedule.YEKATERINBURG).date()


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def name_key(name):
    return " ".join(name.casefold().replace("ё", "е").split())


def pin_hash(pin, salt):
    return hashlib.pbkdf2_hmac("sha256", pin.encode("ascii"), salt, 600_000)


def session_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


def text(value, limit, required=True):
    if not isinstance(value, str) or len(value) > limit or any(
        ord(char) < 32 and char not in "\r\n\t" for char in value
    ):
        raise ChecklistError("400 Bad Request", "Проверь заполнение полей.")
    cleaned = value.strip()
    if required and not cleaned:
        raise ChecklistError("400 Bad Request", "Заполни обязательные поля.")
    return cleaned


def actor_for(db, env):
    header = env.get("HTTP_AUTHORIZATION", "")
    admin_key = os.getenv("QUIZ_ADMIN_PASSWORD", "")
    if len(admin_key) >= 16 and secrets.compare_digest(header.encode(), ("Bearer " + admin_key).encode()):
        return {"role": "admin", "name": "Руководитель"}
    if not header.startswith("Bearer ") or len(header) > 160:
        raise ChecklistError("401 Unauthorized", "Войди в чек-листы.")
    row = db.execute(
        """SELECT staff.name, staff.name_key FROM checklist_sessions AS session
           JOIN checklist_staff AS staff USING(name_key) WHERE session.token = ? AND session.expires > ?""",
        (session_key(header[7:]), int(time.time())),
    ).fetchone()
    if row is None:
        raise ChecklistError("401 Unauthorized", "Проверь пароль кабинета или войди заново.")
    return {"role": "staff", "name": row["name"], "key": row["name_key"]}


def login(db, payload):
    key = name_key(text(payload.get("name"), 100))
    pin = text(payload.get("pin"), 8)
    if not re.fullmatch(r"[0-9]{8}", pin):
        raise ChecklistError("401 Unauthorized", "Проверь имя и восьмизначный PIN.")
    now = int(time.time())
    granted = None
    with db:
        db.execute("BEGIN IMMEDIATE")
        staff = db.execute("SELECT * FROM checklist_staff WHERE name_key = ?", (key,)).fetchone()
        if staff is not None and staff["locked_until"] <= now:
            if secrets.compare_digest(pin_hash(pin, staff["salt"]), staff["pin"]):
                token = secrets.token_urlsafe(32)
                db.execute("DELETE FROM checklist_sessions WHERE expires <= ?", (now,))
                db.execute("INSERT INTO checklist_sessions VALUES (?, ?, ?)", (session_key(token), key, now + 18 * 3600))
                db.execute("UPDATE checklist_staff SET failures = 0, locked_until = 0 WHERE name_key = ?", (key,))
                granted = {"token": token, "role": "staff", "name": staff["name"]}
            else:
                failures = staff["failures"] + 1
                db.execute("UPDATE checklist_staff SET failures = ?, locked_until = ? WHERE name_key = ?",
                           (0 if failures >= 5 else failures, now + 900 if failures >= 5 else 0, key))
        elif staff is not None:
            raise ChecklistError("429 Too Many Requests", "Много попыток входа. Попробуй через 15 минут.")
    if granted is None:
        raise ChecklistError("401 Unauthorized", "Проверь имя и восьмизначный PIN.")
    return granted


def start_day(db):
    row = db.execute("SELECT value FROM checklist_settings WHERE key = 'first_day'").fetchone()
    if row:
        return row[0]
    with db:
        db.execute("INSERT OR IGNORE INTO checklist_settings VALUES ('first_day', ?)", (today().isoformat(),))
    return db.execute("SELECT value FROM checklist_settings WHERE key = 'first_day'").fetchone()[0]


def validate_month(value):
    if not isinstance(value, str) or not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", value):
        raise ChecklistError("400 Bad Request", "Выбери месяц.")
    return int(value[:4]), int(value[5:])


def planning(month):
    year, number = validate_month(month)
    config = (os.getenv("SCHEDULE_SPREADSHEET_ID", "").strip(), os.getenv("SCHEDULE_GOOGLE_CREDENTIALS_B64", "").strip())
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", config[0]) or not config[1]:
        raise ChecklistError("503 Service Unavailable", "Рабочую таблицу расписания ещё не подключили.")
    with schedule.LOCK:
        sheet = next((tab for tab in schedule.months(config) if (tab["year"], tab["month"]) == (year, number)), None)
        days = schedule.calendar_data(config, sheet) if sheet else []
    # The source records assignments as time intervals, while empty cells and placeholders are not shifts.
    interval = re.compile(r"\b(?:[01]?\d|2[0-3])[.:][0-5]\d\s*[-–—]\s*(?:[01]?\d|2[0-3])[.:][0-5]\d\b")
    roster = {}
    shifts = {}
    for entry in days:
        assigned = {}
        for slot in entry["slots"]:
            key = name_key(slot["name"])
            roster[key] = slot["name"]
            if interval.search(slot["value"]):
                assigned[key] = slot["name"]
        if assigned:
            shifts[entry["date"]] = assigned
    return shifts, roster


def issue_pin(db, month, name):
    key = name_key(text(name, 100))
    _, roster = planning(month)
    if key not in roster:
        raise ChecklistError("404 Not Found", "Имя должно совпадать с именем в расписании за выбранный месяц.")
    pin = str(secrets.randbelow(100_000_000)).zfill(8)
    salt = secrets.token_bytes(16)
    digest = pin_hash(pin, salt)
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""
            INSERT INTO checklist_staff (name_key, name, salt, pin) VALUES (?, ?, ?, ?)
            ON CONFLICT(name_key) DO UPDATE SET name = excluded.name, salt = excluded.salt,
                pin = excluded.pin, failures = 0, locked_until = 0
        """, (key, roster[key], salt, digest))
        db.execute("DELETE FROM checklist_sessions WHERE name_key = ?", (key,))
    return {"name": roster[key], "pin": pin}


def dashboard(db, actor, month, first):
    shifts, roster = planning(month)
    now = today().isoformat()
    if actor["role"] == "staff":
        shifts = {day: crew for day, crew in shifts.items() if actor["key"] in crew}
    shifts = {day: crew for day, crew in shifts.items() if day >= first}
    year, number = validate_month(month)
    low = f"{month}-01"
    high = f"{month}-{calendar.monthrange(year, number)[1]:02d}"
    rows = db.execute("""
        SELECT runs.*, SUM(CASE WHEN marks.state = 'done' THEN 1 ELSE 0 END) AS done,
               SUM(CASE WHEN marks.state = 'na' THEN 1 ELSE 0 END) AS skipped,
               SUM(CASE WHEN marks.state = 'problem' THEN 1 ELSE 0 END) AS problems
        FROM checklist_runs AS runs LEFT JOIN checklist_marks AS marks USING(day, stage)
        WHERE runs.day BETWEEN ? AND ? GROUP BY runs.day, runs.stage
    """, (low, high))
    runs = {(row["day"], row["stage"]): dict(row) for row in rows}
    former = {day for day, _ in runs} if actor["role"] == "admin" else set()
    days = []
    for day in sorted(set(shifts).union(former)):
        stages = []
        for stage, points in POINTS.items():
            entry = runs.get((day, stage), {})
            stages.append({"stage": stage, "state": entry.get("state", "unstarted"),
                           "done": entry.get("done", 0), "skipped": entry.get("skipped", 0),
                           "problems": entry.get("problems", 0), "total": len(points)})
        days.append({"day": day, "planned": day in shifts, "crew": list(shifts.get(day, {}).values()),
                     "stages": stages})
    return {"actor": actor["name"], "role": actor["role"], "days": days, "today": now,
            "roster": sorted(roster.values(), key=str.casefold) if actor["role"] == "admin" else [],
            "sync": sync.status(db, month) if actor["role"] == "admin" else None}


def context(db, actor, value, stage, first, *, write=False):
    if not isinstance(value, str) or not re.fullmatch(r"20[0-9]{2}-[0-9]{2}-[0-9]{2}", value) or stage not in POINTS:
        raise ChecklistError("400 Bad Request", "Выбери смену и чек-лист.")
    try:
        date.fromisoformat(value)
    except ValueError:
        raise ChecklistError("400 Bad Request", "Дата смены некорректна.") from None
    if value < first:
        raise ChecklistError("404 Not Found", "Чек-листы ещё не были подключены на эту дату.")
    if write and value > today().isoformat():
        raise ChecklistError("409 Conflict", "Чек-лист можно заполнить с даты начала смены.")
    # Managers can keep reviewing archived sheets even after a day is removed from the roster.
    if actor["role"] == "admin":
        if db.execute("SELECT 1 FROM checklist_runs WHERE day = ? AND stage = ?", (value, stage)).fetchone():
            return value, stage
    shifts, _ = planning(value[:7])
    crew = shifts.get(value, {})
    if not crew or (actor["role"] == "staff" and actor["key"] not in crew):
        raise ChecklistError("403 Forbidden", "Этот чек-лист доступен сотрудникам смены и руководителю.")
    return value, stage


def details(db, day, stage, actor):
    run = db.execute("SELECT * FROM checklist_runs WHERE day = ? AND stage = ?", (day, stage)).fetchone()
    marks = {row["item"]: dict(row) for row in db.execute(
        "SELECT item, state, comment, actor, updated, review_note, needs_fix, revision FROM checklist_marks WHERE day = ? AND stage = ?",
        (day, stage),
    )}
    return {"day": day, "stage": stage, "role": actor["role"], "today": today().isoformat(),
            "state": run["state"] if run else "unstarted",
            "submitted_by": run["submitted_by"] if run else "",
            "sync": sync.status(db, day[:7], day, stage) if actor["role"] == "admin" else None,
            "items": [{"id": i, "label": point, "state": "", "comment": "", "actor": "", "updated": "",
                       "review_note": "", "needs_fix": 0, "revision": 0, **marks.get(i, {})}
                      for i, point in enumerate(POINTS[stage], 1)]}


def save_action(db, actor, day, stage, payload):
    action = payload.get("action")
    if action not in ("mark", "submit", "return", "approve", "sync"):
        raise ChecklistError("400 Bad Request", "Неизвестное действие.")
    if (actor["role"] == "staff") != (action in ("mark", "submit")):
        raise ChecklistError("403 Forbidden", "Действие недоступно для этой роли.")
    now = timestamp()
    with db:
        db.execute("BEGIN IMMEDIATE")
        current = details(db, day, stage, actor)
        state = current["state"]
        if action in ("mark", "return"):
            item_id = payload.get("item")
            if type(item_id) is not int or not 1 <= item_id <= len(POINTS[stage]):
                raise ChecklistError("400 Bad Request", "Пункт не найден.")
            previous = current["items"][item_id - 1]
            if payload.get("revision") != previous["revision"]:
                raise ChecklistError("409 Conflict", "Пункт уже изменился. Обнови чек-лист.")
        if action == "mark":
            mark = payload.get("state")
            if mark not in STATUSES:
                raise ChecklistError("400 Bad Request", "Выбери статус пункта.")
            comment = text(payload.get("comment", ""), 600, required=mark != "done")
            if state not in ("unstarted", "draft", "returned") or (state == "returned" and not previous["review_note"]):
                raise ChecklistError("409 Conflict", "Этот пункт сейчас нельзя изменить.")
            db.execute("""
                INSERT INTO checklist_runs(day, stage, state, updated) VALUES (?, ?, 'draft', ?)
                ON CONFLICT(day, stage) DO UPDATE SET updated = excluded.updated
            """, (day, stage, now))
            db.execute("""
                INSERT INTO checklist_marks(day, stage, item, state, comment, actor, updated, revision)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                ON CONFLICT(day, stage, item) DO UPDATE SET state = excluded.state, comment = excluded.comment,
                    actor = excluded.actor, updated = excluded.updated, needs_fix = 0, revision = revision + 1
            """, (day, stage, item_id, mark, comment, actor["name"], now))
            sync.enqueue(db, day, stage, item_id, POINTS[stage][item_id - 1], mark == "done")
        elif action == "submit":
            if state not in ("draft", "returned") or any(not item["state"] or item["needs_fix"] for item in current["items"]):
                raise ChecklistError("409 Conflict", "Сначала отметь все пункты и исправь замечания.")
            db.execute("UPDATE checklist_runs SET state = 'submitted', updated = ?, submitted_by = ? WHERE day = ? AND stage = ?",
                       (now, actor["name"], day, stage))
        elif action == "return":
            if state not in ("submitted", "returned"):
                raise ChecklistError("409 Conflict", "Вернуть можно чек-лист, отправленный на проверку.")
            note = text(payload.get("comment"), 600)
            if state == "submitted":
                db.execute("UPDATE checklist_marks SET review_note = '', needs_fix = 0 WHERE day = ? AND stage = ?", (day, stage))
            db.execute("UPDATE checklist_marks SET review_note = ?, needs_fix = 1, revision = revision + 1 WHERE day = ? AND stage = ? AND item = ?",
                       (note, day, stage, item_id))
            db.execute("UPDATE checklist_runs SET state = 'returned', updated = ? WHERE day = ? AND stage = ?", (now, day, stage))
            sync.enqueue(db, day, stage, item_id, POINTS[stage][item_id - 1], False)
        elif action == "approve":
            if state != "submitted":
                raise ChecklistError("409 Conflict", "Чек-лист должен быть отправлен на проверку.")
            db.execute("UPDATE checklist_runs SET state = 'approved', updated = ? WHERE day = ? AND stage = ?", (now, day, stage))
        else:
            if state != "approved":
                raise ChecklistError("409 Conflict", "Повторно отправить можно принятый чек-лист.")
            if not sync.config():
                raise ChecklistError("503 Service Unavailable", "Выгрузка в Google Таблицу ещё не подключена.")
        if action in ("approve", "sync"):
            for item in current["items"]:
                if item["state"]:
                    sync.enqueue(db, day, stage, item["id"], item["label"], item["state"] == "done")
    if action in ("mark", "return", "approve", "sync"):
        sync.SIGNAL.set()
    return details(db, day, stage, actor)


def read_payload(env):
    try:
        length = int(env.get("CONTENT_LENGTH") or "0")
        if not 0 < length <= 8192:
            raise ValueError
        value = json.loads(env["wsgi.input"].read(length))
        if not isinstance(value, dict):
            raise ValueError
        return value
    except (ValueError, UnicodeError):
        raise ChecklistError("400 Bad Request", "Некорректный запрос.") from None


def checklist_api(env, start, send_json):
    path = env["PATH_INFO"].removeprefix("/api/checklists/")
    method = env.get("REQUEST_METHOD", "GET")
    methods = {"login": ("POST",), "dashboard": ("GET",), "pin": ("POST",),
               "sheet": ("GET", "POST"), "logout": ("POST",)}
    try:
        if path not in methods:
            raise ChecklistError("404 Not Found", "Раздел не найден.")
        if method not in methods[path]:
            raise ChecklistError("405 Method Not Allowed", "Метод не поддерживается.")
        payload = read_payload(env) if method == "POST" else {
            key: values[0] for key, values in parse_qs(env.get("QUERY_STRING", "")).items()
        }
        with closing(connect()) as db:
            if path == "login":
                result = login(db, payload)
            else:
                actor = actor_for(db, env)
                first = start_day(db)
                if path == "dashboard":
                    result = dashboard(db, actor, payload.get("month", today().isoformat()[:7]), first)
                elif path == "pin":
                    if actor["role"] != "admin":
                        raise ChecklistError("403 Forbidden", "PIN выдаёт руководитель.")
                    result = issue_pin(db, payload.get("month"), payload.get("name"))
                elif path == "logout":
                    if actor["role"] == "staff":
                        with db:
                            db.execute("DELETE FROM checklist_sessions WHERE token = ?",
                                       (session_key(env["HTTP_AUTHORIZATION"][7:]),))
                    result = {"signed_out": True}
                else:
                    day, stage = context(db, actor, payload.get("day"), text(payload.get("stage"), 12), first,
                                         write=method == "POST")
                    result = save_action(db, actor, day, stage, payload) if method == "POST" else details(db, day, stage, actor)
            return send_json(start, "200 OK", result)
    except (ChecklistError, schedule.ScheduleError) as error:
        return send_json(start, error.status, {"error": str(error)})
    except sqlite3.Error:
        return send_json(start, "503 Service Unavailable", {"error": "Хранилище чек-листов временно недоступно."})


sync.start(DB_PATH)
