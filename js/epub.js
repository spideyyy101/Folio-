/* =====================================================================
   FOLIO — EPUB 2 & EPUB 3 Parser
   Extracts metadata, series info, cover art, TOC, chapters, & inline images
   ===================================================================== */

(function (global) {
  'use strict';

  const domParser = new DOMParser();

  function resolvePath(baseDir, relative) {
    if (!relative) return '';
    if (/^(data:|https?:|mailto:|#)/i.test(relative)) return relative;
    const cleanRel = relative.split('#')[0].split('?')[0];
    const parts = (baseDir ? baseDir.split('/') : []).filter(Boolean);
    for (const seg of cleanRel.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return parts.join('/');
  }

  function dirOf(path) {
    const idx = String(path || '').lastIndexOf('/');
    return idx >= 0 ? path.slice(0, idx) : '';
  }

  function guessMime(path) {
    const ext = String(path || '').split('.').pop().toLowerCase();
    const map = {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
      avif: 'image/avif',
    };
    return map[ext] || 'image/jpeg';
  }

  function bytesToDataUrl(bytes, mime) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return `data:${mime};base64,${btoa(binary)}`;
  }

  function firstText(doc, selectors) {
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return '';
  }

  function parseXml(str) {
    const cleaned = String(str || '').replace(/^\uFEFF/, '');
    return domParser.parseFromString(cleaned, 'application/xml');
  }

  function parseHtml(str) {
    const cleaned = String(str || '').replace(/^\uFEFF/, '');
    return domParser.parseFromString(cleaned, 'text/html');
  }

  function extractTocFromNcx(xmlDoc, ncxDir) {
    const items = [];
    const navPoints = Array.from(xmlDoc.getElementsByTagName('navPoint'));
    for (const np of navPoints) {
      const labelEl = np.getElementsByTagName('text')[0];
      const contentEl = np.getElementsByTagName('content')[0];
      const title = labelEl ? labelEl.textContent.trim() : '';
      const src = contentEl ? contentEl.getAttribute('src') : '';
      if (title && src) {
        items.push({ title, href: resolvePath(ncxDir, src) });
      }
    }
    return items;
  }

  function extractTocFromNav(htmlDoc, navDir) {
    const nav = htmlDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav#toc, nav');
    if (!nav) return [];
    const links = Array.from(nav.querySelectorAll('a[href]'));
    return links.map(a => ({
      title: a.textContent.replace(/\s+/g, ' ').trim(),
      href: resolvePath(navDir, a.getAttribute('href')),
    })).filter(it => it.title && it.href);
  }

  function sanitizeChapterBody(bodyEl, chapterDir, imageCache, archive) {
    // Strip dangerous/unwanted elements
    bodyEl.querySelectorAll('script, style, iframe, object, embed, form, input, button, link, meta').forEach(n => n.remove());

    // Strip inline event handlers & restrictive fixed styles that break reader theming
    const allEls = bodyEl.querySelectorAll('*');
    for (const el of allEls) {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) el.removeAttribute(attr.name);
        if (name === 'color' || name === 'bgcolor' || name === 'face' || name === 'size') {
          el.removeAttribute(attr.name);
        }
        if (name === 'style') {
          // Keep gentle text alignment/italic hints while stripping hardcoded black/white colors & font sizes
          el.removeAttribute('style');
        }
      }
    }

    // Remove empty wrapper anchors or convert broken internal links
    bodyEl.querySelectorAll('a').forEach(a => {
      const href = a.getAttribute('href') || '';
      if (!/^https?:\/\//i.test(href)) {
        a.removeAttribute('href');
      } else {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });

    // Collect image paths to hydrate later
    const imgs = Array.from(bodyEl.querySelectorAll('img'));
    const imgTasks = imgs.map(async img => {
      const src = img.getAttribute('src') || '';
      if (!src || /^data:/i.test(src)) return;
      const fullPath = resolvePath(chapterDir, src);
      if (imageCache.has(fullPath)) {
        img.setAttribute('src', imageCache.get(fullPath));
        return;
      }
      const entry = archive.getEntry(fullPath);
      if (!entry) {
        img.remove();
        return;
      }
      // Skip excessively huge embedded images (>4MB) to keep IndexedDB nimble
      if (entry.uncompressedSize > 4 * 1024 * 1024) {
        img.remove();
        return;
      }
      const bytes = await archive.readBytes(fullPath);
      if (!bytes) { img.remove(); return; }
      const url = bytesToDataUrl(bytes, guessMime(fullPath));
      imageCache.set(fullPath, url);
      img.setAttribute('src', url);
    });

    return {
      html: () => bodyEl.innerHTML.trim(),
      imgTasks,
    };
  }

  function countWords(text) {
    const cleaned = String(text || '').trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).length;
  }

  async function parseEpubFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const archive = global.FolioZip.open(arrayBuffer);

    // 1. Locate OPF package document
    const containerXml = await archive.readText('META-INF/container.xml');
    let opfPath = '';
    if (containerXml) {
      const containerDoc = parseXml(containerXml);
      const rootfile = containerDoc.getElementsByTagName('rootfile')[0];
      if (rootfile) opfPath = rootfile.getAttribute('full-path') || '';
    }
    if (!opfPath) {
      opfPath = archive.listNames().find(n => /\.opf$/i.test(n)) || '';
    }
    if (!opfPath) {
      throw new Error('Could not find an OPF package file inside this EPUB.');
    }

    const opfText = await archive.readText(opfPath);
    if (!opfText) throw new Error('Unable to read EPUB metadata package.');
    const opfDoc = parseXml(opfText);
    const opfDir = dirOf(opfPath);

    // 2. Parse metadata
    const titleEl = opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
    const rawTitle = titleEl ? titleEl.textContent.trim() : file.name.replace(/\.epub$/i, '');

    const creatorEls = Array.from(opfDoc.getElementsByTagNameNS('*', 'creator'));
    const rawAuthor = creatorEls.length > 0
      ? creatorEls.map(c => c.textContent.trim()).filter(Boolean).join(', ')
      : '';
    const author = creatorEls.length > 1
      ? creatorEls.map(c => global.FolioIntel.normalizeAuthor(c.textContent)).join(', ')
      : global.FolioIntel.normalizeAuthor(rawAuthor);

    const descEl = opfDoc.getElementsByTagNameNS('*', 'description')[0];
    const description = descEl ? descEl.textContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';

    const pubEl = opfDoc.getElementsByTagNameNS('*', 'publisher')[0];
    const publisher = pubEl ? pubEl.textContent.trim() : '';

    const langEl = opfDoc.getElementsByTagNameNS('*', 'language')[0];
    const language = langEl ? langEl.textContent.trim() : 'en';

    const dateEl = opfDoc.getElementsByTagNameNS('*', 'date')[0];
    const yearMatch = dateEl ? dateEl.textContent.match(/\d{4}/) : null;
    const year = yearMatch ? parseInt(yearMatch[0], 10) : null;

    // 3. Detect series from EPUB3 & Calibre metadata
    let metaSeries = '';
    let metaSeriesIndex = null;
    let coverIdFromMeta = '';

    const metaEls = Array.from(opfDoc.getElementsByTagName('meta'));
    for (const m of metaEls) {
      const name = (m.getAttribute('name') || '').toLowerCase();
      const prop = (m.getAttribute('property') || '').toLowerCase();
      const content = m.getAttribute('content') || m.textContent.trim();

      if (name === 'calibre:series' && content) metaSeries = content;
      if (name === 'calibre:series_index' && content) metaSeriesIndex = content;
      if (name === 'cover' && content) coverIdFromMeta = content;
      if (prop === 'belongs-to-collection' && content && !metaSeries) metaSeries = content;
      if (prop === 'group-position' && content && !metaSeriesIndex) metaSeriesIndex = content;
    }

    const { series, seriesIndex } = global.FolioIntel.detectSeries({
      metaSeries,
      metaSeriesIndex,
      title: rawTitle,
      filename: file.name,
    });

    // 4. Parse manifest
    const manifest = new Map();
    const itemEls = Array.from(opfDoc.getElementsByTagName('item'));
    let navHref = '';
    let ncxHref = '';
    let coverHref = '';

    for (const item of itemEls) {
      const id = item.getAttribute('id') || '';
      const href = item.getAttribute('href') || '';
      const mediaType = item.getAttribute('media-type') || '';
      const props = (item.getAttribute('properties') || '').toLowerCase();
      const fullPath = resolvePath(opfDir, href);

      manifest.set(id, { id, href, fullPath, mediaType, props });

      if (props.includes('nav')) navHref = fullPath;
      if (mediaType === 'application/x-dtbncx+xml') ncxHref = fullPath;
      if (props.includes('cover-image')) coverHref = fullPath;
      if (!coverHref && coverIdFromMeta && id === coverIdFromMeta) coverHref = fullPath;
    }

    // Cover fallback heuristic: search manifest images with "cover" in id or path
    if (!coverHref) {
      for (const item of manifest.values()) {
        if (item.mediaType.startsWith('image/') && /cover/i.test(item.id + ' ' + item.href)) {
          coverHref = item.fullPath;
          break;
        }
      }
    }
    if (!coverHref && coverIdFromMeta) {
      // Sometimes cover meta points to an HTML page containing an image
      const cItem = manifest.get(coverIdFromMeta);
      if (cItem && cItem.mediaType.includes('html')) {
        const coverHtml = await archive.readText(cItem.fullPath);
        if (coverHtml) {
          const doc = parseHtml(coverHtml);
          const img = doc.querySelector('img, image');
          const src = img ? (img.getAttribute('src') || img.getAttribute('xlink:href')) : '';
          if (src) coverHref = resolvePath(dirOf(cItem.fullPath), src);
        }
      }
    }

    // 5. Extract Cover Data URL & Run Automatic Color Intelligence
    let coverUrl = '';
    let colorData = null;
    if (coverHref) {
      const entry = archive.getEntry(coverHref);
      if (entry && entry.uncompressedSize <= 6 * 1024 * 1024) {
        const bytes = await archive.readBytes(coverHref);
        if (bytes) {
          coverUrl = bytesToDataUrl(bytes, guessMime(coverHref));
          colorData = await global.FolioIntel.extractDominantColor(coverUrl);
        }
      }
    }

    if (!colorData) {
      // Deterministic tasteful palette fallback if EPUB has no cover image
      const palette = [
        { hex: '#325ca8', rgb: '50, 92, 168', family: 'cobalt', hue: 218 },
        { hex: '#2d7a58', rgb: '45, 122, 88', family: 'emerald', hue: 153 },
        { hex: '#b83c42', rgb: '184, 60, 66', family: 'crimson', hue: 357 },
        { hex: '#c97434', rgb: '201, 116, 52', family: 'amber', hue: 26 },
        { hex: '#6b4799', rgb: '107, 71, 153', family: 'violet', hue: 266 },
        { hex: '#26787e', rgb: '38, 120, 126', family: 'teal', hue: 184 },
      ];
      let hash = 0;
      for (const ch of rawTitle) hash = ((hash << 5) - hash + ch.charCodeAt(0)) | 0;
      colorData = palette[Math.abs(hash) % palette.length];
      if (!coverUrl) {
        coverUrl = global.FolioIntel.generateFallbackCover(rawTitle, author, colorData.hex);
      }
    }

    // 6. Parse Table of Contents
    let tocEntries = [];
    if (navHref) {
      const navText = await archive.readText(navHref);
      if (navText) tocEntries = extractTocFromNav(parseHtml(navText), dirOf(navHref));
    }
    if (tocEntries.length === 0 && ncxHref) {
      const ncxText = await archive.readText(ncxHref);
      if (ncxText) tocEntries = extractTocFromNcx(parseXml(ncxText), dirOf(ncxHref));
    }

    const tocTitleByPath = new Map();
    for (const item of tocEntries) {
      const key = item.href.toLowerCase();
      if (!tocTitleByPath.has(key)) tocTitleByPath.set(key, item.title);
    }

    // 7. Parse Spine Chapters
    const spineEl = opfDoc.getElementsByTagName('spine')[0];
    const itemrefs = spineEl ? Array.from(spineEl.getElementsByTagName('itemref')) : [];
    const imageCache = new Map();
    const chapters = [];
    let totalWords = 0;

    for (let i = 0; i < itemrefs.length; i++) {
      const idref = itemrefs[i].getAttribute('idref');
      const mItem = manifest.get(idref);
      if (!mItem || !/html|xml/i.test(mItem.mediaType)) continue;

      const rawHtml = await archive.readText(mItem.fullPath);
      if (!rawHtml) continue;
      const doc = parseHtml(rawHtml);
      const body = doc.body;
      if (!body) continue;

      const sanitized = sanitizeChapterBody(body, dirOf(mItem.fullPath), imageCache, archive);
      await Promise.all(sanitized.imgTasks);
      const html = sanitized.html();
      const plainText = body.textContent.replace(/\s+/g, ' ').trim();
      const wc = countWords(plainText);

      // Skip totally blank cover/spacer pages unless it contains an image
      if (wc < 4 && !/<img/i.test(html)) continue;

      const headingEl = body.querySelector('h1, h2, h3');
      const guessedTitle = tocTitleByPath.get(mItem.fullPath.toLowerCase())
        || (headingEl ? headingEl.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '')
        || (chapters.length === 0 ? 'Opening' : `Chapter ${chapters.length + 1}`);

      chapters.push({
        id: `ch-${chapters.length}`,
        index: chapters.length,
        title: guessedTitle,
        html,
        plainText,
        wordCount: wc,
      });
      totalWords += wc;
    }

    if (chapters.length === 0) {
      throw new Error('No readable chapters were found inside this EPUB file.');
    }

    const id = 'book-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const bookMeta = {
      id,
      title: rawTitle,
      author,
      series,
      seriesIndex,
      description: description || `Imported EPUB (${chapters.length} chapters, ~${global.FolioIntel.formatReadingTime(totalWords)} read).`,
      publisher,
      year,
      language,
      coverUrl,
      colorHex: colorData.hex,
      colorRgb: colorData.rgb,
      colorFamily: colorData.family,
      colorHue: colorData.hue,
      wordCount: totalWords,
      chapterCount: chapters.length,
      progress: 0,
      lastChapter: 0,
      lastPageRatio: 0,
      addedAt: Date.now(),
      lastReadAt: null,
      folderIds: [],
      isSample: false,
      fileName: file.name,
    };

    return { book: bookMeta, chapters };
  }

  global.FolioEpub = {
    parseEpubFile,
  };
})(window);
