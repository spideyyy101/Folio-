/* =====================================================================
   FOLIO — Zero-Dependency Pure JS ZIP Reader (EPUB Container Support)
   Supports Stored (method 0) and Deflate-Raw (method 8) via Web Streams
   ===================================================================== */

(function (global) {
  'use strict';

  const EOCD_SIG = 0x06054b50;
  const CEN_SIG = 0x02014b50;
  const LOC_SIG = 0x04034b50;
  const textDecoder = new TextDecoder('utf-8');

  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(compressedBytes);
      writer.close();
      const response = new Response(ds.readable);
      const buf = await response.arrayBuffer();
      return new Uint8Array(buf);
    }
    throw new Error('This browser does not support DecompressionStream for compressed EPUB files. Please use a modern Chromium, Edge, Firefox, or Safari browser.');
  }

  class ZipArchive {
    constructor(arrayBuffer) {
      this.buffer = arrayBuffer;
      this.bytes = new Uint8Array(arrayBuffer);
      this.view = new DataView(arrayBuffer);
      this.entries = new Map();
      this._parseCentralDirectory();
    }

    _findEOCD() {
      const maxComment = Math.min(65557, this.bytes.length);
      const start = this.bytes.length - 22;
      const min = Math.max(0, this.bytes.length - maxComment);
      for (let i = start; i >= min; i--) {
        if (this.view.getUint32(i, true) === EOCD_SIG) return i;
      }
      throw new Error('Invalid EPUB/ZIP archive: End of central directory not found.');
    }

    _parseCentralDirectory() {
      const eocd = this._findEOCD();
      const totalEntries = this.view.getUint16(eocd + 10, true);
      const cdOffset = this.view.getUint32(eocd + 16, true);

      let ptr = cdOffset;
      for (let i = 0; i < totalEntries; i++) {
        if (ptr + 46 > this.bytes.length || this.view.getUint32(ptr, true) !== CEN_SIG) {
          break;
        }
        const compression = this.view.getUint16(ptr + 10, true);
        const compressedSize = this.view.getUint32(ptr + 20, true);
        const uncompressedSize = this.view.getUint32(ptr + 24, true);
        const nameLen = this.view.getUint16(ptr + 28, true);
        const extraLen = this.view.getUint16(ptr + 30, true);
        const commentLen = this.view.getUint16(ptr + 32, true);
        const localOffset = this.view.getUint32(ptr + 42, true);

        const nameBytes = this.bytes.subarray(ptr + 46, ptr + 46 + nameLen);
        const rawName = textDecoder.decode(nameBytes).replace(/\\/g, '/');
        const normalized = rawName.replace(/^\.\//, '');

        this.entries.set(normalized, {
          name: normalized,
          compression,
          compressedSize,
          uncompressedSize,
          localOffset,
        });

        ptr += 46 + nameLen + extraLen + commentLen;
      }
    }

    has(path) {
      return this.getEntry(path) !== null;
    }

    getEntry(path) {
      const clean = String(path || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '');
      if (this.entries.has(clean)) return this.entries.get(clean);

      // Try URL-decoded lookup and case-insensitive fallback
      let decoded = clean;
      try {
        decoded = decodeURIComponent(clean);
      } catch (_) {}
      if (this.entries.has(decoded)) return this.entries.get(decoded);

      const lower = decoded.toLowerCase();
      for (const [k, v] of this.entries.entries()) {
        if (k.toLowerCase() === lower) return v;
      }
      return null;
    }

    async readBytes(path) {
      const entry = this.getEntry(path);
      if (!entry) return null;

      const offset = entry.localOffset;
      if (this.view.getUint32(offset, true) !== LOC_SIG) {
        throw new Error(`Corrupt local header for ${entry.name}`);
      }
      const nameLen = this.view.getUint16(offset + 26, true);
      const extraLen = this.view.getUint16(offset + 28, true);
      const dataStart = offset + 30 + nameLen + extraLen;
      const dataEnd = dataStart + entry.compressedSize;
      const compressed = this.bytes.subarray(dataStart, dataEnd);

      if (entry.compression === 0) {
        return new Uint8Array(compressed);
      }
      if (entry.compression === 8) {
        return inflateRaw(compressed);
      }
      throw new Error(`Unsupported ZIP compression method (${entry.compression}) for ${entry.name}`);
    }

    async readText(path) {
      const bytes = await this.readBytes(path);
      if (!bytes) return null;
      return textDecoder.decode(bytes);
    }

    listNames() {
      return Array.from(this.entries.keys());
    }
  }

  global.FolioZip = {
    open(arrayBuffer) {
      return new ZipArchive(arrayBuffer);
    },
  };
})(window);
