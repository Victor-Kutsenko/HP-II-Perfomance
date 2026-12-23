const premixForm = document.querySelector('#premix-form');
const premixFields = document.querySelector('#premix-fields');
const premixSelect = document.querySelector('#premix-recipe');
const premixVolume = document.querySelector('#premix-volume');
const premixStatus = document.querySelector('#premix-status');
const premixResult = document.querySelector('#premix-result');
const premixAmount = document.querySelector('#premix-amount');
const premixIngredients = document.querySelector('#premix-ingredients');
const premixUnit = document.querySelector('#premix-unit');
let premixRecipes = [];

function updatePremix() {
  const recipe = premixRecipes[premixSelect.value];
  if (!recipe) return;
  premixStatus.textContent = '';
  premixResult.hidden = true;
  if (!premixVolume.value.trim()) {
    premixVolume.removeAttribute('aria-invalid');
    return;
  }
  const volume = calculator.read(premixVolume);
  if (!volume) {
    premixStatus.textContent = 'Введи нужный выход положительным числом.';
    return;
  }
  const total = calculator.sum(recipe.ingredients.map(item => item.ml));
  const fragment = document.createDocumentFragment();
  recipe.ingredients.forEach(ingredient => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    const amount = document.createElement('dd');
    if (ingredient.preparationId) {
      const link = document.createElement('a');
      link.href = '../preparations/#' + ingredient.preparationId;
      link.textContent = ingredient.name;
      name.append(link);
    } else {
      name.textContent = ingredient.name;
    }
    amount.textContent = `${calculator.scale(ingredient.ml, volume, total, premixUnit.value).text} мл`;
    row.append(name, amount);
    fragment.append(row);
  });
  premixAmount.textContent = calculator.format(volume) + ' ' + premixUnit.selectedOptions[0].textContent;
  premixIngredients.replaceChildren(fragment);
  premixResult.hidden = false;
}

premixVolume.addEventListener('input', updatePremix);
premixSelect.addEventListener('change', updatePremix);
premixUnit.addEventListener('change', updatePremix);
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
