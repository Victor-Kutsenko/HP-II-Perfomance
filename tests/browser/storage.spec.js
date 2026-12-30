const {test, expect} = require('@playwright/test');

test('blocked storage keeps the favorite in memory and warns inside the open dialog', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Denied', 'SecurityError'); }
    });
  });
  await page.goto('/bar-menu/#campari');
  const dialog = page.locator('#bar-lesson');
  const star = dialog.locator('.favorite');
  const warning = dialog.getByRole('status').filter({hasText: /после перезагрузки/i});
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(warning).toHaveCount(0);
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect(warning).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.locator('.bar-menu-item [data-favorite="bar:campari"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('.bar-menu-item [data-favorite="bar:campari"]')).toHaveAttribute('aria-pressed', 'false');
});

test('quota failures warn for an unsaved change and a later write can persist again', async ({page}) => {
  await page.goto('/tools/premixes/#nut-fashion');
  const star = page.locator('#premix-favorite button');
  const warning = page.getByRole('status').filter({hasText: /после перезагрузки/i});
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (this === localStorage) throw new DOMException('Full', 'QuotaExceededError');
      original.call(this, key, value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = original; };
  });
  await star.click();
  await expect(warning).toBeInViewport();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(star).toHaveAttribute('title', /после перезагрузки/i);
  await page.evaluate(() => window.restoreStorage());
  await star.click();
  await expect(warning).toHaveCount(0);
  await expect(star).toHaveAttribute('title', 'Убрать из избранного');
  await star.click();
  await page.reload();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
});

test('another tab updates selected and unselected premix labels without resetting the calculator', async ({page, context}) => {
  await page.goto('/tools/premixes/#toasted-highball');
  await page.fill('#premix-volume', '750');
  const option = page.locator('#premix-recipe option[value="toasted-highball"]');
  const other = await context.newPage();
  await other.goto('/tools/premixes/#toasted-highball');
  await other.click('#premix-favorite button');
  await expect(page.locator('#premix-favorite button')).toHaveAttribute('aria-pressed', 'true');
  await expect(option).toHaveText('★ Тоустед Хайболл');
  await expect(page.locator('#premix-volume')).toHaveValue('750');
  await page.selectOption('#premix-recipe', 'nut-fashion');
  await other.click('#premix-favorite button');
  await expect(option).toHaveText('Тоустед Хайболл');
  await expect(page.locator('#premix-recipe')).toHaveValue('nut-fashion');
});

test('failed clear leaves favorites usable in memory', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Denied', 'SecurityError'); }
    });
  });
  await page.goto('/');
  page.once('dialog', dialog => dialog.accept());
  await page.click('.offline__clear');
  await expect(page.locator('.offline__controls [role=status]')).toContainText('Не удалось очистить все данные');
  const star = page.locator('[data-favorite="topic:coffee"]');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.favorite-notice')).toContainText('После перезагрузки');
});

test('six cocktail visits cannot evict a recent lesson', async ({page}) => {
  await page.goto('/topics/gin/');
  for (const id of ['negroni','mojito','daiquiri','americano','vesper','casino']) {
    await page.goto('/cocktails/#' + id);
    await expect(page.locator('.recipe__ingredients')).toBeVisible();
  }
  await page.goto('/');
  await expect(page.locator('.library__recent a')).toHaveText(['Джин']);
});
