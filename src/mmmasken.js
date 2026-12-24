// Koop Ocarina of Time: Masken aus Majora’s Mask. Der Launcher liest sie aus der eigenen Majora’s-Mask-Spieldatei des Spielers
// und schreibt sie gesammelt in eine Datei neben das Koop-Programm. Im Launcher selbst steckt nichts davon, nur wo es in der Spieldatei liegt.
// Das Koop-Programm (tools/koop-soh/masks.patch, MmMasks.cpp) rechnet Modelle und Bilder beim Start um.
// Aufbau: "B2FMASK1", Anzahl (u32 LE), pro Eintrag Nummer, Beginn, Länge, Versatz (je u32 LE), danach die Daten wie in der Spieldatei.
// Nummer: 0x100 + Maske = getragenes Modell, 0x200 + Maske = Modell in der Hand und im Laden, 0x300 + Maske = Symbol, 0x400 + Maske = englischer Name
// Für die Verwandlungen (tools/koop-soh/forms.patch, MmForms.cpp): 0x500 bis 0x503 = Körper, 0x510 = gemeinsame Datei KEEP, 0x511 = Bewegungen,
// 0x520 bis 0x523 = Masken, die während der Verwandlung schreien (Reihenfolge wie die Körper)
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const FILE = "mm-masken.bin", MAGIC = "B2FMASK1", CONTENT = 4; // CONTENT erhöhen, wenn mehr hineinkommt: dann wird die Datei neu geschrieben
const NONE = "Keine Spieldatei von Majora’s Mask gefunden.", GONE = "Die Spieldatei von Majora’s Mask gibt es nicht mehr.";
// [Name, getragenes Modell, Modell in der Hand, Platz in den Bild-Archiven], Reihenfolge wie im Masken-Menü von Majora’s Mask.
// Modelle: [entpackte Größe, CRC32]. K = liegt in der gemeinsamen Datei KEEP. Ohne Modell in der Hand nimmt das Koop-Programm das aus Ocarina of Time.
const K = "keep";
const MASKS = [
  ["Mütze des Postboten", [2896, 0xfe5f6059], [3840, 0x7f0e57d6], 0x3E], ["Maske der Nacht", [6816, 0x2d80da1c], [6368, 0xa13670fb], 0x38],
  ["Ka-Bumm-Maske", [4608, 0x07708351], [5040, 0x4664c91a], 0x47], ["Fels-Maske", [4160, 0x0caaf841], [4944, 0x69cf68d5], 0x45],
  ["Feen-Maske", [13488, 0x6d1b869a], [8064, 0xbd6ff4ac], 0x40], ["Deku-Schale", K, [7216, 0x2fbe3c0e], 0x32],
  ["Fuchsmaske", [2768, 0xce30cf3a], null, 0x3A], ["Bremer Maske", [7584, 0xdaefb92a], [6208, 0x9f5ff96a], 0x46],
  ["Hasenohren", [5024, 0x3b51f6ff], null, 0x39], ["Don Geros Maske", [11920, 0x5a778880], [8144, 0x1e734ec6], 0x42],
  ["Maske der Düfte", [5104, 0x100704d9], [5856, 0x292ef998], 0x48], ["Goronen-Haut", K, [7456, 0xa68d9ab4], 0x33],
  ["Romani-Maske", [6672, 0x7dffa093], [7360, 0x8b7912a3], 0x3C], ["Maske des Zirkusdirektors", [5776, 0xf4563432], [7824, 0xfd864508], 0x3D],
  ["Kafeis Maske", [5568, 0x66451cae], [6848, 0xb85531aa], 0x37], ["Maske der Liebenden", [7392, 0xd9ed33ec], [5632, 0x51c5946b], 0x3F],
  ["Maske der Wahrheit", [4768, 0x26ab1940], null, 0x36], ["Zora-Schuppen", K, [5984, 0x2c07aa86], 0x34],
  ["Kamaros Maske", [6992, 0xcc184aec], [7248, 0xb603aa4c], 0x43], ["Gibdos Maske", [3488, 0xef3b0d7e], [7008, 0xae55f634], 0x41],
  ["Garos Maske", [4960, 0xd9dc9e50], [5984, 0xfcb3781b], 0x3B], ["Helm des Hauptmanns", [5856, 0x3ae986f0], [6336, 0x1c1e5ff9], 0x44],
  ["Maske des Giganten", [3232, 0x93f4cf3d], [5392, 0x98481eb0], 0x49], ["Gesicht der grimmigen Gottheit", K, [7856, 0x9559474b], 0x35],
];
const FORMS = [["Grimmige Gottheit", [55440, 0x0e1375a5]], ["Gorone", [96912, 0x2c52c6b8]], ["Zora", [76864, 0xd5045d79]], ["Deku", [47664, 0x827a35a2]]], MOVES = [3120544, 0x2dc0ac56];
const CODE = 1303776; // Größe des Programmteils mit den Klangtabellen
const SCREAMS = [[8400, 0xc0b519db], [6064, 0x0c3cd419], [4240, 0xd7eeb35b], [8416, 0x9300d4e7]];
const KEEP = [599520, 0x20a1350e], KEEP_FROM = 0x3DD0, KEEP_TO = 0xC830, ICONS = [283344, 0xbc48fad2], NAMES = [56464, 0x77dd2675];

const TAB = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc = b => { if (zlib.crc32) return zlib.crc32(b) >>> 0; let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
// Yaz0, die übliche Packung in Nintendo-64-Spielen
function yaz0(b, at) {
  at = at || 0; if (b.toString("latin1", at, at + 4) !== "Yaz0") throw new Error("Gepackte Daten nicht erkannt.");
  const n = b.readUInt32BE(at + 4), o = Buffer.alloc(n); let i = at + 16, p = 0, c = 0, bits = 0;
  while (p < n) {
    if (!bits) { c = b[i++]; bits = 8; }
    if (i >= b.length) throw new Error("Gepackte Daten sind unvollständig.");
    if (c & 0x80) o[p++] = b[i++];
    else { const x = b[i++], y = b[i++], back = ((x & 15) << 8 | y) + 1; let l = x >> 4; l = l ? l + 2 : b[i++] + 18; if (back > p) throw new Error("Gepackte Daten sind beschädigt."); while (l-- && p < n) { o[p] = o[p - back]; p++; } }
    c = c << 1 & 255; bits--;
  }
  return o;
}
function romBytes(file) {
  if (fs.statSync(file).size > 128 << 20) throw new Error("Das ist keine Majora’s-Mask-Datei.");
  const b = fs.readFileSync(file), m = b.length > 0x40 ? b.readUInt32BE(0) : 0;
  if (m === 0x37804012) b.swap16(); else if (m === 0x40123780) b.swap32(); else if (m !== 0x80371240) throw new Error("Das ist keine Nintendo-64-Spieldatei.");
  return b;
}
// Verzeichnis aller Teile der Spieldatei, erkennbar am ersten Eintrag
function table(rom) {
  const at = rom.indexOf(Buffer.from("00000000000010600000000000000000", "hex")); if (at < 0) throw new Error("Diese Majora’s-Mask-Version wird nicht unterstützt.");
  const t = []; t.at = at; for (let p = at; p + 16 <= rom.length; p += 16) { const [a, z, r, q] = [0, 4, 8, 12].map(k => rom.readUInt32BE(p + k)); if (!z) break; if (r !== 0xFFFFFFFF) t.push({ size: z - a, r, q }); }
  return t;
}
// Die Töne der Verwandlungen, fertig ausgerechnet. Ohne sie spielt das Spiel seine eigenen
function sounds(rom, t) {
  const file = i => { const [a, z, r, q] = [0, 4, 8, 12].map(k => rom.readUInt32BE(t.at + i * 16 + k)); return q ? yaz0(rom, r) : rom.subarray(r, r + z - a); };
  const e = t.find(e => e.size === CODE); if (!e) return [];
  try { return require("./mmtoene.js").all(e.q ? yaz0(rom, e.r) : rom.subarray(e.r, e.r + e.size), file); } catch { return []; }
}
function build(rom) {
  const t = table(rom), find = ([size, sum], what) => {
    for (const e of t) if (e.size === size) { const d = e.q ? yaz0(rom, e.r) : rom.subarray(e.r, e.r + size); if (crc(d) === sum) return d; }
    throw new Error("Diese Majora’s-Mask-Version wird nicht unterstützt (" + what + " nicht gefunden). Nötig ist die amerikanische Fassung für das Nintendo 64.");
  };
  // Bild-Archiv: am Anfang die Adressen der einzeln gepackten Bilder, bezogen auf das Ende der Liste
  const pic = (arc, i, size) => { const h = arc.readUInt32BE(0), d = yaz0(arc, h + (i ? arc.readUInt32BE(i * 4) : 0)); if (d.length !== size) throw new Error("Bild in der Majora’s-Mask-Datei nicht erkannt."); return d; };
  const icons = find(ICONS, "Symbole"), names = find(NAMES, "Namen"), all = find(KEEP, "Modelle"), out = [], keepAt = { data: all.subarray(KEEP_FROM, KEEP_TO), base: KEEP_FROM };
  MASKS.forEach(([name, worn, held, i], n) => {
    if (worn === K) out.push(Object.assign({ id: 0x100 + n }, keepAt)); else out.push({ id: 0x100 + n, data: find(worn, name) });
    if (held) out.push({ id: 0x200 + n, data: find(held, name) });
    out.push({ id: 0x300 + n, data: pic(icons, i, 4096) }, { id: 0x400 + n, data: pic(names, i, 1024) });
  });
  FORMS.forEach(([name, body], n) => out.push({ id: 0x500 + n, data: find(body, name) }));
  out.push({ id: 0x510, data: all }, { id: 0x511, data: find(MOVES, "Bewegungen") });
  SCREAMS.forEach((mask, n) => out.push({ id: 0x520 + n, data: find(mask, FORMS[n][0]) }));
  out.push(...sounds(rom, t));
  const head = Buffer.alloc(12 + out.length * 16), parts = [head]; head.write(MAGIC, 0, "latin1"); head.writeUInt32LE(out.length, 8);
  let p = head.length; const at = new Map();
  out.forEach((e, k) => {
    if (!at.has(e.data)) { const pad = -p & 15; if (pad) parts.push(Buffer.alloc(pad)); p += pad; at.set(e.data, p); parts.push(e.data); p += e.data.length; }
    [e.id, at.get(e.data), e.data.length, e.base || 0].forEach((v, j) => head.writeUInt32LE(v, 12 + k * 16 + j * 4));
  });
  return Buffer.concat(parts);
}
// Nur prüfen, ob eine der Dateien passt. Das Ergebnis bleibt gemerkt, solange sich die Datei nicht ändert.
const seen = new Map();
function check(roms) {
  let why = NONE;
  for (const rom of roms) {
    try {
      const st = fs.statSync(rom), key = rom + "|" + st.size + "|" + Math.round(st.mtimeMs);
      if (!seen.has(key)) { let r = ""; try { build(romBytes(rom)); } catch (e) { r = e.message; } seen.set(key, r); }
      if (!seen.get(key)) return { ok: true }; why = seen.get(key);
    } catch (e) { why = e.code === "ENOENT" ? GONE : e.message; }
  }
  return { ok: false, why };
}
// Schreibt die Masken-Datei neben das Koop-Programm. roms: mögliche Majora’s-Mask-Dateien des Spielers, die erste passende zählt.
// Neu gelesen wird nur, wenn sich die Spieldatei geändert hat. Rückgabe: { ok } oder { ok: false, why }
function prepare(dir, roms) {
  const file = path.join(dir, FILE), mark = file + ".txt"; let why = NONE;
  for (const rom of roms) {
    try {
      const st = fs.statSync(rom), key = MAGIC + "|" + CONTENT + "|" + rom + "|" + st.size + "|" + Math.round(st.mtimeMs);
      let was = ""; try { if (fs.statSync(file).size > 0) was = fs.readFileSync(mark, "utf8"); } catch (e) {}
      if (was === key) return { ok: true };
      const b = build(romBytes(rom)); fs.writeFileSync(file + ".neu", b); fs.renameSync(file + ".neu", file); fs.writeFileSync(mark, key);
      return { ok: true };
    } catch (e) { why = e.code === "ENOENT" ? GONE : e.message; }
  }
  return { ok: false, why };
}
module.exports = { FILE, MASKS, check, prepare, build, romBytes, yaz0 };
