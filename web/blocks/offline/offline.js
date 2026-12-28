(() => {
  const banner = document.querySelector('.offline');
  const warning = banner.querySelector('.offline__warning');
  const update = banner.querySelector('.offline__update');
  const controls = document.querySelector('.offline__controls');
  const save = controls.querySelector('.offline__save');
  const clear = controls.querySelector('.offline__clear');
  const progress = controls.querySelector('.offline__progress');
  const meter = progress.querySelector('progress');
  const status = controls.querySelector('[role="status"]');
  const scope = new URL('./', document.currentScript.src);
  const workers = navigator.serviceWorker;
  const remove = controls.querySelector('.offline__remove');
  const info = controls.querySelector('.offline__info');
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('hp-bar:' + scope.href) : null;
  let removing = false;
  let saving = false;
  let registration;
  let refreshing = false;
  let outdated = false;
  let updateFailed = false;
  let lastUpdate = '';
  let infoWorker;

  function readInfo(active) {
    const {port1, port2} = new MessageChannel();
    const timeout = setTimeout(() => port1.close(), 3000);
    port1.onmessage = ({data}) => {
      clearTimeout(timeout);
      port1.close();
      if (!data || active !== registration?.active) return;
      const date = value => new Date(value).toLocaleString('ru-RU', {dateStyle:'short', timeStyle:'short'});
      if (!Number.isFinite(data.updated) || !Number.isFinite(data.saved)) return;
      lastUpdate = date(data.updated);
      info.textContent = 'Версия ' + data.release + ' · ' + data.revision +
        ' · Сохранено ' + date(data.saved) + ' · Обновлено ' + lastUpdate;
      info.hidden = false;
      render();
    };
    active.postMessage('info', [port2]);
  }

  function render() {
    warning.hidden = navigator.onLine && !updateFailed;
    warning.textContent = navigator.onLine
      ? 'Не удалось обновить справочник. Цены и рецепты могут устареть.'
      : 'Нет сети. ' + (lastUpdate ? 'Обновлено ' + lastUpdate + '. ' : '') + 'Цены и рецепты могут устареть.';
    update.hidden = !outdated && !registration?.waiting;
    banner.hidden = warning.hidden && update.hidden;
    const busy = removing || saving || Boolean(registration?.installing);
    save.disabled = busy || !navigator.onLine;
    remove.disabled = clear.disabled = busy;
    if (!registration?.installing) progress.hidden = true;
  }
  window.addEventListener('offline', render);
  window.addEventListener('online', () => {
    render();
    checkVersion();
  });
  render();
  document.querySelector('.footer').append(controls);
  function failed() {
    progress.hidden = true;
    if (registration?.active) {
      updateFailed = true;
      status.textContent = 'На устройстве осталась предыдущая версия.';
    } else {
      status.textContent = 'Не удалось сохранить справочник. Проверь подключение и свободное место.';
    }
    render();
  }

  function showState() {
    if (!registration || removing) return;
    const active = registration.active;
    if (infoWorker !== active) {
      infoWorker = active;
      lastUpdate = '';
      info.hidden = true;
    }
    remove.hidden = !active;
    if (active) readInfo(active);
    save.hidden = Boolean(active);
    updateFailed = false;
    status.textContent = registration.installing ? (active ? 'Обновляем справочник…' : 'Сохраняем справочник…') :
      active ? 'Справочник сохранён на устройстве' : '';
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
  const initialController = workers?.controller;
  workers?.addEventListener('message', ({source, data}) => {
    if (!source || source !== registration?.installing || data?.type !== 'progress') return;
    meter.max = data.total;
    meter.value = data.done;
    const percent = Math.floor(100 * data.done / data.total);
    progress.querySelector('span').textContent = 'Файлов: ' + data.done + ' из ' + data.total + ' · ' + percent + '%';
    progress.hidden = false;
  });
  workers?.addEventListener('controllerchange', () => {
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
    registration?.removeEventListener('updatefound', observe);
    registration = null;
    infoWorker = null;
    lastUpdate = '';
    outdated = updateFailed = refreshing = false;
    info.hidden = remove.hidden = true;
    save.hidden = !workers;
    status.textContent = 'Офлайн-копия удалена. Избранное сохранено.';
    render();
  }

  function clearData() {
    Bar.clearData();
    // Drop open forms even when the device is offline and cannot reload.
    const panel = document.createElement('main');
    panel.className = 'wrap offline__cleared';
    const heading = document.createElement('h1');
    heading.textContent = document.title = 'Данные справочника удалены';
    heading.tabIndex = -1;
    const note = document.createElement('p');
    note.textContent = 'Для следующего открытия понадобится интернет.';
    const home = document.createElement('a');
    home.href = scope.href;
    home.textContent = 'Открыть справочник';
    panel.append(heading, note, home);
    history.replaceState(null, '', scope.href);
    document.body.replaceChildren(panel);
    heading.focus();
  }

  channel?.addEventListener('message', ({data}) => {
    if (data === 'removed' || data === 'cleared') resetCopy();
    if (data === 'cleared') clearData();
  });

  async function deleteCopy(all) {
    const prompt = all
      ? 'Очистить все данные справочника в этом браузере? Удалятся избранное, история просмотров, фильтры, расчёты и офлайн-копия. Для следующего открытия понадобится интернет.'
      : 'Удалить копию с устройства? Для следующего открытия понадобится интернет. Избранное останется.';
    if (removing || !confirm(prompt)) return;
    removing = true;
    render();
    try {
      // Another tab may have installed the copy since this page opened.
      const current = await workers?.getRegistration(scope.href);
      if (current?.scope === scope.href) await current.unregister();
      const names = await window.caches?.keys() || [];
      await Promise.all(names.filter(name => name.startsWith('hp-bar:' + scope.href + ':'))
        .map(name => caches.delete(name)));
      resetCopy();
      if (all) clearData();
      channel?.postMessage(all ? 'cleared' : 'removed');
    } catch {
      status.textContent = all ? 'Не удалось очистить все данные. Повтори попытку.' :
        'Не удалось полностью удалить копию. Повтори попытку.';
    } finally {
      removing = false;
      render();
    }
  }
  remove.addEventListener('click', () => deleteCopy(false));
  clear.addEventListener('click', () => deleteCopy(true));

  if (!workers) {
    save.hidden = true;
    controls.hidden = false;
    return;
  }

  save.addEventListener('click', async () => {
    saving = true;
    render();
    status.textContent = 'Сохраняем справочник…';
    try {
      track(await workers.register(new URL('sw.js', scope), {scope: scope.href, updateViaCache: 'none'}));
    } catch {
      failed();
    } finally {
      saving = false;
      render();
    }
  });

  workers.getRegistration(scope.href).then(existing => {
    if (existing?.scope === scope.href) {
      track(existing);
      checkVersion();
    }
  }).catch(() => {
    status.textContent = 'Не удалось проверить офлайн-копию. Попробуй сохранить её ещё раз.';
  }).finally(() => {
    controls.hidden = false;
  });
})();
