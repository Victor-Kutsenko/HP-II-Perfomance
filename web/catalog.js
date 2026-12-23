const field = document.querySelector('#query');
const buttons = [...document.querySelectorAll('[data-filter]')];
const groups = [...document.querySelectorAll('[data-group]')];
const status = document.querySelector('#result-count');
const empty = document.querySelector('#no-results');
let filter = 'all';

function normalize(value) {
  return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

function refresh() {
  const tokens = normalize(field.value).split(/\s+/).filter(Boolean);
  let count = 0;
  for (const group of groups) {
    let visible = 0;
    for (const card of group.querySelectorAll('[data-card]')) {
      const category = group.querySelector('h3').textContent;
      const synonyms = group.dataset.group === 'wine' ? ' вино' : '';
      const haystack = normalize(card.textContent + ' ' + category + synonyms);
      const match = tokens.every(token => haystack.includes(token));
      card.hidden = !match || (filter !== 'all' && group.dataset.group !== filter);
      if (!card.hidden) visible += 1;
    }
    group.hidden = visible === 0;
    count += visible;
  }
  empty.hidden = count !== 0;
  status.textContent = 'Найдено тем: ' + count;
}

field.addEventListener('input', refresh);
for (const button of buttons) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    buttons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    refresh();
  });
}
refresh();
