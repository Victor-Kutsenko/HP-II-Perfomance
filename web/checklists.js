'use strict';

const $ = selector => document.querySelector(selector);
const entry = $('#check-entry');
const dashboard = $('#check-dashboard');
const sheet = $('#check-sheet');
const monthInput = $('#check-month');
const feedback = $('#check-feedback');
const pinResult = $('#check-pin-result');
const stages = { opening: 'Открытие', closing: 'Закрытие' };
const states = {
  unstarted: 'Не начат', draft: 'В работе', submitted: 'На проверке',
  returned: 'На доработке', approved: 'Принят', done: 'Готово',
  problem: 'Есть проблема', na: 'Не применимо',
};
const dateFormat = new Intl.DateTimeFormat('ru-RU', {weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC'});
const timeFormat = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Yekaterinburg'});
let token = '';
let currentMonth = '';
let pending = false;

function node(tag, value = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
}

function button(label, handler, className = '') {
  const element = node('button', label, className);
  element.type = 'button';
  element.addEventListener('click', handler);
  return element;
}

function dateLabel(value) {
  return dateFormat.format(new Date(value + 'T00:00:00Z'));
}

async function request(path, {query, body} = {}) {
  const suffix = query ? '?' + new URLSearchParams(query) : '';
  const options = {cache: 'no-store', headers: {}};
  if (token) options.headers.Authorization = 'Bearer ' + token;
  if (body) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch('/api/checklists/' + path + suffix, options);
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function act(action, control) {
  if (pending) return;
  pending = true;
  feedback.textContent = '';
  if (control) control.disabled = true;
  try {
    await action();
  } catch (error) {
    feedback.textContent = error.status ? error.message : 'Не удалось связаться с сайтом. Попробуй ещё раз.';
    if (error.status === 401 && !entry.hidden) token = '';
    else if (error.status === 401) showLogin();
  } finally {
    pending = false;
    if (control) control.disabled = false;
  }
}

function showLogin() {
  token = '';
  entry.hidden = false;
  dashboard.hidden = sheet.hidden = true;
  $('#check-days').replaceChildren();
  $('#check-items').replaceChildren();
  pinResult.textContent = '';
  $('#check-login').reset();
  $('#check-admin').reset();
}

function priority(row, today) {
  if (row.stages.some(item => item.state === 'returned')) return 0;
  if (row.day < today && row.stages.some(item => ['unstarted', 'draft'].includes(item.state))) return 1;
  if (row.stages.some(item => item.problems && item.state !== 'approved')) return 2;
  if (row.stages.some(item => item.state === 'submitted')) return 3;
  return 4;
}

function drawDay(row, today) {
  const card = node('article', '', 'check-day check-panel');
  const label = dateLabel(row.day);
  card.append(node('h3', row.day === today ? label + ' · Сегодня' : label));
  if (row.crew.length) card.append(node('p', row.crew.join(', '), 'check-muted'));
  if (!row.planned) card.append(node('p', 'Смены больше нет в расписании', 'check-muted'));
  for (const stage of row.stages) {
    const link = button(stages[stage.stage], event => act(() => loadSheet(row.day, stage.stage), event.currentTarget), 'check-stage');
    const suffix = stage.skipped ? ` · Не применимо: ${stage.skipped}` : '';
    link.append(node('span', `${states[stage.state]} · ${stage.done}/${stage.total - stage.skipped}${suffix}`, 'check-muted'));
    if (stage.problems) link.append(node('span', `Проблемы: ${stage.problems}`, 'check-warning'));
    card.append(link);
  }
  return card;
}

async function loadDashboard(month) {
  const data = await request('dashboard', {query: month ? {month} : undefined});
  currentMonth = month || data.today.slice(0, 7);
  monthInput.value = currentMonth;
  entry.hidden = sheet.hidden = true;
  dashboard.hidden = false;
  const admin = data.role === 'admin';
  $('#check-dashboard-title').textContent = admin ? 'Проверка смен' : 'Мои смены';
  $('#check-actor').textContent = data.actor;
  const planned = data.days.filter(row => row.planned && row.day <= data.today);
  const submitted = planned.filter(row => row.stages.every(stage => ['submitted', 'approved'].includes(stage.state))).length;
  const total = planned.flatMap(row => row.stages);
  const applicable = total.reduce((sum, stage) => sum + stage.total - stage.skipped, 0);
  const done = total.reduce((sum, stage) => sum + stage.done, 0);
  $('#check-statistics').textContent = admin && planned.length
    ? `Сдано смен: ${submitted} из ${planned.length} · Выполнено пунктов: ${Math.round(100 * done / Math.max(1, applicable))}%`
    : '';
  const syncStatus = $('#check-sync');
  syncStatus.hidden = !admin;
  if (admin) {
    const sync = data.sync;
    syncStatus.textContent = !sync?.enabled ? 'Выгрузка в Google Таблицу ещё не подключена.'
      : sync.pending ? `Ожидают выгрузки в таблицу: ${sync.pending}.${sync.error ? ' ' + sync.error : ''}`
      : 'Нет отметок, ожидающих выгрузки в Google Таблицу.';
  }
  $('#check-access').hidden = !admin;
  pinResult.textContent = '';
  const roster = $('#check-pin select');
  roster.replaceChildren(...data.roster.map(name => new Option(name, name)));
  $('#check-pin button').disabled = !data.roster.length;
  const days = data.days.sort((a, b) => admin
    ? priority(a, data.today) - priority(b, data.today) || b.day.localeCompare(a.day)
    : Number(b.day === data.today) - Number(a.day === data.today) ||
      Number(b.stages.some(stage => stage.state === 'returned')) - Number(a.stages.some(stage => stage.state === 'returned')) ||
      b.day.localeCompare(a.day));
  $('#check-days').replaceChildren(...days.map(row => drawDay(row, data.today)));
  if (!days.length) $('#check-days').append(node('p', 'За этот месяц нет смен для чек-листов.', 'check-muted'));
}

async function loadSheet(day, stage) {
  renderSheet(await request('sheet', {query: {day, stage}}), true);
}

function save(data, payload, control) {
  return act(async () => {
    const updated = await request('sheet', {body: {day: data.day, stage: data.stage, ...payload}});
    renderSheet(updated, false, payload.action === "mark");
    if (payload.item) $(`#check-item-${payload.item}`)?.focus({preventScroll: true});
    feedback.textContent = payload.action === 'sync'
      ? 'Отметки поставлены в очередь на отправку.'
      : 'Сохранено на сайте.';
  }, control);
}

function staffControls(data, item) {
  const block = node('div', '', 'check-staff-controls');
  if (item.state !== 'done' || item.needs_fix) {
    block.append(button('Готово', event => save(data, {
      action:'mark', item:item.id, revision:item.revision, state:'done', comment:'',
    }, event.currentTarget)));
  }
  const reason = node('details', '', 'check-return');
  reason.append(node('summary', 'Указать проблему или пропуск'));
  const controls = node('form', '', 'check-mark');
  const select = node('select');
  select.setAttribute('aria-label', 'Статус пункта ' + item.label);
  for (const key of ['problem', 'na']) select.add(new Option(states[key], key));
  if (['problem','na'].includes(item.state)) select.value = item.state;
  const comment = node('textarea');
  comment.maxLength = 600;
  comment.rows = 2;
  comment.value = item.comment;
  comment.required = true;
  comment.placeholder = 'Укажи причину';
  comment.setAttribute('aria-label', 'Комментарий к пункту ' + item.label);
  const submit = node('button', 'Сохранить отметку');
  submit.type = 'submit';
  controls.addEventListener('submit', event => {
    event.preventDefault();
    save(data, {action:'mark', item:item.id, revision:item.revision, state:select.value, comment:comment.value}, submit);
  });
  controls.append(select, comment, submit);
  reason.append(controls);
  block.append(reason);
  return block;
}

function managerControls(data, item) {
  const container = node('details', '', 'check-return');
  container.append(node('summary', 'Вернуть пункт'));
  const form = node('form', '', 'check-mark');
  const comment = node('textarea');
  comment.setAttribute('aria-label', 'Что исправить в пункте ' + item.label);
  comment.placeholder = 'Что нужно исправить';
  comment.maxLength = 600;
  comment.required = true;
  comment.rows = 2;
  const submit = node('button', 'Отправить на доработку');
  submit.type = 'submit';
  form.addEventListener('submit', event => {
    event.preventDefault();
    save(data, {action:'return', item:item.id, revision:item.revision, comment:comment.value}, submit);
  });
  form.append(comment, submit);
  container.append(form);
  return container;
}

function renderSheet(data, focusTitle, preserveMarks = false) {
  dashboard.hidden = true;
  sheet.hidden = false;
  const title = $('#check-title');
  title.textContent = `${stages[data.stage]} · ${dateLabel(data.day)}`;
  $('#check-sheet-status').textContent = states[data.state] + (data.submitted_by ? ` · Отправил: ${data.submitted_by}` : '');
  const staff = data.role === 'staff';
  const syncStatus = $('#check-sheet-sync');
  syncStatus.hidden = staff;
  if (!staff) {
    const sync = data.sync;
    syncStatus.textContent = !sync?.enabled ? 'Выгрузка в Google Таблицу ещё не подключена.'
      : sync.pending ? `Ожидают выгрузки: ${sync.pending}.${sync.error ? ' ' + sync.error : ''}`
      : 'Нет отметок, ожидающих выгрузки.';
  }
  const canWrite = data.day <= data.today;
  const listings = data.items.map(item => {
    const existing = preserveMarks && $(`#check-item-${item.id}`);
    if (existing && existing.dataset.revision === String(item.revision)) return existing;
    const listItem = node('li', '', 'check-panel check-item');
    listItem.id = `check-item-${item.id}`;
    listItem.tabIndex = -1;
    listItem.dataset.revision = String(item.revision);
    listItem.append(node('h3', item.label), node('p', states[item.state] || 'Без отметки', item.state === 'problem' ? 'check-warning' : 'check-muted'));
    if (item.actor) listItem.append(node('p', item.actor + ' · ' + timeFormat.format(new Date(item.updated)), 'check-muted'));
    if (item.comment) listItem.append(node('p', item.comment, 'check-comment'));
    if (item.review_note) listItem.append(node('p', 'Руководитель: ' + item.review_note, 'check-warning check-comment'));
    const editable = ['unstarted', 'draft'].includes(data.state) || (data.state === 'returned' && item.review_note);
    if (staff && canWrite && editable) listItem.append(staffControls(data, item));
    if (!staff && canWrite && ['submitted', 'returned'].includes(data.state)) listItem.append(managerControls(data, item));
    return listItem;
  });
  const list = $('#check-items');
  if (preserveMarks) {
    listings.forEach((updated, index) => {
      if (list.children[index] !== updated) list.children[index].replaceWith(updated);
    });
  } else {
    list.replaceChildren(...listings);
  }
  const actions = $('#check-sheet-actions');
  actions.replaceChildren();
  if (!canWrite) actions.append(node('p', 'Отметки доступны с даты смены.', 'check-muted'));
  if (staff && canWrite && ['draft', 'returned'].includes(data.state)) {
    const submit = button('Отправить на проверку', event => save(data, {action:'submit'}, event.currentTarget), 'check-action');
    submit.disabled = data.items.some(item => !item.state || item.needs_fix);
    actions.append(submit);
  }
  if (!staff && data.state === 'submitted') {
    actions.append(button('Принять чек-лист', event => save(data, {action:'approve'}, event.currentTarget), 'check-action'));
  }
  if (!staff && canWrite && data.state === 'approved' && data.sync?.enabled) {
    actions.append(button('Отправить в Google Таблицу', event => save(data, {action:'sync'}, event.currentTarget)));
  }
  actions.append(button('Обновить чек-лист', event => act(() => loadSheet(data.day, data.stage), event.currentTarget)));
  if (focusTitle) {
    title.scrollIntoView({block:'start'});
    title.focus({preventScroll:true});
  }
}

$('#check-login').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form));
  act(async () => {
    token = (await request('login', {body:values})).token;
    form.reset();
    await loadDashboard();
  }, form.querySelector('button'));
});
$('#check-admin').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  token = form.elements.password.value;
  form.reset();
  act(() => loadDashboard(), form.querySelector('button'));
});
monthInput.addEventListener('change', () => act(() => loadDashboard(monthInput.value)));
$('#check-refresh').addEventListener('click', event => act(() => loadDashboard(currentMonth), event.currentTarget));
$('#check-back').addEventListener('click', event => act(() => loadDashboard(currentMonth), event.currentTarget));
$('#check-logout').addEventListener('click', event => act(async () => {
  try {
    await request('logout', {body:{}});
  } finally {
    showLogin();
  }
}, event.currentTarget));
$('#check-pin').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.name.value;
  pinResult.textContent = '';
  act(async () => {
    const data = await request('pin', {body:{name, month:currentMonth}});
    pinResult.textContent = `${data.name} · PIN ${data.pin}. Запиши его и передай бармену лично.`;
  }, form.querySelector('button'));
});
