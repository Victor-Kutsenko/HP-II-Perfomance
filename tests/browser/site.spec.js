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
  await page.click('.header__toggle');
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
  await expect(page.locator('#premix-total')).toHaveText('749,9 мл');
  await page.selectOption('#premix-unit', '1000');
  await expect(page.locator('#premix-volume')).toHaveValue('0,75');
  await expect(page.locator('#premix-total')).toHaveText('749,9 мл');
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
  await page.fill('#sugar-syrup .preparations__target', '800');
  await expect(page.locator('#sugar-syrup .preparations__result dd')).toHaveText(['500 мл', '500 г', '5 мл']);
  await page.locator('#sugar-syrup .preparations__result dl a').click();
  const solution = page.locator('#potassium-sorbate-solution[open]');
  await expect(solution.locator('.preparations__grid dd')).toHaveText(['100 мл', '4 г']);
  await expect(solution.locator('.preparations__source')).toContainText('100 мл');
  await expect(solution.locator('.preparations__measure')).toBeHidden();
  await solution.locator('.preparations__target').fill('50');
  await expect(solution.locator('.preparations__result dd')).toHaveText(['50 мл', '2 г']);
  await page.fill('#prep-search','банановая пена');
  await page.locator('#foam-banana-vanilla summary').click();
  await page.fill('#foam-banana-vanilla .preparations__target', '350');
  await expect(page.locator('#foam-banana-vanilla .preparations__result dd'))
    .toHaveText(['300 мл', '2,5 г', '1,5 г', '15 мл', '10 мл']);
  await page.fill('#prep-search','ядра грецкого ореха');
  await page.locator('#whisky-walnut summary').click();
  await page.fill('#whisky-walnut .preparations__target','375');
  await page.selectOption('#whisky-walnut select','1000');
  await expect(page.locator('#whisky-walnut .preparations__target')).toHaveValue('0,375');
  await expect(page.locator('#whisky-walnut .calculator__total strong')).toHaveText('375 мл · 48,7 г · 3/16 пал. · 1 1/2 кап.');
  await expect(page.locator('#whisky-walnut .preparations__result dl div')
    .filter({hasText: 'Ядра грецкого ореха'}).locator('dd')).toHaveText('37,5 г');
  await expect(page.locator('#whisky-walnut .preparations__note')).toBeHidden();
  await expect(page.locator('#whisky-walnut [data-fractional]')).toBeVisible();
  await expect(page.locator('#whisky-walnut .preparations__storage')).toContainText(/Холодильник.*28 дней/);
  await page.fill('#prep-search','');
  await page.locator('#cordial-almond summary').click();
  await expect(page.locator('#cordial-almond .preparations__measure')).toBeHidden();
  await page.fill('#cordial-almond .preparations__target', '530');
  await expect(page.locator('#cordial-almond .preparations__result dd')).toHaveText(['500 мл', '30 мл']);
  const pineapple = page.locator('#cordial-pineapple');
  await pineapple.locator('summary').click();
  await expect(pineapple.locator('.preparations__measure')).toBeHidden();
  await pineapple.locator('.preparations__target').fill('540');
  await expect(pineapple.locator('.preparations__result dd')).toHaveText(['500 мл', '40 мл', '1 кап.']);
});

test('only the opened classic loads its IBA photo', async ({page}) => {
  const photos = [];
  page.on('request', request => {
    if (request.url().includes('/cocktail-photos/')) photos.push(new URL(request.url()).pathname);
  });
  await page.goto('/cocktails/');
  await expect(page.locator('.cocktails__link')).toHaveCount(102);
  expect(photos).toEqual([]);
  await page.locator('a[href="#negroni"]').click();
  const image = page.locator('.recipe__photo');
  await expect(image).toBeVisible();
  await image.evaluate(img => img.decode());
  expect(photos).toEqual(['/cocktail-photos/negroni.webp']);
  await expect(image).toHaveAttribute('alt', /Негрони/);
  await expect(page.locator('.recipe__source a')).toHaveAttribute('href', 'https://iba-world.com/iba-cocktail/negroni/');
  await page.goto('/cocktails/#mojito');
  await expect(image).toHaveAttribute('src', /mojito\.webp\?v=/);
  await image.evaluate(img => img.decode());
});

test('signature photos load with the recipe and open in the viewer', async ({page}) => {
  const photos = [];
  page.on('request', request => {
    if (request.url().includes('/cocktail-photos/')) photos.push(new URL(request.url()).pathname);
  });
  await page.goto('/signature-cocktails/');
  await expect(page.locator('.cocktails__link')).toHaveCount(18);
  expect(photos).toEqual([]);
  await page.locator('a[href="#cherry-sherry"]').click();
  const image = page.locator('#recipe .recipe__photo');
  await image.evaluate(img => img.decode());
  expect(photos).toEqual(['/cocktail-photos/cherry-sherry.webp']);
  await expect(image).toHaveAttribute('alt', /Черри Шерри/);
  await expect(image).not.toHaveAttribute('alt', /IBA/);
  await image.click();
  await expect(page.locator('.directory__viewer img')).toHaveAttribute('src', await image.getAttribute('src'));
  await page.keyboard.press('Escape');
  await expect(page.locator('.directory__viewer')).toHaveCount(0);
  await page.goto('/signature-cocktails/?volume=1000#lemonade-peach-cherry');
  await expect(image).toHaveAttribute('src', /lemonade-peach-cherry\.webp\?v=/);
  await expect(page.locator('#recipe figcaption')).toContainText('350 мл');
  await page.getByRole('button', {name: 'Банка · 350 мл'}).click();
  await expect(page.locator('#recipe figcaption')).toHaveCount(0);
  await expect(image).toHaveAttribute('src', /lemonade-peach-cherry\.webp\?v=/);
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
  await expect(page.locator('#fondant-coin .preparations__storage')).toContainText(/Ящик.*28 дней/);
  await page.goBack();
  await page.click('.cocktails__back');
  await expect(page.locator('#cocktail-search')).toHaveValue('мастика');
});

test('lemon juice scales from a fixed yield without a trial squeeze', async ({page}) => {
  await page.goto('/tools/preparations/#lemon-fresh');
  const card = page.locator('#lemon-fresh[open]');
  await expect(card.locator('.preparations__source')).toContainText('350 мл');
  await expect(card.locator('.preparations__storage')).toContainText(/Холодильник.*2 дня/);
  await expect(card.locator('input:visible')).toHaveCount(1);
  const target = card.locator('.preparations__target');
  const amount = card.locator('.preparations__result dd');
  await target.fill('700');
  await expect(amount).toHaveText(/^2\s?000 г$/);
  await card.locator('select').selectOption('1000');
  await target.fill('0,175');
  await expect(amount).toHaveText('500 г');
});

test('walnut chocolate lists kandurin but scales only glaze and walnuts', async ({page}) => {
  await page.goto('/tools/preparations/#walnut-chocolate');
  const card = page.locator('#walnut-chocolate');
  await expect(card.locator('.preparations__storage')).toContainText(/Сухой контейнер.*28 дней/);
  await expect(card.locator('.preparations__ingredients div').filter({hasText: 'Кандурин'}).locator('dd')).toHaveText('На глаз');
  await card.locator('.preparations__target').fill('120');
  await expect(card.locator('.preparations__result dt')).toHaveText(['Шоколадная глазурь', 'Грецкий орех']);
  await expect(card.locator('.preparations__result dd')).toHaveText(['100 г', '20 г']);
});

test('kiwi chips keep the recipe and copy link without a calculator', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value: undefined}));
  await page.goto('/tools/preparations/#chip-kiwi');
  const card = page.locator('#chip-kiwi');
  await expect(card.locator('.preparations__method')).toContainText('Суши в дегидраторе');
  await expect(card.locator('.preparations__storage')).toContainText(/Сухой контейнер.*28 дней/);
  await expect(card.locator('.preparations__form')).toHaveCount(0);
  await expect(card.locator('.preparations__source')).toHaveCount(0);
  await expect(card.locator('.preparations__ingredients div').filter({hasText: 'Сахарная пудра'}).locator('dd')).toHaveText('На глаз');
  await card.locator('.preparations__copy').click();
  await expect(card.locator('.preparations__link')).toHaveValue(page.url());
});

test('pineapple chips keep the recipe without calculator or yield warning', async ({page}) => {
  await page.goto('/signature-cocktails/#toasted-highball');
  await expect(page.locator('#recipe')).not.toContainText('измерь выход');
  await page.locator('.recipe__ingredients a[href$="#chip-pineapple"]').click();
  const card = page.locator('#chip-pineapple[open]');
  await expect(card.locator('.preparations__ingredients dt')).toHaveText('Свежий ананас');
  await expect(card.locator('.preparations__ingredients dd')).toHaveText(/^1\s?000 г$/);
  await expect(card.locator('.preparations__method')).toContainText('10 часов при 70 °C');
  await expect(card.locator('.preparations__storage')).toContainText(/Сухой контейнер.*28 дней/);
  await expect(card.locator('.preparations__form, .preparations__source')).toHaveCount(0);
});

test('measured yield preserves converted quantities', async ({page}) => {
  await page.route('**/preparation-recipes.json*', route => route.fulfill({json: [{
    id: 'trial', name: 'Пробная партия', group: 'Гарниши', unit: 'г', measure: true,
    ingredients: [{name: 'Свежий фрукт', quantity: 1000, unit: 'г'}], method: 'Нарежь и высуши.'
  }]}));
  await page.goto('/tools/preparations/#trial');
  const card = page.locator('#trial');
  const target = card.locator('.preparations__target');
  await target.fill('125');
  await expect(card.locator('.preparations__result')).toBeHidden();
  await card.locator('.preparations__measure').fill('250');
  await expect(card.locator('.preparations__result dt')).toHaveText(['Свежий фрукт']);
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

for (const tea of ['sea-buckthorn-passion-fruit', 'peach-cherry', 'mandarin-spices', 'pear-kiwi']) {
  test(`tea ${tea} shows the final volume and steam wand method`, async ({page}) => {
    await page.goto('/signature-cocktails/#tea-' + tea);
    await expect(page.locator('.recipe__ingredients dt').last()).toHaveText('Вода');
    await expect(page.locator('.recipe__ingredients dd').last()).toHaveText('до 850 мл');
    await expect(page.locator('.recipe__service')).toContainText(/100 °C.*850 мл.*стимером/);
    await expect(page.locator('#recipe')).not.toContainText('не указаны');
  });
}

test('signature menu separates drinks and uses the correct recipe for each volume', async ({page}) => {
  await page.goto('/');
  await page.click('.header__toggle');
  await page.getByRole('link', {name: 'Авторское меню'}).click();
  await expect(page.locator('#cocktail-count')).toHaveText('18 из 18');
  await page.click('[data-menu="cocktails"]');
  await expect(page.locator('.cocktails__link')).toHaveCount(10);
  await page.click('[data-menu="lemonades"]');
  await expect(page.locator('.cocktails__link')).toHaveCount(4);
  await page.click('a[href="#lemonade-peach-cherry"]');
  const composition = page.locator('.recipe__ingredients');
  await expect(composition.locator('dd')).toHaveText(['40 мл', '20 мл', '30 мл', '1 шт.', 'доверху']);
  await expect(composition.locator('dt').last()).toHaveText('Содовая');
  await page.getByRole('button', {name: 'Графин · 1 л'}).click();
  await expect(composition.locator('dd')).toHaveText(['120 мл', '60 мл', '80 мл', 'доверху']);
  await expect(composition.locator('dt').last()).toHaveText('Содовая');
  await expect(page.locator('#recipe')).not.toContainText('Тоник');
  await composition.locator('a').click();
  await expect(page.locator('#lemon-fresh[open]')).toBeVisible();
  await page.goBack();
  await expect(composition.locator('h3')).toHaveText('Состав на 1 л');
  await page.click('.cocktails__back');
  await page.click('[data-menu="teas"]');
  await expect(page.locator('.cocktails__link')).toHaveCount(4);
  await page.fill('#cocktail-search', 'кардамон');
  await page.locator('.cocktails__link').click();
  await expect(page.locator('#recipe-title')).toContainText('Мандарин — Пряности');
  await expect(composition.locator('h3')).toHaveText('Состав на 850 мл');
});

test('bar menu filters, opens bottle training and keeps house tinctures in preparations only', async ({page}) => {
  await page.goto('/');
  await page.click('.header__toggle');
  await page.getByRole('link', {name: 'Меню бара'}).click();
  const cards = page.locator('.bar-menu-item__card:visible');
  await expect(cards).toHaveCount(99);
  await page.fill('#bar-search', 'мартини');
  await expect(cards).toHaveCount(7);
  const fiero = cards.filter({hasText: 'Martini Fiero'});
  await expect(fiero).toContainText('390 ₽');
  await fiero.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('Martini Fiero');
  await expect(dialog).toContainText('Аперитив · 40 мл · 390 ₽');
  await dialog.locator('img').evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await expect(fiero).toBeFocused();
  await expect(page.locator('#bar-group option', {hasText: 'Настойки'})).toHaveCount(0);
  await page.fill('#bar-search', 'настойки');
  await expect(page.locator('#bar-empty')).toBeVisible();
  await page.fill('#bar-search', 'soju');
  await expect(cards).toHaveCount(5);
  await page.fill('#bar-search', 'зелёный виноград');
  await expect(cards.locator('strong')).toHaveText('Jinro Green Grape');
  await cards.click();
  await expect(dialog).toContainText('40 мл · 390 ₽');
  await dialog.locator('img').evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await page.fill('#bar-search', 'brancamenta');
  await expect(cards.locator('strong')).toHaveText('Branca Menta');
  await page.goto('/tools/preparations/#tincture-plum');
  await expect(page.locator('#tincture-plum[open]')).toBeVisible();
});

test('wine and fortified wine show the right prices for each serving', async ({page}) => {
  await page.goto('/bar-menu/');
  const cards = page.locator('.bar-menu-item__card:visible');
  await page.selectOption('#bar-group', {label: 'Алкоголь'});
  await expect(cards).toHaveCount(68);
  await expect(page.locator('.bar-menu__section:visible h2')).toHaveText('Алкоголь');
  await expect(cards.filter({hasText: '80 мл'})).toHaveCount(2);
  await page.fill('#bar-search', 'портвейн');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Kopke Fine Ruby Porto');
  await page.fill('#bar-search', 'херес');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Valdespino El Candado Pedro Ximénez Sherry');
  await page.fill('#bar-search', '');
  await page.selectOption('#bar-group', {label: 'Херес и портвейн'});
  await expect(cards).toHaveCount(2);
  await expect(cards.locator('b')).toHaveText(['990 ₽', '1 390 ₽']);
  await cards.first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('80 мл · 990 ₽');
  await page.keyboard.press('Escape');
  await page.selectOption('#bar-group', {label: 'Винная карта'});
  await expect(cards).toHaveCount(31);
  await expect(cards.filter({hasText: '80 мл'})).toHaveCount(0);
  await page.selectOption('#bar-group', {label: 'Белое вино'});
  await expect(cards).toHaveCount(12);
  await page.fill('#bar-search', 'совиньон Паддл');
  await expect(cards).toHaveCount(1);
  await expect(cards.locator('.bar-menu-item__volume')).toHaveText(['125 мл', '750 мл']);
  await expect(cards.locator('b')).toHaveText(['790 ₽', '5 090 ₽']);
  await cards.click();
  await expect(dialog.locator('.bar-menu__category span')).toHaveText(['125 мл · 790 ₽', '750 мл · 5 090 ₽']);
  await dialog.locator('img').evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await page.click('#bar-reset');
  await page.selectOption('#bar-group', {label: 'Игристое вино'});
  await expect(cards).toHaveCount(11);
  await expect(cards.filter({hasText: 'Объём уточнить'})).toHaveCount(0);
  await expect(cards.filter({hasText: '187 мл'}).locator('strong')).toHaveText(['Martini Asti DOCG', 'Martini Prosecco DOC']);
  await page.selectOption('#bar-group', {label: 'Красное вино'});
  await expect(cards).toHaveCount(8);
  await expect(cards.last().locator('b')).toHaveText(['7 900 ₽']);
});

test('no page overflow at mobile or desktop widths', async ({page}) => {
  for (const path of ['/', '/topics/coffee/', '/cocktails/', '/signature-cocktails/', '/bar-menu/', '/tools/premixes/', '/tools/preparations/', '/tools/favorites/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>document.fonts.ready);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  }
});
