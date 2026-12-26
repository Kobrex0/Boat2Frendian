// Wendet xdelta-Patches an (VCDIFF, RFC 3284, mit der Prüfsummen-Erweiterung von xdelta3).
// Gelesen und geschrieben wird abschnittsweise: Die Quelldatei bleibt unverändert, jeder Abschnitt wird gegen seine Prüfsumme geprüft.
// Zusätzlich komprimierte Patches (bei xdelta3 der Normalfall) entpackt xdzwei.js.
// Nicht unterstützt: das seltene Verfahren FGK und eigene Code-Tabellen. Beides wird gemeldet.
const fs = require("fs"), ZWEI = require("./xdzwei.js");

class PatchError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const NOOP = 0, ADD = 1, RUN = 2, COPY = 3;
// Standard-Code-Tabelle (RFC 3284, Abschnitt 5.6): pro Eintrag [Typ1, Größe1, Modus1, Typ2, Größe2, Modus2]
const TABLE = (() => {
  const t = [[RUN, 0, 0, NOOP, 0, 0]];
  for (let s = 0; s <= 17; s++) t.push([ADD, s, 0, NOOP, 0, 0]);
  for (let m = 0; m <= 8; m++) { t.push([COPY, 0, m, NOOP, 0, 0]); for (let s = 4; s <= 18; s++) t.push([COPY, s, m, NOOP, 0, 0]); }
  for (let m = 0; m <= 5; m++) for (let a = 1; a <= 4; a++) for (let c = 4; c <= 6; c++) t.push([ADD, a, 0, COPY, c, m]);
  for (let m = 6; m <= 8; m++) for (let a = 1; a <= 4; a++) t.push([ADD, a, 0, COPY, 4, m]);
  for (let m = 0; m <= 8; m++) t.push([COPY, 4, m, ADD, 1, 0]);
  return t;
})();

class Reader {
  constructor(buf, pos, end) { this.b = buf; this.p = pos || 0; this.end = end === undefined ? buf.length : end; }
  byte() { if (this.p >= this.end) throw new PatchError("bad", "Die Patch-Datei ist unvollständig."); return this.b[this.p++]; }
  int() { let v = 0, c; do { c = this.byte(); v = v * 128 + (c & 127); if (v > Number.MAX_SAFE_INTEGER) throw new PatchError("bad", "Die Patch-Datei ist beschädigt."); } while (c & 128); return v; }
  part(n) { if (n > this.end - this.p) throw new PatchError("bad", "Die Patch-Datei ist unvollständig."); const r = new Reader(this.b, this.p, this.p + n); this.p += n; return r; }
}

function adler32(b) {
  let a = 1, c = 0;
  for (let i = 0; i < b.length;) { const e = Math.min(i + 5552, b.length); for (; i < e; i++) { a += b[i]; c += a; } a %= 65521; c %= 65521; }
  return ((c << 16) | a) >>> 0;
}

function isPatch(b) { return b.length > 5 && b[0] === 0xD6 && b[1] === 0xC3 && b[2] === 0xC4 && b[3] === 0; }

// Alle Abschnitte des Patches (ohne die Anweisungen auszuführen): Zielgröße, Prüfsumme und Lage der Daten
function windows(patch) {
  if (!isPatch(patch)) throw new PatchError("bad", "Das ist keine xdelta-Patch-Datei.");
  const r = new Reader(patch, 4), hdr = r.byte();
  const sec = hdr & 1 ? r.byte() : 0;
  if (hdr & 2) throw new PatchError("unsupported", "Dieser Patch nutzt eine eigene Code-Tabelle. Das kann der Launcher nicht lesen.");
  if (hdr & 4) r.part(r.int());
  const out = []; let at = 0;
  while (r.p < r.end) {
    const ind = r.byte(), w = { at, src: ind & 3, segLen: 0, segPos: 0, adler: null };
    if (w.src === 3) throw new PatchError("bad", "Die Patch-Datei ist beschädigt.");
    if (w.src) { w.segLen = r.int(); w.segPos = r.int(); }
    const d = r.part(r.int());
    w.size = d.int(); w.comp = d.byte(); if (w.comp && sec !== 1 && sec !== 2) throw new PatchError("unsupported", "Dieser Patch ist mit einem Verfahren komprimiert, das der Launcher nicht lesen kann.");
    const nd = d.int(), ni = d.int(), na = d.int();
    if (ind & 4) { w.adler = 0; for (let i = 0; i < 4; i++) w.adler = (w.adler * 256 + d.byte()) >>> 0; }
    w.data = d.part(nd); w.inst = d.part(ni); w.addr = d.part(na);
    out.push(w); at += w.size;
  }
  out.sec = sec; return out;
}
// Zusätzlich komprimierte Teile eines Abschnitts entpacken. Die Abschnitte müssen der Reihe nach kommen.
function unpacker(W) {
  const K = ["data", "inst", "addr"], S = K.map((k, i) => { let n = 0; for (const w of W) if (w.comp & 1 << i) n += new Reader(w[k].b, w[k].p, w[k].end).int(); return n ? ZWEI.make(W.sec, n) : null; });
  return w => { if (!w.comp) return w; const o = Object.assign({}, w); K.forEach((k, i) => { if (!(w.comp & 1 << i)) return; const r = new Reader(w[k].b, w[k].p, w[k].end), n = r.int();
    try { o[k] = new Reader(S[i].read(r.b.subarray(r.p, r.end), n)); } catch (e) { throw new PatchError("bad", "Die Patch-Datei ist beschädigt."); } }); return o; };
}

function decode(w, seg) {
  const out = Buffer.alloc(w.size), S = seg.length, near = [0, 0, 0, 0], same = new Array(768).fill(0);
  const data = new Reader(w.data.b, w.data.p, w.data.end), inst = new Reader(w.inst.b, w.inst.p, w.inst.end), addr = new Reader(w.addr.b, w.addr.p, w.addr.end);
  let o = 0, nx = 0;
  const bad = () => new PatchError("bad", "Die Patch-Datei ist beschädigt.");
  const run = (type, size, mode) => {
    if (type === NOOP) return;
    if (!size) size = inst.int();
    if (size > out.length - o) throw bad();
    if (type === ADD) { const p = data.part(size); p.b.copy(out, o, p.p, p.end); o += size; return; }
    if (type === RUN) { out.fill(data.byte(), o, o + size); o += size; return; }
    const here = S + o; let a;
    if (mode === 0) a = addr.int(); else if (mode === 1) a = here - addr.int(); else if (mode < 6) a = near[mode - 2] + addr.int(); else a = same[(mode - 6) * 256 + addr.byte()];
    if (a < 0 || a >= here) throw bad();
    near[nx] = a; nx = (nx + 1) % 4; same[a % 768] = a;
    if (a < S) { const n = Math.min(size, S - a); seg.copy(out, o, a, a + n); o += n; a += n; size -= n; }
    if (!size) return;
    const f = a - S; // Bytes aus dem schon erzeugten Teil, dürfen sich mit dem Ziel überlappen (Wiederholung)
    if (f + size <= o) { out.copy(out, o, f, f + size); o += size; } else for (let i = 0; i < size; i++) out[o++] = out[f + i];
  };
  while (inst.p < inst.end) { const t = TABLE[inst.byte()]; run(t[0], t[1], t[2]); run(t[3], t[4], t[5]); }
  if (o !== w.size) throw bad();
  return out;
}

function readFull(fd, len, pos) {
  const b = Buffer.alloc(len); let n = 0;
  while (n < len) { const k = fs.readSync(fd, b, n, len - n, pos + n); if (!k) throw new PatchError("source", "Die Spieldatei passt nicht zu diesem Patch (zu klein)."); n += k; }
  return b;
}
const breathe = () => new Promise(r => setImmediate(r)); // zwischen den Abschnitten die Oberfläche weiterlaufen lassen

// patch: Buffer, src/dst: Dateipfade. dst darf nicht src sein. Bei einem Fehler wird dst wieder entfernt.
async function apply(patch, src, dst, onPct) {
  const W = windows(patch), total = W.reduce((n, w) => n + w.size, 0) || 1;
  const open = unpacker(W), fi = fs.openSync(src, "r"); let fo = null;
  try {
    fo = fs.openSync(dst, "w+");
    for (const w of W) {
      const seg = w.src === 1 ? readFull(fi, w.segLen, w.segPos) : w.src === 2 ? readFull(fo, w.segLen, w.segPos) : Buffer.alloc(0);
      const out = decode(open(w), seg);
      if (w.adler !== null && adler32(out) !== w.adler) throw new PatchError("source", "Die Spieldatei passt nicht zu diesem Patch.");
      let n = 0; while (n < out.length) n += fs.writeSync(fo, out, n, out.length - n, w.at + n);
      if (onPct) onPct(Math.round((w.at + w.size) / total * 100));
      await breathe();
    }
    fs.closeSync(fi); fs.closeSync(fo);
  } catch (e) { try { fs.closeSync(fi); } catch (x) {} if (fo !== null) { try { fs.closeSync(fo); } catch (x) {} fs.rmSync(dst, { force: true }); } throw e; }
}

module.exports = { apply, windows, decode, isPatch, PatchError };
