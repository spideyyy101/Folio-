/* Back button / gesture: close the top-most layer, then retrace navigation. */
(() => {
  const $ = id => document.getElementById(id);
  const click = id => { $(id)?.click(); };

  // Ordered top-most first. Reader drawer/popovers close before chapter history.
  const layers = [
    [() => $('modalBackdrop') && !$('modalBackdrop').hidden,
      () => { $('modalBackdrop').hidden = true; $('modalCard').innerHTML = ''; }],
    [() => $('contextMenu') && !$('contextMenu').hidden,
      () => { $('contextMenu').hidden = true; }],
    [() => $('readerAaPopover') && !$('readerAaPopover').hidden,
      () => { $('readerAaPopover').hidden = true; $('readerAaBtn')?.classList.remove('active'); }],
    [() => $('readerDrawer')?.classList.contains('open'), () => click('readerDrawerClose')],
    [() => window.FolioReaderInstance?.canGoBackChapter?.(),
      () => window.FolioReaderInstance.backChapter()],
    [() => $('readerOverlay')?.getAttribute('aria-hidden') === 'false', () => click('readerBackBtn')],
    [() => $('sidebar')?.classList.contains('open'), () => click('sidebarCloseBtn')],
    [() => !!$('librarySearchInput')?.value, () => click('searchClearBtn')],
    [() => window.FolioNav?.canGoBack(), () => window.FolioNav.back()],
  ];
  const top = () => layers.find(([isOpen]) => isOpen());
  const closeTop = () => { const layer = top(); if (layer) layer[1](); return !!layer; };

  window.addEventListener('load', () => {
    const app = window.FolioNative?.App;
    if (window.Capacitor?.isNativePlatform?.() && app) {
      app.addListener('backButton', () => { if (!closeTop()) app.minimizeApp(); });
      return;
    }

    let armed = false, ignore = false;
    const sync = () => {
      if (ignore) return;
      if (top() && !armed) { history.pushState({ folio: 1 }, ''); armed = true; }
      else if (!top() && armed) { armed = false; ignore = true; history.back(); }
    };
    window.addEventListener('popstate', () => {
      if (ignore) { ignore = false; sync(); return; }
      armed = false;
      closeTop();
      sync();
    });
    new MutationObserver(sync).observe(document.body, {
      subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-hidden'],
    });
  });
})();
