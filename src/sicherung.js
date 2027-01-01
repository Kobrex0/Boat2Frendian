// Sicherungskopien aller Spielstände (Kai: Spielstände dürfen nie verloren gehen).
// Neben dem Saves-Ordner liegt „Saves-Sicherungen“ mit demselben Aufbau, dazu ein Ordner pro Zeitpunkt:
//   Saves\Ocarina of Time\Koop\file1.sav  ->  Saves-Sicherungen\Ocarina of Time\Koop\2026-12-23 20-12-21\file1.sav
// Gesichert wird beim Öffnen des Launchers, vor jedem Spielstart, nach dem Spiel, vor dem Löschen und alle 5 Minuten, immer nur was sich geändert hat.
// Von jedem Spielstand bleiben die 4 neuesten, dazu die letzte von jedem der letzten 7 Spieltage und der letzten 8 Spielwochen (Kai, 31.12.2026).
// Savestates-Ordner sind groß, dort bleiben nur die 4 neuesten.
// Zurückholen: auf der Spielseite „Notfall-Spielstand“ (list und restore) oder von Hand aus dem Zeit-Ordner in den Saves-Ordner kopieren.
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises;
const DIRS = require("./dirs.js"), { moveTree } = require("./saves.js");
const EVERY = 5 * 60000, NEWEST = 4, DAYS = 7, WEEKS = 8;
const STAMP = /^\d{4}-\d\d-\d\d \d\d-\d\d-\d\d$/;
// Diese Ordner gehören zusammen (mehrere Dateien = ein Spielstand) und werden als Ganzes gesichert: Dolphin, Azahar, Cemu, Savestates
const WHOLE = /^(GameCube|Wii|EUR|USA|JAP|Savestates|[0-9a-f]{8}|[0-9a-f]{16})$/i;
const SKIP = /(\.(tmp|neu|boat2frendian-tmp|vor-online-sitzung)|^desktop\.ini|^thumbs\.db)$/i;
const CALM = 700; // so lange (ms) darf ein Spiel zuletzt nichts geschrieben haben: Manche schreiben eine Datei in mehreren Schritten
const sleep = ms => new Promise(r => setTimeout(r, ms));
let X = { log: () => {}, fail: () => {}, games: null }, timer = null, queue = Promise.resolve();

function root() { const s = path.resolve(DIRS.get("saves")), up = path.dirname(s); return up === s ? path.join(s, "Saves-Sicherungen") : path.join(up, path.basename(s) + "-Sicherungen"); }
function stampOf(t) { const d = new Date(t), z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + "-" + z(d.getMinutes()) + "-" + z(d.getSeconds()); }
const ls = async d => { try { return await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return []; } };

// Alles, was einzeln gesichert wird: { rel: Ordner im Saves-Ordner, name }
// Hat Kai als Saves-Ordner einen gewählt, in dem noch anderes liegt (z. B. ein ganzes Laufwerk), werden nur die Ordner der Spiele gesichert (X.games)
async function units(abs, rel, out) {
  const only = !rel && X.games && X.games();
  for (const e of await ls(abs)) {
    if (e.isSymbolicLink() || !rel && (e.name === "Gelöscht" || e.name === "Alte Spielstände" || e.name === "Saves-Sicherungen" || only && !only.some(n => n.toLowerCase() === e.name.toLowerCase()))) continue;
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
async function pin(set, key) { if (set.has(key)) return; for (const k of await pins()) set.add(k); set.add(key); /* ein zweites Fenster kann inzwischen etwas angeheftet haben */ await fsp.mkdir(root(), { recursive: true }); await fsp.writeFile(PINS() + ".tmp", JSON.stringify([...set], null, 1)); await fsp.rename(PINS() + ".tmp", PINS()); }

// Montag der Woche, in der ein Zeit-Ordner liegt
function weekOf(s) { const [y, m, d] = s.slice(0, 10).split("-").map(Number), t = new Date(Date.UTC(y, m - 1, d)); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); }
// Was bleibt: die 4 neuesten, je eine pro Tag und Woche und alle angehefteten (stamps: neueste zuerst). Gezählt werden nur Tage mit Sicherung:
// Wer lange nicht spielt, verliert dadurch nichts.
function keep(stamps, pinned, name) {
  const K = new Set(stamps.filter((s, i) => i < NEWEST || pinned(s))); if (/^Savestates$/i.test(name || "")) return K;
  for (const [n, of] of [[DAYS, s => s.slice(0, 10)], [WEEKS, weekOf]]) { const seen = new Set(); for (const s of stamps) { const k = of(s); if (seen.has(k)) continue; if (seen.size === n) break; seen.add(k); K.add(s); } }
  return K;
}
async function drop(dir, s, name) { await fsp.rm(path.join(dir, s, name), { recursive: true, force: true }); await fsp.rmdir(path.join(dir, s)).catch(() => {}); }

// Aufräumen nur, solange es den Spielstand noch gibt. Zu einem gelöschten kommt nichts mehr dazu, also bleibt da alles liegen.
async function tidy(u, dir, L, P) { const K = keep(L, s => P.has(path.join(u.rel, s, u.name).split(path.sep).join("/")), u.name); for (const s of L) if (!K.has(s)) await drop(dir, s, u.name); }
async function one(u, stamp, have, P) {
  const src = path.join(DIRS.get("saves"), u.rel, u.name), dir = path.join(root(), u.rel), all = have.filter(x => x.names.has(u.name)).map(x => x.s), last = all[0];
  let A = await files(src); if (!A.length) return false;
  // Steht genau dieser Stand schon in einer der Sicherungen (nichts geändert oder gerade zurückgeholt), verdrängt er keine andere
  const K = keep(all, s => P.has(path.join(u.rel, s, u.name).split(path.sep).join("/")), u.name);
  for (const s of all) { if (!K.has(s)) continue; const b = path.join(dir, s, u.name); if (await same(src, A, b, await files(b))) { await tidy(u, dir, all, P); return false; } }
  if (last) { const a = await whose(path.join(dir, last, u.name)); if (a && a !== await whose(src)) await pin(P, path.join(u.rel, last, u.name).split(path.sep).join("/")); }
  const dst = path.join(dir, stamp, u.name), tmp = dst + "." + process.pid + ".teil"; await fsp.mkdir(path.dirname(dst), { recursive: true });
  try {
    for (let i = 0; ; i++) { // Speichert das Spiel gerade, nochmal kopieren: nie eine halbe Datei sichern
      await fsp.rm(tmp, { recursive: true, force: true }); let err = null;
      try { for (const f of A) { const to = path.join(tmp, f.rel); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.copyFile(path.join(src, f.rel), to); await fsp.utimes(to, f.t / 1000, f.t / 1000); } } catch (e) { err = e; }
      const B = await files(src), age = Date.now() - Math.max(0, ...B.map(x => x.t)), quiet = i >= 4 || age < 0 || age >= CALM, still = !err && quiet && A.length === B.length && A.every((x, k) => x.rel === B[k].rel && x.size === B[k].size && x.t === B[k].t);
      if (still) break; if (i >= 5) throw err || new Error("Der Spielstand wird gerade geschrieben."); await sleep(400); A = B; if (!A.length) return false;
    }
    // Ein zweites Launcher-Fenster kann im selben Moment dieselbe Sicherung angelegt haben
    try { await fsp.rename(tmp, dst); } catch (e) { if (!(await files(dst)).length) throw e; }
  } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); await fsp.rmdir(path.dirname(dst)).catch(() => {}); }
  await tidy(u, dir, [stamp, ...all], P);
  return true;
}
// Inhalt eines Zeit-Ordners. Reste einer abgebrochenen Sicherung (Launcher währenddessen beendet) kommen nach einem Tag weg.
async function leftovers(d, s) {
  const L = await fsp.readdir(d).catch(() => []), old = s < stampOf(Date.now() - 864e5);
  for (const n of L) if (old && /\.teil$/.test(n)) await fsp.rm(path.join(d, n), { recursive: true, force: true }).catch(() => {});
  return L.filter(n => !/\.teil$/.test(n));
}
async function runNow(title, bad) { // bad: sammelt Fehler für restore
  const base = DIRS.get("saves"), L = await units(title ? path.join(base, title) : base, title || "", []), dirs = new Map(), P = await pins(), errs = [];
  let n = 0, stamp = stampOf(Date.now());
  for (const u of L) {
    if (!dirs.has(u.rel)) { const d = path.join(root(), u.rel), have = []; for (const e of await ls(d)) if (e.isDirectory() && STAMP.test(e.name)) have.push({ s: e.name, names: new Set(await leftovers(path.join(d, e.name), e.name)) }); dirs.set(u.rel, have.sort((a, b) => a.s < b.s ? 1 : -1)); }
    const have = dirs.get(u.rel); if (have[0] && have[0].s >= stamp && have[0].names.has(u.name)) { await sleep(1100); stamp = stampOf(Date.now()); }
    try { if (await one(u, stamp, have, P)) n++; } catch (e) { errs.push(path.join(u.rel, u.name) + ": " + e.message); }
  }
  if (n) X.log(n + " Spielstand-Sicherung(en) angelegt");
  if (errs.length) { console.error("Sicherung:", errs.join(" · ")); X.fail(errs); if (bad) bad.push(...errs); }
  return n;
}
// ---- Notfall: ältere Sicherung zurückholen ----
const HIDE = /^(global\.(sav|json)|.*\.(png|bmp|jpe?g))$/i; // Einstellungen und Bilder sind keine Spielstände
const groupOf = n => /\.json$/i.test(n) ? n.replace(/\.json$/i, "").replace(/backup$/i, "") : n; // 2S2H: file1.json und file1backup.json gehören zusammen
// Alle Spielstände eines Spiels mit ihren Sicherungen, auch gelöschte: [{ rel, name, names, exists, versions: [{ s, t, live, files: { Name: Zeit-Ordner } }] }]
async function listNow(title) {
  const out = [];
  async function walk(rel) {
    const dir = path.join(root(), rel), stamps = [], G = new Map();
    for (const e of await ls(dir)) if (e.isDirectory()) { if (STAMP.test(e.name)) stamps.push(e.name); else await walk(path.join(rel, e.name)); }
    for (const s of stamps.sort().reverse()) for (const e of await ls(path.join(dir, s))) { if (HIDE.test(e.name) || /\.teil$/.test(e.name)) continue; const k = groupOf(e.name), g = G.get(k) || new Map(); G.set(k, g); g.set(e.name, [...(g.get(e.name) || []), s]); }
    for (const [name, m] of G) {
      const names = [...m.keys()].sort((a, b) => a.length - b.length), main = names[0], versions = [], src = path.join(DIRS.get("saves"), rel, main), A = await files(src); let live = false;
      for (const s of m.get(main)) {
        const b = path.join(dir, s, main), B = await files(b); if (!B.length) continue; const eq = !live && A.length > 0 && await same(src, A, b, B).catch(() => false); if (eq) live = true;
        const F = {}; for (const n of names) { const x = n === main ? s : m.get(n).find(y => y <= s); if (x) F[n] = x; }
        versions.push({ s, t: Math.max(...B.map(x => x.t)), live: eq, files: F });
      }
      if (versions.length) out.push({ rel, name, names, exists: A.length > 0, versions });
    }
  }
  await walk(title); return out.sort((a, b) => b.versions[0].t - a.versions[0].t);
}
// Was die Sicherung bei einem ganzen Ordner auslässt (leere Dateien und Ordner), aus dem jetzigen Stand übernehmen
async function fillEmpty(from, to) { for (const e of await ls(from)) { const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) { await fsp.mkdir(b, { recursive: true }); await fillEmpty(a, b); } else if (e.isFile() && !(await fsp.stat(a)).size) await fsp.copyFile(a, b, fs.constants.COPYFILE_EXCL).catch(() => {}); } }
// Jetzigen Stand sichern und erst dann austauschen: j.neu kommt nach j.to. Ohne j.neu (weg) verschwindet j.to nur, die Sicherung hat es ja.
// Klappt etwas nicht, ist alles wieder wie vorher. pinOld: Die Sicherung vom jetzigen Stand bleibt für immer.
async function swap(title, rel, J, pinOld) {
  const bad = []; await runNow(title, bad); const mine = bad.filter(b => J.some(j => b.startsWith(path.join(rel, j.n) + ":")));
  if (mine.length) throw new Error("Der jetzige Spielstand ließ sich nicht sichern, deshalb bleibt alles, wie es ist. " + mine[0]);
  if (pinOld) { const P = await pins(), dir = path.join(root(), rel);
    for (const j of J) { const A = await files(j.to); if (!A.length) continue; let hit = false;
      for (const s of (await ls(dir)).map(e => e.name).filter(n => STAMP.test(n)).sort().reverse()) { const b = path.join(dir, s, j.n); if (await same(j.to, A, b, await files(b))) { await pin(P, path.join(rel, s, j.n).split(path.sep).join("/")); hit = true; break; } }
      if (!hit) throw new Error("Der jetzige Spielstand ließ sich nicht sichern, deshalb bleibt alles, wie es ist."); } }
  const done = [];
  try { for (const j of J) { const had = await fsp.lstat(j.to).then(() => true, () => false); if (had) await fsp.rename(j.to, j.alt); done.push([j, had]); if (!j.weg) await fsp.rename(j.neu, j.to); } }
  catch (e) { for (const [j, had] of done.reverse()) { await fsp.rm(j.to, { recursive: true, force: true }); if (had) await fsp.rename(j.alt, j.to); } throw e; }
  for (const j of J) await fsp.rm(j.alt, { recursive: true, force: true }).catch(() => {});
}
// Für den Abgleich zwischen Geräten (abgleich.js): Spielstand durch einen anderen ersetzen. names: neue Dateien, weg: alte derselben Gruppe, put(name, ziel) schreibt eine
async function replaceNow(title, rel, names, weg, put, pinOld) {
  const dir = path.join(DIRS.get("saves"), rel), J = names.map(n => ({ n })).concat(weg.map(n => ({ n, weg: true })));
  for (const j of J) Object.assign(j, { to: path.join(dir, j.n), neu: path.join(dir, j.n + ".neu.boat2frendian-tmp"), alt: path.join(dir, j.n + ".alt.boat2frendian-tmp") });
  await fsp.mkdir(dir, { recursive: true });
  try {
    for (const j of J) { await fsp.rm(j.neu, { recursive: true, force: true }); await fsp.rm(j.alt, { recursive: true, force: true }); if (j.weg) continue; await put(j.n, j.neu); if ((await fsp.lstat(j.neu)).isDirectory() && (await ls(j.to)).length) await fillEmpty(j.to, j.neu); }
    await swap(title, rel, J, pinOld);
  } finally { for (const j of J) await fsp.rm(j.neu, { recursive: true, force: true }).catch(() => {}); }
}
// Einen Spielstand, der hier nie lag (vom anderen Gerät, nicht ausgewählt), als bleibende Sicherung ablegen
async function asideNow(rel, names, put) {
  const dir = path.join(root(), rel); let s; while (fs.existsSync(path.join(dir, s = stampOf(Date.now())))) await sleep(300); // nie vordatieren: Die nächste Sicherung träfe sonst denselben Ordner
  const P = await pins();
  for (const n of names) { const to = path.join(dir, s, n), tmp = to + "." + process.pid + ".teil"; await fsp.mkdir(path.dirname(to), { recursive: true });
    try { await put(n, tmp); await fsp.rename(tmp, to); } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
    await pin(P, path.join(rel, s, n).split(path.sep).join("/")); }
}
async function restoreNow(title, rel, name, s) {
  const g = (await listNow(title)).find(x => x.rel === rel && x.name === name), v = g && g.versions.find(x => x.s === s); if (!v) throw new Error("Diese Sicherung gibt es nicht mehr.");
  const dir = path.join(DIRS.get("saves"), rel), J = Object.keys(v.files).map(n => ({ n, to: path.join(dir, n), neu: path.join(dir, n + ".neu.boat2frendian-tmp"), alt: path.join(dir, n + ".alt.boat2frendian-tmp") }));
  await fsp.mkdir(dir, { recursive: true });
  try {
    // Erst die gewählte Sicherung danebenlegen: Das Sichern des jetzigen Stands könnte sie als älteste ersetzen
    for (const j of J) { await fsp.rm(j.neu, { recursive: true, force: true }); await fsp.rm(j.alt, { recursive: true, force: true }); await fsp.cp(path.join(root(), rel, v.files[j.n], j.n), j.neu, { recursive: true, preserveTimestamps: true }); if ((await ls(j.to)).length) await fillEmpty(j.to, j.neu); }
    await swap(title, rel, J);
  } finally { for (const j of J) await fsp.rm(j.neu, { recursive: true, force: true }).catch(() => {}); }
  X.log("Notfall-Spielstand zurückgeholt: " + path.join(rel, name) + " von " + s); return v.t;
}
// Der Saves-Ordner ist umgezogen: Die Sicherungen ziehen mit, sonst wäre „Notfall-Spielstand“ leer. Was es dort schon gibt, bleibt, wie es ist.
async function follow(from) {
  const to = root(), oldPins = path.join(from, path.basename(PINS())); if (path.resolve(from).toLowerCase() === to.toLowerCase()) return;
  let P = []; try { P = JSON.parse(await fsp.readFile(oldPins, "utf8")); } catch (e) {}
  if (Array.isArray(P) && P.length) { const have = await pins(); for (const k of P) await pin(have, k); }
  await fsp.rm(oldPins, { force: true }).catch(() => {});
  (function go(a, b) {
    for (const e of fs.readdirSync(a, { withFileTypes: true })) { const x = path.join(a, e.name), y = path.join(b, e.name);
      if (!fs.existsSync(y)) { try { moveTree(x, y); } catch (z) { console.error(z); } } else if (e.isDirectory() && fs.statSync(y).isDirectory() && !STAMP.test(path.basename(a))) go(x, y); }
    try { fs.rmdirSync(a); } catch (e) {} // nur wenn leer
  })(from, to);
}
const inQueue = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
const list = title => inQueue(async () => { await runNow(title); return listNow(title); });
const replace = (...a) => inQueue(() => replaceNow(...a)), aside = (...a) => inQueue(() => asideNow(...a));
const restore = (title, rel, name, s) => inQueue(() => restoreNow(title, rel, name, s));
// title: nur dieses Spiel (Ordnername im Saves-Ordner). Läuft nacheinander und wirft nie: Eine fehlende Sicherung hält kein Spiel auf.
function run(title) { const p = queue.then(() => runNow(title)).catch(e => { console.error("Sicherung:", e); X.fail([e.message]); return 0; }); queue = p; return p; }
// vor dem Spielstart: höchstens so lange warten, auch wenn beim ersten Mal viel zu kopieren ist
const soon = (title, ms) => Promise.race([run(title), sleep(ms || 10000)]);
function init(o) { X = Object.assign(X, o); clearInterval(timer); timer = setInterval(() => run(), Number(process.env.ZL_SICHERUNG_MS) || EVERY); if (timer.unref) timer.unref(); }
module.exports = { units, files, HIDE, groupOf, replace, aside, hold: inQueue, follow, init, list, restore, run, soon, root, keep, stampOf };
