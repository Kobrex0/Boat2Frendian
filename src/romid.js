// Erkennt Zelda-Spieldateien am Inhalt (Spielkennung im Datei-Kopf) und liest Region und Sprachen.
const fs = require("fs"), path = require("path");

// Spielkennung (ohne Regionsbuchstaben) → [Spieltitel, Slot]
const CODES = {
  // GameCube / Wii (Disc-ID, 3 Zeichen)
  GZL: ["The Wind Waker", 0], G4S: ["Four Swords Adventures", 0], GZ2: ["Twilight Princess", 0], RZD: ["Twilight Princess", 0], SOU: ["Skyward Sword", 0], GKD: ["Doshin the Giant", 0],
  // GBA (0xAC)
  BZM: ["The Minish Cap", 0], AZL: ["Four Swords", 0],
  // DS (0x0C)
  KQ9: ["Four Swords", 0], AZE: ["Phantom Hourglass", 0], BKI: ["Spirit Tracks", 0], ACH: ["Freshly-Picked Tingle’s Rosy Rupeeland", 0], BCN: ["Tingle’s Balloon Trip of Love", 0],
};
// 3DS: Title-ID (aus dem Datei-Kopf) → [Spieltitel, Region]. Nintendo vergibt pro Spiel drei IDs nebeneinander: Japan, USA, Europa.
const CTR = {
  "0004000000033400": ["Ocarina of Time 3D", "J"], "0004000000033500": ["Ocarina of Time 3D", "E"], "0004000000033600": ["Ocarina of Time 3D", "P"],
  "0004000000125400": ["Majora’s Mask 3D", "J"], "0004000000125500": ["Majora’s Mask 3D", "E"], "0004000000125600": ["Majora’s Mask 3D", "P"],
  "00040000000EC200": ["A Link Between Worlds", "J"], "00040000000EC300": ["A Link Between Worlds", "E"], "00040000000EC400": ["A Link Between Worlds", "P"],
  "0004000000176E00": ["Tri Force Heroes", "J"], "0004000000176F00": ["Tri Force Heroes", "E"], "0004000000177000": ["Tri Force Heroes", "P"]
};
// Wii U: Title-ID (meta.xml) → [Spieltitel, Region]
const WUP = {
  "0005000010143400": ["The Wind Waker HD", "J"], "0005000010143500": ["The Wind Waker HD", "E"], "0005000010143600": ["The Wind Waker HD", "P"], "0005000010143599": ["The Wind Waker HD", "E"],
  "000500001019C800": ["Twilight Princess HD", "J"], "000500001019E500": ["Twilight Princess HD", "E"], "000500001019E600": ["Twilight Princess HD", "P"],
  "00050000101C9300": ["Breath of the Wild", "J"], "00050000101C9400": ["Breath of the Wild", "E"], "00050000101C9500": ["Breath of the Wild", "P"]
};
// Wii U Produktcode (WUP-P-XXXX) → Spieltitel
const WUPCODES = { BCZ: "The Wind Waker HD", AZA: "Twilight Princess HD", ALZ: "Breath of the Wild" };
// N64 (zwei Buchstaben bei 0x3C, danach die Region)
const N64 = { ZL: "Ocarina of Time", ZS: "Majora’s Mask" };
// Game Boy Color (Kennung bei 0x13F)
const GBCODES = { AZ7: ["Oracle of Seasons & Oracle of Ages", 0], AZ8: ["Oracle of Seasons & Oracle of Ages", 1], AZL: ["Link’s Awakening", 0] };
const REGION = { E: "USA", P: "Europa", J: "Japan", D: "Deutschland", F: "Frankreich", S: "Spanien", I: "Italien", H: "Niederlande", U: "Australien", K: "Korea", X: "Europa", Y: "Europa" };
const REGLANG = { E: ["en"], J: ["ja"], D: ["de"], F: ["fr"], S: ["es"], I: ["it"], H: ["nl"], U: ["en"], K: ["ko"] };
// Europäische Versionen dieser Spiele haben mehrere Sprachen an Bord
const MULTI = {
  GZL: ["en", "de", "fr", "es", "it"], G4S: ["en", "de", "fr", "es", "it"], GZ2: ["en", "de", "fr", "es", "it"], RZD: ["en", "de", "fr", "es", "it"], SOU: ["en", "de", "fr", "es", "it"],
  BZM: ["en", "de", "fr", "es", "it"], AZL: ["en", "de", "fr", "es", "it"], AZE: ["en", "de", "fr", "es", "it"], BKI: ["en", "de", "fr", "es", "it"], KQ9: ["en", "de", "fr", "es", "it"], ACH: ["en", "de", "fr", "es", "it"], GKD: ["en", "de", "fr", "es", "it"]
};
const TAGLANG = { en: "en", de: "de", fr: "fr", es: "es", it: "it", nl: "nl", ja: "ja", pt: "pt", sv: "sv", da: "da", ko: "ko", ru: "ru" };
const TAGREG = { europe: "P", germany: "D", usa: "E", "u": "E", "e": "P", japan: "J", "j": "J", "g": "D", france: "F", spain: "S", italy: "I", australia: "U", netherlands: "H", korea: "K" };

function readAt(fd, pos, len) { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, pos); return b.slice(0, n); }
function ascii(b) { return b.toString("latin1").replace(/\0.*$/, ""); }

function header(file) {
  const ext = path.extname(file).toLowerCase(); let fd;
  try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try {
    if ([".iso", ".gcm", ".rvz", ".wia", ".wbfs", ".ciso"].includes(ext)) {
      const m = ascii(readAt(fd, 0, 4)); let off = 0;
      if (m === "WBFS") off = 0x200; else if (m === "CISO") off = 0x8000; else if (m === "RVZ\x01" || m === "WIA\x01") off = 0x58;
      return ascii(readAt(fd, off, 6));
    }
    if (ext === ".gcz") { // Dolphins altes Format: Blöcke sind einzeln gepackt, die Spielkennung steht im ersten
      const h = readAt(fd, 0, 0x30); if (h.length < 0x30 || h.readUInt32LE(0) !== 0xB10BC001) return null;
      const n = h.readUInt32LE(0x1C), p0 = h.readBigUInt64LE(0x20), raw = p0 >> 63n === 1n, b = readAt(fd, 0x20 + n * 12 + Number(p0 & 0x7FFFFFFFFFFFFFFFn), Math.min(h.readUInt32LE(0x18), 1 << 20));
      return ascii((raw ? b : require("zlib").inflateSync(b, { finishFlush: 2 })).slice(0, 6));
    }
    if (ext === ".z64" || ext === ".n64" || ext === ".v64") { // drei mögliche Byte-Reihenfolgen, egal wie die Datei heißt
      const b = readAt(fd, 0, 0x40); if (b.length < 0x40) return null; const m = b.readUInt32BE(0);
      if (m === 0x37804012) b.swap16(); else if (m === 0x40123780) b.swap32(); else if (m !== 0x80371240) return null;
      return { n64: b.toString("latin1", 0x3C, 0x3E), reg: String.fromCharCode(b[0x3E]) };
    }
    if (ext === ".gba") return ascii(readAt(fd, 0xAC, 4));
    if (ext === ".nds") return ascii(readAt(fd, 0x0C, 4));
    if (ext === ".gbc" || ext === ".gb") { const t = readAt(fd, 0x134, 0x17); return { title: ascii(t.slice(0, 11)).trim(), code: ascii(t.slice(11, 15)), dest: t[0x14A - 0x134] }; }
    if (ext === ".sfc" || ext === ".smc") {
      const size = fs.fstatSync(fd).size, h = size % 1024 === 512 ? 512 : 0;
      for (const base of [0x7FC0, 0xFFC0]) { const b = readAt(fd, h + base, 0x20); const t = ascii(b.slice(0, 21)).trim(); if (/ZELDA/i.test(t)) return { title: t, country: b[0x19] }; }
      return null;
    }
    if (ext === ".3ds" || ext === ".cci" || ext === ".cxi") { // Produktcode "CTR-P-XXXX" im NCCH-Kopf der ersten Partition
      const m = ascii(readAt(fd, 0x100, 4)); let base = 0;
      if (m === "NCSD") base = readAt(fd, 0x120, 4).readUInt32LE(0) * 0x200; else if (m !== "NCCH") return null;
      return ascii(readAt(fd, base + 0x150, 10));
    }
    return null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}

// Fan-Übersetzung von Tingle’s Balloon Trip of Love: Die Spielkennung bleibt japanisch, aber der Patch schreibt den
// englischen Titel in das DS-Banner (Adresse bei 0x68, Titel pro Sprache ab +0x240, je 0x100 Bytes UTF-16)
function ndsTranslated(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return false; }
  try { const at = readAt(fd, 0x68, 4); if (at.length < 4 || !at.readUInt32LE(0)) return false;
    return /Balloon\s+Trip\s+of\s+Love/i.test(readAt(fd, at.readUInt32LE(0) + 0x240, 0x200).toString("utf16le"));
  } catch (e) { return false; } finally { fs.closeSync(fd); }
}

function fromName(file) {
  const n = path.basename(file), o = {};
  const tags = (n.match(/\(([^)]*)\)/g) || []).map(t => t.slice(1, -1).toLowerCase());
  tags.forEach(t => {
    const parts = t.split(/\s*,\s*/);
    if (parts.every(p => TAGLANG[p])) o.langs = parts.map(p => TAGLANG[p]);
    else if (TAGREG[parts[0]]) o.reg = o.reg || TAGREG[parts[0]];
  });
  return o;
}

// ---- Wii U ----
// Entpacktes Spiel (Ordner mit code, content, meta): Spielordner zur .rpx-Datei
function wiiuRoot(file) {
  const code = path.dirname(file); if (path.basename(code).toLowerCase() !== "code") return null;
  const root = path.dirname(code); return fs.existsSync(path.join(root, "meta", "meta.xml")) ? root : null;
}
function wiiuMeta(root) {
  let x; try { x = fs.readFileSync(path.join(root, "meta", "meta.xml"), "utf8"); } catch (e) { return null; }
  const t = x.match(/<title_id[^>]*>\s*([0-9a-fA-F]{16})\s*</), c = x.match(/<product_code[^>]*>\s*([^<\s]+)\s*</);
  return t ? { tid: t[1].toUpperCase(), code: c ? c[1] : null } : null;
}
// .wua (Cemu-Archiv): die Ordnernamen "<Title-ID>_v<Version>" stehen unkomprimiert am Dateiende
function wuaTid(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try { const size = fs.fstatSync(fd).size, n = Math.min(size, 8 * 1024 * 1024), b = readAt(fd, size - n, n).toString("latin1");
    const re = /(0005000[0-9a-fA-F])([0-9a-fA-F]{8})_v\d+/g; let m, any = null;
    while ((m = re.exec(b))) { const id = (m[1] + m[2]).toUpperCase(); if (id.startsWith("00050000")) return id; any = any || id; }
    return null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}
// .wud / .wux (Disc-Abbild): Produktcode "WUP-P-XXXX" am Anfang der Disc
function wudCode(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try {
    let off = 0; const h = readAt(fd, 0, 0x20);
    if (h.length >= 0x20 && h.toString("latin1", 0, 4) === "WUX0") {
      const sec = h.readUInt32LE(8), total = Number(h.readBigUInt64LE(0x10)); if (!sec) return null;
      const count = Math.ceil(total / sec), first = readAt(fd, 0x20, 4).readUInt32LE(0);
      off = Math.ceil((0x20 + count * 4) / sec) * sec + first * sec;
    }
    const c = ascii(readAt(fd, off, 10)); return /^WUP-[A-Z]-[A-Z0-9]{4}$/.test(c) ? c : null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}
// Title-ID eines Wii-U-Spiels (für die Spielstände), wenn sie sich aus der Datei lesen lässt
function wiiuTitleId(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".rpx") { const r = wiiuRoot(file), m = r && wiiuMeta(r); return m ? m.tid : null; }
  if (ext === ".wua") return wuaTid(file);
  return null;
}
const WIIU_EXT = new Set([".rpx", ".wua", ".wud", ".wux"]), CTR_EXT = new Set([".3ds", ".cci", ".cxi", ".cia"]);
// .cia (Installationspaket): Title-ID aus dem TMD. Kopf, Zertifikate, Ticket und TMD liegen hintereinander, je auf 64 Bytes gerundet.
function ciaTid(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try { const h = readAt(fd, 0, 0x20), up = n => (n + 63) & ~63; if (h.length < 0x20 || h.readUInt32LE(0) !== 0x2020) return null;
    const at = up(0x2020) + up(h.readUInt32LE(8)) + up(h.readUInt32LE(12)), t = readAt(fd, at, 4); if (t.length < 4) return null;
    const sig = { 0x10003: 0x240, 0x10004: 0x140, 0x10005: 0x80 }[t.readUInt32BE(0)]; if (!sig) return null;
    const id = readAt(fd, at + sig + 0x4C, 8); return id.length === 8 && /^0004/.test(id.toString("hex")) ? id.toString("hex").toUpperCase() : null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}

// → { title, slot, reg, region, langs, trans } (trans: Sprache einer Fan-Übersetzung; title nur, wenn am Inhalt erkannt); skip: Update/DLC, kein eigenes Spiel
function identify(file) {
  const h0 = path.extname(file).toLowerCase();
  if (WIIU_EXT.has(h0) || CTR_EXT.has(h0)) {
    const o = { langs: null }; let hit = null;
    if (h0 === ".rpx") { const r = wiiuRoot(file), m = r && wiiuMeta(r); if (m) { if (!m.tid.startsWith("00050000")) return { skip: true, langs: null }; hit = WUP[m.tid]; } }
    else if (h0 === ".wua") { const t = wuaTid(file); hit = t && WUP[t]; }
    else if (h0 === ".wud" || h0 === ".wux") { const c = wudCode(file); if (c && WUPCODES[c.slice(6, 9)]) hit = [WUPCODES[c.slice(6, 9)], c[9]]; }
    else { const c = h0 === ".cia" ? ciaTid(file) : null;
      if (c && !c.startsWith("00040000")) return { skip: true, langs: null, of: (CTR["00040000" + c.slice(8)] || [])[0] || null }; // Update oder DLC
      const t = ctrTitleId(file); hit = t && CTR[t.toUpperCase()];
      if (!hit) { const hh = header(file); if (typeof hh === "string" && /^CTR-[PN]-[A-Z0-9]{4}$/.test(hh)) o.reg = hh[9]; } }
    if (hit) { o.title = hit[0]; o.slot = 0; o.reg = hit[1]; }
    const t = fromName(file); if (!o.reg && t.reg) o.reg = t.reg; if (t.langs) o.langs = t.langs;
    if (!o.langs && o.reg && REGLANG[o.reg]) o.langs = REGLANG[o.reg];
    o.region = o.reg ? (REGION[o.reg] || o.reg) : null;
    return o;
  }
  const h = header(file), o = { langs: null }; let code = null;
  if (typeof h === "string" && h.length >= 4) {
    if (/^CTR-[PN]-/.test(h)) code = h.slice(6); else code = h.slice(0, 4);
    const c3 = code.slice(0, 3);
    if (CODES[c3]) { o.title = CODES[c3][0]; o.slot = CODES[c3][1]; }
    o.reg = code[3] === "V" ? "P" : code[3]; if (o.reg === "P" && MULTI[c3]) o.langs = MULTI[c3];
    if (c3 === "BCN" && ndsTranslated(file)) { o.trans = "en"; o.langs = ["en"]; }
  } else if (h && h.n64) { if (N64[h.n64]) { o.title = N64[h.n64]; o.slot = 0; } if (REGION[h.reg]) o.reg = h.reg;
  } else if (h && h.code && GBCODES[h.code.slice(0, 3)]) { const c3 = h.code.slice(0, 3); o.title = GBCODES[c3][0]; o.slot = GBCODES[c3][1]; o.reg = h.code[3]; }
  else if (h && h.title) {
    if (/ZELDA/i.test(h.title) && /\.gbc?$/i.test(file) && !/DIN|NAYRU/.test(h.title)) { o.title = "Link’s Awakening"; o.slot = 0; o.reg = h.dest === 0 ? "J" : null; }
    // SNES: US und Europa heißen im Kopf "THE LEGEND OF ZELDA", Japan "ZELDANODENSETSU". Randomizer-Seeds tragen dort einen anderen Text.
    if (h.country != null && /^(THE LEGEND OF ZELDA|ZELDANODENSETSU)$/i.test(h.title)) { o.title = "A Link to the Past"; o.slot = 0; }
    if (h.country != null) o.reg = { 0: "J", 1: "E", 2: "P", 6: "F", 9: "D", 7: "H", 8: "S", 10: "I" }[h.country] || null;
  }
  const t = fromName(file); if (!o.reg && t.reg) o.reg = t.reg; if (t.langs) o.langs = t.langs;
  if (!o.langs && o.reg && REGLANG[o.reg]) o.langs = REGLANG[o.reg];
  o.region = o.reg ? (REGION[o.reg] || o.reg) : null;
  return o;
}
// Spiel-ID einer GameCube/Wii-Disc (z. B. "GZLE01") und Title-ID eines 3DS-Moduls (16 Hex-Zeichen)
function discId(file) { const h = /\.(iso|gcm|rvz|wia|wbfs|ciso|gcz)$/i.test(file) ? header(file) : null; return typeof h === "string" && /^[A-Z0-9]{4}/.test(h) ? h : null; }
function ctrTitleId(file) {
  if (/\.cia$/i.test(file)) { const c = ciaTid(file); return c && c.startsWith("00040000") ? c.toLowerCase() : null; }
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try { const m = ascii(readAt(fd, 0x100, 4)); const off = m === "NCSD" ? 0x108 : m === "NCCH" ? 0x118 : -1; if (off < 0) return null;
    const b = readAt(fd, off, 8); if (b.length < 8) return null; const id = b.readBigUInt64LE(0).toString(16).padStart(16, "0"); return /^00040000/.test(id) ? id : null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}
module.exports = { identify, discId, ctrTitleId, wiiuTitleId, wiiuRoot, wiiuMeta, WUP, CTR };
