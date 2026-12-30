const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/search/search.js', 'utf8');
const {searchIndex, matches, recipeIndex, indexEntry, query, result} = vm.runInNewContext(source + '\nSearch');

test('synonyms are bidirectional, accent-insensitive and match ingredients as words', () => {
  for (const pair of [['Сок лайма', 'лаймовый сок'], ['Лимонный сок', 'Фреш лимона'],
    ['лимонный фреш', 'lemon juice'], ['lime juice', 'сок лайма'], ['Vodka', 'водка'],
    ['Джин', 'gin'], ['rum', 'ром'], ['ликёр','ЛИКЕР'], ['Виски', 'whiskey']]) {
    assert.ok(matches(searchIndex([pair[0]]), pair[1]), pair);
    assert.ok(matches(searchIndex([pair[1]]), pair[0]), pair);
  }
  assert.ok(matches(searchIndex(['Piña Colada', 'Белый ром']), 'COL rum'));
  assert.ok(!matches(searchIndex(['Ароматизатор', 'Ромашка']), 'ром'));
});

test('wine styles match whole words', () => {
  for (const word of ['сухое', 'сладкое']) {
    assert.ok(!matches(searchIndex(['полу' + word]), word));
    assert.ok(matches(searchIndex(['вино ' + word]), word));
  }
});

test('wine search keeps place names and grape names distinct', () => {
  assert.ok(!matches(searchIndex(['Frapin VS 1270 Grande Champagne']), 'шампанское'));
  assert.ok(!matches(searchIndex(['Вальдеспино Valdespino']), 'Пино'));
  assert.ok(matches(searchIndex(['Pinot Noir']), 'пино'));
  assert.ok(matches(searchIndex(['Champagne Brut']), 'шампанское'));
  assert.ok(!matches(searchIndex(['Frapin Grande Champagne']), 'champagne'));
  assert.ok(matches(searchIndex(['Frapin Grande Champagne']), 'Grande Champagne'));
});

test('common spelling variants match without losing exact ingredient boundaries', () => {
  for (const [label, q] of [['Спайси Дейзи','спайзи дейзи'], ['Мандариновое пюре','мандарины'],
      ['Мандарин','mandarin'], ['Вишня','вишни'], ['Сейдж Сауэр','сэйдж сауэр']]) {
    assert.ok(matches(searchIndex([label]), q), q);
  }
  assert.ok(!matches(searchIndex(['ромашка']), 'ром'));
});

test('short terms start words and dishes and tasting notes accept natural forms', () => {
  for (const [field, query] of [
    ['Том-ям', 'том ям'], ['Том-ям', 'томям'], ['Том-ям', 'том‑ям'],
    ['Цезарь с креветками', 'креветки'], ['с креветкой', 'креветки'],
    ['Мощный дым', 'дымный'], ['с ванилью', 'ванильный'], ['миндаля', 'миндальный'],
    ['Яркая цедра цитруса', 'цитрусовый'], ['с травами', 'травяной']
  ]) assert.ok(matches(searchIndex([field]), query), query);
  assert.ok(!matches(searchIndex(['ароматом пряностей и ягодами']), 'том ям'));
  assert.ok(!matches(searchIndex(['ароматом ореха']), 'том'));
  assert.ok(matches(searchIndex(['Том Коллинз']), 'том кол'));
  const wine = searchIndex(['Prosecco'], ['Груша, меньше сладости, чем у Asti. Яблоко.']);
  assert.ok(!matches(wine, 'Asti'));
  assert.ok(matches(wine, 'груша яблоко'));
});

function bottle(notice) {
  return indexEntry({key:'bar:sample', title:'Образец', notice});
}

test('additive codes match exactly without guessing milk from an acid', () => {
  const row = bottle({risks:'Красители E122, E102 и E133, Е 1500.', check:'Альбумин (происхождение белка)'});
  for (const term of ['Е122','E102','e133','альбумин','е-1500']) assert.ok(result(row, query(term)), term);
  assert.ok(!result(row, query('E150')));
  assert.ok(!matches(searchIndex(['Молочная кислота']), 'молоко'));
  assert.ok(!result(bottle({risks:'Молочная кислота'}), query('молоко')));
});

test('each serving uses its own quantities and evidence', () => {
  const row = recipeIndex('signature:test', 'Образец', {
    ingredients:[], volume:'250 мл', allergenNotice:{declared:'Молоко', risks:'Лактоза'},
    pitcher:{ingredients:[], volume:'1,5 л', allergenNotice:{check:'Миндаль'}}
  });
  const hit = result(row, query('молоко лактоза'));
  assert.match(hit.reason, /250 мл · Молоко/);
  assert.match(hit.reason, /Фактор риска · Лактоза/);
  assert.match(result(row, query('орехи')).reason, /1,5 л · Требует уточнения · Миндаль/);
  assert.ok(!result(row, query('молоко миндаль')));
  assert.ok(!result(row, query('250мл миндаль')));
  assert.ok(!result(row, query('250мл 1500мл')));
  assert.equal(result(row, query('1500 мл орехи')).row, row.pitcher);
});

test('sulphite group includes E220 without assigning a specific code to the entire group', () => {
  for (const risks of ['Диоксид серы', 'Е220']) {
    for (const term of ['сульфиты', 'диоксид серы', 'E220','е220','E 220','Е-220']) {
      assert.ok(result(bottle({risks}), query(term)),term);
    }
  }
  assert.ok(!result(bottle({risks:'Сульфиты'}), query('е220')));
  assert.ok(!matches(searchIndex(['Белая леди']), 'лёд'));
  assert.ok(matches(searchIndex(['Кубики льда']), 'лёд'));
});

test('unverified exclusions are distinct from names, positive searches and alcohol-free drinks', () => {
  for (const q of ['БЕЗ молока','не содержит глютен','без орехов','исключить сою','безлактозный',
    '—молоко','–молоко','no milk','ликёр — молоко','ликёр –молоко',
    'без Е220','-молоко','не молоко','ликёр −молоко','ликёр - молоко','- молоко']) assert.ok(query(q).excluded,q);
  for (const q of ['без алкоголя','без украшения','молоко','ореховый','том-ям','Джин-Физ','Джин - Физ','E - 220',
    'Персик — Вишня','Персик - Вишня','Груша - Киви','Мандарин - Ананас','Non-alcoholic']) assert.ok(!query(q).excluded,q);
});

test('every dashed menu title remains searchable with a spaced hyphen', () => {
  for (const item of require('../_site/directory.json')) {
    const name = item.title.split(' / ')[0];
    if (!/\s\p{Pd}\s/u.test(name)) continue;
    const row = item.recipe ? recipeIndex(item.key, item.title, item.recipe) : indexEntry(item);
    assert.ok(result(row, query(name.replace(/\s\p{Pd}\s/gu, ' - '))), name);
  }
});

test('grouped milliliters select the right serving and volumes appear only once', () => {
  const row = recipeIndex('signature:test', 'Образец', {volume:'350 мл', pitcher:{volume:'1 л'}});
  for (const q of ['1 000 мл', '1\u00a0000 мл', '1\u202f000мл']) {
    assert.equal(result(row, query(q))?.row, row.pitcher, q);
  }
  assert.equal(result(row, query('350')).reason, 'Объём · 350 мл');
});

test('mixed matches explain the alias, field or ingredient that matched', () => {
  const bottle = indexEntry({key:'bar:sample', title:'Martini Fiero',
    aliases:['Мартини Фиеро'], facts:{'Страна':'Италия'}});
  const reason = result(bottle, query('Мартини Италия')).reason;
  assert.match(reason, /Мартини Фиеро/);
  assert.match(reason, /Страна · Италия/);
  const cocktail = recipeIndex('classic:sample', 'Образец', {ingredients:[{name:'Белый ром'}]});
  assert.match(result(cocktail, query('Образец ром')).reason, /В составе · Белый ром/);
});

test('alcohol-free labels cannot be mistaken for alcohol', () => {
  const basis = searchIndex(['Без алкоголя']);
  assert.ok(matches(basis, 'б/а'));
  assert.ok(!matches(basis, 'алкоголь'));
  assert.ok(!matches(searchIndex(['Алкоголь']), 'безалкогольные'));
});
