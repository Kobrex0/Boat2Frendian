// Online-Räume zurücksetzen und Online-Spielstände löschen.
// Jeder Spielstart aus einem Raum wird hier vermerkt (Programm und dazugehöriger Spielstand). Setzt der Host den Raum zurück,
// schließt jeder Launcher sein Spiel und löscht auf Wunsch genau diese Spielstände. Normale Spielstände liegen nie in diesen Ordnern.
// Die Liste steht auch in einer Datei: So klappt das Zurücksetzen noch, wenn ein Launcher zwischendurch neu gestartet wurde.
// resets = ein Buchstabe pro Zurücksetzen im Raum: "k" Spielstände behalten, "d" löschen. Ein Start mit n gehört also zu resets[n].
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises, { execFile } = require("child_process");
const DIRS = require("./dirs.js");
const SUB = ["Koop", "Rennen", "Online"]; // nur hier darf gelöscht werden: Saves\<Spiel>\<einer davon>
const sleep = ms => new Promise(r => setTimeout(r, ms));
let X = null, rooms = {}, ids = 0;
const procs = new Map(), queue = {};

// o: { file, trash(path), closeGba(), games(), log(text) }
function init(o) { X = o; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); if (j && typeof j === "object" && !Array.isArray(j)) rooms = j; } catch (e) {} }
function store() {
  const k = Object.keys(rooms).sort((a, b) => (rooms[b].at || 0) - (rooms[a].at || 0)); k.slice(20).forEach(c => delete rooms[c]);
  try { fs.writeFileSync(X.file + ".tmp", JSON.stringify(rooms)); fs.renameSync(X.file + ".tmp", X.file); } catch (e) { console.error(e); }
}
// { code, n } aus dem Raum prüfen
function ref(r) { return r && typeof r === "object" && /^[A-Z0-9]{6}$/.test(r.code) && Number.isInteger(r.n) && r.n >= 0 ? { code: r.code, n: r.n } : null; }
// Wurde der Raum zurückgesetzt, während das Spiel noch vorbereitet wurde? Dann darf es nicht mehr aufgehen.
function check(r) { if (r && rooms[r.code] && r.n < (rooms[r.code].n || 0)) throw new Error("Der Raum wurde inzwischen zurückgesetzt."); }
const rel = p => path.relative(DIRS.get("saves"), p).split(path.sep).join("/");
// run: { title, dirs: [Ordner], files: [Dateien], slots: Ordner mit file1.sav …, gba, own } – ch = laufendes Programm
function track(r, run, ch, exe) {
  if (!r) return; const room = rooms[r.code] = rooms[r.code] || { n: r.n, runs: [] }; room.at = Date.now();
  const x = { id: Date.now() + "-" + (++ids), n: r.n, t0: Date.now(), title: run.title, dirs: (run.dirs || []).map(rel), files: (run.files || []).map(rel) };
  if (run.slots) x.slots = rel(run.slots); if (run.gba) x.gba = true; if (run.own) x.own = true;
  if (ch && ch.pid) { x.pid = ch.pid; x.exe = exe; procs.set(x.id, ch); }
  room.runs.push(x); store();
}

// ---- Programm schließen ----
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { windowsHide: true }, (e, out) => res(String(out || ""))));
const pidUp = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
// Nach einem Neustart des Launchers kann die Prozessnummer längst einem anderen Programm gehören
async function samePid(pid, exe) {
  if (!pid || !exe || !pidUp(pid)) return false;
  if (process.platform === "win32") return (await run("tasklist", ["/FI", "PID eq " + pid, "/FO", "CSV", "/NH"])).toLowerCase().includes('"' + path.basename(exe).toLowerCase() + '"');
  return (await run("ps", ["-o", "args=", "-p", String(pid)])).includes(exe);
}
async function close(x) {
  const ch = procs.get(x.id), up = () => ch ? ch.exitCode === null && ch.signalCode === null : pidUp(x.pid);
  if (ch ? !up() : !(await samePid(x.pid, x.exe))) return false;
  const win = process.platform === "win32", wait = async ms => { for (const e = Date.now() + ms; up() && Date.now() < e;) await sleep(100); return !up(); };
  // erst höflich (das Programm sichert noch seine Einstellungen), nach 4 Sekunden erzwingen, z. B. wenn es „Wirklich beenden?“ fragt
  if (win) await run("taskkill", ["/PID", String(x.pid)]); else try { process.kill(x.pid, "SIGTERM"); } catch (e) {}
  if (!(await wait(4000))) { if (win) await run("taskkill", ["/F", "/T", "/PID", String(x.pid)]); else try { process.kill(x.pid, "SIGKILL"); } catch (e) {}
    if (!(await wait(5000))) throw new Error(x.title + " ließ sich nicht schließen. Bitte schließ es von Hand."); }
  await sleep(300); // Aufräumen nach dem Beenden (Einstellungen, Verknüpfungen) abwarten
  return true;
}

// ---- Löschen ----
function safe(r) {
  const p = String(r).split("/"), root = DIRS.get("saves"), full = path.resolve(root, ...p);
  if (p.length < 3 && !(p.length === 2 && p[1] === "Online") || !SUB.includes(p[1]) || p.some(s => !s || s === "." || s === "..") || rel(full) !== p.join("/")) throw new Error("Kein Online-Spielstand: " + r);
  return full;
}
function filesIn(p) { let s; try { s = fs.lstatSync(p); } catch (e) { return []; } if (!s.isDirectory()) return [{ p, t: s.mtimeMs }]; try { return fs.readdirSync(p).flatMap(n => filesIn(path.join(p, n))); } catch (e) { return []; } }
// In den Papierkorb. Geht das nicht (z. B. Laufwerk ohne Papierkorb), nach Saves\Gelöscht verschieben.
async function del(r) {
  const p = safe(r); if (!fs.existsSync(p)) return 0; const n = filesIn(p).length; let err;
  for (let i = 0; i < 6; i++) { // direkt nach dem Schließen kann Windows die Datei noch kurz sperren
    try { await X.trash(p); if (!fs.existsSync(p)) return n; } catch (e) { err = e; }
    if (process.platform !== "win32") break; await sleep(500);
  }
  try { const d = path.join(DIRS.get("saves"), "Gelöscht", new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-") + " " + (++ids), r); await fsp.mkdir(path.dirname(d), { recursive: true }); await fsp.rename(p, d); return n; }
  catch (e) { throw new Error("Spielstand ließ sich nicht löschen (" + (e.code || (err && err.message) || e.message) + "): " + r); }
}
const slotFiles = (r, since) => { const d = safe(r + "/x").slice(0, -2); let L = []; try { L = fs.readdirSync(d); } catch (e) {} return L.filter(n => /^file\d/i.test(n) && fs.statSync(path.join(d, n)).mtimeMs >= since).map(n => r + "/" + n); };
const seedOf = r => (String(r).match(/\/Koop\/(?:Fenster \d+\/)?Randomizer (\d+)$/) || [])[1];

// -> { missed, closed, files, seeds, own, wanted, errors }. Was nicht geklappt hat, bleibt vermerkt, dann hilft ein neuer Versuch.
async function resetNow(code, resets) {
  const out = { missed: false, closed: 0, files: 0, seeds: [], own: false, wanted: false, errors: [] }, room = rooms[code]; if (!room) return out;
  const L = room.runs.filter(x => x.n < resets.length), bad = new Set(); out.missed = L.length > 0;
  if (L.some(x => x.gba)) { try { if (await X.closeGba()) out.closed++; } catch (e) { out.errors.push(e.message); L.forEach(x => x.gba && bad.add(x)); } }
  for (const x of L) { try { if (await close(x)) out.closed++; procs.delete(x.id); } catch (e) { bad.add(x); out.errors.push(e.message); } }
  // Solange noch ein Spiel aus dem Raum offen ist, nichts löschen: Es würde den Spielstand gleich wieder schreiben
  if (!bad.size && X.backup && L.some(x => resets[x.n] === "d")) await X.backup(); // vor dem Löschen alles sichern
  if (!bad.size) for (const x of L) {
    if (resets[x.n] !== "d") continue; out.wanted = true; if (x.own) out.own = true;
    try { for (const r of [...x.dirs, ...x.files, ...(x.slots ? slotFiles(x.slots, x.t0 - 2000) : [])]) { out.files += await del(r); if (seedOf(r)) out.seeds.push(seedOf(r)); } }
    catch (e) { bad.add(x); out.errors.push(e.message); }
  }
  room.runs = room.runs.filter(x => x.n >= resets.length || (bad.size && L.includes(x))); store();
  X.log("Raum zurückgesetzt: " + out.closed + " Programm(e) geschlossen, " + out.files + " Datei(en) gelöscht" + (out.errors.length ? ", Fehler: " + out.errors.join(" · ") : ""));
  return out;
}
function reset(o) {
  const code = o && String(o.code), resets = o && String(o.resets); if (!/^[A-Z0-9]{6}$/.test(code) || !/^[kd]{1,500}$/.test(resets)) return Promise.reject(new Error("Ungültige Raum-Daten."));
  const room = rooms[code] = rooms[code] || { n: 0, runs: [], at: Date.now() }; room.n = Math.max(room.n || 0, resets.length);
  const p = (queue[code] || Promise.resolve()).then(() => resetNow(code, resets)); queue[code] = p.catch(() => {}); return p;
}

// ---- Online-Spielstände von Hand löschen (Seite Online-Räume) ----
function list() {
  const root = DIRS.get("saves"), out = [], ls = p => { try { return fs.readdirSync(p, { withFileTypes: true }); } catch (e) { return []; } };
  const add = (title, name, rels) => { const f = rels.flatMap(r => filesIn(safe(r))); if (f.length) out.push({ id: rels.join("|"), title, name, seed: seedOf(rels[0]) || "", at: Math.max(...f.map(y => y.t)) }); };
  X.games().forEach(g => {
    const base = path.join(root, g.dir), b = g.dir + "/";
    (function koop(sub, extra) { // auch Koop/Majora-Masken und Koop/Fenster 2 (zweites Launcher-Fenster)
      const L = ls(path.join(root, b + sub)), slots = {}; L.forEach(e => { const m = e.isFile() && e.name.match(/^file(\d)/i); if (m) (slots[m[1]] = slots[m[1]] || []).push(b + sub + "/" + e.name); });
      Object.keys(slots).sort().forEach(n => add(g.t, "Koop" + extra + ", Datei " + n, slots[n]));
      L.filter(e => e.isDirectory()).forEach(e => { const m = e.name.match(/^Randomizer (\d+)$/); if (m) add(g.t, "Koop-Randomizer" + extra + ", Seed " + m[1], [b + sub + "/" + e.name]);
        else if (/^Fenster \d+$/.test(e.name)) koop(sub + "/" + e.name, extra + ", " + e.name); else if (e.name === "Majora-Masken") koop(sub + "/" + e.name, extra + " mit Majora-Masken"); });
    })("Koop", "");
    if (g.online === "gba") {
      const on = ls(path.join(base, "Online")), files = on.filter(e => e.isFile()).map(e => e.name);
      add(g.t, "Online, dein eigener Spielstand als Host", [b + "Online/Host"].filter(r => fs.existsSync(path.join(root, r))));
      files.filter(n => /\.sav$/i.test(n)).forEach(n => add(g.t, "Online, Mitspieler " + n.slice(0, -4), files.filter(y => y === n || y === n + ".vor-online-sitzung").map(y => b + "Online/" + y)));
    } else if (g.online) add(g.t, "Online", [b + "Online"]);
    const races = ls(path.join(base, "Rennen")).filter(e => e.isDirectory()).map(e => b + "Rennen/" + e.name); add(g.t, "Randomizer-Rennen (" + races.length + ")", races);
  });
  return out.sort((x, y) => y.at - x.at);
}
async function remove(id) {
  const e = list().find(x => x.id === id); if (!e) throw new Error("Diesen Spielstand gibt es nicht mehr.");
  if (X.backup) await X.backup(); let n = 0; for (const r of e.id.split("|")) n += await del(r); X.log("Online-Spielstand von Hand gelöscht: " + e.title + ", " + e.name); return { files: n, seed: e.seed };
}
module.exports = { init, ref, check, track, reset, list, remove };
