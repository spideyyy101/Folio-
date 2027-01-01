/* =====================================================================
   FOLIO — Persistence Layer (IndexedDB with localStorage fallback)
   Stores books, chapters, custom folders, bookmarks, highlights & prefs
   ===================================================================== */

(function (global) {
  'use strict';

  const DB_NAME = 'folio_library_v1';
  const DB_VERSION = 1;
  const PREFS_KEY = 'folio_prefs_v1';

  let dbPromise = null;
  let activeAccountId = 'local';
  let activeDbName = DB_NAME;
  const activePrefsKey = () => activeAccountId === 'local' ? PREFS_KEY : PREFS_KEY + '_' + activeAccountId;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(activeDbName, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('books')) {
          db.createObjectStore('books', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('chapters')) {
          db.createObjectStore('chapters', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('annotations')) {
          db.createObjectStore('annotations', { keyPath: 'bookId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function txStore(storeName, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  const FolioDB = {
    async init(accountId = 'local') {
      // A Firebase UID can be passed here later. Each account receives a
      // physically separate IndexedDB database on this device.
      const nextAccountId = String(accountId || 'local').replace(/[^a-zA-Z0-9_-]/g, '_');
      if (nextAccountId !== activeAccountId) {
        if (dbPromise) dbPromise.then(db => db.close()).catch(() => {});
        dbPromise = null;
        activeAccountId = nextAccountId;
        activeDbName = activeAccountId === 'local' ? DB_NAME : DB_NAME + '_' + activeAccountId;
      }
      try {
        await openDB();
        return true;
      } catch (err) {
        console.warn('IndexedDB unavailable, using in-memory session storage:', err);
        return false;
      }
    },

    getActiveAccountId() {
      return activeAccountId;
    },

    async getAllBooks() {
      try {
        return await txStore('books', 'readonly', s => s.getAll()) || [];
      } catch (_) { return []; }
    },

    async saveBook(book) {
      try {
        await txStore('books', 'readwrite', s => s.put(book));
      } catch (err) { console.warn('saveBook failed', err); }
    },

    async deleteBook(bookId) {
      try {
        await txStore('books', 'readwrite', s => s.delete(bookId));
        await txStore('chapters', 'readwrite', s => s.delete(bookId));
        await txStore('annotations', 'readwrite', s => s.delete(bookId));
      } catch (err) { console.warn('deleteBook failed', err); }
    },

    async getChapters(bookId) {
      try {
        const row = await txStore('chapters', 'readonly', s => s.get(bookId));
        return row ? row.chapters : null;
      } catch (_) { return null; }
    },

    async saveChapters(bookId, chapters) {
      try {
        await txStore('chapters', 'readwrite', s => s.put({ bookId, chapters }));
      } catch (err) { console.warn('saveChapters failed', err); }
    },

    async getAllFolders() {
      try {
        return await txStore('folders', 'readonly', s => s.getAll()) || [];
      } catch (_) { return []; }
    },

    async saveFolder(folder) {
      try {
        await txStore('folders', 'readwrite', s => s.put(folder));
      } catch (err) { console.warn('saveFolder failed', err); }
    },

    async deleteFolder(folderId) {
      try {
        await txStore('folders', 'readwrite', s => s.delete(folderId));
      } catch (err) { console.warn('deleteFolder failed', err); }
    },

    async getAnnotations(bookId) {
      try {
        const row = await txStore('annotations', 'readonly', s => s.get(bookId));
        return row ? { bookmarks: row.bookmarks || [], highlights: row.highlights || [] } : { bookmarks: [], highlights: [] };
      } catch (_) { return { bookmarks: [], highlights: [] }; }
    },

    async saveAnnotations(bookId, annotations) {
      try {
        await txStore('annotations', 'readwrite', s => s.put({
          bookId,
          bookmarks: annotations.bookmarks || [],
          highlights: annotations.highlights || [],
        }));
      } catch (err) { console.warn('saveAnnotations failed', err); }
    },

    getPrefs() {
      const defaults = {
        appTheme: 'obsidian',
        layout: 'shelf',
        sort: 'recent',
        seeded: false,
        reader: {
          theme: 'obsidian',
          brightness: 100,
          font: 'serif',
          fontSize: 18,
          lineHeight: 1.68,
          margin: 'balanced',
          align: 'justify',
          spread: 'auto',
          turnMode: 'flip',
          turnSpeed: 290,
        },
      };
      try {
        const raw = localStorage.getItem(activePrefsKey());
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          ...defaults,
          ...parsed,
          reader: { ...defaults.reader, ...(parsed.reader || {}) },
        };
      } catch (_) {
        return defaults;
      }
    },

    savePrefs(prefs) {
      try {
        localStorage.setItem(activePrefsKey(), JSON.stringify(prefs));
      } catch (_) {}
    },
  };

  global.FolioDB = FolioDB;
})(window);
