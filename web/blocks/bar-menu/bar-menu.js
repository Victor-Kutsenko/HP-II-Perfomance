(() => {
  const search = document.querySelector('#bar-search');
  const category = document.querySelector('#bar-group');
  const count = document.querySelector('#bar-count');
  const reset = document.querySelector('#bar-reset');
  const empty = document.querySelector('#bar-empty');
  const lesson = document.querySelector('#bar-lesson');
  const body = lesson.querySelector('.bar-menu__body');
  const favorites = document.querySelector('#bar-favorites');
  const panel = document.querySelector('#bar-filters');
  const filters = [...panel.querySelectorAll('select')];
  const controls = [search, category, ...filters];
  const saved = Bar.read('bar-menu', {});
  for (const control of controls) {
    control.value = saved[control.id] || '';
    if (control.selectedIndex === -1) control.value = '';
  }
  panel.open = saved.open === true;
  favorites.setAttribute('aria-pressed', String(saved.favorites === true));

  const entries = new Map();
  const sections = [...document.querySelectorAll('.bar-menu__section')];
  const groups = [...document.querySelectorAll('.bar-menu__group')].map(group => {
    const section = group.closest('.bar-menu__section');
    const amount = group.querySelector('h3 span');
    const cards = [...group.querySelectorAll('.bar-menu-item')].map(card => {
      const button = card.querySelector('.bar-menu-item__card');
      const label = button.querySelector('strong').textContent;
      const {id, aliases} = card.dataset;
      const key = 'bar:' + id;
      const data = JSON.parse(card.dataset.filters);
      // A joint heading such as "Херес и портвейн" is not a synonym for each item.
      const heading = / и |\//.test(group.dataset.group) ? '' : group.dataset.group;
      const facts = card.querySelector('template').content.querySelector('.bar-menu__facts').textContent;
      const index = Bar.searchIndex([section.dataset.section, heading, aliases, label, data.type, facts]);
      const entry = {card, index, key, label, data};
      entries.set(id, entry);
      card.append(Bar.favoriteButton(key, label, filterMenu));
      button.addEventListener('click', () => {
        history.pushState({barLesson: id}, '', '#' + id);
        syncLesson();
      });
      return entry;
    });
    return {section, group, amount, cards};
  });

  function syncLesson() {
    const id = location.hash.slice(1);
    const entry = entries.get(id);
    if (!entry) {
      lesson.close();
      return;
    }
    const {card, key, label} = entry;
    body.replaceChildren(card.querySelector('template').content.cloneNode(true));
    body.querySelector('h2').before(Bar.favoriteButton(key, label, filterMenu));
    Bar.visit(key, label);
    Bar.zoom(body.querySelector('img'));
    Bar.related(key, body.querySelector('.bar-menu__related'));
    if (!lesson.open) lesson.showModal();
    lesson.scrollTop = 0;
  }

  window.addEventListener('hashchange', syncLesson);
  lesson.addEventListener('close', () => {
    if (lesson.open || !entries.has(location.hash.slice(1))) return;
    // A direct link has no previous list entry in this tab.
    if (history.state?.barLesson === location.hash.slice(1)) history.back();
    else history.replaceState(history.state, '', location.pathname + location.search);
  });
  lesson.addEventListener('click', event => {
    if (event.target !== lesson) return;
    const rect = lesson.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) lesson.close();
  });

  function saveMenu() {
    const values = Object.fromEntries(controls.map(control => [control.id, control.value]));
    Bar.save('bar-menu', {...values, favorites: favorites.getAttribute('aria-pressed') === 'true',
      open: panel.open, scroll: window.scrollY});
  }

  function filterMenu() {
    const active = filters.filter(control => control.value);
    const selected = Object.fromEntries(active.map(control => [control.dataset.filter, control.value]));
    const {serving, price, grape, ...fields} = selected;
    const onlyFavorites = favorites.getAttribute('aria-pressed') === 'true';
    panel.querySelector('summary span').textContent = active.length ? '(' + active.length + ')' : '';
    let total = 0;
    let found = 0;
    for (const section of sections) section.hidden = true;
    for (const {section, group, amount, cards} of groups) {
      group.hidden = !['', section.dataset.section, group.dataset.group].includes(category.value);
      if (group.hidden) continue;
      total += cards.length;
      let visible = 0;
      for (const {card, index, data, key} of cards) {
        card.hidden = (onlyFavorites && !Bar.isFavorite(key)) || !Bar.matches(index, search.value)
          || (grape && !data.grape.includes(grape))
          || Object.entries(fields).some(([field, value]) => String(data[field]) !== value)
          || !data.servings.some(([size, cost]) => (!serving || serving === size) && (!price || Number(price) === cost));
        if (!card.hidden) visible++;
      }
      group.hidden = !visible;
      if (visible) section.hidden = false;
      amount.textContent = visible;
      found += visible;
    }
    count.textContent = found + ' из ' + total;
    reset.hidden = !onlyFavorites && !controls.some(control => control.value);
    empty.hidden = found !== 0;
    saveMenu();
  }

  search.addEventListener('input', filterMenu);
  for (const field of [category, ...filters]) field.addEventListener('change', filterMenu);
  panel.addEventListener('toggle', saveMenu);
  favorites.addEventListener('click', () => {
    favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'));
    filterMenu();
  });
  reset.addEventListener('click', () => {
    for (const control of controls) control.value = '';
    favorites.setAttribute('aria-pressed', 'false');
    filterMenu();
    search.focus();
  });
  window.addEventListener('pagehide', saveMenu);
  filterMenu();
  if (saved.scroll > 0) window.scrollTo(0, saved.scroll);
  syncLesson();
})();
