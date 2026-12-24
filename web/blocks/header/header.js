// Replace only the old tool paths, keeping any GitHub Pages prefix, search and hash.
{
  const url = new URL(location.href);
  url.pathname = url.pathname.replace(/\/signature-cocktails\/(premixes|preparations)\/(?:index\.html)?$/, '/tools/$1/');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}

{
  const tools = document.querySelector('.header__tools');
  const nav = document.querySelector('.header__nav');
  const toggle = document.querySelector('.header__toggle');
  const mobile = matchMedia('(max-width: 760px)');

  function setMenu(open) {
    toggle.hidden = !mobile.matches;
    toggle.setAttribute('aria-expanded', String(open));
    nav.hidden = mobile.matches && !open;
    if (!open) tools.open = false;
  }

  function closeOutside(event) {
    if (!tools.contains(event.target)) tools.open = false;
    if (!nav.contains(event.target) && !toggle.contains(event.target)) setMenu(false);
  }

  setMenu(false);
  mobile.addEventListener('change', () => setMenu(false));
  toggle.addEventListener('click', () => setMenu(nav.hidden));
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (tools.open) {
      tools.open = false;
      tools.querySelector('summary').focus();
    } else if (mobile.matches && !nav.hidden) {
      setMenu(false);
      toggle.focus();
    }
  });
}
