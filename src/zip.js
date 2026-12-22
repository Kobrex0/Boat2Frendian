// Kleiner ZIP-Helfer für Archipelago-Dateien: Einträge auflisten, einen Eintrag lesen, einen Eintrag ersetzen.
// (Patch-Dateien wie .aplttp und Tracker-Pakete sind ZIP-Archive.)
"use strict";
const zlib = require("zlib");
const EOCD = 0x06054b50, CEN = 0x02014b50, LOC = 0x04034b50;
let TABLE = null;
function crc32(b) {
  if (!TABLE) { TABLE = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLE[n] = c >>> 0; } }
  let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
}
// -> [{ name, method, crc, csize, size, off, cen, cenLen }]
function list(b) {
  let e = -1; for (let i = b.length - 22; i >= 0 && i >= b.length - 65557; i--) if (b.readUInt32LE(i) === EOCD) { e = i; break; }
  if (e < 0) throw new Error("Keine ZIP-Datei.");
  const n = b.readUInt16LE(e + 10); let p = b.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== CEN) throw new Error("ZIP-Verzeichnis ist beschädigt.");
    const nl = b.readUInt16LE(p + 28), len = 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
    out.push({ name: b.toString("utf8", p + 46, p + 46 + nl), method: b.readUInt16LE(p + 10), crc: b.readUInt32LE(p + 16), csize: b.readUInt32LE(p + 20), size: b.readUInt32LE(p + 24), off: b.readUInt32LE(p + 42), cen: p, cenLen: len });
    p += len;
  }
  return out;
}
function dataStart(b, x) { if (b.readUInt32LE(x.off) !== LOC) throw new Error("ZIP-Eintrag ist beschädigt."); return x.off + 30 + b.readUInt16LE(x.off + 26) + b.readUInt16LE(x.off + 28); }
function read(b, name) {
  const x = typeof name === "object" ? name : list(b).find(f => f.name === name); if (!x) return null;
  const s = dataStart(b, x), raw = b.subarray(s, s + x.csize);
  if (x.method === 0) return Buffer.from(raw); if (x.method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: 64 * 1024 * 1024 });
  throw new Error("Unbekanntes Packverfahren in der ZIP-Datei.");
}
// Neues Archiv mit ausgetauschtem Eintrag (alle anderen Einträge werden unverändert übernommen)
function replace(b, name, data) {
  const parts = [], cens = []; let pos = 0;
  for (const x of list(b)) {
    const c = Buffer.from(b.subarray(x.cen, x.cen + x.cenLen)), nm = Buffer.from(x.name, "utf8"); let body = data, method = 0, crc = x.crc, size = x.size;
    if (x.name === name) { crc = crc32(data); size = data.length; } else { const s = dataStart(b, x); body = b.subarray(s, s + x.csize); method = x.method; }
    const h = Buffer.alloc(30); h.writeUInt32LE(LOC, 0); h.writeUInt16LE(20, 4); const flags = c.readUInt16LE(8) & 0x0800; h.writeUInt16LE(flags, 6); h.writeUInt16LE(method, 8); c.copy(h, 10, 12, 16);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(size, 22); h.writeUInt16LE(nm.length, 26); h.writeUInt16LE(0, 28);
    c.writeUInt16LE(flags, 8); c.writeUInt16LE(method, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(size, 24); c.writeUInt32LE(pos, 42);
    parts.push(h, nm, body); cens.push(c); pos += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(cens), e = Buffer.alloc(22); e.writeUInt32LE(EOCD, 0); e.writeUInt16LE(cens.length, 8); e.writeUInt16LE(cens.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(pos, 16);
  return Buffer.concat(parts.concat([cd, e]));
}
module.exports = { list, read, replace, crc32 };
