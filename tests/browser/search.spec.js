const {test, expect} = require('@playwright/test');

test('negative searches never present unverified exclusions as safe results', async ({page}) => {
  for (const [path, field, status, item] of [
    ['/bar-menu/', '#bar-search', '#bar-empty', '.bar-menu-item'],
    ['/cocktails/', '#cocktail-search', '#cocktail-empty', '.cocktails__link'],
    ['/signature-cocktails/', '#cocktail-search', '#cocktail-empty', '.cocktails__link'],
    ['/tools/preparations/', '#prep-search', '#prep-status', '.preparations__entry'],
    ['/favorites/', '.favorites input', '.favorites .directory__status', '.favorites li']
  ]) {
    await page.goto(path);
    await page.fill(field, 'без молока');
    await expect(page.locator(status)).toContainText('Отсутствие');
    await expect(page.locator(item + ':visible')).toHaveCount(0);
    await page.fill(field, '');
    await expect(page.locator(status)).not.toContainText('Отсутствие');
  }
  await page.click('.header__search');
  await page.fill('.directory input', 'молоко');
  await expect(page.locator('.directory li').first()).toBeVisible();
  await page.fill('.directory input', 'без молока');
  await expect(page.locator('.directory li')).toHaveCount(0);
  await expect(page.locator('.directory .directory__status')).toContainText('Отсутствие');
});

test('local and global search use the same bottle evidence and reasons', async ({page}) => {
  await page.goto('/bar-menu/');
  for (const [query, id] of [['молоко лактоза','baileys'],['сульфиты','martini-fiero'],
    ['Е220','martini-fiero'],['Мартини Италия','martini-fiero']]) {
    await page.fill('#bar-search', query);
    const reason = page.locator('[data-id="' + id + '"] .search__reason');
    await expect(reason).toBeVisible();
    await page.click('.header__search');
    await page.fill('.directory input',query);
    const results = page.locator('.directory a[href*="/bar-menu/#"]');
    await expect(page.locator('.directory li').filter({has:page.locator('a[href$="#' + id + '"]')})).toContainText(await reason.innerText());
    expect(await results.evaluateAll(links => links.map(a => a.hash.slice(1)).sort())).toEqual(
      await page.locator('.bar-menu-item').evaluateAll(cards => cards.filter(c => !c.hidden).map(c => c.dataset.id).sort()));
    await page.click('.directory__close');
    await expect(page.locator('.directory')).toBeHidden();
  }
  await page.fill('#bar-search', '');
  await expect(page.locator('.search__reason:visible')).toHaveCount(0);
});

test('typing keeps active filters intact and recipes show the matched ingredient', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-country','Италия');
  const chip = await page.locator('.bar-menu__active button').elementHandle();
  await page.fill('#bar-search','Martini');
  expect(await chip.evaluate(el => el.isConnected)).toBe(true);
  await page.goto('/cocktails/');
  await page.fill('#cocktail-search', 'кампари');
  await expect(page.locator('a[href="#negroni"] .search__reason')).toContainText('В составе');
  await page.fill('#cocktail-search', 'лёд');
  await expect(page.locator('a[href="#white-lady"]')).toHaveCount(0);
});

test('both searches open the exact serving and never mix ingredients across volumes', async ({page}) => {
  const id = 'lemonade-mandarin-pineapple';
  await page.goto('/signature-cocktails/');
  const search = page.locator('#cocktail-search');
  const link = page.locator('a[href="#' + id + '"]');
  await search.fill('350 свежий апельсин');
  await expect(page.locator('#cocktail-empty')).toBeVisible();
  await search.fill('свежий апельсин');
  await expect(link.locator('.search__reason')).toContainText('1 л');
  await link.click();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
  await page.goto('/');
  await page.click('.header__search');
  await page.fill('.directory input', '350 свежий апельсин');
  await expect(page.locator('.directory__status')).toContainText('Ничего не найдено');
  await page.fill('.directory input', 'свежий апельсин');
  const hit = page.locator('.directory li').filter({has:page.locator('a[href$="#' + id + '"]')});
  await expect(hit).toContainText('1 л');
  await hit.locator('a').click();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
});

test('negative terms are recognized before punctuation is stripped', async ({page}) => {
  await page.goto('/bar-menu/');
  const queries = ['-молоко', 'не молоко', 'ликёр −молоко', '—молоко', '–молоко', 'no milk'];
  for (const q of queries) {
    await page.fill('#bar-search', q);
    await expect(page.locator('#bar-empty')).toBeVisible();
    await expect(page.locator('.bar-menu-item:visible')).toHaveCount(0);
    await expect(page.locator('#bar-empty')).toContainText('Отсутствие');
  }
  await page.click('.header__search');
  for (const q of queries) {
    await page.fill('.directory input', q);
    await expect(page.locator('.directory__status')).toContainText('Отсутствие');
    await expect(page.locator('.directory li')).toHaveCount(0);
  }
});

test('spaced dashes in lemonade names work in both searches', async ({page}) => {
  await page.goto('/signature-cocktails/');
  for (const [name, id] of [['Персик - Вишня','peach-cherry'], ['Груша — Киви','pear-kiwi']]) {
    await page.fill('#cocktail-search', name);
    const link = 'a[href$="#lemonade-' + id + '"]';
    await expect(page.locator('#cocktail-list ' + link)).toBeVisible();
    await page.click('.header__search');
    await page.fill('.directory input', name);
    await expect(page.locator('.directory ' + link)).toBeVisible();
    await page.click('.directory__close');
  }
});

test('directory links between pitchers preserve the exact serving through history', async ({page}) => {
  const check = async (id, ml, label) => {
    await expect(page).toHaveURL('/signature-cocktails/?volume=' + ml + '#lemonade-' + id);
    await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на ' + label);
  };
  await page.goto('/signature-cocktails/?volume=1000#lemonade-peach-cherry');
  await check('peach-cherry', 1000, '1 л');
  await page.click('.header__search');
  await page.fill('.directory input', '1 л');
  await page.click('.directory a[href$="?volume=1000#lemonade-pear-kiwi"]');
  await check('pear-kiwi', 1000, '1 л');
  await page.getByRole('button', {name:/350 мл/}).click();
  await check('pear-kiwi', 350, '350 мл');
  await page.goBack();
  await check('pear-kiwi', 1000, '1 л');
  await page.goBack();
  await check('peach-cherry', 1000, '1 л');
  await page.goForward();
  await check('pear-kiwi', 1000, '1 л');
  await page.goForward();
  await check('pear-kiwi', 350, '350 мл');
});

test('serving sizes match only actual pours and open the correct recipe', async ({page}) => {
  await page.goto('/signature-cocktails/');
  for (const q of ['1 л','1л','1 литр','1000мл','1000 мл','1 000 мл']) {
    await page.fill('#cocktail-search', q);
    await expect(page.locator('.cocktails__link')).toHaveCount(4);
    await expect(page.locator('.search__reason').first()).toContainText('1 л');
  }
  await page.locator('.cocktails__link').first().click();
  await expect(page.locator('.recipe__ingredients h3')).toHaveText('Состав на 1 л');
  await page.goto('/');
  await page.click('.header__search');
  for (const [q,ml] of [['1л',1000],['1\u202f000 мл',1000],['350мл',350],['0,35 л',350]]) {
    await page.fill('.directory input',q);
    await expect(page.locator('.directory li')).toHaveCount(4);
    await expect(page.locator('.directory a[href*="?volume=' + ml + '#lemonade-"]')).toHaveCount(4);
  }
  await page.fill('.directory input','850 мл');
  await expect(page.locator('.directory a[href*="/signature-cocktails/#tea-"]')).toHaveCount(4);
  await page.goto('/bar-menu/');
  await page.fill('#bar-search','1 л');
  await expect(page.locator('.bar-menu-item:visible')).toHaveCount(0);
  await page.fill('#bar-search','40мл Martini');
  await expect(page.locator('[data-id="martini-fiero"] .search__reason')).toContainText('40 мл');
});

test('alcohol-free aliases return the same eight recipes', async ({page}) => {
  await page.goto('/signature-cocktails/');
  for (const q of ['без алкоголя','безалкогольный','безалкогольные','б/а','б/алк','non-alcoholic','alcohol-free']) {
    await page.fill('#cocktail-search',q);
    await expect(page.locator('.cocktails__link')).toHaveCount(8);
  }
});

test('bottle reasons show actual values and additives accept spaced codes', async ({page}) => {
  await page.goto('/bar-menu/');
  for (const [q,reason] of [['Итал','Страна · Италия'],['Rossi','Производитель · Martini & Rossi']]) {
    await page.fill('#bar-search',q);
    await expect(page.locator('[data-id="martini-fiero"] .search__reason')).toHaveText(reason);
  }
  const ids = () => page.locator('.bar-menu-item:visible').evaluateAll(cards => cards.map(c => c.dataset.id));
  await page.fill('#bar-search','E220');
  const expected = await ids();
  expect(expected).toContain('martini-fiero');
  for (const q of ['е 220','Е-220','E 220','Е220']) {
    await page.fill('#bar-search',q);
    expect(await ids()).toEqual(expected);
  }
});

test('price filters apply to the requested pour of the wine', async ({page}) => {
  await page.goto('/bar-menu/');
  const wine = page.locator('[data-id="nik-weis-urban-riesling"]');
  await page.fill('#bar-search', '750 мл');
  await expect(wine.locator('b.is-match')).toHaveText('4 400 ₽');
  await page.click('#bar-filters summary');
  await page.selectOption('#bar-price', 'max-1000');
  await expect(wine).toBeHidden();
  await page.fill('#bar-search', '125мл');
  await expect(wine.locator('b.is-match')).toHaveText('790 ₽');
});
