const {test, expect} = require('@playwright/test');

test('three separate safety notes across menu, recipes, batches and preparations', async ({page}) => {
  await page.setViewportSize({width:320,height:710});
  for (const [url, part, expected] of [
    ['/bar-menu/#baileys', 'declared', 'молоко'],
    ['/bar-menu/#martini-asti', 'risks', 'E220'],
    ['/bar-menu/#maximin-riesling', 'risks', '2025'],
    ['/bar-menu/#bombay-sapphire', 'check', 'миндаль'],
    ['/bar-menu/#fruko-schulz-cherry-brandy', 'check', 'вишнёвый сок'],
    ['/bar-menu/#macallan-12', 'check', 'после перегонки'],
    ['/bar-menu/#pedro-ximenez', 'risks', 'сульфиты'],
    ['/bar-menu/#jinro-peach', 'check', '350 мл'],
    ['/cocktails/#alexander', 'risks', 'лактоза'],
    ['/cocktails/#zombie', 'check', 'миндаль'],
    ['/cocktails/#bloody-mary', 'check', 'анчоусы'],
    ['/cocktails/#vesper', 'risks', 'сульфиты'],
    ['/signature-cocktails/#spicy-daisy', 'check', 'Альбумин'],
    ['/signature-cocktails/#sage-sour', 'declared', 'киви'],
    ['/signature-cocktails/#toasted-highball', 'declared', 'кокос'],
    ['/tools/premixes/#nut-fashion', 'declared', 'грецкий орех'],
    ['/tools/preparations/#whisky-walnut', 'declared', 'грецкий орех']
  ]) {
    await page.goto(url);
    const panel = page.locator('.bar-allergens:visible');
    await expect(panel.locator('.bar-allergens__label')).toHaveText([
      'Аллергены', 'Дополнительные факторы риска', 'Требует уточнения'
    ]);
    await expect(panel.locator('[data-part="' + part + '"]')).toContainText(expected);
    await expect(panel.locator('[data-part="check"]')).toContainText('перекрёстного контакта');
    if (part !== 'declared') await expect(panel.locator('[data-part="declared"]')).not.toContainText(expected);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test('conflicting bottle references remain accessible together', async ({page}) => {
  await page.goto('/bar-menu/#frapin-vs');
  const notice = page.locator('#bar-lesson .bar-allergens');
  await expect(notice.locator('[data-part="risks"]')).toContainText('сульфиты');
  await expect(notice.locator('a')).toHaveText(['tesco.com', 'masterofmalt.com']);
  await page.goto('/bar-menu/#pere-magloire-vsop');
  await expect(notice.locator('[data-part="risks"]')).toContainText('сульфиты');
  await expect(notice).not.toContainText(/молок|молоч|яйц|яич/i);
  await expect(notice.locator('a')).toHaveText(['hanseaten-select.de', 'weisshaus.de']);
  await page.goto('/bar-menu/#torres-10');
  await expect(notice.locator('[data-part="risks"]')).toContainText('сульфиты');
  await expect(notice).not.toContainText(/миндал|орех/i);
  await expect(notice.locator('a')).toHaveAttribute('href', /^https:\/\/www\.weinquelle\.com\//);
});

test('switching premixes drops the previous warning', async ({page}) => {
  await page.goto('/tools/premixes/#nut-fashion');
  const notice = page.locator('#premix-allergens');
  await expect(notice).toContainText('грецкий орех');
  await page.selectOption('#premix-recipe', 'clove-punch');
  await expect(notice).not.toContainText('грецкий орех');
  await expect(notice).toContainText('Нет подтверждённых данных');
  await expect(notice.locator('.bar-allergens__label')).toHaveCount(3);
});
