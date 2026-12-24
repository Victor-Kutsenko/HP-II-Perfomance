"""Read-only comparison with the restaurant's Tilda menu or its saved HTML."""
import argparse
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

if __package__:
    from .bar_catalog import load_bar_menu
else:
    from bar_catalog import load_bar_menu

URL = 'https://hpekb.ru/perfomance/menu'
WINE = 'rec2213657871'
RECORDS = ('rec2186483461', 'rec2213085111', 'rec2213136061', 'rec2213148561',
           'rec2213165091', 'rec2213238991', 'rec2213253671', 'rec2213283461',
           'rec2213301101', 'rec2213354581', WINE)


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


def normalize(name):
    return re.sub(r'\W+', '', name.casefold().replace('ё', 'е'))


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
        if wine:
            sizes = [125, 750] if len(values) == 2 else [750 if values[0] >= 4400 else None]
        else:
            sizes = [int(m[1]) for top, left, size in cells if abs(top - y) <= 16
                     and (m := re.fullmatch(r'(\d+)\s*мл', size.lower()))]
            if len(sizes) != 1 or len(values) != 1:
                raise ValueError(f'Проверьте объём {names[0]}')
        result[normalize(names[0])] = list(zip(sizes, values))
    if not result:
        raise ValueError('Не найдены строки меню. Проверьте разметку источника.')
    return result


def differences(old, new):
    return [f'{name} — в справочнике {old.get(name, "нет")}, в меню {new.get(name, "нет")}'
            for name in sorted(old.keys() | new.keys()) if old.get(name) != new.get(name)]


def compare(html):
    parser = MenuParser()
    parser.feed(html)
    actual = {}
    for record, cells in parser.records.items():
        if record == WINE and not any(re.sub(r'\s+', '', text.lower()) == '125мл/750мл' for _, _, text in cells):
            raise ValueError('Проверьте заголовок винной карты и объёмы порций')
        rows = extract(cells, record == WINE)
        if actual.keys() & rows.keys():
            raise ValueError(f'Повтор названия в меню {record}')
        actual.update(rows)
    items = [item for group in load_bar_menu() for item in group['items']]
    expected = {normalize(item['name']): [(s['ml'], s['price']) for s in item['servings']] for item in items}
    if len(expected) != len(items):
        raise ValueError('Повтор названия в справочнике')
    print(f'Позиций в справочнике — {len(expected)}, в меню — {len(actual)}.')
    return differences(expected, actual)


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
        print(*diff, sep='\n')
        raise SystemExit(1)
    print('Цены совпадают. Для одиночных цен вин объём требует подтверждения.')
