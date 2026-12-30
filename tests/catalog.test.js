const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const barSource = fs.readFileSync(__dirname + '/../web/blocks/bar/bar.js', 'utf8');
const source = fs.readFileSync(__dirname + '/../web/blocks/cocktails/cocktails.js', 'utf8');
const classics = require('../_site/cocktails.json');

const sample = {
  id: 'sample', russian: 'Образец', name: 'Sample', aliases: [],
  ingredients: [{name: 'Настойка', aliases: ['Перцовка'], preparationId: 'pepper', amount: '40 мл'},
    {name: 'Сок', amount: '20 мл'}],
  garnish: 'Вишнёвый коин', garnishPreparationId: 'coin',
  bases: ['Водка'], tastes: ['Пряный'], tastingNotes: ['Медовый'],
  description: 'Цветочный аромат'
};

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { values.set(key, String(value)); }
  };
}

function find(parent, predicate) {
  if (predicate(parent)) return parent;
  for (const child of parent.children || []) {
    const found = find(child, predicate);
    if (found) return found;
  }
}

// Exercise the catalog's event handlers without a browser or a network request.
function catalog(data, {session = storage(), local = storage(), hash = '', searchParams = '', duringLoad} = {}) {
  function node() {
    return {
      value: '', checked: false, dataset: {}, children: [],
      append(...items) { this.children.push(...items); },
      prepend(...items) { this.children.unshift(...items); },
      getAttribute(key) { return this[key]; },
      replaceChildren(...items) { this.children = items; },
      addEventListener(event, handler) {
        this[event] = () => handler({preventDefault() {}, stopPropagation() {}});
      },
      setAttribute(key, value) { this[key] = value; },
      focus() {}, scrollIntoView() {}, classList: {add() {}}
    };
  }
  const elements = {};
  const querySelector = key => elements[key] ??= node();
  const field = name => querySelector('#cocktail-' + name);
  const groups = data[0]?.ibaGroup ? ['all', 'unforgettables', 'contemporary', 'new-era'] : [];
  const buttons = groups.map(iba => ({...node(), dataset: {iba}}));
  querySelector('#catalog').querySelectorAll = () => buttons;
  const location = new URL('https://example.test/catalog/' + searchParams + hash);
  const history = {
    replaceState(state, title, url) { this.state = state; location.href = url; },
    pushState(state, title, url) { this.previous = location.href; this.replaceState(state, title, url); }
  };
  const window = vm.createContext({
    ...node(), document: {querySelector, querySelectorAll: () => [], createElement: node},
    URL, location, history, sessionStorage: session, localStorage: local,
    scrollY: 0, scrollTo(x, y) { this.scrollY = y; },
    fetch: async () => ({ok: true, json: () => data})
  });
  window.window = window;
  vm.runInContext(fs.readFileSync(__dirname + '/../web/blocks/search/search.js', 'utf8'), window);
  const bar = vm.runInContext(barSource + '\nBar', window);
  bar.related = (key, container) => { container.dataset.related = key; };
  bar.zoom = photo => { photo.zoom = true; };
  const ready = vm.runInContext(source, window);
  function search(query) {
    field('search').value = query;
    field('search').input();
  }
  function select(name, value) {
    field(name).value = value;
    field(name).change();
  }
  function links(parent = field('list')) {
    return parent.href ? [parent.href] : (parent.children || []).flatMap(links);
  }
  function navigate(hash) {
    location.hash = hash;
    history.state = null;
    window.hashchange();
  }
  field('list').querySelector = () => null;
  const page = {field, search, select, links, buttons, navigate, window, bar, recipe: querySelector('#recipe')};
  if (duringLoad) duringLoad(page);
  return ready.then(() => page);
}

test('recipe warnings link to the source, without duplicating a garnish note', async () => {
  const review = {preparationId: 'coin', name: 'Коин', note: 'Сверь массу.', blockCalculation: true};
  const drink = {...sample, method: 'Смешай.', note: review.note, reviews: [review]};
  const {recipe, links} = await catalog([drink], {hash: '#sample'});
  const warnings = find(recipe, node => node.className === 'recipe__reviews');
  assert.deepEqual(links(warnings), ['../tools/preparations/#coin']);
  assert.ok(find(warnings, node => /Пересчёт заготовки недоступен/.test(node.textContent)));
  assert.ok(find(warnings, node => String(node).includes('Сверь массу.')));
  assert.equal(find(recipe, node => node.className === 'recipe__note'), undefined);
  assert.ok(find(recipe, node => node.dataset?.related === 'signature:sample'));
});

test('classic photos enable zoom and related links use the classic id', async () => {
  const drink = {...classics[0], photo: 'sample.webp'};
  const {recipe} = await catalog([drink], {hash: '#' + drink.id});
  assert.ok(find(recipe, node => node.zoom && node.src === '../sample.webp'));
  assert.ok(find(recipe, node => node.dataset?.related === 'classic:' + drink.id));
});

test('lemonade size supports direct links, history and an independent next recipe', async () => {
  const drink = {...sample, volume: '350 мл', glass: 'Банка', pitcher: {
    volume: '1 л', glass: 'Графин', ingredients: [{name: 'Сок', amount: '60 мл'}]
  }};
  const data = [drink, {...drink, id: 'other'}];
  const {window, recipe, navigate} = await catalog(data, {hash: '#sample', searchParams: '?from=bar&volume=1000'});
  const selected = () => find(recipe, node => node['aria-pressed'] === 'true');
  assert.equal(selected().textContent, 'Графин · 1 л');
  find(recipe, node => node.textContent === 'Банка · 350 мл').click();
  assert.equal(window.location.search, '?from=bar&volume=350');
  assert.equal(selected().textContent, 'Банка · 350 мл');
  window.location.href = window.history.previous;
  window.popstate();
  assert.equal(selected().textContent, 'Графин · 1 л');
  navigate('#other');
  assert.equal(selected().textContent, 'Банка · 350 мл');
  navigate('#catalog');
  assert.equal(window.location.search, '?from=bar');
  window.location.href = window.history.previous;
  window.history.state = {drinkId: 'sample'};
  window.popstate();
  assert.equal(selected().textContent, 'Графин · 1 л');
});

test('query during loading, aliases, accents, partial terms, notes and glass', async () => {
  const {search, links} = await catalog(classics, {duringLoad: page => page.search('колад PIÑA')});
  assert.deepEqual(links(), ['#pina-colada']);
  search('DARK-and-Stormy хайбол');
  assert.deepEqual(links(), ['#dark-n-stormy']);
  search('казино РОКС дэша');
  assert.deepEqual(links(), ['#casino']);
  search('ром');
  assert.ok(links().includes('#mojito'));
  assert.ok(!links().includes('#ve-n-to'));
});

test('IBA, base, taste and search intersect, then reset together', async () => {
  const {field, search, select, links, buttons, navigate} = await catalog(classics);
  buttons[2].click();
  select('base', 'Водка');
  select('taste', 'Сухой');
  search('джин Лилле');
  assert.deepEqual(links(), ['#vesper']);
  navigate('#vesper');
  assert.equal(field('card').hidden, false);
  navigate('#catalog');
  assert.equal(field('card').hidden, true);
  assert.equal(field('base').value, 'Водка');
  assert.equal(field('taste').value, 'Сухой');
  assert.equal(field('search').value, 'джин Лилле');
  assert.equal(buttons[2]['aria-pressed'], 'true');
  select('base', 'Джин');
  assert.deepEqual(links(), ['#vesper']);
  buttons[1].click();
  assert.equal(field('empty').hidden, false);
  assert.equal(field('count').textContent, '0 из 34');
  assert.equal(field('reset').hidden, false);
  field('reset').click();
  assert.equal(links().length, classics.length);
  assert.equal(buttons[0]['aria-pressed'], 'true');
  assert.equal(field('empty').hidden, true);
  assert.equal(field('reset').hidden, true);
  assert.equal(field('active').textContent, '');
});

test('catalog without IBA searches preparation aliases, tasting notes and base', async () => {
  const {search, select, links, field} = await catalog([sample]);
  assert.deepEqual(field('base').children.map(option => option.textContent), ['Водка']);
  select('taste', 'Пряный');
  search('водка медовый перцовка цветочный');
  assert.deepEqual(links(), ['#sample']);
  search('пряный неттакогослова');
  assert.deepEqual(links(), []);
});

test('catalog search recognizes English spirits and equivalent juice names', async () => {
  const {search, links} = await catalog(classics);
  search('mojito rum лаймовый сок');
  assert.deepEqual(links(), ['#mojito']);
  search('vesper vodka gin');
  assert.deepEqual(links(), ['#vesper']);
  search('whiskey sour сок лимона');
  assert.deepEqual(links(), ['#whiskey-sour', '#new-york-sour', '#trinidad-sour']);
});

test('empty payload shows the load error instead of a zero count', async () => {
  const {field} = await catalog([]);
  assert.equal(field('error').hidden, false);
  assert.equal(field('count').textContent, '');
});

test('direct recipe links leave recent lessons unchanged', async () => {
  const {bar} = await catalog([sample], {hash: '#sample'});
  assert.equal(bar.recent().length, 0);
});

test('each card identifies its primary base in text and retains its composition', async () => {
  const {field} = await catalog(classics);
  const vesper = find(field('list'), node => node.href === '#vesper');
  assert.equal(vesper.dataset.base, 'Джин');
  assert.ok(find(vesper, node => node.textContent === 'Джин'));
  const signature = await catalog([sample]);
  const drink = find(signature.field('list'), node => node.href === '#sample');
  assert.equal(drink.dataset.base, 'Водка');
  assert.ok(find(drink, node => /Настойка.*Сок/.test(node.textContent)));
});

test('recipe links to preparation cards for ingredients and garnish', async () => {
  const {links, recipe} = await catalog([sample], {hash: '#sample'});
  assert.deepEqual(links(recipe), ['../tools/preparations/#pepper', '../tools/preparations/#coin']);
});

test('reload and recipe deep links retain the independent catalog positions and filters', async () => {
  const session = storage();
  const first = await catalog(classics, {session});
  first.buttons[2].click();
  first.field('filters').open = true;
  first.field('filters').toggle();
  first.select('base', 'Водка');
  first.select('taste', 'Сухой');
  first.search('Лилле');
  first.window.scrollY = 705;
  first.navigate('#vesper');
  first.window.scrollY = 85;
  first.window.pagehide();

  const second = await catalog([sample], {session});
  assert.equal(second.field('search').value, '');
  second.search('перцовка');
  second.window.scrollY = 170;
  second.window.pagehide();

  const back = await catalog(classics, {session, hash: '#mojito'});
  assert.equal(back.field('card').hidden, false);
  back.navigate('#catalog');
  assert.equal(back.field('search').value, 'Лилле');
  assert.equal(back.field('filters').open, true);
  assert.equal(back.field('base').value, 'Водка');
  assert.equal(back.field('taste').value, 'Сухой');
  assert.equal(back.buttons[2]['aria-pressed'], 'true');
  assert.deepEqual(back.links(), ['#vesper']);
  assert.equal(back.window.scrollY, 705);

  const reload = await catalog([sample], {session});
  assert.equal(reload.field('search').value, 'перцовка');
  assert.equal(reload.window.scrollY, 170);
});

test('typing during reload retains other filters and reset clears even pending selections', async () => {
  const session = storage();
  const first = await catalog(classics, {session});
  first.select('base', 'Джин');
  first.search('vesper');
  first.window.scrollY = 320;
  first.window.pagehide();
  const edited = await catalog(classics, {session, duringLoad: page => page.search('casino')});
  assert.equal(edited.field('base').value, 'Джин');
  assert.deepEqual(edited.links(), ['#casino']);
  assert.equal(edited.window.scrollY, 0);
  const cleared = await catalog(classics, {session, duringLoad: page => page.field('reset').click()});
  assert.equal(cleared.links().length, classics.length);
  assert.equal((await catalog(classics, {session})).links().length, classics.length);
});

for (const [type, data, hash] of [['classic', classics, '#vesper'], ['signature', [sample], '#sample']]) {
  test(type + ' favorites are shared by list and recipe, filterable, and persist after reload', async () => {
    const local = storage();
    const session = storage();
    const first = await catalog(data, {local, session});
    const favorite = node => node.className === 'favorite';
    const item = find(first.field('list'), node => node.children.some(child => child.href === hash));
    const button = item.children.find(favorite);
    assert.ok(button);
    button.click();
    first.field('favorites').checked = true;
    first.field('favorites').change();
    assert.deepEqual(first.links(), [hash]);
    const back = await catalog(data, {local, session});
    assert.equal(back.field('favorites').checked, true);
    assert.deepEqual(back.links(), [hash]);
    back.navigate(hash);
    const saved = find(back.recipe, favorite);
    assert.equal(saved['aria-pressed'], 'true');
    saved.click();
    back.navigate('#catalog');
    assert.deepEqual(back.links(), []);
    assert.equal(back.field('empty').hidden, false);
    back.field('reset').click();
    assert.equal(back.field('favorites').checked, false);
    assert.equal(back.links().length, data.length);
  });
}
