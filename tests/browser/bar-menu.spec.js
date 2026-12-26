const {test, expect} = require('@playwright/test');

test('both Martini wines show the confirmed 187 ml serving in filters, cards and lessons', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.locator('#bar-filters summary').click();
  await page.selectOption('#bar-serving', '187 мл');
  await page.selectOption('#bar-price', '1080');
  const cards = page.locator('.bar-menu-item__card:visible');
  await expect(cards.locator('strong')).toHaveText(['Martini Asti DOCG', 'Martini Prosecco DOC']);
  await expect(cards.locator('b')).toHaveText(['1 080 ₽', '1 080 ₽']);
  for (const id of ['martini-asti', 'martini-prosecco']) {
    await page.goto('/bar-menu/#' + id);
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.bar-menu__category span')).toHaveText('187 мл · 1 080 ₽');
    await expect(dialog).not.toContainText('объём');
  }
});

test('Asti is searchable by its previous name and shows Italy and DOCG', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.fill('#bar-search', 'Martini ASTI DOC');
  const card = page.locator('.bar-menu-item__card:visible');
  await expect(card.locator('strong')).toHaveText('Martini Asti DOCG');
  await card.click();
  await expect(page).toHaveURL(/#martini-asti$/);
  const dialog = page.getByRole('dialog', {name: 'Martini Asti DOCG'});
  await expect(dialog.locator('.bar-menu__facts')).toContainText('Италия');
  await expect(dialog).not.toContainText('Германия');
});

test('gin variants are searchable separately and old bottle links still open', async ({page}) => {
  await page.goto('/bar-menu/');
  const titles = page.locator('.bar-menu-item__card:visible strong');
  for (const [query, names] of [
    ['Ginato', ['Ginato Melograno', 'Ginato Pompelmo']],
    ['UKIYO', ['UKIYO Japanese Blossom Gin', 'UKIYO Japanese Yuzu Gin']],
    ['Помпельмо', ['Ginato Pompelmo']],
    ['Юдзу', ['UKIYO Japanese Yuzu Gin']]
  ]) {
    await page.fill('#bar-search', query);
    await expect(titles).toHaveText(names);
  }
  for (const [id, name] of [
    ['frapin-vs', 'Frapin VS 1270 Grande Champagne'],
    ['ginato', 'Ginato Melograno'], ['ginato-pompelmo', 'Ginato Pompelmo'],
    ['ukiyo', 'UKIYO Japanese Blossom Gin'], ['ukiyo-yuzu', 'UKIYO Japanese Yuzu Gin']
  ]) {
    await page.goto('/bar-menu/#' + id);
    const dialog = page.getByRole('dialog', {name});
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src', new RegExp('/' + id + '[.]webp'));
  }
});

test('wine filters match the same serving and preserve state', async ({page}) => {
  await page.goto('/bar-menu/');
  const cards = page.locator('.bar-menu-item__card:visible');
  await page.locator('#bar-filters summary').click();
  await page.selectOption('#bar-group', 'Винная карта');
  await page.selectOption('#bar-serving', 'Бокал');
  await expect(cards).toHaveCount(11);
  await page.selectOption('#bar-price', '5090');
  await expect(cards).toHaveCount(0);
  await page.selectOption('#bar-serving', 'Бутылка');
  await page.selectOption('#bar-color', 'Белое');
  await page.selectOption('#bar-sweetness', 'Сухое');
  await page.selectOption('#bar-grape', 'Совиньон блан');
  await page.selectOption('#bar-country', 'Новая Зеландия');
  await page.reload();
  await expect(page.locator('#bar-grape')).toHaveValue('Совиньон блан');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Paddle Creek');
  await page.click('#bar-reset');
  await page.fill('#bar-search', 'сухое');
  await expect(cards.filter({hasText: 'Полусухое'})).toHaveCount(0);
  await page.click('#bar-reset');
  await page.selectOption('#bar-type', 'Купажированный виски');
  await page.selectOption('#bar-age', '12');
  await page.selectOption('#bar-strength', '40');
  await expect(cards.filter({hasText: "Dewar's 12"})).toHaveCount(1);
  await expect(cards.filter({hasText: 'White Label'})).toHaveCount(0);
});

test('Kopke opens the Fine Ruby lesson from both menu and label spellings', async ({page}) => {
  await page.goto('/bar-menu/');
  const card = page.locator('.bar-menu-item__card:visible');
  for (const name of ['Kopke Porto', 'Kopke Fine Rubi Porto', 'Копке Файн Руби']) {
    await page.fill('#bar-search', name);
    await expect(card.locator('strong')).toHaveText('Kopke Fine Ruby Porto');
  }
  await card.click();
  await expect(page).toHaveURL(/#kopke-porto$/);
  const dialog = page.getByRole('dialog', {name: 'Kopke Fine Ruby Porto'});
  await expect(dialog).toContainText('80 мл · 990 ₽');
  await expect(dialog).not.toContainText('Reserve Ruby');
  await expect(dialog.locator('figcaption')).toBeEmpty();
  await dialog.locator('img').evaluate(img => img.decode());
});

test('El Candado keeps the sherry link, price and search aliases', async ({page}) => {
  await page.goto('/bar-menu/');
  const card = page.locator('.bar-menu-item__card:visible');
  const name = 'Valdespino El Candado Pedro Ximénez Sherry';
  for (const query of ['Pedro Ximenez', 'Valdespino El Candado', 'Вальдеспино Эль Кандадо', 'Педро Хименес', 'PX']) {
    await page.fill('#bar-search', query);
    await expect(card.locator('strong')).toHaveText(name);
  }
  await card.click();
  await expect(page).toHaveURL(/#pedro-ximenez$/);
  const dialog = page.getByRole('dialog', {name});
  await expect(dialog).toContainText('80 мл · 1 390 ₽');
  await expect(dialog).not.toContainText('Lustau');
  await expect(dialog.locator('figcaption')).toBeEmpty();
  await dialog.locator('img').evaluate(img => img.decode());
});

test('direct bottle links, browser history and favorites', async ({page}) => {
  await page.goto('/bar-menu/#campari');
  const dialog = page.locator('#bar-lesson');
  await expect(dialog).toHaveAccessibleName('Campari');
  await dialog.locator('.favorite').click();
  await dialog.getByRole('button', {name: 'Закрыть', exact: true}).click();
  await expect(page).toHaveURL(/\/bar-menu\/$/);
  await page.click('#bar-favorites');
  const cards = page.locator('.bar-menu-item__card:visible');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Campari');
  await cards.click();
  await expect(page).toHaveURL(/#campari$/);
  await page.goBack();
  await expect(dialog).not.toBeVisible();
  await page.goForward();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/bar-menu\/$/);
  await expect(cards).toBeFocused();
});

test('group changes keep compatible filters and expose removable chips even when collapsed', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.selectOption('#bar-group', 'Винная карта');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-serving', 'Бокал');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-group', 'Алкоголь');
  await expect(page.locator('#bar-count')).toHaveText('58 из 58');
  await page.reload();
  await expect(page.locator('#bar-serving')).toHaveValue('');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-country', 'Италия');
  await page.selectOption('#bar-serving', '40 мл');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-group', 'Винная карта');
  await expect(page.locator('#bar-country')).toHaveValue('Италия');
  await expect(page.locator('#bar-serving')).toHaveValue('');
  await page.reload();
  await page.getByRole('button', {name: /Убрать.*Италия/}).click();
  await expect(page.locator('#bar-count')).toHaveText('31 из 31');
  await expect(page.locator('#bar-country')).toHaveValue('');
  await expect(page.locator('#bar-group')).toHaveValue('Винная карта');
});

test('all bottle lessons have a profile and serving guide, including fortified wines', async ({page}) => {
  await page.goto('/bar-menu/');
  const lessons = await page.locator('.bar-menu-item template').evaluateAll(nodes => nodes.map(node => {
    const labels = selector => [...node.content.querySelectorAll(selector)].map(el => el.textContent.trim());
    return {
      name: labels('h2')[0], facts: labels('dt'), values: labels('dd'), sections: labels('h3'),
      guest: labels('blockquote')[0], drinks: labels('.bar-menu__cocktails p')[0]
    };
  }));
  expect(lessons).toHaveLength(89);
  expect(lessons.filter(item => item.facts.includes('Танины'))).toHaveLength(33);
  for (const lesson of lessons) {
    expect(lesson.facts, lesson.name).toEqual(expect.arrayContaining([
      'Страна', 'Регион', 'Производитель', 'Категория', 'Крепость', 'Сырьё', 'Выдержка'
    ]));
    expect(lesson.values, lesson.name).not.toContain('');
    expect(lesson.sections, lesson.name).toEqual([
      'Особенности производства', 'Вкус и аромат', 'Послевкусие', 'Рекомендуемая подача',
      'Гастрономические сочетания', 'Как рассказать гостю', 'В каких коктейлях используется'
    ]);
    expect(lesson.guest).toMatch(/^«.+»$/);
    expect(lesson.drinks).toBeTruthy();
    if (lesson.facts.includes('Танины')) {
      expect(lesson.facts).toEqual(expect.arrayContaining([
        'Аппелласьон', 'Сортовой состав', 'Категория сладости', 'Температура подачи', 'Кислотность'
      ]));
    }
  }
});

test('producer search and cocktail suggestions work even when the directory is offline', async ({page}) => {
  await page.route('**/directory.json*', route => route.abort());
  await page.goto('/bar-menu/');
  await page.fill('#bar-search', 'John Dewar');
  const cards = page.locator('.bar-menu-item__card:visible');
  await expect(cards).toHaveCount(3);
  await page.fill('#bar-search', 'Pouilly-Fumé');
  await expect(cards).toHaveCount(1);
  await cards.click();
  const dialog = page.locator('#bar-lesson');
  await expect(dialog.locator('dd')).toContainText(['Henri Bourgeois', 'Совиньон блан']);
  await page.keyboard.press('Escape');
  await page.fill('#bar-search', 'maker');
  await cards.click();
  await expect(dialog.locator('.bar-menu__cocktails')).toContainText('Подходит по стилю');
  await dialog.locator('a[href$="/cocktails/#old-fashioned"]').click();
  await expect(page.locator('#recipe')).toBeVisible();
  await page.goto('/bar-menu/#kopke-porto');
  await expect(dialog.locator('.bar-menu__cocktails')).toContainText('Tawny');
  await expect(dialog.locator('a[href$="#porto-flip"]')).toHaveCount(0);
});
