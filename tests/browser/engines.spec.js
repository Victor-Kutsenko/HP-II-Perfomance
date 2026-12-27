const {test, expect} = require('@playwright/test');

test('search, zoom and keyboard navigation on a small display', async ({page}) => {
  await page.setViewportSize({width: 375, height: 610});
  await page.goto('/');
  await page.click('.header__search');
  await page.fill('.directory input', 'черри шерри');
  await page.locator('.directory a[href$="signature-cocktails/#cherry-sherry"]').click();
  await page.locator('#recipe img').click();
  await expect(page.locator('.directory__viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.directory__viewer')).toHaveCount(0);
  await page.click('.cocktails__back');
  await expect(page.locator('#catalog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('saved offline recipes, portion switch and history', async ({page,context}) => {
  await page.goto('/');
  await page.locator('.offline__controls button').first().click();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto('/signature-cocktails/?volume=1000#lemonade-peach-cherry');
  await page.locator('#recipe .recipe__photo').evaluate(image=>image.decode());
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
  await page.getByRole('button',{name: 'Банка · 350 мл'}).click();
  await page.goBack();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
});
