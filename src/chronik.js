// Hyrule-Chronik: was der Launcher je Spiel weiß (durchgespielt, Quests, Screenshots) und die Tastenkombination für Screenshots.
// Eigene Datei statt config.json: Mehrere Launcher-Fenster dürfen offen sein, darum wird sie vor jedem Schreiben frisch gelesen.
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url"), { ipcMain, dialog, shell, screen, globalShortcut, desktopCapturer } = require("electron");
const DIRS = require("./dirs.js"), QUESTS = require("./quests.js"), { folderName } = require("./saves.js");
const KEY = "Control+Shift+F", BILD = /\.(jpe?g|png|webp|gif|bmp)$/i;
let H = null, busy = false; const RUNS = [];
const dir = t => path.join(DIRS.get("shots"), folderName(t));
const lesen = () => { try { const o = JSON.parse(fs.readFileSync(H.file, "utf8")); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
function schreiben(t, f) { const o = lesen(), x = o[t] = o[t] || {}; f(x); fs.mkdirSync(path.dirname(H.file), { recursive: true }); fs.writeFileSync(H.file + ".tmp", JSON.stringify(o)); fs.renameSync(H.file + ".tmp", H.file); }
function bilder(t) { // neueste zuerst
  const d = dir(t); let L = []; try { L = fs.readdirSync(d).filter(n => BILD.test(n)); } catch (e) {}
  return L.map(n => { try { const s = fs.statSync(path.join(d, n)); return s.isFile() ? { name: n, t: s.mtimeMs, url: pathToFileURL(path.join(d, n)).href + "?v=" + Math.round(s.mtimeMs) } : null; } catch (e) { return null; } }).filter(Boolean).sort((a, b) => b.t - a.t);
}
// Von Hand gesetzt gilt immer, sonst zählt die Main-Quest im Quest-Helfer
function eins(t, x, q) { x = x || {}; const auto = !!q && q.haupt[1] > 0 && q.haupt[0] === q.haupt[1], done = x.done === undefined ? auto : !!x.done; return { done, auto: done && x.done === undefined, date: done ? x.date || null : null, quest: q }; }
function info() { const o = lesen(), S = QUESTS.summen(H.titles()), games = {}; H.titles().forEach(t => { games[t] = Object.assign(eins(t, o[t], S[t]), { shots: bilder(t) }); }); return { games }; }
const melde = d => { const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("chronik", d); };

// ---------- Screenshot im laufenden Spiel ----------
function frei(d, n) { const e = path.extname(n), b = path.basename(n, e); let f = path.join(d, n); for (let i = 2; fs.existsSync(f); i++) f = path.join(d, b + " (" + i + ")" + e); return f; }
function ablegen(title, jpeg) { // auch vom Schnellmenü benutzt (konsole.js)
  if (!H.titles().includes(title)) throw new Error("Dieses Spiel gibt es nicht.");
  const d = new Date(), z = n => String(n).padStart(2, "0"), name = d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + "." + z(d.getMinutes()) + "." + z(d.getSeconds()) + ".jpg";
  fs.mkdirSync(dir(title), { recursive: true }); fs.writeFileSync(frei(dir(title), name), jpeg); return true;
}
async function foto() {
  const r = RUNS[RUNS.length - 1]; if (!r || busy) return; busy = true;
  try {
    const m = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), f = m.scaleFactor || 1;
    const L = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(m.size.width * f), height: Math.round(m.size.height * f) } });
    const s = L.find(x => x.display_id === String(m.id)) || L[0]; if (!s || s.thumbnail.isEmpty()) throw new Error("Der Bildschirm ließ sich nicht aufnehmen.");
    ablegen(r.title, s.thumbnail.toJPEG(90)); shell.beep(); melde({ title: r.title, shot: true });
  } catch (e) { console.error("Screenshot: " + e.message); melde({ title: r.title, error: e.message }); }
  busy = false;
}
function taste() { try { const an = globalShortcut.isRegistered(KEY); if (RUNS.length && !an) globalShortcut.register(KEY, foto); else if (!RUNS.length && an) globalShortcut.unregister(KEY); } catch (e) {} }
// Ein Spiel wurde gestartet: Nur solange eins läuft, gehört die Tastenkombination dem Launcher
function run(ch, title) {
  if (!ch || !H.titles().includes(title)) return; const r = { title }; RUNS.push(r); taste();
  const vorher = lesen()[title], alt = eins(title, vorher, QUESTS.summen([title])[title]).done;
  const weg = () => { const i = RUNS.indexOf(r); if (i < 0) return; RUNS.splice(i, 1); taste();
    try { const e = eins(title, lesen()[title], QUESTS.summen([title])[title]); if (!alt && e.auto) schreiben(title, x => { x.date = new Date().toISOString(); }); } catch (e) { console.error("Chronik: " + e.message); } melde({ title }); };
  ch.on("exit", weg); ch.on("error", weg);
}

function init(h) {
  H = h; const on = (n, f) => ipcMain.handle(n, (_, t, ...a) => { if (n !== "chronik-info" && !H.titles().includes(t)) throw new Error("Dieses Spiel gibt es nicht."); return f(t, ...a); });
  on("chronik-info", info);
  on("chronik-done", (t, v) => schreiben(t, x => { x.done = v ? 1 : 0; if (v) x.date = new Date().toISOString(); else delete x.date; }));
  on("chronik-open", t => { fs.mkdirSync(dir(t), { recursive: true }); return shell.openPath(dir(t)); });
  on("chronik-add", async t => {
    const r = await dialog.showOpenDialog(H.win(), { properties: ["openFile", "multiSelections"], title: "Screenshots wählen", filters: [{ name: "Bilder", extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"] }] });
    if (r.canceled) return 0; const L = r.filePaths.filter(f => BILD.test(f)); fs.mkdirSync(dir(t), { recursive: true });
    for (const f of L) await fs.promises.copyFile(f, frei(dir(t), path.basename(f))); return L.length;
  });
  on("chronik-del", async (t, name) => { if (!bilder(t).some(b => b.name === name)) throw new Error("Das Bild ist nicht mehr da."); await shell.trashItem(path.join(dir(t), name)); });
}
module.exports = { init, run, ablegen, _test: { foto, eins } };
