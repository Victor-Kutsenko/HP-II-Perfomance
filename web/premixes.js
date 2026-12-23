const premixForm = document.querySelector('#premix-form');
const premixFields = document.querySelector('#premix-fields');
const premixSelect = document.querySelector('#premix-recipe');
const premixVolume = document.querySelector('#premix-volume');
const premixStatus = document.querySelector('#premix-status');
const premixResult = document.querySelector('#premix-result');
const premixAmount = document.querySelector('#premix-amount');
const premixIngredients = document.querySelector('#premix-ingredients');
const formatMl = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
let premixRecipes = [];

function parseVolume(value) {
  const clean = value.trim();
  if (!/^\d+(?:[,.]\d)?$/.test(clean)) return null;
  const [whole, fraction = '0'] = clean.split(/[,.]/);
  const tenths = Number(whole + fraction);
  return Number.isSafeInteger(tenths) && tenths > 0 ? tenths : null;
}

function calculatePremix(ingredients, tenths) {
  const [base, cordial] = ingredients;
  const baseTenths = Math.round(tenths * (base.ml / (base.ml + cordial.ml)));
  return [baseTenths / 10, (tenths - baseTenths) / 10];
}

function updatePremix() {
  const recipe = premixRecipes[premixSelect.value];
  if (!recipe) return;
  const tenths = parseVolume(premixVolume.value);
  if (tenths === null) {
    premixStatus.textContent = 'Введи объём больше нуля с точностью до 0,1 мл.';
    premixVolume.setAttribute('aria-invalid', 'true');
    premixResult.hidden = true;
    return;
  }
  premixStatus.textContent = '';
  premixVolume.removeAttribute('aria-invalid');
  const amounts = calculatePremix(recipe.ingredients, tenths);
  const fragment = document.createDocumentFragment();
  recipe.ingredients.forEach((ingredient, index) => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    const amount = document.createElement('dd');
    name.textContent = ingredient.name;
    amount.textContent = `${formatMl.format(amounts[index])} мл`;
    row.append(name, amount);
    fragment.append(row);
  });
  premixAmount.textContent = formatMl.format(tenths / 10);
  premixIngredients.replaceChildren(fragment);
  premixResult.hidden = false;
}

premixVolume.addEventListener('input', updatePremix);
premixSelect.addEventListener('change', updatePremix);
premixForm.addEventListener('submit', event => {
  event.preventDefault();
  updatePremix();
});

async function loadPremixes() {
  try {
    const response = await fetch(premixForm.dataset.source);
    if (!response.ok) throw new Error('Recipe data unavailable');
    premixRecipes = await response.json();
    if (!premixRecipes.length) throw new Error('Recipe list empty');
    premixSelect.replaceChildren(...premixRecipes.map((recipe, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = recipe.name;
      return option;
    }));
    premixFields.disabled = false;
    updatePremix();
  } catch {
    premixStatus.textContent = 'Не удалось загрузить рецептуры. Обнови страницу.';
  }
}

loadPremixes();
