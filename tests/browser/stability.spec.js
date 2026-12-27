const {test, expect} = require('@playwright/test');

test('stale links and incorrect volumes require an explicit choice', async ({page}) => {
  for (const section of ['cocktails', 'signature-cocktails', 'bar-menu']) {
    await page.goto('/' + section + '/#unknown-drink');
    const warning = page.locator('.missing-link');
    await expect(warning).toBeVisible();
    await warning.locator('a').click();
    await expect(warning).toBeHidden();
  }
  await page.goto('/signature-cocktails/?volume=500#lemonade-peach-cherry');
  await expect(page.locator('#recipe')).toContainText('Выбери объём');
  await expect(page.locator('.recipe__ingredients')).toHaveCount(0);
  await page.getByRole('button', {name:'Графин · 1 л'}).click();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
});

test('photo failure and spelling variants keep the signature recipe usable', async ({page}) => {
  await page.route('**/cocktail-photos/**', route => route.abort());
  await page.goto('/signature-cocktails/');
  await page.fill('#cocktail-search','спайзи дейзи');
  await page.locator('.cocktails__link').click();
  await expect(page.locator('.directory__photo')).toHaveText('Фото недоступно');
  await expect(page.locator('.recipe__ingredients')).toBeVisible();
  await expect(page.locator('[data-allergen]')).toBeVisible();
});
