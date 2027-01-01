// Savestates auf der Spielseite: Liste mit Vorschaubild und Start direkt aus einem Savestate.
// Jede Startart sieht nur ihre eigenen. Mesen, mGBA und melonDS speichern schon in Saves\<Spiel>\<Startart>\Savestates. Dolphin und Azahar haben einen
// Ordner für alle, dort zählt nur, was der Launcher selbst beim Spielen gesehen hat (Datei DATA\savestates.json), sonst käme ein Randomizer ins normale Spiel.
// Bilder: mGBA und Mesen legen eins in die Datei, sonst nimmt der Launcher beim Speichern das Spielfenster auf (Screenshots\<Spiel>\Savestates\<Startart>).
"use strict";
const path = require("path"), fs = require("fs"), zlib = require("zlib"), { nativeImage, desktopCapturer } = require("electron");
const DIRS = require("./dirs.js"), SAVES = require("./saves.js"), ROMID = require("./romid.js"), RACEW = require("./racewatch.js");
// Dateiname je Emulator: re[1] = Spiel, re[2] = Platz. eigen: liegt im Ordner der Startart
const EMUS = {
  mesen: { re: /^(.+)_(\d+)\.mss$/i, eigen: true, win: /mesen/i }, mgba: { re: /^(.+)\.ss(\d)$/i, eigen: true, win: /mgba/i }, melonds: { re: /^(.+)\.ml(\d+)$/i, eigen: true, win: /melonds/i },
  dolphin: { re: /^([A-Z0-9]{6})\.s(\d\d)$/i, win: /dolphin/i }, azahar: { re: /^([0-9A-F]{16})\.(\d\d)\.cst$/i, win: /azahar/i }
};
const WAY = { normal: "Normal", rando: "Randomizer", mods: "Mit Mods" }, EVERY = 1500, MAX = 24;
let H = null, menue = null;
const base = f => path.basename(f || "").replace(/\.[^.]+$/, ""), low = s => String(s).toLowerCase();
const lesen = () => { try { const o = JSON.parse(fs.readFileSync(H.file, "utf8")); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
// Mehrere Launcher-Fenster dürfen offen sein: vor jedem Schreiben frisch lesen
function merken(t, f) { const o = lesen(), L = f(Array.isArray(o[t]) ? o[t] : []); if (L.length) o[t] = L; else delete o[t]; fs.mkdirSync(path.dirname(H.file), { recursive: true }); fs.writeFileSync(H.file + ".tmp", JSON.stringify(o)); fs.renameSync(H.file + ".tmp", H.file); }
const spiel = t => H.games().find(g => g.t === t);
const relOf = (g, dir) => path.relative(SAVES.gameDir(g), dir).split(path.sep).join("/");
const bildDir = (g, rel) => path.join(DIRS.get("shots"), SAVES.folderName(g.t), "Savestates", ...rel.split("/").filter(Boolean));
// Ordner der Savestates. dir: Spielstand-Ordner der Startart
function ort(emu, dir, exe) { return EMUS[emu].eigen ? path.join(dir, "Savestates") : emu === "dolphin" ? path.join(H.dolphinUser(exe), "StateSaves") : path.join(H.azaharUser(exe), "states"); }
function dateien(emu, dir, id) {
  const L = []; let N = []; try { N = fs.readdirSync(dir); } catch (e) { return L; }
  for (const n of N) { const m = EMUS[emu].re.exec(n); if (!m || id && low(m[1]) !== low(id)) continue; try { const s = fs.statSync(path.join(dir, n)); if (s.isFile() && s.size) L.push({ n, spiel: m[1], platz: Number(m[2]), t: s.mtimeMs, size: s.size }); } catch (e) {} }
  return L;
}

// ---------- Bilder ----------
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const NES = "666666002A881412A73B00A45C007E6E00406C0600561D003335000B4800005200004F0800404D000000000000000000ADADAD155FD94240FF7527FEA01ACCB71E7BB53120994E006B6D003887000C9300008F32007C8D000000000000000000FFFEFF64B0FF9290FFC676FFF36AFFFE6ECCFE8170EA9E22BCBE0088D8005CE43045E08248CDDE4F4F4F000000000000FFFEFFC0DFFFD3D2FFE8C8FFFBC2FFFEC4EAFECCC5F7D8A5E4E594CFEF96BDF4ABB3F3CCB5EBF2B8B8B8000000000000";
const PAL = Buffer.from(NES, "hex");
// Bild aus einer .mss-Datei von Mesen: „MSS“, Version, Format, Konsole, dann Größe, Breite, Höhe, Maßstab, gepackte Größe, Daten (2 Byte je Punkt)
function mesenBild(b) {
  if (b.length < 40 || b.toString("latin1", 0, 3) !== "MSS") return null; const u = i => b.readUInt32LE(3 + i * 4);
  if (u(1) <= 3) return null; const nes = u(2) === 2, size = u(3), w = u(4), h = u(5), pack = u(7);
  if (!w || !h || w > 2048 || h > 2048 || size < w * h * 2 || size > 1 << 24 || pack > 2 << 20) return null;
  const px = zlib.inflateSync(b.subarray(35, 35 + pack), { maxOutputLength: size }), out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = px.readUInt16LE(i * 2); let r, g, bl; if (nes) { const p = (v & 63) * 3; r = PAL[p]; g = PAL[p + 1]; bl = PAL[p + 2]; } else { r = (v & 31) * 255 / 31; g = (v >> 5 & 31) * 255 / 31; bl = (v >> 10 & 31) * 255 / 31; } out[i * 4] = bl; out[i * 4 + 1] = g; out[i * 4 + 2] = r; out[i * 4 + 3] = 255; }
  return { w, h, out };
}
function bildVon(emu, f, jpg) {
  try {
    if (emu === "mgba") { const b = fs.readFileSync(f); if (b.subarray(0, 8).equals(PNG)) return "data:image/png;base64," + b.toString("base64"); }
    if (emu === "mesen") { const m = mesenBild(fs.readFileSync(f)); if (m) return nativeImage.createFromBitmap(m.out, { width: m.w, height: m.h }).toDataURL(); }
  } catch (e) {}
  try { return jpg ? "data:image/jpeg;base64," + fs.readFileSync(jpg).toString("base64") : ""; } catch (e) { return ""; }
}
async function aufnehmen(emu, ch) {
  const hw = ch.__kon && ch.__kon.hwnd, holen = t => desktopCapturer.getSources({ types: [t], thumbnailSize: { width: 480, height: 360 } }).then(L => L.filter(x => !x.thumbnail.isEmpty()), () => []);
  const W = await holen("window"), s = hw && W.find(x => x.id.startsWith("window:" + hw + ":")) || W.find(x => EMUS[emu].win.test(x.name)) || (await holen("screen"))[0];
  return s ? s.thumbnail.toJPEG(85) : null;
}
// Schnellmenü (konsole.js): Bild vom Spiel, bevor das Menü aufging. Gilt für den nächsten Savestate dieses Spiels.
function bild(o) { if (!o || !o.jpeg) return; const b = Buffer.isBuffer(o.jpeg) ? o.jpeg : Buffer.from(String(o.jpeg).replace(/^data:[^,]*,/, ""), "base64"); menue = { title: o.title, jpeg: b, t: Date.now() }; }

// ---------- Beim Spielen: neue Savestates bemerken ----------
// o: { g, emu, mode, slot, dir (Spielstand-Ordner), exe, rom }
function run(ch, o) {
  const E = EMUS[o.emu]; if (!E || !WAY[o.mode]) return; let dir, id = "";
  try { dir = ort(o.emu, o.dir, o.exe); if (o.emu === "dolphin") id = ROMID.discId(o.rom); if (o.emu === "azahar") id = ROMID.ctrTitleId(o.rom); } catch (e) {} if (!dir || !E.eigen && !id) return;
  const rel = relOf(o.g, o.dir), old = new Map(dateien(o.emu, dir, id).map(x => [x.n, x.t])); let busy = false, ende = false;
  async function look(last) {
    if (busy) return; busy = true;
    try {
      for (const x of dateien(o.emu, dir, id)) {
        if (old.get(x.n) === x.t) continue; const neu = !(Date.now() - (look[x.n] || 0) < 4000); old.set(x.n, x.t); look[x.n] = Date.now(); // große Dateien wachsen noch: dasselbe Bild behalten
        const jpg = path.join(bildDir(o.g, rel), x.n + ".jpg"); let img = null;
        if (neu && !last && o.emu !== "mgba" && o.emu !== "mesen") { img = menue && menue.title === o.g.t && Date.now() - menue.t < 15000 ? menue.jpeg : await aufnehmen(o.emu, ch).catch(e => { console.warn("Savestate-Bild: " + e.message); return null; }); menue = null; }
        if (img) { fs.mkdirSync(path.dirname(jpg), { recursive: true }); fs.writeFileSync(jpg, img); } else if (neu) fs.rmSync(jpg, { force: true });
        merken(o.g.t, L => L.filter(y => !(y.n === x.n && y.emu === o.emu && (!E.eigen || y.rel === rel))).concat({ n: x.n, t: x.t, emu: o.emu, mode: o.mode, rel, slot: o.slot || 0, rom: path.basename(o.rom || "") }));
        const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("states", { title: o.g.t });
      }
    } catch (e) { console.error("Savestates: " + e.message); } busy = false;
  }
  const t = setInterval(() => look(false), EVERY); if (t.unref) t.unref();
  const fin = () => { if (ende) return; ende = true; clearInterval(t); setTimeout(() => look(true), 300); }; ch.on("exit", fin); ch.on("error", fin);
}

// ---------- Liste ----------
function liste(title) {
  const g = spiel(title), cfg = H.cfg(); if (!g) throw new Error("Dieses Spiel gibt es nicht."); if (cfg.custom[g.t]) return [];
  const all = lesen()[g.t], M = Array.isArray(all) ? all.filter(x => x && EMUS[x.emu] && WAY[x.mode]) : [], out = [], da = new Set(), roms = g.slots.map((_, i) => cfg.files[g.t + "#" + i]);
  const add = (emu, x, f, m) => out.push(Object.assign({ id: [emu, m.rel, x.n].join("|"), emu, f, platz: x.platz, t: x.t, auto: emu === "mesen" && x.platz === 11, way: WAY[m.mode], mode: m.mode, slot: m.slot, spiel: g.slots.length > 1 ? (g.slots[m.slot] || {}).l || "" : "", jpg: m.jpg || "", why: m.why || "" }));
  for (const m of M) { // vom Launcher gesehen
    const e = cfg.emuPaths[m.emu]; if (!e) continue; let dir; try { dir = ort(m.emu, path.join(SAVES.gameDir(g), ...m.rel.split("/")), e.exe); } catch (x) { continue; }
    const f = path.join(dir, m.n), x = dateien(m.emu, dir).find(y => y.n === m.n); if (!x) continue; const gleich = Math.abs(x.t - m.t) < 2000;
    if (!gleich && !EMUS[m.emu].eigen) continue; // inzwischen von einer anderen Startart oder ohne Launcher überschrieben
    da.add(low(f)); let why = "";
    if (m.mode === "rando" && H.randoDir(g, m.slot) !== path.join(SAVES.gameDir(g), ...m.rel.split("/"))) why = "Gehört zu einem anderen Seed.";
    else if (m.mode === "normal" && m.rom && low(path.basename(roms[m.slot] || "")) !== low(m.rom)) why = "Gehört zu einer anderen Spieldatei: " + m.rom;
    add(m.emu, x, f, Object.assign({}, m, { why, jpg: gleich ? path.join(bildDir(g, m.rel), m.n + ".jpg") : "" }));
  }
  // ältere aus dem Ordner des normalen Spiels: Der Dateiname sagt, zu welcher Spieldatei sie gehören
  if ((EMUS[g.emu] || {}).eigen) { const dir = path.join(SAVES.gameDir(g), "Savestates");
    for (const x of dateien(g.emu, dir)) { const f = path.join(dir, x.n); if (da.has(low(f))) continue; const i = roms.findIndex(r => r && low(base(r)) === low(x.spiel)); add(g.emu, x, f, { mode: "normal", rel: "", slot: Math.max(0, i), why: i < 0 ? "Gehört zu einer anderen Spieldatei: " + x.spiel : "" }); } }
  return out.sort((a, b) => b.t - a.t);
}
const list = title => liste(title).slice(0, MAX).map(x => ({ id: x.id, platz: x.platz, auto: x.auto, t: x.t, way: x.way, spiel: x.spiel, why: x.why, img: bildVon(x.emu, x.f, x.jpg) }));
function find(title, id) { const x = liste(title).find(y => y.id === id); if (!x) throw new Error("Diesen Savestate gibt es nicht mehr."); if (x.why) throw new Error(x.why); return x; }

// ---------- Starten ----------
// Mesen lädt einen Savestate nur im laufenden Spiel: Ein kleines Skript macht das gleich nach dem Start
function mesenLua(f, mem) {
  const q = s => "[==[" + String(s).replace(/\]==\]/g, "") + "]==]";
  return ["-- Boat2Frendian: Savestate laden", "local ref, n, fertig = nil, 0, false", "local function laden()", "  if fertig then return end fertig = true",
    "  local f = io and io.open(" + q(f) + ", 'rb') if not f then emu.displayMessage('Boat2Frendian', 'Savestate nicht lesbar') return end",
    "  local s = f:read('*a') f:close() emu.loadSavestate(s)", "end",
    "local ev ev = emu.addEventCallback(function() n = n + 1", "  if n == 3 then ref = emu.addMemoryCallback(laden, emu.callbackType.exec, 0, " + mem + ") end",
    "  if fertig and ref then emu.removeMemoryCallback(ref, emu.callbackType.exec, 0, " + mem + ") ref = nil emu.removeEventCallback(ev, emu.eventType.endFrame) end", "end, emu.eventType.endFrame)", ""].join("\n");
}
// -> { vorn, hinten: Argumente, started(ch), undo(ch) }. x: Eintrag aus find
function start(x, o) {
  const r = { vorn: [], hinten: [], started: () => {} };
  if (!fs.existsSync(x.f)) throw new Error("Diesen Savestate gibt es nicht mehr."); if (o.emu !== x.emu) throw new Error("Der Savestate gehört zu einem anderen Programm.");
  if (x.emu === "mgba") r.vorn = ["-t", x.f]; else if (x.emu === "dolphin") r.vorn = ["-s", x.f];
  else if (x.emu === "mesen") {
    const d = path.join(H.dataDir, "savestate"), sf = SAVES.mesenSettings(o.exe, H.env()); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
    const offen = (H.cfg().raceRestore || []).find(y => y.how === "mesen" && y.file === sf), m = RACEW.mesenPrep(sf, "", offen && offen.old); if (!m.ok) throw new Error("Mesen wurde noch nie geöffnet. Starte das Spiel einmal normal.");
    const s = path.join(d, "laden.mss"), lua = path.join(d, "Boat2Frendian-Savestate.lua"); fs.copyFileSync(x.f, s); fs.writeFileSync(lua, mesenLua(s, /\.(sfc|smc|swc|fig)$/i.test(o.rom) ? "0xFFFFFF" : "0xFFFF"));
    r.hinten = [lua]; const undo = H.keepRestore({ how: "mesen", file: sf, old: m.old }, null); r.failed = undo; r.started = ch => ch.on("exit", () => setTimeout(undo, 1000));
  } else { // melonDS und Azahar haben keinen Schalter dafür: Taste drücken lassen (Schnellmenü), sonst selbst drücken
    const neu = x.emu !== "azahar" || x.platz > 0 && dateien("azahar", path.dirname(x.f), path.basename(x.f).split(".")[0]).every(y => !y.platz || y.t <= x.t), taste = x.emu === "melonds" ? "F" + x.platz : neu ? "Strg+V" : "", K = H.konsole;
    if (x.emu === "melonds" && x.platz > 8) throw new Error("Diesen Platz kann nur melonDS selbst laden.");
    r.started = ch => { const auto = taste && typeof K.zustand === "function"; H.hint(o.title, taste ? (auto ? "Der Savestate wird gleich geladen. Falls nicht: " : "Sobald das Spiel läuft, lädst du den Savestate mit ") + taste + "." : "Lade den Savestate in Azahar über Emulation, Platz " + x.platz + ".");
      if (auto) setTimeout(() => { if (ch.exitCode === null && ch.signalCode === null) Promise.resolve().then(() => K.zustand(ch.pid, "load", x.emu === "azahar" ? 1 : x.platz)).catch(e => console.warn("Savestate laden: " + e.message)); }, x.emu === "melonds" ? 6000 : 15000); };
  }
  return r;
}
module.exports = { init: h => { H = h; }, run, bild, list, find, start, EMUS, _test: { mesenBild, mesenLua } };
