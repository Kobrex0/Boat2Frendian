// Zweite Kompression in xdelta-Patches: xdelta3 packt die drei Teile jedes Abschnitts von sich aus noch einmal mit LZMA (Standard) oder
// DJW (Huffman, ältere Programme). Eigene Umsetzung nach dem Aufbau aus xdelta3 (xdelta3-lzma.h, xdelta3-djw.h) und dem XZ-Dateiformat.
"use strict";
const bad = () => new Error("Die Patch-Datei ist beschädigt.");

// ---------- LZMA2 im XZ-Rahmen. Ein Datenstrom läuft über alle Abschnitte weiter, darum bleibt der Zustand erhalten ----------
class Lzma {
  // total: so viel kommt insgesamt heraus (begrenzt den Speicher für das Wörterbuch)
  constructor(total) { this.total = total; this.started = false; this.pos = 0; this.full = 0; this.dic = null; this.probs = null; this.count = 0; this.needDict = true; }
  start(b) {
    if (b.length < 12 || b.toString("latin1", 0, 6) !== "\xFD7zXZ\0") throw bad();
    let p = 12; const hs = (b[p] + 1) * 4, end = p + hs; if (!b[p] || end > b.length) throw bad();
    const fl = b[p + 1]; p += 2; if (fl & 3) throw bad(); const vli = () => { let v = 0, s = 1, x; do { x = b[p++]; v += (x & 127) * s; s *= 128; } while (x & 128); return v; };
    if (fl & 0x40) vli(); if (fl & 0x80) vli(); if (vli() !== 0x21 || vli() !== 1) throw bad();
    const d = b[p]; if (d > 40) throw bad(); const size = d === 40 ? 0xFFFFFFFF : (2 | d & 1) * Math.pow(2, (d >> 1) + 11);
    this.dic = Buffer.alloc(Math.max(4096, Math.min(size, this.total))); this.started = true; return end;
  }
  // b: gepackter Teil eines Abschnitts, n: Größe ausgepackt
  read(b, n) {
    let p = this.started ? 0 : this.start(b); const out = Buffer.alloc(n); let o = 0;
    while (p < b.length) {
      const c = b[p++]; if (c === 0) break; if (p + 1 >= b.length) throw bad();
      if (c < 0x80) { if (c > 2) throw bad(); const len = b.readUInt16BE(p) + 1; p += 2; if (c === 1) this.dictReset(); else if (this.needDict) throw bad(); if (p + len > b.length || o + len > n) throw bad();
        for (let i = 0; i < len; i++) this.put(out[o++] = b[p++]); continue; }
      const ulen = ((c & 31) << 16 | b.readUInt16BE(p)) + 1, clen = b.readUInt16BE(p + 2) + 1, mode = c >> 5 & 3; p += 4;
      if (mode === 3) this.dictReset(); else if (this.needDict) throw bad();
      if (mode >= 2) { let q = b[p++]; if (q >= 225) throw bad(); this.lc = q % 9; q = Math.floor(q / 9); this.lp = q % 5; this.pb = Math.floor(q / 5); if (this.lc + this.lp > 4) throw bad(); this.probs = null; }
      if (mode >= 1 || !this.probs) { if (this.lc === undefined) throw bad(); this.state(); }
      if (p + clen > b.length || o + ulen > n) throw bad();
      this.chunk(b, p, p + clen, out, o, ulen); p += clen; o += ulen;
    }
    if (o !== n) throw bad(); return out;
  }
  dictReset() { this.pos = 0; this.full = 0; this.count = 0; this.needDict = false; }
  put(v) { this.dic[this.pos++] = v; if (this.pos === this.dic.length) this.pos = 0; if (this.full < this.dic.length) this.full++; this.count = (this.count + 1) >>> 0; }
  state() {
    const P = n => new Uint16Array(n).fill(1024), len = () => ({ c: P(2), low: P(16 * 8), mid: P(16 * 8), high: P(256) });
    this.probs = { lit: P(0x300 << this.lc + this.lp), match: P(192), rep: P(12), g0: P(12), g1: P(12), g2: P(12), long: P(192), slot: P(256), spec: P(128), align: P(16), len: len(), rlen: len() };
    this.st = 0; this.r0 = this.r1 = this.r2 = this.r3 = 0;
  }
  chunk(b, p, end, out, o, ulen) {
    const S = this, R = S.probs, dic = S.dic, dn = dic.length, lc = S.lc, lpm = (1 << S.lp) - 1, pbm = (1 << S.pb) - 1, stop = o + ulen;
    let range = 0xFFFFFFFF, code = b.readUInt32BE(p + 1); if (b[p]) throw bad(); p += 5;
    let st = S.st, r0 = S.r0, r1 = S.r1, r2 = S.r2, r3 = S.r3, pos = S.pos, full = S.full, cnt = S.count;
    const norm = () => { range = range * 256; code = (code * 256 + (p < end ? b[p] : 0)); p++; };
    const bit = (P, i) => { const v = P[i], bound = (range >>> 11) * v; if (code < bound) { range = bound; P[i] = v + (2048 - v >> 5); if (range < 16777216) norm(); return 0; } range -= bound; code -= bound; P[i] = v - (v >> 5); if (range < 16777216) norm(); return 1; };
    const tree = (P, at, bits) => { let m = 1; for (let i = 0; i < bits; i++) m = m << 1 | bit(P, at + m); return m - (1 << bits); };
    const rev = (P, at, bits) => { let m = 1, v = 0; for (let i = 0; i < bits; i++) { const x = bit(P, at + m); m = m << 1 | x; v |= x << i; } return v; };
    const len = (L, ps) => !bit(L.c, 0) ? 2 + tree(L.low, ps * 8, 3) : !bit(L.c, 1) ? 10 + tree(L.mid, ps * 8, 3) : 18 + tree(L.high, 0, 8);
    while (o < stop) {
      const ps = cnt & pbm;
      if (!bit(R.match, st * 16 + ps)) {
        const prev = full ? dic[pos ? pos - 1 : dn - 1] : 0, at = 0x300 * (((cnt & lpm) << lc) + (prev >> 8 - lc)); let s = 1;
        if (st >= 7) { if (r0 >= full) throw bad(); let m = dic[pos - r0 - 1 + (pos <= r0 ? dn : 0)], off = 0x100; while (s < 0x100) { m <<= 1; const mb = m & off, x = bit(R.lit, at + off + mb + s); s = s << 1 | x; if (x) off &= mb; else off &= ~mb; } }
        else while (s < 0x100) s = s << 1 | bit(R.lit, at + s);
        const v = s & 255; out[o++] = v; dic[pos++] = v; if (pos === dn) pos = 0; if (full < dn) full++; cnt = (cnt + 1) >>> 0; st = st < 4 ? 0 : st < 10 ? st - 3 : st - 6; continue;
      }
      let l;
      if (bit(R.rep, st)) {
        if (!full) throw bad();
        if (!bit(R.g0, st)) { if (!bit(R.long, st * 16 + ps)) { if (r0 >= full) throw bad(); const v = dic[pos - r0 - 1 + (pos <= r0 ? dn : 0)]; out[o++] = v; dic[pos++] = v; if (pos === dn) pos = 0; if (full < dn) full++; cnt = (cnt + 1) >>> 0; st = st < 7 ? 9 : 11; continue; } }
        else { let d; if (!bit(R.g1, st)) d = r1; else { if (!bit(R.g2, st)) d = r2; else { d = r3; r3 = r2; } r2 = r1; } r1 = r0; r0 = d; }
        l = len(R.rlen, ps); st = st < 7 ? 8 : 11;
      } else {
        r3 = r2; r2 = r1; r1 = r0; l = len(R.len, ps); st = st < 7 ? 7 : 10;
        const slot = tree(R.slot, Math.min(l - 2, 3) * 64, 6);
        if (slot < 4) r0 = slot; else { const n = (slot >> 1) - 1; let d = (2 | slot & 1) * Math.pow(2, n);
          if (slot < 14) d += rev(R.spec, d - slot, n);
          else { let v = 0; for (let i = n - 4; i > 0; i--) { range = Math.floor(range / 2); let x = 0; if (code >= range) { code -= range; x = 1; } if (range < 16777216) norm(); v = v * 2 + x; } d += v * 16 + rev(R.align, 0, 4); }
          r0 = d; }
      }
      if (r0 >= full || o + l > stop) throw bad();
      let q = pos - r0 - 1; if (q < 0) q += dn;
      for (let i = 0; i < l; i++) { const v = dic[q]; if (++q === dn) q = 0; out[o++] = v; dic[pos++] = v; if (pos === dn) pos = 0; }
      full = Math.min(dn, full + l); cnt = (cnt + l) >>> 0;
    }
    if (p !== end) throw bad(); // Der Teil muss genau aufgehen
    S.st = st; S.r0 = r0; S.r1 = r1; S.r2 = r2; S.r3 = r3; S.pos = pos; S.full = full; S.count = cnt;
  }
}

// ---------- DJW: bis zu acht Huffman-Tabellen, jeder Teil steht für sich ----------
const ORDER = [0, 4, 5, 6, 7, 8, 9, 10, 3, 11, 2, 12, 13, 1, 14, 15, 16, 17, 18, 19, 20]; // Anfangsliste der Codelängen
class Djw {
  read(b, n) {
    let p = 0, cur = 0, mask = 256; const bit = () => { if (mask === 256) { if (p >= b.length) throw bad(); cur = b[p++]; mask = 1; } const x = cur & mask ? 1 : 0; mask <<= 1; return x; }, bits = k => { let v = 0; while (k--) v = v << 1 | bit(); return v; };
    // Kanonische Codes: je Länge der erste Code, die Anzahl und der Platz in der Symbolliste
    const table = L => { const cnt = new Array(22).fill(0), first = [], at = [], sym = []; for (const l of L) if (l) cnt[l]++; let c = 0, k = 0; for (let l = 1; l < 22; l++) { c <<= 1; first[l] = c; at[l] = k; c += cnt[l]; k += cnt[l]; } for (let l = 1; l < 22; l++) L.forEach((x, i) => { if (x === l) sym.push(i); }); return { cnt, first, at, sym }; };
    const symbol = T => { let c = 0; for (let l = 1; l < 22; l++) { c = c << 1 | bit(); const i = c - T.first[l]; if (i >= 0 && i < T.cnt[l]) return T.sym[T.at[l] + i]; } throw bad(); };
    // Folge aus Wiederholungen (Symbol 0 und 1) und Plätzen in der Liste der zuletzt benutzten Werte
    const list = (T, mtf, count, skip) => { const out = []; let rep = 0, s = 0, next = 0; while (out.length < count) {
      if (skip && out.length >= skip && !out[out.length - skip]) { out.push(0); continue; } if (rep) { out.push(mtf[0]); rep--; continue; }
      if (next) { const v = mtf.splice(next, 1)[0]; if (v === undefined) throw bad(); mtf.unshift(v); out.push(v); next = 0; continue; }
      const x = symbol(T); if (x <= 1) { rep = x + 1 << s++; } else { next = x - 1; s = 0; } } if (rep) throw bad(); return out; };
    const groups = bits(3) + 1, size = groups > 1 ? (bits(5) + 1) * 5 : n, sectors = Math.ceil(n / size);
    const num = bits(4) + 7, cl = new Array(22).fill(0); for (let i = 0; i < num; i++) cl[i] = bits(4);
    const lens = list(table(cl), ORDER.slice(), 256 * groups, 256), T = []; for (let g = 0; g < groups; g++) T.push(table(lens.slice(g * 256, g * 256 + 256)));
    let sel = null; if (groups > 1) { const sl = []; for (let g = 0; g <= groups; g++) sl.push(bits(3)); sel = list(table(sl), sl.map((x, i) => i), sectors, 0); }
    const out = Buffer.alloc(n); let o = 0; for (let c = 0; c < sectors; c++) { const t = T[sel ? sel[c] : 0]; if (!t) throw bad(); for (let k = Math.min(size, n - o); k > 0; k--) out[o++] = symbol(t); }
    return out;
  }
}
// id: Nummer des Verfahrens im Patch. → function (Teil, Größe, insgesamt) oder null, wenn der Launcher es nicht kennt
module.exports = { make: (id, total) => id === 1 ? new Djw() : id === 2 ? new Lzma(total) : null };
