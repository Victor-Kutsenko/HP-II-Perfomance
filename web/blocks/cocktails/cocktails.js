const input = document.querySelector('#cocktail-search');
const base = document.querySelector('#cocktail-base');
const taste = document.querySelector('#cocktail-taste');
const favorites = document.querySelector('#cocktail-favorites');
const options = document.querySelector('#cocktail-filters');
const active = document.querySelector('#cocktail-active');
const reset = document.querySelector('#cocktail-reset');
const list = document.querySelector('#cocktail-list');
const count = document.querySelector('#cocktail-count');
const empty = document.querySelector('#cocktail-empty');
const catalog = document.querySelector('#catalog');
const card = document.querySelector('#cocktail-card');
const recipe = document.querySelector('#recipe');
const error = document.querySelector('#cocktail-error');
const filters = [...catalog.querySelectorAll('[data-iba]')];
const groups = filters.filter(button => button.dataset.iba !== 'all');
const kind = groups.length ? 'classic' : 'signature';
const stateKey = 'catalog:' + kind;
const defaults = {query: '', group: 'all', base: '', taste: '', favorites: false, scroll: 0};
const state = {...defaults, ...Bar.read(stateKey, {})};
if (!groups.some(button => button.dataset.iba === state.group)) state.group = 'all';
const locale = new Intl.Collator('ru');
const catalogTitle = document.title;
let records = [];
let recipesById = new Map();
let displayedId = null;

function searchText(record) {
  return Bar.searchIndex([
    record.russian, record.name, ...record.aliases,
    ...record.ingredients.flatMap(part => [part.name, ...(part.aliases || [])]),
    record.glass, record.garnish, record.note, record.description, record.profile,
    ...(record.highlights || []), ...(record.tastingNotes || []),
    ...record.bases, ...record.tastes
  ].filter(Boolean));
}

function populateOptions(select, values) {
  for (const value of [...values].sort(locale.compare)) {
    select.append(element('option', value));
  }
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
    link.dataset.base = record.bases[0];
    const subtitle = element('span', record.name + ' · ', 'cocktails__subtitle');
    subtitle.append(element('span', 'Основа: ', 'page__sr'), element('span', record.bases[0]));
    link.append(element('strong', record.russian), subtitle);
    const notes = record.tastingNotes || record.highlights;
    if (notes) link.append(element('span', notes.join(' · '), 'cocktails__notes'));
    if (!groups.length) {
      const ingredients = record.ingredients.map(part => part.name.replace(' «', '\u00a0«')).join('\u00a0· ');
      link.append(element('span', ingredients, 'cocktails__ingredients'));
    }
    item.append(link, Bar.favoriteButton(record.key, record.russian, saved => {
      if (!saved && favorites.checked) {
        renderCatalog();
        favorites.focus({preventScroll: true});
      }
    }));
    grid.append(item);
  }
  return grid;
}

function renderCatalog() {
  for (const button of filters) {
    button.setAttribute('aria-pressed', String(button.dataset.iba === state.group));
  }
  const choices = [state.base, state.taste].filter(Boolean);
  active.textContent = choices.length ? ' · ' + choices.join(' · ') : '';
  reset.hidden = !state.query && state.group === 'all' && !choices.length && !state.favorites;
  if (!records.length) return;
  const selection = state.group === 'all' ? records : records.filter(r => r.ibaGroup === state.group);
  const hits = selection.filter(record =>
    (!state.base || record.bases.includes(state.base)) &&
    (!state.taste || record.tastes.includes(state.taste)) &&
    (!state.favorites || Bar.isFavorite(record.key)) &&
    Bar.matches(record.search, state.query)
  );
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

function recipeText(tag, value, preparationId) {
  const text = element(tag, value);
  if (preparationId) {
    const link = element('a', value);
    link.href = '../tools/preparations/#' + preparationId;
    text.replaceChildren(link);
  }
  return text;
}

function detail(label, value, preparationId) {
  const section = element('section', '', 'recipe__detail');
  section.append(element('h3', label), recipeText('p', value, preparationId));
  return section;
}

function renderRecipe(record) {
  const title = element('h2', record.russian, 'recipe__title');
  title.id = 'recipe-title';
  title.tabIndex = -1;
  const heading = element('div', '', 'cocktails__title');
  heading.append(title, Bar.favoriteButton(record.key, record.russian, renderCatalog));
  const subtitle = element('p', record.name, 'recipe__subtitle');
  const group = groups.find(button => button.dataset.iba === record.ibaGroup);
  if (group) subtitle.append(element('span', ' · ' + group.textContent));
  if (record.abv) subtitle.append(element('span', ' · ' + record.abv + ' об.'));
  const ingredients = element('section', '', 'recipe__ingredients');
  const rows = element('dl');
  for (const part of record.ingredients) {
    const row = element('div');
    const name = recipeText('dt', part.name, part.preparationId);
    row.append(name, element('dd', part.amount));
    rows.append(row);
  }
  ingredients.append(element('h3', 'Состав на одну порцию'), rows);
  const service = element('div', '', 'recipe__service');
  service.append(detail('Приготовление', record.method), detail('Посуда и подача', record.glass),
    detail('Украшение', record.garnish, record.garnishPreparationId));
  const grid = element('div', '', 'recipe__grid');
  grid.append(ingredients, service);
  const attribution = element('p', '', 'recipe__source');
  attribution.append(element('span', 'Рецептура: ' + record.source + '. '));
  if (record.sourceUrl) {
    const link = element('a', 'Карточка IBA');
    link.href = record.sourceUrl;
    attribution.append(link);
  }
  recipe.replaceChildren(heading, subtitle, grid);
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

function rememberPosition() {
  // A recipe or loading screen has a different scroll position from the results.
  if (!records.length || displayedId) return;
  state.scroll = window.scrollY;
  Bar.save(stateKey, state);
}

function route(initial = false) {
  if (!records.length) return;
  const id = location.hash.slice(1);
  const record = recipesById.get(id);
  if (!record) {
    catalog.hidden = false;
    card.hidden = true;
    document.title = catalogTitle;
    if (displayedId) {
      const current = list.querySelector(`a[href="#${displayedId}"]`);
      (current || input).focus({preventScroll: true});
    }
    if (displayedId || (initial && state.scroll && (!id || id === 'catalog'))) {
      window.scrollTo(0, state.scroll);
    }
    displayedId = null;
    return;
  }
  if (!initial) rememberPosition();
  displayedId = record.id;
  Bar.visit(record.key, record.russian);
  const title = renderRecipe(record);
  catalog.hidden = true;
  card.hidden = false;
  document.title = record.russian + ' · Теория напитков';
  title.focus({preventScroll: true});
  card.scrollIntoView();
}

function update(changes) {
  Object.assign(state, changes, {scroll: 0});
  Bar.save(stateKey, state);
  renderCatalog();
}

history.scrollRestoration = 'manual';
input.value = state.query;
favorites.checked = state.favorites;
options.open = Boolean(state.open);
options.addEventListener('toggle', () => {
  state.open = options.open;
  Bar.save(stateKey, state);
});
input.addEventListener('input', () => update({query: input.value}));
base.addEventListener('change', () => update({base: base.value}));
taste.addEventListener('change', () => update({taste: taste.value}));
favorites.addEventListener('change', () => update({favorites: favorites.checked}));
for (const button of filters) {
  button.addEventListener('click', () => update({group: button.dataset.iba}));
}
reset.addEventListener('click', () => {
  input.value = '';
  base.value = '';
  taste.value = '';
  favorites.checked = false;
  update(defaults);
  input.focus();
});
window.addEventListener('hashchange', () => route());
window.addEventListener('pagehide', rememberPosition);
renderCatalog();
Bar.load(catalog.dataset.source).then(data => {
  records = data.map(record => ({
    ...record, key: kind + ':' + record.id, search: searchText(record)
  })).sort((a, b) => locale.compare(a.russian, b.russian));
  recipesById = new Map(records.map(record => [record.id, record]));
  const bases = new Set(records.flatMap(record => record.bases));
  const tastes = new Set(records.flatMap(record => record.tastes));
  populateOptions(base, bases);
  populateOptions(taste, tastes);
  // Restore only choices still valid after any input or reset during loading.
  if (!bases.has(state.base)) state.base = '';
  if (!tastes.has(state.taste)) state.taste = '';
  base.value = state.base;
  taste.value = state.taste;
  renderCatalog();
  route(true);
}).catch(() => {
  error.hidden = false;
  count.textContent = '';
});
