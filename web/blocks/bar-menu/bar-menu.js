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
  const chips = document.querySelector('.bar-menu__active');
  const show = document.querySelector('#bar-show');
  const filters = [...panel.querySelectorAll('select')];
  const dishes = new Map([...panel.querySelector('#bar-dish').options]
    .map(option => [option.value, Bar.searchIndex([option.textContent])]));
  const editions = document.querySelector('#bar-editions');
  const strengthInfo = document.querySelector('#bar-strength-info');
  const controls = [search, category, ...filters];
  const saved = Bar.read('bar-menu', {});
  for (const control of controls) {
    control.value = saved[control.id] || '';
    if (control.selectedIndex === -1) control.value = '';
  }
  editions.checked = saved.editions === true;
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
      const lessonText = selector => [...card.querySelector('template').content.querySelectorAll(selector)]
        .map(node => node.textContent);
      const index = Bar.searchIndex([section.dataset.section, heading, aliases, label, data.type,
        ...lessonText('dd')], lessonText('[data-flavor]'));
      const notice = JSON.parse(card.querySelector('template').content.querySelector('.bar-allergens').dataset.notice);
      const composition = Bar.compositionIndex([notice]);
      const entry = {card, index, key, label, data, composition, button};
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

  let currentCard;
  function dismiss() {
    if (!lesson.open) return;
    lesson.close();
    if (!currentCard) return;
    const cards = [...entries.values()];
    const start = cards.indexOf(currentCard);
    const target = cards.slice(start).find(entry => !entry.card.hidden && entry.button.getClientRects().length)
      || cards.slice(0, start).reverse().find(entry => !entry.card.hidden && entry.button.getClientRects().length);
    (target?.button || favorites).focus();
    currentCard = null;
  }

  function syncLesson() {
    const id = location.hash.slice(1);
    const entry = entries.get(id);
    const warning = document.querySelector('.missing-link');
    warning.hidden = Boolean(entry) || !id || Boolean(document.getElementById(id));
    if (!warning.hidden) warning.scrollIntoView({block: 'center'});
    if (!entry) {
      dismiss();
      return;
    }
    currentCard = entry;
    const {card, key, label} = entry;
    body.replaceChildren(card.querySelector('template').content.cloneNode(true));
    const allergens = body.querySelector('.bar-allergens');
    Bar.allergens(JSON.parse(allergens.dataset.notice), allergens.dataset.allergen, allergens);
    body.querySelector('.bar-menu__status').addEventListener('click', () => {
      allergens.focus({preventScroll: true});
      allergens.scrollIntoView({block: 'start'});
    });
    body.querySelector('form').before(Bar.favoriteButton(key, label, filterMenu));
    Bar.visit(key, label);
    Bar.zoom(body.querySelector('img'));
    if (!lesson.open) lesson.showModal();
    body.querySelector('.bar-menu__scroll').scrollTop = 0;
  }

  window.addEventListener('hashchange', syncLesson);
  // Only user actions change history. A queued close event can belong to a previous card.
  function closeLesson(event) {
    event.preventDefault();
    if (!lesson.open) return;
    dismiss();
    // A direct link has no previous list entry in this tab.
    if (history.state?.barLesson === location.hash.slice(1)) history.back();
    else history.replaceState(history.state, '', location.pathname + location.search);
  }
  lesson.addEventListener('cancel', closeLesson);
  lesson.addEventListener('submit', closeLesson);
  lesson.addEventListener('click', event => {
    if (event.target !== lesson) return;
    const rect = lesson.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) closeLesson(event);
  });

  function saveMenu() {
    const values = Object.fromEntries(controls.map(control => [control.id, control.value]));
    Bar.save('bar-menu', {...values, favorites: favorites.getAttribute('aria-pressed') === 'true',
      editions: editions.checked, open: panel.open, scroll: window.scrollY});
  }

  function inCategory({section, group}) {
    return ['', section.dataset.section, group.dataset.group].includes(category.value);
  }

  function fieldValues(data, [size, cost], field) {
    if (field === 'serving') return [size];
    if (field === 'price') return cost <= 1000 ? [String(cost), 'max-1000'] : [String(cost)];
    if (field === 'grape' || field === 'dish') return data[field];
    const values = data[field] == null ? [] : [String(data[field])];
    if (field === 'strength' && editions.checked && data.editions) {
      values.push(...data.editions.map(String));
    }
    return values;
  }

  function matchesFilter(data, serving, control) {
    return fieldValues(data, serving, control.dataset.filter).includes(control.value);
  }

  // Derive options from the other facets, never from free text or favorites.
  function availableFilters(active) {
    const cards = groups.filter(inCategory).flatMap(group => group.cards);
    const known = cards.filter(({data}) => data.strength != null).length;
    const editionsCount = cards.filter(({data}) => data.editions).length;
    strengthInfo.textContent = 'Основная крепость указана для ' + known + ' из ' + cards.length +
      ' позиций. Сверь выпуск с этикеткой.';
    editions.parentElement.hidden = !editionsCount;
    if (editionsCount && editions.checked) {
      strengthInfo.textContent += ' Учитываем также крепость отдельных урожаев у ' + editionsCount + ' позиций.';
    }
    for (const control of filters) {
      const field = control.dataset.filter;
      const values = new Set();
      for (const {data} of cards) {
        for (const serving of data.servings) {
          const candidates = fieldValues(data, serving, field);
          if (!candidates.length) continue;
          if (active.every(other => other === control || matchesFilter(data, serving, other))) {
            for (const value of candidates) values.add(value);
          }
        }
      }
      control.labels[0].hidden = !values.size && !control.value;
      for (const option of control.options) {
        option.disabled = Boolean(option.value && !values.has(option.value));
      }
    }
  }

  function keepCompatibleFilters() {
    const active = filters.filter(control => control.value);
    if (!active.length) return;
    // Keep the largest set a single serving in the new group can satisfy.
    // Search text and favorites must not cause unrelated filters to be cleared.
    let best = [];
    for (const group of groups.filter(inCategory)) {
      for (const {data} of group.cards) {
        for (const serving of data.servings) {
          const shared = active.filter(control => matchesFilter(data, serving, control));
          if (shared.length === active.length) return;
          if (shared.length > best.length) best = shared;
        }
      }
    }
    for (const control of active) {
      if (!best.includes(control)) control.value = '';
    }
  }

  function showFilters(active) {
    chips.hidden = !active.length;
    chips.replaceChildren(...active.map((control, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      const label = control.labels[0].firstChild.textContent.trim();
      const value = control.selectedOptions[0].textContent;
      button.textContent = label + ' · ' + value;
      button.setAttribute('aria-label', 'Убрать фильтр «' + label + '», ' + value);
      button.addEventListener('click', () => {
        control.value = '';
        filterMenu();
        (chips.children[index] || chips.lastElementChild || panel.querySelector('summary')).focus();
      });
      return button;
    }));
  }

  const plural = new Intl.PluralRules('ru');
  const endings = {one: 'напиток', few: 'напитка', many: 'напитков'};
  show.addEventListener('click', () => {
    panel.open = false;
    panel.querySelector('summary').focus({preventScroll: true});
    panel.closest('.bar-menu__controls').scrollIntoView({block:'start'});
  });

  function filterMenu() {
    const active = filters.filter(control => control.value);
    availableFilters(active);
    showFilters(active);
    for (const group of panel.querySelectorAll('fieldset')) {
      group.hidden = !group.querySelector('label:not([hidden])');
    }
    const highlight = active.some(control => ['price','serving'].includes(control.dataset.filter));
    const onlyFavorites = favorites.getAttribute('aria-pressed') === 'true';
    panel.querySelector('summary span').textContent = active.length ? '(' + active.length + ')' : '';
    let total = 0;
    let found = 0;
    for (const section of sections) section.hidden = true;
    for (const entry of groups) {
      const {section, group, amount, cards} = entry;
      group.hidden = !inCategory(entry);
      if (group.hidden) continue;
      total += cards.length;
      let visible = 0;
      for (const {card, index, data, key, composition} of cards) {
        const foundText = Bar.matches(index, search.value)
          || data.dish.some(id => Bar.matches(index + dishes.get(id), search.value))
          || Bar.compositionMatch(composition, search.value, index);
        card.hidden = (onlyFavorites && !Bar.isFavorite(key)) || !foundText
          || !data.servings.some(serving => active.every(control => matchesFilter(data, serving, control)));
        if (card.hidden) continue;
        visible++;
        const prices = card.querySelector('.bar-menu-item__prices');
        data.servings.forEach((serving, i) => {
          const fits = highlight && active.every(control => matchesFilter(data, serving, control));
          for (const cell of [prices.children[i*2], prices.children[i*2+1]]) {
            cell.classList.toggle('is-match', fits);
            cell.classList.toggle('is-muted', highlight && !fits);
          }
        });
      }
      group.hidden = !visible;
      if (visible) section.hidden = false;
      amount.textContent = visible;
      found += visible;
    }
    show.textContent = 'Показать ' + found + ' ' + endings[plural.select(found)];
    count.textContent = found + ' из ' + total;
    reset.hidden = !onlyFavorites && !editions.checked && !controls.some(control => control.value);
    empty.hidden = found !== 0;
    saveMenu();
  }

  search.addEventListener('input', filterMenu);
  category.addEventListener('change', () => {
    if (!groups.filter(inCategory).some(group => group.cards.some(c => c.data.editions))) editions.checked = false;
    keepCompatibleFilters();
    filterMenu();
  });
  editions.addEventListener('change', () => {
    keepCompatibleFilters();
    filterMenu();
  });
  for (const field of filters) field.addEventListener('change', filterMenu);
  panel.addEventListener('toggle', saveMenu);
  favorites.addEventListener('click', () => {
    favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'));
    filterMenu();
  });
  reset.addEventListener('click', () => {
    for (const control of controls) control.value = '';
    editions.checked = false;
    favorites.setAttribute('aria-pressed', 'false');
    filterMenu();
    search.focus();
  });
  window.addEventListener('favoriteschange', filterMenu);
  window.addEventListener('pagehide', saveMenu);
  keepCompatibleFilters();
  filterMenu();
  if (saved.scroll > 0) window.scrollTo(0, saved.scroll);
  syncLesson();
})();
