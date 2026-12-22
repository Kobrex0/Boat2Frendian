// ROM-Hacks: wendet IPS-, UPS-, BPS- und xdelta-Patches auf eine Kopie der Spieldatei an.
// BPS und UPS speichern Größe und Prüfsumme der richtigen Spieldatei, damit findet der Launcher von selbst die passende Version.
"use strict";
const fs = require("fs"), path = require("path"), fsp = fs.promises;
const { crc32 } = require("./zip.js"), VCD = require("./vcdiff.js");
const EXT = [".ips", ".ups", ".bps", ".xdelta", ".vcdiff"];
const MAX = 256 * 1024 * 1024; // größte Spieldatei (DS), die komplett in den Speicher darf
class SourceError extends Error { constructor(m) { super(m); this.code = "source"; } }
const broken = () => new Error("Die Patch-Datei ist beschädigt.");

function kind(b) {
  if (b.toString("latin1", 0, 5) === "PATCH") return "ips";
  const m = b.toString("latin1", 0, 4); if (m === "UPS1") return "ups"; if (m === "BPS1") return "bps";
  return VCD.isPatch(b) ? "xdelta" : null;
}
function ips(p, src) {
  let out = Buffer.from(src), at = 5, trunc = null;
  const need = n => { if (n > out.length) { if (n > MAX) throw broken(); const o = Buffer.alloc(n); out.copy(o); out = o; } };
  for (;;) {
    if (at + 3 > p.length) throw broken();
    if (p.toString("latin1", at, at + 3) === "EOF" && (at + 3 === p.length || at + 6 === p.length)) { if (at + 6 === p.length) trunc = p.readUIntBE(at + 3, 3); break; }
    if (at + 5 > p.length) throw broken();
    const off = p.readUIntBE(at, 3), len = p.readUInt16BE(at + 3); at += 5;
    if (len) { if (at + len > p.length) throw broken(); need(off + len); p.copy(out, off, at, at + len); at += len; }
    else { if (at + 3 > p.length) throw broken(); const n = p.readUInt16BE(at), v = p[at + 2]; at += 3; need(off + n); out.fill(v, off, off + n); }
  }
  return trunc !== null && trunc < out.length ? out.subarray(0, trunc) : out;
}
// Zahlenformat von UPS und BPS
function reader(p, at, end) {
  const r = { at, end, byte() { if (r.at >= end) throw broken(); return p[r.at++]; },
    num() { let v = 0, s = 1; for (;;) { const x = r.byte(); v += (x & 127) * s; if (x & 128) return v; s *= 128; v += s; if (v > Number.MAX_SAFE_INTEGER) throw broken(); } } };
  return r;
}
function sizes(p, k) { const r = reader(p, 4, p.length - 12), a = r.num(), b = r.num(); if (a > MAX || b > MAX) throw broken(); return { src: a, dst: b, crcS: p.readUInt32LE(p.length - 12), crcT: p.readUInt32LE(p.length - 8), r }; }
function whole(p) { if (p.length < 18 || crc32(p.subarray(0, p.length - 4)) !== p.readUInt32LE(p.length - 4)) throw broken(); }
function ups(p, src) {
  whole(p); const h = sizes(p); if (src.length !== h.src || crc32(src) !== h.crcS) throw new SourceError("Der Patch passt nicht zu dieser Spieldatei.");
  const out = Buffer.alloc(h.dst); src.copy(out, 0, 0, Math.min(h.src, h.dst)); let o = 0; const r = h.r;
  while (r.at < r.end) { o += r.num(); for (;;) { const x = r.byte(); if (o < out.length) out[o] ^= x; o++; if (!x) break; } }
  if (crc32(out) !== h.crcT) throw broken(); return out;
}
function bps(p, src) {
  whole(p); const h = sizes(p); if (src.length !== h.src || crc32(src) !== h.crcS) throw new SourceError("Der Patch passt nicht zu dieser Spieldatei.");
  const out = Buffer.alloc(h.dst), r = h.r, meta = r.num(); r.at += meta; let o = 0, sr = 0, tr = 0;
  const rel = () => { const v = r.num(); return (v % 2 ? -1 : 1) * Math.floor(v / 2); };
  while (r.at < r.end) {
    const v = r.num(), n = Math.floor(v / 4) + 1; if (o + n > out.length) throw broken();
    switch (v % 4) {
      case 0: if (o + n > src.length) throw broken(); src.copy(out, o, o, o + n); break;
      case 1: if (r.at + n > r.end) throw broken(); p.copy(out, o, r.at, r.at + n); r.at += n; break;
      case 2: sr += rel(); if (sr < 0 || sr + n > src.length) throw broken(); src.copy(out, o, sr, sr + n); sr += n; break;
      case 3: tr += rel(); if (tr < 0 || tr >= o) throw broken(); for (let i = 0; i < n; i++) out[o + i] = out[tr++]; break;
    }
    o += n;
  }
  if (o !== out.length || crc32(out) !== h.crcT) throw broken(); return out;
}
// Einen Patch anwenden: src und dst sind Dateipfade
async function one(patchFile, src, dst, onPct) {
  const p = await fsp.readFile(patchFile), k = kind(p);
  if (!k) throw new Error("„" + path.basename(patchFile) + "“ ist keine lesbare Patch-Datei.");
  if (k === "xdelta") return VCD.apply(p, src, dst, onPct);
  if ((await fsp.stat(src)).size > MAX) throw new Error("Für Discs gehen nur xdelta-Patches.");
  let s = await fsp.readFile(src), out;
  if (k === "ips") out = ips(p, s);
  else { const f = k === "bps" ? bps : ups;
    // SNES-Dateien mit altem 512-Byte-Kopf: Der Patch ist oft für die Datei ohne diesen Kopf gemacht
    try { out = f(p, s); } catch (e) { if (e.code !== "source" || !/\.(sfc|smc)$/i.test(src) || s.length % 1024 !== 512) throw e; out = f(p, s.subarray(512)); } }
  await fsp.writeFile(dst, out); if (onPct) onPct(100);
}
// Alle Patches nacheinander. cands: Spieldateien, die infrage kommen (die gewählte zuerst). → benutzte Spieldatei
async function chain(patches, cands, dst, onPct) {
  const tmp = [], step = (i) => x => onPct && onPct(Math.round((i + x / 100) / patches.length * 100)); let used = null, cur = null, last = null;
  try {
    for (const c of cands) {
      const t = dst + ".1.tmp"; tmp.push(t);
      try { await one(patches[0], c, t, step(0)); used = c; cur = t; break; } catch (e) { if (e.code !== "source") throw e; last = e; }
    }
    if (!cur) throw last ? new Error("„" + path.basename(patches[0]) + "“ passt zu keiner deiner Spieldateien. ROM-Hacks brauchen genau die Version, für die sie gemacht wurden, oft die US-Version. Das steht auf der Seite des Mods." ) : new Error("Es fehlt noch deine Spieldatei.");
    for (let i = 1; i < patches.length; i++) {
      const t = dst + "." + (i + 1) + ".tmp"; tmp.push(t);
      try { await one(patches[i], cur, t, step(i)); } catch (e) { throw e.code === "source" ? new Error("„" + path.basename(patches[i]) + "“ lässt sich nicht mit den anderen Mods kombinieren. Schalte nur einen der beiden ein.") : e; }
      cur = t;
    }
    await fsp.rm(dst, { force: true }); await fsp.rename(cur, dst); return used;
  } finally { for (const t of tmp) await fsp.rm(t, { force: true }).catch(() => {}); }
}
module.exports = { EXT, kind, ips, ups, bps, one, chain };
