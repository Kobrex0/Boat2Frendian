// Ship of Harkinian und 2 Ship 2 Harkinian im Randomizer-Rennen.
//
// Beide Programme haben ihren Randomizer eingebaut und lesen seine Einstellungen aus ihrer Einstellungsdatei
// (shipofharkinian.json bzw. 2ship2harkinian.json neben der exe, Abschnitt "CVars").
//
// Ship of Harkinian: Der Seed lässt sich nicht über die Datei vorgeben. Dafür hat SoH eine eingebaute Fernsteuerung
// („Sail“): Ist sie an, verbindet sich SoH per TCP mit 127.0.0.1:<Port>. Der Launcher lauscht dort, schickt den
// Konsolenbefehl „gen_rando <Seed>“ und SoH erstellt den Seed mit den Einstellungen aus der Datei. Über dieselbe
// Verbindung meldet SoH Szenenwechsel, daran erkennt der Launcher das Ziel (Ganon besiegt).
// Quelle: soh/Network/Sail/Sail.cpp, soh/Enhancements/debugconsole.cpp (gen_rando), randomizer.cpp (GenerateRandomizer).
//
// 2 Ship 2 Harkinian: Seed (gRando.InputSeed) und Optionen (gRando.Options.RO_…) stehen direkt in der Datei. Der
// Randomizer greift beim Anlegen einer neuen Spieldatei. Quelle: 2s2h/Rando/MiscBehavior/OnFileCreate.cpp.
//
// Alles, was der Launcher für das Rennen umstellt, merkt er sich und stellt es nach dem Rennen wieder her.
const fs = require("fs"), path = require("path"), net = require("net"), crypto = require("crypto");

const CONF = { soh: "shipofharkinian.json", sohkoop: "shipofharkinian.json", sohmasks: "shipofharkinian.json", "2s2h": "2ship2harkinian.json", "2s2hkoop": "2ship2harkinian.json" };
// welche Teile der Einstellungsdatei der Launcher anfasst (und danach zurückstellt)
const KEYS = { soh: ["CVars.gRandoSettings", "CVars.gRemote.Sail", "CVars.gGeneral.SpoilerLog"], "2s2h": ["CVars.gRando"] };
// nur Koop als Randomizer: im Spiel ist dann nur „Randomizer“ wählbar
const QUESTS = ["HideNormalQuest", "HideMasterQuest", "HideRandomizerQuest", "HideBossRushQuest", "HideSpeedrunQuest", "HideSpeedrunMasterQuest"].map(k => "CVars.gEnhancements.FileSelect." + k);
const SCENE_GANON_BOSS = 0x4F, SCENE_CHAMBER_OF_THE_SAGES = 0x44;

function confFile(id, exe) { return path.join(path.dirname(exe), CONF[id]); }
function readConf(file) {
  if (!fs.existsSync(file)) return {};
  const t = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  if (!t.trim()) return {};
  // kaputte Datei: Fehler werfen, nichts überschreiben
  return JSON.parse(t, function (k, v, c) { if (typeof v === "number" && Number.isInteger(v) && c && /\./.test(c.source)) { if (!KOMMA.has(this)) KOMMA.set(this, new Set()); KOMMA.get(this).add(k); } return v; });
}
// Die Programme unterscheiden 2.0 (Kommazahl) und 2 (ganze Zahl) und nehmen beim falschen Typ ihren Standardwert (z. B. Lautstärke 0.0 → 1.0).
// JavaScript kennt den Unterschied nicht, deshalb merkt sich readConf, welche Werte als Kommazahl in der Datei standen.
const KOMMA = new WeakMap();
function writeConf(file, j) {
  const t = JSON.stringify(j, function (k, v) { return Number.isInteger(v) && KOMMA.has(this) && KOMMA.get(this).has(k) ? "\u0001" + v : v; }, 4).replace(/"\\u0001(-?\d+)"/g, "$1.0");
  const tmp = file + ".boat2frendian-tmp"; fs.writeFileSync(tmp, t); fs.renameSync(tmp, file);
}
function getP(o, p) { return p.split(".").reduce((a, k) => (a && typeof a === "object" ? a[k] : undefined), o); }
function setP(o, p, v) {
  const ks = p.split("."), last = ks.pop(); let a = o;
  for (const k of ks) { if (!a[k] || typeof a[k] !== "object" || Array.isArray(a[k])) { if (v === undefined) return; a[k] = {}; } a = a[k]; }
  if (v === undefined) delete a[last]; else a[last] = v;
}
// Kommazahl lesen und schreiben, auch wenn sie gerade ganzzahlig ist (1.0)
function isF(o, p) { const i = p.lastIndexOf("."), a = getP(o, p.slice(0, i)); return !!(a && (KOMMA.has(a) && KOMMA.get(a).has(p.slice(i + 1)) || typeof a[p.slice(i + 1)] === "number" && !Number.isInteger(a[p.slice(i + 1)]))); }
function setF(o, p, v) { setP(o, p, v); const i = p.lastIndexOf("."), a = getP(o, p.slice(0, i)); if (!KOMMA.has(a)) KOMMA.set(a, new Set()); KOMMA.get(a).add(p.slice(i + 1)); }
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

// Raum-Einstellungen in Zahlenwerte für die Datei umwandeln. Nur Schlüssel aus der Liste werden übernommen.
function toValues(defs, S) {
  const o = {};
  for (const d of defs || []) {
    if (d.key === "seed" || !S || S[d.key] === undefined || S[d.key] === null || S[d.key] === "") continue;
    let v = S[d.key];
    if (typeof d.def === "boolean") v = v === true || v === "true" || v === 1 || v === "1" ? 1 : 0;
    else { v = parseInt(v, 10); if (!Number.isFinite(v)) continue; if (d.min != null) v = Math.max(d.min, v); if (d.max != null) v = Math.min(d.max, v);
      if (d.opts) v = Math.max(0, Math.min(d.opts.length - 1, v)); }
    o[d.key] = v;
  }
  return o;
}
// Zahl für „gen_rando“: SoH nimmt nur eine Zahl (std::stoi)
function seedNum(seed) { const n = parseInt(String(seed).replace(/\D/g, "").slice(0, 9) || "0", 10); return Number.isFinite(n) ? n : 0; }

// Einstellungsdatei für das Rennen vorbereiten. Gibt { file, old } zurück, damit restore() alles zurückstellen kann.
function prepare(id, exe, seed, settings, defs, port) {
  const file = confFile(id, exe), j = readConf(file), old = {};
  for (const k of KEYS[id]) old[k] = clone(getP(j, k));
  const vals = toValues(defs, settings);
  if (id === "soh") {
    // Nur die Raum-Einstellungen: alles andere steht dann bei allen auf dem Standard, sonst gäbe es verschiedene Seeds
    vals.DontGenerateSpoiler = 0; vals.ManualSeedEntry = 0;
    setP(j, "CVars.gRandoSettings", vals);
    setP(j, "CVars.gRemote.Sail", { Enabled: 1, Host: "127.0.0.1", Port: port });
    setP(j, "CVars.gGeneral.SpoilerLog", "");
  } else {
    const g = { Enabled: 1, InputSeed: String(seed), SpoilerFileIndex: 0, SpoilerFile: "", GenerateSpoiler: 1, Options: vals };
    const oldG = old["CVars.gRando"]; if (oldG && oldG.CSMC !== undefined) g.CSMC = clone(oldG.CSMC); // nur Aussehen der Truhen
    setP(j, "CVars.gRando", g);
  }
  writeConf(file, j);
  // keys extra: Was vorher fehlte (z. B. Sail), fehlt in "old" auch nach dem Speichern in config.json und wird beim Zurückstellen gelöscht
  return { id, file, keys: KEYS[id].slice(), old, seed: String(seed), at: Date.now() };
}
// nach dem Rennen: nur die angefassten Teile zurück, alles andere (z. B. Grafik), was im Spiel geändert wurde, bleibt
function restore(o) {
  if (!o || !o.file || !fs.existsSync(o.file)) return false;
  const j = readConf(o.file);
  const old = clone(o.old) || {};
  for (const k of (Array.isArray(o.keys) ? o.keys : Object.keys(old))) if (KEYS.soh.includes(k) || KEYS["2s2h"].includes(k) || k === "CVars.gRemote.Anchor" || k === "CVars.gNetwork.Anchor" || k === "CVars.gAllowBackgroundInputs" || QUESTS.includes(k)) setP(j, k, clone(old[k]));
  writeConf(o.file, j); return true;
}

// Fernsteuerung für Ship of Harkinian.
// Wichtig: Beim ersten Bild (N64-Logo) leert SoH die Gegenstandsliste des Randomizers (SaveManager::Init). Ein Seed,
// der vorher erstellt wird, wäre im Spiel leer. Darum wartet der Launcher, bis SoH in seinem Protokoll
// (logs/Ship of Harkinian.log) die erste Szene meldet, und prüft danach die Spoiler-Datei. Ist sie leer, nochmal.
// opt: { seed, exe, since, on(state, why), log(text), onSeed(result) }
function sail(opt) {
  const { seed, exe, on, log } = opt; let gen = 0, done = false, last = -1, sock = null, loaded = false, stopped = false;
  const n = seedNum(seed), logf = path.join(path.dirname(exe), "logs", "Ship of Harkinian.log");
  let logPos = 0; try { logPos = fs.statSync(logf).size; } catch (e) {}
  const timers = [];
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  function send() {
    if (!sock || stopped || loaded) return; gen++; const at = Date.now();
    try { sock.write(JSON.stringify({ id: gen, type: "command", command: "gen_rando " + n }) + "\0"); log && log("Seed " + n + " an Ship of Harkinian geschickt" + (gen > 1 ? " (Versuch " + gen + ")" : "")); } catch (e) { return; }
    const t0 = Date.now(), iv = setInterval(() => {
      if (stopped) return clearInterval(iv);
      const r = spoilerHash("soh", exe, seed, at);
      if (r) { clearInterval(iv);
        if (r.bad && gen < 4) { log && log("Seed war noch leer (Spiel startete gerade), wird neu erstellt"); later(send, 2000); return; }
        opt.onSeed && opt.onSeed(r); }
      else if (Date.now() - t0 > 120000) clearInterval(iv);
    }, 1000); timers.push(iv);
  }
  // auf die erste Szene im Protokoll warten (dann ist das Logo durch), höchstens 30 s
  function waitScene() {
    const t0 = Date.now(), iv = setInterval(() => {
      if (stopped || gen) return clearInterval(iv);
      let txt = "";
      try { const st = fs.statSync(logf); if (st.size < logPos) logPos = 0; if (st.size > logPos) { const fd = fs.openSync(logf, "r"), b = Buffer.alloc(Math.min(st.size - logPos, 1 << 20)); fs.readSync(fd, b, 0, b.length, logPos); fs.closeSync(fd); logPos += b.length; txt = b.toString("utf8"); } } catch (e) {}
      if (/Scene Init|Init Meta/.test(txt)) { clearInterval(iv); later(send, 1500); }
      else if (Date.now() - t0 > 30000) { clearInterval(iv); log && log("Kein Protokoll von Ship of Harkinian gefunden, Seed wird jetzt geschickt"); send(); }
    }, 500); timers.push(iv);
  }
  const srv = net.createServer(s => {
    if (sock) { try { sock.destroy(); } catch (e) {} } sock = s; let buf = "";
    log && log("Ship of Harkinian hat sich mit dem Launcher verbunden");
    s.setEncoding("utf8");
    s.on("data", d => {
      buf += d; let i;
      while ((i = buf.indexOf("\0")) >= 0) {
        const pkt = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(pkt); } catch (e) { continue; }
        if (m.type === "result" && m.status !== "success") log && log("Seed-Befehl: " + m.status);
        if (m.type === "hook" && m.hook) {
          if (m.hook.type === "OnLoadGame") { loaded = true; on && on("run", "Spieldatei geladen"); }
          if (m.hook.type === "OnTransitionEnd") {
            const sc = m.hook.sceneNum | 0;
            if (!done && last === SCENE_GANON_BOSS && sc === SCENE_CHAMBER_OF_THE_SAGES) { done = true; on && on("done", "Ganon besiegt"); }
            last = sc;
          }
        }
      }
    });
    s.on("error", () => {}); s.on("close", () => { if (sock === s) sock = null; });
    if (!gen) waitScene();
  });
  srv.on("error", e => log && log("Fernsteuerung: " + e.message));
  const ready = new Promise((res, rej) => { srv.once("error", rej); srv.listen(0, "127.0.0.1", () => res(srv.address().port)); });
  return { ready, stop: () => { stopped = true; timers.forEach(t => { clearTimeout(t); clearInterval(t); }); try { sock && sock.destroy(); } catch (e) {} try { srv.close(); } catch (e) {} } };
}

// Spoiler-Datei des gerade erstellten Seeds finden und eine Prüfsumme bilden, die bei gleichem Seed bei allen gleich ist
function spoilerHash(id, exe, seed, since) {
  const dir = path.join(path.dirname(exe), id !== "2s2h" ? "Randomizer" : "randomizer");
  let files = []; try { files = fs.readdirSync(dir).filter(n => /\.json$/i.test(n)).map(n => path.join(dir, n)); } catch (e) { return null; }
  for (const f of files.map(f => ({ f, t: fs.statSync(f).mtimeMs })).filter(x => x.t >= since - 2000).sort((a, b) => b.t - a.t)) {
    let j; try { j = JSON.parse(fs.readFileSync(f.f, "utf8")); } catch (e) { continue; }
    if (id !== "2s2h") {
      if (String(j.seed) !== String(seedNum(seed)) || !Array.isArray(j.file_hash)) continue;
      const loc = j.locations || {}, vals = Object.values(loc), empty = vals.filter(v => (v && v.item ? v.item : v) === "No Item").length;
      const h = crypto.createHash("sha256").update(JSON.stringify({ l: loc, s: j.settings, e: j.entrances || null })).digest("hex").slice(0, 16);
      // core: ohne Namen von Gegenständen, denn die stehen in der Sprache des Spielers in der Datei
      const core = crypto.createHash("sha256").update(JSON.stringify([j.version, j.finalSeed, j.file_hash, j.settings, j.masterQuestDungeons || null, j.SelectedStartingAge, (j.entrances || []).map(x => [x.type, x.index, x.override]), Object.keys(loc).map(k => [k, loc[k] && loc[k].price])])).digest("hex").slice(0, 16);
      return { hash: h, core, icons: j.file_hash.map(x => String(x).padStart(2, "0")).join("-"), bad: !vals.length || empty > vals.length / 2, version: j.version || "", file: f.f, settings: j.settings || {} };
    }
    if (String(j.inputSeed) !== String(seed) || !j.checks) continue;
    const h = crypto.createHash("sha256").update(JSON.stringify({ s: j.finalSeed, o: j.options, c: j.checks })).digest("hex").slice(0, 16);
    return { hash: h, version: j.commitHash || "", file: f.f, settings: j.options || {} };
  }
  return null;
}
function watchSpoiler(id, exe, seed, since, cb, ms) {
  const t0 = Date.now(), t = setInterval(() => {
    const r = spoilerHash(id, exe, seed, since); if (r) { clearInterval(t); cb(r); return; }
    if (Date.now() - t0 > (ms || 3 * 3600e3)) clearInterval(t);
  }, 1500);
  return () => clearInterval(t);
}

module.exports = { CONF, KEYS, QUESTS, confFile, readConf, writeConf, getP, setP, isF, setF, prepare, restore, sail, spoilerHash, watchSpoiler, toValues, seedNum };
