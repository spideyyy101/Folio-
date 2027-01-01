/* =====================================================================
   FOLIO — Intelligent Organization Engine
   Auto-detects Series, Normalizes Authors, Extracts & Clusters Cover Colors
   ===================================================================== */

(function (global) {
  'use strict';

  const COLOR_FAMILIES = [
    { id: 'crimson',  name: 'Crimson',  swatch: '#b83c42', order: 0 },
    { id: 'amber',    name: 'Amber',    swatch: '#c97434', order: 1 },
    { id: 'gold',     name: 'Gold',     swatch: '#c9a246', order: 2 },
    { id: 'emerald',  name: 'Emerald',  swatch: '#2d7a58', order: 3 },
    { id: 'teal',     name: 'Teal',     swatch: '#26787e', order: 4 },
    { id: 'cobalt',   name: 'Cobalt',   swatch: '#325ca8', order: 5 },
    { id: 'violet',   name: 'Violet',   swatch: '#6b4799', order: 6 },
    { id: 'rose',     name: 'Rose',     swatch: '#b85a7a', order: 7 },
    { id: 'ivory',    name: 'Ivory',    swatch: '#dfd6c5', order: 8 },
    { id: 'slate',    name: 'Slate',    swatch: '#64707d', order: 9 },
    { id: 'obsidian', name: 'Obsidian', swatch: '#2a2b30', order: 10 },
  ];

  const WORD_NUMBERS = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
  };

  function parseIndexToken(token) {
    if (!token) return null;
    const cleaned = String(token).trim().toLowerCase();
    const num = parseFloat(cleaned);
    if (!Number.isNaN(num) && Number.isFinite(num)) return num;
    return WORD_NUMBERS[cleaned] || null;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return { h: h * 360, s, l };
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
    if (!m) return { r: 100, g: 100, b: 110 };
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  }

  function classifyColor(r, g, b) {
    const { h, s, l } = rgbToHsl(r, g, b);
    // Low saturation covers -> neutrals (Ivory / Slate / Obsidian)
    if (l <= 0.145 || (s < 0.2 && l < 0.23)) {
      return { family: 'obsidian', hue: h, sat: s, light: l };
    }
    if (l >= 0.80 || (s < 0.22 && l >= 0.67)) {
      return { family: 'ivory', hue: h, sat: s, light: l };
    }
    if (s < 0.16) {
      return { family: 'slate', hue: h, sat: s, light: l };
    }

    // Chromatic classification tuned for book covers
    let family = 'cobalt';
    if (h >= 346 || h < 14) family = 'crimson';
    else if (h >= 14 && h < 38) family = 'amber';
    else if (h >= 38 && h < 66) family = 'gold';
    else if (h >= 66 && h < 158) family = 'emerald';
    else if (h >= 158 && h < 196) family = 'teal';
    else if (h >= 196 && h < 252) family = 'cobalt';
    else if (h >= 252 && h < 306) family = 'violet';
    else family = 'rose';

    return { family, hue: h, sat: s, light: l };
  }

  function getFamilyMeta(id) {
    return COLOR_FAMILIES.find(f => f.id === id) || COLOR_FAMILIES[COLOR_FAMILIES.length - 2];
  }

  /**
   * Analyzes an image URL / data URL on an offscreen canvas.
   * Returns { hex, rgb: "r, g, b", family, hue, sat, light } or null if tainted/unavailable.
   */
  async function extractDominantColor(imageSrc) {
    if (!imageSrc) return null;
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        if (/^https?:\/\//i.test(imageSrc)) el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imageSrc;
      });

      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      // Bin quantized colors with perceptual saturation weighting so rich cover hues stand out
      const bins = new Map();
      let totalLum = 0;
      let totalPixels = 0;
      let neutralDark = 0;
      let neutralLight = 0;

      for (let y = 2; y < size - 2; y++) {
        for (let x = 2; x < size - 2; x++) {
          const i = (y * size + x) * 4;
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const { h, s, l } = rgbToHsl(r, g, b);
          totalPixels++;
          totalLum += l;
          if (l < 0.22) neutralDark++;
          if (l > 0.72) neutralLight++;

          const kr = Math.round(r / 20) * 20;
          const kg = Math.round(g / 20) * 20;
          const kb = Math.round(b / 20) * 20;
          const key = `${kr},${kg},${kb}`;

          // Boost saturated midtones, dampen muddy blacks & blown whites slightly
          const satWeight = s > 0.22 ? 1 + s * 2.6 : 0.45;
          const midWeight = 1 - Math.abs(l - 0.48) * 0.85;
          const weight = Math.max(0.15, satWeight * Math.max(0.25, midWeight));

          const prev = bins.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0, weight: 0 };
          prev.rSum += r * weight;
          prev.gSum += g * weight;
          prev.bSum += b * weight;
          prev.count += 1;
          prev.weight += weight;
          bins.set(key, prev);
        }
      }

      if (!totalPixels || !bins.size) return null;

      // Pick dominant weighted cluster
      let best = null;
      for (const entry of bins.values()) {
        if (!best || entry.weight > best.weight) best = entry;
      }

      const r = best.rSum / best.weight;
      const g = best.gSum / best.weight;
      const b = best.bSum / best.weight;

      let { family, hue, sat, light } = classifyColor(r, g, b);
      const avgLum = totalLum / totalPixels;

      // If cover is overwhelmingly minimalist dark or alabaster light, preserve that authentic mood
      if (neutralDark / totalPixels > 0.72 && sat < 0.42 && avgLum < 0.23) {
        family = 'obsidian';
      } else if (neutralLight / totalPixels > 0.62 && avgLum > 0.68 && sat < 0.34) {
        family = 'ivory';
      }

      const hex = rgbToHex(r, g, b);
      return {
        hex,
        rgb: `${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`,
        family,
        hue: Math.round(hue),
        sat: Number(sat.toFixed(2)),
        light: Number(light.toFixed(2)),
      };
    } catch (_) {
      return null;
    }
  }

  /**
   * Normalizes author names: "Tolkien, J.R.R." -> "J.R.R. Tolkien"
   */
  function normalizeAuthor(raw) {
    if (!raw) return 'Unknown Author';
    let s = String(raw).replace(/\s+/g, ' ').trim();
    if (!s) return 'Unknown Author';
    // Strip trailing roles like "(Author)" or "[editor]"
    s = s.replace(/\s*[\(\[](author|writer|editor|translator|illustrator)[\)\]]\s*$/i, '').trim();
    // Flip single "Last, First" pattern (avoid flipping "Jr." or multiple commas)
    const parts = s.split(',');
    if (parts.length === 2) {
      const last = parts[0].trim();
      const first = parts[1].trim();
      if (first && last && !/^(jr|sr|ii|iii|iv|phd|md)\.?$/i.test(first)) {
        s = `${first} ${last}`;
      }
    }
    return s;
  }

  /**
   * Detects series name & reading order index from metadata, title, or filename.
   */
  function detectSeries({ metaSeries, metaSeriesIndex, title, filename }) {
    if (metaSeries && String(metaSeries).trim()) {
      return {
        series: String(metaSeries).trim(),
        seriesIndex: parseIndexToken(metaSeriesIndex) ?? null,
      };
    }

    const candidates = [title || '', (filename || '').replace(/\.epub$/i, '').replace(/[_]+/g, ' ')];

    const patterns = [
      // "Series Name (Book 2)" or "Title (The Expanse #3)"
      /^(.*?)\s*[\(\[]([^)\]]+?)\s*(?:,?\s*(?:book|vol\.?|volume|part|#|no\.?)\s*)(\d+(?:\.\d+)?|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)[\)\]]$/i,
      // "Series Name - Book 2 - Title"
      /^(.+?)\s*[-–—:]\s*(?:book|vol\.?|volume|part|#)\s*(\d+(?:\.\d+)?|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:[-–—:]\s*(.+))?$/i,
      // "Title, Book 2" or "Title #3"
      /^(.+?)\s*,\s*(?:book|vol\.?|volume|part|#)\s*(\d+(?:\.\d+)?|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten)$/i,
      // "Series Name 01 - Title"
      /^([A-Za-z][A-Za-z0-9\s']+?)\s+(\d{1,2})\s*[-–—]\s*(.+)$/,
    ];

    for (const raw of candidates) {
      const text = raw.replace(/\s+/g, ' ').trim();
      if (!text) continue;

      let m = text.match(patterns[0]);
      if (m && m[2].length > 2) {
        return { series: m[2].trim(), seriesIndex: parseIndexToken(m[3]) };
      }
      m = text.match(patterns[1]);
      if (m && m[1].length > 2) {
        return { series: m[1].trim(), seriesIndex: parseIndexToken(m[2]) };
      }
      m = text.match(patterns[2]);
      if (m && m[1].length > 2) {
        return { series: m[1].trim(), seriesIndex: parseIndexToken(m[2]) };
      }
      m = text.match(patterns[3]);
      if (m && m[1].length > 3) {
        return { series: m[1].trim(), seriesIndex: parseIndexToken(m[2]) };
      }
    }

    return { series: '', seriesIndex: null };
  }

  function formatReadingTime(words) {
    if (!words || words <= 0) return '1 min';
    const mins = Math.max(1, Math.round(words / 235));
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  }

  function getAuthorInitials(name) {
    const words = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  function generateFallbackCover(title, author, colorHex) {
    const rgb = hexToRgb(colorHex || '#325ca8');
    const dark = rgbToHex(rgb.r * 0.35, rgb.g * 0.35, rgb.b * 0.35);
    const light = rgbToHex(rgb.r * 1.15, rgb.g * 1.15, rgb.b * 1.15);
    const safeTitle = String(title || 'Untitled').replace(/[<>&"]/g, '');
    const safeAuthor = String(author || '').replace(/[<>&"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${light}"/>
          <stop offset="55%" stop-color="${colorHex || '#325ca8'}"/>
          <stop offset="100%" stop-color="${dark}"/>
        </linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#g)"/>
      <rect x="44" y="44" width="512" height="812" fill="none" stroke="rgba(255,248,236,0.22)" stroke-width="2"/>
      <text x="300" y="380" fill="rgba(255,250,240,0.92)" font-family="Georgia,serif" font-size="44" text-anchor="middle">${safeTitle.slice(0, 24)}</text>
      <text x="300" y="760" fill="rgba(255,250,240,0.72)" font-family="sans-serif" font-size="22" letter-spacing="4" text-anchor="middle">${safeAuthor.toUpperCase().slice(0, 28)}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  global.FolioIntel = {
    COLOR_FAMILIES,
    getFamilyMeta,
    extractDominantColor,
    classifyColor,
    normalizeAuthor,
    detectSeries,
    formatReadingTime,
    getAuthorInitials,
    generateFallbackCover,
    hexToRgb,
  };
})(window);
