(() => {
  const banner = document.querySelector('.offline');
  const warning = banner.querySelector('.offline__warning');
  const update = banner.querySelector('.offline__update');
  const controls = document.querySelector('.offline__controls');
  const save = controls.querySelector('button');
  const status = controls.querySelector('[role="status"]');
  const scope = new URL('./', document.currentScript.src);
  const workers = navigator.serviceWorker;
  let registration;
  let refreshing = false;
  let outdated = false;
  let updateFailed = false;

  function render() {
    warning.hidden = navigator.onLine && !updateFailed;
    warning.textContent = navigator.onLine
      ? 'Не удалось обновить справочник. Цены и рецепты могут устареть.'
      : 'Нет сети. Цены и рецепты могут устареть.';
    update.hidden = !outdated && !registration?.waiting;
    banner.hidden = warning.hidden && update.hidden;
    save.disabled = !navigator.onLine || Boolean(registration?.installing);
  }
  window.addEventListener('offline', render);
  window.addEventListener('online', () => {
    render();
    checkVersion();
  });
  render();
  if (!workers) return;

  document.querySelector('.footer').append(controls);
  function failed() {
    if (registration?.active) updateFailed = true;
    else status.textContent = 'Не удалось сохранить справочник. Проверьте подключение и свободное место.';
    render();
  }

  function showState() {
    const active = registration.active;
    save.hidden = Boolean(active);
    updateFailed = false;
    status.textContent = active ? 'Справочник сохранён на устройстве' :
      registration.installing ? 'Сохраняем справочник…' : '';
    render();
  }

  function observe() {
    const current = registration.installing;
    showState();
    current?.addEventListener('statechange', () => {
      if (current.state === 'redundant') failed();
      else showState();
    });
  }

  function track(workerRegistration) {
    registration = workerRegistration;
    registration.addEventListener('updatefound', observe);
    observe();
  }

  function checkVersion() {
    if (registration?.active && navigator.onLine && !registration.installing && !registration.waiting) {
      registration.update().then(showState).catch(failed);
    }
  }

  // Other tabs may be mid-calculation. Only reload the tab that requested it.
  const initialController = workers.controller;
  workers.addEventListener('controllerchange', () => {
    if (refreshing) location.reload();
    else if (initialController && initialController !== workers.controller) {
      outdated = true;
      render();
    }
  });
  update.querySelector('button').addEventListener('click', () => {
    if (!registration.waiting) return location.reload();
    refreshing = true;
    registration.waiting.postMessage('activate');
  });
  save.addEventListener('click', async () => {
    save.disabled = true;
    status.textContent = 'Сохраняем справочник…';
    try {
      track(await workers.register(new URL('sw.js', scope), {scope: scope.href, updateViaCache: 'none'}));
    } catch {
      failed();
    }
  });

  workers.getRegistration(scope.href).then(existing => {
    if (existing?.scope === scope.href) {
      track(existing);
      checkVersion();
    }
    controls.hidden = false;
  }).catch(() => {
    // Storage disabled. Leave the regular online site available.
  });
})();
