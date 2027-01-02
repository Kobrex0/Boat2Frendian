// HD-Texturen: ein Paket pro Spiel an- und ausschalten. Anders als Mods gelten sie bei jeder Startart (normal, Koop, Randomizer, Rennen …)
// und mit dem normalen Spielstand, weil sie nur das Aussehen ändern. Pakete liegen in Resourcen\HD-Texturen\<Spiel>\<Paket>, beim Start
// kommen sie auf demselben Weg ins Programm wie Mods (mods.js), und MODS.clean() räumt sie vor dem nächsten Start wieder weg.
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises;
const DIRS = require("./dirs.js"), SAVES = require("./saves.js"), ROMID = require("./romid.js"), MODS = require("./mods.js"), M = MODS._;
const { ZELDA } = require("./games.js");

// dl: lädt der Launcher selbst (page: Seite des Autors, re: Datei darauf, url: feste Adresse). Ohne dl gibt es das Paket nur auf der Seite des Autors,
// der eine Verlinkung statt eigener Downloads möchte.
const EVIL = "https://evilgames.eu/texture-packs/", HM = "https://www.henrikomagnifico.com/";
const reloaded = (short, name, ship, sizes) => [["hd", "HD", "für die meisten PCs"], ["4k", "4K", "für starke Grafikkarten"]].map(([k, l, d], i) => ({ id: short + "-" + k, name: name + " " + l, by: "GhostlyDark", desc: d, size: sizes[i], page: EVIL + short + "-reloaded.htm",
  dl: { page: EVIL + short + "-reloaded.htm", re: new RegExp("href=\"([^\"]*/" + short + "-reloaded-[^\"/]*-" + ship + "-o2r-" + k + "\\.7z)\"", "i") } }));
const hm = (id, name, p) => [{ id, name, by: "Henriko Magnifico", desc: "", page: HM + p }];
const CATALOG = {
  "Ocarina of Time": reloaded("oot", "OoT Reloaded", "ship", [0.67e9, 12.6e9]),
  "Majora’s Mask": reloaded("mm", "MM Reloaded", "2ship", [0.72e9, 6.2e9]),
  "Four Swords Adventures": [{ id: "fsa-hd", name: "Four Swords Adventures HD", by: "v1993", desc: "für die europäische Fassung gemacht", page: "https://github.com/v1993/fsa-hd", dl: { url: "https://github.com/v1993/fsa-hd/releases/latest/download/G4SP01.7z" } }],
  "Twilight Princess": hm("tp4k", "Twilight Princess 4K", "zelda-twilight-princess-4k"),
  "The Wind Waker": hm("ww4k", "Wind Waker 4K", "wind-waker-4k"),
  "Skyward Sword": hm("ss4k", "Skyward Sword 4K", "zelda-skyward-sword-4k"),
  "Ocarina of Time 3D": hm("oot3d4k", "OoT3D 4K", "zelda-ocarina-of-time-3d-4k"),
  "Majora’s Mask 3D": hm("mm3d4k", "MM3D 4K", "zelda-majoras-mask-3d-4k"),
  "A Link Between Worlds": hm("albw4k", "ALBW 4K", "zelda-a-link-between-worlds-4k")
};
const FILES = { ship: ".o2r und .otr, auch als .zip oder .7z", dolphin: "Textur-Pakete für Dolphin (tex1_….png oder .dds), am einfachsten als .zip", azahar: "Textur-Pakete für Azahar (tex1_….png), am einfachsten als .zip", rom: "HD-Pakete für Mesen (mit hires.txt), am einfachsten als .zip" };

let X = null; // { cfg, save, azaharIni, env, send }
const C = () => X.cfg(), game = t => { const g = ZELDA.flatMap(s => s.g).find(x => x.t === t); if (!g || !kindOf(g)) throw new Error("Für dieses Spiel gibt es keine HD-Texturen."); return g; };
const kindOf = g => { const k = M.KIND[g.emu]; return k === "ship" || k === "dolphin" || k === "azahar" ? k : k === "rom" && g.ext.includes(".nes") ? "rom" : null; };
const WANT = { ship: "ship", dolphin: "tex", azahar: "tex", rom: "hd" };
const dirOf = g => path.join(DIRS.get("hd"), SAVES.folderName(g.t));
const busy = new Map(); // Titel -> { id, pct, msg, ab }

async function list(g) {
  const d = dirOf(g), kind = kindOf(g), out = []; let L = []; try { L = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return out; }
  for (const f of L) { if (f.name.startsWith(".") || !f.isDirectory() && !(kind === "ship" && M.SHIPX.test(f.name))) continue;
    let v = await M.inspect(kind, d, f.name); if (!v.bad && v.type !== WANT[kind]) v = { bad: "Das ist kein Textur-Paket, sondern ein Mod. Füge es bei „Mods“ hinzu." }; out.push({ name: f.name, v }); }
  return out.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
}
async function info(title) {
  const g = ZELDA.flatMap(s => s.g).find(x => x.t === title); if (!g || !kindOf(g) || (C().custom || {})[title]) return null;
  const L = await list(g), on = (C().hd || {})[title] || "", b = busy.get(title), cat = CATALOG[title] || [];
  return { files: FILES[kindOf(g)], on: L.some(x => x.name === on && !x.v.bad) ? on : "", packs: L.map(x => ({ name: x.name, bad: x.v.bad || "" })), busy: b ? { id: b.id, pct: b.pct, msg: b.msg } : null,
    cat: cat.map(c => ({ id: c.id, name: c.name, by: c.by, desc: c.desc, size: c.size || 0, page: c.page, dl: !!c.dl, have: L.some(x => x.name === c.name) })) };
}
async function set(title, name) {
  const g = game(title); if (name && !(await list(g)).some(x => x.name === name && !x.v.bad)) throw new Error("Dieses Paket gibt es nicht mehr.");
  C().hd = Object.assign({}, C().hd); if (name) C().hd[title] = name; else delete C().hd[title]; await X.save(); return true;
}
async function pathOf(title, name) { const g = game(title); if (!(await list(g)).some(x => x.name === name)) throw new Error("Dieses Paket gibt es nicht mehr."); return path.join(dirOf(g), name); }

// Datei, Archiv oder Ordner prüfen und als Paket ablegen → Name
async function put(g, src, name) {
  const d = dirOf(g), kind = kindOf(g), tmp = path.join(d, ".neu-" + process.pid + "-" + Date.now()), nm = SAVES.folderName(name.replace(M.ARCH, "").replace(M.SHIPX, "").replace(/^\.+/, "") || "Paket"), t = path.join(tmp, nm);
  try {
    await fsp.mkdir(t, { recursive: true });
    if ((await fsp.stat(src)).isDirectory()) { if (M.within(d, src) || M.within(src, d)) throw new Error("Dieser Ordner gehört schon zu den HD-Texturen."); await fsp.cp(src, t, { recursive: true }); }
    else if (M.ARCH.test(src) || /\.7z\.001$/i.test(src)) await M.unpack(src, t);
    else if (kind === "ship" && M.SHIPX.test(src)) await fsp.copyFile(src, path.join(t, path.basename(src)));
    else throw new Error("„" + name + "“ passt nicht. Dieses Spiel nimmt: " + FILES[kind] + ".");
    const v = await M.inspect(kind, tmp, nm); if (v.bad || v.type !== WANT[kind]) throw new Error("In „" + name + "“ sind keine passenden HD-Texturen. Dieses Spiel nimmt: " + FILES[kind] + ".");
    const to = M.free(path.join(d, nm)); await fsp.rename(t, to); return path.basename(to);
  } catch (e) { throw e.code === "ENOSPC" ? new Error("Auf dem Laufwerk ist kein Platz mehr.") : e; }
  finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}
async function add(title, paths) {
  const g = game(title), err = []; let last = "", n = 0;
  if (busy.has(title)) throw new Error("Es wird schon ein Paket eingerichtet."); busy.set(title, { id: "", pct: null, msg: "Wird eingerichtet …" });
  try { for (const p of paths) try { last = await put(g, p, path.basename(p)); n++; } catch (e) { console.error(e); err.push(e.message); } } finally { busy.delete(title); }
  if (last) await set(title, last); return { n, err };
}

// ---------- Herunterladen ----------
const UA = { "User-Agent": "zelda-launcher" };
const net = (u, o) => fetch(u, Object.assign({}, o, { headers: Object.assign({}, UA, o && o.headers) })).catch(e => { if (e.name === "AbortError") throw e; throw new Error("Keine Verbindung zu " + new URL(u).hostname + ". Bist du online?"); });
async function findUrl(c, signal) {
  if (c.dl.url) return c.dl.url;
  const r = await net(c.dl.page, { signal }); if (!r.ok) throw new Error("Die Seite des Pakets antwortet nicht (HTTP " + r.status + ").");
  const m = (await r.text()).match(c.dl.re); if (!m) throw new Error("Der Download wurde nicht gefunden. Lade das Paket von der Seite des Autors und füge es hier hinzu.");
  const u = new URL(m[1], c.dl.page); if (u.protocol !== "https:" || u.host !== new URL(c.dl.page).host) throw new Error("Unsichere Adresse abgelehnt."); return u.href;
}
// Große Dateien: Nach einem Abbruch geht es beim nächsten Mal an derselben Stelle weiter
async function fetchTo(url, file, signal, tell) {
  let have = 0; try { have = (await fsp.stat(file)).size; } catch (e) {}
  let r = await net(url, { signal, headers: have ? { Range: "bytes=" + have + "-" } : {} });
  if (r.status === 416) { await fsp.rm(file, { force: true }); have = 0; r = await net(url, { signal }); }
  if (!r.ok) throw new Error("Download fehlgeschlagen (HTTP " + r.status + ").");
  if (r.status !== 206) have = 0;
  const len = r.headers.get("content-encoding") ? 0 : +r.headers.get("content-length") || 0, total = len ? have + len : 0; let got = have;
  if (total) try { const s = await fsp.statfs(path.dirname(file)); if (s.bavail * s.bsize < (total - have) + total * 1.1) throw Object.assign(new Error("x"), { code: "ENOSPC" }); } catch (e) { if (e.code === "ENOSPC") throw e; }
  await require("stream/promises").pipeline(r.body, async function* (src) { for await (const b of src) { got += b.length; tell(got, total); yield b; } }, fs.createWriteStream(file, { flags: have ? "a" : "w" }), { signal });
  if (total && got !== total) throw new Error("Der Download wurde unterbrochen. Beim nächsten Mal geht es dort weiter.");
}
async function get(title, id) {
  const g = game(title), c = (CATALOG[title] || []).find(x => x.id === id); if (!c || !c.dl) throw new Error("Dieses Paket gibt es nicht."); if (busy.has(title)) throw new Error("Es wird schon ein Paket eingerichtet.");
  const ab = new AbortController(), b = { id, pct: 0, msg: "Lade herunter …", ab }, say = (pct, msg) => { if (pct === b.pct && msg === b.msg) return; b.pct = pct; b.msg = msg; X.send({ title, id, pct, msg }); };
  busy.set(title, b);
  try {
    const d = dirOf(g), url = await findUrl(c, ab.signal), tmp = path.join(d, ".laden"), nm = path.basename(new URL(url).pathname), file = path.join(tmp, nm); await fsp.mkdir(tmp, { recursive: true });
    for (const n of await fsp.readdir(tmp)) if (n !== nm) await fsp.rm(path.join(tmp, n), { recursive: true, force: true }); // Reste eines anderen Pakets oder einer alten Version
    await fetchTo(url, file, ab.signal, (got, total) => say(total ? Math.floor(got / total * 100) : null, "Lade herunter …"));
    say(null, "Entpacke …"); let name; try { name = await put(g, file, c.name + ".7z"); } catch (e) { if (!/kein Platz/.test(e.message)) await fsp.rm(file, { force: true }); throw e; }
    await fsp.rm(tmp, { recursive: true, force: true }); await set(title, name); return { name };
  } catch (e) {
    if (ab.signal.aborted) return { stopped: true }; console.error(e);
    throw e.code === "ENOSPC" ? new Error("Auf dem Laufwerk ist nicht genug Platz für dieses Paket.") : /terminated|ECONNRESET|socket|network/i.test(e.message) ? new Error("Der Download wurde unterbrochen. Beim nächsten Mal geht es dort weiter.") : e;
  } finally { busy.delete(title); X.send({ title, id, done: true }); }
}
const stop = title => { const b = busy.get(title); if (b && b.ab) b.ab.abort(); return true; };

// ---------- Start ----------
// Eingeschaltetes Paket dieses Spiels oder null (emu: das Programm, das wirklich startet)
async function active(g, emu) {
  const n = (C().hd || {})[g.t], kind = kindOf(g); if (!n || !kind || !(M.KIND[emu] === M.KIND[g.emu] || kind === "ship" && /^(soh|2s2h)/.test(emu)) || kind === "rom" && emu !== "mesen") return null;
  return (await list(g)).find(x => x.name === n && !x.v.bad) || null;
}
// g: Spiel mit dem Programm, das startet. → Schalter für den Start
async function stage(g, hd, exe, rom) {
  const kind = hd.v.type === "ship" ? "ship" : hd.v.type === "hd" ? "rom" : g.emu, d = dirOf(g);
  if (kind === "ship") { await M.shipStage(g, exe, [hd]); return []; }
  if (kind === "rom") { await M.hdStage(exe, hd, rom); return []; }
  if (kind === "dolphin") { const out = { rom, run: rom, args: [], warn: [] }; await M.dolphinStage(g, d, [hd], out, { opt: {} }); return out.args; }
  // Azahar: Verknüpfung auf den Paket-Ordner statt tausender einzelner Dateien
  const tid = (ROMID.ctrTitleId(rom) || (C().saveIds || {})[g.t] || "").toUpperCase(); if (!tid) throw new Error("Aus dieser Spieldatei lässt sich die Title-ID nicht lesen. HD-Texturen gehen mit .3ds, .cci oder .cxi (entschlüsselt).");
  const to = path.join(SAVES.azaharUserDir(exe, X.env()), "load", "textures", tid);
  if (M.exists(to) || M.isLink(to)) { if (!M.exists(path.join(to, M.MARK)) && !M.isLink(to) && (await fsp.readdir(to)).length) throw new Error("In Azahar liegt schon ein anderes Textur-Paket für dieses Spiel (" + to + ")."); await M.wipe(to); }
  const conf = hd.v.files.find(f => /(^|\/)pack\.json$/i.test(f)), root = path.join(hd.v.root, conf ? path.dirname(conf) : "");
  await fsp.writeFile(path.join(root, M.MARK), "Von Boat2Frendian angelegt.\r\n"); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.symlink(await fsp.realpath(root), to, "junction");
  X.azaharIni(exe, "Utility", { custom_textures: "true" }); return [];
}
module.exports = { init: o => { X = o; }, info, set, pathOf, add, get, stop, active, stage, net, fetchTo, dirOf: t => dirOf(game(t)), kind: t => kindOf(game(t)), CATALOG };
