// BIOS-Dateien für die Emulatoren (Ordner Resourcen\BIOS).
// Gebraucht wird bisher nur eine: Mesen verlangt für Game-Boy-Advance-Spiele „gba_bios.bin“ (Minish Cap im Rennen).
//  - Liegt die Original-Datei im BIOS-Ordner, im Einsortier-Ordner oder schon bei Mesen, wird sie benutzt und im BIOS-Ordner aufgehoben.
//  - Sonst nimmt der Launcher das freie Ersatz-BIOS von Cult-of-GBA (MIT-Lizenz, tools/bios), das kein Nintendo-Code ist.
// Die Original-Datei gehört Nintendo: Sie wird nie heruntergeladen und nie mitgeliefert.
const { app } = require("electron");
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const DIRS = require("./dirs.js");
const NAME = "gba_bios.bin", SIZE = 16384, ORIGINAL = "a860e8c0b6d573d191e4ec7db1b1e4f6"; // MD5
const FREE = () => path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, ".."), "tools", "bios", "gba_bios_frei.bin");
const README = [
  "Hier liegen BIOS-Dateien, die ein Emulator braucht. Der Launcher kopiert sie selbst an die richtige Stelle.",
  "",
  "gba_bios.bin (Game Boy Advance, 16384 Bytes): für Mesen, z. B. Minish Cap im Randomizer-Rennen.",
  "Du musst nichts hineinlegen: Ohne eigene Datei nimmt der Launcher ein freies Ersatz-BIOS.",
  "Hast du die Datei von deinem eigenen Game Boy Advance, leg sie hier hinein, dann wird sie benutzt.", ""
].join("\r\n");

function md5(f) { try { return fs.statSync(f).size === SIZE ? crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex") : ""; } catch (e) { return ""; } }
function files(d) { try { return fs.readdirSync(d, { withFileTypes: true }).filter(x => x.isFile()).map(x => path.join(d, x.name)); } catch (e) { return []; } }
function folder() {
  const d = DIRS.get("bios"); fs.mkdirSync(d, { recursive: true });
  const r = path.join(d, "LIESMICH.txt"); if (!fs.existsSync(r)) fs.writeFileSync(r, "\ufeff" + README);
  return d;
}
// Datei des Benutzers suchen: das Original unter jedem Namen, oder eine andere 16-KB-Datei, die im BIOS-Ordner gba_bios.bin heißt
function own(firmware) {
  const d = folder(), mine = path.join(d, NAME), free = md5(FREE());
  const orig = files(d).find(f => md5(f) === ORIGINAL); if (orig) return orig;
  const m = md5(mine); if (m && m !== free) return mine;
  const inbox = DIRS.get("inbox"), found = [firmware].concat(files(inbox), files(path.join(inbox, "Nicht erkannt"))).find(f => md5(f) === ORIGINAL);
  if (!found) return null;
  fs.copyFileSync(found, mine); return mine;
}
// Vor dem Start eines GBA-Spiels in Mesen: gba_bios.bin in den Firmware-Ordner neben settings.json legen.
// Eine fremde Datei, die dort schon liegt, bleibt unangetastet.
function mesenGba(settingsFile) {
  const dir = path.join(path.dirname(settingsFile), "Firmware"), dst = path.join(dir, NAME), free = FREE();
  const src = own(dst), have = md5(dst), freeSum = md5(free);
  if (have && (have !== freeSum || !src)) return { kind: have === freeSum ? "frei" : "eigen" };
  if (!src && !freeSum) throw new Error("Das Ersatz-BIOS fehlt im Launcher-Ordner.");
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(src || free, dst);
  return { kind: src ? "eigen" : "frei", copied: true };
}
module.exports = { folder, mesenGba, NAME };
