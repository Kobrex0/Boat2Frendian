// Alle Ordner, in denen der Launcher etwas ablegt. Jeder lässt sich in den Einstellungen ändern (cfg.dirs).
const { app } = require("electron");
const path = require("path");
function docs() { try { return app.getPath("documents"); } catch (e) { return app.getPath("home"); } }
const RES = () => path.join(docs(), "Zelda Launcher", "Resourcen");
const INBOX_NAME = "» ROMs hier reinlegen «";
// Reihenfolge = Reihenfolge in den Einstellungen. Neue Speicherorte hier eintragen, dann erscheinen sie automatisch dort.
const LIST = [
  { k: "inbox", name: "ROMs zum Einsortieren", desc: "Leg hier beliebige Spieldateien rein (auch .zip/.7z). Der Launcher erkennt sie und verschiebt sie in den passenden Spiel-Ordner. Was er nicht erkennt, landet im Unterordner „Nicht erkannt“.", def: () => path.join(docs(), "Zelda Launcher", INBOX_NAME) },
  { k: "roms", name: "Spiele", desc: "Ein Unterordner pro Spiel, alle Versionen (EU, US, JP …) zusammen. Wird immer durchsucht.", def: () => path.join(RES(), "Spiele") },
  { k: "saves", name: "Spielstände (Saves)", desc: "Ein Unterordner pro Spiel, z. B. Saves\\Ocarina of Time. Randomizer-Spielstände liegen getrennt im Unterordner „Randomizer“.", def: () => path.join(RES(), "Saves") },
  { k: "covers", name: "Cover", desc: "Bilder für die Bibliothek, ein Unterordner pro Spiel.", def: () => path.join(RES(), "Cover") },
  { k: "rando", name: "Randomizer", desc: "Randomizer-Programme, Kopien der Spiele und erzeugte Seeds.", def: () => path.join(RES(), "Randomizer") },
  { k: "logs", name: "Protokolle", desc: "Online-Protokolle zur Fehlersuche (was beim Verbinden passiert, auch von deinen Mitspielern). Keine Passwörter, keine IP-Adressen.", def: () => path.join(RES(), "Protokolle") },
  { k: "emus", name: "Emulatoren", desc: "Hier installiert der Launcher Dolphin, mGBA, Mesen und Co.", def: () => path.join(app.getPath("userData"), "emulators") }
];
let getCfg = () => ({});
function init(fn) { getCfg = fn; }
function get(k) { const d = (getCfg().dirs || {})[k]; const e = LIST.find(x => x.k === k); return d && path.isAbsolute(d) ? d : e.def(); }
function info() { return LIST.map(x => ({ k: x.k, name: x.name, desc: x.desc, path: get(x.k), def: x.def(), custom: get(x.k) !== x.def() })); }
module.exports = { init, get, info, LIST };
