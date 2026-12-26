(() => {
  const banner = document.querySelector('.offline');
  const warning = banner.querySelector('.offline__warning');
  const update = banner.querySelector('.offline__update');
  const controls = document.querySelector('.offline__controls');
  const save = controls.querySelector('button');
  const status = controls.querySelector('[role="status"]');
  const scope = new URL('./', document.currentScript.src);
  const workers = navigator.serviceWorker;
  const remove = controls.querySelector('.offline__remove');
  const info = controls.querySelector('.offline__info');
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('hp-bar:' + scope.href) : null;
  let removing = false;
  let registration;
  let refreshing = false;
  let outdated = false;
  let updateFailed = false;

  function readInfo(active) {
    const {port1, port2} = new MessageChannel();
    const timeout = setTimeout(() => port1.close(), 3000);
    port1.onmessage = ({data}) => {
      clearTimeout(timeout);
      port1.close();
      if (!data || active !== registration?.active) return;
      const date = value => new Date(value).toLocaleString('ru-RU', {dateStyle:'short', timeStyle:'short'});
      info.textContent = 'Версия ' + data.release + ' · ' + data.revision +
        ' · Сохранено ' + date(data.saved) + ' · Обновлено ' + date(data.updated);
      info.hidden = false;
    };
    active.postMessage('info', [port2]);
  }

  function render() {
    warning.hidden = navigator.onLine && !updateFailed;
    warning.textContent = navigator.onLine
      ? 'Не удалось обновить справочник. Цены и рецепты могут устареть.'
      : 'Нет сети. Цены и рецепты могут устареть.';
    update.hidden = !outdated && !registration?.waiting;
    banner.hidden = warning.hidden && update.hidden;
    save.disabled = removing || !navigator.onLine || Boolean(registration?.installing);
    remove.disabled = removing || Boolean(registration?.installing);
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
    if (!registration || removing) return;
    const active = registration.active;
    remove.hidden = !active;
    if (active) readInfo(active);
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
    if (removing || !registration) return;
    showState();
    if (refreshing) location.reload();
    else if (initialController && initialController !== workers.controller) {
      outdated = true;
      render();
    }
  });
  update.querySelector('button').addEventListener('click', () => {
    if (!registration?.waiting) return location.reload();
    refreshing = true;
    registration.waiting.postMessage('activate');
  });
  function resetCopy() {
    registration?.removeEventListener("updatefound", observe);
    registration = null;
    outdated = updateFailed = refreshing = false;
    info.hidden = remove.hidden = true;
    save.hidden = false;
    status.textContent = 'Офлайн-копия удалена. Избранное сохранено.';
    render();
  }

  channel?.addEventListener('message', event => {
    if (event.data === 'removed') resetCopy();
  });
  remove.addEventListener('click', async () => {
    if (registration?.scope !== scope.href || removing ||
        !confirm('Удалить копию с устройства? Для следующего открытия понадобится интернет. Избранное останется.')) return;
    removing = true;
    render();
    try {
      await registration.unregister();
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith('hp-bar:' + scope.href + ':'))
        .map(name => caches.delete(name)));
      resetCopy();
      channel?.postMessage('removed');
    } catch {
      status.textContent = 'Не удалось полностью удалить копию. Повтори попытку.';
    } finally {
      removing = false;
      render();
    }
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
