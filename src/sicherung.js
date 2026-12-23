// Sicherungskopien aller Spielstände (Kai: Spielstände dürfen nie verloren gehen).
// Neben dem Saves-Ordner liegt „Saves-Sicherungen“ mit demselben Aufbau, dazu ein Ordner pro Zeitpunkt:
//   Saves\Ocarina of Time\Koop\file1.sav  ->  Saves-Sicherungen\Ocarina of Time\Koop\2026-12-23 20-12-21\file1.sav
// Gesichert wird beim Öffnen des Launchers, vor jedem Spielstart, nach dem Spiel, vor dem Löschen und alle 5 Minuten, immer nur was sich geändert hat.
// Zurückholen: Spiel schließen und die Datei aus dem Zeit-Ordner wieder in den Saves-Ordner kopieren.
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises;
const DIRS = require("./dirs.js");
const EVERY = 5 * 60000, NEWEST = 20, H = 3600e3, DAY = 24 * H, BIG = 300e6;
const STAMP = /^\d{4}-\d\d-\d\d \d\d-\d\d-\d\d$/;
// Diese Ordner gehören zusammen (mehrere Dateien = ein Spielstand) und werden als Ganzes gesichert: Dolphin, Azahar, Cemu, Savestates
const WHOLE = /^(GameCube|Wii|EUR|USA|JAP|Savestates|[0-9a-f]{8}|[0-9a-f]{16})$/i;
const SKIP = /(\.(tmp|neu|boat2frendian-tmp|vor-online-sitzung)|^desktop\.ini|^thumbs\.db)$/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let X = { log: () => {}, fail: () => {} }, timer = null, queue = Promise.resolve();

function root() { const s = path.resolve(DIRS.get("saves")), up = path.dirname(s); return up === s ? path.join(s, "Saves-Sicherungen") : path.join(up, path.basename(s) + "-Sicherungen"); }
function stampOf(t) { const d = new Date(t), z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + "-" + z(d.getMinutes()) + "-" + z(d.getSeconds()); }
const timeOf = s => { const m = s.match(/\d+/g).map(Number); return new Date(m[0], m[1] - 1, m[2], m[3], m[4], m[5]).getTime(); };
const ls = async d => { try { return await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return []; } };

// Alles, was einzeln gesichert wird: { rel: Ordner im Saves-Ordner, name }
async function units(abs, rel, out) {
  for (const e of await ls(abs)) {
    if (e.isSymbolicLink() || !rel && (e.name === "Gelöscht" || e.name === "Saves-Sicherungen")) continue;
    if (e.isDirectory() && !(rel && WHOLE.test(e.name))) await units(path.join(abs, e.name), path.join(rel, e.name), out);
    else if ((e.isDirectory() || e.isFile()) && rel && !SKIP.test(e.name)) out.push({ rel, name: e.name });
  }
  return out;
}
// Dateien eines Spielstands mit Größe und Änderungszeit. Leere Dateien zählen nicht: Die entstehen bei Abstürzen.
async function files(p, rel = "") {
  let s; try { s = await fsp.lstat(p); } catch (e) { return []; }
  if (s.isFile()) return s.size ? [{ rel, size: s.size, t: s.mtimeMs }] : [];
  const out = []; if (s.isDirectory()) for (const e of await ls(p)) if (!SKIP.test(e.name)) out.push(...await files(path.join(p, e.name), rel ? rel + "/" + e.name : e.name)); return out;
}
async function same(a, A, b, B) {
  if (A.length !== B.length) return false; const m = new Map(B.map(x => [x.rel, x]));
  for (const x of A) { const y = m.get(x.rel); if (!y || y.size !== x.size) return false; }
  for (const x of A) if (Math.abs(m.get(x.rel).t - x.t) >= 2) { const [p, q] = await Promise.all([fsp.readFile(path.join(a, x.rel)), fsp.readFile(path.join(b, x.rel))]); if (!p.equals(q)) return false; }
  return true;
}
// Wem gehört die Datei? (SoH und 2S2H) Legt man auf demselben Platz eine neue an, bleibt die letzte Sicherung der alten für immer.
async function whose(p) { if (!/\.(sav|json)$/i.test(p)) return ""; try { const t = await fsp.readFile(p, "utf8"); if (t[0] !== "{") return ""; const m = t.match(/"fileCreatedAt"\s*:\s*(\d+)/); return m ? m[1] : ""; } catch (e) { return ""; } }

const PINS = () => path.join(root(), "immer-behalten.json");
async function pins() { try { const j = JSON.parse(await fsp.readFile(PINS(), "utf8")); return Array.isArray(j) ? new Set(j) : new Set(); } catch (e) { return new Set(); } }
async function pin(set, key) { if (set.has(key)) return; set.add(key); await fsp.mkdir(root(), { recursive: true }); await fsp.writeFile(PINS() + ".tmp", JSON.stringify([...set], null, 1)); await fsp.rename(PINS() + ".tmp", PINS()); }

// Was bleibt: die 20 neuesten, dann eine pro Stunde (2 Tage), eine pro Tag (60 Tage), eine pro Monat (immer) und alle angehefteten
function keep(stamps, now, pinned) {
  const out = new Set(), seen = new Set();
  stamps.forEach((s, i) => { const age = now - timeOf(s), k = age < 2 * DAY ? s.slice(0, 13) : age < 60 * DAY ? s.slice(0, 10) : s.slice(0, 7);
    if (i < NEWEST || pinned(s) || !seen.has(k)) out.add(s); seen.add(k); });
  return out;
}
async function drop(dir, s, name) { await fsp.rm(path.join(dir, s, name), { recursive: true, force: true }); await fsp.rmdir(path.join(dir, s)).catch(() => {}); }

async function one(u, stamp, have, P) {
  const src = path.join(DIRS.get("saves"), u.rel, u.name), dir = path.join(root(), u.rel), all = have.filter(x => x.names.has(u.name)).map(x => x.s), last = all[0];
  let A = await files(src); if (!A.length) return false;
  if (last && await same(src, A, path.join(dir, last, u.name), await files(path.join(dir, last, u.name)))) return false;
  if (last) { const a = await whose(path.join(dir, last, u.name)); if (a && a !== await whose(src)) await pin(P, path.join(u.rel, last, u.name).split(path.sep).join("/")); }
  const dst = path.join(dir, stamp, u.name), tmp = dst + ".teil"; await fsp.mkdir(path.dirname(dst), { recursive: true });
  try {
    for (let i = 0; ; i++) { // Speichert das Spiel gerade, nochmal kopieren: nie eine halbe Datei sichern
      await fsp.rm(tmp, { recursive: true, force: true }); let err = null;
      try { for (const f of A) { const to = path.join(tmp, f.rel); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.copyFile(path.join(src, f.rel), to); await fsp.utimes(to, f.t / 1000, f.t / 1000); } } catch (e) { err = e; }
      const B = await files(src), still = !err && A.length === B.length && A.every((x, k) => x.rel === B[k].rel && x.size === B[k].size && x.t === B[k].t);
      if (still) break; if (i >= 5) throw err || new Error("Der Spielstand wird gerade geschrieben."); await sleep(400); A = B; if (!A.length) return false;
    }
    await fsp.rename(tmp, dst);
  } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); await fsp.rmdir(path.dirname(dst)).catch(() => {}); }
  // Aufräumen nur hier, wenn gerade eine neue Sicherung dazukam. Zu einem gelöschten Spielstand kommt keine mehr, also bleibt da alles liegen.
  const L = [stamp, ...all], pinned = s => P.has(path.join(u.rel, s, u.name).split(path.sep).join("/")), K = keep(L, Date.now(), pinned), rest = L.filter(s => K.has(s));
  const size = A.reduce((n, x) => n + x.size, 0); while (rest.length > 3 && rest.length * size > BIG) { const i = rest.findLastIndex((s, k) => k >= 3 && !pinned(s)); if (i < 0) break; K.delete(rest[i]); rest.splice(i, 1); }
  for (const s of L) if (!K.has(s)) await drop(dir, s, u.name);
  return true;
}
async function runNow(title) {
  const base = DIRS.get("saves"), L = await units(title ? path.join(base, title) : base, title || "", []), dirs = new Map(), P = await pins(), errs = [];
  let n = 0, stamp = stampOf(Date.now());
  for (const u of L) {
    if (!dirs.has(u.rel)) { const d = path.join(root(), u.rel), have = []; for (const e of await ls(d)) if (e.isDirectory() && STAMP.test(e.name)) have.push({ s: e.name, names: new Set((await fsp.readdir(path.join(d, e.name)).catch(() => []))) }); dirs.set(u.rel, have.sort((a, b) => a.s < b.s ? 1 : -1)); }
    const have = dirs.get(u.rel); if (have[0] && have[0].s >= stamp && have[0].names.has(u.name)) { await sleep(1100); stamp = stampOf(Date.now()); }
    try { if (await one(u, stamp, have, P)) n++; } catch (e) { errs.push(path.join(u.rel, u.name) + ": " + e.message); }
  }
  if (n) X.log(n + " Spielstand-Sicherung(en) angelegt");
  if (errs.length) { console.error("Sicherung:", errs.join(" · ")); X.fail(errs); }
  return n;
}
// title: nur dieses Spiel (Ordnername im Saves-Ordner). Läuft nacheinander und wirft nie: Eine fehlende Sicherung hält kein Spiel auf.
function run(title) { const p = queue.then(() => runNow(title)).catch(e => { console.error("Sicherung:", e); X.fail([e.message]); return 0; }); queue = p; return p; }
// vor dem Spielstart: höchstens so lange warten, auch wenn beim ersten Mal viel zu kopieren ist
const soon = (title, ms) => Promise.race([run(title), sleep(ms || 10000)]);
function init(o) { X = Object.assign(X, o); clearInterval(timer); timer = setInterval(() => run(), Number(process.env.ZL_SICHERUNG_MS) || EVERY); if (timer.unref) timer.unref(); }
module.exports = { init, run, soon, root, keep, stampOf };
