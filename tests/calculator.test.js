const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/calculator/calculator.js', 'utf8');
const { parse, scale, format, sum } = vm.runInNewContext(source + '\ncalculator');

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
