const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/cocktails/cocktails.js', 'utf8');
const classics = require('../web/data/cocktails.json');

// Exercise the catalog's event handlers without a browser or a network request.
function catalog(data, initialQuery = '') {
  function node() {
    return {
      value: '', dataset: {}, children: [],
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(event, handler) { this[event] = handler; },
      setAttribute(key, value) { this[key] = value; },
      focus() {}, scrollIntoView() {}, classList: {add() {}}
    };
  }
  const elements = {};
  const querySelector = key => elements[key] ??= node();
  const field = name => querySelector('#cocktail-' + name);
  const groups = data[0].ibaGroup ? ['all', 'unforgettables', 'contemporary', 'new-era'] : [];
  const buttons = groups.map(iba => ({...node(), dataset: {iba}}));
  querySelector('#catalog').querySelectorAll = () => buttons;
  const window = {...node(), scrollTo() {}};
  const location = {hash: ''};
  const ready = vm.runInNewContext(source, {
    document: {querySelector, createElement: node},
    window, location,
    fetch: async () => ({ok: true, json: () => data})
  });
  function search(query) {
    field('search').value = query;
    field('search').input();
  }
  function select(name, value) {
    field(name).value = value;
    field(name).change();
  }
  function links(parent = field('list')) {
    return parent.href ? [parent.href] : parent.children.flatMap(links);
  }
  function navigate(hash) {
    location.hash = hash;
    window.hashchange();
  }
  field('list').querySelector = () => null;
  search(initialQuery);
  return ready.then(() => ({field, search, select, links, buttons, navigate}));
}

test('query during loading, aliases, accents, partial terms, notes and glass', async () => {
  const {search, links} = await catalog(classics, 'колад PIÑA');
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
  const sample = {
    id: 'sample', russian: 'Образец', name: 'Sample', aliases: [],
    ingredients: [{name: 'Настойка', aliases: ['Перцовка']}],
    bases: ['Водка'], tastes: ['Пряный'], tastingNotes: ['Медовый'],
    description: 'Цветочный аромат'
  };
  const {search, select, links, field} = await catalog([sample]);
  assert.deepEqual(field('base').children.map(option => option.textContent), ['Водка']);
  select('taste', 'Пряный');
  search('водка медовый перцовка цветочный');
  assert.deepEqual(links(), ['#sample']);
  search('пряный неттакогослова');
  assert.deepEqual(links(), []);
});
