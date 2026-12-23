"""Synchronize the staff calendar with one private Google spreadsheet."""

import base64
import calendar
import hashlib
import json
import logging
import os
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from threading import RLock
from time import monotonic
from urllib.parse import parse_qs, quote

MONTH_NAMES = "январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь".split()
SHEETS_EPOCH = date(1899, 12, 30)
YEKATERINBURG = timezone(timedelta(hours=5))
API = "https://sheets.googleapis.com/v4/spreadsheets/"
LOCK = RLock()
CACHE = {}
LOGGER = logging.getLogger(__name__)


class ScheduleError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


@lru_cache(maxsize=1)
def credentials(encoded):
    from google.oauth2.service_account import Credentials
    padded = encoded + "=" * (-len(encoded) % 4)
    info = json.loads(base64.urlsafe_b64decode(padded))
    if info.get("type") != "service_account":
        raise ValueError("Expected service account credentials")
    return Credentials.from_service_account_info(
        info, scopes=["https://www.googleapis.com/auth/spreadsheets"]
    )


def google_request(config, method="GET", suffix="", params=None, body=None):
    from google.auth.transport.requests import AuthorizedSession

    spreadsheet_id, encoded_credentials = config
    try:
        with AuthorizedSession(credentials(encoded_credentials), refresh_timeout=8) as session:
            response = session.request(
                method, API + spreadsheet_id + suffix, params=params, json=body, timeout=8
            )
            response.raise_for_status()
            return response.json()
    except Exception as error:
        status = getattr(getattr(error, "response", None), "status_code", None)
        LOGGER.warning("Schedule API failure (%s, HTTP %s)", type(error).__name__, status)
        if status in {401, 403, 404}:
            message = "Проверьте доступ сервисного аккаунта к рабочей таблице и настройки Google Sheets API."
        else:
            message = "Google Таблицы сейчас недоступны. Попробуйте обновить расписание."
        raise ScheduleError("502 Bad Gateway", message) from None


def cached(key, ttl, fetch, *, fresh=False):
    now = monotonic()
    previous = CACHE.get(key)
    if not fresh and previous and now - previous[0] < ttl:
        return previous[1]
    result = fetch()
    if len(CACHE) >= 64:
        CACHE.pop(min(CACHE, key=lambda item: CACHE[item][0]))
    CACHE[key] = (monotonic(), result)
    return result


def months(config, *, refresh=False):
    def fetch():
        data = google_request(config, params={"fields": "sheets(properties(sheetId,title,hidden,gridProperties(rowCount)))"})
        result = []
        for sheet in data.get("sheets", []):
            properties = sheet["properties"]
            title = properties["title"]
            match = re.fullmatch(r"([а-яё]+)\s+(20\d{2})", title.strip().casefold())
            if not match or properties.get("hidden") or match[1] not in MONTH_NAMES:
                continue
            result.append({
                "id": str(properties["sheetId"]), "title": title, "year": int(match[2]),
                "month": MONTH_NAMES.index(match[1]) + 1,
                "row_limit": min(properties.get("gridProperties", {}).get("rowCount", 100), 200),
            })
        return sorted(result, key=lambda item: (item["year"], item["month"]), reverse=True)

    return cached((config[0], "months"), 2 if refresh else 30, fetch)


def display(cell):
    return str(cell.get("formattedValue", ""))


def date_from_cell(cell):
    number = cell.get("effectiveValue", {}).get("numberValue")
    if isinstance(number, (int, float)) and 36526 <= number <= 73415 and number == int(number):
        return SHEETS_EPOCH + timedelta(days=int(number))
    try:
        return datetime.strptime(display(cell), "%d.%m.%Y").date()
    except ValueError:
        return None


def read_calendar(grid, year, month):
    day_count = calendar.monthrange(year, month)[1]
    days = [{"date": date(year, month, day).isoformat(), "slots": []}
            for day in range(1, day_count + 1)]
    active_dates = None
    covered = set()
    for row_number, row in enumerate(grid.get("rowData", []), grid.get("startRow", 0) + 1):
        values = row.get("values", [])[:8]
        values += [{}] * (8 - len(values))
        name = " ".join(display(values[0]).split())
        if re.fullmatch(r"фио\s*/\s*дата", name.casefold()):
            dates = [date_from_cell(cell) for cell in values[1:]]
            if all(dates) and all(next_day - day == timedelta(days=1)
                                  for day, next_day in zip(dates, dates[1:])):
                accepted = {day for day in dates if (day.year, day.month) == (year, month)}
                active_dates = dates if not accepted.intersection(covered) else None
                covered.update(accepted)
            else:
                active_dates = None
            continue
        if not name or re.match(r"^(итого|всего|примечание|комментарий)\b", name.casefold()):
            active_dates = None
        if active_dates is None:
            continue
        for column, (day, cell) in enumerate(zip(active_dates, values[1:]), 1):
            if (day.year, day.month) != (year, month):
                continue
            entered = cell.get("userEnteredValue", {})
            effective = cell.get("effectiveValue", {})
            text = display(cell)
            revision = json.dumps([day.isoformat(), name, entered, effective, text],
                                  ensure_ascii=False, sort_keys=True)
            days[day.day - 1]["slots"].append({
                "cell": f"{chr(65 + column)}{row_number}", "name": name, "value": text,
                "editable": "formulaValue" not in entered and (bool(entered) or not effective),
                "version": hashlib.sha256(revision.encode()).hexdigest(),
            })
    if len(covered) != day_count:
        raise ScheduleError("422 Unprocessable Entity",
                            "Лист месяца ещё не готов или его сетка отличается от шаблона расписания.")
    return days


def tab_range(sheet, cells):
    return "'" + sheet["title"].replace("'", "''") + "'!" + cells


def calendar_data(config, sheet, *, fresh=False, refresh=False):
    def fetch():
        result = google_request(config, params={
            "ranges": tab_range(sheet, f'A1:H{sheet["row_limit"]}'),
            "fields": "sheets(properties(sheetId),data(startRow,rowData(values(userEnteredValue,effectiveValue,formattedValue))))",
        })
        sheets = result.get("sheets", [])
        if len(sheets) != 1 or str(sheets[0]["properties"]["sheetId"]) != sheet["id"]:
            raise ScheduleError("409 Conflict", "Вкладка Google Таблицы изменилась. Обновите список месяцев.")
        return read_calendar(sheets[0].get("data", [{}])[0], sheet["year"], sheet["month"])

    return cached((config[0], sheet["id"]), 2 if refresh else 20, fetch, fresh=fresh)


def write_shift(config, sheet, payload):
    if not isinstance(payload, dict):
        raise ScheduleError("400 Bad Request", "Некорректные данные смены.")
    location, version, value = (payload.get(key) for key in ("cell", "version", "value"))
    if (not all(isinstance(item, str) for item in (location, version, value))
            or len(value) > 80 or value.strip().startswith("=")
            or any(ord(char) < 32 for char in value)):
        raise ScheduleError("400 Bad Request", "Введите название или время смены длиной до 80 символов.")
    slots = {slot["cell"]: slot for day in calendar_data(config, sheet, fresh=True)
             for slot in day["slots"]}
    slot = slots.get(location)
    if slot is None or not slot["editable"] or slot["version"] != version:
        raise ScheduleError("409 Conflict", "Смена изменилась. Откройте её заново.")
    value = value.strip()
    suffix = "/values/" + quote(tab_range(sheet, location), safe="")
    try:
        if value:
            google_request(config, "PUT", suffix, params={"valueInputOption": "RAW"},
                           body={"values": [[value]]})
        else:
            google_request(config, "POST", suffix + ":clear", body={})
    finally:
        CACHE.pop((config[0], sheet["id"]), None)


def role_for(env):
    header = env.get("HTTP_AUTHORIZATION", "").encode()
    for role, name in (("admin", "QUIZ_ADMIN_PASSWORD"), ("staff", "SCHEDULE_STAFF_PASSWORD")):
        password = os.getenv(name, "")
        if len(password) >= 16 and secrets.compare_digest(header, ("Bearer " + password).encode()):
            return role
    raise ScheduleError("401 Unauthorized", "Проверьте пароль расписания.")


def schedule_api(env, start, send_json):
    path = env["PATH_INFO"]
    method = env.get("REQUEST_METHOD", "GET")
    methods = {"/api/schedule/months": "GET", "/api/schedule": "GET", "/api/schedule/shift": "POST"}
    try:
        if path not in methods:
            raise ScheduleError("404 Not Found", "Маршрут не найден.")
        if methods[path] != method:
            raise ScheduleError("405 Method Not Allowed", "Метод не поддерживается.")
        role = role_for(env)
        config = (os.getenv("SCHEDULE_SPREADSHEET_ID", "").strip(), os.getenv("SCHEDULE_GOOGLE_CREDENTIALS_B64", "").strip())
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", config[0]) or not config[1]:
            raise ScheduleError("503 Service Unavailable", "Рабочую таблицу ещё не подключили к сайту.")
        payload = None
        if method == "POST":
            if role != "admin":
                raise ScheduleError("403 Forbidden", "Редактировать расписание может руководитель.")
            try:
                length = int(env.get("CONTENT_LENGTH") or "0")
                if not 0 < length <= 2048:
                    raise ValueError
                payload = json.loads(env["wsgi.input"].read(length))
                if not isinstance(payload, dict):
                    raise ValueError
            except (ValueError, UnicodeError):
                raise ScheduleError("400 Bad Request", "Некорректные данные смены.") from None
        with LOCK:
            now = datetime.now(YEKATERINBURG).date()
            query = parse_qs(env.get("QUERY_STRING", ""))
            refresh = query.get("refresh") == ["1"]
            choices = months(config, refresh=refresh)
            if role == "staff":
                choices = [sheet for sheet in choices
                           if (sheet["year"], sheet["month"]) >= (now.year, now.month)]
            if path == "/api/schedule/months":
                current = next((sheet["id"] for sheet in choices
                                if (sheet["year"], sheet["month"]) == (now.year, now.month)), None)
                return send_json(start, "200 OK", {
                    "role": role, "current": current,
                    "months": [{"id": sheet["id"], "title": sheet["title"]} for sheet in choices],
                })
            month_id = (payload.get("month") if payload is not None else
                        query.get("month", [""])[0])
            selected = next((sheet for sheet in choices if sheet["id"] == month_id), None)
            if selected is None:
                raise ScheduleError("404 Not Found", "Месяц отсутствует в рабочей таблице.")
            if method == "POST":
                write_shift(config, selected, payload)
                return send_json(start, "200 OK", {"saved": True})
            days = calendar_data(config, selected, refresh=refresh)
            if role == "staff":
                days = [{"date": day["date"], "slots": [
                    {"name": slot["name"], "value": slot["value"]}
                    for slot in day["slots"] if slot["value"]
                ]} for day in days]
            return send_json(start, "200 OK", {"days": days, "role": role})
    except ScheduleError as error:
        return send_json(start, error.status, {"error": str(error)})
