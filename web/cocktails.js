const input = document.querySelector('#cocktail-search');
const list = document.querySelector('#cocktail-list');
const count = document.querySelector('#cocktail-count');
const empty = document.querySelector('#cocktail-empty');
const catalog = document.querySelector('#catalog');
const card = document.querySelector('#cocktail-card');
const recipe = document.querySelector('#recipe');
const error = document.querySelector('#cocktail-error');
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

function renderCatalog() {
  const tokens = normalize(input.value).split(/\s+/).filter(Boolean);
  const hits = records.filter(record => tokens.every(token => record.search.includes(token)));
  count.textContent = `${hits.length} из ${records.length}`;
  empty.hidden = hits.length !== 0;
  list.replaceChildren(...hits.map(record => {
    const item = element('li');
    const link = element('a', '', 'cocktail-link');
    link.href = '#' + record.id;
    link.append(element('strong', record.russian), element('span', record.name));
    item.append(link);
    return item;
  }));
}

function detail(label, value) {
  const section = element('section', '', 'recipe-detail');
  section.append(element('h3', label), element('p', value));
  return section;
}

function renderRecipe(record) {
  const title = element('h2', record.russian, 'recipe-title');
  title.id = 'recipe-title';
  title.tabIndex = -1;
  const subtitle = element('p', record.name, 'recipe-subtitle');
  if (record.abv) subtitle.append(element('span', ' · ' + record.abv + ' об.'));
  const ingredients = element('section', '', 'ingredients');
  const rows = element('dl');
  for (const part of record.ingredients) {
    const row = element('div');
    row.append(element('dt', part.name), element('dd', part.amount));
    rows.append(row);
  }
  ingredients.append(element('h3', 'Состав на одну порцию'), rows);
  const service = element('div', '', 'recipe-service');
  service.append(detail('Приготовление', record.method), detail('Посуда и подача', record.glass),
    detail('Украшение', record.garnish));
  const grid = element('div', '', 'recipe-grid');
  grid.append(ingredients, service);
  const attribution = element('p', '', 'recipe-source');
  attribution.append(element('span', 'Рецептура: ' + record.source + '. '));
  if (record.sourceUrl) {
    const link = element('a', 'Карточка IBA');
    link.href = record.sourceUrl;
    attribution.append(link);
  }
  recipe.replaceChildren(title, subtitle, grid);
  if (record.note) recipe.append(element('p', record.note, 'recipe-note'));
  if (record.story) {
    const story = detail('История для гостя', record.story);
    story.classList.add('recipe-story');
    recipe.append(story);
  }
  if (record.description) {
    const taste = detail('Вкус и описание для гостя', record.description);
    taste.classList.add('recipe-story');
    if (record.profile) taste.lastElementChild.before(element('p', record.profile, 'recipe-profile'));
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
window.addEventListener('hashchange', route);
fetch(catalog.dataset.source || '/cocktails.json').then(response => {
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
