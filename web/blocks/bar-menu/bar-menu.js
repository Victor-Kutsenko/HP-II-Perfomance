const search = document.querySelector('#bar-search');
const category = document.querySelector('#bar-group');
const count = document.querySelector('#bar-count');
const reset = document.querySelector('#bar-reset');
const empty = document.querySelector('#bar-empty');
const lesson = document.querySelector('#bar-lesson');
const body = lesson.querySelector('.bar-menu__body');

const groups = [...document.querySelectorAll('.bar-menu__group')].map(section => {
  const title = section.querySelector('h2').firstChild.textContent.trim();
  const amount = section.querySelector('h2 span');
  const cards = [...section.querySelectorAll('.bar-menu-item')].map(card => {
    const button = card.querySelector('button');
    const index = Bar.searchIndex([title, card.dataset.aliases, button.querySelector('strong').textContent,
      button.querySelector('small').textContent]);
    button.addEventListener('click', () => {
      body.replaceChildren(card.querySelector('template').content.cloneNode(true));
      lesson.showModal();
      lesson.scrollTop = 0;
    });
    return {card, index};
  });
  return {section, title, amount, cards};
});

lesson.addEventListener('click', event => {
  if (event.target !== lesson) return;
  const rect = lesson.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) lesson.close();
});

function filterMenu() {
  let total = 0;
  let found = 0;
  for (const {section, title, amount, cards} of groups) {
    section.hidden = Boolean(category.value && category.value !== title);
    if (section.hidden) continue;
    total += cards.length;
    let visible = 0;
    for (const {card, index} of cards) {
      card.hidden = !Bar.matches(index, search.value);
      if (!card.hidden) visible++;
    }
    section.hidden = !visible;
    amount.textContent = visible;
    found += visible;
  }
  count.textContent = found + ' из ' + total;
  reset.hidden = !search.value && !category.value;
  empty.hidden = found !== 0;
}

search.addEventListener('input', filterMenu);
category.addEventListener('change', filterMenu);
reset.addEventListener('click', () => {
  search.value = category.value = '';
  filterMenu();
  search.focus();
});
filterMenu();
