import json
import mimetypes
import os
import secrets
import sqlite3
import uuid
from collections import Counter
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import parse_qs

from checklist_service import checklist_api
from schedule_service import schedule_api

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DATABASE = Path(os.getenv("QUIZ_DB", "/data/attestation.sqlite3"))
PAGE_SIZE = 50
MAX_BODY = 24_000
RANDOM = secrets.SystemRandom()


def load_bank():
    questions = []
    section = None
    for line in (ROOT / "questions.txt").read_text(encoding="utf-8").splitlines():
        if line.startswith("# "):
            section = line[2:]
        elif line.strip():
            prompt, *texts = line.split("|")
            if not section or len(texts) != 4 or len(set(texts)) != 4:
                raise ValueError(f"Некорректный вопрос: {line}")
            identifier = sha256(f"{section}:{prompt}".encode()).hexdigest()[:16]
            choices = [
                {"id": sha256(f"{identifier}:{text}".encode()).hexdigest()[:16], "text": text}
                for text in texts
            ]
            questions.append({"id": identifier, "section": section, "prompt": prompt,
                              "choices": choices, "correct": choices[0]["id"]})
    sections = Counter(q["section"] for q in questions)
    if len(sections) != 18 or set(sections.values()) != {5}:
        raise ValueError("Ожидаются 18 тем и по пять вопросов на каждую.")
    return questions, sections


QUESTIONS, SECTIONS = load_bank()
QUESTION_IDS = {q["id"] for q in QUESTIONS}
BANK_VERSION = sha256((ROOT / "questions.txt").read_bytes()).hexdigest()[:12]


def connect():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DATABASE, timeout=12)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL, created_at TEXT NOT NULL,
        name TEXT NOT NULL, nickname TEXT NOT NULL, result TEXT NOT NULL
    )""")
    db.execute("CREATE INDEX IF NOT EXISTS attempts_by_date ON attempts (created_at DESC, id DESC)")
    return db


def response(start, status, data, mime, *, private=False):
    headers = [
        ("Content-Type", mime), ("Content-Length", str(len(data))),
        ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "same-origin"),
        ("X-Frame-Options", "DENY"),
        ("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"),
    ]
    if private:
        headers.append(("Cache-Control", "no-store"))
    start(status, headers)
    return [data]


def send_json(start, status, value):
    body = json.dumps(value, ensure_ascii=False).encode("utf-8")
    return response(start, status, body, "application/json; charset=utf-8", private=True)


def quiz(start):
    section_names = list(SECTIONS)
    RANDOM.shuffle(section_names)
    public = []
    for section in section_names:
        block = [q for q in QUESTIONS if q["section"] == section]
        RANDOM.shuffle(block)
        for q in block:
            public.append({"id": q["id"], "section": section, "prompt": q["prompt"],
                           "choices": RANDOM.sample(q["choices"], len(q["choices"]))})
    return send_json(start, "200 OK", {"version": BANK_VERSION, "questions": public})


def clean_field(value, *, required):
    if not isinstance(value, str) or any(ord(char) < 32 for char in value):
        raise ValueError
    value = value.strip()
    if len(value) > 80 or (required and not value):
        raise ValueError
    return value


def score(answers):
    scores = dict.fromkeys(SECTIONS, 0)
    for question in QUESTIONS:
        selected = answers[question["id"]]
        if selected not in {choice["id"] for choice in question["choices"]}:
            raise ValueError
        scores[question["section"]] += selected == question["correct"]
    total = sum(scores.values())
    return {"correct": total, "total": len(QUESTIONS), "percent": round(100 * total / len(QUESTIONS), 1),
            "sections": [{"name": section, "correct": scores[section], "total": count}
                         for section, count in SECTIONS.items()]}


def submit(env, start):
    if env.get("CONTENT_TYPE", "").split(";")[0] != "application/json":
        return send_json(start, "415 Unsupported Media Type", {"error": "Ожидается ответ в формате JSON."})
    try:
        length = int(env.get("CONTENT_LENGTH") or "0")
        if not 0 < length <= MAX_BODY:
            raise ValueError
        data = json.loads(env["wsgi.input"].read(length))
        if not isinstance(data, dict):
            raise ValueError
        attempt_id = str(uuid.UUID(data.get("attempt_id", "")))
        version = data.get("version")
        name = clean_field(data.get("name"), required=True)
        nickname = clean_field(data.get("nickname", ""), required=False)
        answers = data.get("answers")
        if not isinstance(answers, dict) or not all(isinstance(v, str) for v in answers.values()):
            raise ValueError
    except (ValueError, TypeError, AttributeError):
        return send_json(start, "400 Bad Request", {"error": "Проверь имя и ответы, затем попробуй ещё раз."})

    fingerprint = sha256(json.dumps([version, name, nickname, answers], sort_keys=True).encode()).hexdigest()
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        stored = db.execute("SELECT digest, result FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
        if stored:
            if stored["digest"] != fingerprint:
                return send_json(start, "409 Conflict", {"error": "Эта попытка уже отправлена."})
            return send_json(start, "200 OK", json.loads(stored["result"]))
        if version != BANK_VERSION:
            return send_json(start, "409 Conflict", {"error": "Вопросы обновились. Начни новую попытку.", "restart": True})
        if set(answers) != QUESTION_IDS:
            return send_json(start, "400 Bad Request", {"error": "Ответь на все вопросы."})
        try:
            result = score(answers)
        except ValueError:
            return send_json(start, "400 Bad Request", {"error": "Один из вариантов ответа не найден."})
        result["id"] = attempt_id
        db.execute("INSERT INTO attempts VALUES (?, ?, ?, ?, ?, ?)",
                   (attempt_id, fingerprint, datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    name, nickname, json.dumps(result, ensure_ascii=False)))
    return send_json(start, "201 Created", result)


def results(env, start):
    password = os.getenv("QUIZ_ADMIN_PASSWORD", "")
    if len(password) < 16:
        return send_json(start, "503 Service Unavailable",
                         {"error": "Задай QUIZ_ADMIN_PASSWORD длиной от 16 символов в настройках хостинга."})
    header = env.get("HTTP_AUTHORIZATION", "")
    if not secrets.compare_digest(header.encode(), ("Bearer " + password).encode()):
        return send_json(start, "401 Unauthorized", {"error": "Проверь пароль кабинета."})
    try:
        query = parse_qs(env.get("QUERY_STRING", ""))
        page = max(0, min(1_000_000, int(query.get("page", ["0"])[0])))
        term = query.get("q", [""])[0].strip().casefold()[:80]
    except ValueError:
        return send_json(start, "400 Bad Request", {"error": "Некорректный номер страницы."})
    with closing(connect()) as db:
        db.create_function("casefold", 1, str.casefold)
        where = "WHERE instr(casefold(name), ?) OR instr(casefold(nickname), ?)" if term else ""
        args = (term, term) if term else ()
        total = db.execute("SELECT count(*) FROM attempts " + where, args).fetchone()[0]
        rows = db.execute(
            "SELECT name, nickname, created_at, result FROM attempts " + where +
            " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", (*args, PAGE_SIZE, page * PAGE_SIZE)
        ).fetchall()
    return send_json(start, "200 OK", {"total": total, "pages": (total + PAGE_SIZE - 1) // PAGE_SIZE,
                     "attempts": [{"name": row["name"], "nickname": row["nickname"],
                                   "created_at": row["created_at"], **json.loads(row["result"])}
                                  for row in rows]})


def application(env, start):
    path = env.get("PATH_INFO", "/")
    method = env.get("REQUEST_METHOD", "GET")
    if path == "/api/quiz" and method == "GET":
        return quiz(start)
    if path == "/api/attempts" and method == "POST":
        return submit(env, start)
    if path == "/api/results" and method == "GET":
        return results(env, start)
    if path == "/api/schedule" or path.startswith("/api/schedule/"):
        return schedule_api(env, start, send_json)
    if path.startswith("/api/checklists/"):
        return checklist_api(env, start, send_json)
    if path.startswith("/api/"):
        return send_json(start, "404 Not Found", {"error": "Маршрут не найден."})
    if method not in {"GET", "HEAD"}:
        return send_json(start, "405 Method Not Allowed", {"error": "Метод не поддерживается."})
    candidate = (WEB / path.lstrip("/")).resolve()
    if WEB.resolve() not in (candidate, *candidate.parents):
        return send_json(start, "404 Not Found", {"error": "Страница не найдена."})
    if candidate.is_dir():
        candidate /= "index.html"
    if not candidate.is_file():
        return send_json(start, "404 Not Found", {"error": "Страница не найдена."})
    mime = mimetypes.guess_type(candidate)[0] or "application/octet-stream"
    if mime.startswith("text/") or mime in {"application/javascript", "application/json"}:
        mime += "; charset=utf-8"
    out = response(start, "200 OK", candidate.read_bytes(), mime)
    return [] if method == "HEAD" else out


if __name__ == "__main__":
    from wsgiref.simple_server import make_server
    with make_server("127.0.0.1", int(os.getenv("PORT", "8080")), application) as server:
        server.serve_forever()
