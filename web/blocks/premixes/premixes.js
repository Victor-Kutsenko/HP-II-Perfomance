const premixForm = document.querySelector('#premix-form');
const premixFields = document.querySelector('#premix-fields');
const premixSelect = document.querySelector('#premix-recipe');
const premixVolume = document.querySelector('#premix-volume');
const premixStatus = document.querySelector('#premix-status');
const premixResult = document.querySelector('#premix-result');
const premixAmount = document.querySelector('#premix-amount');
const premixTotal = document.querySelector('#premix-total');
const premixIngredients = document.querySelector('#premix-ingredients');
const premixUnit = document.querySelector('#premix-unit');
const premixReviews = document.querySelector('#premix-reviews');
let premixRecipes = [];

function updatePremix() {
  const recipe = premixRecipes.find(item => item.cocktailId === premixSelect.value);
  if (!recipe) return;
  Bar.save('premix', {
    cocktailId: recipe.cocktailId, volume: premixVolume.value, unit: premixUnit.value
  });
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
  document.querySelector("#premix-allergens").textContent = "Аллергены. " + recipe.allergenNotice;
  const total = calculator.sum(recipe.ingredients.map(item => item.ml));
  const fragment = document.createDocumentFragment();
  const amounts = recipe.ingredients.map(ingredient =>
    calculator.scale(ingredient.ml, volume, total, premixUnit.value));
  recipe.ingredients.forEach((ingredient, index) => {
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
    amount.textContent = amounts[index].text + ' мл';
    row.append(name, amount);
    fragment.append(row);
  });
  premixAmount.textContent = calculator.format(volume) + ' ' + premixUnit.selectedOptions[0].textContent;
  premixIngredients.replaceChildren(fragment);
  premixTotal.textContent = calculator.totals(amounts);
  premixResult.hidden = false;
}

premixVolume.addEventListener('input', updatePremix);
function showRecipe() {
  const recipe = premixRecipes.find(item => item.cocktailId === premixSelect.value);
  const key = 'premix:' + recipe.cocktailId;
  const option = premixSelect.selectedOptions[0];
  const button = Bar.favoriteButton(key, recipe.name, selected => {
    option.textContent = (selected ? '★ ' : '') + recipe.name;
  });
  document.querySelector('#premix-favorite').replaceChildren(button);
  premixReviews.replaceChildren(...(recipe.reviews || []).map(review => {
    const line = document.createElement('p');
    const link = document.createElement('a');
    link.href = '../preparations/#' + review.preparationId;
    link.textContent = review.name;
    const label = review.blockCalculation ? 'Пересчёт заготовки недоступен'
      : review.measure ? 'Нужен замер выхода' : 'Требует сверки';
    line.append(label + ' · ', link, ' — ' + review.note);
    return line;
  }));
  const related = document.createElement('div');
  document.querySelector('#premix-related').replaceChildren(related);
  Bar.related(key, related);
  Bar.visit(key, recipe.name);
  updatePremix();
}

function openPremix() {
  const id = location.hash.slice(1) || history.state?.premix;
  if (premixRecipes.some(recipe => recipe.cocktailId === id)) premixSelect.value = id;
  history.replaceState({...history.state, premix: premixSelect.value}, '');
  showRecipe();
}

premixSelect.addEventListener('change', () => {
  history.pushState({...history.state, premix: premixSelect.value}, '', '#' + premixSelect.value);
  showRecipe();
});
premixForm.addEventListener('submit', event => {
  event.preventDefault();
  updatePremix();
});

async function loadPremixes() {
  try {
    premixRecipes = await Bar.load(premixForm.dataset.source);
    premixSelect.replaceChildren(...premixRecipes.map(recipe => {
      const option = document.createElement('option');
      option.value = recipe.cocktailId;
      option.textContent = (Bar.isFavorite('premix:' + recipe.cocktailId) ? '★ ' : '') + recipe.name;
      return option;
    }));
    const saved = Bar.read('premix', null);
    if (saved && premixRecipes.some(recipe => recipe.cocktailId === saved.cocktailId)) {
      premixSelect.value = saved.cocktailId;
      if (typeof saved.volume === 'string' && ['1', '1000'].includes(saved.unit)) {
        premixVolume.value = saved.volume;
        premixUnit.value = saved.unit;
      }
    }
    calculator.bindUnit(premixVolume, premixUnit);
    premixUnit.addEventListener('change', updatePremix);
    premixFields.disabled = false;
    openPremix();
    window.addEventListener('hashchange', openPremix);
  } catch {
    premixStatus.textContent = 'Не удалось загрузить рецептуры. Обнови страницу.';
  }
}

loadPremixes();
