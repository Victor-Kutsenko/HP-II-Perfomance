const {test, expect} = require('@playwright/test');

test('tool tabs and panels share the banner edges and calculator controls align', async ({page}) => {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({width, height: 850});
    let firstTabs;
    for (const [tool, panel] of [
      ['premixes', '.premixes'], ['preparations', '.preparations__entry']
    ]) {
      await page.goto('/tools/' + tool + '/');
      await page.locator(panel).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const {x, width: contentWidth} = await page.locator('.banner .wrap').boundingBox();
      const tabs = await page.locator('.tabs').boundingBox();
      firstTabs ??= tabs;
      expect(tabs).toEqual(firstTabs);
      for (const box of [tabs, await page.locator(panel).first().boundingBox()]) {
        expect(box).toMatchObject({x, width: contentWidth});
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, tool + ' at ' + width + 'px').toBe(0);
      if (tool === 'preparations') await page.click('#sugar-syrup summary');
      const fields = tool === 'premixes' ? '#premix-volume, #premix-unit' :
        '#sugar-syrup .preparations__target, #sugar-syrup .preparations__unit';
      const [amount, unit] = await page.locator(fields).evaluateAll(nodes =>
        nodes.map(node => ({top: node.getBoundingClientRect().top, height: node.offsetHeight})));
      expect(unit).toEqual(amount);
      if (tool === 'premixes' && width >= 768) {
        const recipe = await page.locator('#premix-recipe').boundingBox();
        expect(recipe.y).toBeCloseTo(amount.top, 0);
        expect(recipe.height).toBe(amount.height);
      }
    }
  }
});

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

test('narrow recipes keep amounts below names and actions clear of the text at double size', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  for (const route of ['/cocktails/#negroni', '/signature-cocktails/?volume=1000#lemonade-peach-cherry']) {
    await page.goto(route);
    const rows = page.locator('.recipe__ingredients dl > div');
    const first = rows.first();
    await expect(page.getByRole('link', {name: 'К списку', exact: true})).toBeVisible();
    expect(await first.locator('dt').evaluate(el =>
      el.getBoundingClientRect().top === el.nextElementSibling.getBoundingClientRect().top)).toBe(true);
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = '200%';
      await document.fonts.ready;
    });
    await first.evaluate(row => row.scrollIntoView({block: 'center'}));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    for (const row of await rows.all()) {
      const name = await row.locator('dt').boundingBox();
      const amount = await row.locator('dd').boundingBox();
      expect(name.width).toBeGreaterThan(200);
      expect(amount.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    }

    const back = page.getByRole('link', {name: 'Назад', exact: true});
    const star = page.locator('#recipe').getByRole('button', {name: /^Избранное — /});
    const top = page.getByRole('button', {name: 'Наверх'});
    for (const button of [back, star, top]) {
      await expect(button).toBeInViewport({ratio: .99});
      expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    }
    const [left, middle, right] = await Promise.all([back, star, top].map(button => button.boundingBox()));
    expect(left.x + left.width).toBeLessThan(middle.x);
    expect(middle.x + middle.width).toBeLessThan(right.x);
    expect(right.y).toBeGreaterThanOrEqual(left.y);
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', 'true');
    expect(await star.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    await back.click();
    await expect(page.locator('#catalog')).toBeVisible();
  }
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

test('bottle shortcuts, saved filter, search and return from the photo', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.fill('#bar-search','молоко');
  const card = page.locator('[data-id="baileys"]');
  await card.locator('.favorite').click();
  await page.click('#bar-favorites');
  await card.locator('.bar-menu-item__card').click();
  await page.click('#bar-lesson .directory__photo');
  await page.keyboard.press('Escape');
  await expect(page.locator('.directory__viewer')).toHaveCount(0);
  await page.click('#bar-lesson .bar-menu__status');
  await expect(page.locator('#bar-evidence')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#bar-lesson')).toBeHidden();
  await page.reload();
  await expect(page.locator('#bar-favorites')).toHaveAttribute('aria-pressed','true');
  await expect(card).toBeVisible();
  await page.goto('/tools/premixes/');
  await page.fill('#premix-volume','900');
  await expect(page.locator('#premix-ingredients dd')).toHaveText(['400 мл','500 мл']);
});
