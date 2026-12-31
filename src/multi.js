// Multiworld für einen Spieler: mehrere Zelda-Spiele werden mit Archipelago zu einem gemeinsamen Randomizer gemischt.
// Der Launcher schreibt die Einstellungen, lässt Archipelago mischen, startet den Server auf diesem PC (nur 127.0.0.1) und
// trägt in jedem Spiel die Verbindung ein. Was ein Spiel braucht und wie es startet, steht in ap-defs.js und ap.js.
"use strict";
const { app, ipcMain, shell } = require("electron");
const path = require("path"), fs = require("fs"), fsp = fs.promises, net = require("net"), { spawn } = require("child_process");
const { MW } = require("./ap.js"), ZIP = require("./zip.js"), NAMEN = require("./namen.js"), T = require("./tracker-defs.js");
const { DEFS } = MW, yv = MW.yv;

let H; // Helfer aus main.js: cfg(), save, reload, win(), log(text)
const M = () => { const c = H.cfg(); c.mw = c.mw || {}; c.mw.worlds = c.mw.worlds || {}; return c.mw; };
const exists = p => { try { return !!p && fs.existsSync(p); } catch (e) { return false; } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const say = (msg, pct) => MW.send("mw", msg, pct);
function push() { clearTimeout(push.t); push.t = setTimeout(() => { const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("mw-state", live()); }, 200); }

// Name des Spiels in der Multiworld. So heißt es im Spiel, wenn ein Gegenstand kommt oder geht. Höchstens 16 Zeichen, ohne Umlaute.
const SLOT = {
  "The Legend of Zelda#0": "Zelda1", "A Link to the Past#0": "ALinkToThePast", "Link’s Awakening#0": "LinksAwakening", "Ocarina of Time#0": "OcarinaOfTime", "Ocarina of Time#n64": "OcarinaN64",
  "Majora’s Mask#0": "MajorasMask", "Oracle of Seasons & Oracle of Ages#0": "OracleOfSeasons", "Oracle of Seasons & Oracle of Ages#1": "OracleOfAges", "Four Swords Adventures#0": "FourSwords",
  "The Wind Waker#0": "WindWaker", "The Minish Cap#0": "MinishCap", "Twilight Princess#0": "TwilightPrincess", "Phantom Hourglass#0": "PhantomHourglass", "Spirit Tracks#0": "SpiritTracks",
  "Skyward Sword#0": "SkywardSword", "A Link Between Worlds#0": "LinkBetweenWorld"
};
const slotOf = key => SLOT[key] || key.replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
function world(id) { const w = Object.prototype.hasOwnProperty.call(M().worlds, id) && M().worlds[id]; if (!w) throw new Error("Diese Multiworld gibt es nicht mehr."); return w; }

// ---------- Programme von Archipelago ----------
const exe = n => path.join(MW.apDir(), n + ".exe");
// Läuft ohne Fenster. stdin ist zu, sonst wartet „Press enter to close“ nach einem Fehler ewig.
function tool(name, args, onLine, limit) {
  return new Promise((res, rej) => {
    const ch = spawn(exe(name), args, { cwd: MW.apDir(), windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8" }) }); let out = "", rest = "";
    const tm = setTimeout(() => { out += "\nTimeoutError: Zeit abgelaufen"; ch.kill(); }, limit);
    const on = b => { out = (out + b).slice(-200000); const L = (rest + b).split(/\r?\n/); rest = L.pop(); if (onLine) L.forEach(onLine); };
    ch.stdout.setEncoding("utf8"); ch.stderr.setEncoding("utf8"); ch.stdout.on("data", on); ch.stderr.on("data", on);
    ch.on("error", e => { clearTimeout(tm); rej(e); }); ch.on("close", code => { clearTimeout(tm); res({ code, out }); });
  });
}

// ---------- Einstellungen der Spiele ----------
// Archipelago schreibt für jede installierte Spielwelt eine Vorlage mit allen Einstellungen. Daraus baut der Launcher die Auswahl,
// sie passt damit immer zur installierten Fassung.
const unq = s => /^"/.test(s) ? JSON.parse(s) : /^'/.test(s) ? s.slice(1, -1).replace(/''/g, "'") : s;
const KEY = `('(?:[^']|'')*'|"(?:[^"\\\\]|\\\\.)*"|[^\\s#'"\\[{-](?:[^:#]|:(?!\\s|$)|(?<!\\s)#)*|-?\\d+)`;
const R_OPT = new RegExp("^  " + KEY + ":\\s*$"), R_VAL = new RegExp("^    " + KEY + ":\\s*(\\d+)\\s*(?:#\\s*(.*))?$"), R_GAME = /^game:\s*(.+?)\s*$/;
function parseTemplate(text) {
  const L = text.replace(/^\uFEFF/, "").split(/\r?\n/), out = { game: "", groups: [] }; let on = false, grp = null, o = null;
  const end = () => {
    if (!o) return; const x = o; o = null; const min = x.doc.map(d => /^Minimum value is (-?\d+)$/.exec(d)).find(Boolean), max = x.doc.map(d => /^Maximum value is (-?\d+)$/.exec(d)).find(Boolean);
    // Eine Auswahl hat genau eine Voreinstellung. Listen, freie Texte und Tabellen (z. B. Gewichte für Füll-Gegenstände) bleiben, wie sie sind
    const on = x.vals.filter(v => v[1] > 0), best = on[0]; if (on.length !== 1) return;
    const doc = x.doc.filter(d => !/^(Minimum|Maximum) value is |^You can define additional values/.test(d)).join("\n").trim(), r = { k: x.k, doc, def: best[0] };
    if (min && max) { r.min = +min[1]; r.max = +max[1]; r.named = x.vals.filter(v => !/^random/.test(v[0]) && !/^-?\d+$/.test(v[0])).map(v => [v[0], (/equivalent to (-?\d+)/.exec(v[2] || "") || [])[1] || ""]); }
    else { r.vals = x.vals.map(v => v[0]); if (r.vals.length < 2) return; }
    if (!grp) out.groups.push(grp = { name: "Game Options", opts: [] }); grp.opts.push(r);
  };
  for (let i = 0; i < L.length; i++) {
    const l = L[i]; let m;
    if (!on) { if ((m = R_GAME.exec(l)) && !out.game) out.game = unq(m[1].replace(/\s+#.*$/, "")); else if (out.game && /^\S.*:\s*$/.test(l) && l !== "requires:") on = true; continue; }
    if (/^\S/.test(l) && !/^#/.test(l)) break;
    if (/^  #+$/.test(l) && (m = /^  # (.+) #$/.exec(L[i + 1] || ""))) { end(); out.groups.push(grp = { name: m[1], opts: [] }); i += 2; continue; }
    if (m = R_OPT.exec(l)) { end(); o = { k: unq(m[1]), doc: [], vals: [] }; continue; }
    if (!o) continue;
    if (m = R_VAL.exec(l)) o.vals.push([unq(m[1]), +m[2], m[3]]); else if (m = /^    #\s?(.*)$/.exec(l)) o.doc.push(m[1].trimEnd());
  }
  end(); out.groups = out.groups.filter(g => g.opts.length); return out;
}
const tplDir = () => path.join(MW.apDir(), "Players", "Templates");
// Welche Fassungen sind installiert? Ändert sich das, werden die Vorlagen neu geschrieben.
function installed() { const f = p => { try { const s = fs.statSync(p); return path.basename(p) + s.size + Math.round(s.mtimeMs); } catch (e) { return ""; } }, cw = path.join(MW.apDir(), "custom_worlds"); let L = []; try { L = fs.readdirSync(cw).filter(n => /\.apworld$/i.test(n)).sort(); } catch (e) {} return [f(exe("ArchipelagoGenerate"))].concat(L.map(n => f(path.join(cw, n)))).join("|"); }
let TPL = null; // { sig, map: game -> groups }
async function templates() {
  const sig = installed(); if (TPL && TPL.sig === sig) return TPL.map;
  const read = async () => { const m = {}; let L = []; try { L = await fsp.readdir(tplDir()); } catch (e) {} for (const n of L) if (/\.yaml$/i.test(n)) { try { const t = parseTemplate(await fsp.readFile(path.join(tplDir(), n), "utf8")); if (t.game) m[t.game] = t.groups; } catch (e) { H.log("Vorlage " + n + ": " + e.message); } } return m; };
  if (M().tplSig !== sig) { say("Lese die Einstellungen der Spiele …", null); await tool("ArchipelagoLauncher", ["Generate Template Options", "--", "--skip_open_folder"], null, 4 * 60000); M().tplSig = sig; await H.save(); }
  const map = await read(); if (!Object.keys(map).length) { delete M().tplSig; throw new Error("Archipelago hat keine Einstellungen geliefert."); }
  TPL = { sig, map }; return map;
}
async function options(key) {
  const d = MW.def(key), miss = needed(key); if (miss.length) return { missing: miss.map(p => p.name) };
  const g = (await templates())[d.game]; if (!g) throw new Error("Archipelago kennt „" + d.game + "“ nicht. Richte das Spiel nochmal ein."); return { groups: g };
}
// Nur Werte übernehmen, die es in der installierten Fassung gibt
function pick(groups, sel) {
  const o = {}; if (!sel || !groups) return o;
  for (const g of groups) for (const x of g.opts) { if (!Object.prototype.hasOwnProperty.call(sel, x.k)) continue; const v = String(sel[x.k]);
    if (x.vals ? x.vals.includes(v) || v === "random" : v === "random" || x.named.some(n => n[0] === v) || (/^-?\d+$/.test(v) && +v >= x.min && +v <= x.max)) o[x.k] = v; }
  return o;
}
function yaml(key, opts) {
  const g = DEFS[key].game, L = Object.entries(opts).map(([k, v]) => "  " + yv(k) + ": " + (/^-?\d+$/.test(v) ? v : yv(v)));
  return ["name: " + yv(slotOf(key)), "description: " + yv("Boat2Frendian Multiworld"), "game: " + yv(g), yv(g) + ":" + (L.length ? "" : " {}")].concat(L).join("\n") + "\n";
}

// ---------- Welt erstellen ----------
const needed = key => MW.parts(key).filter(p => !p.ok);
const STEPS = [[/^Creating MultiWorld/, "Welten werden angelegt …", 10], [/^Creating Items/, "Gegenstände werden gesammelt …", 20], [/^Calculating Access Rules/, "Regeln werden berechnet …", 30], [/^Filling the multiworld/, "Gegenstände werden über alle Spiele verteilt …", 45], [/^Balancing/, "Fortschritt wird ausgeglichen …", 65], [/^Beginning output/, "Patch-Dateien werden geschrieben …", 80], [/^Creating final archive/, "Fast fertig …", 95]];
// Aus der Python-Fehlermeldung das Spiel und den letzten Grund lesen
function genError(out, keys) {
  const L = out.split(/\r?\n/).filter(l => /^\s*[\w.]*(Error|Exception)\b[^:]*:/.test(l) && !/^EOFError|ModuleNotFoundError/.test(l)), why = (L.pop() || "").replace(/^\s*[\w.]*(Error|Exception)\b[^:]*:\s*/, "").slice(0, 260);
  const names = keys.filter(k => new RegExp("(named|name:) " + slotOf(k) + "\\b").test(out)).map(k => nameOf(k));
  return "Archipelago konnte die Spiele nicht mischen" + (names.length === 1 ? ", es lag an „" + names[0] + "“" : "") + "." + (why ? " Meldung: " + why : "");
}
const nameOf = key => key === "Oracle of Seasons & Oracle of Ages#0" ? "Oracle of Seasons" : key === "Oracle of Seasons & Oracle of Ages#1" ? "Oracle of Ages" : MW.titleOf(key) + (DEFS[key].label ? " (" + DEFS[key].label + ")" : "");
// Fehler in der Spielwelt von Skyward Sword: Liegt dort ein Gegenstand aus Ocarina of Time (Ship of Harkinian), bricht das Mischen
// fast immer ab („cannot represent an object“), weil dessen Namen dort ein eigener Texttyp sind. Eine Zeile mehr behebt das.
async function fixSS(file) {
  if (!exists(file)) return false; const b = await fsp.readFile(file), n = "ss/Utils.py", x = ZIP.read(b, n), t = x && x.toString("utf8"); if (!t || !/^class CounterDumper\b/m.test(t) || t.includes("Boat2Frendian")) return false;
  const neu = t.replace(/\s*$/, "") + "\n\n# Boat2Frendian: Namen aus anderen Spielwelten als normalen Text schreiben\nCounterDumper.add_multi_representer(str, lambda dumper, data: dumper.represent_str(str.__str__(data)))\n";
  const tmp = file + ".neu"; await fsp.writeFile(tmp, ZIP.replace(b, n, Buffer.from(neu, "utf8"))); await fsp.rename(tmp, file); return true;
}
async function create(o) {
  const keys = [...new Set(o && o.keys || [])]; keys.forEach(MW.def); if (keys.length < 2) throw new Error("Wähle mindestens zwei Spiele.");
  const roms = {}; for (const k of keys) { const r = await MW.romState(k); if (r.state !== "ok") throw new Error(nameOf(k) + ": " + MW.romError(r)); roms[k] = r.file; }
  for (const k of keys) if (needed(k).length) { say(nameOf(k) + " wird eingerichtet …", null); await MW.setup(k, false, true); const m = needed(k); if (m.length) throw new Error(nameOf(k) + ": Es fehlt noch " + m.map(p => p.name).join(", ") + "."); }
  for (const k of keys) await MW.writeHost(k, roms[k], true); // manche Spiele braucht Archipelago schon beim Mischen
  if (keys.includes("Skyward Sword#0")) await fixSS(path.join(MW.apDir(), "custom_worlds", "ss.apworld")).catch(e => H.log("Skyward-Sword-Welt nicht angepasst: " + e.message));
  const sel = o.opts || {}, tpl = keys.some(k => sel[k] && Object.keys(sel[k]).length) ? await templates() : {};
  const tmp = path.join(MW.worldDir("Neu")); await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(path.join(tmp, "Einstellungen"), { recursive: true }); await fsp.mkdir(path.join(tmp, "Ausgabe"));
  try {
    for (const k of keys) await fsp.writeFile(path.join(tmp, "Einstellungen", slotOf(k) + ".yaml"), yaml(k, pick(tpl[DEFS[k].game], sel[k])));
    // Nicht jeder Versuch geht auf (die Gegenstände werden zufällig verteilt), darum bis zu drei Mal
    let zip = null, err = "";
    for (let n = 1; n <= 3 && !zip; n++) {
      say(n > 1 ? "Der Versuch ging nicht auf, neuer Versuch (" + n + " von 3) …" : "Archipelago startet …", 5);
      const r = await tool("ArchipelagoGenerate", ["--player_files_path", path.join(tmp, "Einstellungen"), "--outputpath", path.join(tmp, "Ausgabe"), "--multi", "1", "--spoiler", "1"], l => { const s = STEPS.find(x => x[0].test(l)); if (s) say(s[1], s[2]); }, 20 * 60000);
      const f = (await fsp.readdir(path.join(tmp, "Ausgabe"))).find(x => /^AP_\d+\.zip$/i.test(x)); if (f) { zip = f; break; }
      err = genError(r.out, keys); H.log("Mischen fehlgeschlagen (" + r.code + "): " + r.out.slice(-1500));
      if (/is invalid\. Please fix|No world found|No functional world/.test(r.out)) break; // liegt an den Einstellungen, nicht am Zufall
    }
    if (!zip) throw new Error(err);
    const seed = zip.match(/\d+/)[0], id = seed.slice(-8), dir = MW.worldDir(id), b = await fsp.readFile(path.join(tmp, "Ausgabe", zip)), L = ZIP.list(b), games = {};
    for (const x of L) if (/_Spoiler\.txt$/i.test(x.name)) await fsp.writeFile(path.join(tmp, "Loesung.txt"), ZIP.read(b, x));
    for (const k of keys) {
      const g = games[k] = { slot: slotOf(k), server: "", pw: "" }, ext = DEFS[k].ext; if (!ext) continue;
      const x = L.find(y => y.name.toLowerCase().endsWith("_" + g.slot.toLowerCase() + ext)) || L.find(y => y.name.toLowerCase().endsWith(ext)); if (!x) throw new Error("Für „" + nameOf(k) + "“ hat Archipelago keine Patch-Datei erstellt.");
      const n = path.basename(x.name.replace(/\\/g, "/")); await fsp.mkdir(path.join(tmp, "Patches"), { recursive: true }); await fsp.writeFile(path.join(tmp, "Patches", n), ZIP.read(b, x)); g.patch = path.join(dir, "Patches", n);
    }
    await fsp.rename(path.join(tmp, "Ausgabe", zip), path.join(tmp, zip)); await fsp.rm(path.join(tmp, "Ausgabe"), { recursive: true, force: true });
    await fsp.rm(dir, { recursive: true, force: true });
    // Windows sperrt frisch geschriebene Dateien kurz (Virenscanner). Dann kopieren, sonst wäre das ganze Mischen umsonst
    await fsp.rename(tmp, dir).catch(() => fsp.cp(tmp, dir, { recursive: true }));
    // Die umgebaute ISO von Four Swords Adventures passt für jeden Raum
    const fsa = "Four Swords Adventures#0"; if (games[fsa]) { const c = ((H.cfg().ap || {}).conn || {})[fsa]; if (c && exists(c.iso)) games[fsa].iso = c.iso; }
    M().worlds[id] = { id, seed, name: String(o.name || "").trim().slice(0, 40) || "Multiworld " + (Object.keys(M().worlds).length + 1), created: new Date().toISOString(), zip, games }; await H.save();
    say("Fertig. Du kannst mit jedem Spiel anfangen.", 100); return id;
  } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}

// ---------- Server ----------
let SRV = null; // { id, port, ch (null: der Server gehört einem anderen Launcher-Fenster), socks, slots: {name: {done, all, goal}}, feed }
const HOST = "127.0.0.1", up = id => !!SRV && SRV.id === id && !SRV.dead;
const free = port => new Promise(r => { const s = net.createServer(); s.once("error", () => r(false)); s.listen({ port, host: HOST, exclusive: true }, () => s.close(() => r(true))); });
// Fragt nach dem Seed: So erkennt der Launcher, ob dort schon der Server dieser Welt läuft
function seedAt(port, ms = 3000) {
  return new Promise(res => { let ws, t; const done = v => { clearTimeout(t); try { ws.close(); } catch (e) {} res(v); }; t = setTimeout(() => done(null), ms);
    try { ws = new WebSocket("ws://" + HOST + ":" + port); } catch (e) { return done(null); }
    ws.onmessage = m => { try { const r = JSON.parse(m.data).find(x => x.cmd === "RoomInfo"); done(r ? String(r.seed_name) : null); } catch (e) { done(null); } }; ws.onerror = () => done(null); });
}
const feedFile = id => path.join(MW.worldDir(id), "Verlauf.json");
function readFeed(id) { try { const f = JSON.parse(fs.readFileSync(feedFile(id), "utf8")); return Array.isArray(f) ? f.slice(-200) : []; } catch (e) { return []; } }
// „(Team #1) A sent Hookshot to B (Eastern Palace - Big Chest)“
function feedLine(S, w, l) {
  const N = Object.values(w.games).map(g => g.slot), m = /\(Team #\d+\) (\S+) sent (.+)$/.exec(l); if (!m || !N.includes(m[1])) return;
  for (const n of N) { const i = m[2].indexOf(" to " + n + " ("); if (i < 0) continue;
    S.feed.push({ t: Date.now(), from: m[1], to: n, item: m[2].slice(0, i), loc: m[2].slice(i + n.length + 6).replace(/\)$/, "") }); if (S.feed.length > 200) S.feed.splice(0, S.feed.length - 200);
    clearTimeout(S.saveT); S.saveT = setTimeout(() => { fs.writeFile(feedFile(w.id), JSON.stringify(S.feed), () => {}); cmd(S, "/save"); }, 2000); push(); return; }
}
const cmd = (S, t) => { try { if (S.ch && S.ch.stdin.writable) S.ch.stdin.write(t + "\n"); } catch (e) {} };
// Beobachter pro Spiel: zählt die gefundenen Orte und merkt, wenn das Ziel erreicht ist
function watch(S, w, g, no) {
  if (S.dead) return; const ws = new WebSocket("ws://" + HOST + ":" + S.port), s = S.slots[g.slot] = S.slots[g.slot] || { done: 0, all: 0, goal: false }; let seen = new Set(); S.socks.add(ws);
  const tx = a => ws.send(JSON.stringify([a]));
  ws.onmessage = m => { let L; try { L = JSON.parse(m.data); } catch (e) { return; }
    for (const p of L) {
      if (p.cmd === "RoomInfo") tx({ cmd: "Connect", password: null, game: "", name: g.slot, uuid: "b2f-" + w.id + "-" + g.slot, version: { major: 0, minor: 6, build: 0, class: "Version" }, items_handling: 0, tags: ["Tracker", "NoText"], slot_data: false });
      else if (p.cmd === "Connected") { seen = new Set(p.checked_locations); s.done = seen.size; s.all = s.done + p.missing_locations.length; const k = "_read_client_status_" + p.team + "_" + p.slot; s.key = k; tx({ cmd: "Get", keys: [k] }); tx({ cmd: "SetNotify", keys: [k] }); push(); }
      else if (p.cmd === "ConnectionRefused") H.log("Multiworld: " + g.slot + " " + (p.errors || []).join());
      else if (p.cmd === "RoomUpdate" && p.checked_locations) { p.checked_locations.forEach(x => seen.add(x)); s.done = seen.size; push(); }
      else if (p.cmd === "Retrieved") { s.goal = p.keys[s.key] === 30; push(); } else if (p.cmd === "SetReply" && p.key === s.key) { s.goal = p.value === 30; push(); }
    } };
  ws.onclose = () => { S.socks.delete(ws); if (S.dead) return; setTimeout(() => { if (S.dead) return; if (!S.ch && no > 5) { S.dead = true; if (SRV === S) SRV = null; push(); } else watch(S, w, g, (no || 0) + 1); }, 2000); };
  ws.onopen = () => { no = 0; };
}
// Läuft noch ein Spiel der verbundenen Welt? (Ein anderes Fenster kann die Welt inzwischen gelöscht haben)
const playing = () => { const w = SRV && M().worlds[SRV.id]; return !!w && Object.keys(w.games).some(k => MW.running(k, SRV.id)); };
async function serve(id) {
  const w = world(id); if (up(id)) return SRV;
  if (SRV) { if (playing()) throw new Error("Aus „" + world(SRV.id).name + "“ ist noch ein Spiel offen. Schließ es zuerst."); await stop(); }
  if (!MW.apDir()) throw new Error("Archipelago ist nicht mehr installiert."); const data = path.join(MW.worldDir(id), w.zip); if (!exists(data)) throw new Error("Die Datei dieser Multiworld fehlt: " + w.zip);
  const S = { id, port: w.port || 0, ch: null, socks: new Set(), slots: {}, feed: readFeed(id), dead: false }, setPort = async p => { S.port = w.port = p; };
  if (!(S.port && !await free(S.port) && await seedAt(S.port) === w.seed)) { // sonst läuft er schon in einem anderen Launcher-Fenster
    // Der Port bleibt gleich, weil manche Spiele sich die Adresse merken
    if (!S.port || !await free(S.port)) { let p = 38290; while (!await free(p)) if (++p > 38390) throw new Error("Kein freier Port für den Server gefunden."); await setPort(p); }
    say("Der Server startet …", null); let out = "";
    const ch = S.ch = spawn(exe("ArchipelagoServer"), [data, "--host", HOST, "--port", String(S.port), "--release_mode", "auto", "--collect_mode", "auto", "--savefile", path.join(MW.worldDir(id), "Stand.apsave")], { cwd: MW.apDir(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"], env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8" }) });
    let rest = ""; const on = b => { out = (out + b).slice(-4000); const L = (rest + b).split(/\r?\n/); rest = L.pop(); L.forEach(l => feedLine(S, w, l)); };
    ch.stdin.on("error", () => {}); ch.stdout.setEncoding("utf8"); ch.stderr.setEncoding("utf8"); ch.stdout.on("data", on); ch.stderr.on("data", on);
    ch.on("error", () => { S.dead = true; }); ch.on("exit", () => { S.dead = true; if (SRV === S) SRV = null; push(); });
    const t0 = Date.now(); while (!S.dead && await seedAt(S.port, 1500) !== w.seed) { if (Date.now() - t0 > 90000) { ch.kill(); S.dead = true; } else await wait(400); }
    if (S.dead) { H.log("Multiworld-Server: " + out); throw new Error("Der Server für die Multiworld startet nicht. " + (out.trim().split(/\r?\n/).pop() || "").slice(0, 200)); }
  }
  for (const g of Object.values(w.games)) g.server = HOST + ":" + S.port;
  M().last = id; await H.save(); SRV = S; Object.values(w.games).forEach(g => watch(S, w, g)); push(); return S;
}
// Mit „/exit“ sichert der Server seinen Stand selbst
async function stop() {
  const S = SRV; if (!S) return; SRV = null; S.dead = true; clearTimeout(S.saveT); try { fs.writeFileSync(feedFile(S.id), JSON.stringify(S.feed)); } catch (e) {}
  for (const ws of S.socks) { try { ws.close(); } catch (e) {} }
  if (S.ch && S.ch.exitCode === null) { const gone = new Promise(r => S.ch.once("exit", r)); cmd(S, "/save"); cmd(S, "/exit"); await Promise.race([gone, wait(5000)]); if (S.ch.exitCode === null) S.ch.kill(); }
  push();
}

// ---------- Spielen ----------
// Alle BizHawk-Spiele der Welt schon vor dem ersten Start auf ihren Spielstand stellen: Sind mehrere offen, lässt sich die Verknüpfung nicht mehr umstellen
function linkAll(id, key) {
  const w = world(id), biz = (H.cfg().emuPaths.bizhawk || {}).exe, seen = new Set([DEFS[key].sys]); if (!biz || !exists(biz)) return;
  for (const k in w.games) { const s = DEFS[k].sys; if (!s || seen.has(s)) continue; seen.add(s); try { MW.linkSaves(path.join(path.dirname(biz), s, "SaveRAM"), k, biz); } catch (e) {} }
}
async function start(id, key) { await serve(id); return MW.inWorld(id, async () => { if (DEFS[key].sys) linkAll(id, key); const r = await MW.start(key); push(); return r; }); }

// ---------- Namen in der Sprache des Spiels ----------
// Archipelago kennt nur englische Namen, und die Spiele darin laufen in der englischen Fassung. Ausnahmen: Ship of Harkinian und die Einstellung „Deutsch“
function spielVon(w) {
  const B = {}, c = H.cfg(); for (const k in w.games) { const [title, slot] = k.split("#"), name = T.name(title, slot | 0), soh = k === "Ocarina of Time#0" && ((c.ap || {}).tools || {}).sohap;
    B[w.games[k].slot] = { title: name, lang: NAMEN.sprache({ cfg: { namen: c.namen || (soh ? "" : "en") }, title, slot: 0, name, emu: soh ? "soh" : "", exe: soh && soh.exe }) }; }
  return n => B[n];
}
function benannt(id, feed) { const w = M().worlds[id]; if (!w) return feed; const s = spielVon(w); return feed.map(f => { const a = s(f.from), b = s(f.to); return { ...f, item: b ? NAMEN.begriff(b.title, f.item, b.lang) : f.item, loc: a ? NAMEN.begriff(a.title, f.loc, a.lang) : f.loc }; }); }
async function loesung(id) {
  const w = world(id), f = path.join(MW.worldDir(id), "Loesung.txt"), s = spielVon(w); if (Object.values(w.games).every(g => s(g.slot).lang === "en")) return f;
  const z = path.join(MW.worldDir(id), "Loesung in Spielsprache.txt"); await fsp.writeFile(z, NAMEN.loesung(await fsp.readFile(f, "utf8"), null, s)); return z;
}

// ---------- Schnittstelle für die Oberfläche ----------
function live() { return SRV ? { id: SRV.id, port: SRV.port, own: !!SRV.ch, slots: SRV.slots, feed: benannt(SRV.id, SRV.feed.slice(-60)) } : null; }
async function info() {
  const games = []; for (const k of Object.keys(DEFS)) { const r = await MW.romState(k); games.push({ key: k, title: MW.titleOf(k), name: nameOf(k), rom: r.state, need: r.need, have: r.have, missing: needed(k).map(p => p.name), web: DEFS[k].prep === "tp", prep: DEFS[k].prepLabel || null }); }
  const worlds = [];
  for (const w of Object.values(M().worlds).sort((a, b) => a.created < b.created ? 1 : -1)) {
    const gs = await MW.inWorld(w.id, async () => { const o = []; for (const k in w.games) { if (!DEFS[k]) continue; o.push({ key: k, title: MW.titleOf(k), name: nameOf(k), slot: w.games[k].slot, prep: DEFS[k].prepLabel || null, iso: DEFS[k].prep ? !!await MW.isoOf(k) : true, manual: !!DEFS[k].manual, steps: DEFS[k].steps || [], running: MW.running(k, w.id), prog: w.games[k].prog || null }); } return o; });
    worlds.push({ id: w.id, name: w.name, created: w.created, games: gs, port: w.port || null, spoiler: exists(path.join(MW.worldDir(w.id), "Loesung.txt")), feed: up(w.id) ? null : benannt(w.id, readFeed(w.id).slice(-60)) });
  }
  return { games, worlds, live: live(), last: M().last || null, busy: MW.busy() };
}
// Fortschritt merken, damit er auch ohne laufenden Server zu sehen ist
async function keep() { const S = SRV; if (!S) return; const w = M().worlds[S.id]; if (!w) return; let ch = 0; for (const g of Object.values(w.games)) { const s = S.slots[g.slot]; if (s && s.all && JSON.stringify([s.done, s.all, s.goal]) !== JSON.stringify(g.prog)) { g.prog = [s.done, s.all, s.goal]; ch = 1; } } if (ch) await H.save(); }

function init(h) {
  H = h; const on = (n, f) => ipcMain.handle(n, (_, ...a) => f(...a));
  on("mw-info", () => { H.reload(); return info(); });
  on("mw-options", key => { MW.def(key); return MW.exclusive("mw", () => options(key)); });
  on("mw-setup", keys => MW.exclusive("mw", async () => { for (const k of keys) { MW.def(k); if (needed(k).length) { say(nameOf(k) + " wird eingerichtet …", null); await MW.setup(k, false, true); } } say("Alles eingerichtet.", 100); return true; }));
  on("mw-create", o => MW.exclusive("mw", () => create(o)));
  on("mw-start", (id, key) => { MW.def(key); world(id); return MW.exclusive(key, () => start(id, key)); });
  on("mw-serve", id => MW.exclusive("mw", async () => { await serve(id); say("", null); return true; }));
  on("mw-stop", async () => { await keep(); if (playing()) throw new Error("Schließ zuerst die Spiele dieser Multiworld."); await stop(); return true; });
  on("mw-prep", (id, key) => { MW.def(key); world(id); return MW.exclusive(key, () => MW.inWorld(id, () => MW.prep(key))); });
  on("mw-track", async (id, key) => { MW.def(key); await serve(id); return MW.inWorld(id, () => MW.track(key)); });
  on("mw-rename", async (id, name) => { const n = String(name || "").trim().slice(0, 40); if (n) { world(id).name = n; await H.save(); } return true; });
  on("mw-spoiler", async id => { let f = path.join(MW.worldDir(id), "Loesung.txt"); world(id); try { f = await loesung(id); } catch (e) { H.log("Lösung nicht übersetzt: " + e.message); } return shell.openPath(f); });
  on("mw-folder", id => { world(id); return shell.openPath(MW.worldDir(id)); });
  // Die Spielstände bleiben liegen, nur die Welt selbst verschwindet
  on("mw-delete", async id => { const w = world(id); if (Object.keys(w.games).some(k => MW.running(k, id))) throw new Error("Schließ zuerst die Spiele dieser Multiworld."); if (up(id)) await stop(); if (!/^\d{8}$/.test(id)) throw new Error("Unbekannte Multiworld."); await fsp.rm(MW.worldDir(id), { recursive: true, force: true }); delete M().worlds[id]; if (M().last === id) delete M().last; await H.save(); return true; });
  setInterval(() => { keep().catch(() => {}); }, 15000).unref();
  // Beim Beenden den Server sauber schließen, sonst fehlen die letzten Funde
  let bye = false; app.on("before-quit", e => { if (bye || !SRV) return; e.preventDefault(); bye = true; keep().catch(() => {}).then(stop).catch(() => {}).then(() => app.quit()); });
}
module.exports = { init, _test: { fixSS, parseTemplate, pick, yaml, genError, slotOf, SLOT, info, serve, stop, live } };
