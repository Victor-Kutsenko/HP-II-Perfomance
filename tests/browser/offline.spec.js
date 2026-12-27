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
  await page.goto('/signature-cocktails/#tea-mandarin-spices');
  await expect(page.locator('.recipe__photo')).toHaveAttribute('src', /tea-mandarin-spices\.webp\?v=/);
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

test('offline metadata survives navigation and deleting only this copy preserves favorites', async ({page}) => {
  await page.goto('/bar-menu/');
  const controls = page.locator('.offline__controls');
  await page.locator('[data-favorite="bar:ginato"]').click();
  await page.evaluate(() => caches.open('hp-bar:other:example').then(() => true));
  await controls.getByRole('button', {name: /Сохранить/}).click();
  const info = controls.locator('.offline__info');
  await expect(info).toContainText('Обновлено', {timeout: 20000});
  const first = await info.textContent();
  expect(first).toContain('Версия ' + require('../../package.json').version);
  await page.reload();
  await expect(info).toHaveText(first);
  page.once('dialog', dialog => dialog.accept());
  await controls.getByRole('button', {name: /Удалить/}).click();
  await expect(controls).toContainText('Офлайн-копия удалена');
  await expect(controls.getByRole('button', {name:/Сохранить/})).toBeVisible();
  expect(await page.evaluate(() => caches.keys())).toEqual(['hp-bar:other:example']);
  await page.reload();
  await expect(page.locator('[data-favorite="bar:ginato"]')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});
