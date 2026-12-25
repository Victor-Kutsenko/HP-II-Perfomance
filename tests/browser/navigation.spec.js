const {test, expect} = require('@playwright/test');

test('compact desktop banner and branded 404 with usable navigation at any depth', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');
  const {height} = await page.locator('.hero').boundingBox();
  expect(height).toBeGreaterThanOrEqual(230);
  expect(height).toBeLessThanOrEqual(260);
  const response = await page.goto('/missing/topics/old-link/');
  expect(response.status()).toBe(404);
  await expect(page.locator('.not-found h1')).toHaveText('Страница не найдена');
  await expect(page.locator('.header .brand__mark')).toHaveCSS('background-image', /mark\.svg/);
  await expect(page.locator('.not-found nav a')).toHaveCount(7);
  await page.click('.not-found__home');
  await expect(page.locator('.hero')).toBeVisible();
});

test('search returns on upward scroll without replacing the input or covering favorites', async ({page}) => {
  await page.setViewportSize({width: 320, height: 650});
  for (const [route, field] of [['/bar-menu/', '#bar-search'], ['/cocktails/', '#cocktail-search'],
    ['/signature-cocktails/', '#cocktail-search'], ['/tools/preparations/', '#prep-search'], ['/', '#query']]) {
    await page.goto(route);
    await page.waitForFunction(() => document.documentElement.scrollHeight > 1650);
    const search = page.locator(field);
    await page.evaluate(() => new Promise(resolve => {
      window.addEventListener('scroll', () => resolve(), {once: true});
      window.scrollTo(0, 1000);
    }));
    await expect.poll(() => search.evaluate(input => input.getBoundingClientRect().bottom)).toBeLessThan(0);
    await page.evaluate(() => scrollTo(0, 750));
    await expect(search).toBeInViewport();
    const top = page.locator('.page__top');
    await expect(top).toBeInViewport();
    const box = await search.boundingBox();
    expect(box.x + box.width).toBeLessThan((await top.boundingBox()).x);
    await top.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(top).toBeHidden();
  }
});

test('fixed mobile actions toggle favorites and return to the filtered list', async ({page}) => {
  for (const [route, id] of [['/cocktails/', 'negroni'], ['/signature-cocktails/', 'clove-punch']]) {
    await page.goto(route);
    await page.fill('#cocktail-search', id.replace('-', ' '));
    await page.click('a[href="#' + id + '"]');
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const star = page.locator('#recipe .favorite');
    await expect(star).toBeInViewport();
    await expect(page.locator('.cocktails__back')).toBeInViewport();
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', {name: 'К списку', exact: true}).click();
    await expect(page.locator('#cocktail-search')).toHaveValue(id.replace('-', ' '));
    await expect(page.locator('.cocktails__grid .favorite:visible').first()).toHaveAttribute('aria-pressed', 'true');
  }
});
