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

{
  const topButton = document.querySelector('.page__top');
  const search = document.querySelector('main .search');
  const field = search?.querySelector('input');
  const placeholder = field?.placeholder;
  const slot = document.createElement('span');
  const narrow = matchMedia('(max-width: 1280px)');
  let lastY = window.scrollY;

  function pinSearch(pin) {
    if (!search || search.classList.contains('search_pinned') === pin) return;
    slot.hidden = !pin;
    search.classList.toggle('search_pinned', pin);
    if (placeholder.length > 22) field.placeholder = pin ? 'Поиск в разделе' : placeholder;
  }

  if (search) {
    // Reserve the original grid or flex slot. Keep one input, its focus and its listeners.
    slot.className = search.className + ' search__slot';
    slot.hidden = true;
    slot.setAttribute('aria-hidden', 'true');
    search.before(slot);
    search.addEventListener('input', () => {
      if (slot.hidden) return;
      pinSearch(false);
      search.scrollIntoView({block: 'start'});
    });
  }

  function onScroll(event) {
    const y = Math.max(0, window.scrollY);
    const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 2;
    if (event?.type === 'scroll' && Math.abs(y - lastY) < 6 && y > 0 && !atEnd) return;
    const inList = search && search.getClientRects().length > 0;
    if (inList) {
      const anchor = slot.hidden ? search : slot;
      const above = anchor.getBoundingClientRect().bottom < 0;
      pinSearch(above && (y < lastY || (!slot.hidden && (y === lastY || search.matches(':focus-within')))));
    }
    // On compact lists the arrow shares the top row with search, away from card actions.
    topButton.hidden = inList && !slot.hidden ? false :
      y < Math.min(640, window.innerHeight * .8) || (inList && narrow.matches && !atEnd);
    lastY = y;
  }
  window.addEventListener('scroll', onScroll, {passive: true});
  window.addEventListener('resize', onScroll);
  window.addEventListener('hashchange', () => {
    pinSearch(false);
    requestAnimationFrame(onScroll);
  });
  topButton.addEventListener('click', () => {
    pinSearch(false);
    document.querySelector('.header .brand').focus({preventScroll: true});
    window.scrollTo(0, 0);
  });
  onScroll();
}
