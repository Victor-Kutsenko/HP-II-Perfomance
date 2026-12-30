"""One searchable entry per material. Link brands only when named in the recipe."""
import json
import re
from html import unescape

if __package__:
    from .bar_catalog import age_text, bottle_notice, strength_text
else:
    from bar_catalog import age_text, bottle_notice, strength_text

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

    def add(key, title, words, *, aliases=()):
        if key in rows:
            raise ValueError(f'Повтор в поиске {key}')
        rows[key] = dict(key=key, title=title, related=[])
        if words:
            rows[key]['text'] = ' '.join(str(w) for w in words if w)
        if aliases:
            rows[key]['aliases'] = aliases

    def topic_link(key, slug):
        if slug:
            edges.append((key, 'topic:' + slug))

    # Keep each serving independent. The directory and the local catalog
    # pass the same fields through Search.recipeIndex.
    def serving(data):
        return {
            'ingredients': [{k: p[k] for k in ('name', 'aliases') if k in p}
                            for p in data['ingredients']],
            'glass': data.get('glass'), 'volume': data.get('volume'),
            'allergenNotice': data['allergenNotice'],
        }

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
            labels = {'country': 'Страна', 'region': 'Регион', 'producer': 'Производитель',
                      'type': 'Категория', 'materials': 'Сырьё', 'appellation': 'Аппелласьон',
                      'style': 'Стиль', 'color': 'Цвет', 'sweetness': 'Сладость'}
            facts = {label: product[k] for k, label in labels.items() if product.get(k)}
            if 'age' in product:
                facts['Выдержка'] = age_text(product['age'])
            if 'strength' in product:
                facts['Крепость'] = strength_text([product['strength']])
            if product.get('grapes'):
                facts['Сортовой состав'] = ', '.join(product['grapes'])
            if slug and '/' not in group['title'] and ' и ' not in group['title']:
                facts['Группа'] = group['title']
            facts['Раздел'] = group['section']
            add(key, product['name'], [], aliases=[product['aliases']])
            rows[key]['facts'] = facts
            rows[key]['volumes'] = [s['ml'] for s in product['servings']]
            rows[key]['notice'] = bottle_notice(product)[1]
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
            fields = ('aliases', 'tastingNotes', 'bases', 'tastes', 'group', 'garnish',
                      'profile', 'description', 'ibaGroup', 'note', 'highlights')
            recipe = {k: record[k] for k in fields if k in record}
            recipe.update(serving(record))
            if record.get('pitcher'):
                recipe['pitcher'] = serving(record['pitcher'])
            add(key, title, [])
            rows[key]['recipe'] = recipe

    for left, right in dict.fromkeys(edges):
        for source, target in ((left, right), (right, left)):
            rows[source]['related'].append(target)
    return list(rows.values())
