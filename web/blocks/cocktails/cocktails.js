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
const emptyMessage = empty.textContent;
const catalog = document.querySelector('#catalog');
const card = document.querySelector('#cocktail-card');
const recipe = document.querySelector('#recipe');
const error = document.querySelector('#cocktail-error');
const filters = [...catalog.querySelectorAll('[data-iba], [data-menu]')];
const groupKey = button => button.dataset.iba || button.dataset.menu;
const groups = filters.filter(button => groupKey(button) !== 'all');
const kind = filters.some(button => button.dataset.iba) ? 'classic' : 'signature';
const stateKey = 'catalog:' + kind;
const defaults = {query: '', group: 'all', base: '', taste: '', favorites: false, scroll: 0};
const state = {...defaults, ...Bar.read(stateKey, {})};
if (!groups.some(button => groupKey(button) === state.group)) state.group = 'all';
const locale = new Intl.Collator('ru');
const catalogTitle = document.title;
let records = [];
let recipesById = new Map();
let displayedId = null;
let restoreVolume = null;

function selectedServing(record) {
  return record.pitcher && record.hit?.row === record.search.pitcher ? record.pitcher : record;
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
    const serving = selectedServing(record);
    const sizes = record.pitcher ? record.volume + ' / ' + record.pitcher.volume : record.volume;
    const subtitle = element('span', (sizes || record.name) + ' · ', 'cocktails__subtitle');
    subtitle.append(element('span', 'Основа: ', 'page__sr'), element('span', record.bases[0]));
    link.append(element('strong', record.russian), subtitle);
    const notes = record.tastingNotes || record.highlights;
    if (notes) link.append(element('span', notes.join(' · '), 'cocktails__notes'));
    if (kind === 'signature') {
      const ingredients = serving.ingredients.map(part => part.name.replace(' «', '\u00a0«')).join('\u00a0· ');
      const prefix = record.pitcher ? serving.volume + ' — ' : '';
      link.append(element('span', prefix + ingredients, 'cocktails__ingredients'));
    }
    Search.showReason(link, record.hit);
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
    button.setAttribute('aria-pressed', String(groupKey(button) === state.group));
  }
  const choices = [state.base, state.taste].filter(Boolean);
  active.textContent = choices.length ? ' · ' + choices.join(' · ') : '';
  reset.hidden = !state.query && state.group === 'all' && !choices.length && !state.favorites;
  if (!records.length) return;
  const selection = state.group === 'all' ? records : records.filter(r => r.group === state.group);
  const query = Search.query(state.query);
  const excluded = query.excluded;
  empty.textContent = excluded ? Search.exclusionWarning : emptyMessage;
  const hits = selection.filter(record => {
    if (excluded || (state.base && !record.bases.includes(state.base)) ||
        (state.taste && !record.tastes.includes(state.taste)) ||
        (state.favorites && !Bar.isFavorite(record.key))) return false;
    record.hit = Search.result(record.search, query);
    return record.hit;
  });
  count.textContent = `${hits.length} из ${selection.length}`;
  empty.hidden = hits.length !== 0;
  if (!groups.length) {
    list.replaceChildren(recipeGrid(hits));
    return;
  }
  list.replaceChildren();
  for (const button of groups) {
    const matches = hits.filter(record => record.group === groupKey(button));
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

function reviewNotes(reviews) {
  const notes = element('div', '', 'recipe__reviews');
  for (const review of reviews) {
    const line = recipeText('p', review.name, review.preparationId);
    const label = review.blockCalculation ? 'Пересчёт заготовки недоступен'
      : review.measure ? 'Нужен замер выхода' : 'Требует сверки';
    line.prepend(element('strong', label + ' · '));
    line.append(' — ' + review.note);
    notes.append(line);
  }
  return notes;
}

function servingGrid(record, serving) {
  const ingredients = element('section', '', 'recipe__ingredients');
  const rows = element('dl');
  for (const part of serving.ingredients) {
    const row = element('div');
    const name = recipeText('dt', part.name, part.preparationId);
    row.append(name, element('dd', part.amount));
    rows.append(row);
  }
  ingredients.append(element('h3', serving.volume ? 'Состав на ' + serving.volume : 'Состав на одну порцию'), rows);
  const service = element('div', '', 'recipe__service');
  if (serving.allergenNotice) {
    service.append(Bar.allergens(serving.allergenNotice, serving.allergenStatus));
  }
  if (record.method) service.append(detail('Приготовление', record.method));
  if (serving.glass) service.append(detail('Посуда и подача', serving.glass));
  if (record.garnish) service.append(detail('Украшение', record.garnish, record.garnishPreparationId));
  if (record.note && !record.method) service.append(detail('Приготовление', record.note));
  const grid = element('div', '', 'recipe__grid');
  if (record.photo) {
    const photo = element('img', '', 'recipe__photo');
    photo.alt = kind === 'classic'
      ? 'Подача коктейля «' + record.russian + '» по версии IBA'
      : record.russian + ' — подача в HP Perfomance Bar';
    photo.decoding = 'async';
    photo.src = '../' + record.photo;
    if (kind === 'signature') {
      const figure = element('figure', '', 'recipe__presentation');
      figure.append(photo);
      if (serving === record.pitcher) {
        figure.append(element('figcaption', 'На фото — банка ' + record.volume));
      }
      grid.append(figure);
    } else {
      grid.append(photo);
    }
    Bar.zoom(photo);
  }
  grid.append(ingredients, service);
  return grid;
}

function servingOptions(record, container) {
  const sizes = element('div', '', 'catalog-filters');
  sizes.setAttribute('role', 'group');
  sizes.setAttribute('aria-label', 'Объём лимонада');
  const options = [record, record.pitcher];
  function show(option, push = false) {
    const url = new URL(location.href);
    url.searchParams.set('volume', Search.volumeMl(option));
    const state = {...history.state, drinkId: record.id};
    if (push) history.pushState(state, '', url);
    else history.replaceState(state, '', url);
    options.forEach((serving, i) => sizes.children[i].setAttribute('aria-pressed', String(serving === option)));
    container.replaceChildren(reviewNotes(option.reviews || []), servingGrid(record, option));
  }
  for (const option of options) {
    const button = element('button', option.glass + ' · ' + option.volume, 'catalog-filters__button');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') !== 'true') show(option, true);
    });
    sizes.append(button);
  }
  restoreVolume = () => {
    const volumes = new URL(location.href).searchParams.getAll('volume');
    const option = volumes.length ? options.find(item => Search.volumeMl(item) === volumes[0]) : selectedServing(record);
    if (!option || volumes.length > 1) {
      for (const button of sizes.children) button.setAttribute('aria-pressed', 'false');
      container.replaceChildren(element('p', 'Нет такой порции. Выбери объём выше.', 'missing-link'));
      history.replaceState({...history.state, drinkId: record.id}, '', location.href);
      return;
    }
    show(option);
  };
  restoreVolume();
  return sizes;
}

function renderRecipe(record) {
  const title = element('h2', record.russian, 'recipe__title');
  title.id = 'recipe-title';
  title.tabIndex = -1;
  const heading = element('div', '', 'cocktails__title');
  heading.append(title, Bar.favoriteButton(record.key, record.russian, renderCatalog));
  const subtitle = element('p', record.volume ? record.bases[0] : record.name, 'recipe__subtitle');
  const group = groups.find(button => groupKey(button) === record.group);
  if (group && record.ibaGroup) subtitle.append(element('span', ' · ' + group.textContent));
  if (record.abv) subtitle.append(element('span', ' · ' + record.abv + ' об.'));
  recipe.replaceChildren(heading, subtitle);
  if (record.pitcher) {
    const serving = element('div');
    recipe.append(servingOptions(record, serving), serving);
  } else {
    if (record.reviews) recipe.append(reviewNotes(record.reviews));
    recipe.append(servingGrid(record, record));
  }
  const attribution = element('p', '', 'recipe__source');
  attribution.append(element('span', 'Рецептура: ' + record.source + '. '));
  if (record.sourceUrl) {
    const link = element('a', record.photo ? 'Фото и карточка IBA' : 'Карточка IBA');
    link.href = record.sourceUrl;
    attribution.append(link);
  }
  if (record.note && record.method && !record.reviews?.some(review => review.note === record.note)) {
    recipe.append(element('p', record.note, 'recipe__note'));
  }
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
  const related = element('div');
  recipe.append(related, attribution);
  Bar.related(record.key, related);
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
  restoreVolume = null;
  const warning = document.querySelector('.missing-link');
  warning.hidden = Boolean(record) || !id || id === 'catalog' || id === 'main';
  // Hash links inherit the query. Only an explicit link or history entry owns its size.
  if (kind === 'signature' && (!record?.pitcher || (!initial && history.state?.drinkId !== id))) {
    const url = new URL(location.href);
    if (url.searchParams.has('volume')) {
      url.searchParams.delete('volume');
      history.replaceState(history.state, '', url);
    }
  }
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
    if (!warning.hidden) warning.scrollIntoView({block: 'center'});
    return;
  }
  if (!initial) rememberPosition();
  displayedId = record.id;
  const title = renderRecipe(record);
  catalog.hidden = true;
  card.hidden = false;
  document.title = record.russian + ' · ' + catalogTitle;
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
window.addEventListener('favoriteschange', () => { if (favorites.checked) renderCatalog(); });
favorites.addEventListener('change', () => update({favorites: favorites.checked}));
for (const button of filters) {
  button.addEventListener('click', () => update({group: groupKey(button)}));
}
reset.addEventListener('click', () => {
  input.value = '';
  base.value = '';
  taste.value = '';
  favorites.checked = false;
  update(defaults);
  input.focus();
});
document.querySelector('.directory').addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href*="?volume="]');
  if (!link || link.origin !== location.origin || link.pathname !== location.pathname || link.href === location.href) return;
  // The browser treats a link with the same query as a bare hash change.
  event.preventDefault();
  history.pushState({drinkId: link.hash.slice(1)}, '', link.href);
  route();
});
window.addEventListener('hashchange', () => {
  if (location.hash.slice(1) !== displayedId) route();
});
window.addEventListener('popstate', () => {
  // Back can change both query and fragment without dispatching hashchange.
  if (displayedId === location.hash.slice(1)) restoreVolume?.();
  else route();
});
window.addEventListener('pagehide', rememberPosition);
renderCatalog();
Bar.load(catalog.dataset.source).then(data => {
  records = data.map(record => {
    const key = kind + ':' + record.id;
    const title = record.russian + ' / ' + record.name;
    return {
      ...record, key, group: record.ibaGroup || record.menuGroup,
      search: Search.recipeIndex(key, title, record)
    };
  }).sort((a, b) => locale.compare(a.russian, b.russian));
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
}).finally(() => list.setAttribute('aria-busy', 'false'));
