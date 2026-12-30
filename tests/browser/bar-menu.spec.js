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
  await expect(dialog.locator('.bar-menu__profile .bar-menu__facts')).toContainText('Италия');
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
  await expect(page.locator('#bar-price option[value="5090"]')).toBeDisabled();
  await page.selectOption('#bar-serving', 'Бутылка');
  await page.selectOption('#bar-price', '5090');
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
  await expect(cards.filter({hasText: "Dewar’s 12"})).toHaveCount(1);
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
  await expect(page.locator('#bar-count')).toHaveText('68 из 68');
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

test('bottle lessons load on demand, recover from failure and reuse one download', async ({page}) => {
  let requests = 0;
  await page.route('**/bar-lessons.json*', route => ++requests === 1 ? route.abort() : route.continue());
  await page.goto('/bar-menu/');
  await page.fill('#bar-search', 'Campari');
  expect(requests).toBe(0);
  await page.click('[data-id="campari"] .bar-menu-item__card');
  const dialog = page.locator('#bar-lesson');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('button', {name: 'Повторить'}).click();
  await expect(dialog.locator('img')).toHaveAttribute('src', /campari\.webp/);
  await page.goto('/bar-menu/#baileys');
  await expect(dialog.locator('img')).toHaveAttribute('src', /baileys\.webp/);
  expect(requests).toBe(2);
});

for (const id of ['campari', 'baileys']) {
  test('a late lesson only renders the current bottle once — ' + id, async ({page}) => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/bar-lessons.json*', async route => {
      await pending;
      await route.continue();
    });
    await page.goto('/bar-menu/#campari');
    const dialog = page.locator('#bar-lesson');
    await expect(dialog.getByRole('status')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.click('[data-id="' + id + '"] .bar-menu-item__card');
    await expect(dialog).toHaveAccessibleName(id === 'baileys' ? 'Baileys' : 'Campari');
    release();
    await expect(dialog.locator('img')).toHaveAttribute('src', new RegExp('/' + id + '\\.webp'));
    await expect(dialog.locator('.bar-menu__scroll')).toHaveCount(1);
  });
}

test('all bottle lessons have a profile and serving guide, including fortified wines', async ({page}) => {
  await page.goto('/bar-menu/');
  const lessons = [];
  const dialog = page.locator('#bar-lesson');
  for (const id of await page.locator('.bar-menu-item').evaluateAll(nodes => nodes.map(n => n.dataset.id))) {
    await page.goto('/bar-menu/#' + id);
    await expect(dialog.locator('img')).toHaveAttribute('src', new RegExp('/' + id + '\\.webp'));
    lessons.push(await dialog.evaluate(node => {
      const labels = selector => [...node.querySelectorAll(selector)].map(el => el.textContent.trim());
      return {
        name: labels('h2')[0], facts: labels('dt'), values: labels('dd'), sections: labels('h3'),
        safety: [...node.querySelectorAll('.bar-allergens [data-part]')].map(el => el.dataset.part),
        guest: labels('blockquote')[0], drinks: labels('.bar-menu__cocktails p')[0],
        dishes: labels('.bar-menu__dishes li')
      };
    }));
  }
  expect(lessons).toHaveLength(99);
  expect(lessons.filter(item => item.facts.includes('Танины'))).toHaveLength(33);
  for (const lesson of lessons) {
    expect(lesson.facts, lesson.name).toEqual(expect.arrayContaining([
      'Страна', 'Регион', 'Производитель', 'Категория', 'Крепость', 'Сырьё'
    ]));
    expect(lesson.values, lesson.name).not.toContain('');
    expect(lesson.safety, lesson.name).toEqual(['declared', 'risks', 'check']);
    expect(lesson.sections, lesson.name).toEqual([
      'Как рассказать гостю', 'Вкус и аромат', 'Послевкусие', 'Рекомендуемая подача',
      'Гастрономические сочетания', 'Сочетания с нашим меню', 'Аллергены',
      'Дополнительные факторы риска', 'Требует уточнения', 'Использование в коктейлях'
    ]);
    expect(lesson.dishes.length, lesson.name).toBeGreaterThan(0);
    expect(lesson.dishes.length, lesson.name).toBeLessThanOrEqual(3);
    expect(lesson.dishes, lesson.name).not.toContain('');
    expect(lesson.guest).toMatch(/^«.+»$/);
    expect(lesson.drinks).toBeTruthy();
    if (lesson.facts.includes('Танины')) {
      expect(lesson.facts).toEqual(expect.arrayContaining([
        'Аппелласьон', 'Сортовой состав', 'Категория сладости', 'Температура подачи', 'Кислотность'
      ]));
    }
  }
});

test('menu suggestions distinguish the drink serving from the sauce', async ({page}) => {
  await page.goto('/bar-menu/#bombay-sapphire');
  const dishes = page.locator('#bar-lesson .bar-menu__dishes li');
  await expect(dishes).toHaveText([
    'Римская пицца с лососем — с тоником',
    'Цезарь с креветками — с сухим тоником'
  ]);
  await page.goto('/bar-menu/#nik-weis-urban-riesling');
  await expect(dishes).toHaveText(['Том-ям', 'Хрустящие креветки с соусом «Апельсиновый чили»']);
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
  await expect(dialog.locator('dd')).toContainText(['Совиньон блан']);
  await dialog.getByText('Особенности производства', {exact:true}).click();
  await expect(dialog.getByText('Henri Bourgeois', {exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.fill('#bar-search', 'maker');
  await cards.click();
  await expect(dialog.locator('.bar-menu__cocktails')).toContainText('Подходит для приготовления');
  await dialog.locator('.bar-menu__cocktails summary').click();
  await dialog.locator('a[href$="/cocktails/#old-fashioned"]').click();
  await expect(page.locator('#recipe')).toBeVisible();
  await page.goto('/bar-menu/#kopke-porto');
  await expect(dialog.locator('.bar-menu__cocktails')).toContainText('Tawny');
  await expect(dialog.locator('a[href$="#porto-flip"]')).toHaveCount(0);
});

test('wine terms and dependent filters keep unrelated spirits out', async ({page}) => {
  await page.goto('/bar-menu/');
  const cards = page.locator('.bar-menu-item__card:visible');
  await page.fill('#bar-search', 'шампанское');
  await expect(cards).toHaveCount(2);
  await page.fill('#bar-search', 'пино');
  await expect(cards.filter({hasText: 'Valdespino'})).toHaveCount(0);
  await page.fill('#bar-search', '');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-group', 'Джин');
  await expect(page.locator('#bar-grape')).toBeHidden();
  await expect(page.locator('#bar-strength option[value="12.5"]')).toBeDisabled();
  await page.selectOption('#bar-country', 'Япония');
  await expect(page.locator('#bar-strength option[value="43"]')).toBeDisabled();
  await page.click('#bar-reset');
  await expect(page.locator('#bar-grape')).toBeVisible();
  await page.selectOption('#bar-group', 'Винная карта');
  await expect(page.locator('#bar-strength-info')).toContainText('из 31');
});

test('filtered list and count follow changes in another tab', async ({page, context}) => {
  const other = await context.newPage();
  await Promise.all([page.goto('/bar-menu/'), other.goto('/bar-menu/')]);
  const star = '[data-favorite="bar:ginato"]';
  await page.click(star);
  await page.click('#bar-favorites');
  await expect(page.locator('#bar-count')).toHaveText('1 из 99');
  await other.click(star);
  await expect(page.locator('#bar-count')).toHaveText('0 из 99');
  await expect(page.locator(star)).toBeHidden();
});

test('guest pitch is visible immediately and controls stay outside scrolling text', async ({page}) => {
  await page.goto('/bar-menu/#ginato');
  const dialog = page.locator('#bar-lesson');
  await expect(dialog.locator('blockquote')).toBeInViewport();
  await dialog.locator('.bar-menu__scroll').evaluate(el => el.scrollTop = el.scrollHeight);
  const close = await dialog.getByRole('button', {name:'Закрыть'}).boundingBox();
  const body = await dialog.locator('.bar-menu__scroll').boundingBox();
  expect(close.y + close.height).toBeLessThanOrEqual(body.y);
  await expect(dialog.locator('h2')).toBeInViewport();
});

test('vintage strengths are opt-in and allergen information has a source', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-group', 'Винная карта');
  await page.selectOption('#bar-strength', '12.5');
  const cards = page.locator('.bar-menu-item__card:visible');
  await expect(cards).toHaveCount(1);
  await page.check('#bar-editions');
  await expect(cards.filter({hasText: 'Pfefferer'})).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#bar-editions')).toBeChecked();
  await page.click('#bar-reset');
  await expect(page.locator('#bar-editions')).not.toBeChecked();
  await page.goto('/bar-menu/#baileys');
  const block = page.locator('#bar-lesson .bar-allergens');
  await expect(block).toContainText('молоко');
  await expect(block.locator('a')).toHaveAttribute('href', /^https:\/\/www\.baileys\.com\//);
});

test('Fruko flavors and the confirmed Macallan strength are searchable', async ({page}) => {
  await page.goto('/bar-menu/');
  const cards = page.locator('.bar-menu-item__card:visible');
  await page.fill('#bar-search', 'Фруко Шульц');
  await expect(cards).toHaveCount(11);
  for (const [query, name] of [['TripleSec', 'Triple Sec'], ['Крем де Кассис', 'Crème de Cassis'],
    ['Blue Curacao', 'Blue Curaçao'], ['какао браун', 'Brown Cacao']]) {
    await page.fill('#bar-search', query);
    await expect(cards.locator('strong')).toHaveText(['Fruko Schulz ' + name]);
  }
  await page.fill('#bar-search', 'Macallan 12');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-strength', '40');
  await expect(cards.locator('strong')).toHaveText(['The Macallan Double Cask 12 Y.O.']);
  await page.selectOption('#bar-strength', '24');
  await page.fill('#bar-search', 'Fruko Cacao');
  await expect(cards.locator('strong')).toHaveText(['Fruko Schulz White Cacao', 'Fruko Schulz Brown Cacao']);
});

test('vintages share one card and only listed strengths are filterable', async ({page}) => {
  await page.goto('/bar-menu/');
  const wine = page.locator('[data-id="domini-veneti-valpolicella"]');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-group', 'Винная карта');
  await page.selectOption('#bar-strength', '12.5');
  await expect(wine).toBeHidden();
  await page.check('#bar-editions');
  await expect(wine).toBeVisible();
  await page.selectOption('#bar-strength', '13');
  await expect(wine).toBeVisible();
  await wine.locator('.bar-menu-item__card').click();
  const dialog = page.locator('#bar-lesson');
  await expect(dialog.locator('.bar-menu__profile')).toContainText('12,5–13 %');
  const vintages = dialog.locator('.bar-menu__vintages');
  await expect(vintages.locator('dl')).toBeHidden();
  await vintages.locator('summary').click();
  await expect(vintages.locator('dt')).toHaveText(['2025', '2024', '2023']);
  await expect(vintages.locator('dd')).toContainText(['12,5 %', '12,5 %', '13 %']);
  await expect(vintages.locator('a')).toHaveCount(3);
  await page.setViewportSize({width:320, height:680});
  expect(await vintages.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await page.goto('/bar-menu/#martini-asti');
  await expect(dialog.locator('.bar-menu__vintages')).toHaveCount(0);
  await expect(dialog.locator('.bar-allergens')).toContainText('E220');
  await expect(dialog.locator('.bar-allergens a')).toHaveAttribute('href', /^https:\/\/magnit\.ru\//);
});

test('dish, price limit and serving combine and persist without mixing glass and bottle prices', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.selectOption('#bar-group', 'Белое вино');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-serving', 'Бокал');
  await page.selectOption('#bar-price', 'max-1000');
  await page.selectOption('#bar-dish', 'crispy-shrimp');
  await expect(page.locator('.bar-menu-item:visible strong')).toHaveText(['Nik Weis Urban Riesling']);
  await expect(page.locator('#bar-serving option[value="Бутылка"]')).toBeDisabled();
  await page.reload();
  await expect(page.locator('#bar-dish')).toHaveValue('crispy-shrimp');
  await page.getByRole('button', {name: /Убрать фильтр.*Хрустящие креветки/}).click();
  await page.fill('#bar-search', 'креветки');
  await expect(page.locator('.bar-menu-item:visible strong')).toHaveCount(3);
  await page.click('#bar-reset');
  await expect(page.locator('#bar-count')).toHaveText('99 из 99');
});
