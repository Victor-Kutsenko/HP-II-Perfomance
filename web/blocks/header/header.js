{
  const tools = document.querySelector('.header__tools');
  function closeOutside(event) {
    if (tools.open && !tools.contains(event.target)) tools.open = false;
  }
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && tools.open) {
      tools.open = false;
      tools.querySelector('summary').focus();
    }
  });
}
