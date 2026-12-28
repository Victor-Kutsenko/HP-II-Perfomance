# Сверка бутылок для команды бара

Позиций со статусом `check-label` — 29. Сверяйте этикетку и контрэтикетку бутылки в баре. Годы, крепость и фотографии из источников служат ориентирами. Дата относится к проверке источников.

Отдельно отмечены [подтверждения команды](bar-menu.md). После сверки обновите карточку и источники в [каталоге](../web/data/bar-products/). Этот файл обновляется командой `python3 scripts/bar_sources.py`.

## Аллергены в барной карте

Сведения о составе могут быть неполными или относиться к другому выпуску. Сфотографируйте обе стороны бутылки и зафиксируйте выпуск или год урожая. Если маркировка неполная, запросите у поставщика спецификацию этой партии. При сверке вин отдельно проверьте сульфиты.

**Первоочередная сверка по аллергенам — 9**

- **Oakheart Original Black** — Для Black 35 % описаны ноты тёмного шоколада и пряностей. По вкусу нельзя определить наличие какао или молока. Уточни состав добавок у поставщика.
- **Oakheart Original White** — В описании White 35 % магазин «Градусы» упоминает тропические ноты без указания конкретных фруктов. Уточни состав добавок и ароматизаторов у поставщика.
- **The Observatory 20 Y.O.** — Сведения о глютене в готовом виски для этого выпуска не найдены. Для Signature Series 20 лет указан зерновой дистиллят. Уточни используемые злаки и добавки после перегонки. Сливочные ноты не подтверждают наличие молока.
- **Torres 10** — Weinquelle указывает сульфиты для Torres 10 (38 %, 700 мл). Поставщик предупреждает о возможных следах других аллергенов. До подачи гостю с аллергией запроси спецификацию партии.
- **Père Magloire VSOP** — Hanseaten Select и Weisshaus указывают сульфиты для VSOP (40 %, 700 мл). По другим аллергенам данные продавцов расходятся. До подачи гостю с аллергией уточни состав партии у поставщика.
- **Frapin VS 1270 Grande Champagne** — Tesco указывает диоксид серы и сульфиты для Frapin 1270 (40 %). Master of Malt не указывает для 1270 аллергенов, подлежащих маркировке. Сведения расходятся с Tesco. Запроси спецификацию этой партии.
- **Espolòn Añejo** — Швейцарский магазин Flaschenpost указывает сульфиты для Espolòn Añejo (40 %, 700 мл). Для российской партии данных нет. Сверь сведения с поставщиком именно для Añejo. У Cristalino другая маркировка.
- **Fruko Schulz White Cacao** — В чешском описании White Cacao 24 % указан вкус какао. Полного состава российского выпуска нет. Уточни у поставщика наличие молочного белка и сои.
- **Fruko Schulz Brown Cacao** — Для чешского Brown Cacao 24 % производитель перечисляет экстракт какао, карамель и ваниль. Состав российского выпуска не подтверждён. Уточни у поставщика наличие молочного белка и сои.

## Ингредиенты рецептов и заготовок

Сверьте марку и состав на упаковке, включая возможные следы аллергенов. В таблице указано, что проверить. Наличие сырья при производстве само по себе не подтверждает наличие аллергена в готовом продукте. Внесите результаты в [справочник ингредиентов](../web/data/ingredients.json).

| Ингредиент | Что проверить | Где указан напрямую | Источник для сверки |
| --- | --- | --- | --- |
| Альбумин | происхождение белка, в том числе яичного | Банановая пена с ванилью | Этикетка |
| Амаретто | сырьё конкретной марки, в том числе миндаль | French Connection, IBA Tiki | Этикетка |
| Ароматизатор «Орех и карамель» | орехи | Виски на грецком орехе | Этикетка |
| Ароматизатор «Пина-колада» | происхождение кокосового аромата | Кордиал «Ананас» | Этикетка |
| Банановое молоко | молоко или растительная основа, в том числе соя и орехи | Банановая пена с ванилью | Этикетка |
| Банановый сироп | банан или ароматизатор | Кордиал «Банан», Банановая пена с ванилью | Этикетка |
| Белый какао-ликёр | молочные компоненты в конкретном выпуске | Grasshopper | Этикетка |
| Белый шоколадный велюр на бокале | молоко и соя | Pepper Gimlet | Этикетка |
| Брют Champagne или Prosecco | сульфиты | Old Cuban | Этикетка |
| Фалернум | миндаль в некоторых марках, включая Velvet Falernum | Chartreuse Swizzle, Illegal, Three Dots and a Dash, Zombie | [Источник](https://www.diffordsguide.com/beer-wine-spirits/173/velvet-falernum) |
| Франжелико | фундук в сырье, маркировка готового ликёра | IBA Tiki | [Источник](https://frangelico.com/en-us/about/) |
| Игристое вино | сульфиты | Russian Spring Punch | Этикетка |
| Имбирное печенье | злаки, молоко и яйцо, глютен | Almond Rocks | Этикетка |
| Калуа | версия ликёра — для Original производитель не указывает молочных компонентов | Espresso Martini | [Источник](https://www.kahlua.com/en/faq/) |
| Херес амонтильядо | сульфиты | Sherry Cobbler | Этикетка |
| Херес пало кортадо | сульфиты | Sherry Cobbler | Этикетка |
| Красное вино | сульфиты | New York Sour | Этикетка |
| Лилле Блан | сульфиты | Corpse Reviver #2, Vesper | [Источник](https://www.lillet.com/en-gb/nutrition-calories) |
| Миндальный оршад | миндаль | Mai-Tai, Trinidad Sour | Этикетка |
| Миндальный сироп | миндаль | Кордиал «Миндаль» | Этикетка |
| Молоко | лактоза | Сливочный лимончелло | Этикетка |
| Охлаждённое шампанское | сульфиты | Champagne Cocktail | Этикетка |
| Охлаждённые сливки | лактоза | Irish Coffee | Этикетка |
| Персиковый сироп | персик или ароматизатор | Кордиал «Персик», Персиковый мармелад | Этикетка |
| Портвейн Tawny | сульфиты | Porto Flip | Этикетка |
| Просекко | сульфиты | Bellini, Mimosa, Spritz | Этикетка |
| Шампанское | сульфиты | French 75 | Этикетка |
| Шампанское, отдельно | сульфиты | Porn Star Martini | Этикетка |
| Шоколад с грецким орехом | молоко и соя | Nut Fashion | Этикетка |
| Шоколадная глазурь | молоко и соя | Шоколад с грецким орехом | Этикетка |
| Сироп киви | киви или ароматизатор | Pear & Kiwi Lemonade, Pear & Kiwi Tea | Этикетка |
| Сироп «Яблоко/киви» | яблоко и киви или ароматизаторы | Кордиал «Яблоко» | Этикетка |
| Сладкий красный вермут | сульфиты | Americano, Boulevardier, Hanky Panky, Manhattan, Martinez, Negroni, Vieux Carré, Rabo de Galo, Tipperary | Этикетка |
| Сладкий вермут | сульфиты | Remember the Maine | Этикетка |
| Сливки | лактоза | Alexander, Ramos Fizz, Grasshopper | Этикетка |
| Сливовый сироп | слива или ароматизатор | Кордиал «Слива» | Этикетка |
| Соевый соус | соя и пшеница, глютен | Сангрита | Этикетка |
| Сухое белое вино | сульфиты | Kir, Pisco Punch | Этикетка |
| Сухой вермут | сульфиты | Dry Martini, Tuxedo, Cardinale | Этикетка |
| Тёмный какао-ликёр | молочные компоненты в конкретном выпуске | Alexander | Этикетка |
| Вишнёвый сироп | вишня или ароматизатор | Peach & Cherry Lemonade, Peach & Cherry Tea, Кордиал «Вишня» | Этикетка |
| Вустерширский соус | рыба (анчоусы) и ячменный солодовый уксус в некоторых марках, глютен | Bloody Mary, Сангрита | [Источник](https://www.heinz.com/fr-FR/products/05000111041836-sauce-worcestershire) |

## Аперитив

### Martini Fiero

- Bacardi для России указывает 15 %. Прежнее значение — 14,9 %. Данные о сульфитах расходятся.
- **Проверьте** крепость и сведения о сульфитах на этикетке.
- Источники проверены 2026-12-27 · [Производитель](https://www.bacardilimited.com/nutrition/martini?brand_locale=ru-RU) · [Источник 1](https://www.martini.com/products/martini-fiero/) · [Источник 2](https://www.thespiritsbusiness.com/2019/03/martini-takes-on-aperol-with-new-fiero-vermouth/) · [Источник 3](https://www.bacardilimited.com/nutrition/martini?brand_locale=en-GL) · [Источник 4](https://business.kuper.ru/products/15760450-vermut-martini-fiero-krasnyy-sladkiy-italiya-500-ml-c8d5258) · [Фото](https://www.viinikauppa.com/catalog/martini-fiero-75cl)

### Martini Bianco

- Bacardi для России указывает 14,9 %. Прежнее значение — 15 %. Данные о сульфитах расходятся.
- **Проверьте** крепость и сведения о сульфитах на этикетке.
- Источники проверены 2026-12-27 · [Производитель](https://www.bacardilimited.com/nutrition/martini?brand_locale=ru-RU) · [Источник 1](https://www.martini.com/products/martini-bianco/) · [Источник 2](https://www.jonescaffe.it/martini-rinnova-bottiglia-ed-etichetta-torna-la-denominazione-vermouth/) · [Источник 3](https://www.bacardilimited.com/nutrition/martini?brand_locale=en-GL) · [Источник 4](https://magnit.ru/product/1000340083-martini_byanko_aromatizirovannyy_vinogradosoderzhashchiy_napitok_15_1l_steklyannaya_butylka_6) · [Фото](https://kd.com.pl/brands/bacardi-martini/)

### Sarti Rosa

- Болонья указана как место основания дома Sarti.
- **Проверьте** место производства.
- Источники проверены 2026-12-26 · [Производитель](https://www.sartiaperitivo.com/faq/) · [Источник 1](https://www.sartiaperitivo.com/en-us/our-products/sarti-rosa/) · [Фото](https://www.drinks.ch/de/sarti-rosa-aperitivo-70cl.html)

## Ром

### Oakheart Original Black

- В реестре указан изготовитель для выпуска 250 мл.
- **Проверьте** объём бутылки, изготовителя и адрес производства.
- Источники проверены 2026-12-27 · [Источник 1](https://hhall.ru/product/rom-oakheart-original-black/) · [Источник 2](https://megamarket.ru/catalog/details/rom-oakheart-black-35-07-l-700009210187/) · [Источник 3](https://tvz1911.ru/contacts/) · [Источник 4](https://expertkachestvo.ru/old.reestr-sertifikatov/?DATE_ACTIVE_FROM=12.2026) · [Фото](https://magnumvino.ru/catalog/id/649629/)

## Ликёр

### Fruko Schulz White Cacao

- **Команда подтвердила** российский выпуск, крепость 24 % и порцию 40 мл за 390 ₽.
- На фото чешский выпуск. Его состав нельзя переносить на российский.
- **Проверьте** состав по контрэтикетке. Сделайте фото российской бутылки с обеих сторон.
- Источники проверены 2026-12-27 · [Производитель](https://www.fruko-schulz.com/upload/270503698-chehiya-fruko-shulc.pdf#page=15) · [Источник 1](https://www.frukoshop.cz/fruko-schulz-creme-de-cacao-liker-24-0-7-l/) · [Фото](https://www.frukoshop.cz/fruko-schulz-creme-de-cacao-liker-24-0-7-l/)

### Fruko Schulz Brown Cacao

- **Команда подтвердила** российский выпуск, крепость 24 % и порцию 40 мл за 390 ₽.
- На фото чешский выпуск. Его состав нельзя переносить на российский.
- **Проверьте** состав по контрэтикетке. Сделайте фото российской бутылки с обеих сторон.
- Источники проверены 2026-12-27 · [Производитель](https://www.fruko-schulz.com/upload/270503698-chehiya-fruko-shulc.pdf#page=15) · [Источник 1](https://www.frukoshop.cz/fruko-schulz-creme-de-cacao-brown-flavored-24-0-7-l/) · [Фото](https://www.frukoshop.cz/fruko-schulz-creme-de-cacao-brown-flavored-24-0-7-l/)

## Белое вино

### Mare & Grill

- Справочная крепость — 9,5 %.
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-26 · [Источник 1](https://online.metro-cc.ru/products/075l-vino-mare-gril-vinya-verde-uayt-bl-psh) · [Источник 2](https://www.1nos.ru/item/mare-grill-vinho-verde.htm) · [Источник 3](https://kuper.ru/products/22828007-vino-mare-grill-vinho-verde-quintas-das-arcas-beloe-polusuhoe-750-ml-portugaliya-445c8b9) · [Фото](https://www.kluchik-vologda.ru/product/vino-mare-grill-branco-vinho-verde-doc-ordinarnoe-beloe-polusukhoe-95-075-l-portugaliya)

### Crab & More Chardonnay

- Справочная крепость — 12,5 %.
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-26 · [Источник 1](https://www.alcoplaza.ru/Wine/bronco-wine-company-crab-more-chardonnay-california-ava-075-2025) · [Источник 2](https://simplewine.ru/catalog/product/crab_more_chardonnay_075_161079/) · [Источник 3](https://online.metro-cc.ru/products/075l-vino-krab-end-mo-shard-bl-psh-248753) · [Фото](https://vinotheque.ru/catalog/vino/beloe/vino_chardonnay_crab_more_2023_0_75_l/)

### Nik Weis Urban Riesling

- Крепость по годам урожая — 2024 (≈ 10,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Производитель](https://www.nikweis.com/wp-content/uploads/eng_Nik-Weis_Urban-Riesling.pdf#page=1) · [Источник 2](https://www.lavinateria.net/en/white-wines/11681-urban-riesling-mosel-nik-weis-4013231000158.html) · [2024](https://www.nikweis.com/wp-content/uploads/eng_Nik-Weis_Urban-Riesling.pdf#page=1) · [Фото](https://tienda.cvne.com/es/productos/576-nikweis-urban-botella-75cl.html)

### Maximin Riesling

- Крепость по годам урожая — 2025 (10,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-28 · [Производитель](https://maximingruenhaus.de/en/wines/maximin) · [Источник 1](https://www.schlumberger.de/weingut-maximin-gruenhaus/maximin-riesling-2025/904016-2025) · [2025](https://simplewine.ru/catalog/product/riesling_maximin_2025_075_161523/) · [Фото](https://www.vino.com/en/dettaglio/mosel-qba-maximin-riesling-maximin-grunhaus-2023.html)

### Colterenzio Pfefferer

- Крепость по годам урожая — 2025 (12,5 %), 2024 (12,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-28 · [Производитель](https://www.colterenzio.it/en/the-wines/pfefferer-2025-igt-vigneti-delle-dolomiti-moscato-giallo/) · [Источник 1](https://vinopolis.mx/wp-content/uploads/2024/01/Colterenzio_Pfefferer_EN.pdf#page=1) · [Источник 3](https://loveinabottle.de/2025-Pfefferer-Colterenzio-Schreckbichl/03308) · [2025](https://www.colterenzio.it/en/the-wines/pfefferer-2025-igt-vigneti-delle-dolomiti-moscato-giallo/) · [2024](https://www.krasnikovwine.ru/catalog/skidki/pfefferer_vino_molodoe_polusukhoe_beloe_0_75_l_4032/) · [Фото](https://vinpiu.com/vini-bianchi/570-colterenzio-pfefferer-2025-8009219010123.html)

### Trésors de Loire Chenin

- Справочная крепость — 12 %.
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-26 · [Источник 1](https://www.vino.com/en/dettaglio/val-de-loire-igp-chenin-tresors-de-loire-2024.html) · [Источник 2](https://megamarket.ru/catalog/details/joseph-verdier-tresors-de-loire-chenin-val-de-loire-igp-2020-100055915180/) · [Фото](https://moivinoteki.ru/item/tresors-de-loire-chenin.htm)

### Lake Road Paddle Creek Sauvignon Blanc

- Крепость по годам урожая — 2024 (12,5 %). В меню «Сухое», в [карточке 2025 года](https://simplewine.ru/catalog/product/paddle_creek_sauvignon_blanc_2025_075_160429/) указано «Полусухое».
- **Проверьте** год урожая, крепость и категорию сладости.
- Источники проверены 2026-12-27 · [Источник 1](https://www.marlsauv.com/product/wine-paddle-creek-sauvignon-blanc-2023/) · [Источник 2](https://winecantina.ru/catalog/vino/vino-paddle-creek-sauvignon-blanc-2024/) · [Источник 3](https://www.ah.nl/producten/product/wi462630/paddle-creek-sauvignon-blanc) · [2024](https://winecantina.ru/catalog/vino/vino-paddle-creek-sauvignon-blanc-2024/) · [Фото](https://www.trolley.co.uk/product/paddle-creek-sauvignon-blanc/ZKG639)

### Les Îles Blanches

- Крепость по годам урожая — 2025 (13,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://somersetwinecompany.com/collections/all/products/viognier-cellier-des-chartreux) · [Источник 2](https://www.thetradingpost.fr/les-iles-blanches-viognier-135-c2x41116120) · [2025](https://simplewine.ru/catalog/product/viognier_iles_blanches_2025_075_160209/) · [Фото](https://www.caves-gayrel.fr/140-les-iles-blanches-viognier-igp-gard.html)

### Nastl Grüner Veltliner Klassik

- Крепость по годам урожая — 2024 (12 %). Для урожая 2024 года [российский каталог](https://moivinoteki.ru/item/nastl-gruner-veltliner-klassik-3.htm) указывает 12,5 %.
- **Проверьте** год урожая, крепость и зону производства.
- Источники проверены 2026-12-27 · [Источник 1](https://iwsc.net/results/detail/165400/grner-veltliner-klassik-2024) · [Источник 2](https://www.vivino.com/en/nastl-gruner-veltliner-klassik/w/5600624?year=2024) · [2024](https://iwsc.net/results/detail/165400/grner-veltliner-klassik-2024) · [Фото](https://jeroboamstrade.co.uk/product/2024-gruner-veltliner-klassik-niederosterreich-weingut-nastl/)

### Henri Bourgeois La Demoiselle de Bourgeois

- Крепость по годам урожая — 2022 (14 %), 2019 (13 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://famillebourgeois-sancerre.com/wp-content/uploads/2021/06/La-Demoiselle-de-Bourgeois-Pouilly-Fume-FR.pdf#page=1) · [Источник 2](https://www.falstaff.com/en/wines/domaine-henri-bourgeois-2019-henri-bourgeois-la-demoiselle-de-bourgeois) · [Источник 3](https://www.vivino.com/en/henri-bourgeois-pouilly-fume-la-demoiselle-de-bourgeois-js-150/w/1126220) · [2022](https://simplewine.ru/catalog/product/pouilly_fume_la_demoiselle_de_bourgeois_2022_075_148713/) · [2019](https://www.falstaff.com/en/wines/domaine-henri-bourgeois-2019-henri-bourgeois-la-demoiselle-de-bourgeois) · [Фото](https://winegroup.vn/ruou-vang-henri-bourgeois-la-demoiselle-de-bourgeois-pouilly-fume)

## Игристое вино

### Martini Asti DOCG

- **Команда подтвердила** порцию 187 мл за 1 080 ₽.
- Bacardi для России указывает 7 %. Прежнее значение — [7,5 % для 187 мл](https://ast.wine/catalog/product/martini_asti_174750_46945/). Данные о сульфитах расходятся.
- **Проверьте** крепость и сведения о сульфитах на этикетке.
- Источники проверены 2026-12-27 · [Производитель](https://www.bacardilimited.com/nutrition/martini?brand_locale=ru-RU) · [Источник 1](https://www.martini.com/products/martini-asti/) · [Источник 2](https://sainsburys.co.uk/groceries/product/martini-asti-italian-sparkling-wine-75cl) · [Источник 3](https://www.bacardilimited.com/nutrition/martini?brand_locale=en-GL) · [Источник 4](https://magnit.ru/product/1000226436-martini_vino_igristoe_7_5_beloe_sladkoe_0_187l_steklyannaya_butylka_24) · [Фото](https://saboresmas.blogspot.com/2012/12/nuevos-espumantes-de-martini.html)

### Urban Riesling Sekt

- Справочная крепость — 12 %.
- **Проверьте** выпуск, крепость и зону производства.
- Источники проверены 2026-12-26 · [Источник 1](https://moivinoteki.ru/item/urban-riesling-sekt.htm) · [Источник 2](https://www.vivino.com/de/weingut-nik-weis-st-urbans-hof-urban-riesling-sekt-brut/w/10246768?year=2024) · [Фото](https://moivinoteki.ru/item/urban-riesling-sekt.htm)

### Veuve Ambal Cuvée Excellence Blanc Brut

- Справочная крепость — 12 %.
- **Проверьте** выпуск и крепость.
- Источники проверены 2026-12-26 · [Производитель](https://veuveambal.com/en/our-wines/cuvee-excellence-blanc-brut) · [Источник 1](https://veuveambal.com/en/boutique/cuvee-excellence-blanc-brut/) · [Источник 2](https://www.bodeboca.fr/vin/veuve-ambal-cuvee-excellence-blanc-brut) · [Источник 3](https://www.auchan.fr/veuve-ambal-aop-cremant-de-bourgogne-brut-cuvee-excellence/pr-C395821) · [Фото](https://simplewine.ru/catalog/product/cuvee_excellence_blanc_brut_075_145205/)

### Moët & Chandon Brut Impérial

- Справочная крепость — 12 или 12,5 % в зависимости от выпуска.
- **Проверьте** выпуск и крепость.
- Источники проверены 2026-12-26 · [Производитель](https://shop-au.moet.com/products/imperial-champagne-75cl) · [Источник 1](https://www.moet.com/en-int/moet-imperial) · [Источник 2](https://www.sainsburys.co.uk/groceries/product/mo-t-chandon-brut-imperial-champagne-75cl) · [Источник 3](https://sainsburys.co.uk/groceries/product/mo-t-chandon-brut-imperial-champagne-37-5cl) · [Фото](https://sarabibeach.com/products/moet-chandon-brut-imperial)

### Geoffroy Rosé de Saignée

- Крепость по годам урожая — 2019 (крепость не указана), 2017 (12,5 %). Для 2019 года указан Extra Brut, для 2017 года — Brut.
- **Проверьте** год урожая, крепость и категорию сладости.
- Источники проверены 2026-12-27 · [Производитель](https://www.champagne-geoffroy.com/featured_item/rose-de-saignee/) · [Источник 1](https://visite.champagne-geoffroy.com/en/featured_item/rose-de-saignee-gb/) · [Источник 2](https://www.saq.com/en/13699797) · [Источник 3](https://www.vivino.com/fr/rene-geoffroy-rose-de-saignee-cumieres-champagne-premier-cru/w/12916824) · [2019](https://www.champagne-geoffroy.com/featured_item/rose-de-saignee/) · [2017](https://www.cigarpro.ru/drinks/champagne/rene-geoffroy/geoffroy-rose-de-saignee-brut-premier-cru-750-ml/) · [Фото](https://sf.flatiron-wines.com/products/rene-geoffroy-champagne-brut-rose-de-saignee-nv-750ml)

## Красное вино

### Conti Serristori Chianti

- Крепость по годам урожая — 2024 (13 %), 2023 (13 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://www.distillersdirect.com/products/conti-serristori-chianti-75cl) · [Источник 2](https://www.gruppoitalianovini.it/en/brand/conti-serristori/vini/le-selezioni-del-chianti/chianti-docg-67816-06) · [Источник 3](https://www.bernabei.it/foodlabel/647--chianti-conti-serristori) · [2024](https://moivinoteki.ru/item/conti-serristori-chianti-2.htm) · [2023](https://moivinoteki.ru/item/conti-serristori-chianti-2.htm) · [Фото](https://www.perekrestok.ru/cat/2/p/vino-conti-serristori-chianti-docg-krasnoe-suhoe-13-750ml-3435887)

### Tracer Pinot Noir

- Крепость по годам урожая — 2024 (11,5 %), 2021 (11,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://simplewine.ru/catalog/product/tracer_pinot_noir_2021_075_143552/) · [Источник 2](https://www.vivino.com/en/hechtsheim-the-tracer-pinot-noir/w/9833076) · [2024](https://moivinoteki.ru/item/tracer-pinot-noir.htm) · [2021](https://simplewine.ru/catalog/product/tracer_pinot_noir_2021_075_143552/) · [Фото](https://gde-vino.ru/wine/les-grands-chais-de-france-tracer-pinot-noir-weinkellerei-hechtsheim-2024-104938/)

### Bronco Wine Company Crab & More Zinfandel

- Крепость по годам урожая — 2024 (13 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://vinnayagramota.ru/vino/vino-crab--more-zinfandel-2024) · [Источник 2](https://online.metro-cc.ru/products/075l-vino-krab-end-mo-zinfandel-kr-psh-248752) · [2024](https://vinnayagramota.ru/vino/vino-crab--more-zinfandel-2024) · [Фото](https://simplewine.ru/catalog/product/crab_more_zinfandel_075_155253/)

### Paddle Creek Pinot Noir

- Справочная крепость — 13 %.
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-26 · [Источник 1](https://www.1nos.ru/item/paddle-creek-pinot-noir.htm) · [Источник 2](https://www.vivino.com/en/paddle-creek-pinot-noir/w/4588770) · [Фото](https://decanter.ru/product/paddle-creek-pinot-noir-2022-id267363)

### Domini Veneti Valpolicella Classico

- Крепость по годам урожая — 2025 (12,5 %), 2024 (12,5 %), 2023 (13 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Источник 1](https://shop.dominiveneti.it/product/valpolicella-doc-classico/) · [Источник 2](https://alivini.com/wp-content/uploads/product_pdf/B2400147-TS.pdf#page=1) · [2025](https://simplewine.ru/catalog/product/valpolicella_classico_2025_075_163399/) · [2024](https://winecantina.ru/catalog/vino/vino-domini-veneti-valpolicella-classico-doc-2024/) · [2023](https://winecantina.ru/catalog/vino/vino-domini-veneti-valpolicella-classico-doc-2023/) · [Фото](https://www.culinaria-shop.com/wein-prosecco/wein-aus-venetien/rotwein-venetien/24925/valpolicella-classico-doc-domini-veneti-0-75l-13-2023-negrar)

### Luigi Bosca Malbec

- Крепость по годам урожая — 2025 (13,4 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Производитель](https://luigibosca.com/wp-content/uploads/2026/04/LB_Malbec-2025_ES.pdf#page=1) · [Источник 1](https://luigibosca.com/wp-content/uploads/2026/04/LB_Malbec-2025_EN.pdf#page=1) · [Источник 2](https://www.south-embassy.com/en/luigi-bosca-malbec-2025-argentina.html?id=329040018) · [2025](https://luigibosca.com/wp-content/uploads/2026/04/LB_Malbec-2025_ES.pdf#page=1) · [Фото](https://www.viavinum.com.br/vinho-luigi-bosca-malbec-750ml)

### Two Hands Angels’ Share

- Крепость по годам урожая — 2025 (14,2 %), 2024 (14,2 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Производитель](https://twohandswines.com/collections/latest-releases/products/2025-angels-share-mclaren-vale-shiraz) · [Источник 2](https://www.e.leclerc/fp/two-hands-angel-s-share-2024-australie-rouge-75-cl-9331727017400) · [2025](https://twohandswines.com/collections/latest-releases/products/2025-angels-share-mclaren-vale-shiraz) · [2024](https://simplewine.ru/catalog/product/angel_s_share_2024_075_161868/) · [Фото](https://www.adegaonline.com.br/collections/promocoes/products/two-hands-angels-share-mclaren-vale-shiraz-1)

### Donnafugata Sul Vulcano

- Крепость по годам урожая — 2022 (14 %), 2021 (14,5 %).
- **Проверьте** год урожая и крепость.
- Источники проверены 2026-12-27 · [Производитель](https://www.donnafugata.it/en/product/sul-vulcano-rosso/) · [2022](https://www.foliowine.com/wp-content/uploads/2026/03/donnafugata-sul-vulcano-rosso-2022-ts.pdf#page=1) · [2021](https://simplewine.ru/catalog/product/sul_vulcano_etna_rosso_2021_075_159101/) · [Фото](https://www.saq.com/fr/13744586)
