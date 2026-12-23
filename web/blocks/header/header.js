// Replace only the old tool paths, keeping any GitHub Pages prefix, search and hash.
{
  const url = new URL(location.href);
  url.pathname = url.pathname.replace(/\/signature-cocktails\/(premixes|preparations)\/(?:index\.html)?$/, '/tools/$1/');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}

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
