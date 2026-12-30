const {test, expect} = require('@playwright/test');

test('search from a lesson reaches a bottle, a cocktail, and both saved items', async ({page}) => {
  await page.goto('/topics/gin/');
  await page.click('.header__search');
  const search = page.locator('.directory');
  await search.locator('input').fill('кампари');
  await expect(search.locator('a[href$="/topics/amaro/"]')).toBeVisible();
  await expect(search.locator('a[href$="/cocktails/#americano"]')).toBeVisible();
  await search.getByRole('link', {name: 'Campari', exact: true}).click();
  const bottle = page.locator('#bar-lesson');
  await bottle.locator('.favorite').click();
  await bottle.locator('.directory__photo').click();
  await expect(page.locator('.directory__viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bottle).toBeVisible();
  await expect(bottle.locator('.bar-menu__cocktails')).toContainText('Используется в наших рецептах');
  await bottle.locator('.bar-menu__cocktails summary').click();
  await bottle.locator('a[href$="/cocktails/#negroni"]').click();
  await page.locator('#recipe .favorite').click();
  await page.click('.recipe__photo');
  await expect(page.locator('.directory__viewer img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('.header__favorites');
  await expect(page).toHaveURL(/\/favorites\/$/);
  await expect(page.locator('.tabs')).toHaveCount(0);
  await expect(page.locator('.banner__title')).toHaveText('Избранное');
  const links = page.locator('.favorites a');
  await expect(links).toHaveCount(2);
  await page.fill('.favorites input', 'джин');
  await expect(links).toHaveText('Негрони / Negroni');
  await page.click('.favorites .favorite');
  await page.goto('/tools/favorites/');
  await expect(links).toHaveText('Campari');
  await links.click();
  await expect(page.locator('#bar-name')).toHaveText('Campari');
});

test('missing photo keeps the recipe usable and reports the failure', async ({page}) => {
  await page.route('**/cocktail-photos/**', route => route.abort());
  await page.goto('/cocktails/#negroni');
  await expect(page.locator('.directory__photo')).toHaveText('Фото недоступно');
  await expect(page.locator('.recipe__ingredients')).toContainText('Кампари');
});

test('mobile menu closes outside, on Escape and when switching to desktop', async ({page}) => {
  await page.goto('/');
  const nav = page.locator('.header__nav');
  const toggle = page.locator('.header__toggle');
  await expect(nav).toBeHidden();
  await toggle.click();
  await expect(nav).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.locator('h1').click();
  await expect(nav).toBeHidden();
  await page.setViewportSize({width: 1440, height: 900});
  await expect(nav).toBeVisible();
  await expect(toggle).toBeHidden();
});

test('review links, lemonade history and premix deep links', async ({page}) => {
  await page.goto('/signature-cocktails/#spicy-daisy');
  await expect(page.locator('.recipe__ingredients a[href$="#foam-banana-vanilla"]')).toBeVisible();
  await expect(page.locator('.recipe__reviews')).toHaveCount(0);
  await page.goto('/tools/premixes/#nut-fashion');
  await expect(page.locator('#premix-recipe')).toHaveValue('nut-fashion');
  await expect(page.locator('#premix-ingredients a[href$="#whisky-walnut"]')).toBeVisible();
  await expect(page.locator('#premix-reviews')).toBeEmpty();
  await page.goto('/signature-cocktails/?volume=1000#lemonade-peach-cherry');
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
  await page.getByRole('button', {name: /350 мл/}).click();
  await expect(page).toHaveURL(/volume=350#lemonade-peach-cherry/);
  await page.goBack();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
  await page.goForward();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 350 мл');
  await page.click('.cocktails__back');
  await expect(page).not.toHaveURL(/volume=/);
});

test('global search ranks names and aliases before ingredients and lessons, ignoring punctuation', async ({page}) => {
  await page.goto('/');
  await page.click('.header__search');
  const field = page.locator('.directory input');
  const links = page.locator('.directory li a');
  await field.fill('--- !!!');
  await expect(page.locator('.directory__status')).toContainText('Ищите');
  await expect(links).toHaveCount(0);
  await field.fill('КамПари');
  await expect(links.first()).toHaveText('Campari');
  const urls = await links.evaluateAll(items => items.map(item => item.href));
  expect(urls.findIndex(url => url.endsWith('#negroni'))).toBeLessThan(urls.findIndex(url => url.endsWith('/topics/amaro/')));
  expect(urls.some(url => url.endsWith('#negroni'))).toBe(true);
  await field.fill('мартини');
  await expect(links.first()).toHaveText(/^Martini /);
  await field.fill('  negroni!');
  await expect(links.first()).toHaveText('Негрони / Negroni');
  await field.fill('…');
  await expect(links).toHaveCount(0);
});

test('global wine search distinguishes grape names and cognac crus', async ({page}) => {
  await page.goto('/');
  await page.click('.header__search');
  const results = page.locator('.directory__items a[href*="bar-menu/"]');
  for (const word of ['шампанское','Champagne']) {
    await page.fill('.directory input', word);
    await expect(results.filter({hasText: 'Moët'})).toHaveCount(1);
    await expect(results.filter({hasText: 'Frapin'})).toHaveCount(0);
  }
  await page.fill('.directory input', 'Пино');
  await expect(results.filter({hasText: 'Priara'})).toHaveCount(1);
  await expect(results.filter({hasText: 'Valdespino'})).toHaveCount(0);
  await page.fill('.directory input', 'Grande Champagne');
  await expect(results.filter({hasText: 'Frapin VS 1270'})).toHaveCount(1);
});

for (const [path, filter] of [
  ['/cocktails/', '#cocktail-favorites'],
  ['/signature-cocktails/', '#cocktail-favorites'],
  ['/tools/preparations/', '#prep-favorites']
]) {
  test('favorites update between open tabs on ' + path, async ({page, context}) => {
    const other = await context.newPage();
    await Promise.all([page.goto(path), other.goto(path)]);
    const first = page.locator('main [data-favorite]').first();
    await first.click();
    const key = await first.getAttribute('data-favorite');
    await page.check(filter);
    const star = '[data-favorite="' + key + '"]';
    await expect(page.locator(star).first()).toBeVisible();
    await other.locator(star).first().click();
    await expect(page.locator(star).first()).toBeHidden();
  });
}

test('dish search separates recommendations and matches the local menu', async ({page}) => {
  await page.goto('/bar-menu/');
  const titles = page.locator('.bar-menu-item:visible strong');
  await page.fill('#bar-search', 'фондан');
  await expect(titles).toHaveCount(20);
  await page.click('.header__search');
  const dialog = page.locator('.directory');
  await dialog.locator('input').fill('фондан');
  const recommendations = dialog.locator('section').filter({hasText: 'Сочетается с блюдом'});
  await expect(recommendations.locator('a')).toHaveText(await titles.allTextContents());
  for (const value of ['том ям', 'том-ям', 'томям']) {
    await dialog.locator('input').fill(value);
    await expect(dialog.locator('a')).toHaveText(['Nik Weis Urban Riesling']);
  }
  await dialog.locator('input').fill('белое вино креветки');
  await expect(recommendations.locator('a').filter({hasText: 'Nik Weis Urban Riesling'})).toHaveCount(1);
  await dialog.locator('input').fill('торфяной');
  await expect(dialog.locator('a[href*="bar-menu/"]').filter({hasText:'Laphroaig'})).toHaveCount(1);
  await dialog.locator('.directory__close').click();
  await page.fill('#bar-search', 'дымный');
  await expect(titles.filter({hasText: 'Laphroaig'})).toHaveCount(1);
});
