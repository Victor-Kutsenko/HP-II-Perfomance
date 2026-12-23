const catalog = document.querySelector('#prep-catalog');
const search = document.querySelector('#prep-search');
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
      amount.textContent = `${amounts[index].text} ${item.unit}`;
    } else if (item.quantity !== undefined) {
      amount.textContent = `${item.label || calculator.format(item.quantity)} ${item.unit}`;
    } else {
      amount.textContent = 'По пробному отжиму';
    }
    row.append(name, amount);
    return row;
  });
  container.replaceChildren(...lines);
}

function makeCard(recipe) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.id = recipe.id;
  const find = selector => card.querySelector(selector);
  find('summary').textContent = recipe.name;
  find('.preparations__source').textContent = recipe.yieldQty
    ? `Выход по ТТК: ${calculator.format(recipe.yieldQty)} ${recipe.unit}`
    : 'В ТТК не указан выход готовой заготовки.';
  find('.preparations__method').textContent = recipe.method;
  const storage = find('.preparations__storage');
  if (recipe.storage) {
    storage.textContent = `Хранение по ТТК: ${recipe.storage}${recipe.life ? `. Срок по ТТК: ${recipe.life}` : ''}.`;
  }
  if (recipe.note) {
    const note = find('.preparations__note');
    const heading = document.createElement('strong');
    heading.textContent = recipe.measure ? 'Нужен замер' : 'Требует сверки';
    const volumes = recipe.inputVolumeMl
      ? `До смешивания по составу — ${calculator.format(recipe.inputVolumeMl)} мл. ` : '';
    note.append(heading, volumes + recipe.note);
    note.hidden = false;
  }
  renderIngredients(find('.preparations__ingredients'), recipe.ingredients);

  const form = find('.preparations__form');
  const raw = find('.preparations__raw');
  const measured = find('.preparations__measure');
  const target = find('.preparations__target');
  const unit = find('.preparations__unit');
  const feedback = find('.preparations__feedback');
  const result = find('.preparations__result');
  const doseNote = find('[data-fractional]');
  unit.append(new Option(recipe.unit, '1'), new Option(recipe.unit === 'мл' ? 'л' : 'кг', '1000'));
  if (recipe.measure) {
    const field = find('.preparations__measure-field');
    field.querySelector('span').textContent = recipe.fresh
      ? 'Выход сока при пробном отжиме, мл'
      : `Фактический выход исходной партии, ${recipe.unit}`;
    field.hidden = false;
  }
  find('.preparations__raw-field').hidden = !recipe.fresh;

  function update() {
    result.hidden = true;
    feedback.textContent = '';
    if (!target.value.trim()) {
      for (const field of [target, raw, measured]) field.removeAttribute('aria-invalid');
      return;
    }
    const targetQty = calculator.read(target);
    const actualYield = recipe.measure ? calculator.read(measured) : recipe.yieldQty;
    const trialWeight = recipe.fresh ? calculator.read(raw) : null;
    if (!targetQty || !actualYield || (recipe.fresh && !trialWeight)) {
      feedback.textContent = recipe.measure
        ? 'Укажи нужный выход и данные замера положительными числами.'
        : 'Введи нужный выход положительным числом.';
      return;
    }
    const amounts = recipe.ingredients.map(item =>
      calculator.scale(recipe.fresh ? trialWeight : item.quantity, targetQty, actualYield, unit.value, item.unit));
    result.querySelector('h4').textContent = `На ${calculator.format(targetQty)} ${unit.selectedOptions[0].textContent} готовой заготовки`;
    renderIngredients(result.querySelector('dl'), recipe.ingredients, amounts);
    doseNote.hidden = !recipe.ingredients.some((item, index) =>
      !proportionalUnits.has(item.unit) && amounts[index].fractional);
    result.hidden = false;
  }

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  return card;
}

function normalize(text) {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

async function loadCatalog() {
  try {
    const response = await fetch(catalog.dataset.source);
    if (!response.ok) throw new Error('Recipe data unavailable');
    const recipes = await response.json();
    if (!recipes.length) throw new Error('Recipe list empty');
    const groups = new Map();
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
      const card = makeCard(recipe);
      group.section.append(card);
      group.cards.push({ card, matches: normalize([recipe.name, recipe.group, ...(recipe.aliases || [])].join(' ')) });
    }
    function filterCatalog() {
      const terms = normalize(search.value).split(/\s+/).filter(Boolean);
      let visible = false;
      for (const { section, cards } of groups.values()) {
        for (const { card, matches } of cards) {
          card.hidden = !terms.every(term => matches.includes(term));
        }
        section.hidden = cards.every(({ card }) => card.hidden);
        visible ||= !section.hidden;
      }
      status.textContent = visible ? '' : 'Заготовок с таким названием не найдено.';
    }

    const ids = new Map(recipes.filter(r => r.legacyId).map(r => [r.legacyId, r.id]));
    function openLinkedRecipe() {
      const hash = location.hash.slice(1);
      const card = document.getElementById(ids.get(hash) || hash);
      if (!card || !catalog.contains(card) || !card.matches('details')) return;
      if (card.hidden) {
        search.value = '';
        filterCatalog();
      }
      card.open = true;
      card.querySelector('summary').focus({preventScroll: true});
      card.scrollIntoView();
    }
    window.addEventListener('hashchange', openLinkedRecipe);
    // Following the same fragment again does not fire hashchange.
    catalog.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (link && link.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openLinkedRecipe();
      }
    });
    search.addEventListener('input', filterCatalog);
    // The user may have typed while the recipes were loading.
    filterCatalog();
    openLinkedRecipe();
  } catch {
    status.textContent = 'Не удалось загрузить рецепты. Обнови страницу.';
  }
}

loadCatalog();
