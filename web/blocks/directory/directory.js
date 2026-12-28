(() => {
  const root = new URL('.', document.currentScript.src);
  const dialog = document.querySelector('.directory');
  const open = document.querySelector('.header__search');
  const favorites = document.querySelector('.favorites');
  const categories = {
    topic: 'Теория', bar: 'Меню бара', classic: 'Классические коктейли',
    signature: 'Авторское меню', prep: 'Заготовки', premix: 'Премиксы'
  };
  const symbols = {
    topic: 'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    bar: 'M10 3h4v6l3 4v8H7v-8l3-4zM7 15h10',
    classic: 'M3 4h18l-9 10zM12 14v6m-5 0h10',
    signature: 'M5 8h14l-2 13H7zM12 15l4-12h5M6 13h12',
    prep: 'M6 4h12v4H6zM7 8l-2 4v8h14v-8l-2-4M5 13h14',
    premix: 'M5 3h14v18H5zM8 7h8M9 12h1m4 0h1m-6 4h1m4 0h1'
  };
  function resultLabel(kind) {
    const label = element('small');
    label.dataset.kind = kind;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '16');
    icon.setAttribute('height', '16');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', symbols[kind]);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linejoin', 'round');
    icon.append(path);
    label.append(icon, categories[kind]);
    return label;
  }

  let pending;

  Bar.path = key => {
    const [kind, id] = key.split(':');
    const paths = {topic: 'topics/' + id + '/', classic: 'cocktails/#' + id,
      signature: 'signature-cocktails/#' + id, prep: 'tools/preparations/#' + id,
      bar: 'bar-menu/#' + id, premix: 'tools/premixes/#' + id};
    return new URL(paths[kind], root).href;
  };

  function index() {
    if (!pending) {
      pending = Bar.load(dialog.dataset.index).then(rows => rows.map(row => {
        const names = row.title.split(' / ');
        const labels = [...names, ...(row.aliases || [])];
        return {
          ...row, kind: row.key.split(':')[0],
          names: names.map(name => Bar.tokens(name).join(' ')),
          labels: Bar.searchIndex(labels),
          parts: Bar.searchIndex([row.ingredients]),
          dishes: (row.dishes || []).map(name => Bar.searchIndex([name])),
          search: Bar.searchIndex([...labels, row.ingredients, row.text], row.flavors)
        };
      })).catch(error => {
        pending = null;
        throw error;
      });
    }
    return pending;
  }

  function rank(row, query) {
    if (row.names.includes(query)) return 0;
    if (row.names.some(name => name.startsWith(query))) return 1;
    if (Bar.matches(row.labels, query)) return 2;
    if (Bar.matches(row.parts, query)) return 3;
    if (row.dishes.some(dish => Bar.matches(dish, query)) || !Bar.matches(row.search, query)) return 4;
    return 5;
  }

  function resultGroups(matches, query, saved) {
    if (saved) {
      return Object.entries(categories).map(([kind, label]) =>
        [label, matches.filter(row => row.kind === kind)]);
    }
    const levels = [[], [], [], [], [], []];
    for (const row of matches) levels[rank(row, query)].push(row);
    return [
      ['По названию', [...levels[0], ...levels[1], ...levels[2]]],
      ['В составе', levels[3]],
      ['Сочетается с блюдом', levels[4]],
      ['Другие совпадения', levels[5]]
    ];
  }

  function element(tag, label) {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    return node;
  }

  function link(row) {
    const a = element('a', row.title);
    a.href = Bar.path(row.key);
    return a;
  }

  function setup(panel, saved) {
    const field = panel.querySelector('input');
    const status = panel.querySelector('.directory__status');
    const list = panel.querySelector('.directory__items');
    let revision = 0;
    async function render() {
      const current = ++revision;
      const query = Bar.tokens(field.value).join(' ');
      if (!saved && !query) {
        list.replaceChildren();
        status.textContent = 'Ищите по названию, теме, ингредиенту, вкусу или блюду.';
        return;
      }
      status.textContent = 'Загрузка…';
      let rows;
      try {
        rows = await index();
      } catch {
        if (revision !== current) return;
        status.textContent = 'Не удалось загрузить справочник. Повтори поиск.';
        return;
      }
      if (revision !== current) return;
      if (saved) rows = rows.filter(row => Bar.isFavorite(row.key));
      const matches = rows.filter(row => Bar.matches(row.search, query)
        || row.dishes.some(dish => Bar.matches(row.search + dish, query)));
      status.textContent = matches.length ? 'Найдено материалов: ' + matches.length
        : rows.length ? 'Ничего не найдено. Попробуй другое название.'
        : 'Нажми звёздочку рядом с нужным материалом, чтобы сохранить его на этом устройстве.';
      list.replaceChildren();
      list.scrollTop = 0;
      for (const [label, group] of resultGroups(matches, query, saved)) {
        if (!group.length) continue;
        const section = element('section');
        section.append(element(saved ? 'h2' : 'h3', label + ' · ' + group.length));
        const items = element('ul');
        for (const row of group) {
          const item = element('li');
          item.append(link(row));
          if (!saved) item.append(resultLabel(row.kind));
          if (saved) item.append(Bar.favoriteButton(row.key, row.title, () => {
            render();
            field.focus({preventScroll: true});
          }));
          items.append(item);
        }
        section.append(items);
        list.append(section);
      }
    }
    field.addEventListener('input', render);
    if (saved) {
      window.addEventListener('storage', render);
      window.addEventListener('pageshow', render);
      render();
    } else {
      // Mobile keyboards shrink the visual viewport even when dvh stays unchanged.
      const fitViewport = () => {
        if (!dialog.open || !window.visualViewport) return;
        dialog.style.setProperty('--visible-height', window.visualViewport.height + 'px');
        dialog.style.setProperty('--visible-top', window.visualViewport.offsetTop + 'px');
      };
      window.visualViewport?.addEventListener('resize', fitViewport);
      window.visualViewport?.addEventListener('scroll', fitViewport);
      open.hidden = false;
      open.addEventListener('click', () => {
        dialog.showModal();
        fitViewport();
        field.select();
        render();
      });
      list.addEventListener('click', e => {
        if (e.target.closest('a')) dialog.close();
      });
      dialog.querySelector('button').addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', e => {
        if (e.target === dialog) dialog.close();
      });
    }
  }

  function refreshFavorites() {
    Bar.syncFavorites();
    window.dispatchEvent(new Event('favoriteschange'));
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshFavorites();
  });
  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith('hp-perfomance-bar:favorite:')) refreshFavorites();
  });
  setup(dialog, false);
  if (favorites) setup(favorites, true);

  Bar.related = async (key, container) => {
    let rows;
    try {
      rows = await index();
    } catch {
      return; // A missing index must never hide a recipe.
    }
    const ids = new Set(rows.find(row => row.key === key)?.related);
    // The recipe already links its preparations next to the ingredients.
    for (const id of ids) {
      if (id.startsWith('prep:')) ids.delete(id);
    }
    if (!ids.size) return;
    const prep = key.startsWith('prep:');
    const block = element(prep ? 'div' : 'details');
    block.className = 'directory__related';
    if (!prep) block.append(element('summary', 'Связанные материалы · ' + ids.size));
    for (const [kind, label] of Object.entries(categories)) {
      const group = rows.filter(row => row.kind === kind && ids.has(row.key));
      if (!group.length) continue;
      const links = element('div');
      links.append(element('strong', label), ...group.map(link));
      block.append(links);
    }
    container.replaceChildren(block);
  };

  Bar.zoom = image => {
    if (!image) return;
    const button = element('button');
    button.className = 'directory__photo';
    button.type = 'button';
    button.setAttribute('aria-label', 'Увеличить фото. ' + image.alt);
    button.setAttribute('aria-haspopup', 'dialog');
    const status = element('span', 'Загрузка фото…');
    status.setAttribute('role', 'status');
    image.replaceWith(button);
    button.append(image, status);
    function loaded() {
      if (image.naturalWidth) {
        status.remove();
      } else {
        image.hidden = true;
        button.disabled = true;
        button.removeAttribute('aria-label');
        status.textContent = 'Фото недоступно';
      }
    }
    if (image.complete) loaded();
    else {
      image.addEventListener('load', loaded, {once: true});
      image.addEventListener('error', loaded, {once: true});
    }
    button.addEventListener('click', () => {
      const view = element('dialog');
      view.className = 'directory__viewer';
      view.setAttribute('aria-label', image.alt);
      const close = element('button', '×');
      close.setAttribute('aria-label', 'Закрыть фото');
      close.className = 'directory__close';
      view.append(close, image.cloneNode());
      document.body.append(view);
      view.addEventListener('click', () => view.close());
      view.addEventListener('close', () => view.remove(), {once: true});
      view.showModal();
    });
  };
})();
