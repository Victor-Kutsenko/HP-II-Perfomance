const field = document.querySelector('#query');
const buttons = [...document.querySelectorAll('[data-filter]')];
const groups = [...document.querySelectorAll('[data-group]')];
const status = document.querySelector('#result-count');
const empty = document.querySelector('#no-results');
const emptyMessage = empty.textContent;
const recent = document.querySelector('.library__recent');
const favoriteFilter = document.querySelector('[data-filter="favorites"]');
const saved = Bar.read('library', {});
let filter = buttons.some(b => b.dataset.filter === saved.filter) ? saved.filter : 'all';
field.value = saved.query || '';

const topics = groups.map(group => {
  const category = group.querySelector('.library__group-title').textContent;
  const cards = [...group.querySelectorAll('[data-card]')].map(card => {
    const key = 'topic:' + card.dataset.card;
    const label = card.querySelector('.topic-card__title').textContent;
    const index = Search.searchIndex([card.textContent, category, group.dataset.group === 'wine' ? 'вино' : '']);
    card.append(Bar.favoriteButton(key, label, () => {
      refresh();
      if (card.hidden) favoriteFilter.focus({preventScroll: true});
    }));
    return {card, key, index};
  });
  return {group, cards};
});

const total = topics.reduce((sum, group) => sum + group.cards.length, 0);

function refresh() {
  const query = Search.query(field.value);
  const excluded = query.excluded;
  empty.textContent = excluded ? Search.exclusionWarning : emptyMessage;
  let count = 0;
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  for (const {group, cards} of topics) {
    for (const {card, key, index} of cards) {
      const match = filter === 'all' || group.dataset.group === filter ||
        (filter === 'favorites' && Bar.isFavorite(key));
      card.hidden = excluded || query.ml != null || !match || !Search.matches(index, query.terms);
      if (!card.hidden) count++;
    }
    group.hidden = cards.every(({card}) => card.hidden);
  }
  favoriteFilter.hidden = filter !== 'favorites' && !topics.some(({cards}) => cards.some(({key}) => Bar.isFavorite(key)));
  empty.hidden = count !== 0;
  status.textContent = count + ' из ' + total;
  Bar.save('library', {filter, query: field.value});
}

function showRecent() {
  const links = Bar.recent().map(({key, label}) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = Bar.path(key);
    link.textContent = label;
    item.append(link);
    return item;
  });
  recent.querySelector('ul').replaceChildren(...links);
  recent.hidden = !links.length;
}

field.addEventListener('input', refresh);
for (const button of buttons) {
  button.addEventListener('click', () => {
    filter = button === favoriteFilter && filter === 'favorites' ? 'all' : button.dataset.filter;
    refresh();
  });
}
window.addEventListener('favoriteschange', refresh);
window.addEventListener('pageshow', showRecent);
refresh();
