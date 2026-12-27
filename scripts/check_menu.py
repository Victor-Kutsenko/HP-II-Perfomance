"""Read-only comparison with the restaurant's Tilda menu or its saved HTML."""
import argparse
import re
import unicodedata
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

if __package__:
    from .bar_catalog import load_bar_menu
else:
    from bar_catalog import load_bar_menu

URL = 'https://hpekb.ru/perfomance/menu'
WINE = 'rec2213657871'
TINCTURES = 'rec2213148561'
TEQUILA = 'rec2213253671'
GIN = 'rec2213283461'
RECORDS = ('rec2186483461', 'rec2213085111', 'rec2213136061', TINCTURES,
           'rec2213165091', 'rec2213238991', TEQUILA, GIN,
           'rec2213301101', 'rec2213354581', WINE)

# Only external rows in these sections. A product restored to the catalog is compared normally.
EXTERNAL_ONLY = {
    TEQUILA: ('Tier', 'Arette Reposado'),
    GIN: ('Bosford Gin',),
    TINCTURES: ('Сливовая', 'Смородиновая', 'Сливочная лимончелло'),
}


class MenuParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.records = {key: [] for key in RECORDS}
        self.record = None
        self.depth = 0

    def handle_starttag(self, tag, attrs):
        if tag != 'div':
            return
        attrs = dict(attrs)
        if self.depth:
            self.depth += 1
        elif 't-rec' in attrs.get('class', '').split():
            self.record = attrs.get('id')
        elif self.record in self.records and attrs.get('data-elem-type') == 'text':
            self.depth = 1
            self.coords = (float(attrs['data-field-top-value']), float(attrs['data-field-left-value']))
            self.parts = []

    def handle_data(self, data):
        if self.depth:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == 'div' and self.depth:
            self.depth -= 1
            if not self.depth:
                self.records[self.record].append((*self.coords, ' '.join(self.parts).strip()))


MENU_ALIASES = {
    'sartirose': 'sartirosa',
    'geoffreyrosedesaignee': 'geoffroyrosedesaignee',
    'henriborgeoislademoiselledebourgeois': 'henribourgeoislademoiselledebourgeois',
    'chivasregal12': 'chivasregal12yo',
    'theobservatory20': 'theobservatory20yo',
    'laphroaig10': 'laphroaig10yo',
    'macallan12': 'themacallandoublecask12yo',
    'themacallan12': 'themacallandoublecask12yo',
    'themacallan12yo': 'themacallandoublecask12yo',
    'martiniastidoc': 'martiniastidocg',
    'kopkeporto': 'kopkefinerubyporto',
    'kopkefinerubiporto': 'kopkefinerubyporto',
    'pedroximenez': 'valdespinoelcandadopedroximenezsherry',
}


# The restaurant lists one serving per range. Keep product names in the catalog.
MENU_RANGES = {
    'Fruko Schulz': (
        'fruko-schulz', 'fruko-schulz-blue-curacao', 'fruko-schulz-coffee', 'fruko-schulz-triple-sec',
        'fruko-schulz-white-cacao', 'fruko-schulz-brown-cacao', 'fruko-schulz-creme-de-cassis',
        'fruko-schulz-green-mint', 'fruko-schulz-cherry-brandy', 'fruko-schulz-peach', 'fruko-schulz-apricot-brandy',
    ),
    'Soju': ('soju', 'jinro-green-grape', 'jinro-plum', 'jinro-strawberry', 'jinro-peach'),
    'Beach House': ('beach-house', 'beach-house-pink', 'beach-house-white'),
    'LAB №38': ('lab-38', 'lab-38-currant', 'lab-38-cranberry'),
    'Fernet Branca': ('fernet-branca', 'branca-menta'),
    'Carlo Alberto': ('carlo-alberto',),
    "Dewar's 8 Y.O.": ('dewars-8',),
    'Mare': ('gin-mare',),
    'Frapin VS': ('frapin-vs',),
    'Ginato': ('ginato', 'ginato-pompelmo'),
    'UKIYO': ('ukiyo', 'ukiyo-yuzu'),
}


def normalize(name):
    name = unicodedata.normalize("NFD", name.casefold()).replace("и\u0306", "й")
    key = re.sub(r'\W+', '', name)
    return MENU_ALIASES.get(key, key)


def extract(cells, wine):
    # Tilda positions name, price and volume separately on the same line.
    result = {}
    for y, x, text in sorted(cells):
        if x < 650 or 'мл' in text.lower():
            continue
        prices = re.sub(r'\s+', '', text)
        if not re.fullmatch(r'\d+\.-(?:/\d+\.-)?', prices):
            raise ValueError(f'Не удалось прочитать цену {text!r}')
        values = list(map(int, re.findall(r'\d+', prices)))
        names = [name for top, left, name in cells if left < 650 and abs(top - y) <= 16]
        if len(names) != 1 or normalize(names[0]) in result:
            raise ValueError(f'Проверьте строку {names} за {text}')
        key = normalize(names[0])
        sizes = [int(m[1]) for top, left, size in cells if abs(top - y) <= 16
                 and (m := re.fullmatch(r'(\d+)\s*мл', size.lower()))]
        if wine and not sizes:
            if len(values) == 2:
                sizes = [125, 750]
            elif values[0] >= 4400:
                sizes = [750]
            else:
                # Bar-confirmed sizes for single prices without a volume in the wine list.
                sizes = [187 if key in {'martiniastidocg', 'martiniproseccodoc'} else None]
        if len(sizes) != len(values) or (not wine and len(sizes) != 1):
            raise ValueError(f'Проверьте объём {names[0]}')
        result[key] = list(zip(sizes, values))
    if not result:
        raise ValueError('Не найдены строки меню. Проверьте разметку источника.')
    return result


def differences(old, new):
    return [f'{name} — в справочнике {old.get(name, "нет")}, в меню {new.get(name, "нет")}'
            for name in sorted(old.keys() | new.keys()) if old.get(name) != new.get(name)]


def expand_ranges(prices, items):
    names = {item['id']: normalize(item['name']) for item in items}
    expanded = prices.copy()
    for title, ids in MENU_RANGES.items():
        key = normalize(title)
        if key not in prices:
            continue
        servings = expanded.pop(key)
        for product_id in ids:
            # A separate price for a particular flavor takes precedence.
            expanded.setdefault(names[product_id], servings)
    return expanded


def compare(html):
    parser = MenuParser()
    parser.feed(html)
    items = [item for group in load_bar_menu() for item in group['items']]
    expected = {normalize(item['name']): [(s['ml'], s['price']) for s in item['servings']] for item in items}
    if len(expected) != len(items):
        raise ValueError('Повтор названия в справочнике')
    actual = {}
    exceptions = {}
    for record, cells in parser.records.items():
        if record == TINCTURES and not cells:
            continue
        if record == WINE and not any(re.sub(r'\s+', '', text.lower()) == '125мл/750мл' for _, _, text in cells):
            raise ValueError('Проверьте заголовок винной карты и объёмы порций')
        rows = extract(cells, record == WINE)
        if actual.keys() & rows.keys():
            raise ValueError(f'Повтор названия в меню {record}')
        actual.update(rows)
        for name in EXTERNAL_ONLY.get(record, ()):
            key = normalize(name)
            if key in rows and key not in expected:
                exceptions[key] = name
    print(f'Позиций в справочнике — {len(expected)}, в меню — {len(actual)}.')
    if exceptions:
        print(f'Согласованные исключения во внешнем меню — {len(exceptions)}.')
        for key, name in exceptions.items():
            ml, price = actual.pop(key)[0]
            print(f'  {name} — {ml} мл, {price} ₽')
    return differences(expected, expand_ranges(actual, items))


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--html', type=Path, help='Локальная копия меню')
    file = args.parse_args().html
    try:
        if file:
            html = file.read_text(encoding='utf-8')
        else:
            with urlopen(URL, timeout=25) as response:
                html = response.read().decode('utf-8')
        diff = compare(html)
    except (OSError, ValueError, KeyError) as error:
        args.error(str(error))
    if diff:
        print(f'Расхождения — {len(diff)}.')
        print(*diff, sep='\n')
        raise SystemExit(1)
    print('Цены и порции сверяемых позиций совпадают. Для вин без явного объёма применены правила сверки винной карты.')
