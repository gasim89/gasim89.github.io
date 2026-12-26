/* قارئ APK خفيف: يقرأ AndroidManifest.xml من ZIP دون تحميل الملف كاملاً.
   يعمل في المتصفح (window.YazolApk) وفي Cloudflare Worker (ES module). */
(function (global) {
  "use strict";
  const td = new TextDecoder("utf-8");
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function findEocd(tail, tailStart) {
    for (let i = tail.length - 22; i >= 0; i--) {
      if (u32(tail, i) === 0x06054b50) {
        const comment = u16(tail, i + 20);
        if (i + 22 + comment <= tail.length) {
          return { entries: u16(tail, i + 10), cdSize: u32(tail, i + 12), cdOffset: u32(tail, i + 16), tailStart };
        }
      }
    }
    throw new Error("apk-zip-eocd-not-found");
  }
  function parseCentralDirectory(cd) {
    const out = [];
    let o = 0;
    while (o + 46 <= cd.length && u32(cd, o) === 0x02014b50) {
      const method = u16(cd, o + 10);
      const compressedSize = u32(cd, o + 20);
      const uncompressedSize = u32(cd, o + 24);
      const nameLen = u16(cd, o + 28), extraLen = u16(cd, o + 30), commentLen = u16(cd, o + 32);
      const localOffset = u32(cd, o + 42);
      const name = td.decode(cd.subarray(o + 46, o + 46 + nameLen));
      out.push({ name, method, compressedSize, uncompressedSize, localOffset });
      o += 46 + nameLen + extraLen + commentLen;
    }
    if (!out.length) throw new Error("apk-zip-directory-empty");
    return out;
  }
  function localDataOffset(bytes) {
    if (bytes.length < 30 || u32(bytes, 0) !== 0x04034b50) throw new Error("apk-zip-local-header");
    return 30 + u16(bytes, 26) + u16(bytes, 28);
  }
  async function inflateEntry(entry, localBytes) {
    const start = localDataOffset(localBytes);
    const data = localBytes.subarray(start, start + entry.compressedSize);
    if (data.length < entry.compressedSize) throw new Error("apk-entry-truncated");
    if (entry.method === 0) return new Uint8Array(data);
    if (entry.method !== 8) throw new Error("apk-entry-method-" + entry.method);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  function readLen8(b, o) {
    let v = b[o++]; if (v & 0x80) v = ((v & 0x7f) << 8) | b[o++];
    return [v, o];
  }
  function readLen16(b, o) {
    let v = u16(b, o); o += 2;
    if (v & 0x8000) { v = ((v & 0x7fff) << 16) | u16(b, o); o += 2; }
    return [v, o];
  }
  function parseStringPool(b, o, headerSize) {
    const count = u32(b, o + 8), flags = u32(b, o + 16), stringsStart = u32(b, o + 20);
    const utf8 = !!(flags & 0x100), strings = [];
    for (let i = 0; i < count; i++) {
      let p = o + stringsStart + u32(b, o + headerSize + i * 4);
      if (utf8) {
        let r = readLen8(b, p); p = r[1]; r = readLen8(b, p); const len = r[0]; p = r[1];
        strings.push(td.decode(b.subarray(p, p + len)));
      } else {
        const r = readLen16(b, p); const len = r[0]; p = r[1];
        let s = "";
        for (let j = 0; j < len; j++) s += String.fromCharCode(u16(b, p + j * 2));
        strings.push(s);
      }
    }
    return strings;
  }
  function typedValue(b, o, strings) {
    const type = b[o + 3], data = u32(b, o + 4);
    if (type === 0x03) return strings[data] || "";
    if (type === 0x10) return data | 0;
    if (type === 0x11) return data;
    if (type === 0x12) return !!data;
    if (type === 0x01) return "@" + data.toString(16);
    return data;
  }
  function parseAxml(b) {
    if (b.length < 8 || u16(b, 0) !== 0x0003) throw new Error("apk-manifest-not-axml");
    let strings = [], result = {};
    let o = u16(b, 2);
    while (o + 8 <= b.length) {
      const type = u16(b, o), headerSize = u16(b, o + 2), size = u32(b, o + 4);
      if (!size || o + size > b.length + 8) break;
      if (type === 0x0001) strings = parseStringPool(b, o, headerSize);
      if (type === 0x0102) { // start element
        const name = strings[u32(b, o + 20)] || "";
        const attrStart = u16(b, o + 24), attrSize = u16(b, o + 26), attrCount = u16(b, o + 28);
        const attrs = {};
        for (let i = 0; i < attrCount; i++) {
          const a = o + 16 + attrStart + i * attrSize;
          if (a + 20 > o + size) break;
          const attrName = strings[u32(b, a + 4)] || "";
          const raw = u32(b, a + 8);
          attrs[attrName] = raw !== 0xffffffff && strings[raw] != null ? strings[raw] : typedValue(b, a + 12, strings);
        }
        if (name === "manifest") {
          result.packageName = String(attrs.package || "");
          result.versionCode = Number(attrs.versionCode || 0);
          result.versionName = String(attrs.versionName || "");
          if (attrs.versionCodeMajor) result.versionCode += Number(attrs.versionCodeMajor) * 4294967296;
        }
        if (name === "application") {
          result.label = typeof attrs.label === "string" && !attrs.label.startsWith("@") ? attrs.label : "";
          result.iconResource = attrs.icon || "";
        }
        if (name === "uses-sdk") {
          result.minSdk = Number(attrs.minSdkVersion || 0) || null;
          result.targetSdk = Number(attrs.targetSdkVersion || 0) || null;
        }
      }
      o += size;
    }
    if (!result.packageName || !result.versionCode) throw new Error("apk-manifest-fields-missing");
    return result;
  }
  function pickIconEntry(entries) {
    const candidates = entries.filter(e => /(^|\/)(ic_launcher|icon)[^/]*\.(png|webp|jpg|jpeg)$/i.test(e.name) && e.compressedSize <= 1024 * 1024);
    candidates.sort((a, b) => {
      const score = e => (/xxxhdpi|xxhdpi/.test(e.name) ? 3 : /xhdpi/.test(e.name) ? 2 : 1);
      return score(b) - score(a) || b.uncompressedSize - a.uncompressedSize;
    });
    return candidates[0] || null;
  }
  const api = { findEocd, parseCentralDirectory, inflateEntry, parseAxml, pickIconEntry, localDataOffset };
  global.YazolApk = api;
})(typeof window !== "undefined" ? window : globalThis);
export const findEocd = globalThis.YazolApk.findEocd;
export const parseCentralDirectory = globalThis.YazolApk.parseCentralDirectory;
export const inflateEntry = globalThis.YazolApk.inflateEntry;
export const parseAxml = globalThis.YazolApk.parseAxml;
export const pickIconEntry = globalThis.YazolApk.pickIconEntry;
