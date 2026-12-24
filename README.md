# HP Perfomance Bar

[![Статус сборки GitHub Pages](https://github.com/Victor-Kutsenko/HP-II-Perfomance/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Victor-Kutsenko/HP-II-Perfomance/actions/workflows/pages.yml)
![HTML5](https://img.shields.io/badge/HTML5-242428?logo=html5&logoColor=FF856B)
![CSS](https://img.shields.io/badge/CSS-242428?logo=css&logoColor=CAADFF)
![JavaScript](https://img.shields.io/badge/JavaScript-242428?logo=javascript)
![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-38577A?logo=python&logoColor=white)

Справочник для команды бара. Здесь можно изучить теорию напитков, найти рецепт коктейля на русском или английском языке и рассчитать ингредиенты для смены.

**[Открыть справочник](https://victor-kutsenko.github.io/HP-II-Perfomance/)**

[![Главная страница HP Perfomance Bar с поиском по темам и пособиями о кофе и чае](docs/images/home.png)](https://victor-kutsenko.github.io/HP-II-Perfomance/)

## Возможности

В обоих каталогах можно искать по названию, ингредиенту, вкусу и посуде, а также сочетать фильтры по основе и вкусу. Звёздочкой можно отметить любимые напитки, заготовки, премиксы и пособия. На главной доступны шесть последних открытых материалов.

### [Обучение](https://victor-kutsenko.github.io/HP-II-Perfomance/#obuchenie)

18 пособий в пяти категориях. Выберите тему через поиск или фильтр, а внутри пособия перейдите к нужному разделу по оглавлению.

### [Классические коктейли](https://victor-kutsenko.github.io/HP-II-Perfomance/cocktails/)

102 коктейля из [каталога IBA](https://iba-world.com/cocktails/). Поиск работает по всему списку и внутри каждой группы — Unforgettables, Contemporary и New era. В карточке есть фото подачи от IBA, состав на одну порцию, способ приготовления, посуда и украшение.

### [Авторское меню](https://victor-kutsenko.github.io/HP-II-Perfomance/signature-cocktails/)

10 коктейлей, 4 лимонада и 4 авторских чая. Для лимонадов выберите банку 350 мл или графин 1 л внутри рецепта. У каждого объёма своя рецептура. Состав авторских чаёв рассчитан на 850 мл.

### [Меню бара](https://victor-kutsenko.github.io/HP-II-Perfomance/bar-menu/)

84 позиции в 13 группах, включая херес, портвейн и винную карту. Выберите группу или найдите напиток по названию. Для вин, доступных по бокалам, указаны обе цены. В карточке доступны фотография, вкусовой профиль и советы по подаче. [Источники и обновление меню](docs/bar-menu.md).

### Рабочие инструменты

Откройте «Рабочие инструменты» в главном меню на любой странице справочника.

- [Калькулятор премиксов](https://victor-kutsenko.github.io/HP-II-Perfomance/tools/premixes/) пересчитывает пропорции 10 смесей на заданный объём и запоминает расчёт в текущей вкладке.
- [Рецепты заготовок](https://victor-kutsenko.github.io/HP-II-Perfomance/tools/preparations/) содержат 37 инструкций с поиском по составу. Для техкарт с существенными расхождениями расчёт отключён до сверки.

## Технологии

Статический сайт на HTML5, CSS и JavaScript. Интерфейс собран из БЭМ-блоков. Python создаёт страницы, GitHub Actions проверяет сборку и публикует её на GitHub Pages по ручному запуску.

## Структура проекта

```text
web/
├── blocks/    Шаблоны, стили и скрипты интерфейса
├── data/      Каталоги рецептов и список тем
├── topics/    Тексты пособий
└── fonts/     Шрифты и их лицензии
scripts/       Сборка сайта
tests/         Проверки готовых страниц и данных
docs/          Документация проекта
```

## Локальный запуск

Для сборки и просмотра достаточно Python 3.9 или новее. Для [полного набора тестов](docs/development.md) дополнительно нужны Node.js 24 и Playwright. Из корня проекта выполните

```sh
python3 scripts/build_pages.py
python3 scripts/preview.py
```

Откройте [локальную версию](http://127.0.0.1:8000/). Для остановки сервера нажмите `Ctrl+C`.

## Документация

- [Архитектура и БЭМ](docs/architecture.md)
- [Обновление пособий и рецептов](docs/content.md)
- [Разработка, сборка и тестирование](docs/development.md)
- [Публикация и кеширование](docs/deployment.md)

## Авторы

Viktor Kutsenko и Artem Poluboyartsev

## Лицензия

© 2026 Viktor Kutsenko & Artem Poluboyartsev. Все права защищены. [Условия использования](LICENSE).

Шрифты [Inter](web/fonts/inter-OFL.txt) и [Oswald](web/fonts/oswald-OFL.txt) распространяются по SIL Open Font License 1.1.
