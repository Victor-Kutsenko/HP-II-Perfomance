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
  await bottle.locator('.directory__related summary').click();
  await bottle.locator('a[href$="/cocktails/#negroni"]').click();
  await page.locator('#recipe .favorite').click();
  await page.click('.recipe__photo');
  await expect(page.locator('.directory__viewer img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('.header__toggle');
  await page.click('.header__tools summary');
  await page.click('.header__dropdown a[href$="favorites/"]');
  const links = page.locator('.favorites a');
  await expect(links).toHaveCount(2);
  await page.fill('.favorites input', 'джин');
  await expect(links).toHaveText('Негрони / Negroni');
  await page.click('.favorites .favorite');
  await page.reload();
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
  await expect(page.locator('.recipe__reviews a[href$="#foam-banana-vanilla"]')).toBeVisible();
  await page.goto('/tools/premixes/#nut-fashion');
  await expect(page.locator('#premix-recipe')).toHaveValue('nut-fashion');
  await expect(page.locator('#premix-reviews a[href$="#whisky-walnut"]')).toBeVisible();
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
