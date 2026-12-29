const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/bar/bar.js', 'utf8');

function create(env = {}) {
  return vm.runInNewContext(source + '\nBar', env);
}

test('synonyms are bidirectional, accent-insensitive and match ingredients as words', () => {
  const {searchIndex, matches} = create();
  for (const pair of [['Сок лайма', 'лаймовый сок'], ['Лимонный сок', 'Фреш лимона'],
    ['лимонный фреш', 'lemon juice'], ['lime juice', 'сок лайма'], ['Vodka', 'водка'],
    ['Джин', 'gin'], ['rum', 'ром'], ['ликёр','ЛИКЕР'], ['Виски', 'whiskey']]) {
    assert.ok(matches(searchIndex([pair[0]]), pair[1]), pair);
    assert.ok(matches(searchIndex([pair[1]]), pair[0]), pair);
  }
  assert.ok(matches(searchIndex(['Piña Colada', 'Белый ром']), 'COL rum'));
  assert.ok(!matches(searchIndex(['Ароматизатор', 'Ромашка']), 'ром'));
});

test('recent list deduplicates entries and session values work when storage is disabled', () => {
  const bar = create();
  bar.save('search', {filter:'Джин'});
  assert.equal(bar.read('search', {}).filter, 'Джин');
  for (const key of ['classic:vesper', 'topic:coffee', 'classic:vesper']) bar.visit(key, key);
  assert.equal(bar.recent().map(x=>x.key).join(','), 'classic:vesper,topic:coffee');
});

test('does not present malformed responses as a loaded catalog', async () => {
  for (const data of [[], null, {}]) {
    const bar = create({fetch: async()=>({ok:true,json:async()=>data})});
    await assert.rejects(bar.load('recipes.json'));
  }
});

test('wine styles match whole words and recent includes products and calculators', () => {
  const bar = create();
  for (const word of ['сухое', 'сладкое']) {
    assert.ok(!bar.matches(bar.searchIndex(['полу' + word]), word));
    assert.ok(bar.matches(bar.searchIndex(['вино ' + word]), word));
  }
  for (const key of ['bar:campari', 'premix:nut-fashion', 'bar:../unsafe']) bar.visit(key, key);
  assert.equal(bar.recent().map(x => x.key).join(','), 'premix:nut-fashion,bar:campari');
});

test('wine search keeps place names and grape names distinct', () => {
  const {searchIndex, matches} = create();
  assert.ok(!matches(searchIndex(['Frapin VS 1270 Grande Champagne']), 'шампанское'));
  assert.ok(!matches(searchIndex(['Вальдеспино Valdespino']), 'Пино'));
  assert.ok(matches(searchIndex(['Pinot Noir']), 'пино'));
  assert.ok(matches(searchIndex(['Champagne Brut']), 'шампанское'));
  assert.ok(!matches(searchIndex(['Frapin Grande Champagne']), 'champagne'));
  assert.ok(matches(searchIndex(['Frapin Grande Champagne']), 'Grande Champagne'));
});

test('common spelling variants match without losing exact ingredient boundaries', () => {
  const {searchIndex, matches} = create();
  for (const [label, q] of [['Спайси Дейзи','спайзи дейзи'], ['Мандариновое пюре','мандарины'],
      ['Мандарин','mandarin'], ['Вишня','вишни'], ['Сейдж Сауэр','сэйдж сауэр']]) {
    assert.ok(matches(searchIndex([label]), q), q);
  }
  assert.ok(!matches(searchIndex(['ромашка']), 'ром'));
});

test('app reset preserves neighboring projects and prevents pagehide writes', () => {
  const storage = () => {
    const data = new Map([['another-project', 'kept']]);
    return {get length(){return data.size},key:i=>[...data.keys()][i],removeItem:k=>data.delete(k),
      getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  };
  const env = {localStorage:storage(),sessionStorage:storage(),document:{querySelectorAll:()=>[]}};
  const bar = create(env);
  bar.visit('classic:foo','Foo');
  bar.save('filter','saved');
  bar.clearData();
  bar.save('filter','stale');
  for(const s of [env.localStorage,env.sessionStorage]) {
    assert.equal(s.length,1);
    assert.equal(s.getItem('another-project'),'kept');
  }
});

test('short terms start words and dishes and tasting notes accept natural forms', () => {
  const {searchIndex, matches} = create();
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

test('composition index covers additive codes, albumin and variants without guessing milk from an acid', () => {
  const {compositionIndex,compositionMatch,searchIndex,matches} = create();
  const notes = compositionIndex([{risks:'Красители E122, E102 и E133.'}, {check:'Альбумин (происхождение белка)'}]);
  for(const term of ['Е122','E102','e133','альбумин']) assert.ok(compositionMatch(notes,term,''),term);
  assert.ok(!matches(searchIndex(['Молочная кислота']), 'молоко'));
});
