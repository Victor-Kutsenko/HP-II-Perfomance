const catalog = document.querySelector('#prep-catalog');
const search = document.querySelector('#prep-search');
const favorites = document.querySelector('#prep-favorites');
const count = document.querySelector('#prep-count');
const status = document.querySelector('#prep-status');
const template = document.querySelector('#prep-card');
const proportionalUnits = new Set(['г', 'мл']);

function renderIngredients(container, ingredients, amounts) {
  const lines = ingredients.map((item, index) => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    const amount = document.createElement('dd');
    if (item.preparationId) {
      const link = document.createElement('a');
      link.href = '#' + item.preparationId;
      link.textContent = item.name;
      name.append(link);
    } else {
      name.textContent = item.name;
    }
    if (item.note) name.append(' ' + item.note);
    if (amounts) {
      const unit = item.unit === 'капли' || item.unit === 'капель' ? 'кап.' : item.unit;
      amount.textContent = `${amounts[index].text} ${unit}`;
    } else if (item.byEye) {
      amount.textContent = 'На глаз';
    } else {
      amount.textContent = `${item.label || calculator.format(item.quantity)} ${item.unit}`;
    }
    row.append(name, amount);
    return row;
  });
  container.replaceChildren(...lines);
}

async function copyRecipe(card) {
  const url = new URL(location.href);
  url.hash = card.id;
  const button = card.querySelector('.preparations__copy');
  const manual = card.querySelector('.preparations__link');
  try {
    await navigator.clipboard.writeText(url.href);
    manual.hidden = true;
    button.textContent = 'Ссылка скопирована';
    setTimeout(() => { button.textContent = 'Скопировать ссылку'; }, 2000);
  } catch {
    manual.value = url.href;
    manual.hidden = false;
    manual.select();
  }
}

function makeCard(recipe) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.id = recipe.id;
  const find = selector => card.querySelector(selector);
  find('summary').textContent = recipe.name;
  find('.preparations__copy').addEventListener('click', () => copyRecipe(card));
  const source = find('.preparations__source');
  if (recipe.yieldQty) source.textContent = `Выход по ТТК: ${calculator.format(recipe.yieldQty)} ${recipe.unit}`;
  else if (recipe.recipeOnly) source.remove();
  else source.textContent = 'В ТТК не указан выход готовой заготовки.';
  find('.preparations__method').textContent = recipe.method;
  const allergens = document.createElement('p');
  allergens.className = 'bar-allergens';
  allergens.textContent = 'Аллергены. ' + recipe.allergenNotice;
  allergens.dataset.allergen = recipe.allergenStatus;
  find('.preparations__storage').after(allergens);
  const storage = recipe.storage ? `Хранение по ТТК: ${recipe.storage}. ` : 'Условия хранения в ТТК не указаны. ';
  find('.preparations__storage').textContent = storage + (recipe.life
    ? `Срок хранения по ТТК: ${recipe.life}.`
    : 'Срок хранения в ТТК не указан.');
  const form = find('.preparations__form');
  const result = find('.preparations__result');
  const blocked = recipe.blockCalculation === true;
  const note = find('.preparations__note');
  if (recipe.note) {
    const heading = document.createElement('strong');
    heading.textContent = recipe.measure ? 'Нужен замер' : 'Требует сверки';
    const volumes = recipe.inputVolumeMl
      ? `До смешивания по составу — ${calculator.format(recipe.inputVolumeMl)} мл. ` : '';
    note.append(heading, volumes + recipe.note);
    note.hidden = false;
  }
  for (const review of recipe.reviews || []) {
    const link = document.createElement('a');
    link.href = '#' + review.preparationId;
    link.textContent = review.name;
    const heading = document.createElement('strong');
    heading.append(review.blockCalculation ? 'Пересчёт заготовки недоступен · ' : 'Требует сверки · ', link);
    note.append(heading, review.note);
    note.hidden = false;
  }
  renderIngredients(find('.preparations__ingredients'), recipe.ingredients);
  if (recipe.recipeOnly) {
    form.remove();
    return card;
  }
  if (!note.hidden) {
    const headingSelector = blocked ? '.preparations__form h3' : '.preparations__result h4';
    find(headingSelector).after(note.cloneNode(true));
  }
  if (blocked) {
    find('.preparations__fields').remove();
    result.remove();
    find('.preparations__feedback').textContent = 'Расчёт недоступен до уточнения ТТК.';
    return card;
  }

  const measured = find('.preparations__measure');
  const target = find('.preparations__target');
  const unit = find('.preparations__unit');
  const feedback = find('.preparations__feedback');
  const doseNote = find('[data-fractional]');
  const scalable = recipe.ingredients.filter(item => !item.byEye);
  const largeUnit = recipe.unit === 'мл' ? 'л' : 'кг';
  unit.append(new Option(recipe.unit, '1'), new Option(largeUnit, '1000'));
  calculator.bindUnit(target, unit);
  if (recipe.measure) {
    const field = find('.preparations__measure-field');
    field.querySelector('span').textContent = `Фактический выход исходной партии, ${recipe.unit}`;
    field.hidden = false;
  }

  function update() {
    result.hidden = true;
    feedback.textContent = '';
    if (!target.value.trim()) {
      for (const field of [target, measured]) field.removeAttribute('aria-invalid');
      return;
    }
    const targetQty = calculator.read(target);
    const actualYield = recipe.measure ? calculator.read(measured) : recipe.yieldQty;
    if (!targetQty || !actualYield) {
      feedback.textContent = recipe.measure
        ? 'Укажи нужный выход и данные замера положительными числами.'
        : 'Введи нужный выход положительным числом.';
      return;
    }
    const amounts = scalable.map(item =>
      calculator.scale(item.quantity, targetQty, actualYield, unit.value, item.unit));
    result.querySelector('h4').textContent = `На ${calculator.format(targetQty)} ${unit.selectedOptions[0].textContent} готовой заготовки`;
    renderIngredients(result.querySelector('dl'), scalable, amounts);
    result.querySelector('.calculator__total strong').textContent = calculator.totals(amounts);
    const range = calculator.outsideRange(targetQty, unit.value, 50, 10000)
      ? `Обычно готовят от 50 ${recipe.unit} до 10 ${largeUnit}. Проверь выход и единицу измерения.` : '';
    result.querySelector('.calculator__warning').textContent = calculator.warning(range, amounts);
    doseNote.hidden = !scalable.some((item, index) =>
      !proportionalUnits.has(item.unit) && amounts[index].fractional);
    result.hidden = false;
  }

  form.addEventListener('input', update);
  // Text inputs already updated on input. Rebuilding on blur removes a link mid-click.
  unit.addEventListener('change', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  return card;
}

const stateKey = 'catalog:prep';
const previous = Bar.read(stateKey, {});
const returning = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
// A new deep link takes precedence over search filters left in this tab.
const saved = !location.hash || (returning && previous.hash === location.hash) ? previous : null;
history.scrollRestoration = 'manual';
search.value = saved?.query || '';
favorites.checked = saved?.favorites === true;

async function loadCatalog() {
  try {
    const recipes = await Bar.load(catalog.dataset.source);
    const groups = new Map();
    const entries = new Map();
    const opened = new Set();

    function remember(hash = location.hash) {
      const state = {
        hash, query: search.value, favorites: favorites.checked, scroll: window.scrollY, open: [...opened]
      };
      Bar.save(stateKey, state);
      return state;
    }

    function setFragment(id) {
      const missing = missingLink();
      const url = new URL(location.href);
      url.hash = id;
      history.replaceState({...history.state, preparations: remember(url.hash)}, '', url);
      if (missing) filterCatalog();
    }

    function current() {
      return entries.get(location.hash.slice(1));
    }

    function missingLink() {
      return location.hash && location.hash !== '#main' && !current();
    }

    function filterCatalog() {
      let visible = 0;
      for (const { section, cards } of groups.values()) {
        for (const { wrapper, key, index } of cards) {
          wrapper.hidden = (favorites.checked && !Bar.isFavorite(key)) || !Bar.matches(index, search.value);
          if (!wrapper.hidden) visible++;
        }
        section.hidden = cards.every(({wrapper}) => wrapper.hidden);
      }
      count.textContent = visible + ' из ' + recipes.length;
      status.textContent = missingLink() ? 'Заготовка по этой ссылке не найдена. Найди её по названию или ингредиенту.'
        : visible ? '' : favorites.checked
        ? 'В избранном нет подходящих заготовок.' : 'Подходящих заготовок не найдено.';
    }

    function updateFilters() {
      filterCatalog();
      if (missingLink() || current()?.wrapper.hidden) setFragment('');
      else remember();
    }

    for (const recipe of recipes) {
      if (!groups.has(recipe.group)) {
        const section = document.createElement('section');
        section.className = 'preparations__group';
        const title = document.createElement('h2');
        title.textContent = recipe.group;
        section.append(title);
        catalog.append(section);
        groups.set(recipe.group, { section, cards: [] });
      }
      const group = groups.get(recipe.group);
      const key = 'prep:' + recipe.id;
      const card = makeCard(recipe);
      const wrapper = document.createElement('div');
      wrapper.className = 'preparations__entry';
      wrapper.append(card, Bar.favoriteButton(key, recipe.name, selected => {
        if (!selected && favorites.checked) {
          updateFilters();
          favorites.focus({preventScroll: true});
        }
      }));
      group.section.append(wrapper);
      const index = Bar.searchIndex([
        recipe.name, recipe.group, ...(recipe.aliases || []),
        ...recipe.ingredients.flatMap(item => [item.name, ...(item.aliases || [])])
      ]);
      const entry = { card, wrapper, index, key, recipe };
      group.cards.push(entry);
      entries.set(recipe.id, entry);
      if (recipe.legacyId) entries.set(recipe.legacyId, entry);
      const related = document.createElement('div');
      card.querySelector('.preparations__card-body').append(related);
      card.addEventListener('toggle', () => {
        if (card.open && !related.childElementCount) Bar.related(key, related);
        // Programmatic restoration sets opened before the queued toggle event.
        if (opened.has(card.id) === card.open) return;
        if (card.open) {
          opened.add(card.id);
          Bar.visit(key, recipe.name);
          setFragment(card.id);
        } else {
          opened.delete(card.id);
          if (current() === entry) setFragment('');
          else remember();
        }
      });
    }

    function restore(state) {
      const ids = new Set(Array.isArray(state.open) ? state.open : []);
      for (const id of opened) entries.get(id).card.open = false;
      opened.clear();
      for (const id of ids) {
        const entry = entries.get(id);
        if (!entry) continue;
        opened.add(entry.card.id);
        entry.card.open = true;
      }
      filterCatalog();
      window.scrollTo(0, state.scroll || 0);
    }

    function openLinkedRecipe() {
      const entry = current();
      if (missingLink()) {
        search.value = '';
        favorites.checked = false;
        restore({});
        return;
      }
      filterCatalog();
      if (!entry) return;
      const { card, wrapper, key, recipe } = entry;
      if (wrapper.hidden) {
        search.value = '';
        favorites.checked = false;
        filterCatalog();
      }
      opened.add(card.id);
      card.open = true;
      Bar.visit(key, recipe.name);
      card.querySelector('summary').focus({preventScroll: true});
      card.scrollIntoView();
    }

    window.addEventListener('hashchange', () => {
      const state = history.state?.preparations;
      if (state) {
        search.value = state.query;
        favorites.checked = state.favorites;
        restore(state);
      } else {
        openLinkedRecipe();
      }
    });
    window.addEventListener('pagehide', () => remember());
    catalog.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash === location.hash) {
        event.preventDefault();
        openLinkedRecipe();
      } else {
        // Keep this entry's filters and position for Back from a linked ingredient.
        setFragment(location.hash);
      }
    });
    search.addEventListener('input', updateFilters);
    window.addEventListener('favoriteschange', () => { if (favorites.checked) updateFilters(); });
    favorites.addEventListener('change', updateFilters);
    // Keep any search typed while the recipes were loading.
    restore(saved || {});
    if (!saved) openLinkedRecipe();
  } catch {
    count.textContent = '';
    status.textContent = 'Не удалось загрузить рецепты. Обнови страницу.';
  } finally {
    catalog.setAttribute('aria-busy', 'false');
  }
}

loadCatalog();
