const catalog = document.querySelector('#prep-catalog');
const search = document.querySelector('#prep-search');
const status = document.querySelector('#prep-status');
const template = document.querySelector('#prep-card');
const standardAmount = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const tinyAmount = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 3 });
const proportionalUnits = new Set(['г', 'мл']);

function formatAmount(value) {
  return (value > 0 && value < 0.001 ? tinyAmount : standardAmount).format(value);
}

function parseAmount(value) {
  const clean = value.trim().replace(/[\s\u00a0\u202f]+/g, '');
  if (!/^\d+(?:[,.]\d+)?$/.test(clean)) return null;
  const amount = Number(clean.replace(',', '.'));
  return Number.isFinite(amount) && amount > 0 && amount <= Number.MAX_SAFE_INTEGER ? amount : null;
}

function scaleRecipe(recipe, desiredYield, actualYield, trialWeight) {
  const factor = desiredYield / actualYield;
  return recipe.ingredients.map(item => (recipe.fresh ? trialWeight : item.quantity) * factor);
}

function renderIngredients(container, ingredients, amounts) {
  const lines = ingredients.map((item, index) => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    const amount = document.createElement('dd');
    name.textContent = item.name + (item.note ? ` ${item.note}` : '');
    if (amounts) {
      amount.textContent = `${formatAmount(amounts[index])} ${item.unit}`;
    } else if (item.quantity !== undefined) {
      amount.textContent = `${item.label || formatAmount(item.quantity)} ${item.unit}`;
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
    ? `Выход по ТТК: ${formatAmount(recipe.yieldQty)} ${recipe.unit}`
    : 'В ТТК не указан выход готовой заготовки.';
  find('.preparations__method').textContent = recipe.method;
  const storage = find('.preparations__storage');
  if (recipe.storage) {
    storage.textContent = `Хранение по ТТК: ${recipe.storage}${recipe.life ? `. Срок по ТТК: ${recipe.life}` : ''}.`;
  }
  if (recipe.note) {
    const note = find('.preparations__note');
    note.textContent = recipe.note;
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
  const doseNote = find('.preparations__dose-note');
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
    if (!target.value.trim()) return;
    const targetQty = parseAmount(target.value);
    const actualYield = recipe.measure ? parseAmount(measured.value) : recipe.yieldQty;
    const trialWeight = recipe.fresh ? parseAmount(raw.value) : null;
    if (!targetQty || !actualYield || (recipe.fresh && !trialWeight)) {
      feedback.textContent = recipe.measure
        ? 'Укажи нужный выход и данные замера положительными числами.'
        : 'Введи нужный выход положительным числом.';
      return;
    }
    const desiredYield = targetQty * Number(unit.value);
    const amounts = scaleRecipe(recipe, desiredYield, actualYield, trialWeight);
    if (!amounts.every(amount => Number.isFinite(amount) && amount > 0)) {
      feedback.textContent = 'Проверь введённые значения.';
      return;
    }
    result.querySelector('h4').textContent = `На ${formatAmount(targetQty)} ${unit.selectedOptions[0].textContent} готовой заготовки`;
    renderIngredients(result.querySelector('dl'), recipe.ingredients, amounts);
    doseNote.hidden = !recipe.ingredients.some((item, index) =>
      !proportionalUnits.has(item.unit) && !Number.isInteger(amounts[index]));
    result.hidden = false;
  }

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  return card;
}

function normalize(text) {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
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
      group.cards.push({ card, matches: normalize(`${recipe.name} ${recipe.group}`) });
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

    search.addEventListener('input', filterCatalog);
    // The user may have typed while the recipes were loading.
    filterCatalog();
  } catch {
    status.textContent = 'Не удалось загрузить рецепты. Обнови страницу.';
  }
}

loadCatalog();
