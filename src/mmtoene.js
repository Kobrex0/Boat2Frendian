"use strict";
// Töne der Verwandlungen aus der eigenen Spieldatei von Majora's Mask: Das Spiel beschreibt jeden Ton als kleines
// Programm (welche Aufnahme, wie hoch, wie laut, wie lange). Hier läuft dieses Programm ab und heraus kommt fertiger Ton.
const RATE = 32000, UPDATES = 3, STEP = RATE / (60 * UPDATES), TEMPO = 120 * 48, MAX_TEMPO = 10770, NONE = -1;
const FT = 0x13B6C0, BT = 0x13C380, ST = 0x13BB70;   // Tabellen im Programmteil: Klangsätze, Aufnahmen, Abläufe
const FILE_ENTRY = [3, 4, 5];                       // Dateien im Spiel: Klangsätze, Abläufe, Aufnahmen
const HANDLER = [0x00CB, 0x1950, 0, 0, 0xA480, 0xB10A, 0xB2AB];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Alle Töne, die das Spiel braucht (Nummern wie im Original). Stimmen und Schritte gibt es je Form.
const VOICES = [0x6800, 0x68C0, 0x68A0, 0x6880], STEPS = [0x880, 0x950, 0x920, 0x8F0];
const SOUNDS = [0x8E0, 0x8E1, 0x8E2, 0x8E3, 0x8E4, 0x8E6, 0x8E7, 0x8E8, 0x8EB, 0x8EC, 0x8ED, 0x8EE, 0x8EF, 0x980, 0x98F, 0x990, 0x99F, 0x9A0, 0x9A1, 0x9A2, 0x9A3, 0x9A4, 0x9A6, 0x9A9, 0x9AA, 0x9AD, 0x9AF,
  ...range(0x9B0, 0x9B7), 0x9BF, 0x1850, 0x1851, 0x1852, 0x1853, 0x1854, 0x1856, 0x1857, 0x1858, 0x1859, 0x185A, 0x185E, 0x484D, 0x484F];
const INSTRUMENTS = [6, 7, 8], NOTES = [2, 5, 9, 11, 14]; // Trommeln, Gitarre, Pfeifen; A, C unten, rechts, links, oben

const UNUSED = [0x0E, 0x12, 0x13, 0x15, 0x17, 0x1B, 0x1C, 0x1D]; // Zaubersprüche und anderes, das es verwandelt nicht gibt

const DECAY = Array.from({ length: 256 }, (_, i) => i === 0 ? 0 : 1 / UPDATES / (i > 250 ? [0.75, 0.66, 0.5, 0.33, 0.25][i - 251] : i >= 128 ? 251 - i : i >= 16 ? 4 * (143 - i) : 60 * (23 - i)));
const pitch = n => 2 ** ((n - 39) / 12), octave = n => 2 ** ((n - 128) / 128), semi2 = n => 2 ** ((n - 128) / 768);
// Größe der Werte hinter den Befehlen ab 0xA0: b = ein Byte, w = zwei
const ARGS = "w - w - b - bw b ww - - - - - - - w - w b - - - w b b b bw w w b - - b w - - - b bw b b b w b b w w b b b b b b b b b b w b b b w b b bbb bbb b - b b w bbb b - bb - b b wb - b b b b w - - b w w w w - - -".split(" ").map(x => x === "-" ? "" : x);

/** Die Klangdaten im Spiel. code: der Programmteil, file(n) liefert die Datei n */
function open(code, file) {
  const bank = file(FILE_ENTRY[0]), seqs = file(FILE_ENTRY[1]), tab = file(FILE_ENTRY[2]);
  const entry = (t, i) => { const p = t + 16 + i * 16; return { a: code.readUInt32BE(p), s: code.readUInt32BE(p + 4), d1: code.readUInt16BE(p + 10), d2: code.readUInt16BE(p + 12), d3: code.readUInt16BE(p + 14) }; };
  const samples = new Map(), fonts = [];
  let waves = entry(BT, 0);

  function sample(f, sp, bk) {
    const key = f.id + ":" + sp; if (samples.has(key)) return samples.get(key);
    const b = f.data, w = b.readUInt32BE(sp), codec = w >>> 28 & 7, size = w & 0xFFFFFF, addr = b.readUInt32BE(sp + 4), loop = b.readUInt32BE(sp + 8), book = b.readUInt32BE(sp + 12);
    waves = entry(BT, bk); if (waves.s === 0) waves = entry(BT, waves.a);
    const src = tab.subarray(waves.a + addr, waves.a + addr + size), out = [];
    if (codec === 0 || codec === 3) {
      const o = b.readInt32BE(book), np = b.readInt32BE(book + 4), B = [];
      for (let p = 0; p < np; p++) { B.push([]); for (let j = 0; j < o; j++) B[p].push(Array.from({ length: 8 }, (_, k) => b.readInt16BE(book + 8 + (p * o * 8 + j * 8 + k) * 2))); }
      let h = new Array(o).fill(0); const fl = codec ? 5 : 9;
      for (let i = 0; i + fl <= src.length; i += fl) {
        const sc = src[i] >> 4, C = B[src[i] & 15], r = []; if (!C) throw new Error("Aufnahme");
        for (let k = 1; k < fl; k++) { const v = src[i + k]; if (codec) for (const s of [6, 4, 2, 0]) { const q = v >> s & 3; r.push(q > 1 ? q - 4 : q); } else for (const q of [v >> 4, v & 15]) r.push(q > 7 ? q - 16 : q); }
        for (let half = 0; half < 2; half++) {
          const x = r.slice(half * 8, half * 8 + 8).map(v => v * (1 << sc)), y = [];
          for (let k = 0; k < 8; k++) { let a = 0; for (let j = 0; j < o; j++) a += C[j][k] * h[j]; for (let j = 0; j < k; j++) a += x[j] * C[o - 1][k - 1 - j]; const v = (a >> 11) + x[k]; y.push(v > 32767 ? 32767 : v < -32768 ? -32768 : v); }
          for (const v of y) out.push(v); h = y.slice(8 - o);
        }
      }
    } else if (codec === 1) for (const v of src) out.push((v << 24 >> 24) * 256);
    else for (let i = 0; i + 1 < src.length; i += 2) out.push(src.readInt16BE(i));
    const r = { pcm: Int16Array.from(out), from: b.readUInt32BE(loop), to: b.readUInt32BE(loop + 4), loops: b.readUInt32BE(loop + 8) !== 0 };
    r.to = Math.min(r.to || out.length, out.length); samples.set(key, r); return r;
  }
  function font(id) {
    if (fonts[id]) return fonts[id];
    const e = entry(FT, id), data = bank.subarray(e.a, e.a + e.s), f = { id, data, inst: e.d2 >> 8, drums: e.d2 & 255, sfx: e.d3, bk: e.d1 >> 8 };
    f.tuned = p => { const s = data.readUInt32BE(p); return s ? { s: sample(f, s, f.bk), tuning: data.readFloatBE(p + 4) } : null; };
    return fonts[id] = f;
  }
  const s0 = entry(ST, 0), seq = seqs.subarray(s0.a, s0.a + s0.s);
  return { seq, font };
}

// Wellen, die das Gerät selbst erzeugt: Sägezahn, Dreieck, Sinus, Rechteck, Rauschen, und zwei schmale Rechtecke
let seed = 1;
const random = () => (seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 8;
const NOISE = (() => { const t = []; let s = 7; for (let i = 0; i < 64; i++) { s = Math.imul(s, 1103515245) + 12345 >>> 0; t.push((s >>> 16) - 32768); } return t; })();
function wave(id, x) {
  x -= Math.floor(x);
  switch (id) {
    case 0x80: return (x < 0.5 ? x * 2 : x * 2 - 2) * 32767;
    case 0x81: return (x < 0.25 ? x * 4 : x < 0.75 ? 2 - x * 4 : x * 4 - 4) * 32767;
    case 0x82: return Math.sin(x * 2 * Math.PI) * 32767;
    case 0x83: return x < 0.5 ? 32767 : -32767;
    case 0x84: return NOISE[Math.floor(x * 64)];
    case 0x86: return x < 0.125 ? 32767 : -32767;
    case 0x87: case 0x88: return x < 0.25 ? 32767 : -32767;
    default: return Math.sin(x * 2 * Math.PI) * 32767;
  }
}

/** Einen Ton ausrechnen. o.port: Startwerte { Nummer: Wert }, o.max: Sekunden. endless: hört nie von selbst auf */
function render(snd, id, o = {}) {
  const seq = Buffer.from(snd.seq), bankId = id >> 12, index = id & 0x3FF, max = Math.round((o.max || 4) * 60 * UPDATES);
  const io = new Array(16).fill(NONE), state = new Array(32).fill(NONE), u16 = p => seq.readUInt16BE(p);
  const newPoints = () => ({ env: null, decay: 0xF0, sustain: 0 });
  const newVib = () => ({ rate: 0x800, rate0: 0x800, rateDelay: 0, depth: 0, depth0: 0, depthDelay: 0, delay: 0 });
  const ch = { pc: HANDLER[bankId], stack: [], loops: [], v: 0, delay: 0, layers: [null, null, null, null], io, inst: null, wave: 0, has: false, font: 0, transpose: 0, large: false, vol: 1, volScale: 1, freq: 1, gain: 0, adsr: newPoints(), vib: newVib(), ptr: 0, dyn: 0, randVel: 0, stop: false };
  const notes = []; let tempo = 0, rnd = random(), idle = false;
  Object.assign(io, { 0: 1, 2: 127, 4: index & 0xFF, 5: bankId === 0 || bankId === 2 || bankId === 3 ? ((index & 0x300) >> 7) + ((index & 0xFF) >> 7) : bankId === 6 ? (index & 0xFF) >> 7 : 0 }, o.port || {});
  for (let i = 0; i < 16; i++) io[i] = io[i] << 24 >> 24;

  const read = s => seq[s.pc++], readS = s => { s.pc += 2; return seq.readInt16BE(s.pc - 2); }, readC = s => { let r = read(s); if (r & 0x80) r = (r << 8 & 0x7F00) | read(s); return r; };
  // -1: Ende, sonst Wartezeit
  function flow(s, cmd, a) {
    switch (cmd) {
      case 0xFF: if (!s.stack.length) return -1; s.pc = s.stack.pop(); s.loops.length = s.stack.length; break;
      case 0xFD: return readC(s);
      case 0xFE: return 1;
      case 0xFC: s.stack.push(s.pc); s.pc = a & 0xFFFF; break;
      case 0xF8: s.loops[s.stack.length] = a & 0xFF; s.stack.push(s.pc); break;
      case 0xF7: { const d = s.stack.length - 1; s.loops[d] = s.loops[d] - 1 & 0xFF; if (s.loops[d]) s.pc = s.stack[d]; else s.stack.pop(); break; }
      case 0xF6: s.stack.pop(); break;
      case 0xF5: if (s.v >= 0) s.pc = a & 0xFFFF; break;
      case 0xF9: if (s.v < 0) s.pc = a & 0xFFFF; break;
      case 0xFA: if (s.v === 0) s.pc = a & 0xFFFF; break;
      case 0xFB: s.pc = a & 0xFFFF; break;
      case 0xF2: if (s.v < 0) s.pc += a << 24 >> 24; break;
      case 0xF3: if (s.v === 0) s.pc += a << 24 >> 24; break;
      case 0xF4: s.pc += a << 24 >> 24; break;
    }
    return 0;
  }
  function decay(l) {
    const n = l.note; if (!n || n.layer !== l) return;
    if (n.adsr.st !== "decay") { n.freq = l.noteFreq; n.vel = l.noteVel; n.adsr.st = "decay"; n.adsr.fade = DECAY[l.adsr.decay || ch.adsr.decay]; n.adsr.sustain = ch.adsr.sustain * n.adsr.cur / 256; }
    n.layer = null;
  }
  function free(i) { const l = ch.layers[i]; if (l) { decay(l); l.on = false; l.finished = true; ch.layers[i] = null; } }
  function setLayer(i, pc) {
    if (ch.layers[i]) decay(ch.layers[i]);
    ch.layers[i] = { pc: pc & 0xFFFF, stack: [], loops: [], v: 0, on: true, finished: false, adsr: { ...ch.adsr, decay: 0 }, gate: 0x80, transpose: 0, delay: 0, gateDelay: 0, lastDelay: 0, note: null, inst: null, wave: 0xFF, freq: 1, bend: 1, vel: 0, legato: false, same: false, muted: false, tuned: null, porta: null, init: false, noteFreq: 1, noteVel: 0, done: false };
  }
  function instrument(i) {
    const f = snd.font(ch.font); if (i >= f.inst) return null; const p = f.data.readUInt32BE(8 + i * 4); if (!p) return null;
    return { lo: f.data[p + 1], hi: f.data[p + 2], decay: f.data[p + 3], env: { b: f.data, p: f.data.readUInt32BE(p + 4) }, low: () => f.tuned(p + 8), mid: () => f.tuned(p + 16), high: () => f.tuned(p + 24) };
  }
  const pick = (inst, n) => n < inst.lo ? inst.low() : n <= inst.hi ? inst.mid() : inst.high();
  function setInst(i) {
    ch.has = true;
    if (i >= 0x80) { ch.wave = i; ch.inst = null; } else if (i === 0x7F) ch.wave = 0; else if (i === 0x7E) ch.wave = 1;
    else { ch.inst = instrument(i); if (!ch.inst) { ch.has = false; return; } ch.wave = i + 2; ch.adsr.env = ch.inst.env; ch.adsr.decay = ch.inst.decay; }
  }

  function channel() {
    if (ch.stop) return; if (ch.delay >= 2) { ch.delay--; return; }
    for (let guard = 0; guard < 5000; guard++) {
      const cmd = read(ch);
      if (cmd >= 0xA0) {
        const kind = ARGS[cmd - 0xA0], a = []; for (const k of kind) a.push(k === "b" ? read(ch) : readS(ch)); const x = a[0];
        if (cmd >= 0xF2) { const d = flow(ch, cmd, x); if (d === -1) { ch.stop = true; for (let i = 0; i < 4; i++) free(i); return; } if (d) { ch.delay = d; return; } continue; }
        const w = x & 0xFFFF, s8 = x << 24 >> 24;
        switch (cmd) {
          case 0xEA: ch.stop = true; return;
          case 0xC2: ch.dyn = w; break;
          case 0xC5: if (ch.v !== -1) ch.pc = u16(ch.dyn + ch.v * 2); break;
          case 0xEB: ch.font = x; setInst(a[1]); break;
          case 0xC1: setInst(x); break;
          case 0xC3: ch.large = false; break;
          case 0xC4: ch.large = true; break;
          case 0xDF: ch.vol = x / 127; break;
          case 0xE0: ch.volScale = x / 128; break;
          case 0xDE: ch.freq = w / 0x8000; break;
          case 0xD3: ch.freq = octave(x + 0x80 & 0xFF); break;
          case 0xEE: ch.freq = semi2(x + 0x80 & 0xFF); break;
          case 0xDB: ch.transpose = s8; break;
          case 0xDA: ch.adsr.env = { b: seq, p: w }; break;
          case 0xD9: ch.adsr.decay = x; break;
          case 0xD8: ch.vib.depth = x * 8; ch.vib.depth0 = 0; ch.vib.depthDelay = 0; break;
          case 0xD7: ch.vib.rate = ch.vib.rate0 = x * 32; ch.vib.rateDelay = 0; break;
          case 0xE2: ch.vib.depth0 = x * 8; ch.vib.depth = a[1] * 8; ch.vib.depthDelay = a[2] * 16; break;
          case 0xE1: ch.vib.rate0 = x * 32; ch.vib.rate = a[1] * 32; ch.vib.rateDelay = a[2] * 16; break;
          case 0xE3: ch.vib.delay = x * 16; break;
          case 0xC6: ch.font = x; break;
          case 0xC7: seq[a[1] & 0xFFFF] = ch.v + x & 0xFF; break;
          case 0xC8: ch.v = (ch.v - s8) << 16 >> 16; break;
          case 0xCC: ch.v = s8; break;
          case 0xC9: ch.v &= s8; break;
          case 0xCB: ch.v = seq[w + ch.v & 0xFFFF]; break;
          case 0xCE: ch.ptr = w; break;
          case 0xCF: seq.writeUInt16BE(ch.ptr, w); break;
          case 0xD2: ch.adsr.sustain = x; break;
          case 0xE4: if (ch.v !== -1) { ch.stack.push(ch.pc); ch.pc = u16(ch.dyn + ch.v * 2); } break;
          case 0xE7: ch.transpose = seq[w + 3] << 24 >> 24; break;
          case 0xE8: ch.transpose = read(ch) << 24 >> 24; ch.pc += 4; break;
          case 0xEC: Object.assign(ch.vib, { depth: 0, depth0: 0, depthDelay: 0, rate: 0, rate0: 0, rateDelay: 0 }); ch.gain = 0; ch.adsr.sustain = 0; ch.freq = 1; ch.randVel = 0; break;
          case 0xED: ch.gain = x; break;
          case 0xB2: ch.ptr = u16(w + ch.v * 2); break;
          case 0xB4: ch.dyn = ch.ptr; break;
          case 0xB5: ch.ptr = u16(ch.dyn + ch.v * 2); break;
          case 0xB6: ch.v = seq[ch.dyn + ch.v]; break;
          case 0xB7: ch.ptr = w ? rnd % w : rnd & 0xFFFF; break;
          case 0xB8: ch.v = x ? rnd % x : (rnd & 0xFFFF) << 16 >> 16; break;
          case 0xA8: { const p = (w ? random() % w : random() & 0xFFFF) + a[1] & 0xFFFF; ch.ptr = ((p >> 8) + 0x80 << 8 | p & 0xFF) & 0xFFFF; break; }
          case 0xB9: ch.randVel = x; break;
          case 0xBC: ch.ptr = ch.ptr + x & 0xFFFF; break;
          case 0xA0: ch.v = state[w & 31]; break;
          case 0xA1: ch.v = state[ch.ptr & 31]; break;
          case 0xA2: state[w & 31] = ch.v; break;
          case 0xA3: state[ch.ptr & 31] = ch.v; break;
          case 0xA6: seq[a[1] & 0xFFFF] = ch.v + x & 0xFF; break;
          case 0xA7: { let q = x & 0x80 ? (ch.v & 0xFF) >> (x & 15) : ch.v << (x & 15) & 0xFF; if (x & 0x40) q = q & 0x7F | ch.v & 0x80; ch.v = q; break; }
        }
        continue;
      }
      if (cmd >= 0x70) {
        const i = cmd & 7;
        switch (cmd & 0xF8) {
          case 0x70: io[i] = ch.v << 24 >> 24; break;
          case 0x80: ch.v = ch.layers[i & 3] ? +ch.layers[i & 3].finished : -1; break;
          case 0x88: setLayer(i & 3, readS(ch)); break;
          case 0x90: free(i & 3); break;
          case 0x98: if (ch.v !== -1) setLayer(i & 3, u16(ch.dyn + ch.v * 2)); break;
          case 0x78: { const q = readS(ch); setLayer(i & 3, ch.pc + q); break; }
        }
        continue;
      }
      const i = cmd & 15;
      switch (cmd & 0xF0) {
        case 0x00: ch.delay = i; if (i) return; break;
        case 0x10: io[i & 7] = 0; break;
        case 0x60: ch.v = io[i]; if (i < 2) io[i] = NONE; break;
        case 0x50: ch.v -= io[i]; break;
        case 0x20: ch.pc += 2; break;
        case 0x30: { const p = read(ch); if (i === 14 || i === 15) io[p] = ch.v << 24 >> 24; break; }
        case 0x40: ch.v = io[read(ch)]; break;
      }
    }
    ch.stop = true;
  }

  function layer(l) {
    if (!l || !l.on) return;
    if (l.delay > 1) { l.delay--; if (!l.muted && l.delay <= l.gateDelay) { decay(l); l.muted = true; } return; }
    if (!l.legato) decay(l);
    if (l.porta && ((l.porta.mode & 0x7F) === 1 || (l.porta.mode & 0x7F) === 2)) l.porta = null;
    l.init = true; let cmd, guard = 0;
    for (;;) {
      if (++guard > 5000) { l.on = false; return; }
      cmd = read(l); if (cmd <= 0xC0) {
        if (cmd === 0xC0) { l.delay = readC(l); l.muted = true; l.done = false; if (l.delay === 0) continue; if (l.legato) decay(l); return; }
        break;
      }
      if (cmd >= 0xF2) { const k = ARGS[cmd - 0xA0], a = k === "b" ? read(l) : k === "w" ? readS(l) : 0; if (flow(l, cmd, a) === 0) continue; decay(l); l.on = false; l.finished = true; return; }
      switch (cmd) {
        case 0xC1: l.vel = (read(l) / 127) ** 2; break;
        case 0xCA: read(l); break;
        case 0xC9: l.gate = read(l); break;
        case 0xC2: l.transpose = read(l) << 24 >> 24; break;
        case 0xC4: l.legato = true; l.done = false; decay(l); break;
        case 0xC5: l.legato = false; l.done = false; decay(l); break;
        case 0xC3: readC(l); break;
        case 0xC6: { const i = read(l); if (i >= 0x7E) { l.wave = i === 0x7E ? 1 : i === 0x7F ? 0 : i; if (i > 0x7F) l.inst = null; if (i === 0xFF) l.adsr.decay = 0; } else { l.inst = instrument(i); if (l.inst) { l.wave = i + 2; l.adsr.env = l.inst.env; l.adsr.decay = l.inst.decay; } else l.wave = 0xFF; } break; }
        case 0xC7: { const mode = read(l); let t = read(l) + ch.transpose + l.transpose & 0xFF; if (t >= 0x80) t = 0; l.porta = { mode, target: t, time: mode & 0x80 ? read(l) : readC(l), cur: 0, speed: 1, extent: 0 }; break; }
        case 0xC8: l.porta = null; break;
        case 0xCB: l.adsr.env = { b: seq, p: readS(l) & 0xFFFF }; l.adsr.decay = read(l); break;
        case 0xCF: l.adsr.decay = read(l); break;
        case 0xCD: case 0xF1: read(l); break;
        case 0xCE: l.bend = semi2(read(l) + 0x80 & 0xFF); break;
        case 0xF0: readS(l); break;
      }
    }
    // Eine Note
    l.muted = false; let d;
    if (ch.large) {
      let v = 0; const k = cmd & 0xC0;
      if (k === 0x80) d = l.lastDelay; else { d = readC(l); l.lastDelay = d; } v = read(l); if (k === 0x40) l.gate = 0; else l.gate = read(l);
      l.vel = (Math.min(v, 127) / 127) ** 2;
    } else { d = (cmd & 0xC0) === 0 ? l.lastDelay = readC(l) : l.lastDelay; }
    let n = cmd & 0x3F, vel = l.vel, same = true; if (ch.randVel) { const q = vel * (rnd % ch.randVel) / 100; vel = Math.max(0, Math.min(1, vel + (rnd & 0x8000 ? -q : q))); }
    l.vel2 = vel; l.delay = d; l.gateDelay = l.gate * d >> 8;
    const w = l.wave === 0xFF ? (ch.has ? ch.wave : -1) : l.wave; if (w < 0) return;
    const tuneOf = t => { same = !!l.tuned && !!t && l.tuned.s === t.s; l.tuned = t; };
    if (w === 0) {
      const f = snd.font(ch.font), i = n + ch.transpose + l.transpose & 0xFF, q = i < f.drums ? f.data.readUInt32BE(f.data.readUInt32BE(0) + i * 4) : 0;
      if (!q) { l.muted = true; return; }
      l.tuned = f.tuned(q + 4); l.adsr.env = { b: f.data, p: f.data.readUInt32BE(q + 12) }; l.adsr.decay = f.data[q]; l.freq = l.tuned.tuning;
    } else if (w === 1) {
      const f = snd.font(ch.font), i = (l.transpose << 6) + n; if (i < 0 || i >= f.sfx) { l.muted = true; l.delay = Math.max(1, l.delay); return; }
      l.tuned = f.tuned(f.data.readUInt32BE(4) + i * 8); if (!l.tuned) { l.muted = true; l.delay = Math.max(1, l.delay); return; } l.freq = l.tuned.tuning;
    } else {
      n = n + ch.transpose + l.transpose & 0xFF; if (n >= 0x80) { l.muted = true; return; }
      const inst = l.wave === 0xFF ? ch.inst : l.inst, p = l.porta; let tuning = 1;
      if (inst && w < 0x80) { tuneOf(pick(inst, p ? Math.max(n, p.target) : n)); if (!l.tuned) { l.muted = true; return; } tuning = l.tuned.tuning; } else l.tuned = null;
      if (p) {
        const m = p.mode & 0x7F, a = pitch(n) * tuning, b = pitch(p.target) * tuning, from = m === 1 || m === 3 || m === 5 ? b : a, to = m === 2 || m === 4 ? b : a;
        p.extent = to / from - 1; p.cur = 0; l.freq = from; p.on = true;
        let sp = p.mode & 0x80 ? Math.floor(TEMPO * 0x8000 / MAX_TEMPO) : Math.floor(0x20000 / (p.time * UPDATES)); if (p.mode & 0x80 && l.delay) sp = Math.floor(sp * 0x100 / (l.delay * p.time));
        p.speed = Math.max(1, Math.min(0x7FFF, sp)); if (m === 5) p.target = n;
      } else l.freq = pitch(n) * tuning;
    }
    l.freq *= l.bend;
    if (l.delay === 0) {
      const t = l.tuned ? Math.min(0x7FFE, l.tuned.s.to * TEMPO * (60 * UPDATES / RATE / MAX_TEMPO) / l.freq) : 0; l.gateDelay = 0; l.delay = Math.floor(t) + 1;
      if (l.porta && l.porta.mode & 0x80) l.porta.speed = Math.max(1, Math.min(0x7FFF, Math.floor(Math.floor(TEMPO * 0x8000 / MAX_TEMPO) * 0x100 / (l.delay * l.porta.time))));
    }
    const waveId = l.tuned ? 0 : w;
    if (waveId) l.freq *= 1.0465 / 64;
    if (l.legato && l.done) return;
    if (!(l.legato && l.note && l.note.layer === l && same && l.playing)) {
      if (l.note) decay(l);
      const own = l.adsr.decay !== 0, env = (own ? l.adsr : ch.adsr).env;
      l.note = { layer: l, s: l.tuned && l.tuned.s, wave: waveId, pos: 0, gain: ch.gain, adsr: { st: "loop", i: 0, delay: 0, cur: 0, velo: 0, target: 0, env, fade: 0, sustain: 0 }, vib: null, porta: null, volNow: 0, freq: 1, vel: 0 };
      const v = ch.vib; l.note.vib = { depth: v.depthDelay ? v.depth0 : v.depth, dt: v.depthDelay, rate: v.rateDelay ? v.rate0 : v.rate, rt: v.rateDelay, delay: v.delay, time: 0 };
      notes.push(l.note);
    }
    l.playing = true; l.note.porta = l.porta && l.porta.on ? { ...l.porta } : null;
  }

  const DEFAULT = [[1, 32000], [1000, 32000], [-1, 0], [0, 0]];
  function envelope(a) {
    if (a.st === "off") return 0;
    if (a.st === "loop") for (let g = 0; ; g++) {
      if (g > 50) { a.st = "hang"; break; }
      const [d, arg] = a.env ? [a.env.b.readInt16BE(a.env.p + a.i * 4), a.env.b.readInt16BE(a.env.p + a.i * 4 + 2)] : DEFAULT[a.i];
      if (d === 0) { a.st = "off"; break; } if (d === -1) { a.st = "hang"; break; } if (d === -2) { a.i = arg; continue; } if (d === -3) { a.i = 0; break; }
      a.delay = Math.max(1, Math.floor(d * UPDATES / 4)); a.target = (arg / 32767) ** 2; a.velo = (a.target - a.cur) / a.delay; a.i++; a.st = "fade"; break;
    }
    if (a.st === "fade") { a.cur += a.velo; if (--a.delay <= 0) a.st = "loop"; }
    else if (a.st === "decay") { a.cur -= a.fade; if (a.sustain) { if (a.cur < a.sustain) { a.cur = a.sustain; a.delay = 128; a.st = "sustain"; } } else if (a.cur < 1e-5) { a.cur = 0; a.st = "off"; } }
    else if (a.st === "sustain" && --a.delay === 0) { a.st = "decay"; a.sustain = 0; }
    return Math.max(0, Math.min(1, a.cur));
  }
  function vibrato(v) {
    if (v.delay) { v.delay--; return 1; } const c = ch.vib;
    if (v.dt) { v.depth = v.dt === 1 ? c.depth : v.depth + (c.depth - v.depth) / v.dt; v.dt--; } else if (c.depth !== Math.trunc(v.depth)) { v.dt = c.depthDelay; if (!v.dt) v.depth = c.depth; }
    if (v.rt) { v.rate = v.rt === 1 ? c.rate : v.rate + (c.rate - v.rate) / v.rt; v.rt--; } else if (c.rate !== Math.trunc(v.rate)) { v.rt = c.rateDelay; if (!v.rt) v.rate = c.rate; }
    if (!v.depth) return 1; v.time += Math.trunc(v.rate); const p = Math.sin((v.time / 0x400 % 64) / 64 * 2 * Math.PI) * 32767 + 0x8000, d = v.depth / 4096 + 1; return 1 / ((d - 1 / d) * p / 0x10000 + 1 / d);
  }

  const out = new Float32Array(Math.ceil(max * STEP) + 8); let at = 0, end = 0, begun = false;
  for (let u = 0; u < max; u++) {
    rnd = random(); tempo += TEMPO;
    if (tempo >= MAX_TEMPO) { tempo -= MAX_TEMPO; const was = io[1]; channel(); for (const l of ch.layers) layer(l); if (ch.layers.some(Boolean)) begun = true; if (io[1] === NONE && was !== NONE && u > 20) idle = true; }
    const applied = (ch.vol * ch.volScale) ** 2, next = Math.round((u + 1) * STEP), len = next - at;
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i], l = n.layer, e = envelope(n.adsr);
      if (n.adsr.st === "off" || n.over) { if (l) { l.done = true; l.playing = false; l.note = null; } notes.splice(i, 1); continue; }
      let bend = 1; if (n.porta) { n.porta.cur += n.porta.speed; let q = n.porta.cur >> 8 & 0xFF; const last = q >= 127; if (last) q = 127; n.bend = 1 + (octave(q + 128) - 1) * n.porta.extent; if (last) n.porta = null; } if (n.bend) bend = n.bend;
      if (l) { l.noteFreq = l.freq * ch.freq; if (l.init) { l.noteVel = l.vel2 * applied; l.init = false; } else l.noteVel = l.vel2 * applied; n.freq = l.noteFreq; n.vel = l.noteVel; if (l.note === n && l.porta === null) n.bend = 0; }
      const f = Math.min(n.freq * bend * vibrato(n.vib), 4), vol = n.vel * e, g = Math.max(1, n.gain / 16), s = n.s;
      let v = n.volNow; const dv = (vol - v) / len;
      for (let k = 0; k < len; k++) {
        let x;
        if (s) {
          let p = Math.floor(n.pos); if (p >= s.to) { if (!s.loops) { n.over = true; break; } n.pos -= s.to - s.from; if (s.to <= s.from) { n.over = true; break; } p = Math.floor(n.pos); }
          const a = s.pcm[p], q = p + 1 < s.to ? s.pcm[p + 1] : s.loops ? s.pcm[s.from] : 0; x = a + (q - a) * (n.pos - p);
        } else x = wave(n.wave, n.pos);
        x *= g; if (x > 32767) x = 32767; else if (x < -32768) x = -32768;
        out[at + k] += x * v; v += dv; n.pos += f;
      }
      n.volNow = vol; if (vol > 0) end = next;
    }
    at = next;
    if (begun && !notes.length && (idle || ch.stop || ch.layers.every(l => !l || !l.on))) break;
  }
  const endless = notes.length > 0 && end >= at; let stop = Math.min(end, at);
  if (!endless) while (stop > 0 && Math.abs(out[stop - 1]) < 8) stop--;
  const pcm = new Int16Array(stop); for (let i = 0; i < stop; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(out[i] / 2)));
  return { pcm, endless };
}

/** Endlose Töne: Ende und Anfang der Wiederholung weich ineinander */
function loop(pcm, from, fade) {
  const n = pcm.length; for (let i = 0; i < fade; i++) { const t = i / fade; pcm[n - fade + i] = Math.round(pcm[n - fade + i] * Math.sqrt(1 - t) + pcm[from - fade + i] * Math.sqrt(t)); }
  return from;
}

/** Alle Töne für das Spiel: { id, data (16 Bit, ein Kanal, 32 kHz), base: hier beginnt die Wiederholung, 0: keine } */
function all(code, file) {
  const snd = open(code, file), out = [], had = new Map(), hash = b => require("crypto").createHash("sha1").update(b).digest("latin1");
  const add = (id, r) => {
    let base = 0; if (r.endless) base = loop(r.pcm, Math.round(r.pcm.length * 0.55), RATE / 4);
    let data = Buffer.from(r.pcm.buffer, r.pcm.byteOffset, r.pcm.length * 2); const key = hash(data); if (had.has(key)) data = had.get(key); else had.set(key, data);
    out.push({ id: 0x10000 | id, data, base }); return key;
  };
  seed = 1;
  // Manche Töne klingen jedes Mal etwas anders: bis zu vier Fassungen davon
  const one = (id, tries) => { const keys = new Set(); for (let t = 0; t < tries; t++) { const r = render(snd, id, { max: 5 }); if (r.pcm.length < 200) continue; const key = hash(Buffer.from(r.pcm.buffer, r.pcm.byteOffset, r.pcm.length * 2)); if (keys.has(key)) continue; add(keys.size << 20 | id, r); keys.add(key); if (r.endless || keys.size === 4) break; } };
  for (const id of SOUNDS) one(id, 1);
  for (const v of VOICES) for (let i = 0; i < 0x1F; i++) if (!UNUSED.includes(i)) one(v + i, 9);
  for (const s of STEPS) for (let i = 0; i < 0x30; i++) if ((i & 15) !== 14) one(s + i, 1);
  for (const i of INSTRUMENTS) NOTES.forEach((n, k) => add(0x5000 | i << 4 | k, render(snd, 0x5800, { max: 8, port: { 7: i, 5: n, 6: 0 } })));
  return out;
}
module.exports = { open, render, all, SOUNDS, VOICES, STEPS, INSTRUMENTS, NOTES, RATE };
