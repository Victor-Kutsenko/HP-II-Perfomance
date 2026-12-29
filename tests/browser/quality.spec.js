const {test, expect} = require('@playwright/test');

test('search explains evidence, dishes and ingredients separately', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.fill('#bar-search', 'молоко');
  await expect(page.locator('[data-id="baileys"]')).toBeVisible();
  await page.fill('#bar-search', 'сульфиты');
  await expect(page.locator('[data-id="torres-10"]')).toBeVisible();
  await page.click('.header__search');
  for (const [term,id,reason] of [['молоко','baileys','Подтверждено'],['сульфиты','torres-10','Фактор риска'],
    ['том ям','nik-weis-urban-riesling','Том-ям'],['кампари','negroni','В составе']]) {
    await page.fill('.directory input',term);
    const row = page.locator('.directory li').filter({has:page.locator('a[href$="#'+id+'"]')});
    await expect(row).toContainText(reason);
    if (term === 'молоко') await expect(row.locator('xpath=../..').locator('h3')).toContainText('Сведения об аллергенах');
  }
});

test('filter by priority, scroll to the evidence and distinguish the serving', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-composition', 'priority');
  await expect(page.locator('#bar-show')).toHaveText('Показать 9 напитков');
  await page.locator('#bar-show').scrollIntoViewIfNeeded();
  await page.click('#bar-show');
  await expect(page.locator('#bar-filters summary')).toBeFocused();
  await expect(page.locator('#bar-search')).toBeInViewport();
  await expect(page.locator('.search_pinned')).toHaveCount(0);
  await page.click('[data-id="torres-10"] .bar-menu-item__card');
  const summary = page.locator('#bar-lesson .bar-menu__status');
  await expect(summary).toBeInViewport();
  await expect(summary).toContainText('Первоочередная сверка');
  await summary.click();
  await expect(page.locator('#bar-lesson .bar-allergens')).toBeFocused();
  await expect(page.locator('#bar-lesson .bar-allergens')).toContainText('2026');
  await page.keyboard.press('Escape');
  await page.click('#bar-reset');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-price','max-1000');
  const wine = page.locator('[data-id="nik-weis-urban-riesling"]');
  await expect(wine.locator('b.is-match')).toHaveText('790 ₽');
  await expect(wine.locator('b.is-muted')).toHaveText('4 400 ₽');
  await page.selectOption('#bar-price','');
  await page.selectOption('#bar-serving','Бутылка');
  await expect(wine.locator('b.is-match')).toHaveText('4 400 ₽');
});

test('removing a saved bottle restores focus to a visible target', async ({page}) => {
  await page.goto('/bar-menu/');
  for (const id of ['torres-10','baileys']) await page.click('[data-favorite="bar:'+id+'"]');
  await page.click('#bar-favorites');
  const cards = page.locator('.bar-menu-item__card:visible');
  for (const next of [cards.first(),page.locator('#bar-favorites')]) {
    await cards.first().click();
    await page.click('#bar-lesson .favorite');
    await page.keyboard.press('Escape');
    await expect(next).toBeFocused();
  }
});

for (const width of [320,390]) test('double text size at '+width, async ({page})=>{
  await page.setViewportSize({width,height:844});
  for (const path of ['/','/cocktails/','/signature-cocktails/','/bar-menu/','/tools/premixes/',
    '/tools/preparations/','/favorites/','/topics/gin/']) {
    await page.goto(path);
    await page.evaluate(async()=>{document.documentElement.style.fontSize='200%';await document.fonts.ready});
    if(path==='/bar-menu/') await page.click('#bar-filters summary');
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBe(width);
    for(const button of await page.locator('.catalog-filters__button:visible').all())
      expect.soft(await button.evaluate(b=>b.scrollWidth<=b.clientWidth),path).toBeTruthy();
  }
});

test('search preserves conditional ingredients and ranks product declarations first', async ({page})=>{
  await page.goto('/');
  await page.click('.header__search');
  const results = page.locator('.directory li');
  await page.fill('.directory input','молоко');
  await expect(results.filter({has:page.locator('a[href$="#foam-banana-vanilla"]')})).toContainText('растительная основа');
  await expect(page.locator('.directory section').filter({hasText:'Сведения об аллергенах'}).locator('a').first()).toHaveText('Baileys');
  await page.fill('.directory input','яйцо');
  await expect(results.filter({has:page.locator('a[href$="#illegal"]')})).toContainText('при добавлении белка');
  await page.goto('/cocktails/');
  await page.fill('#cocktail-search','сульфиты');
  await expect(page.locator('a[href="#vesper"]')).toBeVisible();
  await page.goto('/tools/preparations/');
  await page.fill('#prep-search','соя');
  await expect(page.locator('.preparations__entry:visible').filter({hasText:'Банановая пена с ванилью'})).toHaveCount(1);
});
