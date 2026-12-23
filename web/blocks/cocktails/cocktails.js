const input = document.querySelector('#cocktail-search');
const list = document.querySelector('#cocktail-list');
const count = document.querySelector('#cocktail-count');
const empty = document.querySelector('#cocktail-empty');
const catalog = document.querySelector('#catalog');
const card = document.querySelector('#cocktail-card');
const recipe = document.querySelector('#recipe');
const error = document.querySelector('#cocktail-error');
const filters = [...catalog.querySelectorAll('[data-iba]')];
const groups = filters.filter(button => button.dataset.iba !== 'all');
let selectedGroup = 'all';
const locale = new Intl.Collator('ru');
const catalogTitle = document.title;
let records = [];
let recipesById = new Map();
let displayedId = null;
let catalogPosition = 0;

function normalize(text) {
  return text.toLowerCase().replaceAll('ё', 'е').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function recipeGrid(hits) {
  const grid = element('ul', '', 'cocktails__grid');
  for (const record of hits) {
    const item = element('li');
    const link = element('a', '', 'cocktails__link');
    link.href = '#' + record.id;
    link.append(element('strong', record.russian), element('span', record.name));
    item.append(link);
    grid.append(item);
  }
  return grid;
}

function renderCatalog() {
  if (!records.length) return;
  const tokens = normalize(input.value).split(/\s+/).filter(Boolean);
  const selection = selectedGroup === 'all' ? records : records.filter(r => r.ibaGroup === selectedGroup);
  const hits = selection.filter(record => tokens.every(token => record.search.includes(token)));
  count.textContent = `${hits.length} из ${selection.length}`;
  empty.hidden = hits.length !== 0;
  if (!groups.length) {
    list.replaceChildren(recipeGrid(hits));
    return;
  }
  list.replaceChildren();
  for (const button of groups) {
    const matches = hits.filter(record => record.ibaGroup === button.dataset.iba);
    if (!matches.length) continue;
    const section = element('section', '', 'cocktails__group');
    const heading = element('h2', button.textContent, 'cocktails__heading');
    heading.append(element('span', ' ' + matches.length));
    section.append(heading, recipeGrid(matches));
    list.append(section);
  }
}

function detail(label, value) {
  const section = element('section', '', 'recipe__detail');
  section.append(element('h3', label), element('p', value));
  return section;
}

function renderRecipe(record) {
  const title = element('h2', record.russian, 'recipe__title');
  title.id = 'recipe-title';
  title.tabIndex = -1;
  const subtitle = element('p', record.name, 'recipe__subtitle');
  const group = groups.find(button => button.dataset.iba === record.ibaGroup);
  if (group) subtitle.append(element('span', ' · ' + group.textContent));
  if (record.abv) subtitle.append(element('span', ' · ' + record.abv + ' об.'));
  const ingredients = element('section', '', 'recipe__ingredients');
  const rows = element('dl');
  for (const part of record.ingredients) {
    const row = element('div');
    row.append(element('dt', part.name), element('dd', part.amount));
    rows.append(row);
  }
  ingredients.append(element('h3', 'Состав на одну порцию'), rows);
  const service = element('div', '', 'recipe__service');
  service.append(detail('Приготовление', record.method), detail('Посуда и подача', record.glass),
    detail('Украшение', record.garnish));
  const grid = element('div', '', 'recipe__grid');
  grid.append(ingredients, service);
  const attribution = element('p', '', 'recipe__source');
  attribution.append(element('span', 'Рецептура: ' + record.source + '. '));
  if (record.sourceUrl) {
    const link = element('a', 'Карточка IBA');
    link.href = record.sourceUrl;
    attribution.append(link);
  }
  recipe.replaceChildren(title, subtitle, grid);
  if (record.note) recipe.append(element('p', record.note, 'recipe__note'));
  if (record.story) {
    const story = detail('История для гостя', record.story);
    story.classList.add('recipe__story');
    recipe.append(story);
  }
  if (record.description) {
    const taste = detail('Вкус и описание для гостя', record.description);
    taste.classList.add('recipe__story');
    if (record.profile) taste.lastElementChild.before(element('p', record.profile, 'recipe__profile'));
    recipe.append(taste);
  }
  recipe.append(attribution);
  return title;
}

function route() {
  const id = location.hash.slice(1);
  const record = recipesById.get(id);
  if (!record) {
    catalog.hidden = false;
    card.hidden = true;
    document.title = catalogTitle;
    if (displayedId) {
      const current = list.querySelector(`a[href="#${displayedId}"]`);
      (current || input).focus({preventScroll: true});
      window.scrollTo(0, catalogPosition);
    }
    displayedId = null;
    return;
  }
  if (!displayedId) catalogPosition = window.scrollY;
  displayedId = record.id;
  const title = renderRecipe(record);
  catalog.hidden = true;
  card.hidden = false;
  document.title = record.russian + ' · Теория напитков';
  title.focus({preventScroll: true});
  card.scrollIntoView();
}

input.addEventListener('input', renderCatalog);
for (const button of filters) {
  button.addEventListener('click', () => {
    selectedGroup = button.dataset.iba;
    filters.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    renderCatalog();
  });
}
window.addEventListener('hashchange', route);
fetch(catalog.dataset.source).then(response => {
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}).then(data => {
  records = data.map(record => ({
    ...record, search: normalize([record.russian, record.name, ...record.aliases].join(' '))
  })).sort((a, b) => locale.compare(a.russian, b.russian));
  recipesById = new Map(records.map(record => [record.id, record]));
  renderCatalog();
  route();
}).catch(() => {
  error.hidden = false;
  count.textContent = '';
});
