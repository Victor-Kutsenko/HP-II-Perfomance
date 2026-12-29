// Shared by the static catalogs. Keep storage separate from other Pages projects.
const Bar = (() => {
  const prefix = 'hp-perfomance-bar:';
  const fallback = new Map();
  let cleared = false;

  function clearData() {
    // An unload handler must not write the old selection back after a reset.
    cleared = true;
    fallback.clear();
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

  const synonyms = new Map();
  for (const group of [
    'молоко молока milk',
    'сульфит сульфиты сульфитов', 'глютен глютена gluten',
    'яйцо яйца яиц яичный яичного', 'орех орехи орехов', 'соя сои соевый',
    'лактоза лактозы', 'пшеница пшеницы пшеничный', 'ячмень ячменя ячменный',
    'альбумин альбумина', 'следы следах следов',
    'чай чаи чая чайный tea', 'лимонад лимонады лимонада lemonade',
    'мандарин мандарины мандарина мандариновый мандариновое mandarin',
    'персик персика персики персиковый персиковое peach', 'спайси спайзи spicy',
    'дейзи дэйзи daisy', 'сейдж сэйдж sage', 'сауэр сауер sour',
    'хайболл хайбол highball', 'спритц спритз spritz', 'маракуйя маракуйи маракуя',
    'джин gin', 'ром rum rhum', 'водка vodka', 'виски whiskey whisky',
    'текила tequila', 'мескаль mezcal', 'бренди brandy', 'коньяк cognac',
    'вермут vermouth', 'ликер liqueur', 'биттер bitter', 'вино wine',
    'писко pisco', 'кашаса cachaca', 'граппа grappa', 'агуардьенте aguardiente',
    'пино pinot', 'просекко prosecco', 'шампанское champagne', 'кампари campari', 'бурбон bourbon',
    'сироп syrup', 'сок фреш juice', 'лимон лимона лимонный lemon',
    'лайм лайма лаймовый lime', 'апельсин апельсина апельсиновый orange',
    'ананас ананаса ананасовый pineapple', 'грейпфрут грейпфрута грейпфрутовый grapefruit',
    'груша груши грушевый pear', 'яблоко яблока яблочный apple',
    'сахар сахара сахарный sugar', 'сливки cream', 'мята мяты mint',
    'кофе кофейный coffee', 'вишня вишни вишневый cherry', 'тархун эстрагон tarragon',
    'томям tomyum', 'креветка креветкой креветки креветками креветок', 'тунец тунца тунцом',
    'лосось лосося лососем', 'курица курицей куриные', 'говядина говядины говядиной',
    'дым дымный дымная дымное дымной дымно', 'торф торфяной торфяная торфяное',
    'ваниль ванили ванилью ванильный ванильная', 'миндаль миндаля миндальный миндальная миндальное миндальной',
    'цитрус цитруса цитрусом цитрусовый цитрусовая цитрусовое цитрусовой цитрусовые',
    'трава трав травы травами травяной травяная травяными',
    'пряный пряная пряное пряной пряности пряность пряностей пряностью пряностями пряные пряным',
    'фрукт фрукты фруктами фруктовый фруктовая фруктово фруктовое фруктовые фруктовым',
    'ягода ягод ягоды ягодный ягодная ягодное ягодной', 'шоколад шоколаде шоколадный шоколадная шоколадное шоколадом'
  ]) {
    const options = group.split(' ');
    for (const word of options) synonyms.set(word, options);
  }
  const exact = new Set('джин gin ром rum rhum водка vodka виски текила мескаль бренди вермут ликер биттер вино писко кашаса агуардьенте граппа сухое сладкое сухой сладкий сухая сладкая пино pinot champagne шампанское'.split(' '));

  function tokens(text) {
    return text.toLowerCase().replace(/(?<![\p{L}\p{N}])е(?=\d{3}\b)/gu, 'e').replaceAll('ё', 'е').normalize('NFD').replaceAll('и\u0306', 'й')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/(?<![\p{L}\p{N}])(том|tom)[\s\p{Pd}]+(ям|yum)(?![\p{L}\p{N}])/gu, '$1$2')
      .match(/[\p{L}\p{N}]+/gu) || [];
  }

  function searchIndex(fields, flavors = []) {
    // A comparison with another bottle is not a name or flavor of this drink.
    const profile = flavors.map(text => text.replace(/,\s*чем у [^.?!]*/giu, ''));
    const words = tokens([...fields, ...profile].join(' '));
    const indexed = new Set();
    for (const [i, word] of words.entries()) {
      // Grande/Petite Champagne are cognac crus, not sparkling wine.
      if (word === 'champagne' && ['grande', 'petite'].includes(words[i - 1])) {
        indexed.add(words[i - 1] + 'champagne');
        continue;
      }
      indexed.add(word);
      for (const alias of synonyms.get(word) || []) indexed.add(alias);
    }
    return ' ' + [...indexed].join(' ') + ' ';
  }

  function matches(index, query) {
    const terms = tokens(query);
    return terms.every((word, i) => {
      if (word === 'champagne' && ['grande', 'petite'].includes(terms[i - 1])) {
        return index.includes(terms[i - 1] + 'champagne');
      }
      if (exact.has(word)) return index.includes(' ' + word + ' ');
      return index.includes(word.length <= 3 ? ' ' + word : word);
    });
  }

  // Index only composition terms, never vintages, strengths or brand comparisons in source notes.
  const compositionRoots = [
    'молок','молоч','лактоз','сульфит','диоксид','серы','глютен','яйц','яич','альбумин','белк',
    'миндал','орех','фундук','грецк','соя','сои','соев','пшениц','пшенич','ячмен','злак','рыб','анчоус',
    'сельдер','киви','кокос','ананас','ябло','банан','груш','слива','сливы','сливов','вишн','персик',
    'клубни','грейпфрут','лимон','апельсин','цитрус','какао','кунжут','арахис','горчиц','следы','следах',
    'красител','рожь','ржан','овес','овсян','горох','кревет','ракообраз','моллюск',
  ];
  function compositionTerms(text) {
    const words = tokens(text).filter(word => /^e\d{3,4}$/.test(word)
      || compositionRoots.some(root => word.startsWith(root)));
    if (words.some(word=>word.startsWith('молоч'))) words.push('молоко');
    return words;
  }
  function compositionIndex(notices = []) {
    const fields = {declared:'Подтверждено', risks:'Фактор риска', check:'Требует уточнения'};
    return notices.filter(Boolean).flatMap((notice,i) => Object.entries(fields).flatMap(([part, label]) => {
      if (!notice[part]) return [];
      const terms = compositionTerms(notice[part]);
      const size = notices.length > 1 ? (i ? ' · 1 л' : ' · 350 мл') : '';
      return [{index:searchIndex(terms), part, label:label + size, text:notice[part]}];
    }));
  }

  function recipeIndex(fields, notice) {
    const base = searchIndex(fields);
    return base + compositionIndex([notice]).map(row => row.index).join('');
  }

  function compositionMatch(entries, query, index) {
    const terms = tokens(query);
    if (!terms.length) return;
    return entries.find(entry => terms.some(term => term.length >= 3 && matches(entry.index, term))
      && matches(index + entry.index, query));
  }

  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Ошибка загрузки каталога');
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error('Пустой каталог');
    return data;
  }

  function allergens(notice = {}, status = 'unknown', panel = document.createElement('div')) {
    const bottle = Boolean(panel.dataset.notice);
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
    button.textContent = selected ? '★' : '☆';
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
      && /^(classic|signature|prep|topic|bar|premix):[a-z0-9-]+$/.test(item.key)).slice(0, 6) : [];
  }

  function visit(key, label) {
    const others = recent().filter(item => item.key !== key);
    save('recent', [{key, label}, ...others].slice(0, 6), 'localStorage');
  }

  return {read, save, clearData, syncFavorites, tokens, searchIndex, matches, recipeIndex, compositionIndex, compositionMatch, load, allergens, isFavorite, favoriteButton, recent, visit};
})();
