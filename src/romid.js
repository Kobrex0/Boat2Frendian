// Erkennt Zelda-Spieldateien am Inhalt (Spielkennung im Datei-Kopf) und liest Region und Sprachen.
const fs = require("fs"), path = require("path");

// Spielkennung (ohne Regionsbuchstaben) → [Spieltitel, Slot]
const CODES = {
  // GameCube / Wii (Disc-ID, 3 Zeichen)
  GZL: ["The Wind Waker", 0], G4S: ["Four Swords Adventures", 0], GZ2: ["Twilight Princess", 0], RZD: ["Twilight Princess", 0], SOU: ["Skyward Sword", 0],
  // GBA (0xAC)
  BZM: ["The Minish Cap", 0], AZL: ["Four Swords", 0],
  // DS (0x0C)
  AZE: ["Phantom Hourglass", 0], BKI: ["Spirit Tracks", 0],
};
// Game Boy Color (Kennung bei 0x13F)
const GBCODES = { AZ7: ["Oracle of Seasons & Oracle of Ages", 0], AZ8: ["Oracle of Seasons & Oracle of Ages", 1], AZL: ["Link’s Awakening", 0] };
const REGION = { E: "USA", P: "Europa", J: "Japan", D: "Deutschland", F: "Frankreich", S: "Spanien", I: "Italien", H: "Niederlande", U: "Australien", K: "Korea", X: "Europa", Y: "Europa" };
const REGLANG = { E: ["en"], J: ["ja"], D: ["de"], F: ["fr"], S: ["es"], I: ["it"], H: ["nl"], U: ["en"], K: ["ko"] };
// Europäische Versionen dieser Spiele haben mehrere Sprachen an Bord
const MULTI = {
  GZL: ["en", "de", "fr", "es", "it"], G4S: ["en", "de", "fr", "es", "it"], GZ2: ["en", "de", "fr", "es", "it"], RZD: ["en", "de", "fr", "es", "it"], SOU: ["en", "de", "fr", "es", "it"],
  BZM: ["en", "de", "fr", "es", "it"], AZL: ["en", "de", "fr", "es", "it"], AZE: ["en", "de", "fr", "es", "it"], BKI: ["en", "de", "fr", "es", "it", "nl"]
};
const TAGLANG = { en: "en", de: "de", fr: "fr", es: "es", it: "it", nl: "nl", ja: "ja", pt: "pt", sv: "sv", da: "da", ko: "ko" };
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
    if (ext === ".gba") return ascii(readAt(fd, 0xAC, 4));
    if (ext === ".nds") return ascii(readAt(fd, 0x0C, 4));
    if (ext === ".gbc" || ext === ".gb") { const t = readAt(fd, 0x134, 0x17); return { title: ascii(t.slice(0, 11)).trim(), code: ascii(t.slice(11, 15)), dest: t[0x14A - 0x134] }; }
    if (ext === ".sfc" || ext === ".smc") {
      const size = fs.fstatSync(fd).size, h = size % 1024 === 512 ? 512 : 0;
      for (const base of [0x7FC0, 0xFFC0]) { const b = readAt(fd, h + base, 0x20); const t = ascii(b.slice(0, 21)).trim(); if (/ZELDA/i.test(t)) return { title: t, country: b[0x19] }; }
      return null;
    }
    if (ext === ".3ds" || ext === ".cci") return ascii(readAt(fd, 0x1150, 10)); // "CTR-P-XXXX"
    return null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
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

// → { title, slot, reg, region, langs } (title nur, wenn am Inhalt erkannt)
function identify(file) {
  const h = header(file), o = { langs: null }; let code = null;
  if (typeof h === "string" && h.length >= 4) {
    if (/^CTR-[PN]-/.test(h)) code = h.slice(6); else code = h.slice(0, 4);
    const c3 = code.slice(0, 3);
    if (CODES[c3]) { o.title = CODES[c3][0]; o.slot = CODES[c3][1]; }
    o.reg = code[3]; if (o.reg === "P" && MULTI[c3]) o.langs = MULTI[c3];
  } else if (h && h.code && GBCODES[h.code.slice(0, 3)]) { const c3 = h.code.slice(0, 3); o.title = GBCODES[c3][0]; o.slot = GBCODES[c3][1]; o.reg = h.code[3]; }
  else if (h && h.title) {
    if (/ZELDA/i.test(h.title) && /\.gbc?$/i.test(file) && !/DIN|NAYRU/.test(h.title)) { o.title = "Link’s Awakening"; o.slot = 0; o.reg = h.dest === 0 ? "J" : null; }
    if (h.country != null) o.reg = { 0: "J", 1: "E", 2: "P", 6: "F", 9: "D", 7: "H", 8: "S", 10: "I" }[h.country] || null;
  }
  const t = fromName(file); if (!o.reg && t.reg) o.reg = t.reg; if (t.langs) o.langs = t.langs;
  if (!o.langs && o.reg && REGLANG[o.reg]) o.langs = REGLANG[o.reg];
  o.region = o.reg ? (REGION[o.reg] || o.reg) : null;
  return o;
}
// Spiel-ID einer GameCube/Wii-Disc (z. B. "GZLE01") und Title-ID eines 3DS-Moduls (16 Hex-Zeichen)
function discId(file) { const h = /\.(iso|gcm|rvz|wia|wbfs|ciso)$/i.test(file) ? header(file) : null; return typeof h === "string" && /^[A-Z0-9]{4}/.test(h) ? h : null; }
function ctrTitleId(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try { const m = ascii(readAt(fd, 0x100, 4)); const off = m === "NCSD" ? 0x108 : m === "NCCH" ? 0x118 : -1; if (off < 0) return null;
    const b = readAt(fd, off, 8); if (b.length < 8) return null; const id = b.readBigUInt64LE(0).toString(16).padStart(16, "0"); return /^00040000/.test(id) ? id : null;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}
module.exports = { identify, discId, ctrTitleId };
