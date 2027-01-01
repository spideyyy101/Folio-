/* =====================================================================
   FOLIO — Media-365-Inspired Distraction-Free Reader
   Features:
   • True multi-column CSS pagination (1-page & 2-page physical book spread)
   • Ultra-smooth GPU 3D page-turn animation (290ms default, zero sluggishness!)
   • Interactive pointer drag/swipe to turn pages smoothly in real time
   • Silk Slide, Fade, Instant Cut & Continuous Scroll alternatives
   • Typography, theme, brightness dimmer, bookmarks, highlights & notes
   • Full-text in-book search & Web Speech API Read Aloud
   ===================================================================== */

(function (global) {
  'use strict';

  const FONT_MAP = {
    serif: "'Newsreader', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
    classic: "'Cormorant Garamond', 'Palatino Linotype', 'Book Antiqua', Georgia, serif",
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  const TURN_LABELS = {
    flip: 'Smooth Flip',
    slide: 'Silk Slide',
    fade: 'Quiet Fade',
    none: 'Instant Cut',
    scroll: 'Scroll',
  };

  const SPEED_LABELS = {
    200: 'Snappy',
    290: 'Smooth',
    430: 'Gentle',
  };

  class FolioReader {
    constructor({ onClose, onProgressChange, showToast, getPrefs, savePrefs }) {
      this.onClose = onClose;
      this.onProgressChange = onProgressChange;
      this.showToast = showToast;
      this.getPrefs = getPrefs;
      this.savePrefs = savePrefs;

      this.book = null;
      this.chapters = [];
      this.annotations = { bookmarks: [], highlights: [] };

      this.chapterIndex = 0;
      this.chapterBackStack = [];
      this.currentPage = 0;
      this.totalPages = 1;
      this.pagesPerView = 1;
      this.colWidth = 600;
      this.colGap = 64;
      this.pageStride = 664;
      this.isOpen = false;
      this.isAnimating = false;
      this.activeTurnCleanup = null;
      this.chromeHidden = false;
      this.drawerTab = 'toc';
      this.pendingSelection = null;

      // Drag-to-turn state
      this.dragState = null;

      // TTS state
      this.ttsActive = false;
      this.ttsPaused = false;
      this.ttsUtterance = null;

      this._bindDom();
      this._bindEvents();
    }

    _bindDom() {
      const $ = id => document.getElementById(id);
      this.el = {
        overlay: $('readerOverlay'),
        dimLayer: $('readerDimLayer'),
        topbar: $('readerTopbar'),
        bottombar: $('readerBottombar'),
        backBtn: $('readerBackBtn'),
        bookTitle: $('readerBookTitle'),
        chapterSub: $('readerChapterSubtitle'),
        searchBtn: $('readerSearchBtn'),
        ttsBtn: $('readerTtsBtn'),
        bookmarkBtn: $('readerBookmarkBtn'),
        tocBtn: $('readerTocBtn'),
        aaBtn: $('readerAaBtn'),
        fullscreenBtn: $('readerFullscreenBtn'),
        stage: $('readerStage'),
        bookShell: $('readerBookShell'),
        spineShadow: $('readerSpineShadow'),
        viewport: $('readerViewport'),
        track: $('readerPagesTrack'),
        prose: $('readerProse'),
        fxLayer: $('pageTurnFx'),
        runHeadL: $('runningHeaderLeft'),
        runHeadR: $('runningHeaderRight'),
        runFootL: $('runningFooterLeft'),
        runFootR: $('runningFooterRight'),
        prevEdge: $('readerPrevEdge'),
        nextEdge: $('readerNextEdge'),
        scrubberWrap: $('readerScrubberWrap'),
        chapterTicks: $('readerChapterTicks'),
        scrubber: $('readerScrubber'),
        scrubTip: $('readerScrubTooltip'),
        pctLabel: $('readerPctLabel'),
        etaLabel: $('readerEtaLabel'),
        pageCounter: $('readerPageCounter'),
        chPrevBtn: $('readerChapterPrevBtn'),
        chNextBtn: $('readerChapterNextBtn'),
        spreadToggle: $('readerSpreadToggle'),
        spreadLabel: $('readerSpreadLabel'),
        turnModeQuick: $('readerTurnModeQuick'),
        turnModeLabel: $('readerTurnModeLabel'),
        aaPopover: $('readerAaPopover'),
        drawer: $('readerDrawer'),
        drawerClose: $('readerDrawerClose'),
        drawerBody: $('readerDrawerBody'),
        hlToolbar: $('highlightToolbar'),
        hlNoteBtn: $('hlNoteBtn'),
        hlCopyBtn: $('hlCopyBtn'),
        brightnessSlider: $('brightnessSlider'),
        brightnessVal: $('brightnessVal'),
        fontSizeSlider: $('fontSizeSlider'),
        fontSizeVal: $('fontSizeVal'),
        fontDecBtn: $('fontDecBtn'),
        fontIncBtn: $('fontIncBtn'),
        turnSpeedSection: $('turnSpeedSection'),
        turnSpeedVal: $('turnSpeedVal'),
        fpClock: $('fpClock'),
        fpProgress: $('fpProgress'),
        fpPage: $('fpPage'),
        ttsBar: $('ttsBar'),
        ttsPlayPauseBtn: $('ttsPlayPauseBtn'),
        ttsRateSelect: $('ttsRateSelect'),
        ttsStatus: $('ttsStatus'),
        ttsCloseBtn: $('ttsCloseBtn'),
      };
    }

    _prefs() {
      return this.getPrefs().reader;
    }

    _updatePref(patch, relayout = false) {
      const all = this.getPrefs();
      all.reader = { ...all.reader, ...patch };
      this.savePrefs(all);
      const prevRatio = this._chapterRatio();
      this._applyVisualSettings();
      if (relayout && this.isOpen) {
        requestAnimationFrame(() => {
          this._paginate(prevRatio);
          this._updateChromeInfo();
        });
      }
    }

    _bindEvents() {
      this.el.backBtn.addEventListener('click', () => this.close());
      this.el.prevEdge.addEventListener('click', () => this.prevPage());
      this.el.nextEdge.addEventListener('click', () => this.nextPage());
      this.el.chPrevBtn.addEventListener('click', () => this.goToChapter(Math.max(0, this.chapterIndex - 1), 0));
      this.el.chNextBtn.addEventListener('click', () => this.goToChapter(Math.min(this.chapters.length - 1, this.chapterIndex + 1), 0));

      this.el.bookmarkBtn.addEventListener('click', () => this.toggleBookmark());
      this.el.aaBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.el.drawer.classList.remove('open');
        const opening = this.el.aaPopover.hidden;
        this.el.aaPopover.hidden = !opening;
        this.el.aaBtn.classList.toggle('active', opening);
      });

      this.el.tocBtn.addEventListener('click', () => this.openDrawer('toc'));
      this.el.searchBtn.addEventListener('click', () => this.openDrawer('search'));
      this.el.drawerClose.addEventListener('click', () => this.closeDrawer());

      this.el.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());
      this.el.ttsBtn.addEventListener('click', () => this.toggleTts());
      this.el.ttsPlayPauseBtn.addEventListener('click', () => this.toggleTtsPause());
      this.el.ttsCloseBtn.addEventListener('click', () => this.stopTts());
      this.el.ttsRateSelect.addEventListener('change', () => {
        if (this.ttsActive) { this.stopTts(); this.startTts(); }
      });

      // Quick spread toggle
      this.el.spreadToggle.addEventListener('click', () => {
        const order = ['auto', 'single', 'dual'];
        const cur = this._prefs().spread;
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this._updatePref({ spread: next }, true);
        this.showToast(`Page layout: ${next.charAt(0).toUpperCase() + next.slice(1)}`);
      });

      // Quick turn motion cycle
      this.el.turnModeQuick.addEventListener('click', () => {
        const order = ['flip', 'slide', 'fade', 'none', 'scroll'];
        const cur = this._prefs().turnMode;
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this._updatePref({ turnMode: next }, true);
        this.showToast(`Page motion: ${TURN_LABELS[next]}`);
      });

      // Drawer tabs
      document.querySelectorAll('.drawer-tab').forEach(btn => {
        btn.addEventListener('click', () => this.openDrawer(btn.dataset.dtab));
      });

      // Aa Popover Controls
      document.querySelectorAll('[data-rtheme]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ theme: btn.dataset.rtheme }, false));
      });
      document.querySelectorAll('[data-rfont]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ font: btn.dataset.rfont }, true));
      });
      document.querySelectorAll('[data-rline]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ lineHeight: parseFloat(btn.dataset.rline) }, true));
      });
      document.querySelectorAll('[data-rmargin]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ margin: btn.dataset.rmargin }, true));
      });
      document.querySelectorAll('[data-ralign]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ align: btn.dataset.ralign }, true));
      });
      document.querySelectorAll('[data-rspread]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ spread: btn.dataset.rspread }, true));
      });
      document.querySelectorAll('[data-rturn]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ turnMode: btn.dataset.rturn }, true));
      });
      document.querySelectorAll('[data-rspeed]').forEach(btn => {
        btn.addEventListener('click', () => this._updatePref({ turnSpeed: parseInt(btn.dataset.rspeed, 10) }, false));
      });

      this.el.brightnessSlider.addEventListener('input', e => {
        this._updatePref({ brightness: parseInt(e.target.value, 10) }, false);
      });
      this.el.fontSizeSlider.addEventListener('input', e => {
        this._updatePref({ fontSize: parseInt(e.target.value, 10) }, true);
      });
      this.el.fontDecBtn.addEventListener('click', () => {
        const next = Math.max(14, this._prefs().fontSize - 1);
        this._updatePref({ fontSize: next }, true);
      });
      this.el.fontIncBtn.addEventListener('click', () => {
        const next = Math.min(28, this._prefs().fontSize + 1);
        this._updatePref({ fontSize: next }, true);
      });

      // Scrubber interaction
      this.el.scrubber.addEventListener('input', e => {
        const frac = parseInt(e.target.value, 10) / 1000;
        this._showScrubTooltip(frac);
      });
      this.el.scrubber.addEventListener('change', e => {
        const frac = parseInt(e.target.value, 10) / 1000;
        this._hideScrubTooltip();
        this.jumpToBookFraction(frac);
      });
      this.el.scrubber.addEventListener('mouseleave', () => this._hideScrubTooltip());

      // Scroll-mode progress tracking
      this.el.viewport.addEventListener('scroll', () => {
        if (this._prefs().turnMode !== 'scroll' || !this.isOpen) return;
        this._updateChromeInfo();
        this._saveProgressDebounced();
      });

      // Pointer drag/swipe & tap zones on book shell
      this.el.bookShell.addEventListener('pointerdown', e => this._onPointerDown(e));
      window.addEventListener('pointermove', e => this._onPointerMove(e));
      window.addEventListener('pointerup', e => this._onPointerUp(e));

      // Mouse wheel page turning in paginated mode (with smooth throttle)
      let wheelCooldown = 0;
      this.el.stage.addEventListener('wheel', e => {
        if (!this.isOpen || this._prefs().turnMode === 'scroll') return;
        if (this.el.drawer.classList.contains('open') || !this.el.aaPopover.hidden) return;
        const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (Math.abs(delta) < 18) return;
        e.preventDefault();
        const now = performance.now();
        if (now - wheelCooldown < 240) return;
        wheelCooldown = now;
        if (delta > 0) this.nextPage();
        else this.prevPage();
      }, { passive: false });

      // Text selection highlight toolbar
      this.el.prose.addEventListener('mouseup', () => {
        setTimeout(() => this._checkTextSelection(), 20);
      });
      this.el.hlToolbar.querySelectorAll('[data-hl]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          this._commitHighlight(btn.dataset.hl, '');
        });
      });
      this.el.hlNoteBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (!this.pendingSelection) return;
        const note = window.prompt('Add a note for this highlight:', '');
        if (note !== null) this._commitHighlight('amber', note.trim());
      });
      this.el.hlCopyBtn.addEventListener('click', async e => {
        e.stopPropagation();
        if (this.pendingSelection) {
          try { await navigator.clipboard.writeText(this.pendingSelection.text); } catch (_) {}
          this.showToast('Quote copied to clipboard');
          this._hideHighlightToolbar();
        }
      });

      // Close popover when clicking outside inside reader
      this.el.overlay.addEventListener('click', e => {
        if (!this.el.aaPopover.hidden && !this.el.aaPopover.contains(e.target) && !this.el.aaBtn.contains(e.target)) {
          this.el.aaPopover.hidden = true;
          this.el.aaBtn.classList.remove('active');
        }
      });

      // Keyboard shortcuts
      window.addEventListener('keydown', e => this._onKeyDown(e));

      // Responsive re-pagination via ResizeObserver for guaranteed pixel-perfect 2-page spreads
      let resizeTimer = null;
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => {
          if (!this.isOpen || this._prefs().turnMode === 'scroll') return;
          const nw = this.el.viewport.clientWidth;
          if (Math.abs(nw - (this._lastVw || 0)) < 2) return;
          clearTimeout(resizeTimer);
          const ratio = this._chapterRatio();
          resizeTimer = setTimeout(() => {
            this._paginate(ratio);
            this._updateChromeInfo();
          }, 40);
        });
        ro.observe(this.el.viewport);
      }
      window.addEventListener('resize', () => {
        if (!this.isOpen) return;
        clearTimeout(resizeTimer);
        const ratio = this._chapterRatio();
        resizeTimer = setTimeout(() => {
          this._applyVisualSettings();
          this._paginate(ratio);
          this._updateChromeInfo();
        }, 80);
      });
    }

    async open(book, chapters) {
      if (!book || !chapters || !chapters.length) {
        this.showToast('This book has no readable content.');
        return;
      }
      this.book = book;
      this.chapters = chapters;
      this.chapterBackStack = [];
      this.annotations = await global.FolioDB.getAnnotations(book.id);

      this.chapterIndex = Math.max(0, Math.min(chapters.length - 1, book.lastChapter || 0));
      const initialRatio = book.lastPageRatio || 0;

      this.el.bookTitle.textContent = book.title;
      this.el.runHeadL.textContent = book.title;
      this.el.overlay.classList.add('open');
      this.el.overlay.setAttribute('aria-hidden', 'false');
      this.chromeHidden = false;
      this.el.overlay.classList.remove('chrome-hidden');
      this.isOpen = true;

      this._applyVisualSettings();
      this._buildChapterTicks();
      this._renderChapter(this.chapterIndex, initialRatio);
      this._updateChromeInfo();

      // Auto-hide chrome gently after a moment so reader feels calm like Media 365
      document.body.style.overflow = 'hidden';
    }

    close() {
      if (!this.isOpen) return;
      this.chapterBackStack = [];
      this._commitActiveTurn();
      this.stopTts();
      this._saveProgressNow();
      this.isOpen = false;
      this.el.overlay.classList.remove('open');
      this.el.overlay.setAttribute('aria-hidden', 'true');
      this.el.aaPopover.hidden = true;
      this.el.aaBtn.classList.remove('active');
      this.closeDrawer();
      this._hideHighlightToolbar();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      if (this.onClose) this.onClose();
    }

    _applyVisualSettings() {
      const p = this._prefs();
      this.el.overlay.setAttribute('data-rtheme', p.theme);

      // Brightness dimming layer
      const dim = Math.max(0, Math.min(0.65, (100 - p.brightness) / 100));
      this.el.dimLayer.style.opacity = dim.toFixed(2);
      this.el.brightnessSlider.value = p.brightness;
      this.el.brightnessVal.textContent = `${p.brightness}%`;

      // Typography vars
      this.el.prose.style.setProperty('--reader-font-family', FONT_MAP[p.font] || FONT_MAP.serif);
      this.el.prose.style.setProperty('--reader-font-size', `${p.fontSize}px`);
      this.el.prose.style.setProperty('--reader-line-height', String(p.lineHeight));
      this.el.prose.style.setProperty('--reader-text-align', p.align);
      this.el.fontSizeSlider.value = p.fontSize;
      this.el.fontSizeVal.textContent = `${p.fontSize}px`;

      // Scroll vs Paginated mode
      const isScroll = p.turnMode === 'scroll';
      this.el.overlay.classList.toggle('scroll-mode', isScroll);

      // Margins
      this.el.bookShell.classList.remove('margin-narrow', 'margin-balanced', 'margin-wide');
      this.el.bookShell.classList.add(`margin-${p.margin}`);

      // Single vs Dual spread computation
      const wantDual = !isScroll && (
        p.spread === 'dual'
        || (p.spread === 'auto' && window.innerWidth >= 1060)
      );
      this.pagesPerView = wantDual ? 2 : 1;
      this.el.bookShell.classList.toggle('dual-mode', wantDual);
      this.el.bookShell.classList.toggle('single-mode', !wantDual);

      // Update labels & active states inside Aa popover
      this.el.spreadLabel.textContent = p.spread.charAt(0).toUpperCase() + p.spread.slice(1);
      this.el.turnModeLabel.textContent = TURN_LABELS[p.turnMode] || 'Smooth Flip';
      this.el.turnSpeedVal.textContent = SPEED_LABELS[p.turnSpeed] || `${p.turnSpeed}ms`;
      this.el.turnSpeedSection.style.opacity = (p.turnMode === 'none' || p.turnMode === 'scroll') ? '0.4' : '1';

      document.querySelectorAll('[data-rtheme]').forEach(el => el.classList.toggle('active', el.dataset.rtheme === p.theme));
      document.querySelectorAll('[data-rfont]').forEach(el => el.classList.toggle('active', el.dataset.rfont === p.font));
      document.querySelectorAll('[data-rline]').forEach(el => el.classList.toggle('active', Math.abs(parseFloat(el.dataset.rline) - p.lineHeight) < 0.05));
      document.querySelectorAll('[data-rmargin]').forEach(el => el.classList.toggle('active', el.dataset.rmargin === p.margin));
      document.querySelectorAll('[data-ralign]').forEach(el => el.classList.toggle('active', el.dataset.ralign === p.align));
      document.querySelectorAll('[data-rspread]').forEach(el => el.classList.toggle('active', el.dataset.rspread === p.spread));
      document.querySelectorAll('[data-rturn]').forEach(el => el.classList.toggle('active', el.dataset.rturn === p.turnMode));
      document.querySelectorAll('[data-rspeed]').forEach(el => el.classList.toggle('active', parseInt(el.dataset.rspeed, 10) === p.turnSpeed));
    }

    _renderChapter(index, ratio = 0, highlightQuery = '') {
      this._commitActiveTurn();
      this.chapterIndex = index;
      const ch = this.chapters[index];
      if (!ch) return;

      this.el.prose.innerHTML = ch.html;
      this._applySavedHighlights(index);

      if (highlightQuery) {
        this._highlightSearchMatch(highlightQuery);
      }

      // Update header labels
      this.el.chapterSub.textContent = ch.title;
      this.el.runHeadR.textContent = ch.title;

      // Reset transform before measuring
      this.el.track.style.transition = 'none';
      this.el.track.style.transform = 'translate3d(0, 0, 0)';
      this.el.viewport.scrollTop = 0;

      // Force synchronous layout flush so bookShell width is finalized before measuring columns
      void this.el.bookShell.offsetWidth;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this._paginate(ratio);
          if (this._prefs().turnMode === 'scroll' && ratio > 0) {
            this.el.viewport.scrollTop = ratio * Math.max(0, this.el.viewport.scrollHeight - this.el.viewport.clientHeight);
          }
          this._updateChromeInfo();
          this._saveProgressNow();
        });
      });
    }

    _paginate(preserveRatio = 0) {
      if (this._prefs().turnMode === 'scroll') {
        this.totalPages = 1;
        this.currentPage = 0;
        return;
      }

      // Ensure container dimensions are settled before computing column geometry
      void this.el.bookShell.offsetWidth;
      const vw = Math.max(260, Math.floor(this.el.viewport.clientWidth));
      const vh = Math.max(260, Math.floor(this.el.viewport.clientHeight));
      this._lastVw = vw;

      const isDual = this.pagesPerView === 2;
      const gap = isDual ? 84 : 48;

      // Guarantee EXACTLY 2 columns in dual mode: 2 * colWidth + gap == vw
      this.colGap = gap;
      this.colWidth = isDual ? Math.floor((vw - gap) / 2) : vw;
      this.pageStride = isDual ? (this.colWidth * 2 + gap * 2) : (this.colWidth + gap);

      this.el.prose.style.boxSizing = 'border-box';
      this.el.prose.style.setProperty('--reader-col-gap', `${gap}px`);
      this.el.prose.style.columnGap = `${gap}px`;
      this.el.prose.style.columnWidth = `${this.colWidth}px`;
      this.el.prose.style.columnCount = 'auto';
      this.el.prose.style.columnFill = 'auto';
      this.el.prose.style.width = `${isDual ? (this.colWidth * 2 + gap) : this.colWidth}px`;
      this.el.prose.style.height = `${vh}px`;

      // Measure actual scrollWidth created by multi-column layout
      void this.el.prose.offsetWidth;
      const totalScrollW = this.el.prose.scrollWidth;
      const colStep = this.colWidth + gap;
      const totalCols = Math.max(1, Math.round((totalScrollW + gap) / colStep));

      this.totalPages = isDual ? Math.max(1, Math.ceil(totalCols / 2)) : totalCols;
      const clampedRatio = Math.max(0, Math.min(1, preserveRatio));
      this.currentPage = Math.min(this.totalPages - 1, Math.round(clampedRatio * (this.totalPages - 1)));

      this._applyPageOffset(false);
    }

    _applyPageOffset(animate = false) {
      const tx = -this.currentPage * this.pageStride;
      this.el.track.style.transition = animate
        ? `transform ${this._prefs().turnSpeed}ms cubic-bezier(0.22, 1, 0.36, 1)`
        : 'none';
      this.el.track.style.transform = `translate3d(${tx}px, 0, 0)`;
    }

    _commitActiveTurn() {
      if (this.activeTurnCleanup) {
        this.activeTurnCleanup();
        this.activeTurnCleanup = null;
      }
      this.el.fxLayer.innerHTML = '';
      this.isAnimating = false;
    }

    /* -----------------------------------------------------------------
       SMOOTH 60FPS PAGE TURN ENGINE
       ----------------------------------------------------------------- */
    nextPage() {
      if (!this.isOpen || this._prefs().turnMode === 'scroll') return;
      if (this.currentPage < this.totalPages - 1) {
        this._transitionToPage(this.currentPage + 1, 1);
      } else if (this.chapterIndex < this.chapters.length - 1) {
        this._transitionChapter(this.chapterIndex + 1, 0, 1);
      } else {
        this.showToast('You have reached the final page.');
      }
    }

    prevPage() {
      if (!this.isOpen || this._prefs().turnMode === 'scroll') return;
      if (this.currentPage > 0) {
        this._transitionToPage(this.currentPage - 1, -1);
      } else if (this.chapterIndex > 0) {
        this._transitionChapter(this.chapterIndex - 1, 1, -1);
      }
    }

    _createPageSnapshot(pageIdx) {
      const cloneTrack = this.el.track.cloneNode(true);
      cloneTrack.removeAttribute('id');
      const innerProse = cloneTrack.querySelector('#readerProse');
      if (innerProse) innerProse.removeAttribute('id');
      cloneTrack.style.transition = 'none';
      cloneTrack.style.transform = `translate3d(${-pageIdx * this.pageStride}px, 0, 0)`;
      cloneTrack.style.height = '100%';
      cloneTrack.style.width = `${this.el.viewport.clientWidth}px`;
      return cloneTrack;
    }

    _getViewportRectRelativeToShell() {
      const sRect = this.el.bookShell.getBoundingClientRect();
      const vRect = this.el.viewport.getBoundingClientRect();
      return {
        top: vRect.top - sRect.top,
        left: vRect.left - sRect.left,
        width: vRect.width,
        height: vRect.height,
      };
    }

    _transitionToPage(targetPage, dir) {
      // Immediately commit any in-flight animation so rapid page clicks never feel locked!
      this._commitActiveTurn();
      this._hideHighlightToolbar();

      const mode = this._prefs().turnMode;
      const duration = this._prefs().turnSpeed;
      const oldPage = this.currentPage;

      if (mode === 'none') {
        this.currentPage = targetPage;
        this._applyPageOffset(false);
        this._updateChromeInfo();
        this._saveProgressDebounced();
        return;
      }

      if (mode === 'slide') {
        this.currentPage = targetPage;
        this._applyPageOffset(true);
        this._updateChromeInfo();
        this._saveProgressDebounced();
        return;
      }

      if (mode === 'fade') {
        this.el.track.style.transition = `opacity ${Math.round(duration * 0.45)}ms ease`;
        this.el.track.style.opacity = '0.18';
        setTimeout(() => {
          this.currentPage = targetPage;
          this._applyPageOffset(false);
          this.el.track.style.transition = `opacity ${Math.round(duration * 0.65)}ms ease`;
          this.el.track.style.opacity = '1';
          this._updateChromeInfo();
          this._saveProgressDebounced();
        }, Math.round(duration * 0.42));
        return;
      }

      // === DEFAULT: GPU-ACCELERATED SMOOTH 3D PAGE FLIP ===
      const rect = this._getViewportRectRelativeToShell();
      const isDual = this.pagesPerView === 2;
      const oldSnapshot = this._createPageSnapshot(oldPage);

      // Move underlying real view to target page immediately
      this.currentPage = targetPage;
      this._applyPageOffset(false);
      this._updateChromeInfo();
      this._saveProgressDebounced();

      this.isAnimating = true;
      const fx = this.el.fxLayer;
      fx.innerHTML = '';

      // Sheet covers either full single page or the turning half-page in dual spread
      const sheetW = isDual ? Math.floor(rect.width / 2) : rect.width;
      const sheetLeft = isDual
        ? (dir > 0 ? rect.left + sheetW : rect.left)
        : rect.left;

      const sheet = document.createElement('div');
      sheet.className = 'turn-sheet';
      sheet.style.top = `${rect.top}px`;
      sheet.style.height = `${rect.height}px`;
      sheet.style.left = `${sheetLeft}px`;
      sheet.style.width = `${sheetW}px`;
      sheet.style.transformOrigin = isDual
        ? (dir > 0 ? 'left center' : 'right center')
        : (dir > 0 ? 'left center' : 'right center');

      const inner = document.createElement('div');
      inner.className = 'turn-sheet-inner';
      if (isDual && dir > 0) {
        oldSnapshot.style.marginLeft = `${-sheetW}px`;
      }
      inner.appendChild(oldSnapshot);

      const shade = document.createElement('div');
      shade.className = 'turn-sheet-shade';
      shade.style.background = dir > 0
        ? 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.06) 18%, rgba(0,0,0,0.04) 85%, rgba(0,0,0,0.26) 100%)'
        : 'linear-gradient(270deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.06) 18%, rgba(0,0,0,0.04) 85%, rgba(0,0,0,0.26) 100%)';

      sheet.appendChild(inner);
      sheet.appendChild(shade);

      // Soft cast shadow falling onto the revealed page underneath
      const underShadow = document.createElement('div');
      underShadow.className = 'turn-under-shadow';
      underShadow.style.top = `${rect.top}px`;
      underShadow.style.height = `${rect.height}px`;
      underShadow.style.left = `${sheetLeft}px`;
      underShadow.style.width = `${sheetW}px`;
      underShadow.style.background = dir > 0
        ? 'linear-gradient(90deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.08) 45%, transparent 100%)'
        : 'linear-gradient(270deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.08) 45%, transparent 100%)';

      fx.appendChild(underShadow);
      fx.appendChild(sheet);

      // Animate via Web Animations API for rock-solid 60fps smoothness
      const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
      const endAngle = dir > 0 ? -94 : 94;
      const sheetAnim = sheet.animate([
        { transform: 'rotateY(0deg) translateZ(0px)', opacity: 1 },
        { transform: `rotateY(${endAngle * 0.55}deg) translateZ(18px)`, opacity: 0.96, offset: 0.55 },
        { transform: `rotateY(${endAngle}deg) translateZ(0px)`, opacity: 0 },
      ], { duration, easing: ease, fill: 'forwards' });

      const shadowAnim = underShadow.animate([
        { opacity: 0.85 },
        { opacity: 0.35, offset: 0.5 },
        { opacity: 0 },
      ], { duration, easing: ease, fill: 'forwards' });

      const cleanup = () => {
        try { sheetAnim.cancel(); shadowAnim.cancel(); } catch (_) {}
        fx.innerHTML = '';
        this.isAnimating = false;
      };
      this.activeTurnCleanup = cleanup;

      sheetAnim.onfinish = () => {
        if (this.activeTurnCleanup === cleanup) {
          this.activeTurnCleanup = null;
          fx.innerHTML = '';
          this.isAnimating = false;
        }
      };
    }

    _transitionChapter(newIndex, ratio, dir) {
      this._commitActiveTurn();
      const mode = this._prefs().turnMode;
      const dur = this._prefs().turnSpeed;
      if (mode === 'none' || mode === 'scroll') {
        this._renderChapter(newIndex, ratio);
        return;
      }
      this.el.track.style.transition = `opacity ${Math.round(dur * 0.45)}ms ease, transform ${Math.round(dur * 0.45)}ms ease`;
      this.el.track.style.opacity = '0';
      this.el.track.style.transform = `translate3d(${-this.currentPage * this.pageStride - dir * 28}px, 0, 0)`;
      setTimeout(() => {
        this._renderChapter(newIndex, ratio);
        requestAnimationFrame(() => {
          this.el.track.style.transition = `opacity ${Math.round(dur * 0.6)}ms ease`;
          this.el.track.style.opacity = '1';
        });
      }, Math.round(dur * 0.4));
    }

    /* -----------------------------------------------------------------
       INTERACTIVE POINTER DRAG / SWIPE & TAP ZONES
       ----------------------------------------------------------------- */
    _onPointerDown(e) {
      if (!this.isOpen || e.button !== 0) return;
      if (e.target.closest('a, button, input, select, .highlight-toolbar')) return;
      if (this._prefs().turnMode === 'scroll') {
        // Click-to-toggle chrome in scroll mode
        this._startTap = { x: e.clientX, y: e.clientY, t: Date.now() };
        return;
      }
      this.dragState = {
        startX: e.clientX,
        startY: e.clientY,
        dx: 0,
        dy: 0,
        startedAt: Date.now(),
        moved: false,
      };
    }

    _onPointerMove(e) {
      if (!this.dragState || !this.isOpen) return;
      const dx = e.clientX - this.dragState.startX;
      const dy = e.clientY - this.dragState.startY;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        this.dragState.moved = true;
        this.dragState.dx = dx;
        this.dragState.dy = dy;
        // Subtle tactile parallax follow while dragging
        const clamped = Math.max(-72, Math.min(72, dx * 0.25));
        this.el.track.style.transition = 'none';
        this.el.track.style.transform = `translate3d(${-this.currentPage * this.pageStride + clamped}px, 0, 0)`;
      }
    }

    _onPointerUp(e) {
      if (this._startTap && this._prefs().turnMode === 'scroll') {
        const dist = Math.hypot(e.clientX - this._startTap.x, e.clientY - this._startTap.y);
        this._startTap = null;
        if (dist < 6 && !window.getSelection().toString().trim()) {
          this.toggleChrome();
        }
        return;
      }
      if (!this.dragState) return;
      const ds = this.dragState;
      this.dragState = null;

      if (ds.moved) {
        if (ds.dx < -54) this.nextPage();
        else if (ds.dx > 54) this.prevPage();
        else this._applyPageOffset(true);
        return;
      }

      // If user selected text to highlight, don't flip the page!
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;

      // Clean click tap-zones (Media 365 signature: Left=Prev, Center=UI, Right=Next)
      const rect = this.el.bookShell.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.22) this.prevPage();
      else if (relX > 0.78) this.nextPage();
      else this.toggleChrome();
    }

    toggleChrome() {
      this.chromeHidden = !this.chromeHidden;
      this.el.overlay.classList.toggle('chrome-hidden', this.chromeHidden);
      if (this.chromeHidden) {
        this.el.aaPopover.hidden = true;
        this.el.aaBtn.classList.remove('active');
      }
    }

    canGoBackChapter() {
      return this.isOpen && this.chapterBackStack.length > 0;
    }

    backChapter() {
      if (!this.canGoBackChapter()) return false;
      const previous = this.chapterBackStack.pop();
      this._renderChapter(previous.index, previous.ratio);
      this.closeDrawer();
      return true;
    }

    goToChapter(index, ratio = 0, highlightQuery = '') {
      if (index < 0 || index >= this.chapters.length) return;
      if (this.isOpen && index !== this.chapterIndex) {
        this.chapterBackStack.push({
          index: this.chapterIndex,
          ratio: this._chapterRatio(),
        });
      }
      this._renderChapter(index, ratio, highlightQuery);
      this.closeDrawer();
    }

    jumpToBookFraction(frac) {
      const clamped = Math.max(0, Math.min(0.9999, frac));
      const chPos = clamped * this.chapters.length;
      const chIdx = Math.min(this.chapters.length - 1, Math.floor(chPos));
      const chRatio = chPos - chIdx;
      if (chIdx !== this.chapterIndex) {
        this._renderChapter(chIdx, chRatio);
      } else if (this._prefs().turnMode === 'scroll') {
        const maxS = Math.max(0, this.el.viewport.scrollHeight - this.el.viewport.clientHeight);
        this.el.viewport.scrollTop = chRatio * maxS;
      } else {
        const targetPage = Math.min(this.totalPages - 1, Math.round(chRatio * (this.totalPages - 1)));
        this._transitionToPage(targetPage, targetPage >= this.currentPage ? 1 : -1);
      }
    }

    _chapterRatio() {
      if (this._prefs().turnMode === 'scroll') {
        const maxS = this.el.viewport.scrollHeight - this.el.viewport.clientHeight;
        return maxS > 0 ? this.el.viewport.scrollTop / maxS : 0;
      }
      return this.totalPages > 1 ? this.currentPage / (this.totalPages - 1) : 0;
    }

    _overallProgress() {
      if (!this.chapters.length) return 0;
      const chFrac = this._chapterRatio();
      return Math.max(0, Math.min(1, (this.chapterIndex + chFrac) / this.chapters.length));
    }

    _buildChapterTicks() {
      this.el.chapterTicks.innerHTML = '';
      if (this.chapters.length <= 1) return;
      this.chapters.forEach((_, idx) => {
        if (idx === 0) return;
        const tick = document.createElement('span');
        tick.className = 'ch-tick';
        tick.style.left = `${(idx / this.chapters.length) * 100}%`;
        this.el.chapterTicks.appendChild(tick);
      });
    }

    _showScrubTooltip(frac) {
      const chIdx = Math.min(this.chapters.length - 1, Math.floor(frac * this.chapters.length));
      const ch = this.chapters[chIdx];
      this.el.scrubTip.textContent = `${ch ? ch.title : 'Chapter'} · ${Math.round(frac * 100)}%`;
      this.el.scrubTip.style.left = `${Math.max(8, Math.min(92, frac * 100))}%`;
      this.el.scrubTip.hidden = false;
      this.el.scrubber.style.setProperty('--scrub-pct', `${frac * 100}%`);
    }

    _hideScrubTooltip() {
      this.el.scrubTip.hidden = true;
    }

    _updateChromeInfo() {
      const overall = this._overallProgress();
      const pct = Math.round(overall * 100);
      this.el.pctLabel.textContent = `${pct}%`;
      this.el.scrubber.value = Math.round(overall * 1000);
      this.el.scrubber.style.setProperty('--scrub-pct', `${overall * 100}%`);

      const wordsLeft = Math.round((this.book?.wordCount || 0) * (1 - overall));
      this.el.etaLabel.textContent = wordsLeft <= 40 ? 'Finished' : `~${global.FolioIntel.formatReadingTime(wordsLeft)} left`;

      const chPageText = this._prefs().turnMode === 'scroll'
        ? `Ch. ${this.chapterIndex + 1} of ${this.chapters.length}`
        : `Page ${this.currentPage + 1} of ${this.totalPages} · Ch. ${this.chapterIndex + 1}/${this.chapters.length}`;

      this.el.pageCounter.textContent = chPageText;
      this.el.runFootL.textContent = `${pct}% read`;
      this.el.runFootR.textContent = this._prefs().turnMode === 'scroll'
        ? `Ch. ${this.chapterIndex + 1}/${this.chapters.length}`
        : `${this.currentPage + 1} / ${this.totalPages}`;

      if (this.el.fpClock) {
        const now = new Date();
        this.el.fpClock.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        this.el.fpProgress.textContent = `${pct}%`;
        this.el.fpPage.textContent = this._prefs().turnMode === 'scroll'
          ? `Ch. ${this.chapterIndex + 1}/${this.chapters.length}`
          : `${this.currentPage + 1} / ${this.totalPages}`;
      }

      this.el.chPrevBtn.disabled = this.chapterIndex === 0;
      this.el.chNextBtn.disabled = this.chapterIndex >= this.chapters.length - 1;

      // Update bookmark button state
      const curRatio = this._chapterRatio();
      const hasMark = this.annotations.bookmarks.some(
        b => b.chapterIndex === this.chapterIndex && Math.abs((b.pageRatio || 0) - curRatio) < 0.08
      );
      this.el.bookmarkBtn.classList.toggle('bookmarked', hasMark);
    }

    _saveProgressDebounced() {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this._saveProgressNow(), 280);
    }

    _saveProgressNow() {
      if (!this.book) return;
      const overall = this._overallProgress();
      this.book.progress = Number(overall.toFixed(4));
      this.book.lastChapter = this.chapterIndex;
      this.book.lastPageRatio = Number(this._chapterRatio().toFixed(4));
      this.book.lastReadAt = Date.now();
      global.FolioDB.saveBook(this.book);
      if (this.onProgressChange) this.onProgressChange(this.book);
    }

    /* -----------------------------------------------------------------
       BOOKMARKS, HIGHLIGHTS & NOTES
       ----------------------------------------------------------------- */
    async toggleBookmark() {
      const ratio = this._chapterRatio();
      const existingIdx = this.annotations.bookmarks.findIndex(
        b => b.chapterIndex === this.chapterIndex && Math.abs((b.pageRatio || 0) - ratio) < 0.08
      );
      if (existingIdx >= 0) {
        this.annotations.bookmarks.splice(existingIdx, 1);
        this.showToast('Bookmark removed');
      } else {
        const ch = this.chapters[this.chapterIndex];
        const snippet = (ch?.plainText || '').slice(Math.floor(ratio * Math.max(0, (ch?.plainText?.length || 1) - 100))).slice(0, 95).trim();
        this.annotations.bookmarks.unshift({
          id: 'bm-' + Date.now(),
          chapterIndex: this.chapterIndex,
          pageRatio: ratio,
          chapterTitle: ch?.title || `Chapter ${this.chapterIndex + 1}`,
          excerpt: snippet ? `${snippet}…` : 'Saved location',
          createdAt: Date.now(),
        });
        this.showToast('Page bookmarked');
      }
      await global.FolioDB.saveAnnotations(this.book.id, this.annotations);
      this._updateChromeInfo();
      if (this.el.drawer.classList.contains('open') && this.drawerTab === 'bookmarks') {
        this._renderDrawer();
      }
    }

    _checkTextSelection() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        this._hideHighlightToolbar();
        return;
      }
      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 3 || !this.el.prose.contains(sel.anchorNode)) {
        this._hideHighlightToolbar();
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      this.pendingSelection = { text, range: range.cloneRange() };
      this.el.hlToolbar.style.left = `${Math.max(110, Math.min(window.innerWidth - 110, rect.left + rect.width / 2))}px`;
      this.el.hlToolbar.style.top = `${Math.max(72, rect.top - 10)}px`;
      this.el.hlToolbar.hidden = false;
    }

    _hideHighlightToolbar() {
      this.el.hlToolbar.hidden = true;
      this.pendingSelection = null;
    }

    async _commitHighlight(color, note) {
      if (!this.pendingSelection) return;
      const text = this.pendingSelection.text;
      this.annotations.highlights.unshift({
        id: 'hl-' + Date.now(),
        chapterIndex: this.chapterIndex,
        text,
        color,
        note: note || '',
        createdAt: Date.now(),
      });
      await global.FolioDB.saveAnnotations(this.book.id, this.annotations);
      this._applySavedHighlights(this.chapterIndex);
      window.getSelection().removeAllRanges();
      this._hideHighlightToolbar();
      this.showToast(note ? 'Highlight & note saved' : 'Passage highlighted');
      if (this.el.drawer.classList.contains('open') && this.drawerTab === 'highlights') {
        this._renderDrawer();
      }
    }

    _applySavedHighlights(chapterIdx) {
      // Remove existing marks before re-applying
      const marks = this.annotations.highlights.filter(h => h.chapterIndex === chapterIdx);
      if (!marks.length) return;
      const paragraphs = Array.from(this.el.prose.querySelectorAll('p, blockquote'));
      for (const hl of marks) {
        const needle = hl.text.slice(0, 64);
        for (const p of paragraphs) {
          if (p.innerHTML.includes('folio-hl') && p.textContent.includes(needle)) continue;
          const idx = p.textContent.indexOf(needle);
          if (idx >= 0) {
            const safeNeedle = hl.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const replaced = p.innerHTML.replace(new RegExp(safeNeedle), m => `<mark class="folio-hl" data-hl-color="${hl.color}">${m}</mark>`);
            if (replaced !== p.innerHTML) {
              p.innerHTML = replaced;
              break;
            }
          }
        }
      }
    }

    _highlightSearchMatch(query) {
      const q = String(query || '').trim();
      if (!q) return;
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(${safe})`, 'i');
      const blocks = Array.from(this.el.prose.querySelectorAll('p, blockquote, h1, h2, h3'));
      for (const b of blocks) {
        if (regex.test(b.textContent)) {
          b.innerHTML = b.innerHTML.replace(regex, '<mark class="search-flash">$1</mark>');
          const mark = b.querySelector('.search-flash');
          if (mark && this._prefs().turnMode === 'scroll') {
            mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          break;
        }
      }
    }

    /* -----------------------------------------------------------------
       BOOK DRAWER: TOC, BOOKMARKS, HIGHLIGHTS, IN-BOOK SEARCH
       ----------------------------------------------------------------- */
    openDrawer(tab = 'toc') {
      this.el.aaPopover.hidden = true;
      this.el.aaBtn.classList.remove('active');
      this.drawerTab = tab;
      this.el.drawer.classList.add('open');
      this.el.drawer.setAttribute('aria-hidden', 'false');
      document.querySelectorAll('.drawer-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === tab));
      this._renderDrawer();
    }

    closeDrawer() {
      this.el.drawer.classList.remove('open');
      this.el.drawer.setAttribute('aria-hidden', 'true');
    }

    _renderDrawer() {
      const body = this.el.drawerBody;
      body.innerHTML = '';

      if (this.drawerTab === 'toc') {
        this.chapters.forEach((ch, idx) => {
          const btn = document.createElement('button');
          btn.className = 'toc-item' + (idx === this.chapterIndex ? ' active' : '');
          btn.innerHTML = `
            <span>${idx + 1}. ${escapeHtml(ch.title)}</span>
            <span class="toc-item-meta">${global.FolioIntel.formatReadingTime(ch.wordCount)}</span>
          `;
          btn.addEventListener('click', () => this.goToChapter(idx, 0));
          body.appendChild(btn);
        });
        return;
      }

      if (this.drawerTab === 'bookmarks') {
        if (!this.annotations.bookmarks.length) {
          body.innerHTML = '<div class="drawer-empty">No bookmarks yet.<br/>Press <strong>B</strong> or tap the ribbon icon to save a page.</div>';
          return;
        }
        this.annotations.bookmarks.forEach((bm, i) => {
          const card = document.createElement('div');
          card.className = 'annot-card';
          card.innerHTML = `
            <div class="annot-quote">${escapeHtml(bm.excerpt)}</div>
            <div class="annot-foot">
              <span>${escapeHtml(bm.chapterTitle)} · ${Math.round((bm.pageRatio || 0) * 100)}%</span>
              <button class="annot-del" data-del-bm="${i}">Remove</button>
            </div>
          `;
          card.addEventListener('click', e => {
            if (e.target.closest('.annot-del')) {
              this.annotations.bookmarks.splice(i, 1);
              global.FolioDB.saveAnnotations(this.book.id, this.annotations);
              this._updateChromeInfo();
              this._renderDrawer();
              return;
            }
            this.goToChapter(bm.chapterIndex, bm.pageRatio || 0);
          });
          body.appendChild(card);
        });
        return;
      }

      if (this.drawerTab === 'highlights') {
        if (!this.annotations.highlights.length) {
          body.innerHTML = '<div class="drawer-empty">No highlights or notes yet.<br/>Select any text while reading to highlight or jot a thought.</div>';
          return;
        }
        const colorMap = { amber: '#d4a564', sage: '#6fb284', cobalt: '#6797e0', rose: '#db7484' };
        this.annotations.highlights.forEach((hl, i) => {
          const card = document.createElement('div');
          card.className = 'annot-card';
          card.innerHTML = `
            <div class="annot-quote" style="border-left-color:${colorMap[hl.color] || '#d4a564'}">${escapeHtml(hl.text)}</div>
            ${hl.note ? `<div class="annot-note">${escapeHtml(hl.note)}</div>` : ''}
            <div class="annot-foot">
              <span>Chapter ${hl.chapterIndex + 1}</span>
              <button class="annot-del">Remove</button>
            </div>
          `;
          card.addEventListener('click', e => {
            if (e.target.closest('.annot-del')) {
              this.annotations.highlights.splice(i, 1);
              global.FolioDB.saveAnnotations(this.book.id, this.annotations);
              this._renderChapter(this.chapterIndex, this._chapterRatio());
              this._renderDrawer();
              return;
            }
            this.goToChapter(hl.chapterIndex, 0, hl.text.slice(0, 32));
          });
          body.appendChild(card);
        });
        return;
      }

      if (this.drawerTab === 'search') {
        const input = document.createElement('input');
        input.className = 'drawer-search-input';
        input.placeholder = 'Search words or phrases in this book…';
        input.autofocus = true;
        const results = document.createElement('div');
        body.appendChild(input);
        body.appendChild(results);

        const runSearch = () => {
          const q = input.value.trim().toLowerCase();
          results.innerHTML = '';
          if (q.length < 2) {
            results.innerHTML = '<div class="drawer-empty">Type at least 2 characters to search.</div>';
            return;
          }
          let matches = 0;
          this.chapters.forEach((ch, idx) => {
            const lower = ch.plainText.toLowerCase();
            let pos = 0;
            while (matches < 40) {
              const found = lower.indexOf(q, pos);
              if (found < 0) break;
              matches++;
              const start = Math.max(0, found - 40);
              const end = Math.min(ch.plainText.length, found + q.length + 70);
              const snippet = ch.plainText.slice(start, end);
              const ratio = found / Math.max(1, ch.plainText.length);

              const card = document.createElement('div');
              card.className = 'annot-card';
              card.innerHTML = `
                <div class="annot-quote">…${escapeHtml(snippet)}…</div>
                <div class="annot-foot"><span>${escapeHtml(ch.title)}</span><span>${Math.round(ratio * 100)}%</span></div>
              `;
              card.addEventListener('click', () => this.goToChapter(idx, ratio, q));
              results.appendChild(card);
              pos = found + q.length + 20;
            }
          });
          if (!matches) {
            results.innerHTML = '<div class="drawer-empty">No passages match your search.</div>';
          }
        };

        input.addEventListener('input', runSearch);
        runSearch();
        setTimeout(() => input.focus(), 50);
      }
    }

    /* -----------------------------------------------------------------
       READ ALOUD (WEB SPEECH API)
       ----------------------------------------------------------------- */
    toggleTts() {
      if (this.ttsActive) this.stopTts();
      else this.startTts();
    }

    startTts() {
      if (!('speechSynthesis' in global)) {
        this.showToast('Read Aloud is not supported in this browser.');
        return;
      }
      const ch = this.chapters[this.chapterIndex];
      if (!ch) return;
      this.stopTts();
      const utt = new SpeechSynthesisUtterance(ch.plainText);
      utt.rate = parseFloat(this.el.ttsRateSelect.value) || 1;
      utt.onend = () => {
        if (this.ttsActive && this.chapterIndex < this.chapters.length - 1) {
          this.goToChapter(this.chapterIndex + 1, 0);
          setTimeout(() => this.startTts(), 350);
        } else {
          this.stopTts();
        }
      };
      this.ttsUtterance = utt;
      this.ttsActive = true;
      this.ttsPaused = false;
      this.el.ttsBar.hidden = false;
      this.el.ttsBtn.classList.add('active');
      this.el.ttsPlayPauseBtn.textContent = 'Pause';
      this.el.ttsStatus.textContent = `Reading: ${ch.title}`;
      speechSynthesis.speak(utt);
    }

    toggleTtsPause() {
      if (!this.ttsActive) return;
      if (this.ttsPaused) {
        speechSynthesis.resume();
        this.ttsPaused = false;
        this.el.ttsPlayPauseBtn.textContent = 'Pause';
      } else {
        speechSynthesis.pause();
        this.ttsPaused = true;
        this.el.ttsPlayPauseBtn.textContent = 'Resume';
      }
    }

    stopTts() {
      if ('speechSynthesis' in global) {
        try { speechSynthesis.cancel(); } catch (_) {}
      }
      this.ttsActive = false;
      this.ttsPaused = false;
      this.el.ttsBar.hidden = true;
      this.el.ttsBtn.classList.remove('active');
    }

    toggleFullscreen() {
      if (!document.fullscreenElement) {
        this.el.overlay.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }

    _onKeyDown(e) {
      if (!this.isOpen) return;
      const inInput = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
      if (e.key === 'Escape') {
        if (!this.el.aaPopover.hidden) {
          this.el.aaPopover.hidden = true;
          this.el.aaBtn.classList.remove('active');
        } else if (this.el.drawer.classList.contains('open')) {
          this.closeDrawer();
        } else {
          this.close();
        }
        return;
      }
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        this.openDrawer('search');
        return;
      }
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          e.preventDefault();
          this.nextPage();
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          this.prevPage();
          break;
        case 'b':
        case 'B':
          this.toggleBookmark();
          break;
        case 't':
        case 'T':
          this.el.drawer.classList.contains('open') ? this.closeDrawer() : this.openDrawer('toc');
          break;
        case 'f':
        case 'F':
          this.toggleFullscreen();
          break;
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  global.FolioReader = FolioReader;
})(window);
