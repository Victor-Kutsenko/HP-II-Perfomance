const access = document.querySelector('#access');
const dashboard = document.querySelector('#dashboard');
const filter = document.querySelector('#filter');
const list = document.querySelector('#result-list');
const error = document.querySelector('#error');
const prev = document.querySelector('#prev-page');
const next = document.querySelector('#next-page');
const exit = document.querySelector('#exit');
let password = '';
let currentPage = 0;
let term = '';
let activeRequest;

function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function showError(value = '') {
  error.hidden = !value;
  error.textContent = value;
}
function draw(data, page) {
  list.replaceChildren();
  document.querySelector('#count').textContent = `Найдено попыток: ${data.total}`;
  document.querySelector('#page-number').textContent = data.pages ? `${page + 1} из ${data.pages}` : '';
  prev.disabled = page === 0;
  next.disabled = page + 1 >= data.pages;
  if (!data.attempts.length) list.append(make('p', 'Завершённых попыток по этому запросу пока нет.'));
  for (const attempt of data.attempts) {
    const item = make('details', '', 'result-entry');
    const nickname = attempt.nickname ? ' · ' + attempt.nickname : '';
    const date = new Date(attempt.created_at).toLocaleString('ru-RU');
    const summary = make('summary', `${attempt.name}${nickname} · ${attempt.percent.toLocaleString('ru-RU')}% · ${attempt.correct}/${attempt.total}`);
    const sections = make('ul', '', 'score-list');
    for (const section of attempt.sections) {
      const row = make('li');
      row.append(make('span', section.name), make('strong', `${section.correct} из ${section.total}`));
      sections.append(row);
    }
    item.append(summary, make('p', date, 'quiet'), sections);
    list.append(item);
  }
}
async function load(page) {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  showError();
  try {
    // Authorization headers use ASCII byte strings. The password stays in memory.
    const options = { headers: { Authorization: 'Bearer ' + password }, signal: request.signal };
    const response = await fetch('/api/results?' + new URLSearchParams({ page, q: term }), options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    currentPage = page;
    access.hidden = true;
    dashboard.hidden = false;
    draw(data, page);
  } catch (failure) {
    if (failure.name !== 'AbortError') showError(failure instanceof SyntaxError ? 'Сервер не ответил.' : failure.message);
  }
}
access.addEventListener('submit', event => {
  event.preventDefault();
  password = document.querySelector('#password').value;
  if (!/^[!-~]{16,}$/.test(password)) {
    showError('Введи пароль кабинета из настроек хостинга. Он должен содержать не менее 16 символов латиницы, цифр или знаков.');
    return;
  }
  access.reset();
  load(0);
});
document.querySelector('#search-results').addEventListener('submit', event => {
  event.preventDefault();
  term = filter.value.trim();
  load(0);
});
prev.addEventListener('click', () => load(currentPage - 1));
next.addEventListener('click', () => load(currentPage + 1));
exit.addEventListener('click', () => {
  activeRequest?.abort();
  password = term = filter.value = '';
  currentPage = 0;
  list.replaceChildren();
  dashboard.hidden = true;
  access.hidden = false;
  showError();
  document.querySelector('#password').focus();
});
