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
      const {id} = card.dataset;
      const data = JSON.parse(card.dataset.filters);
      const index = Search.indexEntry(data.search);
      const {key, title:label} = index;
      const entry = {card, index, key, label, data, button};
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
  let opening = 0;
  function dismiss() {
    if (!lesson.open) return;
    opening++;
    lesson.close();
    if (!currentCard) return;
    const cards = [...entries.values()];
    const start = cards.indexOf(currentCard);
    const target = cards.slice(start).find(entry => !entry.card.hidden && entry.button.getClientRects().length)
      || cards.slice(0, start).reverse().find(entry => !entry.card.hidden && entry.button.getClientRects().length);
    (target?.button || favorites).focus();
    currentCard = null;
  }

  const loading = body.querySelector('.bar-menu__loading');
  const retry = loading.querySelector('button');
  const categoryLine = body.querySelector('.bar-menu__category');
  let lessons;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }

  function sourceLink(href, year) {
    const url = new URL(href);
    if (url.protocol !== 'https:') throw new Error('Недопустимый адрес источника');
    const link = element('a', year ? 'Источник' : url.hostname.replace(/^www\./, ''));
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (year) link.setAttribute('aria-label', 'Источник за ' + year + ' год');
    return link;
  }

  function facts(list, rows) {
    for (const [label, value, href] of rows) {
      const row = element('div');
      const detail = element('dd', value);
      if (href) detail.append(' ', sourceLink(href, label));
      row.append(element('dt', label), detail);
      list.append(row);
    }
  }

  function appendLinks(parent, links) {
    for (const [title, key] of links) {
      const link = element('a', title);
      link.href = Bar.path(key);
      parent.append(' ', link);
    }
  }

  function renderLesson(entry, data) {
    const content = lesson.querySelector('template').content.cloneNode(true);
    const find = selector => content.querySelector(selector);
    for (const node of content.querySelectorAll('[data-text]')) {
      const value = data[node.dataset.text];
      if (value) node.textContent = value;
      else if (node.tagName !== 'FIGCAPTION') node.remove();
    }
    const photo = find('img');
    photo.alt = 'Бутылка — ' + entry.label;
    photo.src = '../' + data.photo;
    facts(find('.bar-menu__profile dl'), data.facts);
    facts(find('.bar-menu__notes .bar-menu__facts'), data.extra);
    if (data.vintages.length) facts(find('.bar-menu__vintages dl'), data.vintages);
    else find('.bar-menu__vintages').remove();
    const dishes = find('.bar-menu__dishes');
    for (const dish of data.menuPairing) dishes.append(element('li', dish));
    const recipes = find('.bar-menu__cocktails');
    for (const [title, links] of data.recipes) {
      recipes.append(element('p', title));
      if (links.length) {
        const list = element('div');
        list.className = 'bar-menu__recipes';
        appendLinks(list, links);
        recipes.append(list);
      }
    }
    const prep = find('[data-preparation]');
    if (data.preparationId) prep.href = Bar.path('prep:' + data.preparationId);
    else prep.remove();
    const related = find('.bar-menu__related');
    if (data.topics.length) appendLinks(related, data.topics);
    else related.remove();

    const sources = find('.bar-allergens__sources');
    for (const [title, href] of data.sources) {
      const source = element('span', title);
      if (href) source.append(' · ', sourceLink(href));
      sources.append(source);
    }
    const allergens = find('.bar-allergens');
    Bar.allergens(entry.data.search.notice, entry.data.composition, allergens);
    const status = find('.bar-menu__status');
    status.dataset.status = entry.data.composition;
    status.firstElementChild.textContent = 'Аллергены · ' + data.summary;
    status.addEventListener('click', () => {
      allergens.focus({preventScroll: true});
      allergens.scrollIntoView({block: 'start'});
    });
    categoryLine.textContent = data.type;
    for (const price of data.prices) categoryLine.append(' · ', element('span', price));
    loading.hidden = true;
    body.append(content);
    Bar.zoom(photo);
  }

  async function syncLesson() {
    const id = location.hash.slice(1);
    const entry = entries.get(id);
    const warning = document.querySelector('.missing-link');
    warning.hidden = Boolean(entry) || !id || Boolean(document.getElementById(id));
    if (!warning.hidden) warning.scrollIntoView({block: 'center'});
    if (!entry) {
      dismiss();
      return;
    }
    // The same bottle can be closed and reopened while its first request is pending.
    const request = ++opening;
    currentCard = entry;
    body.querySelector('.bar-menu__scroll')?.remove();
    body.querySelector('.favorite')?.remove();
    body.querySelector('form').before(Bar.favoriteButton(entry.key, entry.label, filterMenu));
    body.querySelector('h2').textContent = entry.label;
    categoryLine.replaceChildren();
    loading.hidden = false;
    loading.querySelector('[role=status]').hidden = false;
    loading.querySelector('[role=alert]').hidden = retry.hidden = true;
    if (!lesson.open) lesson.showModal();
    else body.querySelector('form button').focus();
    try {
      lessons ??= Bar.load(lesson.dataset.source).catch(error => {
        lessons = null;
        throw error;
      });
      const rows = await lessons;
      if (request !== opening) return;
      const data = rows.find(row => row.id === id);
      if (!data) throw new Error('В каталоге нет этой позиции');
      renderLesson(entry, data);
    } catch {
      if (request !== opening) return;
      lessons = null;
      loading.querySelector('[role=status]').hidden = true;
      loading.querySelector('[role=alert]').hidden = retry.hidden = false;
    }
  }

  retry.addEventListener('click', syncLesson);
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
        refreshFilters();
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

  function refreshFilters() {
    const active = filters.filter(control => control.value);
    availableFilters(active);
    showFilters(active);
    for (const group of panel.querySelectorAll('fieldset')) {
      group.hidden = !group.querySelector('label:not([hidden])');
    }
    panel.querySelector('summary span').textContent = active.length ? '(' + active.length + ')' : '';
    filterMenu();
  }

  const emptyMessage = empty.textContent;
  function filterMenu() {
    const active = filters.filter(control => control.value);
    const query = Search.query(search.value);
    const highlight = query.ml != null || active.some(control => ['price','serving'].includes(control.dataset.filter));
    const onlyFavorites = favorites.getAttribute('aria-pressed') === 'true';
    const excluded = query.excluded;
    empty.textContent = excluded ? Search.exclusionWarning : emptyMessage;
    let total = 0;
    let found = 0;
    for (const section of sections) section.hidden = true;
    for (const entry of groups) {
      const {section, group, amount, cards} = entry;
      group.hidden = !inCategory(entry);
      if (group.hidden) continue;
      total += cards.length;
      let visible = 0;
      for (const {card, index, data, key, button} of cards) {
        const foundText = Search.result(index, query);
        const fitsServing = (serving, i) => (query.ml == null || index.volumes[i] === query.ml)
          && active.every(control => matchesFilter(data, serving, control));
        card.hidden = (onlyFavorites && !Bar.isFavorite(key)) || !foundText
          || !data.servings.some(fitsServing);
        if (card.hidden) continue;
        Search.showReason(button, foundText);
        visible++;
        const prices = card.querySelector('.bar-menu-item__prices');
        data.servings.forEach((serving, i) => {
          const fits = highlight && fitsServing(serving, i);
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
    refreshFilters();
  });
  editions.addEventListener('change', () => {
    keepCompatibleFilters();
    refreshFilters();
  });
  for (const field of filters) field.addEventListener('change', refreshFilters);
  panel.addEventListener('toggle', saveMenu);
  favorites.addEventListener('click', () => {
    favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'));
    filterMenu();
  });
  reset.addEventListener('click', () => {
    for (const control of controls) control.value = '';
    editions.checked = false;
    favorites.setAttribute('aria-pressed', 'false');
    refreshFilters();
    search.focus();
  });
  window.addEventListener('favoriteschange', filterMenu);
  window.addEventListener('pagehide', saveMenu);
  keepCompatibleFilters();
  refreshFilters();
  if (saved.scroll > 0) window.scrollTo(0, saved.scroll);
  syncLesson();
})();
