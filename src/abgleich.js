// Spielstände zwischen mehreren Geräten abgleichen, über einen Ordner, den der Nutzer wählt (OneDrive, Dropbox, USB-Stick, Netzlaufwerk).
//   <Ordner>\Boat2Frendian-Abgleich\Ocarina of Time\Koop\file1.sav.b2f\<Gerät>.stand
// Jedes Gerät schreibt nur seine eigene Datei. So legt OneDrive nie „Konfliktkopien“ an, und eine halb geladene Datei fällt an der Prüfsumme auf.
// Jeder Stand trägt einen Zähler pro Gerät (vv). Kennt ein Stand alle Zähler eines anderen, ist er der neuere. Kennen sich beide nicht,
// wurde an zwei Geräten getrennt gespielt: Dann fragt der Launcher, welcher gilt, und der andere kommt in die Sicherungen (Notfall-Spielstand).
// Die Uhrzeit entscheidet nie. Überschrieben wird nur über sicherung.js (erst sichern, dann austauschen). Gelöscht wird nichts, und Löschen wird nicht übertragen.
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises, os = require("os"), crypto = require("crypto"), zlib = require("zlib"), { promisify } = require("util");
const DIRS = require("./dirs.js"), SICHER = require("./sicherung.js"), { folderName } = require("./saves.js");
const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const SUB = "Boat2Frendian-Abgleich", MAGIC = "B2FSTAND1", MAX = 200 * 1048576, EVERY = Number(process.env.ZL_ABGLEICH_MS) || 5 * 60000;
// Bleibt auf dem Gerät: Rennen, Seeds (die Spieldatei dazu gibt es nur hier), das zweite Fenster und Savestates (passen nur zur selben Emulator-Version)
const NOT = /^(Rennen|Fenster \d+|Savestates|Alte Spielstände|Sicherung vor .*)$/i, RANDO = /^Randomizer( \d+)?$/i;
let C = null, ST = null, timer = null, queue = Promise.resolve(), gen = 0, applying = null, last = null;
const later = new Set();
const sleep = ms => new Promise(r => setTimeout(r, ms)), slash = p => p.split(path.sep).join("/"), sha = (h => b => h().update(b).digest("hex"))(() => crypto.createHash("sha256"));
const ls = async d => { try { return await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return []; } };
const dir = () => { const s = C && C.cfg().sync; return s && typeof s.dir === "string" && path.isAbsolute(s.dir) ? s.dir : ""; }, root = () => path.join(dir(), SUB), on = () => !!dir() && !C.second;

// ---- Zähler ----
const leq = (a, b) => Object.keys(a).every(k => a[k] <= (b[k] || 0)), eq = (a, b) => leq(a, b) && leq(b, a);
const merge = (...L) => { const o = {}; for (const v of L) for (const k of Object.keys(v)) o[k] = Math.max(o[k] || 0, v[k]); return o; };

// Was ist zu tun? local: Prüfsumme oder null, S: { vv, hash } vom letzten Mal oder null, R: Stände im Ordner. Rein rechnerisch, ohne Dateien.
function plan(me, local, S, R) {
  let vv = S ? S.vv : {}, hash = S ? S.hash : null;
  if (local && local !== hash) {
    const known = R.filter(r => r.hash === local && !leq(r.vv, vv));
    vv = known.length ? merge(vv, ...known.map(r => r.vv)) : bump(me, R, vv); hash = local;
  }
  if (local) vv = merge(vv, ...R.filter(r => r.hash === local).map(r => r.vv));
  let H = R.filter(r => !leq(r.vv, vv) || eq(r.vv, vv) && r.hash !== hash); // gleicher Zähler, anderer Inhalt: kopierte Installation, also auch fragen
  H = H.filter(h => !H.some(o => o !== h && leq(h.vv, o.vv) && !eq(h.vv, o.vv)));
  const base = { vv, hash };
  if (!H.length) return Object.assign(base, { act: local ? "own" : "none" });
  const one = H.every(h => h.hash === H[0].hash), all = merge(...H.map(h => h.vv));
  if (one && (!local || leq(vv, all) && !eq(vv, all))) return Object.assign(base, { act: "take", from: H[0], vvNew: merge(vv, all) });
  return Object.assign(base, { act: "ask", heads: H.filter((h, i) => H.findIndex(x => x.hash === h.hash) === i) });
}
function bump(me, R, vv) { return Object.assign({}, vv, { [me]: 1 + Math.max(vv[me] || 0, ...R.map(r => r.vv[me] || 0)) }); }

// ---- Was dieses Gerät zuletzt wusste ----
const stFile = () => path.join(C.data, "abgleich.json");
async function writeSafe(f, b) {
  const tmp = f + "." + process.pid + ".teil"; await fsp.mkdir(path.dirname(f), { recursive: true });
  try { const h = await fsp.open(tmp, "w"); try { await h.writeFile(b); await h.sync(); } finally { await h.close(); }
    for (let i = 0; ; i++) try { await fsp.rename(tmp, f); return; } catch (e) { if (i >= 5) throw e; await sleep(300); } // OneDrive oder Virenschutz hält die Datei kurz fest
  } finally { await fsp.rm(tmp, { force: true }).catch(() => {}); }
}
async function load() {
  if (!ST) { try { ST = JSON.parse(await fsp.readFile(stFile(), "utf8")); } catch (e) {} if (!ST || typeof ST !== "object" || !/^[0-9a-f]{12}$/.test(ST.id || "")) ST = { id: crypto.randomBytes(6).toString("hex") }; }
  // Anderer Saves- oder Abgleich-Ordner: nichts Altes annehmen. Gleiche Stände erkennt die Prüfsumme, bei ungleichen wird gefragt.
  const s = path.resolve(DIRS.get("saves")), d = path.resolve(root()); if (ST.saves !== s || ST.dir !== d || !ST.units) Object.assign(ST, { saves: s, dir: d, units: {} });
}
const store = () => writeSafe(stFile(), JSON.stringify(ST));

// ---- Eine Datei pro Stand: Kennung, Kopfzeile (JSON), dann alle Dateien hintereinander (gzip) ----
const okName = n => typeof n === "string" && !!n && n.length < 256 && !/[<>:"/\\|?*\u0000-\u001f]|[. ]$/.test(n), okVV = v => v && typeof v === "object" && Object.keys(v).length > 0 && Object.entries(v).every(([k, n]) => /^[0-9a-f]{12}$/.test(k) && Number.isSafeInteger(n) && n > 0);
function digest(L) { const h = crypto.createHash("sha256"); for (const f of L) { h.update(f.p + "\0" + f.buf.length + "\0"); h.update(f.buf); } return h.digest("hex"); }
async function head(file, rel, name) { // null: unlesbar oder noch nicht ganz angekommen
  let h; try {
    h = await fsp.open(file, "r"); let b = Buffer.alloc(0), a = -1;
    while (b.length < 4 * 1048576) { const x = Buffer.alloc(65536), r = await h.read(x, 0, x.length, b.length); if (!r.bytesRead) break; b = Buffer.concat([b, x.subarray(0, r.bytesRead)]); a = b.indexOf(10, MAGIC.length + 1); if (a > 0) break; }
    if (a < 0 || b.subarray(0, MAGIC.length + 1).toString("latin1") !== MAGIC + "\n") return null;
    const j = JSON.parse(b.subarray(MAGIC.length + 1, a).toString("utf8"));
    // Der Ordner kann mit anderen geteilt sein: nichts annehmen, was aus dem Ordner des Spielstands herausführt
    if (j.rel !== rel || j.name !== name || !okVV(j.vv) || !/^[0-9a-f]{64}$/.test(j.hash) || !Array.isArray(j.files) || !j.files.length || !j.files.every(f => { const s = String(f.p).split("/"); return s.every(okName) && SICHER.groupOf(s[0]) === name && Number.isSafeInteger(f.size) && f.size > 0; }) || j.files.reduce((n, f) => n + f.size, 0) > MAX) return null;
    return { file, at: a + 1, vv: j.vv, hash: j.hash, files: j.files, dev: String(j.dev || ""), who: String(j.who || "Anderes Gerät").slice(0, 60), t: Number(j.t) || 0 };
  } catch (e) { return null; } finally { if (h) await h.close().catch(() => {}); }
}
async function body(r) {
  const b = await fsp.readFile(r.file), raw = await gunzip(b.subarray(r.at), { maxOutputLength: MAX }), L = []; let o = 0;
  for (const f of r.files) { L.push({ p: f.p, t: Number(f.t) || Date.now(), buf: raw.subarray(o, o + f.size) }); o += f.size; }
  if (o !== raw.length || digest(L) !== r.hash) throw new Error("Datei ist noch nicht vollständig angekommen"); return L;
}
const put = L => async (n, to) => { for (const f of L) { const s = f.p.split("/"); if (s[0] !== n) continue; const p = path.join(to, ...s.slice(1)); await fsp.mkdir(path.dirname(p), { recursive: true }); await fsp.writeFile(p, f.buf); await fsp.utimes(p, f.t / 1000, f.t / 1000); } };
const tops = L => [...new Set(L.map(f => (f.p || f).split("/")[0]))];

// ---- Hier auf dem Gerät ----
const skips = (title, rel, name) => rel.split("/").slice(1).concat(name).some(x => NOT.test(x)) || SICHER.HIDE.test(name) || rel.split("/").some(x => RANDO.test(x)) && !C.fixedRando(title);
async function mine(title) { // Map: Schlüssel -> { rel, name, names, list }
  const out = new Map(), d = folderName(title);
  for (const u of await SICHER.units(path.join(DIRS.get("saves"), d), d, [])) {
    const rel = slash(u.rel), name = SICHER.groupOf(u.name), key = rel + "/" + name; if (skips(title, rel, u.name)) continue;
    const L = (await SICHER.files(path.join(DIRS.get("saves"), u.rel, u.name))).map(f => ({ p: f.rel ? u.name + "/" + f.rel : u.name, size: f.size, t: f.t })); if (!L.length) continue;
    const x = out.get(key) || { rel, name, list: [] }; x.list.push(...L); out.set(key, x);
  }
  for (const x of out.values()) { x.list.sort((a, b) => a.p < b.p ? -1 : 1); x.sig = sha(JSON.stringify(x.list)); x.names = tops(x.list); x.t = Math.max(...x.list.map(f => f.t)); x.size = x.list.reduce((n, f) => n + f.size, 0); } return out;
}
async function read(x) { const L = []; for (const f of x.list) L.push({ p: f.p, t: f.t, buf: await fsp.readFile(path.join(DIRS.get("saves"), ...x.rel.split("/"), ...f.p.split("/"))) }); return L; }
async function theirs(title) {
  const out = new Map(), d = folderName(title);
  await (async function go(p, rel) { for (const e of await ls(p)) { if (!e.isDirectory()) continue; if (!/\.b2f$/.test(e.name)) { await go(path.join(p, e.name), rel + "/" + e.name); continue; }
    const name = e.name.slice(0, -4); if (skips(title, rel, name)) continue; const L = []; let bad = 0;
    for (const f of await ls(path.join(p, e.name))) if (/\.stand$/.test(f.name)) { const h = await head(path.join(p, e.name, f.name), rel, name); if (h) L.push(h); else bad++; }
    out.set(rel + "/" + name, { rel, name, L, bad }); } })(path.join(root(), d), d); return out;
}
async function publish(x, vv, hash, L) {
  const f = path.join(root(), ...x.rel.split("/"), x.name + ".b2f", ST.id + ".stand"), old = await head(f, x.rel, x.name); if (old && old.hash === hash && eq(old.vv, vv)) return false;
  L = L || await read(x); if (digest(L) !== hash) throw new Error("Der Spielstand wird gerade geschrieben");
  const j = { rel: x.rel, name: x.name, dev: ST.id, who: C.cfg().sync.name || os.hostname(), t: x.t, vv, hash, files: L.map(f => ({ p: f.p, size: f.buf.length, t: f.t })) };
  await writeSafe(f, Buffer.concat([Buffer.from(MAGIC + "\n" + JSON.stringify(j) + "\n"), await gzip(Buffer.concat(L.map(f => f.buf)))])); return true;
}
const newId = () => { ST.id = crypto.randomBytes(6).toString("hex"); };
const wayOf = rel => rel.split("/").slice(1).join(" · ") || "Normal";
async function take(title, x, names, r, vv, pinOld) { // Stand r übernehmen; names: Dateien, die hier jetzt liegen
  const L = await body(r), n = tops(L); await SICHER.replace(folderName(title), path.join(...x.rel.split("/")), n, names.filter(y => !n.includes(y)), put(L), pinOld);
  ST.units[x.rel + "/" + x.name] = { vv, hash: r.hash }; await store(); return L;
}

async function runNow(only, my) {
  const res = { t: Date.now(), took: [], sent: 0, wait: [], err: "" }, old = last, stop = () => my !== gen;
  if (!on()) return null; if (C.busy()) return null;
  try { if (!(await fsp.stat(dir())).isDirectory()) throw 0; } catch (e) { res.err = "Der Abgleich-Ordner ist gerade nicht erreichbar: " + dir(); last = Object.assign(res, { ask: old ? old.ask : [] }); return res; }
  await load(); const asks = (old ? old.ask : []).filter(a => only && a.title !== only);
  for (const title of only ? [only] : C.titles()) {
    if (stop()) return null; const A = await mine(title), B = await theirs(title);
    for (const key of new Set([...A.keys(), ...B.keys()])) {
      if (stop()) return null; const a = A.get(key), b = B.get(key), x = a || b, S = ST.units[key], show = title + " (" + wayOf(x.rel) + ", " + x.name + ")";
      try {
        if (b && b.bad) res.wait.push(show + ": noch nicht vollständig angekommen");
        if (a && a.size > MAX) { res.wait.push(show + ": zu groß"); continue; }
        let L = null, hash = null; if (a) { if (S && S.sig === a.sig) hash = S.hash; else { L = await read(a); hash = digest(L); } }
        const Q = b ? b.L : [];
        // Unter unserer Kennung ging es ohne uns weiter: Launcher samt Einstellungen auf ein zweites Gerät kopiert, oder hier liegt ein anderer Saves-Ordner.
        // Mit neuer Kennung gilt der Stand hier nicht als Nachfolger, sondern es wird gefragt.
        if (hash && hash !== (S && S.hash) && !Q.some(r => r.hash === hash) && Q.some(r => (r.vv[ST.id] || 0) > (S && S.vv[ST.id] || 0))) newId();
        const P = plan(ST.id, hash, S, Q);
        if (P.act === "take") {
          if (stop() || C.busy()) return null;
          const job = applying = take(title, x, a ? a.names : [], P.from, P.vvNew, false); try { await job; } finally { applying = null; }
          res.took.push({ title, way: wayOf(x.rel), name: x.name, who: P.from.who, t: P.from.t });
          const n = (await mine(title)).get(key); if (n) await publish(n, P.vvNew, P.from.hash);
          continue;
        }
        if (P.act === "ask" && P.heads.some(h => path.basename(h.file) === ST.id + ".stand")) newId(); // sonst überschriebe unsere Datei die fremde
        if (a) { if (await publish(a, P.vv, hash, L)) res.sent++; const n = { vv: P.vv, hash, sig: a.sig }; if (JSON.stringify(n) !== JSON.stringify(S)) { ST.units[key] = n; await store(); } }
        if (P.act === "ask") asks.push({ key, title, rel: x.rel, way: wayOf(x.rel), name: x.name, options: (a ? [{ hash, here: true, who: "Dieses Gerät", t: a.t }] : []).concat(P.heads.map(h => ({ hash: h.hash, here: false, who: h.who, t: h.t }))) });
      } catch (e) { console.error("Abgleich:", key, e); res.wait.push(show + ": " + (e.message || e)); }
    }
  }
  if (only && old) res.wait.push(...old.wait.filter(w => !w.startsWith(only + " ("))); // ein einzelnes Spiel sagt nichts über die anderen
  res.ask = asks; for (const k of [...later]) if (!asks.some(a => a.key === k)) later.delete(k);
  last = res; if (C.changed) C.changed(res); return res;
}
const enqueue = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
// Startet gerade ein Spiel, darf nur noch before() etwas austauschen
const run = (only, force) => { const my = gen; return enqueue(() => !force && C.starting() ? null : runNow(only, my)).catch(e => { console.error("Abgleich:", e); return null; }); };
// Vor dem Spielstart. Hängt der Ordner (Netzlaufwerk, OneDrive lädt noch), startet das Spiel trotzdem; danach wird nichts mehr ausgetauscht.
async function before(title, ms) {
  if (!on()) return; let done = false; await Promise.race([run(title, true).then(() => { done = true; }), sleep(ms || 15000)]);
  if (!done) { gen++; if (applying) await applying.catch(() => {}); }
}
// Zwei Stände für genau diese Startart: erst fragen. „Später“ gilt bis zum Schließen des Launchers.
function blocked(abs) { if (!on() || !last || last.err || !last.ask) return null; const rel = slash(path.relative(DIRS.get("saves"), abs)); return last.ask.find(a => a.rel === rel && !later.has(a.key)) || null; }

const choose = (key, hash) => enqueue(async () => {
  const ask = last && last.ask && last.ask.find(a => a.key === key); if (!ask) throw new Error("Hier gibt es nichts mehr zu entscheiden."); if (C.busy()) throw new Error("Bitte schließ zuerst das laufende Spiel."); await load();
  const title = ask.title, a = (await mine(title)).get(key), b = (await theirs(title)).get(key), R = b ? b.L : [], L = a ? await read(a) : null, local = L ? digest(L) : null, P = plan(ST.id, local, ST.units[key], R);
  const seen = new Set(ask.options.map(o => o.hash)), now = (local ? [local] : []).concat(P.heads ? P.heads.map(h => h.hash) : []);
  if (P.act !== "ask" || !now.includes(hash) || now.some(h => !seen.has(h))) { await runNow(title, gen); throw new Error("Inzwischen hat sich ein Spielstand geändert. Bitte schau nochmal nach."); }
  const vv = bump(ST.id, R, merge(P.vv, ...P.heads.map(h => h.vv))), x = a || b, rel = path.join(...x.rel.split("/"));
  // Erst alle nicht gewählten Stände der anderen Geräte sichern. Geht das nicht, bleibt alles, wie es ist.
  for (const h of P.heads) if (h.hash !== hash) { const M = await body(h); await SICHER.aside(rel, tops(M), put(M)); }
  if (hash === local) { ST.units[key] = { vv, hash, sig: a.sig }; await publish(a, vv, hash, L); await store(); }
  else { await take(title, x, a ? a.names : [], P.heads.find(h => h.hash === hash), vv, true); const n = (await mine(title)).get(key); if (n) await publish(n, vv, hash); }
  await runNow(title, gen); return state();
});
const skip = key => { later.add(String(key)); return true; };
function state() { return { on: !!dir(), second: !!(C && C.second), dir: dir(), sub: dir() ? root() : "", name: (C.cfg().sync || {}).name || os.hostname(), last: last && { t: last.t, err: last.err, wait: last.wait, ask: last.ask || [] } }; }
// Passt der Ordner? Unser Unterordner darf sich mit keinem Ordner des Launchers überschneiden.
function clash(d) {
  const low = p => path.resolve(p).toLowerCase(), n = low(path.join(d, SUB)), inn = (a, b) => a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep);
  const L = DIRS.LIST.map(x => ({ name: x.name, p: DIRS.get(x.k) })).concat({ name: "Sicherungen", p: SICHER.root() }); return L.find(x => inn(n, low(x.p)) || inn(low(x.p), n)) || null;
}
function reset() { last = null; later.clear(); gen++; }
function init(o) { C = o; clearInterval(timer); timer = setInterval(() => { if (on() && !C.busy()) run(); }, EVERY); if (timer.unref) timer.unref(); }
module.exports = { init, on, run, before, blocked, choose, skip, state, clash, reset, root, SUB, plan };
