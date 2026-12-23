const outline = document.querySelector('.outline details');
if (outline && window.matchMedia('(max-width: 680px)').matches) {
  outline.open = false;
}
