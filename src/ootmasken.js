// Majora-Masken im normalen Ocarina of Time (Schalter auf der Spielseite, cfg.ootMasks). Die Masken kennt nur unser eigenes Programm
// (tools/koop-soh/masks.patch), hier „sohmasks“. Es benutzt denselben Spielstand und dieselben Einstellungen wie Ship of Harkinian.
// Das normale Programm kennt die Masken nicht: Auf einer C-Taste könnten sie es zum Absturz bringen, und beim Speichern gehen sie verloren.
// Darum legt der Launcher sie nach dem Spiel in einen eigenen Abschnitt der Spielstand-Datei (close) und setzt sie vor dem nächsten Start mit Masken
// wieder ein (open). Fremde Abschnitte lässt Ship of Harkinian beim Laden und Speichern stehen (SaveManager::LoadFile).
"use strict";
const fs = require("fs"), path = require("path"), SR = require("./shiprace.js");
const PART = "boat2frendianMasken", BACKUP = "Sicherung vor Majora-Masken";
// Werte aus masks.patch: ITEM_MM_MASK_FIRST, PLAYER_MASK_MM_FIRST, MM_MASK_COUNT und RAND_INF_MM_MASK_00 (gilt für Ship of Harkinian 9.3.3)
const ITEM = 0xA0, WORN = 0x20, COUNT = 24, FLAG = 3007, NONE = 0xFF;
const EQUIPS = ["equips", "childEquips", "adultEquips"], isItem = i => i >= ITEM && i < ITEM + COUNT, isWorn = w => w >= WORN && w < WORN + COUNT;

// Zahlen, die JavaScript nicht genau darstellen kann, bleiben wie in der Datei
const read = f => JSON.parse(fs.readFileSync(f, "utf8"), (k, v, c) => typeof v === "number" && c && c.source !== undefined && String(v) !== c.source ? JSON.rawJSON(c.source) : v);
function write(f, j) { const t = f + ".neu"; fs.writeFileSync(t, JSON.stringify(j, null, 1)); fs.renameSync(t, f); }
const data = (j, s) => j && j.sections && j.sections[s] && j.sections[s].data;
const files = dir => { try { return fs.readdirSync(dir).filter(n => /^file[1-3]\.sav$/i.test(n)).map(n => path.join(dir, n)); } catch (e) { return []; } };
// Gehört der Abschnitt zu diesem Spielstand? Legt man im selben Spiel eine neue Datei an, kann der alte mit hineingeraten.
const idOf = j => { const b = data(j, "base") || {}, s = data(j, "sohStats") || {}; return JSON.stringify([b.playerName, s.fileCreatedAt]); };
function each(dir, fn) { for (const f of files(dir)) try { const j = read(f), b = data(j, "base"); if (b && Array.isArray(b.randomizerInf) && fn(j, b)) write(f, j); } catch (e) { console.error("Majora-Masken, " + f + ":", e.message); } }

function close(dir) {
  each(dir, (j, b) => {
    const inf = b.randomizerInf, own = []; for (let m = 0; m < COUNT; m++) if ((inf[FLAG + m >> 4] || 0) >> (FLAG + m & 15) & 1) own.push(m);
    const old = data(j, PART), p = { id: idOf(j), own, buttons: {}, worn: 0 }; let hit = false;
    for (const e of EQUIPS) { const E = b[e]; if (!E || !Array.isArray(E.buttonItems)) continue;
      E.buttonItems.forEach((it, i) => { if (!isItem(it)) return; hit = true; (p.buttons[e] = p.buttons[e] || []).push([i, it, (E.cButtonSlots || [])[i - 1]]); E.buttonItems[i] = NONE; if (i && Array.isArray(E.cButtonSlots)) E.cButtonSlots[i - 1] = NONE; }); }
    if (isWorn(b.maskMemory)) { hit = true; p.worn = b.maskMemory; b.maskMemory = 0; }
    if (!hit && (!own.length || old && old.id === p.id && own.every(m => old.own.includes(m)))) return false; // nichts Neues
    if (!hit && old && old.id === p.id) { p.buttons = old.buttons || {}; p.worn = old.worn || 0; }
    if (old && old.id === p.id) p.own = [...new Set(old.own.concat(own))].sort((a, c) => a - c);
    j.sections[PART] = { version: 1, data: p }; return true;
  });
}
function open(dir) {
  const L = files(dir), bak = path.join(dir, BACKUP);
  if (L.length && !fs.existsSync(bak)) { fs.mkdirSync(bak, { recursive: true }); for (const f of L) fs.copyFileSync(f, path.join(bak, path.basename(f))); } // einmalig, vor dem ersten Start mit Masken
  each(dir, (j, b) => {
    const p = data(j, PART); if (!p) return false; delete j.sections[PART]; if (p.id !== idOf(j)) return true;
    const inf = b.randomizerInf; for (const m of p.own || []) { const k = FLAG + m; while (inf.length <= k >> 4) inf.push(0); inf[k >> 4] |= 1 << (k & 15); }
    for (const e of EQUIPS) { const E = b[e]; if (E) for (const [i, it, slot] of (p.buttons || {})[e] || []) if (E.buttonItems[i] === NONE) { E.buttonItems[i] = it; if (i && Array.isArray(E.cButtonSlots) && slot !== undefined) E.cButtonSlots[i - 1] = slot; } }
    if (!b.maskMemory && isWorn(p.worn)) b.maskMemory = p.worn; return true;
  });
}
// Randomizer-Spielstände in einem Ordner (Nummern wie im Spielmenü)
function randoFiles(dir) { return files(dir).filter(f => { try { return JSON.parse(fs.readFileSync(f, "utf8")).fileType === 1; } catch (e) { return false; } }).map(f => Number(path.basename(f)[4])).sort(); }

// Grafik, Steuerung und alles andere gilt in beiden Programmen: Die zuletzt geänderte Einstellungsdatei zählt. Nur „gRemote“ (Koop und Fernsteuerung) bleibt getrennt.
function syncConf(soh, own, masks) {
  const a = SR.confFile("soh", soh), b = SR.confFile("sohmasks", own), at = f => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } }, R = "CVars.gRemote", ta = at(a), tb = at(b);
  if (masks) {
    const j = SR.readConf(ta >= tb ? a : b); SR.setP(j, R, { AnchorKoopMmMasks: 1 });
    if (JSON.stringify(j) !== JSON.stringify(SR.readConf(b))) { SR.writeConf(b, j); if (tb > ta) fs.utimesSync(b, tb / 1000, tb / 1000); else if (ta) fs.utimesSync(b, ta / 1000, ta / 1000); }
  } else if (tb > ta) { const j = SR.readConf(b), r = SR.getP(SR.readConf(a), R); SR.setP(j, R, r); SR.writeConf(a, j); fs.utimesSync(a, tb / 1000, tb / 1000); }
}
module.exports = { open, close, randoFiles, syncConf, PART, BACKUP };
