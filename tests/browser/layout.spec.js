const {test, expect} = require('@playwright/test');

// Check the visual structure in CI even on machines without a local screenshot set.
for (const [width, columns] of [[375, 1], [768, 2], [1440, 3]]) {
  test('bar layout at ' + width + 'px', async ({page}) => {
    await page.setViewportSize({width, height: 850});
    await page.goto('/bar-menu/');
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('.bar-menu__group').first().locator('.bar-menu-item');
    const boxes = await cards.evaluateAll(items => items.map(item => {
      const price = item.querySelector('.bar-menu-item__prices').getBoundingClientRect();
      const star = item.querySelector('.favorite').getBoundingClientRect();
      return {top: item.getBoundingClientRect().top, gap: star.left - price.right};
    }));
    expect(boxes.filter(box => box.top === boxes[0].top)).toHaveLength(columns);
    expect(boxes.every(box => box.gap >= 0)).toBe(true);
    expect(boxes[0].top).toBeLessThan(560);
    const header = await page.locator('.header').boundingBox();
    expect(header.height).toBeLessThan(width === 768 ? 115 : 80);
    if (process.env.HP_SCREENSHOTS === '1') {
      await expect(page).toHaveScreenshot('bar-' + width + '.png', {maxDiffPixelRatio: 0.002});
    }
    await page.click('#bar-filters summary');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.goto('/tools/premixes/');
    const tabs = await page.locator('.tabs__link').evaluateAll(links => links.map(a => a.offsetTop));
    expect(new Set(tabs).size).toBe(1);
  });
}
