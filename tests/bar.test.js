const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/blocks/bar/bar.js', 'utf8');

function create(env = {}) {
  return vm.runInNewContext(source + '\nBar', env);
}

test('recent lessons ignore legacy catalog records, deduplicate and keep the last six', () => {
  const bar = create();
  bar.save('search', {filter:'Джин'});
  assert.equal(bar.read('search', {}).filter, 'Джин');
  bar.save('recent', ['classic:vesper', 'topic:coffee', 'topic:../unsafe', 'bar:campari']
    .map(key => ({key, label:key})), 'localStorage');
  assert.equal(bar.recent().map(x => x.key).join(','), 'topic:coffee');
  for (const slug of ['gin','tea','vodka','coffee','rum','wine','gin','beer']) bar.visitTopic(slug, slug);
  assert.equal(bar.recent().map(x => x.label).join(','), 'beer,gin,wine,rum,coffee,vodka');
});

test('does not present malformed responses as a loaded catalog', async () => {
  for (const data of [[], null, {}]) {
    const bar = create({fetch: async()=>({ok:true,json:async()=>data})});
    await assert.rejects(bar.load('recipes.json'));
  }
});

test('app reset preserves neighboring projects and prevents pagehide writes', () => {
  const storage = () => {
    const data = new Map([['another-project', 'kept']]);
    return {get length(){return data.size},key:i=>[...data.keys()][i],removeItem:k=>data.delete(k),
      getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  };
  const env = {localStorage:storage(),sessionStorage:storage(),document:{querySelectorAll:()=>[]}};
  const bar = create(env);
  bar.visitTopic('foo','Foo');
  bar.save('filter','saved');
  bar.clearData();
  bar.save('filter','stale');
  for(const s of [env.localStorage,env.sessionStorage]) {
    assert.equal(s.length,1);
    assert.equal(s.getItem('another-project'),'kept');
  }
});
