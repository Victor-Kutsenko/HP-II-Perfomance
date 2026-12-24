const outline = document.querySelector('#lesson-outline');
const returnButton = document.querySelector('.reader__return');

if (window.matchMedia('(max-width: 680px)').matches) {
  outline.open = false;
}

const slug = location.pathname.split('/topics/')[1].split('/')[0];
Bar.visit('topic:' + slug, document.querySelector('.article').getAttribute('aria-label'));

// Keep the reading area clear on the way down.
let previousY = window.scrollY;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (Math.abs(y - previousY) < 6 && y > 0) return;
  returnButton.hidden = y >= previousY || outline.getBoundingClientRect().bottom >= 0;
  previousY = y;
}, {passive: true});

returnButton.addEventListener('click', () => {
  outline.open = true;
  outline.querySelector('summary').focus({ preventScroll: true });
  outline.closest('.outline').scrollIntoView({ block: 'start' });
});

Bar.related('topic:' + slug, document.querySelector('.reader__related'));
