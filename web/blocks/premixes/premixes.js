const premixForm = document.querySelector('#premix-form');
const premixFields = document.querySelector('#premix-fields');
const premixSelect = document.querySelector('#premix-recipe');
const premixName = document.querySelector('.premixes__name');
const premixVolume = document.querySelector('#premix-volume');
const premixStatus = document.querySelector('#premix-status');
const premixResult = document.querySelector('#premix-result');
const premixAmount = document.querySelector('#premix-amount');
const premixTotal = document.querySelector('#premix-total');
const premixIngredients = document.querySelector('#premix-ingredients');
const premixUnit = document.querySelector('#premix-unit');
const premixReviews = document.querySelector('#premix-reviews');
const premixEnglish = document.querySelector('#premix-english');
const premixFavorite = document.querySelector('#premix-favorite');
const premixRelated = document.querySelector('#premix-related');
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
  const allergens = document.querySelector('#premix-allergens');
  if (allergens.dataset.premix !== recipe.cocktailId) {
    Bar.allergens(recipe.allergenNotice, recipe.allergenStatus, allergens);
    allergens.dataset.premix = recipe.cocktailId;
  }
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
  const range = calculator.outsideRange(volume, premixUnit.value, 100, 5000)
    ? 'Обычно готовят от 100 мл до 5 л премикса. Проверь объём и единицу измерения.' : '';
  document.querySelector('#premix-warning').textContent = calculator.warning(range, amounts);
  const difference = calculator.shortfall(volume, premixUnit.value, amounts);
  document.querySelector('#premix-rounding').textContent = difference === null
    ? 'Есть дозы меньше 0,1 мл. Для суммы показана верхняя граница.'
    : difference === '0' ? 'Сумма совпадает с заданным объёмом.'
    : `Сумма на ${difference} мл меньше заданного объёма. Для каждого компонента отбрасываем цифры после десятых.`;
  premixResult.hidden = false;
}

premixVolume.addEventListener('input', updatePremix);

function optionLabel(recipe) {
  const selected = Bar.isFavorite('premix:' + recipe.cocktailId);
  return (selected ? '★ ' : '') + recipe.name.split(' / ')[0];
}

function syncPremixLabels() {
  premixRecipes.forEach((recipe, index) => {
    premixSelect.options[index].textContent = optionLabel(recipe);
  });
}

function showRecipe(recipe) {
  premixSelect.value = recipe?.cocktailId || '';
  premixName.textContent = recipe ? recipe.name.split(' / ')[0] : premixSelect.selectedOptions[0].textContent;
  premixSelect.setAttribute('aria-invalid', String(!recipe));
  premixVolume.disabled = premixUnit.disabled = !recipe;
  if (!recipe) {
    premixStatus.textContent = 'Премикс по этой ссылке не найден. Выбери премикс из списка.';
    premixResult.hidden = true;
    premixEnglish.textContent = '';
    premixFavorite.replaceChildren();
    premixReviews.replaceChildren();
    premixRelated.replaceChildren();
    return;
  }
  premixEnglish.textContent = recipe.name.split(' / ')[1] || '';
  const key = 'premix:' + recipe.cocktailId;
  const button = Bar.favoriteButton(key, recipe.name, syncPremixLabels);
  premixFavorite.replaceChildren(button);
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
  premixRelated.replaceChildren(related);
  Bar.related(key, related);
  updatePremix();
}

function openPremix() {
  // The keyboard skip link targets the page content, not a recipe.
  const id = location.hash === '#main' ? '' : location.hash.slice(1);
  const key = id || history.state?.premix || premixSelect.value;
  const recipe = premixRecipes.find(item => item.cocktailId === key);
  if (!id && recipe) history.replaceState({...history.state, premix: recipe.cocktailId}, '');
  showRecipe(recipe);
}

premixSelect.addEventListener('change', () => {
  history.pushState({...history.state, premix: premixSelect.value}, '', '#' + premixSelect.value);
  openPremix();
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
      option.textContent = optionLabel(recipe);
      return option;
    }));
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Выбери премикс';
    placeholder.disabled = placeholder.hidden = true;
    premixSelect.append(placeholder);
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
    window.addEventListener('favoriteschange', syncPremixLabels);
    window.addEventListener('hashchange', openPremix);
  } catch {
    premixStatus.textContent = 'Не удалось загрузить рецептуры. Обнови страницу.';
  } finally {
    document.querySelector('.premixes').setAttribute('aria-busy', 'false');
  }
}

loadPremixes();
