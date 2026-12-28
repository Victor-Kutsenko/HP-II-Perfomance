const {test, expect} = require('@playwright/test');

for (const [path, file, query, item] of [
  ['/cocktails/', 'cocktails', 'негрони', '.cocktails__link'],
  ['/signature-cocktails/', 'signature-cocktails', 'клоу', '.cocktails__link'],
  ['/tools/preparations/', 'preparation-recipes', 'сахар', '.preparations__entry']
]) {
  test('slow catalog keeps the search and controls in place on ' + path, async ({page}) => {
    await page.setViewportSize({width: 320, height: 640});
    await page.emulateMedia({reducedMotion: 'reduce'});
    const pending = new Promise(resolve => page.route('**/' + file + '.json*', resolve));
    await page.goto(path);
    const route = await pending;
    const results = page.locator('.catalog__results');
    const favorite = page.locator('.catalog__controls .favorite-filter');
    await expect(results).toHaveAttribute('aria-busy', 'true');
    await expect(results).toHaveCSS('animation-name', 'none');
    await expect(favorite).toHaveText('Только избранные');
    await page.evaluate(() => document.fonts.ready);
    const before = await favorite.boundingBox();
    expect(before.height).toBeGreaterThanOrEqual(44);
    const search = page.locator('main .search__input');
    await search.fill(query);
    await route.continue();
    await expect(results).toHaveAttribute('aria-busy', 'false');
    await expect(search).toHaveValue(query);
    await expect(page.locator(item + ':visible').first()).toBeVisible();
    const visible = await page.locator(item + ':visible').count();
    await expect(page.locator('.catalog__count')).toHaveText(new RegExp('^' + visible + ' из [0-9]+$'));
    expect(await favorite.boundingBox()).toEqual(before);
    await favorite.click();
    await expect(page.locator('.catalog__count')).toHaveText(/^0 из /);
    await expect(page.locator(item + ':visible')).toHaveCount(0);
  });
}

test('failed loads clear the placeholder and keep the error visible', async ({page}) => {
  await page.route('**/*.json*', route => route.abort());
  for (const [path, message] of [
    ['/cocktails/', '#cocktail-error'], ['/tools/preparations/', '#prep-status'],
    ['/tools/premixes/', '#premix-status']
  ]) {
    await page.goto(path);
    await expect(page.locator(message)).toContainText('Не удалось загрузить');
    await expect(page.locator('main [aria-busy=true]')).toHaveCount(0);
    await expect(page.locator(message)).toBeInViewport();
  }
});

test('premix controls stay put and a normal shortfall uses the standard text color', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  const pending = new Promise(resolve => page.route('**/premix-recipes.json*', resolve));
  await page.goto('/tools/premixes/#clove-punch');
  const route = await pending;
  await page.evaluate(() => document.fonts.ready);
  const volume = page.locator('#premix-volume');
  const before = await volume.boundingBox();
  await route.continue();
  await expect(page.locator('#premix-total')).toHaveText('599,9 мл');
  const standardColor = await page.locator('body').evaluate(el => getComputedStyle(el).color);
  await expect(page.locator('#premix-total')).toHaveCSS('color', standardColor);
  expect((await volume.boundingBox()).y).toBeCloseTo(before.y, 0);
});
