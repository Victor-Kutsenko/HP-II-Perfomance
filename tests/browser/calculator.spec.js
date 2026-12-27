const {test, expect} = require('@playwright/test');

test('an unknown premix never calculates a default or a saved recipe, including on Back', async ({page}) => {
  const selector = page.locator('#premix-recipe');
  const volume = page.locator('#premix-volume');
  const error = page.locator('#premix-status');
  const result = page.locator('#premix-result');
  await page.goto('/tools/premixes/#missing');
  await expect(error).toContainText('Выбери премикс');
  await expect(selector).toHaveValue('');
  await expect(volume).toBeDisabled();
  await expect(result).toBeHidden();

  await selector.selectOption('nut-fashion');
  await volume.fill('750');
  await expect(error).toBeEmpty();
  await expect(page.locator('#premix-total')).toHaveText('749,9 мл');
  await page.goBack();
  await expect(error).toContainText('не найден');
  await expect(selector).toHaveValue('');
  await expect(result).toBeHidden();
  await expect(page.locator('#premix-favorite, #premix-related, #premix-reviews')).toHaveText(['', '', '']);
  await page.reload();
  await expect(error).toContainText('не найден');
  await expect(result).toBeHidden();
  await page.goForward();
  await expect(selector).toHaveValue('nut-fashion');
  await expect(volume).toHaveValue('750');
  await expect(result).toBeVisible();
});

test('the first premix can be chosen explicitly and restored from a hashless history entry', async ({page}) => {
  await page.goto('/tools/premixes/');
  const selector = page.locator('#premix-recipe');
  await expect(selector).toHaveValue('clove-punch');
  await selector.selectOption('nut-fashion');
  await page.goBack();
  await expect(selector).toHaveValue('clove-punch');
  await page.goto('/tools/premixes/#gone');
  await expect(selector).toHaveValue('');
  await selector.selectOption('clove-punch');
  await expect(page.locator('#premix-total')).toHaveText('599,9 мл');
  await expect(page.locator('#premix-status')).toBeEmpty();
});

test('a narrow screen fits the Russian premix name beside the star and keeps English visible', async ({page}) => {
  await page.setViewportSize({width: 320, height: 800});
  await page.goto('/signature-cocktails/premixes/#toasted-highball');
  await page.click('#premix-favorite button');
  const selector = page.locator('#premix-recipe');
  await expect(selector.locator('option:checked')).toHaveText('★ Тоустед Хайболл');
  await expect(page.locator('#premix-english')).toBeVisible();
  await expect(page.locator('#premix-english')).toHaveText('Toasted Highball');
  // Exercise 305px of content even on systems with overlay scrollbars.
  const gutter = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
  for (const width of new Set([320, Math.min(320, 305 + gutter)])) {
    await page.setViewportSize({width, height: 800});
    const remaining = await selector.evaluate(async select => {
      await document.fonts.ready;
      const style = getComputedStyle(select);
      const context = document.createElement('canvas').getContext('2d');
      context.font = style.font;
      // The custom arrow sits inside padding-right. Only native selects need extra space.
      const arrow = style.appearance === 'none' ? 0 : 20;
      const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - arrow;
      return available - context.measureText(select.selectedOptions[0].textContent).width;
    });
    expect(remaining, 'Space after the selected name at ' + width + 'px').toBeGreaterThanOrEqual(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  }
});

test('premix warnings keep results and distinguish an exact shortfall from an upper bound', async ({page}) => {
  await page.goto('/tools/premixes/#nut-fashion');
  const volume = page.locator('#premix-volume');
  const warning = page.locator('#premix-warning');
  const rounding = page.locator('#premix-rounding');
  await volume.fill('750');
  await expect(rounding).toContainText('на 0,1 мл меньше');
  await page.selectOption('#premix-unit', '1000');
  await expect(rounding).toContainText('на 0,1 мл меньше');
  await volume.fill('0,9');
  await expect(rounding).toContainText('совпадает');
  await volume.fill('5');
  await expect(warning).toBeHidden();
  await volume.fill('5,001');
  await expect(warning).toContainText('от 100 мл до 5 л');
  await expect(page.locator('#premix-total')).toBeVisible();
  await volume.fill('0,0001');
  await expect(warning).toContainText('«<»');
  await expect(page.locator('#premix-total')).toHaveText('< 0,2 мл');
  await expect(rounding).toContainText('верхняя граница');
  await volume.fill('0,1');
  await expect(warning).toBeHidden();
});

test('missing preparation links recover via search and preserve legacy links', async ({page}) => {
  await page.goto('/tools/preparations/#gone');
  await expect(page.locator('#prep-status')).toContainText('не найдена');
  await expect(page.locator('.preparations__card[open]')).toHaveCount(0);
  await page.fill('#prep-search', 'перце');
  await expect(page.locator('#prep-status')).toBeEmpty();
  await expect(page).not.toHaveURL(/#gone/);
  await page.goto('/tools/preparations/#prep-29');
  await expect(page.locator('#gin-pepper[open]')).toBeVisible();
  await page.goto('/tools/preparations/#missing');
  await expect(page.locator('#prep-status')).toContainText('не найдена');
  await expect(page.locator('.preparations__card[open]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('#prep-status')).toBeEmpty();
  await expect(page.locator('#gin-pepper[open]')).toBeVisible();
});

for (const [id, range] of [['sugar-syrup', 'от 50 мл до 10 л'], ['walnut-chocolate', 'от 50 г до 10 кг']]) {
  test('preparation warnings preserve valid doses for ' + id, async ({page}) => {
    await page.goto('/tools/preparations/#' + id);
    const card = page.locator('#' + id);
    const target = card.locator('.preparations__target');
    const warning = card.locator('.calculator__warning');
    await target.fill('0,1');
    await expect(warning).toContainText(range);
    await expect(warning).toContainText('«<»');
    await expect(card.locator('.calculator__total')).toBeVisible();
    await target.fill('50');
    await expect(warning).toBeHidden();
    await card.locator('select').selectOption('1000');
    await expect(target).toHaveValue('0,05');
    await expect(warning).toBeHidden();
    await target.fill('10.001');
    await expect(warning).toContainText(range);
    await expect(card.locator('.calculator__total')).toBeVisible();
    await target.fill('10');
    await expect(warning).toBeHidden();
  });
}
