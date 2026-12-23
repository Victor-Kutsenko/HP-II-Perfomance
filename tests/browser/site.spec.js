const {test: base, expect} = require('@playwright/test');
const test = base.extend({
  page: async ({page}, use) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await use(page);
    expect(errors).toEqual([]);
  }
});

test('menu keyboard navigation, aliases and old fragments', async ({page}) => {
  await page.goto('/');
  const summary = page.locator('.header__tools summary');
  await summary.press('Enter');
  await expect(page.locator('.header__dropdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await summary.click();
  await page.locator('.header__dropdown a').first().click();
  await expect(page).toHaveURL(/\/tools\/premixes\/$/);
  await page.goto('/signature-cocktails/preparations/?from=old#prep-29');
  await expect(page).toHaveURL(/\/tools\/preparations\/\?from=old#prep-29$/);
  await expect(page.locator('#gin-pepper[open]')).toBeVisible();
  await page.locator('#base-green summary').click();
  await expect(page).toHaveURL(/#base-green$/);
  await page.locator('#base-green summary').click();
  await expect(page).not.toHaveURL(/#base-green$/);
});

test('home, recent lessons and mobile contents', async ({page}) => {
  await page.goto('/');
  await page.locator('[data-card] .favorite').first().click();
  await page.locator('[data-filter="favorites"]').click();
  await expect(page.locator('[data-card]:visible')).toHaveCount(1);
  await page.locator('.topic-card:visible').click();
  await page.evaluate(() => new Promise(resolve => {
    window.addEventListener('scroll', () => resolve(), {once: true});
    window.scrollTo(0, 1600);
  }));
  const back = page.locator('.reader__return');
  await expect(back).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 1100));
  await expect(back).toBeVisible();
  await back.click();
  await expect(page.locator('#lesson-outline[open] summary')).toBeFocused();
  await page.goto('/');
  await page.locator('.library__recent summary').click();
  await expect(page.locator('.library__recent a')).toHaveText('Кофе');
  await expect(page.locator('[data-card]:visible')).toHaveCount(1);
});

test('changing units preserves the batch across a visit to a preparation', async ({page}) => {
  await page.goto('/signature-cocktails/premixes/');
  await page.selectOption('#premix-recipe','nut-fashion');
  await page.fill('#premix-volume','750');
  const amounts = page.locator('#premix-ingredients dd');
  await expect(amounts).toHaveText(['416,6 мл','333,3 мл']);
  await page.selectOption('#premix-unit', '1000');
  await expect(page.locator('#premix-volume')).toHaveValue('0,75');
  await page.locator('#premix-ingredients a').first().click();
  await expect(page.locator('#whisky-walnut[open]')).toBeVisible();
  await page.goBack();
  await page.reload();
  await expect(page.locator('#premix-recipe')).toHaveValue('nut-fashion');
  await expect(page.locator('#premix-volume')).toHaveValue('0,75');
  await expect(amounts).toHaveText(['416,6 мл','333,3 мл']);
  await page.selectOption('#premix-unit', '1');
  await expect(page.locator('#premix-volume')).toHaveValue('750');
  await page.locator('#premix-fields .favorite').click();
  await page.reload();
  await expect(page.locator('#premix-fields .favorite')).toHaveAttribute('aria-pressed', 'true');
});

test('review notes, ingredient search, direct links and measurements', async ({page}) => {
  await page.goto('/tools/preparations/');
  await page.fill('#prep-search','сорбат');
  await page.locator('#sugar-syrup summary').click();
  await expect(page.locator('#sugar-syrup .preparations__feedback')).toBeVisible();
  await expect(page.locator('#sugar-syrup input.preparations__target')).toHaveCount(0);
  await page.fill('#prep-search','');
  await page.locator('#whisky-walnut summary').click();
  await page.fill('#whisky-walnut .preparations__target','375');
  await page.selectOption('#whisky-walnut select','1000');
  await expect(page.locator('#whisky-walnut .preparations__target')).toHaveValue('0,375');
  await expect(page.locator('#whisky-walnut .preparations__result .preparations__note')).toBeVisible();
  await expect(page.locator('#whisky-walnut [data-fractional]')).toBeVisible();
  await expect(page.locator('#whisky-walnut .preparations__storage')).toContainText('не указан');
  await page.locator('#cordial-almond summary').click();
  await page.fill('#cordial-almond .preparations__target','560');
  await expect(page.locator('#cordial-almond .preparations__result')).toBeHidden();
  await page.fill('#cordial-almond .preparations__measure','1060');
  await expect(page.locator('#cordial-almond .preparations__result')).toBeVisible();
});

test('search, filters, favorites and scroll survive navigation', async ({page}) => {
  await page.goto('/cocktails/');
  await page.locator('.cocktails__link').first().waitFor();
  await page.evaluate(() => window.scrollTo(0, 1200));
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1200);
  await page.click('[data-iba="contemporary"]');
  await page.click('#cocktail-filters summary');
  await page.selectOption('#cocktail-base', 'Водка');
  await page.fill('#cocktail-search', 'vodka Лилле');
  await expect(page.locator('#cocktail-count')).toHaveText('1 из 34');
  await page.locator('.cocktails__grid .favorite').click();
  await page.check('#cocktail-favorites');
  await page.reload();
  await expect(page.locator('#cocktail-count')).toHaveText('1 из 34');
  await expect(page.locator('#cocktail-favorites')).toBeChecked();
  await page.click('#cocktail-reset');
  await expect(page.locator('#cocktail-count')).toHaveText('102 из 102');
  await page.goto('/signature-cocktails/');
  await page.fill('#cocktail-search','мастика');
  await page.click('a[href="#cherry-sherry"]');
  await page.click('a[href$="#fondant-coin"]');
  await expect(page.locator('#fondant-coin[open]')).toBeVisible();
  await page.goBack();
  await page.click('.cocktails__back');
  await expect(page.locator('#cocktail-search')).toHaveValue('мастика');
});

test('weight conversion preserves quantities and recipe links work without clipboard access', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value: undefined}));
  await page.goto('/tools/preparations/#chip-kiwi');
  const card = page.locator('#chip-kiwi');
  await card.locator('.preparations__copy').click();
  await expect(card.locator('.preparations__link')).toHaveValue(page.url());
  await card.locator('.preparations__measure').fill('250');
  const target = card.locator('.preparations__target');
  await target.fill('125');
  const amount = card.locator('.preparations__result dd');
  await expect(amount).toHaveText('500 г');
  await card.locator('select').selectOption('1000');
  await expect(target).toHaveValue('0,125');
  await expect(amount).toHaveText('500 г');
  await card.locator('select').selectOption('1');
  await expect(target).toHaveValue('125');
});

test('catalog works when the browser blocks storage', async ({page}) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {get() { throw new DOMException('Denied', 'SecurityError'); }});
    }
  });
  await page.goto('/cocktails/');
  await page.fill('#cocktail-search', 'gin');
  await expect(page.locator('#cocktail-count')).toHaveText('27 из 102');
  await page.locator('.cocktails__grid .favorite').first().click();
  await page.click('#cocktail-filters summary');
  await page.check('#cocktail-favorites');
  await expect(page.locator('.cocktails__link')).toHaveCount(1);
  await page.locator('.cocktails__link').click();
  await expect(page.locator('#recipe')).toBeVisible();
});

test('no page overflow at mobile or desktop widths', async ({page}) => {
  for (const path of ['/', '/topics/coffee/', '/cocktails/', '/signature-cocktails/', '/tools/premixes/', '/tools/preparations/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>document.fonts.ready);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  }
});
