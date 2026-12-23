const startForm = document.querySelector('#start');
const exam = document.querySelector('#exam');
const final = document.querySelector('#final');
const items = document.querySelector('#items');
const toggle = document.querySelector('#next');
const back = document.querySelector('#back');
const topic = document.querySelector('#topic');
const error = document.querySelector('#error');
const storageKey = 'attestation-draft-v1';
let draft;

function showError(message = '') {
  error.textContent = message;
  error.hidden = !message;
}
function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // The test remains usable when browser storage is unavailable.
  }
}
function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function render(focus = true) {
  startForm.hidden = true;
  exam.hidden = false;
  const { groups, index, answers } = draft;
  const [name, questions] = groups[index];
  const answered = Object.keys(answers).length;
  topic.textContent = name;
  document.querySelector('#progress-label').textContent =
    `Тема ${index + 1} из ${groups.length} · Ответов ${answered} из 90`;
  document.querySelector('#progress').value = answered;
  items.replaceChildren();
  for (const [position, q] of questions.entries()) {
    const field = make('fieldset', '', 'question');
    field.append(make('legend', `${position + 1}. ${q.prompt}`));
    for (const choice of q.choices) {
      const label = make('label');
      const radio = make('input');
      radio.type = 'radio';
      radio.name = q.id;
      radio.value = choice.id;
      radio.required = true;
      radio.checked = answers[q.id] === choice.id;
      label.append(radio, make('span', choice.text));
      field.append(label);
    }
    items.append(field);
  }
  back.disabled = index === 0;
  toggle.textContent = index === groups.length - 1 ? 'Отправить ответы' : 'Следующая тема';
  if (focus) {
    topic.focus({ preventScroll: true });
    exam.scrollIntoView();
  }
}
function renderScore(result) {
  exam.hidden = true;
  final.hidden = false;
  const heading = make('h2', 'Тест завершён');
  const percent = make('p', `${result.percent.toLocaleString('ru-RU')}%`, 'score');
  const feedback = make('p', `Правильных ответов: ${result.correct} из ${result.total}. Результат сохранён.`);
  const list = make('ul', '', 'score-list');
  for (const section of result.sections) {
    const li = make('li');
    li.append(make('span', section.name), make('strong', `${section.correct} из ${section.total}`));
    list.append(li);
  }
  const restart = make('button', 'Начать новую попытку', 'secondary');
  restart.type = 'button';
  restart.addEventListener('click', () => {
    draft = undefined;
    final.hidden = true;
    startForm.reset();
    startForm.hidden = false;
    startForm.elements.name.focus();
  });
  final.replaceChildren(heading, percent, feedback, list, restart);
  final.focus();
}

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) {
    const issue = new Error(data.error || 'Сервис временно недоступен.');
    issue.restart = data.restart === true;
    throw issue;
  }
  return data;
}

startForm.addEventListener('submit', async event => {
  event.preventDefault();
  showError();
  const data = new FormData(startForm);
  const name = data.get('name').trim();
  if (!name) {
    showError('Укажи имя.');
    return;
  }
  const button = startForm.querySelector('button');
  button.disabled = true;
  try {
    const { questions, version } = await request('/api/quiz');
    const groups = new Map();
    for (const q of questions) {
      if (!groups.has(q.section)) groups.set(q.section, []);
      groups.get(q.section).push(q);
    }
    draft = { id: crypto.randomUUID(), name, nickname: data.get('nickname').trim(),
              version, groups: [...groups], index: 0, answers: {} };
    save();
    render();
  } catch (issue) {
    showError(issue instanceof SyntaxError ? 'Сервер теста не ответил. Попробуй ещё раз.' : issue.message);
  } finally {
    button.disabled = false;
  }
});
exam.addEventListener('change', event => {
  const input = event.target;
  if (input.type !== 'radio') return;
  draft.answers[input.name] = input.value;
  const answered = Object.keys(draft.answers).length;
  document.querySelector('#progress').value = answered;
  document.querySelector('#progress-label').textContent =
    `Тема ${draft.index + 1} из ${draft.groups.length} · Ответов ${answered} из 90`;
  save();
});
back.addEventListener('click', () => {
  if (draft.index === 0) return;
  draft.index -= 1;
  save();
  showError();
  render();
});
exam.addEventListener('submit', async event => {
  event.preventDefault();
  showError();
  if (draft.index < draft.groups.length - 1) {
    draft.index += 1;
    save();
    render();
    return;
  }
  toggle.disabled = true;
  back.disabled = true;
  const previous = toggle.textContent;
  toggle.textContent = 'Сохраняю результат…';
  try {
    const result = await request('/api/attempts', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attempt_id: draft.id, version: draft.version, name: draft.name,
                            nickname: draft.nickname, answers: draft.answers }) });
    try { sessionStorage.removeItem(storageKey); } catch { /* No draft was stored. */ }
    renderScore(result);
  } catch (issue) {
    if (issue.restart) {
      try { sessionStorage.removeItem(storageKey); } catch { /* No draft was stored. */ }
      draft = undefined;
      exam.hidden = true;
      startForm.hidden = false;
      startForm.elements.name.focus();
    }
    showError(issue instanceof SyntaxError ? 'Результат не подтверждён сервером. Нажми «Отправить ответы» ещё раз.' : issue.message);
  } finally {
    toggle.textContent = previous;
    toggle.disabled = false;
    back.disabled = false;
  }
});

try {
  const cached = JSON.parse(sessionStorage.getItem(storageKey));
  if (cached?.groups?.length === 18 && cached.groups[cached.index] && cached.answers) {
    draft = cached;
    render(false);
  }
} catch {
  // A missing or unreadable local draft starts a new test.
}
