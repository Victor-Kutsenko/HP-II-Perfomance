const {test, expect} = require('@playwright/test');

async function smallScreen(page, path) {
  await page.setViewportSize({width:320, height:640});
  await page.goto(path);
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = '200%';
    await document.fonts.ready;
  });
}

test('double text size keeps the header compact and menu accessible across breakpoints', async ({page}) => {
  await smallScreen(page, '/');
  const header = page.locator('.header');
  const toggle = header.getByRole('button', {name:'Меню'});
  const nav = header.locator('nav');
  for (const width of [320, 760, 1160, 1161, 1440]) {
    await page.setViewportSize({width, height:640});
    expect((await header.boundingBox()).height, String(width)).toBeLessThan(width === 320 ? 100 : 140);
    for (const action of [header.locator('.header__search'), header.getByRole('link', {name:'Избранное'}), toggle]) {
      await expect(action).toBeInViewport({ratio: .99});
      const box = await action.boundingBox();
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await expect(nav).toBeHidden();
    await toggle.press('Enter');
    await expect(nav).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(toggle).toBeFocused();
  }
  await page.evaluate(() => document.documentElement.style.fontSize = '');
  await expect(toggle).toBeHidden();
  await expect(nav).toBeVisible();
});

test('pinned section search leaves room for a query at double text size', async ({page}) => {
  await smallScreen(page, '/bar-menu/');
  const input = page.locator('#bar-search');
  await page.evaluate(() => new Promise(resolve => {
    window.addEventListener('scroll', () => resolve(), {once:true});
    scrollTo(0, 2400);
  }));
  await expect(input).not.toBeInViewport();
  await page.evaluate(() => scrollTo(0, 2100));
  await expect(input).toBeInViewport({ratio: .99});
  const textWidth = await input.evaluate(el => {
    const style = getComputedStyle(el);
    return el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
  });
  expect(textWidth).toBeGreaterThanOrEqual(260);
});

test('global search leaves room for results and keyboard focus at double text size', async ({page, browserName}) => {
  await smallScreen(page, '/');
  await page.locator('.header__search').press('Enter');
  const dialog = page.locator('.directory');
  const input = dialog.locator('input');
  await input.fill('молоко');
  await expect(dialog.locator('.directory__status')).toContainText('Сверь состав');
  const row = dialog.locator('li').first();
  const link = row.locator('a');
  await expect(link).toBeVisible();
  expect(await dialog.locator('.directory__items').evaluate(el => el.clientHeight)).toBeGreaterThan(0);
  await input.press('Tab');
  await expect(dialog.locator('.directory__scroll')).toBeFocused();
  // On macOS, WebKit uses Option+Tab to reach links.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  const title = await link.boundingBox();
  for (const selector of ['small', 'p']) {
    expect((await row.locator(selector).boundingBox()).y).toBeGreaterThanOrEqual(title.y + title.height - 1);
  }
  await page.setViewportSize({width:320, height:300});
  await link.scrollIntoViewIfNeeded();
  await expect(link).toBeInViewport();
  await expect(input).toBeInViewport();
  await expect(dialog.locator('.directory__close')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('.header__search')).toBeFocused();
});

test('long bottle titles have their own row and the close button stays reachable', async ({page}) => {
  await smallScreen(page, '/bar-menu/#pedro-ximenez');
  const dialog = page.locator('#bar-lesson');
  const close = dialog.getByRole('button', {name:'Закрыть', exact:true});
  await expect(close).toBeInViewport({ratio: .99});
  const title = await dialog.locator('h2').boundingBox();
  expect(title.width).toBeGreaterThan(200);
  const control = await close.boundingBox();
  expect(title.y).toBeGreaterThanOrEqual(control.y + control.height);
  const photo = await dialog.locator('figure').boundingBox();
  const facts = await dialog.locator('.bar-menu__profile dl').boundingBox();
  expect(facts.y).toBeGreaterThanOrEqual(photo.y + photo.height);
  await dialog.locator('.bar-menu__status').click();
  await expect(dialog.locator('#bar-evidence')).toBeFocused();
  await expect(close).toBeInViewport({ratio: .99});
  await close.click();
  await expect(dialog).toBeHidden();
});

test('bottle service notes are visible and supporting details open by keyboard', async ({page}) => {
  await page.goto('/bar-menu/#baileys');
  const dialog = page.locator('#bar-lesson');
  for (const section of ['blockquote','[data-flavor]', '.bar-menu__dishes', '#bar-evidence [data-part]']) {
    await expect(dialog.locator(section).first()).toBeVisible();
  }
  const sources = dialog.locator('.bar-allergens__sources');
  await expect(sources.locator('a')).toBeHidden();
  await sources.locator('summary').press('Enter');
  await expect(sources.locator('a')).toBeVisible();
  const cocktails = dialog.locator('.bar-menu__cocktails');
  await expect(cocktails.locator('p').first()).toBeHidden();
  await cocktails.locator('summary').press('Enter');
  await expect(cocktails.locator('p').first()).toBeVisible();
});

test('theory grid follows the visible favorite count and fits one column on mobile', async ({page}) => {
  await page.setViewportSize({width:1280, height:800});
  await page.goto('/');
  const list = page.locator('[data-group="spirits"] .library__list');
  const stars = list.locator('.favorite:visible');
  for (let i = 0; i < 5; i++) await stars.nth(i).click();
  await page.click('[data-filter="favorites"]');
  const columns = () => list.locator('li:visible').evaluateAll(cards =>
    new Set(cards.map(card => card.getBoundingClientRect().x)).size);
  await page.setViewportSize({width:390, height:800});
  expect(await columns()).toBe(1);
  await page.setViewportSize({width:1280, height:800});
  for (const expected of [3, 2, 3, 2, 1]) {
    expect(await columns()).toBe(expected);
    if (expected > 1) await stars.first().click();
  }
});

async function expectReadableField(field) {
  const space = await field.evaluate(control => {
    const style = getComputedStyle(control);
    const context = document.createElement('canvas').getContext('2d');
    context.font = style.font;
    const text = control.selectedOptions?.[0].textContent || control.value;
    return control.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      - context.measureText(text).width;
  });
  expect(space, String(field)).toBeGreaterThanOrEqual(0);
}

async function expectClearOfTopButton(field) {
  // Align the control or dose with the floating arrow's usual position.
  await field.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    window.scrollBy(0, rect.top + rect.height / 2 - innerHeight + 2.5 * rem);
  });
  await expect.poll(() => field.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return document.elementFromPoint(rect.right - 12, rect.top + rect.height / 2) === el;
  })).toBe(true);
}

for (const tool of ['premixes', 'preparations']) {
  test(tool + ' calculator keeps the full value and unit readable at double text size', async ({page}) => {
    const premix = tool === 'premixes';
    await smallScreen(page, premix ? '/tools/premixes/#toasted-highball' : '/tools/preparations/#sugar-syrup');
    const target = page.locator(premix ? '#premix-volume' : '#sugar-syrup .preparations__target');
    const unit = page.locator(premix ? '#premix-unit' : '#sugar-syrup .preparations__unit');
    if (!premix) await target.fill('1500');
    await expect(target).toHaveValue(premix ? '600' : '1500');
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({width, height:640});
      await expectReadableField(target);
      await expectReadableField(unit);
      if (width < 768) {
        const amount = await target.boundingBox();
        expect((await unit.boundingBox()).y).toBeGreaterThan(amount.y + amount.height);
      }
      if (premix) {
        const recipe = page.locator('#premix-recipe');
        if (width === 768) {
          await expectReadableField(recipe);
        } else {
          const name = page.locator('.premixes__name');
          await expect(name).toBeVisible();
          await expect(name).toHaveText('Тоустед Хайболл');
          expect(await name.boundingBox()).toEqual(await recipe.boundingBox());
          expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          await recipe.selectOption('nut-fashion');
          await expect(name).toHaveText('Нат Фэшн');
          await recipe.selectOption('toasted-highball');
        }
      }
      await unit.focus();
      await expectClearOfTopButton(unit);
      if (premix) {
        await unit.blur();
        await expectClearOfTopButton(page.locator('#premix-ingredients dd').first());
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('narrow preparation headings give words enough room beside the favorite', async ({page}) => {
  await smallScreen(page, '/tools/preparations/');
  const heading = page.locator('#potassium-sorbate-solution > summary');
  await expect(heading).toContainText('Раствор');
  const lines = await heading.evaluate(el => {
    const range = document.createRange();
    range.setStart(el.firstChild, 0);
    range.setEnd(el.firstChild, 'Раствор'.length);
    return range.getClientRects().length;
  });
  expect(lines).toBe(1);
  await heading.click();
  await expect(page.locator('#potassium-sorbate-solution')).toHaveAttribute('open', '');
});

test('tablet preparations keep the ingredient list readable with enlarged type', async ({page}) => {
  await smallScreen(page, '/tools/preparations/#sugar-syrup');
  await page.setViewportSize({width:768, height:840});
  const grid = page.locator('#sugar-syrup .preparations__grid');
  const list = grid.locator('.preparations__ingredients');
  await expect(list).toBeVisible();
  expect((await list.boundingBox()).width).toBe((await grid.boundingBox()).width);
});
