/* =====================================================================
   FOLIO — Main Personal Library Controller
   Handles:
   • Automatic intelligent organization: Authors, Series, Color Spectrum
   • Custom folders: Create, Rename, Delete, Drag-and-Drop, Add/Remove Books
   • Real EPUB import (button + full-window drag & drop)
   • Grid, Editorial List, and Bookcase Spine views
   • Dark mode default with instant switch to Midnight, Sepia, Ivory
   ===================================================================== */

(function () {
  'use strict';

  const FOLDER_COLORS = [
    '#d4a564', '#b84248', '#c97434', '#5fa382',
    '#2f8992', '#4a76c7', '#8660b8', '#c26586', '#7b8494',
  ];

  const state = {
    books: [],
    folders: [],
    sampleChapters: {},
    activeView: 'all', // 'all' | 'reading' | 'authors' | 'series' | 'colors' | 'folder:<id>'
    selectedColorFilter: 'all',
    searchQuery: '',
    prefs: null,
    dragBookId: null,
  };

  let reader = null;
  const $ = id => document.getElementById(id);

  const el = {
    sidebar: $('sidebar'),
    sidebarBackdrop: $('sidebarBackdrop'),
    mobileMenuBtn: $('mobileMenuBtn'),
    sidebarCloseBtn: $('sidebarCloseBtn'),
    importBtn: $('importEpubBtn'),
    fileInput: $('epubFileInput'),
    folderNavList: $('folderNavList'),
    newFolderBtn: $('newFolderBtn'),
    countAll: $('countAll'),
    countReading: $('countReading'),
    countAuthors: $('countAuthors'),
    countSeries: $('countSeries'),
    countColors: $('countColors'),
    statsMini: $('libraryStatsMini'),
    viewTitle: $('viewTitle'),
    viewSubtitle: $('viewSubtitle'),
    searchInput: $('librarySearchInput'),
    searchClear: $('searchClearBtn'),
    sortSelect: $('sortSelect'),
    viewBanner: $('viewBanner'),
    viewContent: $('viewContent'),
    dropOverlay: $('dropOverlay'),
    modalBackdrop: $('modalBackdrop'),
    modalCard: $('modalCard'),
    contextMenu: $('contextMenu'),
    toastStack: $('toastStack'),
  };

  /* -----------------------------------------------------------------
     BOOT & SEEDING
     ----------------------------------------------------------------- */
  async function init() {
    // A signed-in identity provider can expose its stable UID here. Until
    // Google/Firebase is configured, the app uses its independent local library.
    const accountId = globalThis.FolioAuth?.getAccountId?.() || 'local';
    await globalThis.FolioDB.init(accountId);
    state.prefs = globalThis.FolioDB.getPrefs();
    applyAppTheme(state.prefs.appTheme || 'obsidian');
    el.sortSelect.value = state.prefs.sort || 'recent';
    updateLayoutButtons();

    // Keep the website's sample library as a web-only demo. The native
    // Android app starts with a clean local library for the user's own EPUBs.
    const isNativeAndroid = !!(
      globalThis.Capacitor?.isNativePlatform?.() &&
      globalThis.Capacitor?.getPlatform?.() === 'android'
    );

    let books = await globalThis.FolioDB.getAllBooks();
    let folders = await globalThis.FolioDB.getAllFolders();

    if (!isNativeAndroid) {
      const starter = globalThis.FolioSamples.createStarterDataset();
      state.sampleChapters = starter.chaptersByBook;

      if (!state.prefs.seeded && books.length === 0) {
        books = starter.books;
        folders = starter.folders;
        for (const b of books) await globalThis.FolioDB.saveBook(b);
        for (const [bookId, chs] of Object.entries(starter.chaptersByBook)) {
          await globalThis.FolioDB.saveChapters(bookId, chs);
        }
        for (const f of folders) await globalThis.FolioDB.saveFolder(f);
        for (const [bookId, ann] of Object.entries(starter.annotationsByBook)) {
          await globalThis.FolioDB.saveAnnotations(bookId, ann);
        }
        state.prefs.seeded = true;
        globalThis.FolioDB.savePrefs(state.prefs);
      }
    }

    state.books = books;
    state.folders = folders;

    // Initialize Reader
    reader = new globalThis.FolioReader({
      onClose: () => {
        document.body.style.overflow = '';
        render();
      },
      onProgressChange: updated => {
        const idx = state.books.findIndex(b => b.id === updated.id);
        if (idx >= 0) state.books[idx] = updated;
      },
      showToast,
      getPrefs: () => state.prefs,
      savePrefs: p => {
        state.prefs = p;
        globalThis.FolioDB.savePrefs(p);
      },
    });
    globalThis.FolioReaderInstance = reader;

    bindEvents();
    render();
    await connectNativeEpubIntake();

    // Silently run real canvas color extraction on local raster covers when served via HTTP
    runBackgroundColorAudit();
  }

  async function runBackgroundColorAudit() {
    let changed = false;
    for (const book of state.books) {
      if (!book.needsColorScan) continue;
      const result = await globalThis.FolioIntel.extractDominantColor(book.coverUrl);
      if (result) {
        book.colorHex = result.hex;
        book.colorRgb = result.rgb;
        book.colorHue = result.hue;
        // Preserve curated ivory/obsidian mood for starter books while syncing exact glow RGB
        book.needsColorScan = false;
        await globalThis.FolioDB.saveBook(book);
        changed = true;
      }
    }
    if (changed) render();
  }

  /* -----------------------------------------------------------------
     EVENT BINDINGS
     ----------------------------------------------------------------- */
  function bindEvents() {
    // Sidebar navigation buttons
    document.querySelectorAll('.sidebar-nav .nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeView = btn.dataset.view;
        if (state.activeView !== 'colors') state.selectedColorFilter = 'all';
        closeMobileSidebar();
        render();
      });
    });

    // Mobile sidebar toggle
    el.mobileMenuBtn.addEventListener('click', () => {
      el.sidebar.classList.add('open');
      el.sidebarBackdrop.classList.add('open');
    });
    el.sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
    el.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    // Import EPUB
    el.importBtn.addEventListener('click', () => el.fileInput.click());
    el.fileInput.addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      if (files.length) await importFiles(files);
      el.fileInput.value = '';
    });

    // New folder button
    el.newFolderBtn.addEventListener('click', () => openFolderEditorModal(null));

    // Theme switcher
    document.querySelectorAll('[data-theme-choice]').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.themeChoice;
        applyAppTheme(theme);
        state.prefs.appTheme = theme;
        // Keep reader theme in harmony only if user explicitly changes app theme
        state.prefs.reader.theme = theme;
        globalThis.FolioDB.savePrefs(state.prefs);
        showToast(`Theme switched to ${btn.textContent.trim()}`);
      });
    });

    // Search
    el.searchInput.addEventListener('input', e => {
      state.searchQuery = e.target.value;
      el.searchClear.hidden = !state.searchQuery;
      render();
    });
    el.searchClear.addEventListener('click', () => {
      state.searchQuery = '';
      el.searchInput.value = '';
      el.searchClear.hidden = true;
      render();
    });

    // Sort
    el.sortSelect.addEventListener('change', e => {
      state.prefs.sort = e.target.value;
      globalThis.FolioDB.savePrefs(state.prefs);
      render();
    });

    // View mode buttons
    document.querySelectorAll('[data-layout]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.prefs.layout = btn.dataset.layout;
        globalThis.FolioDB.savePrefs(state.prefs);
        updateLayoutButtons();
        render();
      });
    });

    // Global drag-and-drop for EPUB files
    let dragDepth = 0;
    window.addEventListener('dragenter', e => {
      if (state.dragBookId) return; // internal book drag onto folder
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        dragDepth++;
        el.dropOverlay.classList.add('visible');
      }
    });
    window.addEventListener('dragleave', e => {
      if (state.dragBookId) return;
      if (dragDepth > 0) dragDepth--;
      if (dragDepth === 0) el.dropOverlay.classList.remove('visible');
    });
    window.addEventListener('dragover', e => {
      if (state.dragBookId) return;
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('drop', async e => {
      if (state.dragBookId) return;
      dragDepth = 0;
      el.dropOverlay.classList.remove('visible');
      const files = Array.from(e.dataTransfer?.files || []).filter(f => /\.epub$/i.test(f.name) || f.type === 'application/epub+zip');
      if (files.length) {
        e.preventDefault();
        await importFiles(files);
      } else if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        showToast('Please drop valid .epub book files.');
      }
    });

    // Dismiss context menu & modal backdrop
    window.addEventListener('click', e => {
      if (!el.contextMenu.hidden && !el.contextMenu.contains(e.target)) {
        el.contextMenu.hidden = true;
      }
    });
    el.modalBackdrop.addEventListener('click', e => {
      if (e.target === el.modalBackdrop) closeModal();
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !el.modalBackdrop.hidden) closeModal();
    });
  }

  function closeMobileSidebar() {
    el.sidebar.classList.remove('open');
    el.sidebarBackdrop.classList.remove('open');
  }

  function applyAppTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-choice]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeChoice === theme);
    });
  }

  function updateLayoutButtons() {
    document.querySelectorAll('[data-layout]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === state.prefs.layout);
    });
  }

  /* -----------------------------------------------------------------
     EPUB IMPORT PIPELINE
     ----------------------------------------------------------------- */
  async function importFiles(files) {
    const epubs = files.filter(f => /\.epub$/i.test(f.name) || f.type === 'application/epub+zip');
    if (!epubs.length) {
      showToast('No .epub files detected.');
      return;
    }

    let imported = 0;
    for (const file of epubs) {
      showToast(`Analyzing “${file.name.replace(/\.epub$/i, '')}”…`);
      try {
        const { book, chapters } = await globalThis.FolioEpub.parseEpubFile(file);
        // If importing while inside a custom folder, file it directly into that folder
        if (state.activeView.startsWith('folder:')) {
          book.folderIds.push(state.activeView.slice(7));
        }
        await globalThis.FolioDB.saveBook(book);
        await globalThis.FolioDB.saveChapters(book.id, chapters);
        state.books.unshift(book);
        imported++;
        const fam = globalThis.FolioIntel.getFamilyMeta(book.colorFamily).name;
        const seriesTag = book.series ? ` · ${book.series}` : '';
        showToast(`Added “${book.title}” (${fam}${seriesTag})`);
      } catch (err) {
        console.error('EPUB import error:', err);
        showToast(`Could not import “${file.name}”: ${err.message}`);
      }
    }
    if (imported > 0) render();
  }

  /* -----------------------------------------------------------------
     ANDROID EPUB FILE-OPEN INTEGRATION
     ----------------------------------------------------------------- */
  async function connectNativeEpubIntake() {
    if (!globalThis.Capacitor?.isNativePlatform?.() ||
        globalThis.Capacitor?.getPlatform?.() !== 'android') return;

    const appPlugin = globalThis.FolioNative?.App;
    const filesystem = globalThis.FolioNative?.Filesystem;
    if (!appPlugin || !filesystem) {
      showToast('Folio file-opening services are unavailable. Please update the app.');
      return;
    }

    let handling = false;
    const openIncoming = async url => {
      if (!url || handling) return;
      handling = true;
      try {
        const result = await filesystem.readFile({ path: url });
        if (!result?.data) throw new Error('Android could not read this EPUB file.');
        const binary = atob(result.data);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const name = decodeURIComponent(String(url).split('/').pop()?.split('?')[0] || 'Imported book.epub');
        const file = new File([bytes], name.toLowerCase().endsWith('.epub') ? name : name + '.epub', {
          type: 'application/epub+zip',
        });
        await importFiles([file]);
      } catch (error) {
        console.error('Incoming EPUB error:', error);
        showToast('Could not open this EPUB: ' + (error.message || 'Unknown file error'));
      } finally {
        handling = false;
      }
    };

    try {
      const launch = await appPlugin.getLaunchUrl();
      if (launch?.url) await openIncoming(launch.url);
      await appPlugin.addListener('appUrlOpen', event => {
        if (event?.url) openIncoming(event.url);
      });
    } catch (error) {
      console.error('Could not register Android EPUB handler:', error);
      showToast('Folio could not register EPUB file opening.');
    }
  }

  /* -----------------------------------------------------------------
     FILTERING, SORTING & COUNTS
     ----------------------------------------------------------------- */
  function getFilteredBooks(baseBooks) {
    const q = state.searchQuery.trim().toLowerCase();
    let list = baseBooks.slice();
    if (q) {
      list = list.filter(b => {
        const fam = globalThis.FolioIntel.getFamilyMeta(b.colorFamily).name.toLowerCase();
        return b.title.toLowerCase().includes(q)
          || b.author.toLowerCase().includes(q)
          || (b.series || '').toLowerCase().includes(q)
          || fam.includes(q);
      });
    }
    return sortBooks(list);
  }

  function sortBooks(list) {
    const sort = state.prefs.sort || 'recent';
    return list.sort((a, b) => {
      switch (sort) {
        case 'title': return a.title.localeCompare(b.title);
        case 'author': return a.author.localeCompare(b.author) || a.title.localeCompare(b.title);
        case 'color': {
          const fa = globalThis.FolioIntel.getFamilyMeta(a.colorFamily).order;
          const fb = globalThis.FolioIntel.getFamilyMeta(b.colorFamily).order;
          return fa - fb || (a.colorHue || 0) - (b.colorHue || 0);
        }
        case 'progress': return (b.progress || 0) - (a.progress || 0);
        case 'recent':
        default:
          return (b.lastReadAt || b.addedAt || 0) - (a.lastReadAt || a.addedAt || 0);
      }
    });
  }

  function updateSidebar() {
    const authors = new Set(state.books.map(b => b.author));
    const series = new Set(state.books.map(b => b.series).filter(Boolean));
    const colors = new Set(state.books.map(b => b.colorFamily).filter(Boolean));
    const reading = state.books.filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 0.99);
    const finished = state.books.filter(b => (b.progress || 0) >= 0.99);

    el.countAll.textContent = state.books.length;
    el.countReading.textContent = reading.length;
    el.countAuthors.textContent = authors.size;
    el.countSeries.textContent = series.size;
    el.countColors.textContent = colors.size;

    el.statsMini.textContent = `${state.books.length} books · ${finished.length} finished · ${authors.size} authors`;

    // Active nav highlight
    document.querySelectorAll('.sidebar-nav .nav-item[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === state.activeView);
    });

    // Custom folders list (with drag-and-drop book targets!)
    el.folderNavList.innerHTML = '';
    if (!state.folders.length) {
      el.folderNavList.innerHTML = '<div class="folder-empty-hint">Click + to create a folder</div>';
      return;
    }

    state.folders.forEach(folder => {
      const count = state.books.filter(b => (b.folderIds || []).includes(folder.id)).length;
      const btn = document.createElement('button');
      btn.className = 'nav-item folder-nav-item' + (state.activeView === `folder:${folder.id}` ? ' active' : '');
      btn.innerHTML = `
        <span class="folder-dot" style="background:${escapeHtml(folder.color || '#d4a564')}"></span>
        <span class="nav-label">${escapeHtml(folder.name)}</span>
        <span class="nav-count">${count}</span>
      `;
      btn.addEventListener('click', () => {
        state.activeView = `folder:${folder.id}`;
        closeMobileSidebar();
        render();
      });
      btn.addEventListener('contextmenu', e => {
        e.preventDefault();
        openFolderContextMenu(e, folder);
      });

      // Drag a book card directly onto a folder to add it!
      btn.addEventListener('dragover', e => {
        if (!state.dragBookId) return;
        e.preventDefault();
        btn.classList.add('drag-over');
      });
      btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
      btn.addEventListener('drop', async e => {
        btn.classList.remove('drag-over');
        if (!state.dragBookId) return;
        e.preventDefault();
        const book = state.books.find(b => b.id === state.dragBookId);
        state.dragBookId = null;
        if (book) await toggleBookInFolder(book, folder.id, true);
      });

      el.folderNavList.appendChild(btn);
    });
  }

  /* -----------------------------------------------------------------
     RENDER VIEWS
     ----------------------------------------------------------------- */
  /* Screen history, so "back" retraces the library one step at a time */
  const trail = [];
  let screen = null;
  function trackScreen() {
    const scroller = $('contentScroll');
    const next = { view: state.activeView, color: state.selectedColorFilter };
    if (screen && (screen.view !== next.view || screen.color !== next.color)) {
      trail.push({ ...screen, scroll: scroller.scrollTop });
      requestAnimationFrame(() => { scroller.scrollTop = 0; });
    }
    screen = next;
  }
  const folderGone = v => v.startsWith('folder:') && !state.folders.some(f => f.id === v.slice(7));
  globalThis.FolioNav = {
    canGoBack: () => trail.some(s => !folderGone(s.view)),
    back() {
      let prev = trail.pop();
      while (prev && folderGone(prev.view)) prev = trail.pop();
      if (!prev) return;
      state.activeView = prev.view;
      state.selectedColorFilter = prev.color;
      screen = { view: prev.view, color: prev.color };
      render();
      requestAnimationFrame(() => { $('contentScroll').scrollTop = prev.scroll; });
    },
  };

  function render() {
    trackScreen();
    updateSidebar();
    el.viewBanner.innerHTML = '';
    el.viewContent.innerHTML = '';

    if (state.activeView === 'all') {
      const books = getFilteredBooks(state.books);
      el.viewTitle.textContent = 'All Books';
      el.viewSubtitle.textContent = `${state.books.length} volumes · organized automatically`;
      if (!state.searchQuery) renderHeroSpotlight();
      if (state.prefs.layout === 'shelf' && !state.searchQuery) {
        renderCuratedAcrylicHome(books);
      } else {
        renderCollection(books, el.viewContent);
      }
      return;
    }

    if (state.activeView === 'reading') {
      const base = state.books.filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 0.99);
      const books = getFilteredBooks(base);
      el.viewTitle.textContent = 'Currently Reading';
      el.viewSubtitle.textContent = `${base.length} active`;
      if (!books.length) {
        renderEmptyState('No books in progress', 'Open any book in your library to begin reading and track your progress automatically.');
      } else {
        renderCollection(books, el.viewContent, null, { title: 'In Progress', rgb: '212, 165, 100' });
      }
      return;
    }

    if (state.activeView === 'authors') {
      el.viewTitle.textContent = 'Authors';
      el.viewSubtitle.textContent = 'Automatically grouped by creator';
      renderAuthorsView();
      return;
    }

    if (state.activeView === 'series') {
      el.viewTitle.textContent = 'Series';
      el.viewSubtitle.textContent = 'Auto-detected & ordered by volume';
      renderSeriesView();
      return;
    }

    if (state.activeView === 'colors') {
      el.viewTitle.textContent = 'By Color';
      el.viewSubtitle.textContent = 'Automatically clustered by cover palette';
      renderColorsView();
      return;
    }

    if (state.activeView.startsWith('folder:')) {
      const fid = state.activeView.slice(7);
      const folder = state.folders.find(f => f.id === fid);
      if (!folder) {
        state.activeView = 'all';
        render();
        return;
      }
      const base = state.books.filter(b => (b.folderIds || []).includes(folder.id));
      const books = getFilteredBooks(base);
      el.viewTitle.textContent = folder.name;
      el.viewSubtitle.textContent = `${base.length} ${base.length === 1 ? 'book' : 'books'} in custom folder`;
      renderFolderBanner(folder);
      if (!base.length) {
        renderEmptyState('This folder is empty', 'Add books from your library—or drag any book cover right onto this folder in the sidebar.', {
          label: 'Add Books to Folder',
          onClick: () => openFolderBooksPicker(folder),
        });
      } else {
        const fRgb = globalThis.FolioIntel.hexToRgb(folder.color || '#d4a564');
        renderCollection(books, el.viewContent, folder.id, {
          title: folder.name,
          rgb: `${fRgb.r}, ${fRgb.g}, ${fRgb.b}`,
        });
      }
    }
  }

  function renderHeroSpotlight() {
    // Pick most recently active unfinished book, or newest book
    const candidate = state.books
      .filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 0.99)
      .sort((a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0))[0]
      || state.books[0];
    if (!candidate) return;

    const pct = Math.round((candidate.progress || 0) * 100);
    const wordsLeft = Math.round((candidate.wordCount || 0) * (1 - (candidate.progress || 0)));
    const hero = document.createElement('div');
    hero.className = 'hero-reading';
    hero.style.setProperty('--hero-rgb', candidate.colorRgb || '212, 165, 100');
    hero.innerHTML = `
      <div class="hero-ambient"></div>
      <div class="hero-cover-wrap">
        <img src="${escapeHtml(candidate.coverUrl)}" alt="${escapeHtml(candidate.title)}" />
      </div>
      <div class="hero-body">
        <div class="hero-eyebrow">${pct > 0 ? 'Continue Reading' : 'Featured in Your Library'}</div>
        <h2 class="hero-title">${escapeHtml(candidate.title)}</h2>
        <div class="hero-author">${escapeHtml(candidate.author)}${candidate.series ? ` · ${escapeHtml(candidate.series)}${candidate.seriesIndex ? ` #${candidate.seriesIndex}` : ''}` : ''}</div>
        <p class="hero-desc">${escapeHtml(candidate.description || '')}</p>
        <div class="hero-progress-row">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="hero-progress-meta">${pct}% · ${wordsLeft > 40 ? `~${globalThis.FolioIntel.formatReadingTime(wordsLeft)} left` : 'Ready'}</span>
        </div>
      </div>
      <div class="hero-cta-wrap">
        <button class="btn-primary-pill">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>
          <span>${pct > 0 ? 'Resume Book' : 'Open Reader'}</span>
        </button>
      </div>
    `;
    hero.addEventListener('click', () => openBook(candidate));
    el.viewBanner.appendChild(hero);
  }

  function renderFolderBanner(folder) {
    const banner = document.createElement('div');
    banner.className = 'folder-banner';
    banner.innerHTML = `
      <div class="folder-banner-left">
        <div class="folder-banner-swatch" style="background:${escapeHtml(folder.color || '#d4a564')}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>
        </div>
        <div>
          <strong style="font-size:15px">${escapeHtml(folder.name)}</strong>
          <div class="folder-banner-desc">${escapeHtml(folder.description || 'Custom collection — add, remove, or reorder books freely.')}</div>
        </div>
      </div>
      <div class="folder-banner-actions">
        <button class="btn-ghost" data-act="manage">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
          <span>Add / Remove Books</span>
        </button>
        <button class="btn-ghost" data-act="edit">Rename / Edit</button>
        <button class="btn-ghost btn-danger-ghost" data-act="delete">Delete Folder</button>
      </div>
    `;
    banner.querySelector('[data-act="manage"]').addEventListener('click', () => openFolderBooksPicker(folder));
    banner.querySelector('[data-act="edit"]').addEventListener('click', () => openFolderEditorModal(folder));
    banner.querySelector('[data-act="delete"]').addEventListener('click', () => confirmDeleteFolder(folder));
    el.viewBanner.appendChild(banner);
  }

  function renderAuthorsView() {
    const books = getFilteredBooks(state.books);
    if (!books.length) { renderEmptyState('No matching authors', 'Try a different search or import an EPUB.'); return; }

    const groups = new Map();
    books.forEach(b => {
      const key = b.author || 'Unknown Author';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    });

    const sortedAuthors = Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    sortedAuthors.forEach(([author, items]) => {
      const sec = document.createElement('section');
      sec.className = 'group-section';
      sec.innerHTML = `
        <div class="author-header">
          <div class="author-monogram">${escapeHtml(globalThis.FolioIntel.getAuthorInitials(author))}</div>
          <div class="author-meta">
            <h3>${escapeHtml(author)}</h3>
            <span>${items.length} ${items.length === 1 ? 'volume' : 'volumes'}</span>
          </div>
        </div>
      `;
      const holder = document.createElement('div');
      sec.appendChild(holder);
      const dominantRgb = items[0]?.colorRgb || '212, 165, 100';
      renderCollection(items, holder, null, { title: author, rgb: dominantRgb, hideShelfHead: true });
      el.viewContent.appendChild(sec);
    });
  }

  function renderSeriesView() {
    const books = getFilteredBooks(state.books);
    const seriesMap = new Map();
    const standalones = [];

    books.forEach(b => {
      if (b.series && b.series.trim()) {
        const key = b.series.trim();
        if (!seriesMap.has(key)) seriesMap.set(key, []);
        seriesMap.get(key).push(b);
      } else {
        standalones.push(b);
      }
    });

    if (!seriesMap.size && !standalones.length) {
      renderEmptyState('No series detected yet', 'Folio automatically reads EPUB series metadata and title numbering like “Book 1” or “#2”.');
      return;
    }

    Array.from(seriesMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, items]) => {
      items.sort((a, b) => (a.seriesIndex ?? 999) - (b.seriesIndex ?? 999) || a.title.localeCompare(b.title));
      const avgPct = Math.round((items.reduce((s, b) => s + (b.progress || 0), 0) / items.length) * 100);
      const authors = Array.from(new Set(items.map(b => b.author))).join(', ');

      const card = document.createElement('div');
      card.className = 'series-card';
      card.innerHTML = `
        <div class="series-header">
          <div>
            <div class="series-kicker">Auto-Detected Series</div>
            <div class="series-title">${escapeHtml(name)}</div>
            <div class="series-subtitle">${escapeHtml(authors)} · ${items.length} ${items.length === 1 ? 'book' : 'books'} in reading order</div>
          </div>
          <div class="series-progress-box">
            <div class="progress-track"><div class="progress-fill" style="width:${avgPct}%"></div></div>
            <span>${avgPct}%</span>
          </div>
        </div>
      `;
      const holder = document.createElement('div');
      card.appendChild(holder);
      const seriesRgb = items[0]?.colorRgb || '50, 92, 168';
      renderCollection(items, holder, null, { title: name, rgb: seriesRgb, hideShelfHead: true });
      el.viewContent.appendChild(card);
    });

    if (standalones.length) {
      const sec = document.createElement('section');
      sec.className = 'group-section';
      sec.innerHTML = `
        <div class="section-header">
          <h3 class="section-title">Standalone Volumes <span class="section-count-pill">${standalones.length}</span></h3>
        </div>
      `;
      const holder = document.createElement('div');
      sec.appendChild(holder);
      const standRgb = '164, 154, 138';
      renderCollection(standalones, holder, null, { title: 'Standalone Volumes', rgb: standRgb, hideShelfHead: true });
      el.viewContent.appendChild(sec);
    }
  }

  function renderColorsView() {
    const allFiltered = getFilteredBooks(state.books);
    const counts = new Map();
    allFiltered.forEach(b => counts.set(b.colorFamily, (counts.get(b.colorFamily) || 0) + 1));

    // Spectrum Ribbon filter bar
    const ribbon = document.createElement('div');
    ribbon.className = 'spectrum-ribbon';

    const allChip = document.createElement('button');
    allChip.className = 'color-chip' + (state.selectedColorFilter === 'all' ? ' active' : '');
    allChip.innerHTML = `
      <span class="color-chip-dot" style="background:conic-gradient(#b83c42, #c97434, #c9a246, #2d7a58, #26787e, #325ca8, #6b4799, #b83c42)"></span>
      <span>Full Spectrum</span>
      <span class="color-chip-count">${allFiltered.length}</span>
    `;
    allChip.addEventListener('click', () => { state.selectedColorFilter = 'all'; render(); });
    ribbon.appendChild(allChip);

    globalThis.FolioIntel.COLOR_FAMILIES.forEach(fam => {
      const cnt = counts.get(fam.id) || 0;
      if (!cnt) return;
      const chip = document.createElement('button');
      chip.className = 'color-chip' + (state.selectedColorFilter === fam.id ? ' active' : '');
      chip.innerHTML = `
        <span class="color-chip-dot" style="background:${fam.swatch}"></span>
        <span>${fam.name}</span>
        <span class="color-chip-count">${cnt}</span>
      `;
      chip.addEventListener('click', () => { state.selectedColorFilter = fam.id; render(); });
      ribbon.appendChild(chip);
    });
    el.viewBanner.appendChild(ribbon);

    // Rainbow Spine Shelf at top of Full Spectrum!
    if (state.selectedColorFilter === 'all' && allFiltered.length > 0) {
      const hueSorted = allFiltered.slice().sort((a, b) => {
        const fa = globalThis.FolioIntel.getFamilyMeta(a.colorFamily).order;
        const fb = globalThis.FolioIntel.getFamilyMeta(b.colorFamily).order;
        return fa - fb || (a.colorHue || 0) - (b.colorHue || 0);
      });
      const label = document.createElement('div');
      label.className = 'section-header';
      label.innerHTML = `<h3 class="section-title">Chromatic Spine Shelf <span class="section-meta-quiet">Ordered by hue</span></h3>`;
      el.viewContent.appendChild(label);
      el.viewContent.appendChild(buildSpineShelf(hueSorted));
    }

    // Grouped color shelves
    const familiesToShow = state.selectedColorFilter === 'all'
      ? globalThis.FolioIntel.COLOR_FAMILIES.filter(f => counts.has(f.id))
      : globalThis.FolioIntel.COLOR_FAMILIES.filter(f => f.id === state.selectedColorFilter);

    familiesToShow.forEach(fam => {
      const items = allFiltered.filter(b => b.colorFamily === fam.id);
      if (!items.length) return;
      const sec = document.createElement('section');
      sec.className = 'group-section';
      sec.innerHTML = `
        <div class="color-shelf-heading">
          <span class="color-swatch-bar" style="background:${fam.swatch}; --shelf-glow:${fam.swatch}"></span>
          <h3 class="section-title">${fam.name} <span class="section-count-pill">${items.length}</span></h3>
        </div>
      `;
      const holder = document.createElement('div');
      sec.appendChild(holder);
      const fRgb = globalThis.FolioIntel.hexToRgb(fam.swatch);
      renderCollection(items, holder, null, { title: fam.name, rgb: `${fRgb.r}, ${fRgb.g}, ${fRgb.b}`, hideShelfHead: true });
      el.viewContent.appendChild(sec);
    });
  }

  /* -----------------------------------------------------------------
     SIGNATURE FROSTED-ACRYLIC GALLERY HOME & SHELF BUILDER
     ----------------------------------------------------------------- */
  function renderCuratedAcrylicHome(books) {
    const reading = books.filter(b => (b.progress || 0) > 0 && (b.progress || 0) < 0.99);
    if (reading.length) {
      el.viewContent.appendChild(buildAcrylicShelf({
        title: 'On Your Nightstand',
        subtitle: 'Currently reading',
        books: reading,
        rgb: '218, 148, 56',
      }));
    }

    const seriesMap = new Map();
    books.forEach(b => {
      if (b.series && b.series.trim()) {
        if (!seriesMap.has(b.series)) seriesMap.set(b.series, []);
        seriesMap.get(b.series).push(b);
      }
    });

    const accentPalette = ['52, 138, 224', '142, 92, 202', '48, 152, 118', '196, 72, 76'];
    let pIdx = 0;
    seriesMap.forEach((items, seriesName) => {
      const ordered = items.slice().sort((a, b) => (a.seriesIndex ?? 999) - (b.seriesIndex ?? 999));
      el.viewContent.appendChild(buildAcrylicShelf({
        title: seriesName,
        subtitle: 'Auto-detected series',
        books: ordered,
        rgb: accentPalette[pIdx % accentPalette.length],
      }));
      pIdx++;
    });

    const standalones = books.filter(b => !b.series || !b.series.trim());
    if (standalones.length) {
      el.viewContent.appendChild(buildAcrylicShelf({
        title: 'Curated Standalones',
        subtitle: 'Single volumes',
        books: standalones,
        rgb: '48, 152, 118',
      }));
    }

    if (books.length) {
      const hueSorted = books.slice().sort((a, b) => {
        const fa = globalThis.FolioIntel.getFamilyMeta(a.colorFamily).order;
        const fb = globalThis.FolioIntel.getFamilyMeta(b.colorFamily).order;
        return fa - fb || (a.colorHue || 0) - (b.colorHue || 0);
      });
      el.viewContent.appendChild(buildAcrylicShelf({
        title: 'Full Spectrum Shelf',
        subtitle: 'Auto-sorted by cover color',
        books: hueSorted,
        rgb: '116, 128, 156',
      }));
    }
  }

  function buildAcrylicShelf({ title, subtitle = '', books, rgb = '212, 165, 100', currentFolderId = null, hideShelfHead = false }) {
    const sec = document.createElement('section');
    sec.className = 'acrylic-shelf-section';
    sec.style.setProperty('--shelf-rgb', rgb);

    const track = document.createElement('div');
    track.className = 'acrylic-books-track';

    if (!hideShelfHead) {
      const head = document.createElement('div');
      head.className = 'acrylic-shelf-head';
      head.innerHTML = `
        <div class="acrylic-shelf-title-wrap">
          <span class="acrylic-shelf-dot"></span>
          <h3 class="acrylic-shelf-title">${escapeHtml(title)}</h3>
          ${subtitle ? `<span class="acrylic-shelf-subtitle">${escapeHtml(subtitle)}</span>` : ''}
        </div>
        <div class="acrylic-shelf-controls">
          <span class="acrylic-shelf-count">${books.length} ${books.length === 1 ? 'book' : 'books'}</span>
          <span class="shelf-arrow-group">
            <button class="shelf-arrow-btn prev" aria-label="Scroll shelf left" title="Previous">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button class="shelf-arrow-btn next" aria-label="Scroll shelf right" title="Next">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          </span>
        </div>
      `;
      head.querySelector('.prev').addEventListener('click', () => track.scrollBy({ left: -340, behavior: 'smooth' }));
      head.querySelector('.next').addEventListener('click', () => track.scrollBy({ left: 340, behavior: 'smooth' }));
      sec.appendChild(head);
    }

    books.forEach(book => {
      const pct = Math.round((book.progress || 0) * 100);
      const item = document.createElement('article');
      item.className = 'acrylic-book-item';
      item.style.setProperty('--book-rgb', book.colorRgb || rgb);
      item.draggable = true;
      item.title = `${book.title} — ${book.author}`;

    const captionHtml = book.isSample ? `
      <div class="cover-art-caption${book.isLightCover ? ' light-cover' : ''}">
        <span class="cover-caption-kicker">${escapeHtml(book.series || book.publisher || 'Folio')}</span>
        <div class="cover-caption-bottom">
          <div class="cover-caption-title">${escapeHtml(book.title)}</div>
          <div class="cover-caption-author">${escapeHtml(book.author)}</div>
        </div>
      </div>
    ` : '';

      item.innerHTML = `
        <img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" />
        ${captionHtml}
        ${book.seriesIndex ? `<span class="cover-series-badge">#${book.seriesIndex}</span>` : ''}
        ${pct > 0 ? `<div class="cover-progress-strip${pct >= 99 ? ' finished' : ''}"><span style="width:${pct}%"></span></div>` : ''}
        <button class="card-menu-btn" title="Options" aria-label="Book options">
          <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/></svg>
        </button>
      `;

      item.addEventListener('dragstart', () => { state.dragBookId = book.id; });
      item.addEventListener('dragend', () => { state.dragBookId = null; });
      item.addEventListener('contextmenu', e => {
        e.preventDefault();
        openBookContextMenu(e, book, currentFolderId);
      });
      item.querySelector('.card-menu-btn').addEventListener('click', e => {
        e.stopPropagation();
        openBookContextMenu(e, book, currentFolderId);
      });
      item.addEventListener('click', () => openBook(book));
      track.appendChild(item);
    });

    const stage = document.createElement('div');
    stage.className = 'acrylic-shelf-stage';
    stage.appendChild(track);
    sec.appendChild(stage);
    return sec;
  }

  /* -----------------------------------------------------------------
     COLLECTION LAYOUTS: SHELF, GRID, LIST, BOOKCASE SPINE
     ----------------------------------------------------------------- */
  function renderCollection(books, container, currentFolderId = null, shelfMeta = null) {
    if (!books.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<h3>No books match</h3><p>Try clearing your search filter or import new EPUB files.</p>';
      container.appendChild(empty);
      return;
    }

    if (state.prefs.layout === 'shelf') {
      const rgb = shelfMeta?.rgb || books[0]?.colorRgb || '212, 165, 100';
      container.appendChild(buildAcrylicShelf({
        title: shelfMeta?.title || 'Collection',
        books,
        rgb,
        currentFolderId,
        hideShelfHead: shelfMeta?.hideShelfHead ?? true,
      }));
      return;
    }

    if (state.prefs.layout === 'spine') {
      container.appendChild(buildSpineShelf(books));
      return;
    }

    if (state.prefs.layout === 'list') {
      const list = document.createElement('div');
      list.className = 'book-list';
      books.forEach(book => {
        const fam = globalThis.FolioIntel.getFamilyMeta(book.colorFamily);
        const pct = Math.round((book.progress || 0) * 100);
        const row = document.createElement('div');
        row.className = 'book-list-row';
        row.draggable = true;
        row.innerHTML = `
          <div class="list-cover"><img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" /></div>
          <div style="min-width:0">
            <div class="list-title">${escapeHtml(book.title)}</div>
            <div class="list-series">${book.series ? `${escapeHtml(book.series)}${book.seriesIndex ? ` #${book.seriesIndex}` : ''}` : 'Standalone'}</div>
          </div>
          <div class="list-author">${escapeHtml(book.author)}</div>
          <div class="list-color-col"><span class="list-color-pill"><span class="book-color-dot" style="background:${fam.swatch}"></span>${fam.name}</span></div>
          <div class="list-progress">
            <span>${pct > 0 ? `${pct}%` : 'Unread'}</span>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="list-time">${globalThis.FolioIntel.formatReadingTime(book.wordCount)}</div>
          <button class="icon-btn-xs" title="More options" aria-label="Book options">
            <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
          </button>
        `;
        row.addEventListener('dragstart', () => { state.dragBookId = book.id; });
        row.addEventListener('dragend', () => { state.dragBookId = null; });
        row.querySelector('.icon-btn-xs').addEventListener('click', e => {
          e.stopPropagation();
          openBookContextMenu(e, book, currentFolderId);
        });
        row.addEventListener('click', () => openBook(book));
        list.appendChild(row);
      });
      container.appendChild(list);
      return;
    }

    // Default: Cover Grid
    const grid = document.createElement('div');
    grid.className = 'book-grid';
    books.forEach((book, idx) => {
      const fam = globalThis.FolioIntel.getFamilyMeta(book.colorFamily);
      const pct = Math.round((book.progress || 0) * 100);
      const card = document.createElement('article');
      card.className = 'book-card';
      card.style.animationDelay = `${Math.min(idx * 35, 280)}ms`;
      card.style.setProperty('--book-rgb', book.colorRgb || '80, 90, 120');
      card.draggable = true;

      const captionHtml = book.isSample ? `
        <div class="cover-art-caption${book.isLightCover ? ' light-cover' : ''}">
          <span class="cover-caption-kicker">${escapeHtml(book.series || book.publisher || 'Folio Edition')}</span>
          <div>
            <div class="cover-caption-title">${escapeHtml(book.title)}</div>
            <div class="cover-caption-author">${escapeHtml(book.author)}</div>
          </div>
        </div>
      ` : '';

      card.innerHTML = `
        <div class="book-cover-stage">
          <div class="book-cover-frame">
            <img src="${escapeHtml(book.coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" />
            ${captionHtml}
            ${book.seriesIndex ? `<span class="cover-series-badge">#${book.seriesIndex}</span>` : ''}
            ${pct > 0 ? `<div class="cover-progress-strip${pct >= 99 ? ' finished' : ''}"><span style="width:${pct}%"></span></div>` : ''}
            <button class="card-menu-btn" title="Options" aria-label="Book options">
              <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/></svg>
            </button>
          </div>
        </div>
        <div class="book-meta">
          <div class="book-title">${escapeHtml(book.title)}</div>
          <div class="book-author-row">
            <span class="book-author">${escapeHtml(book.author)}</span>
            <span class="book-color-dot" style="background:${fam.swatch}" title="Color shelf: ${fam.name}"></span>
          </div>
          <div class="book-sub-row">
            ${pct >= 99 ? '<span class="book-pct-tag">Finished</span>' : (pct > 0 ? `<span class="book-pct-tag">${pct}% read</span>` : `<span>${globalThis.FolioIntel.formatReadingTime(book.wordCount)} read</span>`)}
            ${book.series ? `<span>· ${escapeHtml(book.series)}</span>` : ''}
          </div>
        </div>
      `;

      card.addEventListener('dragstart', () => { state.dragBookId = book.id; });
      card.addEventListener('dragend', () => { state.dragBookId = null; });
      card.addEventListener('contextmenu', e => {
        e.preventDefault();
        openBookContextMenu(e, book, currentFolderId);
      });
      card.querySelector('.card-menu-btn').addEventListener('click', e => {
        e.stopPropagation();
        openBookContextMenu(e, book, currentFolderId);
      });
      card.addEventListener('click', () => openBook(book));
      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  function buildSpineShelf(books) {
    const wrap = document.createElement('div');
    wrap.className = 'spine-shelf-wrap';
    const row = document.createElement('div');
    row.className = 'spine-row';

    books.forEach((book, i) => {
      const h = 252 + ((book.title.length * 13 + i * 19) % 48);
      const w = Math.max(50, Math.min(68, 48 + Math.round((book.wordCount || 800) / 180)));
      const isLight = book.colorFamily === 'ivory' || book.colorFamily === 'gold';
      const spine = document.createElement('button');
      spine.className = 'book-spine';
      spine.style.setProperty('--spine-h', `${h}px`);
      spine.style.width = `${w}px`;
      spine.style.setProperty('--spine-color', book.colorHex || '#325ca8');
      spine.style.setProperty('--spine-rgb', book.colorRgb || '50, 92, 168');
      spine.style.setProperty('--spine-ink', isLight ? '#20180e' : '#f7f1e3');
      spine.title = `${book.title} — ${book.author}`;
      spine.innerHTML = `
        <span class="spine-title">${escapeHtml(book.title)}</span>
        <span class="spine-author-mini">${escapeHtml(book.author.split(' ').slice(-1)[0])}</span>
      `;
      spine.addEventListener('click', () => openBook(book));
      spine.addEventListener('contextmenu', e => {
        e.preventDefault();
        openBookContextMenu(e, book, null);
      });
      row.appendChild(spine);
    });

    const ledge = document.createElement('div');
    ledge.className = 'spine-ledge';
    wrap.appendChild(row);
    wrap.appendChild(ledge);
    return wrap;
  }

  function renderEmptyState(title, desc, action = null) {
    const div = document.createElement('div');
    div.className = 'empty-state';
    div.innerHTML = `
      <div class="empty-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
      </div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(desc)}</p>
    `;
    if (action) {
      const btn = document.createElement('button');
      btn.className = 'btn-accent';
      btn.textContent = action.label;
      btn.addEventListener('click', action.onClick);
      div.appendChild(btn);
    }
    el.viewContent.appendChild(div);
  }

  /* -----------------------------------------------------------------
     OPEN BOOK IN READER
     ----------------------------------------------------------------- */
  async function openBook(book) {
    let chapters = await globalThis.FolioDB.getChapters(book.id);
    if ((!chapters || !chapters.length) && state.sampleChapters[book.id]) {
      chapters = state.sampleChapters[book.id];
    }
    reader.open(book, chapters || []);
  }

  /* -----------------------------------------------------------------
     CONTEXT MENUS & MODALS
     ----------------------------------------------------------------- */
  function positionContextMenu(e) {
    el.contextMenu.hidden = false;
    const rect = el.contextMenu.getBoundingClientRect();
    const x = Math.min(e.clientX, window.innerWidth - rect.width - 12);
    const y = Math.min(e.clientY, window.innerHeight - rect.height - 12);
    el.contextMenu.style.left = `${Math.max(8, x)}px`;
    el.contextMenu.style.top = `${Math.max(8, y)}px`;
  }

  function openBookContextMenu(e, book, currentFolderId) {
    el.contextMenu.innerHTML = '';

    const addItem = (label, onClick, { danger = false } = {}) => {
      const b = document.createElement('button');
      b.className = 'ctx-item' + (danger ? ' danger' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        el.contextMenu.hidden = true;
        onClick();
      });
      el.contextMenu.appendChild(b);
    };

    addItem('Read Now', () => openBook(book));
    addItem('Edit Details & Series', () => openEditBookModal(book));

    if (currentFolderId) {
      addItem('Remove from This Folder', () => toggleBookInFolder(book, currentFolderId, false));
    }

    const sep = document.createElement('div');
    sep.className = 'ctx-sep';
    el.contextMenu.appendChild(sep);

    const lbl = document.createElement('div');
    lbl.className = 'ctx-label';
    lbl.textContent = 'Add / Remove Folder';
    el.contextMenu.appendChild(lbl);

    if (!state.folders.length) {
      addItem('+ Create New Folder…', () => openFolderEditorModal(null, book.id));
    } else {
      state.folders.forEach(folder => {
        const inside = (book.folderIds || []).includes(folder.id);
        const btn = document.createElement('button');
        btn.className = 'ctx-item';
        btn.innerHTML = `
          <span class="folder-dot" style="background:${escapeHtml(folder.color)}"></span>
          <span style="flex:1">${escapeHtml(folder.name)}</span>
          <span style="color:var(--accent);font-weight:700">${inside ? '✓' : ''}</span>
        `;
        btn.addEventListener('click', () => {
          el.contextMenu.hidden = true;
          toggleBookInFolder(book, folder.id, !inside);
        });
        el.contextMenu.appendChild(btn);
      });
    }

    const sep2 = document.createElement('div');
    sep2.className = 'ctx-sep';
    el.contextMenu.appendChild(sep2);
    addItem('Delete Book from Library', () => confirmDeleteBook(book), { danger: true });

    positionContextMenu(e);
  }

  function openFolderContextMenu(e, folder) {
    el.contextMenu.innerHTML = '';
    const add = (label, fn, danger = false) => {
      const b = document.createElement('button');
      b.className = 'ctx-item' + (danger ? ' danger' : '');
      b.textContent = label;
      b.addEventListener('click', () => { el.contextMenu.hidden = true; fn(); });
      el.contextMenu.appendChild(b);
    };
    add('Add / Remove Books', () => openFolderBooksPicker(folder));
    add('Rename / Edit Folder', () => openFolderEditorModal(folder));
    add('Delete Folder', () => confirmDeleteFolder(folder), true);
    positionContextMenu(e);
  }

  async function toggleBookInFolder(book, folderId, shouldAdd) {
    const set = new Set(book.folderIds || []);
    if (shouldAdd) set.add(folderId);
    else set.delete(folderId);
    book.folderIds = Array.from(set);
    await globalThis.FolioDB.saveBook(book);
    const folder = state.folders.find(f => f.id === folderId);
    showToast(shouldAdd ? `Added “${book.title}” to ${folder?.name || 'folder'}` : `Removed from ${folder?.name || 'folder'}`);
    render();
  }

  function openModal(html, wide = false) {
    el.modalCard.classList.toggle('wide', wide);
    el.modalCard.innerHTML = html;
    el.modalBackdrop.hidden = false;
  }

  function closeModal() {
    el.modalBackdrop.hidden = true;
    el.modalCard.innerHTML = '';
  }

  function openFolderEditorModal(folder = null, initialBookId = null) {
    let selectedColor = folder?.color || FOLDER_COLORS[0];
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">${folder ? 'Edit Folder' : 'New Folder'}</h3>
        <button class="icon-btn" id="mClose" aria-label="Close">&times;</button>
      </div>
      <div class="form-field">
        <label for="fName">Folder Name</label>
        <input id="fName" placeholder="e.g., Cozy Winter Sci-Fi" value="${escapeHtml(folder?.name || '')}" />
      </div>
      <div class="form-field">
        <label for="fDesc">Description (optional)</label>
        <input id="fDesc" placeholder="Short note about this collection" value="${escapeHtml(folder?.description || '')}" />
      </div>
      <div class="form-field">
        <label>Accent Color</label>
        <div class="folder-color-picker" id="fpColors">
          ${FOLDER_COLORS.map(c => `<button type="button" class="fp-swatch${c === selectedColor ? ' active' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-accent" id="mSave">${folder ? 'Save Changes' : 'Create Folder'}</button>
      </div>
    `);

    el.modalCard.querySelector('#mClose').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mCancel').addEventListener('click', closeModal);
    el.modalCard.querySelectorAll('.fp-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        selectedColor = sw.dataset.c;
        el.modalCard.querySelectorAll('.fp-swatch').forEach(x => x.classList.toggle('active', x === sw));
      });
    });

    const nameInput = el.modalCard.querySelector('#fName');
    setTimeout(() => nameInput.focus(), 40);

    el.modalCard.querySelector('#mSave').addEventListener('click', async () => {
      const name = nameInput.value.trim();
      if (!name) { nameInput.focus(); return; }
      const description = el.modalCard.querySelector('#fDesc').value.trim();

      if (folder) {
        folder.name = name;
        folder.description = description;
        folder.color = selectedColor;
        await globalThis.FolioDB.saveFolder(folder);
        showToast(`Updated folder “${name}”`);
      } else {
        const created = {
          id: 'folder-' + Date.now(),
          name,
          description,
          color: selectedColor,
          createdAt: Date.now(),
        };
        await globalThis.FolioDB.saveFolder(created);
        state.folders.push(created);
        if (initialBookId) {
          const bk = state.books.find(b => b.id === initialBookId);
          if (bk) await toggleBookInFolder(bk, created.id, true);
        }
        state.activeView = `folder:${created.id}`;
        showToast(`Created folder “${name}”`);
      }
      closeModal();
      render();
    });
  }

  function openFolderBooksPicker(folder) {
    const selected = new Set(state.books.filter(b => (b.folderIds || []).includes(folder.id)).map(b => b.id));
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">Books in “${escapeHtml(folder.name)}”</h3>
        <button class="icon-btn" id="mClose" aria-label="Close">&times;</button>
      </div>
      <div class="picker-list" id="pickerList">
        ${state.books.map(b => `
          <div class="picker-row${selected.has(b.id) ? ' checked' : ''}" data-bid="${escapeHtml(b.id)}">
            <img src="${escapeHtml(b.coverUrl)}" alt="" />
            <div class="picker-info">
              <strong>${escapeHtml(b.title)}</strong>
              <span>${escapeHtml(b.author)}${b.series ? ` · ${escapeHtml(b.series)}` : ''}</span>
            </div>
            <div class="picker-check">${selected.has(b.id) ? '✓' : ''}</div>
          </div>
        `).join('')}
      </div>
      <div class="modal-footer">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-accent" id="mSave">Save Folder Books</button>
      </div>
    `, true);

    el.modalCard.querySelector('#mClose').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mCancel').addEventListener('click', closeModal);
    el.modalCard.querySelectorAll('.picker-row').forEach(row => {
      row.addEventListener('click', () => {
        const bid = row.dataset.bid;
        if (selected.has(bid)) selected.delete(bid);
        else selected.add(bid);
        const on = selected.has(bid);
        row.classList.toggle('checked', on);
        row.querySelector('.picker-check').textContent = on ? '✓' : '';
      });
    });

    el.modalCard.querySelector('#mSave').addEventListener('click', async () => {
      for (const b of state.books) {
        const set = new Set(b.folderIds || []);
        const had = set.has(folder.id);
        const has = selected.has(b.id);
        if (had !== has) {
          if (has) set.add(folder.id);
          else set.delete(folder.id);
          b.folderIds = Array.from(set);
          await globalThis.FolioDB.saveBook(b);
        }
      }
      closeModal();
      showToast(`Updated books in “${folder.name}”`);
      render();
    });
  }

  function openEditBookModal(book) {
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">Edit Book Details</h3>
        <button class="icon-btn" id="mClose" aria-label="Close">&times;</button>
      </div>
      <div class="form-field">
        <label for="bTitle">Title</label>
        <input id="bTitle" value="${escapeHtml(book.title)}" />
      </div>
      <div class="form-field">
        <label for="bAuthor">Author</label>
        <input id="bAuthor" value="${escapeHtml(book.author)}" />
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="bSeries">Series</label>
          <input id="bSeries" placeholder="Optional" value="${escapeHtml(book.series || '')}" />
        </div>
        <div class="form-field">
          <label for="bIndex">Volume #</label>
          <input id="bIndex" type="number" step="0.5" placeholder="e.g. 1" value="${book.seriesIndex ?? ''}" />
        </div>
      </div>
      <div class="form-field">
        <label for="bColor">Color Shelf</label>
        <select id="bColor">
          ${globalThis.FolioIntel.COLOR_FAMILIES.map(f => `<option value="${f.id}"${book.colorFamily === f.id ? ' selected' : ''}>${f.name}</option>`).join('')}
        </select>
      </div>
      <div class="modal-footer">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-accent" id="mSave">Save Changes</button>
      </div>
    `);
    el.modalCard.querySelector('#mClose').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mCancel').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mSave').addEventListener('click', async () => {
      book.title = el.modalCard.querySelector('#bTitle').value.trim() || book.title;
      book.author = globalThis.FolioIntel.normalizeAuthor(el.modalCard.querySelector('#bAuthor').value.trim() || book.author);
      book.series = el.modalCard.querySelector('#bSeries').value.trim();
      const idxRaw = el.modalCard.querySelector('#bIndex').value;
      book.seriesIndex = idxRaw !== '' ? parseFloat(idxRaw) : null;
      book.colorFamily = el.modalCard.querySelector('#bColor').value;
      await globalThis.FolioDB.saveBook(book);
      closeModal();
      showToast(`Saved “${book.title}”`);
      render();
    });
  }

  function confirmDeleteFolder(folder) {
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">Delete Folder?</h3>
        <button class="icon-btn" id="mClose" aria-label="Close">&times;</button>
      </div>
      <p style="color:var(--text-secondary);font-size:13.5px;line-height:1.55">
        Delete <strong>${escapeHtml(folder.name)}</strong>? Your books will stay completely safe in your library—only this custom folder will be removed.
      </p>
      <div class="modal-footer">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-danger" id="mDel">Delete Folder</button>
      </div>
    `);
    el.modalCard.querySelector('#mClose').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mCancel').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mDel').addEventListener('click', async () => {
      for (const b of state.books) {
        if ((b.folderIds || []).includes(folder.id)) {
          b.folderIds = b.folderIds.filter(id => id !== folder.id);
          await globalThis.FolioDB.saveBook(b);
        }
      }
      await globalThis.FolioDB.deleteFolder(folder.id);
      state.folders = state.folders.filter(f => f.id !== folder.id);
      if (state.activeView === `folder:${folder.id}`) state.activeView = 'all';
      closeModal();
      showToast(`Deleted folder “${folder.name}”`);
      render();
    });
  }

  function confirmDeleteBook(book) {
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">Remove Book?</h3>
        <button class="icon-btn" id="mClose" aria-label="Close">&times;</button>
      </div>
      <p style="color:var(--text-secondary);font-size:13.5px;line-height:1.55">
        Remove <strong>${escapeHtml(book.title)}</strong> and its reading progress/notes from Folio?
      </p>
      <div class="modal-footer">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-danger" id="mDel">Remove Book</button>
      </div>
    `);
    el.modalCard.querySelector('#mClose').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mCancel').addEventListener('click', closeModal);
    el.modalCard.querySelector('#mDel').addEventListener('click', async () => {
      await globalThis.FolioDB.deleteBook(book.id);
      state.books = state.books.filter(b => b.id !== book.id);
      closeModal();
      showToast(`Removed “${book.title}”`);
      render();
    });
  }

  /* -----------------------------------------------------------------
     TOASTS & HELPERS
     ----------------------------------------------------------------- */
  function showToast(message) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span class="toast-dot"></span><span>${escapeHtml(message)}</span>`;
    el.toastStack.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity 0.25s, transform 0.25s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(8px)';
      setTimeout(() => t.remove(), 260);
    }, 3000);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
