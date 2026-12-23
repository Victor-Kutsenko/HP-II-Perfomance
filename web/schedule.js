"use strict";

const login = document.querySelector("#schedule-login");
const passwordInput = document.querySelector("#schedule-password");
const panel = document.querySelector("#schedule-panel");
const select = document.querySelector("#schedule-month");
const calendar = document.querySelector("#schedule-calendar");
const feedback = document.querySelector("#schedule-feedback");
const hint = document.querySelector("#schedule-hint");
const dialog = document.querySelector("#schedule-editor");
const editForm = document.querySelector("#schedule-edit-form");
const editFeedback = document.querySelector("#schedule-edit-feedback");
const shiftValue = document.querySelector("#schedule-value");
const dayFormatter = new Intl.DateTimeFormat("ru-RU", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", timeZone: "UTC",
});
const todayParts = new Intl.DateTimeFormat("en", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Yekaterinburg",
});
const state = { password: "", request: null, edit: null, saving: false };

function today() {
  const values = Object.fromEntries(todayParts.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function request(path, signal, data) {
  const headers = { Authorization: `Bearer ${state.password}` };
  const options = { headers, signal, cache: "no-store" };
  if (data) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload.error);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function logout() {
  state.request?.abort();
  state.password = "";
  login.hidden = false;
  panel.hidden = true;
  calendar.hidden = true;
  calendar.replaceChildren();
  select.replaceChildren();
  feedback.textContent = "";
  passwordInput.focus();
}

function beginEdit(slot, date) {
  state.request?.abort();
  state.edit = { month: select.value, cell: slot.cell, version: slot.version };
  document.querySelector("#schedule-slot-label").textContent = `${fullDate.format(date)} · ${slot.name}`;
  shiftValue.value = slot.value;
  editFeedback.textContent = "";
  editForm.querySelector('button[type="submit"]').disabled = false;
  dialog.showModal();
  shiftValue.focus();
}

function render(days) {
  const elements = [];
  if (days.length) {
    const weekday = new Date(days[0].date).getUTCDay();
    for (let index = 0; index < (weekday + 6) % 7; index += 1) {
      const empty = document.createElement("div");
      empty.className = "schedule-placeholder";
      empty.setAttribute("aria-hidden", "true");
      elements.push(empty);
    }
  }
  const currentDate = today();
  for (const day of days) {
    const date = new Date(day.date);
    const card = document.createElement("article");
    card.className = day.date === currentDate ? "schedule-day today" : "schedule-day";
    const title = document.createElement("h2");
    title.textContent = dayFormatter.format(date);
    card.append(title);
    if (!day.slots.length) {
      const empty = document.createElement("p");
      empty.className = "schedule-empty";
      empty.textContent = "Смены не указаны";
      card.append(empty);
    }
    for (const slot of day.slots) {
      const item = document.createElement(slot.editable ? "button" : "div");
      item.className = "schedule-slot";
      if (slot.editable) {
        item.type = "button";
        item.addEventListener("click", () => beginEdit(slot, date));
      }
      const name = document.createElement("span");
      name.textContent = slot.name;
      const value = document.createElement("span");
      value.textContent = slot.value || "Пусто";
      item.append(name, value);
      card.append(item);
    }
    elements.push(card);
  }
  calendar.replaceChildren(...elements);
  calendar.hidden = false;
}

async function load({ list = false, silent = false, saved = false, refresh = false } = {}) {
  if (!state.password || dialog.open || (silent && state.request)) return;
  state.request?.abort();
  const controller = new AbortController();
  state.request = controller;
  if (!silent) feedback.textContent = saved ? "Смена сохранена. Загружаем расписание…" : "Загружаем расписание…";
  try {
    if (list) {
      const previous = select.value;
      const payload = await request("/api/schedule/months" + (refresh ? "?refresh=1" : ""), controller.signal);
      select.replaceChildren(...payload.months.map(month => new Option(month.title, month.id)));
      select.value = payload.months.some(month => month.id === previous)
        ? previous : (payload.current || payload.months[0]?.id || "");
      login.hidden = true;
      panel.hidden = false;
      hint.hidden = payload.role !== "admin";
    }
    if (!select.value) {
      feedback.textContent = "В рабочей таблице пока нет листов с расписанием.";
      return;
    }
    const payload = await request(`/api/schedule?month=${encodeURIComponent(select.value)}${refresh ? "&refresh=1" : ""}`, controller.signal);
    render(payload.days);
    feedback.textContent = saved ? "Смена сохранена в Google Таблице." : "";
  } catch (error) {
    if (error.name === "AbortError") return;
    if (error.status === 401) logout();
    feedback.textContent = (saved ? "Смена сохранена. " : "") +
      (error.status ? error.message : "Не удалось связаться с сайтом. Попробуйте ещё раз.");
  } finally {
    if (state.request === controller) state.request = null;
  }
}

login.addEventListener("submit", event => {
  event.preventDefault();
  const password = passwordInput.value;
  passwordInput.value = "";
  if (!/^[\x21-\x7e]{16,}$/.test(password)) {
    feedback.textContent = "Введите пароль от 16 символов. Используйте латиницу, цифры и знаки без пробелов.";
    return;
  }
  state.password = password;
  load({ list: true });
});

select.addEventListener("change", () => {
  calendar.replaceChildren();
  calendar.hidden = true;
  load();
});
document.querySelector("#schedule-logout").addEventListener("click", logout);
document.querySelector("#schedule-refresh").addEventListener("click", () => load({ list: true, refresh: true }));
document.querySelector("#schedule-cancel").addEventListener("click", () => dialog.close());
dialog.addEventListener("cancel", event => {
  if (state.saving) event.preventDefault();
});
dialog.addEventListener("close", () => { state.edit = null; });
editForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (state.saving || !state.edit) return;
  state.saving = true;
  editForm.querySelectorAll("button").forEach(button => { button.disabled = true; });
  try {
    await request("/api/schedule/shift", undefined, { ...state.edit, value: shiftValue.value });
    dialog.close();
    load({ saved: true });
  } catch (error) {
    if (error.status === 409) {
      dialog.close();
      await load();
      feedback.textContent = error.message;
    } else {
      editFeedback.textContent = error.status ? error.message : "Не удалось подтвердить сохранение. Проверьте ячейку после обновления.";
    }
  } finally {
    state.saving = false;
    editForm.querySelectorAll("button").forEach(button => { button.disabled = false; });
  }
});
window.setInterval(() => {
  if (!document.hidden && !panel.hidden) load({ silent: true });
}, 30_000);
