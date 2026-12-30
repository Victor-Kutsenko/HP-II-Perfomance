// Shared by the static catalogs. Keep storage separate from other Pages projects.
const Bar = (() => {
  const prefix = 'hp-perfomance-bar:';
  const fallback = new Map();
  const favoriteWarning = 'Не удалось сохранить избранное. После перезагрузки страницы изменения могут пропасть.';
  let favoriteNotice;
  let cleared = false;

  function clearData() {
    fallback.clear();
    favoriteNotice?.remove();
    let failure;
    for (const storage of ['localStorage', 'sessionStorage']) {
      try {
        const store = globalThis[storage];
        for (let i = store.length - 1; i >= 0; i--) {
          const key = store.key(i);
          if (key?.startsWith(prefix)) store.removeItem(key);
        }
      } catch (error) {
        failure = error;
      }
    }
    syncFavorites();
    if (failure) throw failure;
    // Only a completed reset should block subsequent pagehide writes.
    cleared = true;
  }

  function read(key, initial, storage = 'sessionStorage') {
    const id = prefix + key;
    if (fallback.has(id)) return fallback.get(id);
    try {
      return JSON.parse(globalThis[storage].getItem(id)) ?? initial;
    } catch {
      return initial;
    }
  }

  function save(key, value, storage = 'sessionStorage') {
    if (cleared) return;
    const id = prefix + key;
    try {
      globalThis[storage].setItem(id, JSON.stringify(value));
      fallback.delete(id);
    } catch {
      // Private browsing or a full quota should not break a recipe.
      fallback.set(id, value);
    }
  }

  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Ошибка загрузки каталога');
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error('Пустой каталог');
    return data;
  }

  function allergens(notice = {}, status = 'unknown', panel = document.createElement('div')) {
    const bottle = panel.id === 'bar-evidence';
    const sources = bottle ? panel.querySelectorAll('.bar-allergens__sources') : [];
    panel.className = 'bar-allergens';
    panel.dataset.allergen = status;
    const review = bottle
      ? 'Проверь состав и предупреждения о следах на этикетке этого выпуска. Учти риск перекрёстного контакта при подаче.'
      : 'Проверь все компоненты, ароматизаторы, украшение, возможные следы и риск перекрёстного контакта.';
    panel.replaceChildren();
    for (const [part, label, value] of [
      ['declared', 'Аллергены', notice.declared || 'Нет подтверждённых данных.'],
      ['risks', 'Дополнительные факторы риска', notice.risks || 'Нет отдельных данных.'],
      ['check', 'Требует уточнения', [notice.check, review].filter(Boolean).join(' ')]
    ]) {
      const row = document.createElement('div');
      row.dataset.part = part;
      const heading = document.createElement(bottle ? 'h3' : 'strong');
      heading.className = 'bar-allergens__label';
      heading.textContent = label;
      row.append(heading, value);
      panel.append(row);
    }
    if (sources.length) panel.append(...sources);
    return panel;
  }

  function isFavorite(key) {
    return read('favorite:' + key, false, 'localStorage') === true;
  }

  function renderFavorite(button) {
    const selected = isFavorite(button.dataset.favorite);
    button.setAttribute('aria-pressed', String(selected));
    button.title = selected ? 'Убрать из избранного' : 'Добавить в избранное';
    if (fallback.has(prefix + 'favorite:' + button.dataset.favorite)) button.title += '. ' + favoriteWarning;
    button.textContent = selected ? '★' : '☆';
  }

  function showFavoriteWarning(button) {
    const notice = document.createElement('div');
    notice.className = 'favorite-notice';
    notice.setAttribute('role', 'status');
    if (button.getBoundingClientRect().top > innerHeight / 2) notice.classList.add('favorite-notice--top');
    // Outside a modal dialog the rest of the document is inert.
    (button.closest('dialog') || document.body).append(notice);
    requestAnimationFrame(() => { notice.textContent = favoriteWarning; });
    setTimeout(() => notice.remove(), 8000);
    favoriteNotice = notice;
  }

  function syncFavorites(key) {
    for (const button of document.querySelectorAll('.favorite[data-favorite]')) {
      if (!key || key === button.dataset.favorite) renderFavorite(button);
    }
  }

  function favoriteButton(key, label, onChange) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.favorite = key;
    button.className = 'favorite';
    button.setAttribute('aria-label', 'Избранное — ' + label);
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const selected = !isFavorite(key);
      save('favorite:' + key, selected, 'localStorage');
      favoriteNotice?.remove();
      if (fallback.has(prefix + 'favorite:' + key)) showFavoriteWarning(button);
      renderFavorite(button);
      syncFavorites(key);
      if (onChange) onChange(selected);
    });
    renderFavorite(button);
    return button;
  }

  function recent() {
    const values = read('recent', [], 'localStorage');
    return Array.isArray(values) ? values.filter(item => item && typeof item.label === 'string'
      && /^topic:[a-z0-9-]+$/.test(item.key)).slice(0, 6) : [];
  }

  function visitTopic(slug, label) {
    const key = 'topic:' + slug;
    const others = recent().filter(item => item.key !== key);
    save('recent', [{key, label}, ...others].slice(0, 6), 'localStorage');
  }

  return {read, save, clearData, syncFavorites, load, allergens, isFavorite, favoriteButton, recent, visitTopic};
})();
