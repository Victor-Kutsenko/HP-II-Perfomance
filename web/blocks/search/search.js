const Search = (() => {
  const synonyms = new Map();
  for (const group of [
    'лед льда льдом ice', 'молоко молока молоком milk', 'лактоза лактозы lactose',
    'сульфит сульфиты сульфитов sulfite sulfites sulphite sulphites', 'глютен глютена gluten',
    'соя сои сою соевый soy', 'яйца яйцо яиц яичный яичного egg eggs', 'орех орехи орехов nuts',
    'пшеница пшеницы пшеничный', 'ячмень ячменя ячменный',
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
  const exact = new Set('алкоголь лед ice джин gin ром rum rhum водка vodka виски текила мескаль бренди вермут ликер биттер вино писко кашаса агуардьенте граппа сухое сладкое сухой сладкий сухая сладкая пино pinot champagne шампанское'.split(' '));

  function tokens(text) {
    return text.toLowerCase().replace(/(?<![\p{L}\p{N}])[еe][\s\p{Pd}]*(\d{3,4})(?![\p{L}\p{N}])/gu, 'e$1')
      .replace(/(?<![\p{L}\p{N}])(?:без\s+алкоголя|безалкогольн[а-я]*|б\s*\/\s*а(?:лк)?|non[\s\p{Pd}]*alcoholic|alcohol[\s\p{Pd}]*free)(?![\p{L}\p{N}])/gu, 'безалкогольный').replaceAll('ё', 'е').normalize('NFD').replaceAll('и\u0306', 'й')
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
    const terms = Array.isArray(query) ? query : tokens(query);
    return terms.every((word, i) => {
      if (word === 'champagne' && ['grande', 'petite'].includes(terms[i - 1])) {
        return index.includes(terms[i - 1] + 'champagne');
      }
      if (exact.has(word) || /^e\d{3,4}$/.test(word)) return index.includes(' ' + word + ' ');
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
  const exclusionWarning = 'Отсутствие компонента не подтверждено. Сверь состав по этикетке или техкарте.';
  const volumePattern = /(?<![\p{L}\p{N}])(\d+(?:\p{Zs}\d{3})*(?:[.,]\d+)?)\s*(мл|ml|миллилитр(?:а|ов)?|л|l|литр(?:а|ов)?)(?![\p{L}\p{N}])/giu;
  const pairedNames = new Set(['персик вишня', 'груша киви', 'мандарин ананас']);

  function milliliters(amount, unit) {
    return Number(amount.replace(/\s/g, '').replace(',', '.')) * (/^[лl]/i.test(unit) ? 1000 : 1);
  }

  function volumeMl(serving) {
    const [, amount, unit] = [...serving.volume.matchAll(volumePattern)][0];
    return String(milliliters(amount, unit));
  }

  function query(raw) {
    let ml;
    const rest = raw.replace(volumePattern, (_, amount, unit) => {
      const value = milliliters(amount, unit);
      ml = ml == null || ml === value ? value : NaN;
      return ' ';
    });
    const terms = tokens(rest);
    const text = terms.join(' ');
    // A minus sign would be lost during tokenization. Preserve hyphenated names.
    const parts = raw.split(/\s[\p{Pd}−]\s+/u);
    const excluded = /(?:^\s*[\p{Pd}−]\s*|[\s,(][\p{Pd}−])[\p{L}\p{N}]/u.test(raw)
      || parts.some((part, i) => i && compositionTerms(part).length &&
        !pairedNames.has(tokens(parts[i-1]).at(-1) + ' ' + tokens(part)[0]))
      || /(?:^|\s)no\s+\p{L}/iu.test(raw)
      || /(?:^| )без(?:лактозн|глютенов|молочн|орехов)/.test(text)
      || /(?:^| )(?:milk|nut|gluten|lactose|dairy) free(?: |$)/.test(text)
      || /(?:^| )(?:без|не|исключить|исключая|without) (?!украшения(?: |$))/.test(text);
    return {terms, text, ml, excluded, empty:!text && ml == null};
  }

  function compositionTerms(text) {
    const source = tokens(text);
    const words = source.filter(word => /^e\d{3,4}$/.test(word)
      || compositionRoots.some(root => word.startsWith(root)));
    if (source.some((word, i) => word.startsWith('молоч') && !source[i+1]?.startsWith('кислот'))) words.push('молоко');
    if (source.includes('e220') || source.join(' ').includes('диоксид серы')) {
      words.push('e220', 'диоксид', 'серы', 'сульфиты');
    }
    if (words.some(word => /^(миндал|фундук|грецк)/.test(word))) words.push('орехи');
    return words;
  }
  function compositionIndex(notice = {}) {
    const labels = {declared:'Подтверждено', risks:'Фактор риска', check:'Требует уточнения'};
    return Object.entries(labels).filter(([part]) => notice[part]).map(([part, label]) => ({
      index:searchIndex(compositionTerms(notice[part])), part, label, text:notice[part]
    }));
  }

  function compositionMatch(row, terms) {
    const relevant = row.composition.filter(entry =>
      terms.some(term => term.length >= 3 && matches(entry.index, [term])));
    if (!relevant.length || !matches(row.search + relevant.map(entry => entry.index).join(''), terms)) return;
    const reason = relevant.map(entry => row.kind !== 'bar' && entry.part === 'declared'
      ? entry.text : entry.label + ' · ' + entry.text).join('\n');
    return {row, level:4, priority:{declared:0, risks:1, check:2}[relevant[0].part], reason};
  }

  function indexEntry(row) {
    const names = row.title.split(' / ');
    const labels = searchIndex([...names, ...(row.aliases || [])]);
    const ingredients = (row.ingredients || []).map(part => ({
      name:part.name, index:searchIndex([part.name, ...(part.aliases || [])])
    }));
    const parts = ingredients.map(part => part.index).join('');
    const fields = Object.entries(row.facts || {}).filter(([, value]) => value)
      .map(([label, value]) => ({label, value, index:searchIndex([value])}));
    for (const value of row.flavors || []) {
      fields.push({label:'Во вкусе', value, index:searchIndex([], [value])});
    }
    return {
      ...row, kind:row.key.split(':')[0],
      names:names.map(name => tokens(name).join(' ')), labels, ingredients, parts, fields,
      composition:compositionIndex(row.notice),
      dishes:(row.dishes || []).map(name => ({name, index:searchIndex([name])})),
      search:labels + parts + fields.map(field => field.index).join('') + searchIndex([row.text])
    };
  }

  function recipeIndex(key, title, record) {
    function servingIndex(serving) {
      return indexEntry({
        key, title, aliases:record.aliases, notice:serving.allergenNotice,
        volume:record.pitcher && serving.volume,
        volumes:serving.volume ? [Number(volumeMl(serving))] : [],
        ingredients:serving.ingredients,
        facts:{'Посуда':serving.glass, 'Основа':record.bases?.join(', '), 'Украшение':record.garnish,
          'Группа':record.group, 'Категория':record.ibaGroup, 'Объём':serving.volume,
          'Описание':record.description, 'Примечание':record.note},
        flavors:[record.profile, ...(record.highlights || []), ...(record.tastingNotes || []),
          ...(record.tastes || [])].filter(Boolean)
      });
    }
    const entry = servingIndex(record);
    if (record.pitcher) entry.pitcher = servingIndex(record.pitcher);
    return entry;
  }

  function result(row, query) {
    if (query.excluded) return;
    const hit = matchRow(row, query) || (row.pitcher && matchRow(row.pitcher, query));
    if (!hit) return;
    if (query.ml != null || (hit.reason && hit.row.volume)) {
      const volume = hit.row.volume || query.ml + ' мл';
      if (!hit.reason) hit.reason = 'Объём · ' + volume;
      else if (!hit.reason.includes('Объём · ' + volume)) hit.reason = volume + ' · ' + hit.reason;
      if (query.ml != null && !query.text) hit.level = 6;
    }
    return hit;
  }

  function ingredientReason(row, terms) {
    const names = row.ingredients.filter(part => terms.some(term => matches(part.index, [term])));
    if (names.length) return 'В составе · ' + names.map(part => part.name).join(', ');
  }

  function matchRow(row, {terms, text, ml}) {
    if (ml != null && !row.volumes?.includes(ml)) return;
    if (!text || row.names.includes(text)) return {row, level:0};
    const field = row.fields.find(item => matches(item.index, terms));
    if (matches(row.labels, terms)) {
      if (row.names.some(name => name.startsWith(text))) return {row, level:1};
      const alias = row.aliases?.find(name => matches(searchIndex([name]), terms));
      const reason = field ? field.label + ' · ' + field.value
        : alias ? 'Другое название · ' + alias : undefined;
      return {row, level:2, reason};
    }
    const notice = compositionMatch(row, terms);
    if (notice) return notice;
    if (matches(row.parts, terms)) return {row, level:3, reason:ingredientReason(row, terms)};
    const direct = matches(row.search, terms);
    const dish = row.dishes.find(d => matches(d.index, terms)
      || (!direct && matches(row.search + d.index, terms)));
    if (dish) return {row, level:5, reason:'К блюду · ' + dish.name};
    if (direct) {
      const details = [];
      const extra = terms.filter(term => !matches(row.labels, [term]));
      const alias = row.aliases?.find(name => {
        const index = searchIndex([name]);
        return terms.some(term => !row.names.some(title => title.includes(term)) && matches(index, [term]));
      });
      if (alias) details.push('Другое название · ' + alias);
      const ingredient = ingredientReason(row, extra);
      if (ingredient) details.push(ingredient);
      const fields = field ? [field] : row.fields.filter(item => extra.some(term => matches(item.index, [term])));
      for (const item of fields.slice(0, 2)) details.push(item.label + ' · ' + item.value);
      return {row, level:6, reason:row.kind === 'topic' ? 'В тексте пособия' : details.join('\n')};
    }
  }

  function showReason(target, hit) {
    let line = target.querySelector?.('.search__reason');
    if (!hit?.reason) {
      line?.remove();
      return;
    }
    if (!line) {
      line = document.createElement('span');
      line.className = 'search__reason';
      target.append(line);
    }
    line.textContent = hit.reason;
  }

  return {query, searchIndex, matches, exclusionWarning, indexEntry, result, showReason, volumeMl, recipeIndex};
})();
