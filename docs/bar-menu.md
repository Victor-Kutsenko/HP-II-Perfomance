# Меню бара

24 декабря 2026 года цены 84 позиций сверены с [меню HookahPlace Perfomance](https://hpekb.ru/perfomance/menu#rec2186483461), включая [херес и порто](https://hpekb.ru/perfomance/menu#rec2213354581) по 80 мл и [винную карту](https://hpekb.ru/perfomance/menu#rec2213657871). В учебном меню херес и портвейн входят в раздел «Алкоголь». Дату последней сверки показываем в [шаблоне меню](../web/blocks/bar-menu/bar-menu.html). При следующей сверке обновите и текст даты, и атрибут `datetime`.

## Обновление каталога

- [bar-menu.json](../web/data/bar-menu.json) задаёт разделы, группы и порядок позиций. Для каждой позиции нужны только `id` и массив `servings`. У каждой порции есть объём `ml` в миллилитрах и цена `price` в рублях. Значение `null` у объёма означает, что его нужно сверить. В фильтре «Подача» 125 мл соответствует бокалу, 750 мл — бутылке. Фильтры цены и подачи проверяют одну и ту же порцию.
- [bar-products.json](../web/data/bar-products.json) хранит названия, варианты написания, характеристики и учебные материалы. Сборка связывает каждую позицию меню ровно с одной карточкой по `id`. Не меняйте идентификатор при переименовании напитка, чтобы сохранить ссылки и избранное. Имя файла в `web/bottles/` совпадает с `id`. Ссылка на карточку имеет вид `/bar-menu/#campari`.
- Указывайте только известные характеристики. Для вин `sweetness` хранит категорию по меню или обозначение на этикетке, а `grapes` перечисляет известные сорта без обещания полного состава купажа. Для выдержки `age` используйте возраст в годах по маркировке. Число в названии бренди или минимальный возраст категории не заменяет маркировку. Крепость `strength` указывайте числом в процентах по данным производителя для указанного выпуска. Реальную бутылку сверяйте по этикетке. Позиции без характеристики не попадают в выборку по ней.
- В учебном блоке `lesson` указаны дополнительные отличия, примеры и вопросы для уточнения заказа. Описания отдельных урожаев Sumarroca относятся только к указанным годам. Для распространения этих данных на другие выпуски нужна отдельная сверка.

Фотографии из открытых источников служат для опознания бутылок. Для ассортимента, неоднозначных серий и домашних настоек показаны примеры. Перед публикацией проверьте права на сторонние снимки или замените их собственными. Советы по подаче — рекомендации для обучения, а не утверждённые технологические карты.

## Сверка винной карты

- В заголовке карты указаны 125 и 750 мл. Две цены перенесены в порядке «бокал, бутылка». Единственную цену от 4 400 ₽ отнесли к бутылке. Для Martini Asti DOCG и Martini Prosecco DOC бар подтвердил порцию 187 мл за 1 080 ₽. В фильтре «Подача» для неё есть отдельный вариант «187 мл».
- В справочнике указаны [Martini Asti DOCG](https://www.martini.com/products/martini-asti/) и страна производства Италия. Поиск и сверка цен сохраняют поддержку прежнего названия «Martini ASTI DOC». Для поиска также добавлены написания с этикеток Henri Bourgeois и Geoffroy.
- В баре используют Kopke Fine Ruby Porto. Поиск и сверка цен распознают также «Kopke Porto» и «Kopke Fine Rubi Porto».
- В баре используют Valdespino El Candado Pedro Ximénez Sherry. Сверка цен и поиск учитывают сокращённое название «Pedro Ximenez» из меню.

## Материалы и фотографии

| Позиция | Материал | Фото |
| --- | --- | --- |
| Martini Fiero | [Описание](https://www.martini.com/products/martini-fiero/) | [Фото](https://www.viinikauppa.com/catalog/martini-fiero-75cl) |
| Martini Bianco | [Описание](https://www.martini.com/products/martini-bianco/) | [Фото](https://kd.com.pl/brands/bacardi-martini/) |
| Martini Rosso | [Описание](https://www.martini.com/products/martini-rosso/) | [Фото](https://www.masterofmalt.com/vermouth/martini/martini-rosso-vermouth/) |
| Martini Extra Dry | [Описание](https://www.martini.com/products/martini-extra-dry/) | [Фото](https://operals.cl/products/martini-vermouth-extra-dry) |
| Soju | [Описание](https://www.jinro-soju.com/feed/whos-the-origin-of-soju) | [Фото](https://global.nsfoodglobal.com/1086139854/?idx=319) |
| Campari | [Описание](https://www.campari.com/en-gb/our-products/campari/) | [Фото](https://www.montrealdutyfree.ca/fr/products/58009) |
| Aperol | [Описание](https://www.aperol.com/our-products/aperol/) | [Фото](https://fountainhallwines.co.uk/products/aperol) |
| Sarti Rose | [Описание](https://www.sartiaperitivo.com/en-us/our-products/sarti-rosa/) | [Фото](https://www.drinks.ch/de/sarti-rosa-aperitivo-70cl.html) |
| Carlo Alberto | [Описание](https://www.enotecaalessi.it/carloalberto) | [Фото](https://www.corso101.com/en/spirits-brandy-cognac/63852-vermouth-di-torino-rosso-superior-reserve-carlo-alberto-shop-online-italian-bitter-erbs-75cl.html) |
| Oakheart Original Spiced Gold | [Описание](https://lenta.com/product/koktejjl-original-spiced-gold-s-romom-alk35-rossiya-025l-714608/) | [Фото](https://rosal24.ru/catalog/rom_1/oakheart_oakkhart_1/) |
| Oakheart Original Black | [Описание](https://hhall.ru/product/rom-oakheart-original-black/) | [Фото](https://magnumvino.ru/catalog/id/649629/) |
| Oakheart Original White | [Описание](https://gradusi.net/catalog/product/oakkhart-oridzhinal-uayt-s-romo-kokteyl-35-0-7l-rossiya-51842-1dd68aca-a1f2-11f1-a6f7-00155d007f05) | [Фото](https://magnumvino.ru/catalog/id/649630/) |
| Angostura Tamboo | [Описание](https://angostura.com/brands/rums/flavoured-rums/angostura-tamboo/) | [Фото](https://provino.ua/krepkie-napitki/rom/rom-angostura-tamboo-angostura-tambu-40-0-7l) |
| Beach House | [Описание](https://drinksenthusiast.com/wp-content/uploads/2025/09/drinks-enthusiast-portfolio-2025.pdf#page=12) | [Фото](https://www.singlemalt.ph/products/beach-house-gold-spiced-rum-70cl) |
| Diplomatico Reserva Exclusiva | [Описание](https://www.rondiplomatico.com/product/reserva-exclusiva/) | [Фото](https://wine.qantas.com/p/diplomatico-diplomatico-reserva-exclusiva-rum-700ml/SPDIPLRESRUM700) |
| LAB №40 | [Описание](https://www.joia.ru/product/vodka_lab_40_0_7l/) | [Фото](https://gal-vin.ru/skidki/tproduct/672158260-618624334132-vodka-lab40) |
| Lab №38 | [Описание](https://joia.ru/news/popolnenie-v-seme-lab-38/) | [Фото](https://joiastore.ru/product/nastoyka_lab_38_limon_mandarin_gorkaya_0_7l/) |
| Grey Goose Original | [Описание](https://www.greygoose.com/en-ca/stories/entertaining/how-to-taste-vodka.html) | [Фото](https://www.tannico.it/products/vodka-original-grey-goose) |
| Сливовая | [Техкарта](../web/data/preparation-recipes.json) | [Фото](https://www.einfachbacken.de/rezepte/zwetschgenlikoer-einfach-selber-machen) |
| Смородиновая | [Техкарта](../web/data/preparation-recipes.json) | [Фото](https://news.ru/society/recept-aromatnoj-domashnej-nastojki-iz-chernoj-smorodiny-na-vodke) |
| Сливочная лимончелло | [Техкарта](../web/data/preparation-recipes.json) | [Фото](https://www.ricardo.ch/de/a/creme-de-limoncello-fait-maison-150ml-1281349132/) |
| Dewar's White Label | [Описание](https://www.dewars.com/dewars-whiskies/dewars-white-label-whisky/) | [Фото](https://www.tesco.com/groceries/en-GB/products/325365900) |
| Dewar's 8 Y.O. | [Описание](https://www.dewars.com/us/en/dewars-whiskies/dewars-caribbean-smooth-whisky/) | [Фото](https://alkoshop.pl/dewars-8yo-carribean-smooth-07l) |
| Chivas Regal 12 | [Описание](https://www.chivas.com/en/collection/chivas-12/) | [Фото](https://estancocaqueta.com/collections/whisky) |
| Dewar's 12 Y.O. | [Описание](https://www.dewars.com/dewars-whiskies/dewars-12-year-old-whisky/) | [Фото](https://www.ubuy.com.py/es/productjp/YOJ0J60Y-dewers-12-years-blending-whiskey-uk-23-7-fl-oz-700-ml-gift-box-included) |
| The Observatory 20 | [Описание](https://www.masterofmalt.com/whiskies/the-obervatory/the-observatory-20-year-old-signature-series-whisky/) | [Фото](https://thedrinksociety.com.au/products/the-observatory-20-year-old-single-grain-whisky-700ml) |
| Laphroaig 10 | [Описание](https://www.laphroaig.com/whiskies/10-year-old) | [Фото](https://bottlehero.se/products/laphroaig-10-year-old-single-malt-scotch-whisky) |
| The Macallan 12 | [Описание](https://www.themacallan.com/en-us/single-malt-scotch-whisky/double-cask-12-years-old) | [Фото](https://www.bodegaaurrera.com.mx/ip/licores-y-destilados/pack-de-6-whisky-the-macallan-single-malt-12-anos-double-cask-700-ml-the-macallan-single-malt-12-anos-double-cask/00080822751453) |
| Jameson | [Описание](https://www.jamesonwhiskey.com/en/our-whiskey/jameson-irish-whiskey) | [Фото](https://www.costco.is/Alcohol-Click-Collect/Jameson-Irish-Whiskey-50cl/p/562832) |
| Jim Beam | [Описание](https://www.jimbeam.com/en-us/bourbons/jim-beam) | [Фото](https://vinsetcadeaux.fr/spiritueux/1993-jim-beam-bourbon-whiskey-verre-3053644201460.html) |
| Maker's Mark | [Описание](https://www.makersmark.com/bourbons/makers-mark) | [Фото](https://www.drinks.ch/de/maker-s-mark-bourbon-whisky-70cl.html?nosto=nosto-page-product1) |
| Torres 10 | [Описание](https://www.torresbrandy.com/en/brandies/torres-10) | [Фото](https://www.igldutyfree.com/index.php?product_id=90&route=product%2Fproduct) |
| Pere Magloire VSOP | [Описание](https://www.calvados-pere-magloire.com/en/calvados-v-s-o-p/) | [Фото](https://www.emporiabrands.com/our-portfolio/p/pere-magloire-fine-vsop-calvados-pw2ta) |
| Frapin VS | [Описание](https://www.cognac-frapin.com/en/cognacs/heritage-de-la-maison/frapin-1270) | [Фото](https://www.conalco.de/Frapin-Cognac-1270-Grande-Champagne-0-7L-40-vol) |
| Frapin VSOP | [Описание](https://www.cognac-frapin.com/en/cognacs/heritage-de-la-maison/frapin-vsop) | [Фото](https://whisky.nl/frapin-vsop-70cl.html) |
| Espolon Blanco | [Описание](https://www.espolontequila.com/our-tequilas/tequila-blanco/) | [Фото](https://www.heinemann-shop.com/en/global/espolon/espolon-tequila-blanco-40vol-1l/p/000000000001215772/) |
| Espolon Reposado | [Описание](https://www.espolontequila.com/en-us/our-tequilas/tequila-reposado/) | [Фото](https://curiada.com/products/espolon-reposado-tequila) |
| Tier | [Описание](https://vinoteki.ru/product/meskal-tier-05l/) | [Фото](https://vinuva.store/products/mezcal-espadin-joven-tier-san-juan-del-rio-50cl) |
| Espolon Anejo | [Описание](https://www.espolontequila.com/our-tequilas/tequila-anejo/) | [Фото](https://www.atambah.com/products/espolon-anejo-tequila-750ml) |
| Espolon Cristalino | [Описание](https://www.espolontequila.com/our-tequilas/tequila-cristalino/) | [Фото](https://www.foodsco.net/p/espolon-tequila-cristalino/0066480400059) |
| Arette Reposado | [Описание](https://coopspirits.com/en/arette) | [Фото](https://cheapestliquor.com.au/product-page/tequila-arette-reposado-tequila-700ml) |
| Bombay Sapphire | [Описание](https://www.primavine.com/spirits/gin/bombay-sapphire/) | [Фото](https://thewinebox.biz/product/bombay-sapphire-gin-1l-2/) |
| Bosford Gin | [Описание](https://alcobrands.com/brands/bosford) | [Фото](https://bottleofitaly.com/en/products/gin-bosford-70cl?variant=42534274171097) |
| Mare | [Описание](https://www.ginmare.com/product/) | [Фото](https://redbottle.com.au/gin-mare-mediterranean-gin-700ml/) |
| Ginato | [Описание](https://www.ginatogin.com/) | [Фото](https://www.wijnlinks.nl/ginato-originale-gin-0-70-liter-dessertwijn/) |
| UKIYO | [Описание](https://ukiyospirits.com/products/ukiyo-blossom-gin?variant=63409208656202) | [Фото](https://liqirlb.com/product/ukiyo-japanese-tokyo-dry-gin-70cl/) |
| Fruko Schulz | [Описание](https://exporters.czechtrade.gov.cz/fruko-schulz-s-r-o) | [Фото](https://wineshop.ba/proizvod/fruko-schulz-cream-liqueur/) |
| Baileys | [Описание](https://www.baileys.com/en/our-products/baileys-original-irish-cream) | [Фото](https://flaskfinewines.com/products/baileys-irish-cream-375ml) |
| Jagermeister | [Описание](https://presskit.mast-jaegermeister.com/taste/) | [Фото](https://www.donsliquorsandwine.com/products/jagermeister-herbal-liqueur) |
| Becherovka | [Описание](https://www.becherovka.com/en/products/becherovka-original/) | [Фото](https://bottlery.eu/produktas/becherovka-original/) |
| Fernet Branca | [Описание](https://brancainternational.com/wp-content/uploads/2025/11/FLLI-BRANCA_BDS-24_folder_EN.pdf#page=14) | [Фото](https://shop.klauss.de/products/fernet-branca-1-liter) |
| Kopke Fine Ruby Porto | [Описание](https://kopke1638.com/store/port-wines/fine/kopke-fine-ruby-port/) | [Фото](https://kopke1638.com/wp-content/uploads/2018/03/KOPKE_PORTO_-FINE-RUBY-_-2018-508x1250.webp) |
| Valdespino El Candado Pedro Ximénez Sherry | [Описание](https://www.grupoestevez.com/tienda/p-x-el-candado/) | [Фото](https://winesellersdirect.com.au/cdn/shop/products/valdespino-pedro-ximenez-el-candado-sherry-new.jpg?v=1678761648) |
| Mare & Grill | [Описание](https://online.metro-cc.ru/products/075l-vino-mare-gril-vinya-verde-uayt-bl-psh) | [Фото](https://www.kluchik-vologda.ru/product/vino-mare-grill-branco-vinho-verde-doc-ordinarnoe-beloe-polusukhoe-95-075-l-portugaliya) |
| Crab & More Chardonnay | [Описание](https://www.alcoplaza.ru/Wine/bronco-wine-company-crab-more-chardonnay-california-ava-075-2025) | [Фото](https://vinotheque.ru/catalog/vino/beloe/vino_chardonnay_crab_more_2023_0_75_l/) |
| Nik Weis Urban Riesling | [Описание](https://www.nikweis.com/wp-content/uploads/eng_Nik-Weis_Urban-Riesling.pdf#page=1) | [Фото](https://tienda.cvne.com/es/productos/576-nikweis-urban-botella-75cl.html) |
| Maximin Riesling | [Описание](https://www.schlumberger.de/weingut-maximin-gruenhaus/maximin-riesling-2025/904016-2025) | [Фото](https://www.vino.com/en/dettaglio/mosel-qba-maximin-riesling-maximin-grunhaus-2023.html) |
| Colterenzio "Pfefferer" | [Описание](https://vinopolis.mx/wp-content/uploads/2024/01/Colterenzio_Pfefferer_EN.pdf#page=1) | [Фото](https://vinpiu.com/vini-bianchi/570-colterenzio-pfefferer-2025-8009219010123.html) |
| Tresors De Loire Chenin | [Описание](https://www.vino.com/en/dettaglio/val-de-loire-igp-chenin-tresors-de-loire-2024.html) | [Фото](https://moivinoteki.ru/item/tresors-de-loire-chenin.htm) |
| Lake Road "Paddle Creek Sauvignon Blanc" | [Описание](https://www.marlsauv.com/product/wine-paddle-creek-sauvignon-blanc-2023/) | [Фото](https://www.trolley.co.uk/product/paddle-creek-sauvignon-blanc/ZKG639) |
| Pradio "Priara Pinot Grigio" | [Описание](https://www.tastings.com/Wine-Review/Pradio-2022-Priara-Pinot-Grigio-Friuli-DOC-Italy-12-18-2023.aspx) | [Фото](https://strauchswein.de/Priara-Pinot-Grigio-Friuli-DOC/9783865283821) |
| Les Iles Blanches | [Описание](https://somersetwinecompany.com/collections/all/products/viognier-cellier-des-chartreux) | [Фото](https://www.caves-gayrel.fr/140-les-iles-blanches-viognier-igp-gard.html) |
| Nastl "Gruner Veltliner Klassik" | [Описание](https://iwsc.net/results/detail/165400/grner-veltliner-klassik-2024) | [Фото](https://jeroboamstrade.co.uk/product/2024-gruner-veltliner-klassik-niederosterreich-weingut-nastl/) |
| Medusa Albarino | [Описание](https://felixsolisavantis.com/en/wine/medusa/) | [Фото](https://secure.carrefour.com.br/vinho-espanhol-medusa-albarino-750ml-mp931983246/p) |
| Henri Borgeois "La Demoiselle De Bourgeois" | [Описание](https://famillebourgeois-sancerre.com/wp-content/uploads/2021/06/La-Demoiselle-de-Bourgeois-Pouilly-Fume-FR.pdf#page=1) | [Фото](https://winegroup.vn/ruou-vang-henri-bourgeois-la-demoiselle-de-bourgeois-pouilly-fume) |
| Martini Asti DOCG | [Описание](https://www.martini.com/products/martini-asti/) | [Фото](https://saboresmas.blogspot.com/2012/12/nuevos-espumantes-de-martini.html) |
| Martini Prosecco DOC | [Описание](https://www.martini.com/products/martini-prosecco/) | [Фото](https://bevasarlas.tesco.hu/groceries/hu-HU/products/121323085) |
| Martini Brut | [Описание](https://www.martini.com/products/martini-brut/) | [Фото](https://simplealcohol.com/products/martini-brut-sparkling-wine) |
| Bruni Prosecco Extra Dry | [Описание](https://www.1nos.ru/bruni/) | [Фото](https://winezone.ru/shampanskoe/bruni-prosekko-ekstra-dray) |
| Pradio "PassaParola" Prosecco | [Описание](https://www.pradio.it/en/13-wines-en/24-passaparola) | [Фото](https://www.kupi.cz/sleva/prosecco-passa-parola-doc-pradio) |
| Cava Sumarroca Brut Reserva | [Описание](https://clubsumarroca.com/shop/en/cava/408-brut-reserva.html) | [Фото](https://www.consum.es/guias/vino-espumoso/sumarroca-075l/) |
| Urban Riesling Sekt | [Описание](https://moivinoteki.ru/item/urban-riesling-sekt.htm) | [Фото](https://moivinoteki.ru/item/urban-riesling-sekt.htm) |
| Cava Sumarroca Rose | [Описание](https://clubsumarroca.com/shop/en/sparkling-wine/410-brut-rose.html) | [Фото](https://somersetwinecompany.com/products/cava-rose-sumarroca) |
| Veuve Ambal Cuvee Excellence Blanc Brut | [Описание](https://veuveambal.com/en/boutique/cuvee-excellence-blanc-brut/) | [Фото](https://simplewine.ru/catalog/product/cuvee_excellence_blanc_brut_075_145205/) |
| MOET & Chandon "Brut Imperial" | [Описание](https://www.moet.com/en-int/moet-imperial) | [Фото](https://sarabibeach.com/products/moet-chandon-brut-imperial) |
| Geoffrey "Rose de Saignee" | [Описание](https://visite.champagne-geoffroy.com/en/featured_item/rose-de-saignee-gb/) | [Фото](https://sf.flatiron-wines.com/products/rene-geoffroy-champagne-brut-rose-de-saignee-nv-750ml) |
| Conti Serristori Chianti | [Описание](https://www.distillersdirect.com/products/conti-serristori-chianti-75cl) | [Фото](https://www.perekrestok.ru/cat/2/p/vino-conti-serristori-chianti-docg-krasnoe-suhoe-13-750ml-3435887) |
| Tracer Pinot Noir | [Описание](https://simplewine.ru/catalog/product/tracer_pinot_noir_2021_075_143552/) | [Фото](https://gde-vino.ru/wine/les-grands-chais-de-france-tracer-pinot-noir-weinkellerei-hechtsheim-2024-104938/) |
| Bronco Wine Company Crab & More Zinfandel | [Описание](https://vinnayagramota.ru/vino/vino-crab--more-zinfandel-2024) | [Фото](https://simplewine.ru/catalog/product/crab_more_zinfandel_075_155253/) |
| Paddle Creek Pinot Noir | [Описание](https://www.1nos.ru/item/paddle-creek-pinot-noir.htm) | [Фото](https://decanter.ru/product/paddle-creek-pinot-noir-2022-id267363) |
| Domini Veneti Valpolicella Classico | [Описание](https://shop.dominiveneti.it/product/valpolicella-doc-classico/) | [Фото](https://www.culinaria-shop.com/wein-prosecco/wein-aus-venetien/rotwein-venetien/24925/valpolicella-classico-doc-domini-veneti-0-75l-13-2023-negrar) |
| Luigi Bosca Malbec | [Описание](https://luigibosca.com/wp-content/uploads/2026/04/LB_Malbec-2025_EN.pdf#page=1) | [Фото](https://www.viavinum.com.br/vinho-luigi-bosca-malbec-750ml) |
| Two Hands "Angel’s Share" | [Описание](https://twohandswines.com/collections/latest-releases/products/2025-angels-share-mclaren-vale-shiraz) | [Фото](https://www.adegaonline.com.br/collections/promocoes/products/two-hands-angels-share-mclaren-vale-shiraz-1) |
| Donnafugata "Sul Vulcano" | [Описание](https://www.donnafugata.it/en/product/sul-vulcano-rosso/) | [Фото](https://www.saq.com/fr/13744586) |
