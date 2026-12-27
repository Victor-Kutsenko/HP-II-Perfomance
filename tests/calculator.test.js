const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/calculator/calculator.js', 'utf8');
const { parse, scale, format, sum, totals, bindUnit, outsideRange, shortfall } =
  vm.runInNewContext(source + '\ncalculator');

test('batch ranges use inclusive limits and exact decimals in either unit', () => {
  for (const [min, max] of [[100, 5000], [50, 10000]]) {
    for (const unit of ['1', '1000']) {
      assert.equal(outsideRange(min / unit, unit, min, max), false);
      assert.equal(outsideRange(max / unit, unit, min, max), false);
      assert.equal(outsideRange((min - 1) / unit, unit, min, max), true);
      assert.equal(outsideRange((max + 1) / unit, unit, min, max), true);
    }
  }
  assert.equal(outsideRange('0.09999999999999999999', '1000', 100, 5000), true);
  assert.equal(outsideRange('10.00000000000000000001', '1000', 50, 10000), true);
});

test('premix shortfall compares exact millilitres with displayed amounts, excluding upper bounds', () => {
  function difference(target, unit) {
    return shortfall(target, unit, [4, 5].map(q => scale(q, target, 9, unit)));
  }
  assert.equal(difference('750', '1'), '0,1');
  assert.equal(difference('0.75', '1000'), '0,1');
  assert.equal(difference('0.90000000000000000001', '1000'), '0,00000000000000001');
  assert.equal(difference('900', '1'), '0');
  assert.equal(difference('0.2', '1'), null);
});

test('totals use displayed doses, separate units and retain small-dose upper bounds', () => {
  assert.equal(totals([scale(5, 750, 9), scale(4, 750, 9)]), '749,9 мл');
  assert.equal(totals([scale(1, 0.1, 1), scale(2, 0.1, 1)]), '0,3 мл');
  assert.equal(totals([scale(1, '0.01', 1), scale(1, 1, 1)]), '< 1,1 мл');
  assert.equal(totals([scale(5, 1, 1), scale(3.75, 1, 2, 1, 'г'), scale(2, 1, 2, 1, 'г'),
    scale(1, 1, 2, 1, 'капли'), scale(1, 1, 3, 1, 'капель')]), '5 мл · 2,87 г · 5/6 кап.');
});

test('switching ml/l or g/kg converts once and preserves every decimal digit', () => {
  const input = { value: '600' };
  const unit = new EventTarget();
  unit.value = '1';
  bindUnit(input, unit);
  function change(value) {
    unit.value = value;
    unit.dispatchEvent(new Event('input'));
    unit.dispatchEvent(new Event('change'));
    return input.value;
  }
  assert.equal(change('1000'), '0,6');
  assert.equal(change('1'), '600');
  input.value = '1 001,290000000000000001';
  assert.equal(change('1000'), '1,001290000000000000001');
  assert.equal(change('1'), '1001,290000000000000001');
  input.value = '';
  assert.equal(change('1000'), '');
  input.value = '0.29';
  assert.equal(change('1'), '290');
  input.value = '1,,2';
  assert.equal(change('1000'), '1,,2');
  input.value = '9007199254740991';
  assert.equal(change('1'), '9007199254740991');
  assert.equal(unit.value, '1000');
});

test('premix reload keeps the selected cocktail after reordering and recalculates all components', async () => {
  const mixes = [
    { cocktailId: 'apple', name: 'Яблоко', ingredients: [{ ml: 100, name: 'Сок' }] },
    { cocktailId: 'pear', name: 'Груша',
      reviews: [{preparationId: 'juice', name: 'Сок', note: 'Проверь состав.'}], ingredients: [
      { ml: 1, name: 'Сок' }, { ml: 2, name: 'Сироп' }, { ml: 3, name: 'Вода' }
    ] },
    { cocktailId: 'plum', name: 'Слива', ingredients: [{ ml: 200, name: 'Сок' }] }
  ];
  const state = new Map();
  const bar = fs.readFileSync(__dirname + '/../web/blocks/bar/bar.js', 'utf8');
  const script = fs.readFileSync(__dirname + '/../web/blocks/premixes/premixes.js', 'utf8');
  async function load(hash = '') {
    function element() {
      return Object.assign(new EventTarget(), {
        children: [], dataset: {}, setAttribute() {},
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = items; this.value = items[0]?.value; }
      });
    }
    const fields = {};
    const querySelector = key => fields[key] ??= element();
    const field = key => querySelector('#premix-' + key);
    field('volume').value = '600';
    field('unit').value = '1';
    field('unit').selectedOptions = [{textContent: 'мл'}];
    Object.defineProperty(field('recipe'), 'selectedOptions', {
      get() { return this.children.filter(option => option.value === this.value); }
    });
    const location = {hash};
    const window = new EventTarget();
    const history = {
      replaceState(state) { this.state = state; },
      pushState(state, title, fragment) { this.state = state; location.hash = fragment; }
    };
    const context = vm.createContext({
      location, window, history,
      document: {querySelector, createElement: element, createDocumentFragment: element},
      fetch: async () => ({ok: true, json: async () => mixes}),
      sessionStorage: {getItem: key => state.get(key) ?? null, setItem: (key, value) => state.set(key, value)}
    });
    await vm.runInContext([source, bar, 'Bar.related = () => {};', script].join('\n'), context);
    const barApi = vm.runInContext('Bar', context);
    assert.equal(field('status').textContent, '');
    assert.equal(barApi.recent()[0].key, 'premix:' + field('recipe').value);
    Object.assign(field, {location, window});
    return field;
  }
  const first = await load();
  first('recipe').value = first('recipe').children[1].value;
  first('recipe').dispatchEvent(new Event('change'));
  assert.equal(first.location.hash, '#pear');
  assert.equal(first('reviews').children[0].children[1].href, '../preparations/#juice');
  first('volume').value = '750';
  first('volume').dispatchEvent(new Event('input'));
  first('unit').value = '1000';
  first('unit').dispatchEvent(new Event('change'));
  mixes.unshift(mixes.pop());
  const restored = await load();
  assert.equal(restored('volume').value, '0,75');
  assert.equal(restored('unit').value, '1000');
  assert.equal(restored('recipe').value, restored('recipe').children[2].value);
  const rows = restored('ingredients').children[0].children;
  assert.deepEqual(rows.map(row => row.children[1].textContent), ['125 мл', '250 мл', '375 мл']);
  const linked = await load('#apple');
  assert.equal(linked('recipe').value, 'apple');
  assert.equal(linked('reviews').children.length, 0);
  linked.location.hash = '#pear';
  linked.window.dispatchEvent(new Event('hashchange'));
  assert.equal(linked('recipe').value, 'pear');
  mixes.pop();
  const fallback = await load();
  assert.equal(fallback('recipe').value, fallback('recipe').children[0].value);
  assert.equal(fallback('volume').value, '600');
  assert.equal(fallback('unit').value, '1');
});

test('decimal separators, digit grouping, invalid and empty input', () => {
  for (const input of ['1000.5', '1000,5', '1 000,5', '1\u00a0000.5', '1\u202f000,50']) {
    assert.equal(parse(input), '1000.5');
  }
  for (const input of ['', ' ', '0', '-1', '0,00', '1,2.3', '1 2', 'Infinity', '1e3', '9007199254740992']) {
    assert.equal(parse(input), null);
  }
  assert.equal(format(parse('0,025')), '0,025');
  assert.equal(parse('9 007 199 254 740 991,01'), null);
  assert.equal(parse('9 007 199 254 740 990,99'), '9007199254740990.99');
  assert.equal(parse('1,' + '1'.repeat(10000)), null);
});

test('sum premix quantities without binary floating point drift', () => {
  const total = sum([0.1, 0.2]);
  assert.equal(total, '0.3');
  assert.equal(scale(0.1, '0.3', total).text, '0,1');
  assert.equal(sum([440, 550]), '990');
});

test('grams keep the precision of the recipe with at least one decimal place', () => {
  assert.equal(scale(3.75, '1.6', 1600, '1000', 'г').text, '3,75');
  assert.equal(scale(3.75, '800', 1600, 1, 'г').text, '1,87');
  assert.equal(scale(3.75, '1', 1600, 1, 'г').text, '< 0,01');
  assert.equal(scale(2, '1', 3, 1, 'г').text, '0,6');
  assert.equal(scale('0.005', '1', 1, 1, 'г').text, '0,005');
});

test('countable units use reduced fractions and retain whole counts', () => {
  for (const unit of ['капли', 'капель', 'дэша', 'шт.', 'палочки']) {
    assert.equal(scale(0.25, '0.5', 500, '1000', unit).text, '1/4');
    assert.equal(scale(2, '1', 1120, 1, unit).text, '1/560');
    assert.equal(scale(2, '750', 1000, 1, unit).text, '1 1/2');
    assert.equal(scale(2, '0.01', '0.03', 1, unit).text, '2/3');
    assert.equal(scale(2, '0.01', '0.03', 1, unit).fractional, true);
    const whole = scale(0.25, '2', 500, '1000', unit);
    assert.equal(whole.text, '1');
    assert.equal(whole.fractional, false);
  }
});

test('the original batch reproduces every stated preparation dose', () => {
  for (const recipe of require('../web/data/preparation-recipes.json')) {
    if (!recipe.yieldQty) continue;
    for (const item of recipe.ingredients) {
      if (item.byEye) continue;
      const dose = scale(item.quantity, recipe.yieldQty, recipe.yieldQty, 1, item.unit);
      assert.equal(dose.text, item.label || format(item.quantity), recipe.name + ' / ' + item.name);
    }
  }
});

test('truncate only the final amounts, including exact decimal boundaries', () => {
  assert.equal(scale(440, '600', 990).text, '266,6');
  assert.equal(scale(550, '600', 990).text, '333,3');
  assert.equal(scale(440, '900', 990).text, '400');
  assert.equal(scale(3.75, '1600', 1600).text, '3,7');
  assert.equal(scale(1000, '0.29', 1000, 1000).text, '290');
  assert.equal(scale('2.3', '0.1', '0.1').text, '2,3');
  assert.equal(scale(1, '12.399', 1).text, '12,3');
  assert.equal(scale(1, '0.01', 1).text, '< 0,1');
  assert.equal(scale(1, '1.01', 1).fractional, true);
});
