const {test, expect} = require('@playwright/test');

test('saving is optional and covers unvisited pages, recipe photos and calculations', async ({page, context}) => {
  await page.goto('/tools/premixes/');
  const controls = page.locator('.offline__controls');
  await expect(controls).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(all => all.length))).toBe(0);
  await controls.getByRole('button').click();
  await expect(controls).toContainText('Справочник сохранён', {timeout: 20000});
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.locator('.offline')).toBeHidden();
  await context.setOffline(true);
  await expect(page.locator('.offline')).toContainText('Цены и рецепты могут устареть');

  await page.goto('/tools/preparations/?from=offline#gin-pepper');
  await expect(page.locator('#gin-pepper[open]')).toBeVisible();
  await page.goto('/cocktails/#negroni');
  await page.locator('.recipe__photo').evaluate(image => image.decode());
  await page.goto('/tools/premixes/index.html');
  await page.selectOption('#premix-recipe', 'nut-fashion');
  await page.fill('#premix-volume', '750');
  await expect(page.locator('#premix-ingredients dd')).toHaveText(['416,6 мл', '333,3 мл']);
  await page.goto('/bar-menu/');
  await expect(page.locator('.offline__warning')).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator('.offline__warning')).toBeHidden();
});
