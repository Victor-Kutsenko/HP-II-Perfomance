const {test, expect} = require('@playwright/test');

test('saving is optional and covers unvisited pages, recipe photos and calculations', async ({page, context}) => {
  await page.goto('/tools/premixes/');
  const controls = page.locator('.offline__controls');
  await expect(controls).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(all => all.length))).toBe(0);
  await expect(controls.locator('.offline__save')).toContainText(/v\d+\.\d+\.\d+ ·/);
  const progress = controls.locator('.offline__progress');
  await progress.evaluate(label => {
    window.samples = [];
    new MutationObserver(() => {
      if (label.hidden) return;
      const {value, max} = label.querySelector('progress');
      window.samples.push({value, max, text: label.textContent});
    }).observe(label, {childList: true, subtree: true});
  });
  await controls.getByRole('button', {name: /Сохранить для работы без сети.*\d+,\d\sМБ/}).click();
  await expect(controls).toContainText('Справочник сохранён', {timeout: 20000});
  const samples = await page.evaluate(() => window.samples);
  expect(samples.length).toBeGreaterThan(1);
  for (const {value, max, text} of samples) {
    expect(text).toContain(value + ' из ' + max + ' · ' + Math.floor(100 * value / max) + '%');
  }
  expect(samples[0].value).toBeLessThan(samples[0].max);
  await expect(progress).toBeHidden();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.locator('.offline')).toBeHidden();
  await expect(controls.locator('.offline__info')).toContainText('Обновлено ');
  const updated = (await controls.locator('.offline__info').innerText()).split('Обновлено ')[1];
  await context.setOffline(true);
  await expect(page.locator('.offline')).toContainText('Цены и рецепты могут устареть');

  await page.click('.header__favorites');
  await expect(page.locator('.favorites input')).toBeVisible();
  await page.goto('/tools/favorites/');
  await expect(page.locator('.favorites input')).toBeVisible();
  await page.goto('/tools/preparations/?from=offline#gin-pepper');
  await expect(page.locator('#gin-pepper[open]')).toBeVisible();
  await page.goto('/cocktails/#negroni');
  await page.locator('.recipe__photo').evaluate(image => image.decode());
  await page.goto('/signature-cocktails/#tea-mandarin-spices');
  await expect(page.locator('.recipe__photo')).toHaveAttribute('src', /tea-mandarin-spices\.webp\?v=/);
  await page.locator('.recipe__photo').evaluate(image => image.decode());
  await page.goto('/tools/premixes/index.html');
  await page.selectOption('#premix-recipe', 'nut-fashion');
  await page.fill('#premix-volume', '750');
  await expect(page.locator('#premix-ingredients dd')).toHaveText(['416,6 мл', '333,3 мл']);
  await page.goto('/bar-menu/');
  await expect(page.locator('.offline__warning')).toContainText('Обновлено ' + updated);
  await page.fill('#bar-search', 'том-ям');
  await expect(page.locator('.bar-menu-item:visible strong')).toHaveText(['Nik Weis Urban Riesling']);
  await page.locator('.bar-menu-item:visible button.bar-menu-item__card').click();
  await expect(page.locator('#bar-lesson .bar-allergens__label')).toHaveCount(3);
  await context.setOffline(false);
  await expect(page.locator('.offline__warning')).toBeHidden();
});

test('full reset requires confirmation and only clears this app across open tabs', async ({page, context}) => {
  await page.goto('/bar-menu/');
  await page.locator('[data-favorite="bar:ginato"]').click();
  await page.fill('#bar-search', 'ginato');
  await page.evaluate(async () => {
    localStorage.setItem('hp-perfomance-bar:recent', '[]');
    localStorage.setItem('other:favorite', 'keep');
    sessionStorage.setItem('other:filters', 'keep');
    await caches.open('hp-bar:other:example');
  });
  const controls = page.locator('.offline__controls');
  await controls.getByRole('button', {name: /Сохранить/}).click();
  await expect(controls).toContainText('Обновлено', {timeout: 20000});
  const second = await context.newPage();
  await second.goto('/tools/premixes/');
  await second.fill('#premix-volume', '750');
  const clear = controls.getByRole('button', {name: 'Очистить все данные справочника'});
  page.once('dialog', dialog => dialog.dismiss());
  await clear.click();
  await expect(page.locator('[data-favorite="bar:ginato"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(controls).toContainText('Обновлено');

  await context.setOffline(true);
  page.once('dialog', dialog => dialog.accept());
  await clear.click();
  for (const tab of [page, second]) {
    await expect(tab.getByRole('heading', {name: 'Данные справочника удалены'})).toBeVisible();
    expect(await tab.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('hp-perfomance-bar:')))).toEqual([]);
  }
  expect(await page.evaluate(() => ({local: {...localStorage}, session: {...sessionStorage}}))).toEqual({
    local: {'other:favorite': 'keep'}, session: {'other:filters': 'keep'}
  });
  expect(await page.evaluate(() => caches.keys())).toEqual(['hp-bar:other:example']);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  await context.setOffline(false);
  await page.getByRole('link', {name: 'Открыть справочник'}).click();
  await expect(page.locator('#query')).toBeVisible();
  await page.goto('/bar-menu/');
  await expect(page.locator('#bar-search')).toHaveValue('');
  await expect(page.locator('[data-favorite="bar:ginato"]')).toHaveAttribute('aria-pressed', 'false');
});

test('full reset is available before a copy has been installed', async ({page}) => {
  await page.goto('/bar-menu/');
  await page.locator('[data-favorite="bar:ginato"]').click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Очистить все данные справочника'}).click();
  await expect(page.getByRole('heading', {name: 'Данные справочника удалены'})).toBeVisible();
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('offline metadata survives navigation and deleting only this copy preserves favorites', async ({page}) => {
  await page.goto('/bar-menu/');
  const controls = page.locator('.offline__controls');
  await page.locator('[data-favorite="bar:ginato"]').click();
  await page.evaluate(() => caches.open('hp-bar:other:example').then(() => true));
  const details = await controls.locator('.offline__details').textContent();
  const release = details.match(/^v(\d+\.\d+\.\d+) ·/)[1];
  await controls.getByRole('button', {name: /Сохранить/}).click();
  const info = controls.locator('.offline__info');
  await expect(info).toContainText('Обновлено', {timeout: 20000});
  const first = await info.textContent();
  expect(first).toContain('Версия ' + release + ' ·');
  await page.reload();
  await expect(info).toHaveText(first);
  page.once('dialog', dialog => dialog.accept());
  await controls.getByRole('button', {name: /Удалить/}).click();
  await expect(controls).toContainText('Офлайн-копия удалена');
  await expect(controls.getByRole('button', {name:/Сохранить/})).toBeVisible();
  expect(await page.evaluate(() => caches.keys())).toEqual(['hp-bar:other:example']);
  await page.reload();
  await expect(page.locator('[data-favorite="bar:ginato"]')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test('a failed storage lookup leaves a visible retry and permits a later save', async ({page}) => {
  await page.addInitScript(() => {
    const workers = navigator.serviceWorker;
    workers.getRegistration = async () => {
      delete workers.getRegistration;
      throw new Error('Temporary storage failure');
    };
  });
  await page.goto('/bar-menu/');
  const controls = page.locator('.offline__controls');
  await expect(controls).toContainText('Не удалось проверить', {timeout: 2000});
  await controls.getByRole('button', {name: /Сохранить/}).click();
  await expect(controls).toContainText('Обновлено', {timeout: 20000});
});
