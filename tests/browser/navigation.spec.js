const {test, expect} = require('@playwright/test');

test('compact desktop banner and branded 404 with usable navigation at any depth', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/');
  await expect(page.locator('h1.banner__title_catalog')).toHaveText('Теория');
  await expect(page.locator('.topic-card')).toHaveCount(18);
  const height = (await page.locator('.banner').boundingBox()).height;
  await page.goto('/cocktails/');
  expect((await page.locator('.banner').boundingBox()).height).toBe(height);
  const response = await page.goto('/missing/topics/old-link/');
  expect(response.status()).toBe(404);
  await expect(page.locator('.not-found h1')).toHaveText('Страница не найдена');
  await expect(page.locator('.header .brand__mark')).toHaveCSS('background-image', /mark\.svg/);
  await expect(page.locator('.not-found nav a')).toHaveCount(7);
  await page.click('.not-found__home');
  await expect(page.locator('h1')).toHaveText('Теория');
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

test('favorites stay to the right of global search and outside the tools menu', async ({page}) => {
  await page.goto('/');
  for (const width of [320, 375, 390, 430, 768, 1161, 1280, 1440]) {
    await page.setViewportSize({width, height: 800});
    await expect(page.locator('.header__toggle')).toBeVisible({visible: width <= 760});
    await page.evaluate(() => document.fonts.ready);
    const search = await page.locator('.header__search').boundingBox();
    const saved = page.getByRole('link', {name: 'Избранное', exact: true});
    await expect(saved).toBeVisible();
    const box = await saved.boundingBox();
    const lens = await page.locator('.header__search svg').boundingBox();
    const star = await saved.locator('svg').boundingBox();
    expect(lens).toMatchObject({width: 22, height: 22});
    expect(star).toMatchObject({width: lens.width, height: lens.height, y: lens.y});
    expect(box.x).toBeGreaterThanOrEqual(search.x + search.width - .1);
    expect(box.x - search.x - search.width).toBeLessThan(16);
    expect(box.y).toBeCloseTo(search.y, 0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect((await page.locator('.header').boundingBox()).height).toBeLessThan(width > 760 && width < 1200 ? 115 : 80);
  }
  await page.click('.header__favorites');
  await expect(page.locator('.header__favorites')).toHaveAttribute('aria-current', 'page');
  await page.locator('.header__nav a').first().click();
  await expect(page.locator('#query')).toBeVisible();
});

test('theory keeps the old bookmark, filters topics and only lists recent lessons', async ({page}) => {
  await page.goto('/tools/premixes/#clove-punch');
  await expect(page.locator('#premix-result')).toBeVisible();
  await page.goto('/topics/coffee/');
  await page.goto('/#obuchenie');
  await expect(page.locator('#result-count')).toHaveText('18 из 18');
  await page.locator('.library__recent summary').click();
  await expect(page.locator('.library__recent a')).toHaveText(['Кофе']);
  await page.getByRole('button', {name: 'Кофе и чай', exact: true}).click();
  await expect(page.locator('#result-count')).toHaveText('2 из 18');
  await page.fill('#query', 'эспрессо');
  await expect(page.locator('[data-card]:visible')).toHaveCount(1);
  await page.locator('[data-favorite="topic:coffee"]').click();
  await page.locator('.header__favorites').click();
  await expect(page.locator('.favorites h2')).toHaveText('Теория · 1');
  await expect(page.locator('.favorites a')).toHaveText('Кофе');
});
