const outline = document.querySelector('#lesson-outline');
const returnButton = document.querySelector('.reader__return');

if (window.matchMedia('(max-width: 680px)').matches) {
  outline.open = false;
}

const observer = new IntersectionObserver(([entry]) => {
  returnButton.hidden = entry.isIntersecting || entry.boundingClientRect.top >= 0;
});
observer.observe(outline);

returnButton.addEventListener('click', () => {
  outline.open = true;
  outline.querySelector('summary').focus({ preventScroll: true });
  outline.closest('.outline').scrollIntoView({ block: 'start' });
});
