"""One searchable entry per material. Link brands only when named in the recipe."""
import json
import re
from html import unescape

if __package__:
    from .bar_catalog import bottle_notice
else:
    from bar_catalog import bottle_notice

BASE_TOPIC = {
    'Виски': 'whisky', 'Ром': 'rum', 'Бренди': 'brandy-pisco', 'Писко': 'brandy-pisco',
    'Ликёр': 'liqueurs', 'Текила': 'tequila', 'Мескаль': 'mezcal', 'Биттер': 'amaro',
    'Игристое вино': 'sparkling', 'Вино': 'wine', 'Джин': 'gin', 'Водка': 'vodka',
    'Вермут': 'vermouth', 'Коньяк': 'cognac',
}
GROUP_TOPIC = {
    **BASE_TOPIC, 'Виски / Бурбон': 'whisky',
    'Коньяк / Бренди': 'brandy-pisco', 'Белое вино': 'wine', 'Красное вино': 'wine',
    'Херес и портвейн': 'fortified',
}
PRODUCT_TOPIC = {
    **dict.fromkeys(['martini-fiero', 'martini-rosso', 'martini-bianco', 'martini-extra-dry',
                     'carlo-alberto'], 'vermouth'),
    **dict.fromkeys(['campari', 'aperol', 'sarti-rose', 'fernet-branca', 'branca-menta',
                     'jagermeister', 'becherovka'], 'amaro'),
    'frapin-vs': 'cognac', 'frapin-vsop': 'cognac',
}
BRANDS = {'кампари': 'campari', 'апероль': 'aperol', 'фернет бранка': 'fernet-branca',
          'бейлис': 'baileys', 'егермейстер': 'jagermeister'}


def directory(web, catalogs, bar_menu):
    rows = {}
    edges = []

    def add(key, title, words, *, aliases=(), parts=()):
        if key in rows:
            raise ValueError(f'Повтор в поиске {key}')
        rows[key] = dict(key=key, title=title, text=' '.join(str(w) for w in words if w), related=[])
        if aliases:
            rows[key]['aliases'] = aliases
        if parts:
            rows[key]['ingredients'] = ' '.join(dict.fromkeys(parts))

    def topic_link(key, slug):
        if slug:
            edges.append((key, 'topic:' + slug))

    def ingredients(parts, key):
        for part in parts:
            yield part['name']
            yield from part.get('aliases', [])
            if part.get('preparationId'):
                edges.append((key, 'prep:' + part['preparationId']))

    for group in json.loads((web / 'data/topics.json').read_text(encoding='utf-8')):
        for topic in group['topics']:
            slug = topic['slug']
            html = (web / 'topics' / (slug + '.html')).read_text(encoding='utf-8')
            words = unescape(re.sub('<[^>]+>', ' ', html)).lower().split()
            add('topic:' + slug, topic['title'], [topic['description'], *dict.fromkeys(words)])

    for group in bar_menu:
        for product in group['items']:
            key = 'bar:' + product['id']
            slug = PRODUCT_TOPIC.get(product['id'], GROUP_TOPIC.get(group['title']))
            topic_link(key, slug)
            if product.get('preparationId'):
                edges.append((key, 'prep:' + product['preparationId']))
            # A serving suggestion may mention an entirely different drink.
            fields = ('type', 'country', 'region', 'producer', 'materials', 'appellation', 'style', 'color',
                      'sweetness', 'strength', 'age')
            heading = group['title'] if slug and '/' not in group['title'] and ' и ' not in group['title'] else ''
            add(key, product['name'], [group['section'], heading, *(product.get(k) for k in fields),
                                       *product.get('grapes', [])], aliases=[product['aliases']])
            rows[key]['notices'] = [bottle_notice(product)[1]]
            rows[key]['dishes'] = product['dishNames']
            rows[key]['flavors'] = [product['taste'], product['finish']]

    for name, kind in [('cocktails', 'classic'), ('signature-cocktails', 'signature'),
                       ('preparation-recipes', 'prep'), ('premix-recipes', 'premix')]:
        for record in catalogs[name]:
            key = kind + ':' + (record.get('id') or record['cocktailId'])
            parts = list(ingredients(record['ingredients'], key))
            if record.get('pitcher'):
                parts.extend(ingredients(record['pitcher']['ingredients'], key))
            title = record['name']
            if 'russian' in record:
                title = record['russian'] + ' / ' + title
                if record.get('garnishPreparationId'):
                    edges.append((key, 'prep:' + record['garnishPreparationId']))
                for base in record['bases']:
                    if base == 'Бренди' and any('коньяк' in p.lower() for p in parts):
                        base = 'Коньяк'
                    topic_link(key, BASE_TOPIC.get(base))
                if any(re.search(r'\b(кофе|эспрессо)\b', part.lower()) for part in parts):
                    topic_link(key, 'coffee')
                if any(re.search(r'\b(херес|портвейн)\b', part.lower()) for part in parts):
                    topic_link(key, 'fortified')
                if record.get('menuGroup') == 'teas':
                    topic_link(key, 'tea')
                for brand, product_id in BRANDS.items():
                    if any(brand in part.lower().replace('ё', 'е').replace('-', ' ') for part in parts):
                        edges.append((key, 'bar:' + product_id))
            if kind == 'premix':
                edges.append((key, 'signature:' + record['cocktailId']))
            add(key, title, [*record.get('tastingNotes', []),
                             *record.get('bases', []), *record.get('tastes', []),
                             record.get('glass'), record.get('group'), record.get('garnish'),
                             record.get('profile'), record.get('description'), record.get('ibaGroup')],
                aliases=record.get('aliases', []), parts=parts)
            rows[key]['notices'] = [record['allergenNotice']]
            if record.get('pitcher'):
                rows[key]['notices'].append(record['pitcher']['allergenNotice'])

    for left, right in dict.fromkeys(edges):
        for source, target in ((left, right), (right, left)):
            rows[source]['related'].append(target)
    return list(rows.values())
