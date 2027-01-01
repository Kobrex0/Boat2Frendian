// Randomizer: Open-Source-Randomizer pro Spiel. Gearbeitet wird immer mit einer Kopie der Spieldatei.
const { app, ipcMain, shell, clipboard, dialog } = require("electron");
const path = require("path"), fs = require("fs"), fsp = fs.promises, { spawn, execFile } = require("child_process"), { AsyncLocalStorage } = require("async_hooks"), CISO = require("./ciso.js");

const LADXR_COMMIT = "b50027f7bb724b9a93d4e777c72fe953609766b4";
const PY_URL = "https://api.nuget.org/v3-flatcontainer/python/3.12.8/python.3.12.8.nupkg";

// type: cli (Launcher erstellt den Seed selbst), gui (Randomizer-Programm öffnet sich), web (offizielle Webseite), builtin (im PC-Port eingebaut), none
const NAMEN = require("./namen.js"), T = require("./tracker-defs.js");
const RANDO = {
  "The Legend of Zelda": { want: { reg: ["E"], ext: [".nes"] }, name: "ZORA", type: "cli", tool: "zora", src: "https://github.com/tetraly/zora", need: "US-Version der NES-Datei (PRG0 oder PRG1)", web: "https://zora.gg/" },
  "Zelda II: The Adventure of Link": { want: { reg: ["E"], ext: [".nes"] }, name: "Zelda II Randomizer", type: "cli", maker: "z2", gh: "Ellendar/Z2Randomizer", asset: /win.*x64.*\.zip$/i, exe: /^(Z2Randomizer|CrossPlatformUI\.Desktop)\.exe$/i, src: "https://github.com/Ellendar/Z2Randomizer", need: "US-Version der NES-Datei" },
  "A Link to the Past": { want: { reg: ["J"], noRev: true, ext: [".sfc", ".smc"] }, name: "ALttP Door Randomizer", type: "cli", tool: "alttp", src: "https://github.com/aerinon/ALttPDoorRandomizer", need: "Japanische Version 1.0 (.sfc)", web: "https://alttpr.com/de/randomizer" },
  "Link’s Awakening": { want: { reg: ["E", "U"], noRev: true, ext: [".gbc"] }, name: "LADXR", type: "cli", tool: "ladxr", src: "https://github.com/daid/LADXR", need: "Englische Version 1.0 von Link’s Awakening DX (.gbc)" },
  "Oracle of Seasons & Oracle of Ages": { want: { reg: ["E"], ext: [".gbc"] }, name: "Oracles Randomizer", type: "cli", tool: "oracles", src: "https://jangle.dev/oracles-randomizer/", need: "US-Versionen (.gbc)", web: "https://oosarando.zeldahacking.net/" },
  "The Minish Cap": { want: { reg: ["P", "X", "Y", "D"], ext: [".gba"] }, name: "Minish Cap Randomizer", type: "cli", tool: "mc", gh: "minishmaker/randomizer", tag: "v1.0.0-rc2.1", asset: /\.zip$/i, exe: /^MinishCapRandomizerUI\.exe$|^Minish.*UI.*\.exe$/i, cli: /^MinishCapRandomizerCLI\.exe$/i, src: "https://github.com/minishmaker/randomizer", need: "Europäische Version (.gba)" },
  "The Wind Waker": { want: { reg: ["E"], disc: /^GZLE/, ext: [".iso", ".gcm", ".ciso"] }, name: "Wind Waker Randomizer", type: "cli", tool: "ww", gh: "LagoLunatic/wwrando", tag: "1.10.0", asset: /\.zip$/i, exe: /^wwrando.*\.exe$/i, src: "https://github.com/LagoLunatic/wwrando", need: "US-Version für GameCube (.iso oder .ciso)" },
  "Four Swords Adventures": { want: { reg: ["E"], disc: /^G4SE/, ext: [".iso", ".gcm", ".ciso"] }, name: "FSA Randomizer", type: "cli", tool: "fsa", src: "https://github.com/EverydaySimpleDev/Four-Swords-Adventures-Randomizer", need: "US-Version (.iso oder .ciso)" },
  "Twilight Princess": { want: { disc: /^GZ2/ }, name: "Twilight Princess Randomizer", type: "cli", tool: "tp", src: "https://github.com/zsrtp/Randomizer-Web-Generator", need: "GameCube-Version (USA, Europa oder Japan). Der Randomizer erstellt eine Speicherdatei (.gci), die der Launcher beim Start in Dolphins Speicherkarte legt.", web: "https://tprandomizer.com/", seedFile: true },
  "Skyward Sword": { want: { reg: ["E"], disc: /^SOUE/, ext: [".iso"] }, name: "Skyward Sword Randomizer", type: "cli", tool: "ss", gh: "ssrando/ssrando", tag: "v2.3.0", asset: /\.zip$/i, exe: /^ssrando.*\.exe$/i, src: "https://github.com/ssrando/ssrando", need: "US-Version 1.00 (.iso)" },
  "A Link Between Worlds": { want: { reg: ["E"], ext: [".3ds", ".cci"] }, name: "ALBW Randomizer", type: "cli", tool: "albw", gh: "rickfay/z17-randomizer", asset: /\.zip$/i, exe: /^albw-randomizer\.exe$/i, src: "https://github.com/rickfay/z17-randomizer", need: "US-Version, entschlüsselt (.3ds). Azahar muss auf Englisch stehen." },
  "Ocarina of Time 3D": { want: { reg: ["E", "P"], ext: [".3ds", ".cci", ".cxi"] }, name: "OoT3D Randomizer", type: "cli", tool: "ctr", id: "oot3dr", gh: "gamestabled/OoT3D_Randomizer", asset: /\.3dsx$/i, exe: /\.3dsx$/i, tids: { E: "0004000000033500", P: "0004000000033600" }, src: "https://github.com/gamestabled/OoT3D_Randomizer", need: "US- oder EU-Version, entschlüsselt (.3ds)" },
  "Majora’s Mask 3D": { want: { reg: ["E"], ext: [".3ds", ".cci", ".cxi"] }, name: "MM3D Randomizer", type: "cli", tool: "ctr", id: "mm3dr", gh: "Z3DR/MM3D_Randomizer", asset: /\.3dsx$/i, exe: /\.3dsx$/i, tids: { E: "0004000000125500" }, src: "https://github.com/Z3DR/MM3D_Randomizer", need: "US-Version, entschlüsselt (.3ds)" },
  "The Wind Waker HD": { want: { reg: ["E"], wiiu: "0005000010143500", ext: [".rpx"] }, name: "Wind Waker HD Randomizer", type: "cli", tool: "wwhd", gh: "SuperDude88/TWWHD-Randomizer", asset: /_windows\.zip$/i, exe: /^wwhd_rando\.exe$/i, src: "https://github.com/SuperDude88/TWWHD-Randomizer", need: "US-Version als entpackter Spielordner (mit code, content und meta), z. B. mit Dumpling von deiner Wii U gesichert oder in Cemu installiert" },
  "Twilight Princess HD": { type: "none", why: "Für Twilight Princess HD gibt es bisher keinen Randomizer. Den Twilight Princess Randomizer gibt es für die GameCube-Fassung, die findest du beim Spiel „Twilight Princess“." },
  "Breath of the Wild": { type: "none", why: "Für Breath of the Wild gibt es Randomizer von Fans, sie sind aber noch nicht in den Launcher eingebaut.", src: "https://github.com/MelonSpeedruns/BotwRandomizer" },
  "Ocarina of Time": { name: "Ship of Harkinian", type: "builtin", tool: "soh", emu: "soh", hint: "Im Spiel das Menü öffnen (Esc bzw. F1) → Randomizer → Seed erstellen. Danach eine neue Randomizer-Datei im Spielmenü anlegen." },
  "Majora’s Mask": { name: "2 Ship 2 Harkinian", type: "builtin", tool: "2s2h", emu: "2s2h", hint: "Im Spiel Esc drücken → Randomizer einschalten, Seed und Einstellungen wählen. Danach eine neue Datei im Spielmenü anlegen." },
  "Four Swords": { type: "none", why: "Für Four Swords gibt es bisher keinen Open-Source-Randomizer." },
  "Phantom Hourglass": { type: "none", why: "Der Open-Source-Randomizer für Phantom Hourglass ist noch in Entwicklung und funktioniert noch nicht.", src: "https://github.com/phst-randomizer/ph-randomizer" },
  "Spirit Tracks": { type: "none", why: "Für Spirit Tracks gibt es bisher keinen Open-Source-Randomizer." },
  "Tri Force Heroes": { type: "none", why: "Für Tri Force Heroes gibt es bisher keinen Open-Source-Randomizer." }
};
const ALBW_ID = "00040000000EC300";

let cfg, save, win, EMU;
const DATA = () => app.getPath("userData");
const RDIR = () => require("./dirs.js").get("rando");
const TOOLS = () => path.join(RDIR(), "Programme");
function docs() { try { return app.getPath("documents"); } catch (e) { return app.getPath("home"); } }
function safe(s) { return String(s).replace(/[<>:"/\\|?*\u0000-\u001F’]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Spiel"; }
function gameDir(key) { const [t, slot] = key.split("#"); return path.join(RDIR(), "Spiele", safe(t) + (slot && slot !== "0" ? " " + (+slot + 1) : "")); }
function R() { cfg.rando = cfg.rando || {}; return cfg.rando; }
function send(key, msg, pct, done) { if (win && !win.isDestroyed()) win.webContents.send("rando-progress", { key, msg, pct, done: !!done }); }

async function getJSON(url) {
  const r = await fetch(url, { headers: { "User-Agent": "zelda-launcher", Accept: "application/vnd.github+json" } });
  if (!r.ok) throw new Error("HTTP " + r.status + " bei " + url); return r.json();
}
async function download(url, file, cb) {
  const r = await fetch(url, { headers: { "User-Agent": "zelda-launcher" } });
  if (!r.ok) throw new Error("Download fehlgeschlagen (HTTP " + r.status + ")");
  const total = +r.headers.get("content-length") || 0; let got = 0;
  // pipeline meldet auch Schreibfehler (Platte voll, Datei gesperrt). Ohne das würde der ganze Launcher abstürzen
  try { await require("stream/promises").pipeline(require("stream").Readable.fromWeb(r.body), async function* (src) { for await (const b of src) { got += b.length; if (total && cb) cb(Math.round(got / total * 85)); yield b; } }, fs.createWriteStream(file)); }
  catch (e) { await fsp.rm(file, { force: true }).catch(() => {}); throw new Error(e.code === "ENOSPC" ? "Download fehlgeschlagen: Auf der Festplatte ist kein Platz mehr frei." : "Download abgebrochen: " + e.message); }
}
function unzip(file, dest, sevenZip) { return new Promise((res, rej) => execFile(sevenZip(), ["x", "-y", "-o" + dest, file], e => e ? rej(e) : res())); }
async function findFile(dir, test, depth = 0) {
  let list; try { list = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return null; }
  for (const f of list) { const p = path.join(dir, f.name); if (f.isFile() && test(f.name, p)) return p; }
  for (const f of list) if (f.isDirectory() && depth < 4) { const r = await findFile(path.join(dir, f.name), test, depth + 1); if (r) return r; }
  return null;
}
const NOT_WIN = /linux|ubuntu|mac|osx|darwin|arm|aarch64|source|x86(?!_64)|win32|32bit|\.tar\./i;
async function releaseAssets(gh, re, tag) {
  let list = [];
  if (tag) { try { list = [await getJSON(`https://api.github.com/repos/${gh}/releases/tags/${tag}`)]; } catch (e) {} }
  if (!list.length) { try { list = [await getJSON(`https://api.github.com/repos/${gh}/releases/latest`)]; } catch (e) {} }
  if (!list.length || !list[0].assets.some(a => re.test(a.name))) list = list.concat(await getJSON(`https://api.github.com/repos/${gh}/releases?per_page=15`));
  for (const rel of list) {
    const as = (rel.assets || []).filter(a => re.test(a.name) && !NOT_WIN.test(a.name));
    if (as.length) return { assets: as.map(a => ({ url: a.browser_download_url, name: a.name })), version: rel.tag_name };
  }
  throw new Error("Keine Windows-Version im Release gefunden.");
}
const PY_PKGS = ["aenum", "fast-enum", "python-bps-continued", "colorama", "aioconsole", "websockets", "pyyaml"];
const DOOR_COMMIT = "512407184e92d8b1f3c43ef273684fff5da6f206";
const ZORA_COMMIT = "87babd28e001cd01410d3a1cdbfe4a171944cfa2";
const BUNDLED = () => app.isPackaged ? path.join(process.resourcesPath, "tools") : path.join(__dirname, "..", "tools");
// .NET 8 Laufzeit für die mitgelieferten FSA- und TP-Randomizer: vorhandene Installation oder offizielles Zip von Microsoft
// ver: 8 (eigene Randomizer) oder 10 (FSA AP Patcher für Archipelago), je ein eigener Ordner
function ensureDotnet(key, sevenZip, ver = 8) { return withLock("dotnet", key, () => loadDotnet(key, sevenZip, ver)); }
async function loadDotnet(key, sevenZip, ver) {
  const own = path.join(TOOLS(), ver === 8 ? "dotnet" : "dotnet" + ver), ownExe = path.join(own, "dotnet.exe");
  const has8 = d => { try { return fs.readdirSync(path.join(d, "shared", "Microsoft.NETCore.App")).some(v => v.startsWith(ver + ".")); } catch (e) { return false; } };
  if (fs.existsSync(ownExe) && has8(own)) return ownExe;
  const sys = path.join(process.env.ProgramFiles || "C:\\Program Files", "dotnet"); if (fs.existsSync(path.join(sys, "dotnet.exe")) && has8(sys)) return path.join(sys, "dotnet.exe");
  send(key, "Lade .NET " + ver + " Laufzeit von Microsoft …", 2);
  const meta = await getJSON("https://builds.dotnet.microsoft.com/dotnet/release-metadata/" + ver + ".0/releases.json");
  const rel = (meta.releases || []).find(r => r.runtime && r.runtime.version === meta["latest-runtime"]) || meta.releases[0];
  const f = (rel.runtime.files || []).find(x => x.name === "dotnet-runtime-win-x64.zip"); if (!f) throw new Error(".NET " + ver + " Laufzeit nicht gefunden.");
  await fromZipUrl(key, f.url, own, sevenZip, ".NET " + ver + " Laufzeit"); if (!fs.existsSync(ownExe)) throw new Error(".NET " + ver + " Laufzeit konnte nicht entpackt werden.");
  return ownExe;
}
const FSA_VER = "Launcher-CLI 2";
const ORACLES_URL = "https://jangle.dev/oracles-randomizer/oracles-randomizer-4.2.0-windows-x64.zip";

function ensurePython(key, sevenZip) { return withLock("python", key, () => loadPython(key, sevenZip)); }
async function loadPython(key, sevenZip) {
  const py = path.join(TOOLS(), "python"), exe = path.join(py, "tools", "python.exe");
  if (fs.existsSync(exe)) return exe;
  send(key, "Lade Python (wird für diesen Randomizer gebraucht) …", 2);
  const f = path.join(TOOLS(), "python.zip"); await download(PY_URL, f, p => send(key, "Lade Python …", Math.round(p / 2)));
  await fsp.rm(py, { recursive: true, force: true }); await unzip(f, py, sevenZip); await fsp.rm(f, { force: true });
  if (!fs.existsSync(exe)) throw new Error("Python konnte nicht entpackt werden.");
  return exe;
}
// LADXR enthält Verknüpfungen (symlinks). 7-Zip bricht dabei ab, weil Windows sie nur mit Administratorrecht oder Entwicklermodus anlegt.
// Pythons zipfile legt stattdessen normale Dateien an, die Verknüpfungen werden hier durch eine Kopie der Zieldatei ersetzt.
const UNZIP_LINKS = `
import os, posixpath, stat, sys, zipfile
z, dest = zipfile.ZipFile(sys.argv[1]), sys.argv[2]
names = {i.filename: i for i in z.infolist()}
for i in names.values():
    out = z.extract(i, dest)
    if stat.S_ISLNK(i.external_attr >> 16):
        t = names.get(posixpath.normpath(posixpath.join(posixpath.dirname(i.filename), z.read(i).decode())))
        if t is not None and not t.is_dir():
            with open(out, "wb") as f:
                f.write(z.read(t))
`;
async function unzipPy(py, file, dest) {
  const r = await runLog(py, ["-I", "-c", UNZIP_LINKS, file, dest], {}, null);
  if (r.code !== 0) throw new Error("Entpacken fehlgeschlagen: " + r.log.trim().split(/\r?\n/).slice(-1)[0]);
}
async function fromZipUrl(key, url, dest, sevenZip, label, py) {
  const f = path.join(TOOLS(), "dl-" + Date.now() + ".zip"); await download(url, f, p => send(key, "Lade " + label + " …", 40 + Math.round(p / 2)));
  await fsp.rm(dest, { recursive: true, force: true }); if (py) await unzipPy(py, f, dest); else await unzip(f, dest, sevenZip); await fsp.rm(f, { force: true });
}

// ---------- Installation der Randomizer ----------
async function install(title, sevenZip) {
  const d = RANDO[title]; if (!d || !(d.gh || d.tool)) throw new Error("Für dieses Spiel gibt es nichts zu installieren.");
  const id = d.id || d.tool || d.gh.split("/")[1], dest = path.join(TOOLS(), id), key = title + "#0";
  await fsp.mkdir(TOOLS(), { recursive: true });
  cfg.randoTools = cfg.randoTools || {};
  if (d.tool === "ladxr") {
    const py = await ensurePython(key, sevenZip);
    await fromZipUrl(key, `https://codeload.github.com/daid/LADXR/zip/${LADXR_COMMIT}`, dest, sevenZip, "LADXR", py);
    const main = await findFile(dest, n => n === "main.py"); if (!main) throw new Error("LADXR: main.py nicht gefunden.");
    cfg.randoTools.ladxr = { dir: path.dirname(main), py, version: LADXR_COMMIT.slice(0, 7) };
  } else if (d.tool === "alttp") {
    const py = await ensurePython(key, sevenZip);
    await fromZipUrl(key, `https://codeload.github.com/aerinon/ALttPDoorRandomizer/zip/${DOOR_COMMIT}`, dest, sevenZip, "ALttP Door Randomizer");
    const main = await findFile(dest, n => n === "DungeonRandomizer.py"); if (!main) throw new Error("DungeonRandomizer.py nicht gefunden.");
    send(key, "Installiere Python-Pakete …", 92);
    const r = await runLog(py, ["-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location"].concat(PY_PKGS), { cwd: path.dirname(main) }, key);
    if (r.code !== 0) throw new Error("Python-Pakete konnten nicht installiert werden: " + r.log.trim().split(/\r?\n/).slice(-2).join(" "));
    cfg.randoTools.alttp = { dir: path.dirname(main), py, version: DOOR_COMMIT.slice(0, 7) };
  } else if (d.tool === "zora") {
    const py = await ensurePython(key, sevenZip);
    await fromZipUrl(key, `https://codeload.github.com/tetraly/zora/zip/${ZORA_COMMIT}`, dest, sevenZip, "ZORA");
    const api = await findFile(dest, n => n === "api.py" ); if (!api || path.basename(path.dirname(api)) !== "zora_web") throw new Error("ZORA: zora_web/api.py nicht gefunden.");
    cfg.randoTools.zora = { dir: path.dirname(path.dirname(api)), py, version: ZORA_COMMIT.slice(0, 7) };
  } else if (d.tool === "fsa" || d.tool === "tp") {
    const dn = await ensureDotnet(key, sevenZip);
    // im fertigen Launcher als eine .7z-Datei (schnelleres Entpacken des Launchers), beim Entwickeln als Ordner
    const src = path.join(BUNDLED(), d.tool), packed = src + ".7z";
    if (!fs.existsSync(packed) && !fs.existsSync(src)) throw new Error("Der mitgelieferte Randomizer fehlt im Launcher-Ordner.");
    send(key, "Entpacke Randomizer …", 95); await fsp.rm(dest, { recursive: true, force: true });
    if (fs.existsSync(packed)) { await fsp.mkdir(dest, { recursive: true }); await unzip(packed, dest, sevenZip); } else await copyDir(src, dest);
    if (d.tool === "tp") await fsp.writeFile(path.join(dest, ".env.development"), "TPRGEN_VOLUME_ROOT=volume\nTPRGEN_GENERATOR_ROOT=.\n");
    const dll = path.join(dest, d.tool === "fsa" ? "FSARandomizerCLI.dll" : "TPRandomizer.dll");
    cfg.randoTools[d.tool] = { dir: dest, dll, dotnet: dn, version: d.tool === "fsa" ? FSA_VER : "1.3.0" };
  } else if (d.tool === "oracles") {
    await fromZipUrl(key, ORACLES_URL, dest, sevenZip, "Oracles Randomizer");
    const exe = await findFile(dest, n => /^oracles-randomizer.*\.exe$/i.test(n)); if (!exe) throw new Error("oracles-randomizer.exe nicht gefunden.");
    await fixOraclesExe(exe);
    cfg.randoTools.oracles = { exe, version: "4.2.0" };
  } else {
    send(key, "Suche Version …", 2);
    const r = await releaseAssets(d.gh, d.asset, d.tag);
    let as = r.assets; if (!d.cli) as = as.slice(0, 1); // Minish Cap: Programm und Kommandozeile laden
    else if (as.some(a => /x64/i.test(a.name))) as = as.filter(a => /x64/i.test(a.name));
    await fsp.rm(dest, { recursive: true, force: true }); await fsp.mkdir(dest, { recursive: true });
    for (const a of as) {
      if (!/\.(zip|7z)$/i.test(a.name)) { await download(a.url, path.join(dest, a.name), p => send(key, "Lade " + a.name, p)); continue; } // z. B. .3dsx: direkt ablegen
      const f = path.join(TOOLS(), a.name); await download(a.url, f, p => send(key, "Lade " + a.name, p));
      send(key, "Entpacke …", 90); await unzip(f, path.join(dest, a.name.replace(/\.(zip|7z)$/i, "")), sevenZip); await fsp.rm(f, { force: true });
    }
    let exe = await findFile(dest, n => d.exe.test(n));
    if (!exe && d.tool !== "ctr") exe = await findFile(dest, n => /\.exe$/i.test(n) && !/unins|createdump|crashpad|vc_redist|cli/i.test(n));
    const cli = d.cli ? await findFile(dest, n => d.cli.test(n)) : null;
    if (!exe && !cli) throw new Error("Programmdatei nach dem Entpacken nicht gefunden.");
    cfg.randoTools[id] = { exe: exe || cli, cli, version: r.version };
  }
  await save(); send(key, "Fertig", 100); return true;
}
// Fehlt die Programmdatei (gelöscht, vom Virenscanner entfernt, Einrichten abgebrochen), gilt der Randomizer als nicht installiert
function toolOf(title) { const d = RANDO[title]; if (!d) return null; const id = d.id || d.tool || (d.gh && d.gh.split("/")[1]), t = id && cfg.randoTools && cfg.randoTools[id];
  return t && [t.exe, t.dll, t.dotnet, t.py, t.dir].every(p => !p || fs.existsSync(p)) ? t : null; }

// ---------- Kopie der Spieldatei ----------
// Aus allen Versionen des Spiels die Datei nehmen, die der Randomizer braucht (z. B. EU für Minish Cap)
function randoSource(key) {
  const t = key.split("#")[0], d = RANDO[t] || {}, C = ((cfg.cands || {})[key] || []).slice();
  if (cfg.files[key] && !C.some(c => c.p === cfg.files[key])) C.push({ p: cfg.files[key], reg: null });
  return require("./sorter.js").pickFor(C, d.want);
}
async function baseCopy(key) {
  const pick = randoSource(key); const src = pick && pick.p;
  if (!src || !fs.existsSync(src)) throw new Error("Für dieses Spiel ist noch keine Spieldatei zugeordnet.");
  const need = (RANDO[key.split("#")[0]] || {}).need;
  if (!pick.ok) throw new Error("Keine passende Version gefunden. Der Randomizer braucht: " + need + ". Leg sie in den Einsortier-Ordner.");
  const dir = path.join(gameDir(key), "Basis"); await fsp.mkdir(dir, { recursive: true });
  if (CISO.isCiso(src)) return CISO.cached(src, dir, p => send(key, "Wandle die Disc einmalig in eine .iso um …", p)); // die Randomizer lesen nur volle Discs
  const dst = path.join(dir, path.basename(src));
  const s = await fsp.stat(src); let same = false; try { const t = await fsp.stat(dst); same = t.size === s.size && t.mtimeMs >= s.mtimeMs; } catch (e) {}
  if (!same) { await fsp.copyFile(src, dst); }
  return dst;
}
// Seeds fürs Rennen liegen getrennt (Ordner „Rennen“, Eintrag .race). Sonst würde ein Rennen den Seed ersetzen, den man gerade allein spielt.
const RACING = new AsyncLocalStorage(); // gilt für alles, was race-make aufruft
function outDir(key) { return path.join(gameDir(key), RACING.getStore() ? "Rennen" : "Ausgabe"); }
function setMade(key, o) {
  o = Object.assign({ made: new Date().toISOString() }, o); const r = R()[key] = R()[key] || {};
  if (RACING.getStore()) r.race = o; else Object.assign(r, { mod: null, seed: null, pending: null, set: null, want: null }, o);
  return save();
}
const raceOf = key => { const r = R()[key] || {}, d = RANDO[key.split("#")[0]] || {}; return r.race || (EXTERN[d.tool || d.maker] ? r : {}); };

// Neueste passende Datei in der Ausgabe suchen
async function newestOut(key, exts, since) {
  let best = null;
  async function walk(d, depth) {
    let list; try { list = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return; }
    for (const f of list) {
      const p = path.join(d, f.name);
      if (f.isDirectory() && depth < 4) await walk(p, depth + 1);
      else if (f.isFile() && exts.includes(path.extname(f.name).toLowerCase())) { const st = await fsp.stat(p); if ((!since || st.mtimeMs >= since - 2000) && (!best || st.mtimeMs > best.t)) best = { p, t: st.mtimeMs }; }
    }
  }
  await walk(outDir(key), 0); return best && best.p;
}

// ---------- LADXR ----------
function runLog(exe, args, opts, key, input, limit) {
  return new Promise((res, rej) => {
    const ch = spawn(exe, args, Object.assign({ windowsHide: true }, opts)); let log = "", err = "", timer = null, late = false;
    const on = b => { log += b.toString(); if (!key) return; const l = log.trim().split(/\r?\n/).pop();
      const p = l.match(/^@@P (\d+) (.*)$/); if (p) send(key, p[2], +p[1]); else if (!l.startsWith("@@")) send(key, l.slice(0, 140), null); };
    ch.stdout.on("data", on); ch.stderr.on("data", b => { err += b; on(b); });
    // Eingabe immer schließen: Fragt ein Randomizer bei einem Fehler nach („Press Enter to exit“), würde er sonst ewig warten
    ch.stdin.on("error", () => {}); ch.stdin.end(input != null ? input : "");
    if (limit) timer = setTimeout(() => { late = true; ch.kill(); }, limit);
    ch.on("error", e => { clearTimeout(timer); rej(e); }); ch.on("close", code => { clearTimeout(timer);
      // Fehlermeldungen kommen oft vor der (gepufferten) normalen Ausgabe an und wären im Log weit oben. Den eigentlichen Fehler ans Ende stellen.
      if (code !== 0) { const L = err.trim().split(/\r?\n/), m = L.filter(x => /^(Unhandled exception|[\w.]*(Error|Exception)\b)/.test(x)).pop();
        if (m && !log.trim().endsWith(m)) { log = log.trim() + "\n" + L.slice(-15).join("\n") + "\n" + m; } }
      res({ code, log, late }); });
  });
}
const LADXR_DEFS = require("./rando-ladxr.json");
// Kurze, lesbare Ursache für die Meldung im Launcher.
function why(log) {
  const L = String(log || "").trim().split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const e = L.filter(x => /^(Unhandled exception|[\w.]*(Error|Exception|Failure)\b)|Randomization failed! Error:/.test(x)).pop();
  const t = e ? e.replace(/^Unhandled exception\.?\s*/, "").replace(/^.*Randomization failed! Error:\s*/, "") : L.filter(x => !/^at /.test(x)).slice(-3).join(" ");
  return t.length > 220 ? t.slice(0, 219) + "…" : t;
}
// Manche Seeds sind mit den gewählten Einstellungen nicht lösbar, der Randomizer bricht dann ab. Dann der Reihe nach Ersatz-Seeds
// probieren. Die Reihenfolge hängt nur vom Seed ab, im Rennen landen deshalb alle beim selben Ersatz-Seed.
function nextSeed(sd, i) {
  if (!i) return String(sd);
  const n = /^\d+$/.test(String(sd)) ? Number(sd) : parseInt(require("crypto").createHash("md5").update(String(sd)).digest("hex").slice(0, 7), 16); // Seeds aus Text (Twilight Princess)
  return String((n + i * 7919) % 999999998 + 1);
}
function newSeed() { return String(require("crypto").randomInt(10000000, 99999999)); }
async function trySeeds(key, name, sd, max, unsolvable, gen) {
  let last = "";
  for (let i = 0; i < max; i++) {
    const used = nextSeed(sd, i);
    try { return Object.assign({ seed: used }, await gen(used)); }
    catch (e) {
      if (!unsolvable.test(String(e && e.message || e) + "\n" + (e && e.log || ""))) throw e;
      send(key, "Seed " + used + " ist nicht lösbar, nehme den nächsten …", 10); last = why(e && e.log || String(e && e.message || e));
    }
  }
  throw new Error(name + ": Mit diesen Einstellungen wurde nach " + max + " Versuchen kein lösbarer Seed gefunden. Nimm weniger strenge Einstellungen oder einen anderen Seed." + (last ? " Letzte Meldung: " + last : ""));
}
// Der Randomizer erkennt die Spieldatei nicht (andere Fassung, Kopfdaten vom Kopierer, verändert): sagen, was er braucht
function wrongRom(title) { return new Error("Deine Spieldatei passt nicht zum Randomizer. Er braucht: " + RANDO[title].need + ", unverändert."); }
function toolErr(text, log) { const e = new Error(text + ": " + why(log)); e.log = log; return e; }
// Mehrere Launcher-Fenster teilen sich Randomizer-Programme, Arbeitsdateien und Ausgabe-Ordner. Pro Randomizer arbeitet deshalb
// immer nur ein Fenster, die anderen warten. Eine liegen gebliebene Sperre (Absturz) wird erkannt und entfernt.
let lockNo = 0;
async function withLock(name, key, fn) {
  await fsp.mkdir(TOOLS(), { recursive: true });
  const f = path.join(TOOLS(), "sperre-" + name + ".lock"), me = process.pid + ":" + (++lockNo); let bad = 0;
  for (;;) {
    try { await fsp.writeFile(f, me, { flag: "wx" }); break; }
    catch (e) {
      if (e.code !== "EEXIST" && ++bad > 20) throw e; // Windows meldet beim gleichzeitigen Löschen kurz EPERM/EBUSY
      let stale = false;
      try { const age = Date.now() - (await fsp.stat(f)).mtimeMs, pid = parseInt(await fsp.readFile(f, "utf8"), 10);
        let alive = true; if (pid) { try { process.kill(pid, 0); } catch (x) { alive = x.code === "EPERM"; } } else alive = age < 5000;
        stale = !alive || age > 120000; } catch (x) {}
      if (stale) await fsp.rm(f, { force: true }).catch(() => {});
      else { send(key, "Ein anderes Fenster benutzt den Randomizer gerade, warte …", null); await new Promise(res => setTimeout(res, 250)); }
    }
  }
  const beat = setInterval(() => { const d = new Date(); fsp.utimes(f, d, d).catch(() => {}); }, 5000);
  try { reload(); return await fn(); }
  finally { clearInterval(beat); try { if (await fsp.readFile(f, "utf8") === me) await fsp.rm(f, { force: true }); } catch (e) {} }
}
function lockName(title) { const d = RANDO[title] || {}; return String(d.id || d.tool || d.maker || (d.gh && d.gh.split("/")[1]) || "sonst").replace(/[^\w-]/g, ""); }
async function makeLadxr(key, settings) {
  const t = cfg.randoTools && cfg.randoTools.ladxr; if (!t || !fs.existsSync(t.py)) throw new Error("LADXR ist noch nicht installiert.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const seedTxt = String((settings && settings.seed) || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 32);
  const out = path.join(od, "LADX Randomizer " + (seedTxt || new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")) + ".gbc");
  await fsp.rm(out, { force: true }); // sonst würde bei einem Fehler eine ältere Datei mit demselben Seed als neu gelten
  const base0 = ["-I", "-c", "import sys,os,runpy;d=sys.argv[1];sys.path.insert(0,d);os.chdir(d);sys.argv=[os.path.join(d,'main.py')]+sys.argv[2:];runpy.run_path(sys.argv[0],run_name='__main__')", t.dir, base, "-o", out, "--spoilerformat", "text", "--spoilerfilename", out.replace(/\.gbc$/, " Spoiler.txt")];
  LADXR_DEFS.forEach(o => {
    const v = settings ? settings[o.key] : undefined; if (v === undefined || v === null || o.key === "seed") return;
    if (typeof o.def === "boolean") base0.push("-s", o.key + "=" + (v ? "1" : "0"));
    else if (o.opts) { if (o.opts.some(x => x[0] === v)) base0.push("-s", o.key + "=" + v); }
  });
  send(key, "LADXR erstellt deinen Seed …", 20);
  // Etwa jeder zweite feste Seed ist in LADXR nicht lösbar, dann bricht LADXR ab (ohne festen Seed versucht es selbst den nächsten).
  // Deshalb der Reihe nach Seed, Seedx1, Seedx2 … probieren. Die Reihenfolge ist fest, im Rennen landen alle beim selben Seed.
  let r = null, used = seedTxt;
  for (let i = 0; i <= 60; i++) {
    used = seedTxt && i ? seedTxt + "x" + i : seedTxt;
    r = await runLog(t.py, base0.concat(used ? ["-s", "seed=" + used] : []), { cwd: t.dir }, key);
    if (!seedTxt || r.code === 0 || !/does not produce a valid result/i.test(r.log)) break;
    send(key, "Seed " + used + " ist nicht lösbar, nehme den nächsten …", 20);
  }
  if (r.code !== 0 || !fs.existsSync(out)) {
    const md5 = require("crypto").createHash("md5").update(await fsp.readFile(base)).digest("hex");
    throw /AssertionError|KeyError|IndexError/.test(r.log) && md5 !== "07c211479386825042efb4ad31bb525f" ? wrongRom("Link’s Awakening") : new Error("LADXR ist fehlgeschlagen: " + why(r.log)); }
  return { file: out, seed: used || null };
}

// ---------- weitere Randomizer mit Einstellungen im Launcher ----------
const DEFS = require("./rando-defs.json");
// Werte, die es in der Auswahl nicht (mehr) gibt, fallen auf die Voreinstellung zurück
function valOf(defs, S, k) { const o = defs.find(x => x.key === k), v = S[k]; return v === undefined || (o && o.opts && !o.opts.some(x => String(x[0]) === String(v))) ? (o ? o.def : undefined) : v; }
function optName(id, k, v) { const o = ((DEFS[id].find(x => x.key === k) || {}).opts || []).find(x => x[0] === v); return o ? o[1] || v : v; }
function seedStr(S, digitsOnly) { const v = String((S && S.seed) || "").trim(); return digitsOnly ? v.replace(/\D/g, "").slice(0, 9) : v.replace(/[^0-9A-Za-z_-]/g, "").slice(0, 32); }
function stamp() { return new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-"); }

// Wind Waker 1.10: Einstellungen in settings.txt, mit „-noui“ mischt das Programm sofort los, schreibt die ISO und beendet sich
async function makeWW(key, S) {
  const t = toolOf("The Wind Waker"); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Wind Waker Randomizer ist noch nicht installiert.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const o = { clean_iso_path: base, output_folder: od, seed: seedStr(S) || ("Launcher" + Math.floor(Math.random() * 1e6)) };
  DEFS.ww.forEach(d => { if (d.key !== "seed") o[d.key] = valOf(DEFS.ww, S, d.key); });
  await fsp.writeFile(path.join(path.dirname(t.exe), "settings.txt"), JSON.stringify(o, null, 2));
  const since = Date.now(); send(key, "Wind Waker Randomizer erstellt deine ISO (dauert ein paar Minuten) …", null);
  const r = await runLog(t.exe, ["-noui"], { cwd: path.dirname(t.exe) }, key, null, 20 * 60000);
  const f = await newestOut(key, [".iso", ".gcm"], since);
  if (r.late || r.code !== 0 || !f) throw new Error("Wind Waker Randomizer ist fehlgeschlagen" + (r.late ? " (keine Antwort nach 20 Minuten)" : "") + ". " + (why(r.log) || "Den Grund hat er in seinem eigenen Fenster gezeigt. Oft sind zu wenige Fortschritts-Orte eingeschaltet, oder die Spieldatei ist keine vollständige US-ISO."));
  return { file: f, seed: o.seed };
}
// Skyward Sword: Die Kommandozeile (--noui) mischt nur. Entpacken und neue ISO bauen übernimmt ss_glue.py mit derselben Bibliothek.
const SS_DOL = "450a6806f46d59dcf8278db08e06f94865a4b18a"; // main.dol der US-Version 1.00
async function ensureSSPython(key) {
  const py = await ensurePython(key, SEVEN);
  if ((await runLog(py, ["-I", "-c", "import disc_riider_py"], {}, null)).code === 0) return py;
  send(key, "Installiere das ISO-Werkzeug …", 60);
  const r = await runLog(py, ["-I", "-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location", "--only-binary", ":all:", "disc-riider-py==0.3.2"], {}, key);
  if (r.code !== 0) throw new Error("Das ISO-Werkzeug konnte nicht installiert werden: " + r.log.trim().split(/\r?\n/).slice(-2).join(" "));
  return py;
}
async function ssGlue(py, req, key) {
  const glue = path.join(TOOLS(), "ss_glue.py"); await fsp.writeFile(glue, fs.readFileSync(path.join(__dirname, "ss_glue.py")));
  const r = await runLog(py, ["-I", glue], { cwd: TOOLS() }, key, JSON.stringify(req));
  if (r.code === 0 && r.log.includes("@@OK")) return;
  const m = r.log.match(/@@ERR (.*)/); throw new Error(m ? m[1].trim() : "Skyward Sword: " + (r.log.trim().split(/\r?\n/).slice(-2).join(" ") || "unbekannter Fehler"));
}
async function makeSS(key, S) {
  const t = toolOf("Skyward Sword"); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Skyward Sword Randomizer ist noch nicht installiert.");
  const dir = path.dirname(t.exe), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const pick = randoSource(key);
  if (!pick || !pick.p || !fs.existsSync(pick.p)) throw new Error("Für dieses Spiel ist noch keine Spieldatei zugeordnet.");
  if (!pick.ok) throw new Error("Keine passende Version gefunden. Der Randomizer braucht: " + RANDO["Skyward Sword"].need + ". Leg sie in den Einsortier-Ordner.");
  const py = await ensureSSPython(key);
  // Entpackt wird direkt aus der Original-ISO (nur gelesen), das Entpackte ist schon die Arbeitskopie
  await ssGlue(py, { cmd: "extract", iso: pick.p, dir, dol: SS_DOL }, key);
  const sd0 = seedStr(S, true) || newSeed();
  const args = ["--noui", "--output-folder", od];
  DEFS.ss.forEach(d => { if (d.key === "seed") return; const v = valOf(DEFS.ss, S, d.key); if (v === undefined || v === null || v === "") return; args.push("--" + d.key, typeof v === "boolean" ? (v ? "true" : "false") : String(v)); });
  send(key, "Skyward Sword Randomizer mischt …", 10);
  // Ohne diese beiden Dateien stürzt die Kommandozeile ab (sonst legt sie nur das Fenster des Randomizers an). Leer = normales Aussehen.
  // Danach wieder löschen, damit das Fenster beim ersten Öffnen seine eigene vollständige Fassung anlegen kann.
  const meta = ["Player", "Loftwing"].map(m => path.join(dir, "models", "Default", m, "metadata.json")).filter(f => !fs.existsSync(f));
  for (const f of meta) { await fsp.mkdir(path.dirname(f), { recursive: true }); await fsp.writeFile(f, JSON.stringify({ Colors: {} })); }
  let sd; try { sd = (await trySeeds(key, "Skyward Sword Randomizer", sd0, 15, /GenerationFailed|No locations left to place|No useful progress items|No valid locations left/, async used => {
    const r = await runLog(t.exe, args.concat("--seed", used), { cwd: dir }, key);
    if (r.code !== 0) throw toolErr("Skyward Sword Randomizer ist fehlgeschlagen", r.log);
  })).seed; } finally { for (const f of meta) await fsp.rm(f, { force: true }); }
  // Immer dieselbe Datei überschreiben, jede ISO ist über 4 GB groß
  const out = path.join(od, "Skyward Sword Randomizer.iso"); await ssGlue(py, { cmd: "pack", dir, out }, key);
  try { await fsp.copyFile(path.join(dir, "logs", "SS Random " + sd + " - Spoiler Log.txt"), path.join(od, "Skyward Sword Randomizer Spoiler.txt")); } catch (e) { await fsp.rm(path.join(od, "Skyward Sword Randomizer Spoiler.txt"), { force: true }); }
  return { file: out, seed: sd };
}
// Minish Cap: Kommandozeilen-Programm mit Befehlsdatei und YAML-Voreinstellung
async function makeMC(key, S) {
  const t = toolOf("The Minish Cap"); if (!t || !t.cli || !fs.existsSync(t.cli)) throw new Error("Die Kommandozeilen-Version des Minish Cap Randomizers fehlt. Nutze „Programm öffnen“.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  // Die Befehlsdatei trennt an Leerzeichen, deshalb ein Arbeitsordner ohne Leerzeichen. Bei jedem Lauf ein eigener,
  // sonst kommen sich zwei Launcher-Fenster (oder ein hängen gebliebener Lauf) an derselben Datei in die Quere.
  // Mit Leerzeichen im Windows-Benutzernamen den öffentlichen Ordner nehmen.
  const ort = [require("os").tmpdir(), process.env.PUBLIC, process.env.ProgramData].find(p => p && !/\s/.test(p) && fs.existsSync(p));
  if (!ort) throw new Error("Der Temp-Ordner enthält Leerzeichen. Das kann der Minish Cap Randomizer nicht verarbeiten.");
  const work = await fsp.mkdtemp(path.join(ort, "zl-minish-"));
  try {
    const inF = path.join(work, "base.gba"), outF = path.join(work, "out.gba"), spF = path.join(work, "spoiler.txt"), yF = path.join(work, "preset.yaml"), cF = path.join(work, "commands.txt");
    await fsp.copyFile(base, inF);
    const y = ["name: ZeldaLauncher", "description: Von Boat2Frendian erstellt", "settings:"];
    DEFS.mc.forEach(d => { if (d.key === "seed") return; const v = valOf(DEFS.mc, S, d.key); if (v === undefined) return; y.push("  " + d.key + ": " + JSON.stringify(typeof v === "boolean" ? (v ? "true" : "false") : String(v))); });
    await fsp.writeFile(yF, y.join("\n") + "\n");
    const sd = seedStr(S, true) || newSeed();
    send(key, "Minish Cap Randomizer erstellt deinen Seed …", 10);
    // „Randomize 10“ versucht es trotz der Zahl nur einmal (Fehler im Kommandozeilen-Programm), deshalb hier selbst wiederholen
    const r = await trySeeds(key, "Minish Cap Randomizer", sd, 30, /Multiple Failures Occurred/, async used => {
      await fsp.rm(outF, { force: true }); await fsp.rm(spF, { force: true });
      await fsp.writeFile(cF, ["LoadRom " + inF, "LoadLogic", "LoadPatch", "LoadYAML " + yF + " 3", "ChangeSeed S " + used, "Randomize 1", "SaveRom " + outF, "SaveSpoiler " + spF, "Exit", ""].join("\r\n"));
      const l = await runLog(t.cli, [cF], { cwd: path.dirname(t.cli) }, key, "\n\n\n");
      if (!fs.existsSync(outF)) throw toolErr("Minish Cap Randomizer ist fehlgeschlagen", l.log);
    });
    const dst = path.join(od, "Minish Cap Randomizer " + sd + ".gba"); await fsp.copyFile(outF, dst);
    try { await fsp.copyFile(spF, dst.replace(/\.gba$/, " Spoiler.txt")); } catch (e) {}
    return { file: dst, seed: r.seed };
  } finally { await fsp.rm(work, { recursive: true, force: true }).catch(() => {}); }
}
// A Link to the Past: Door Randomizer über Python
async function makeAlttp(key, S) {
  const t = cfg.randoTools && cfg.randoTools.alttp; if (!t || !fs.existsSync(t.py)) throw new Error("Der ALttP Randomizer ist noch nicht installiert.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const args = ["DungeonRandomizer.py", "--rom", base, "--outputpath", od];
  const sd = seedStr(S, true) || newSeed(), wahl = k => valOf(DEFS.alttp, S, k);
  if (wahl("logic") === "hybridglitches" && wahl("door_shuffle") !== "vanilla") throw new Error("Die Logik „" + optName("alttp", "logic", "hybridglitches") + "“ geht nicht zusammen mit gemischten Türen. Ändere eine der beiden Einstellungen.");
  DEFS.alttp.forEach(d => { if (d.key === "seed") return; const v = valOf(DEFS.alttp, S, d.key); if (typeof d.def === "boolean") { if (v) args.push("--" + d.key); } else if (v !== undefined && v !== "") args.push("--" + d.key, String(v)); });
  send(key, "ALttP Randomizer erstellt deinen Seed …", 10);
  // Beim Mischen scheitert er je nach Seed an vielen Stellen („Bad dungeon“, „Keylock detected“, „Unable to find door permutation“ …), der nächste
  // Seed klappt dann meist. Nur Fehler, die nichts mit dem Seed zu tun haben (Dateien, Python, Einstellungen), brechen sofort ab.
  const pech = { test: t => /\b\w*(Error|Exception)\b/.test(t) && !/ModuleNotFoundError|ImportError|SyntaxError|FileNotFoundError|PermissionError|OSError|MemoryError|EOFError|error: (argument|unrecognized)|not currently compatible|valid base rom/i.test(t) };
  return trySeeds(key, "ALttP Randomizer", sd, 15, pech, async used => {
    const since = Date.now();
    // PYTHONHASHSEED: gleicher Seed ergibt auf jedem PC genau dieselbe Datei (wichtig fürs Rennen)
    const r = await runLog(t.py, args.concat("--seed", used), { cwd: t.dir, env: Object.assign({}, process.env, { PYTHONHASHSEED: "0" }) }, key);
    const f = r.code === 0 ? await newestOut(key, [".sfc", ".smc"], since) : null;
    if (!f && /CorruptFile/.test(r.log)) throw wrongRom("A Link to the Past");
    if (!f) throw toolErr("ALttP Randomizer ist fehlgeschlagen", r.log);
    return { file: f };
  });
}
// Die Windows-Datei von Version 4.2.0 hat im Programmkopf eine Lücke zwischen .xdata und .idata, Windows startet sie deshalb nicht (EFTYPE).
// Die Größe von .xdata im Speicher wird bis zum nächsten Abschnitt verlängert. Ohne genau diese Lücke kommt null zurück.
function closeXdataGap(b) {
  if (b.length < 64 || b.readUInt16LE(0) !== 0x5a4d) return null;
  const pe = b.readUInt32LE(60); if (pe + 88 > b.length || b.readUInt32LE(pe) !== 0x4550) return null;
  const n = b.readUInt16LE(pe + 6), tab = pe + 24 + b.readUInt16LE(pe + 20), align = b.readUInt32LE(pe + 56);
  if (!align || tab + 40 * n > b.length) return null;
  const name = o => b.toString("latin1", o, o + 8).replace(/\0+$/, "");
  for (let i = 0; i + 1 < n; i++) {
    const o = tab + 40 * i, next = o + 40; if (name(o) !== ".xdata" || name(next) !== ".idata") continue;
    const size = b.readUInt32LE(o + 8), va = b.readUInt32LE(o + 12), nextVa = b.readUInt32LE(next + 12);
    if (va + Math.ceil(size / align) * align >= nextVa) return null;
    const out = Buffer.from(b); out.writeUInt32LE(nextVa - va, o + 8); return out;
  }
  return null;
}
async function fixOraclesExe(exe) {
  const b = closeXdataGap(await fsp.readFile(exe)); if (!b) return;
  await fsp.writeFile(exe + ".neu", b); await fsp.rename(exe + ".neu", exe);
}
// Oracle of Seasons / Ages: klassischer Oracles Randomizer (Kommandozeile)
async function makeOracles(key, S) {
  const t = cfg.randoTools && cfg.randoTools.oracles; if (!t || !fs.existsSync(t.exe)) throw new Error("Der Oracles Randomizer ist noch nicht installiert.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const seasons = key.endsWith("#0"), out = path.join(od, (seasons ? "Oracle of Seasons" : "Oracle of Ages") + " Randomizer " + stamp() + ".gbc");
  const args = ["-noui"]; ["hard", "dungeons", "treewarp", "race"].forEach(k => { if (S[k]) args.push("-" + k); });
  if (seasons && S.portals) args.push("-portals");
  const sd = String(S.seed || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 8) || require("crypto").randomBytes(4).toString("hex"); args.push("-seed", sd);
  // Das Programm trennt Pfade am Komma („Legend of Zelda, The …“). Darum Spieldatei ohne Komma und nur Pfade ab dem Spielordner übergeben.
  const dir = gameDir(key), rom = path.join(dir, "Basis", (seasons ? "Seasons" : "Ages") + ".gbc"); await fsp.copyFile(base, rom);
  args.push(path.relative(dir, rom), path.relative(dir, out));
  await fixOraclesExe(t.exe); // auch bei früher installierten Kopien
  send(key, "Oracles Randomizer erstellt deinen Seed …", 10);
  const r = await runLog(t.exe, args, { cwd: dir }, key, "\n");
  if (!fs.existsSync(out)) throw new Error("Oracles Randomizer ist fehlgeschlagen: " + why(r.log));
  return { file: out, seed: sd };
}
DEFS.oracles = [{ key: "seed", label: "Seed (Hex, z. B. 1a2b3c4d)", cat: "Allgemein", def: "" }, { key: "hard", label: "Schwere Logik", cat: "Allgemein", def: false }, { key: "dungeons", label: "Dungeon-Eingänge mischen", cat: "Allgemein", def: false }, { key: "portals", label: "Subrosia-Portale mischen (nur Seasons)", cat: "Allgemein", def: false }, { key: "treewarp", label: "Baum-Warp (Start+B auf der Karte)", cat: "Allgemein", def: false }, { key: "race", label: "Rennmodus", cat: "Allgemein", def: false }];

// Zelda II: Einstellungen in die Einstellungsdatei des Randomizers schreiben (samt ROM-Kopie und Ausgabe-Ordner), dann das Programm öffnen
async function makeZ2(key, S) {
  const t = toolOf("Zelda II: The Adventure of Link"); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Zelda II Randomizer ist noch nicht installiert.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const exeDir = path.dirname(t.exe);
  const dir = fs.existsSync(path.join(exeDir, "portable_mode.txt")) ? path.join(exeDir, "Settings") : path.join(process.env.LOCALAPPDATA || path.join(app.getPath("home"), "AppData", "Local"), "Z2Randomizer");
  const file = path.join(dir, "Settings_v5_1.json"); await fsp.mkdir(dir, { recursive: true });
  let main = {}; try { main = JSON.parse(stripJsonc(await fsp.readFile(file, "utf8"))) || {}; } catch (e) { main = {}; }
  try { if (fs.existsSync(file)) await fsp.copyFile(file, file + ".vor-zelda-launcher"); } catch (e) {}
  const conf = Object.assign({}, main.Config || {}); delete conf.Flags;
  DEFS.z2.forEach(d => { if (d.key === "seed") return; let v = valOf(DEFS.z2, S, d.key); if (d.type === "int") v = parseInt(v, 10); else if (d.opts && d.opts[0][0] === "false") v = v === "true" ? true : v === "null" ? null : false; conf[d.key] = v; });
  const sd = seedStr(S, true); conf.Seed = sd || String(Math.floor(Math.random() * 1e9));
  main.Config = conf; main.OutputFilePath = od;
  main.RomFileViewModel = Object.assign({}, main.RomFileViewModel || {}, { RomData: (await fsp.readFile(base)).toString("base64") });
  await fsp.writeFile(file, JSON.stringify(main));
  R()[key] = Object.assign(R()[key] || {}, { pending: Date.now(), pendSeed: conf.Seed }); await save();
  spawn(t.exe, [], { cwd: exeDir, detached: true, stdio: "ignore" }).unref();
  return { external: true, z2: true };
}
// ZORA (Zelda 1): Python-Paket von github.com/tetraly/zora, angesprochen über zora_glue.py
async function zora(req) {
  const t = cfg.randoTools && cfg.randoTools.zora; if (!t || !fs.existsSync(t.py)) throw new Error("ZORA ist noch nicht installiert.");
  const glue = path.join(TOOLS(), "zora_glue.py"); await fsp.mkdir(TOOLS(), { recursive: true }); await fsp.writeFile(glue, fs.readFileSync(path.join(__dirname, "zora_glue.py")));
  const r = await runLog(t.py, ["-I", glue, t.dir], { cwd: TOOLS() }, null, JSON.stringify(req));
  const i = r.log.lastIndexOf("@@ZL@@"); if (i < 0) throw new Error("ZORA hat nicht geantwortet: " + r.log.trim().split(/\r?\n/).slice(-2).join(" "));
  const out = JSON.parse(r.log.slice(i + 6).trim().split(/\r?\n/)[0]); if (out && out.ok === false && out.error) throw /^RomNotRecognized/.test(out.error) ? wrongRom("The Legend of Zelda") : new Error(out.error); return out;
}
async function makeZora(key, S) {
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const meta = await zora({ cmd: "meta" }); const flags = S.flags || meta.defaultFlags;
  const sd = seedStr(S, true) || newSeed();
  send(key, "ZORA erstellt deinen Seed …", 20);
  return trySeeds(key, "ZORA", sd, 10, /GenerationFailure/, async used => {
    const out = path.join(od, "ZORA " + used + ".nes"); await fsp.rm(out, { force: true });
    const r = await zora({ cmd: "gen", rom: base, out, flags, zora: S.zora || "", seed: used });
    if (!fs.existsSync(out)) throw new Error("ZORA hat keine Datei erstellt.");
    return { file: out, seed: String(r.seed) };
  });
}
// Four Swords Adventures: Kommandozeilen-Version aus dem Quellcode des FSA Randomizers (liegt dem Launcher bei)
async function makeFsa(key, S) {
  let t = cfg.randoTools && cfg.randoTools.fsa; if (!t || !fs.existsSync(t.dll) || !fs.existsSync(t.dotnet)) throw new Error("Der FSA Randomizer ist noch nicht eingerichtet.");
  // Bis 1.11 nahm „Schaffbarkeit prüfen“ zufällige Ersatz-Seeds, im Rennen hatte dann jeder einen anderen: einmal neu auspacken
  if (t.version !== FSA_VER) { await install("Four Swords Adventures", SEVEN); t = cfg.randoTools.fsa; }
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const st = {}; DEFS.fsa.forEach(d => { if (d.key !== "seed") st[d.key] = !!valOf(DEFS.fsa, S, d.key); });
  const sd = seedStr(S, true) || String(1 + Math.floor(Math.random() * 999998)); st.Seed = +sd;
  const sf = path.join(od, "fsa-settings.json"); await fsp.writeFile(sf, JSON.stringify(st, null, 2));
  const out = path.join(od, "FSA Randomizer " + sd + ".iso"), sp = out.replace(/\.iso$/, " Spoiler.json");
  send(key, "FSA Randomizer erstellt deine ISO …", 10);
  const r = await runLog(t.dotnet, [t.dll, "--iso", base, "--out", out, "--settings", sf, "--seed", sd, "--spoiler", sp], { cwd: t.dir, env: Object.assign({}, process.env, { DOTNET_ROOT: path.dirname(t.dotnet) }) }, key);
  if (r.code !== 0 || !fs.existsSync(out)) throw new Error("FSA Randomizer ist fehlgeschlagen: " + why(r.log));
  const m = r.log.match(/SEED (\d+)/); return { file: out, seed: m ? m[1] : sd };
}
// Twilight Princess: Generator der Webseite tprandomizer.com (liegt dem Launcher bei). Einstellungen werden wie auf der Webseite kodiert.
const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
function bits6(b) { b += "0".repeat((6 - b.length % 6) % 6); let o = ""; for (let i = 0; i < b.length; i += 6) o += B64[parseInt(b.slice(i, i + 6), 2)]; return o; }
function nb(n, len) { return Math.max(0, Math.floor(+n || 0)).toString(2).padStart(len, "0").slice(-len); }
function tpSettingsString(S) {
  let b = "";
  DEFS.tp.filter(d => d.n != null).sort((a, b) => a.n - b.n).forEach(d => { const v = valOf(DEFS.tp, S, d.key); b += d.bits ? nb(v, d.bits) : (v ? "1" : "0"); });
  b += "111111111" + "1111111111" + "0"; // keine Start-Items, keine ausgeschlossenen Orte, kein Plando
  const extra = b.length % 6, chars = bits6(b); let n = 1; for (let i = 1; i < 6; i++) if (chars.length <= (1 << (i * 6)) - 1) { n = i; break; }
  return (6).toString(16) + "s" + bits6(nb((extra << 3) + n, 6)) + bits6(nb(chars.length, n * 6)) + chars;
}
function tpFcString(S) {
  const reg = { USA: 1, EUR: 2, JAP: 3 }[valOf(DEFS.tp, S, "region")] || 1, lang = { English: 0, "Français": 1, Deutsch: 2, Italiano: 3, "Español": 4 }[valOf(DEFS.tp, S, "language")] || 0;
  let b = nb(reg, 3) + nb(lang, 3) + "0" + "0" + "00" + "00000"; // keine Patch-Datei, kein Spoiler im Paket, Musik und Kamera normal
  // Farben: genau die Standardwerte der Webseite. Kleidung und Gegenstände (16) dürfen fehlen, die übrigen Werte müssen da sein (sonst Absturz)
  const rgb = hex => "1" + nb(parseInt(hex.slice(0, 4), 16), 16) + nb(parseInt(hex.slice(4), 16), 16);
  b += "0".repeat(16) + rgb("00502814") + rgb("00F0C818") + rgb("ffffffff").repeat(6); // Laterne, Lichtschwert, Herzen, Knöpfe A B X Y Z
  b += "00000" + "00000" + rgb("ffffffff") + "0"; // Midnas Haare (normal), ihr Kuppelring, Links Haare
  return bits6(b);
}
async function makeTp(key, S) {
  let t = cfg.randoTools && cfg.randoTools.tp; if (!t || !fs.existsSync(t.dll) || !fs.existsSync(t.dotnet)) throw new Error("Der Twilight Princess Randomizer ist noch nicht eingerichtet.");
  // Bis 1.07 fehlten die .gci-Vorlagen im mitgelieferten Paket: schon eingerichtete Randomizer einmal neu auspacken
  if (!fs.existsSync(path.join(t.dir, "Assets", "gci"))) { await install("Twilight Princess", SEVEN); t = cfg.randoTools.tp; }
  const od = outDir(key); await fsp.mkdir(od, { recursive: true });
  // Die Speicherdatei passt nur zur Region der Disc. Ist die gewählte Region nicht da, die der vorhandenen Disc nehmen
  const regs = tpDiscs(key).map(x => ({ E: "USA", P: "EUR", J: "JAP" }[x.id[3]])).filter(Boolean);
  if (regs.length && !regs.includes(valOf(DEFS.tp, S, "region"))) S = Object.assign({}, S, { region: regs[0] });
  // „Wichtigkeit in Hinweisen“ rechnet nach der Uhr (je nach PC verschieden lange): dieselben Items, aber andere Hinweistexte, das Rennen meldet dann verschiedene Seeds
  if (RACING.getStore()) S = Object.assign({}, S, { hintImportanceFieldset: "0" });
  // „Geschlossen“ trennt die Spiegelkammer vom Rest: Ohne gemischte und getrennte Dungeon-Eingänge ist der Schattenpalast nie erreichbar
  const w = k => valOf(DEFS.tp, S, k);
  if (w("mirrorChamberFieldset") === "2" && w("logicRulesFieldset") !== "2" && !(w("dungeonERFieldset") !== "0" && (w("unpairedEntrancesCheckbox") || w("decoupleEntrancesCheckbox")))) throw new Error("„Spiegelkammer: " + optName("tp", "mirrorChamberFieldset", "2") + "“ geht nur, wenn „Dungeon-Eingänge mischen“ an ist, zusammen mit „Eingänge entkoppeln“ oder „Hin- und Rückweg trennen“. Ändere eine der Einstellungen.");
  const set = tpSettingsString(S), sd0 = seedStr(S) || stamp() + Math.floor(Math.random() * 1e6);
  const env = Object.assign({}, process.env, { DOTNET_ROOT: path.dirname(t.dotnet) });
  // Vor allem mit gemischten Eingängen geht nicht jeder Seed auf. Das Programm endet dann ohne Fehlercode, nur der Seed fehlt.
  const { seed: sd, id, seedDir } = await trySeeds(key, "Twilight Princess Randomizer", sd0, 10, /TP-KEIN-SEED/, async used => {
    // Die ID muss genau 11 Zeichen haben. Sie steht mit in der Datei, deshalb aus Seed und Einstellungen berechnet (gleich für alle im Rennen).
    const id = require("crypto").createHash("sha1").update(used + "|" + set).digest("hex").slice(0, 11), seedDir = path.join(t.dir, "volume", "seeds", id);
    await fsp.rm(seedDir, { recursive: true, force: true }); // sonst bricht der Randomizer beim selben Seed ab („already exists“)
    send(key, "Twilight Princess Randomizer verteilt die Items …", 10);
    const r = await runLog(t.dotnet, [t.dll, "generate2", "id" + id, set, "false", used], { cwd: t.dir, env }, key);
    if (r.code !== 0) throw new Error("Twilight Princess Randomizer ist fehlgeschlagen: " + why(r.log));
    if (!fs.existsSync(path.join(seedDir, "input.json"))) throw Object.assign(new Error("TP-KEIN-SEED"), { log: r.log });
    return { id, seedDir };
  });
  send(key, "Erstelle die Speicherdatei …", 70);
  const buf = await new Promise((res, rej) => { const ch = spawn(t.dotnet, [t.dll, "generate_final_output2", id, tpFcString(S)], { cwd: t.dir, env, windowsHide: true }); const parts = []; let err = ""; ch.stdout.on("data", d => parts.push(d)); ch.stderr.on("data", d => err += d); ch.on("error", rej); ch.on("close", c => { if (c === 0) return res(Buffer.concat(parts)); const L = err.trim().split(/\r?\n/); rej(new Error("Speicherdatei fehlgeschlagen: " + (L.find(x => /^Unhandled exception/.test(x)) || L.slice(-2).join(" ")))); }); });
  const at = buf.indexOf("BYTES:"); if (at < 0) throw new Error("Der Randomizer hat keine Datei geliefert.");
  const len = parseInt(buf.slice(at + 6, at + 14).toString(), 16); const defs = JSON.parse(buf.slice(at + 14, at + 14 + len).toString("utf8"));
  let pos = at + 14 + len, file = null;
  for (const d of defs) { const name = String(d.name).replace(/[<>:"/\\|?*]/g, "_"), p = path.join(od, name), b = buf.slice(pos, pos + d.length); pos += d.length;
    // Uhrzeit im Kopf der .gci (0x28) fest setzen, sonst wäre dieselbe Datei auf jedem PC anders und das Rennen meldet verschiedene Seeds
    if (/\.gci$/i.test(name)) { file = p; if (b.length > 0x2C) b.writeUInt32BE(0x30000000, 0x28); }
    await fsp.writeFile(p, b); }
  if (!file) throw new Error("Keine .gci-Datei erhalten.");
  await fsp.rm(seedDir, { recursive: true, force: true }).catch(() => {});
  return { file, seed: sd };
}
// GameCube-Discs von Twilight Princess, die der Launcher kennt
function tpDiscs(key) {
  const L = ((cfg.cands || {})[key] || []).map(c => c.p).concat((cfg.files || {})[key] || []).filter((p, i, a) => p && a.indexOf(p) === i && fs.existsSync(p));
  return L.map(p => ({ p, id: require("./romid.js").discId(p) || "" })).filter(x => /^GZ2/.test(x.id));
}
// Beim Randomizer-Start: .gci in Dolphins Speicherkarten-Ordner (Slot A als Ordner) legen
// Randomizer-.gci in den GCI-Ordner legen, den Dolphin für diesen Start bekommt (Saves\Twilight Princess\Randomizer\GameCube)
async function tpCard(g, slot, gciDir, race) {
  const key = g.t + "#" + (slot || 0), r = race ? raceOf(key) : R()[key]; if (!gciDir || !r || !r.file || !/\.gci$/i.test(r.file) || !fs.existsSync(r.file)) return [];
  await fsp.mkdir(gciDir, { recursive: true });
  // Kopien älterer Seeds herausnehmen (die Originale bleiben in Ausgabe), sonst liegen mehrere Seeds auf der Speicherkarte. Der Spielstand bleibt.
  for (const n of await fsp.readdir(gciDir)) if (/^Tpr-.*\.gci$/i.test(n)) await fsp.rm(path.join(gciDir, n), { force: true });
  await fsp.copyFile(r.file, path.join(gciDir, path.basename(r.file)));
  return [];
}
DEFS.fsa = [["seed", "Seed (Zahl, leer = zufällig)", "Allgemein", ""], ["ShuffleChestItems", "Truhen-Inhalte mischen", "Items", true], ["ShuffleFloorKeyItems", "Am Boden liegende Items mischen", "Items", false], ["ShuffleKeys", "Schlüssel mischen", "Items", false], ["KeysInOwnLevel", "Schlüssel bleiben im eigenen Level", "Items", true], ["BigKeysInOwnLevel", "Große Schlüssel bleiben im eigenen Level", "Items", true], ["ShuffleMoonPearl", "Mondperle mischen", "Items", false], ["MoonPearlInOwnLevel", "Mondperle bleibt im eigenen Level", "Items", true], ["ShuffleHeartContainers", "Herzcontainer mischen", "Items", false], ["HeartContainerInOwnLevel", "Herzcontainer bleiben im eigenen Level", "Items", true], ["ShuffleBigBombs", "Große Bomben mischen", "Items", false], ["BigBombInOwnLevel", "Große Bomben bleiben im eigenen Level", "Items", true], ["ShuffleBlueBracelet", "Blaues Armband mischen", "Items", false], ["BlueBraceletInOwnLevel", "Blaues Armband bleibt im eigenen Level", "Items", true], ["ProgressiveSwords", "Schwerter nacheinander (progressiv)", "Items", false], ["FormationsAsItems", "Formationen als Items", "Items", false], ["EnsureBeatable", "Schaffbarkeit prüfen (bei gemischten Schlüsseln)", "Items", false], ["ShuffleLevelOrder", "Reihenfolge der Welten mischen", "Reihenfolge", false], ["ShuffleStageOrder", "Reihenfolge der Level mischen", "Reihenfolge", false], ["RandomizeEnemies", "Gegner mischen", "Gegner und Komfort", false], ["SkipIntro", "Intro überspringen", "Gegner und Komfort", false]].map(a => ({ key: a[0], label: a[1], cat: a[2], def: a[3] }));
const MAKERS = { ctr: makeCtr, wwhd: makeWwhd, z2: makeZ2, zora: makeZora, fsa: makeFsa, tp: makeTp, ww: makeWW, ss: makeSS, mc: makeMC, alttp: makeAlttp, oracles: makeOracles };

// ---------- ALBW ----------
function stripJsonc(t) { return t.replace(/^\uFEFF/, "").replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*/g, (m, s) => s || "").replace(/,(\s*[}\]])/g, "$1"); }
async function albwDefs() {
  const t = toolOf("A Link Between Worlds"); if (!t) return null;
  const ex = path.join(path.dirname(t.exe), "presets", "Example.json"); let raw; try { raw = await fsp.readFile(ex, "utf8"); } catch (e) { return null; }
  const out = [];
  raw.split(/\r?\n/).forEach(l => {
    const m = l.match(/^\s*"([a-z_]+)"\s*:\s*("([^"]*)"|true|false|-?\d+)\s*,?\s*(\/\/(.*))?$/); if (!m || ["seed", "version"].includes(m[1])) return;
    const val = m[3] != null ? m[3] : (m[2] === "true" ? true : m[2] === "false" ? false : +m[2]);
    const cm = m[5] || "", opts = typeof val === "string" ? (cm.match(/"([^"]+)"/g) || []).map(s => s.slice(1, -1)) : null;
    const zahl = typeof val === "number" ? cm.match(/\((\d+)-(\d+)\)/) || cm.match(/between (\d+) and (\d+)/) || (m[1] === "lc_requirement" ? [0, 0, 7] : null) : null;
    out.push({ key: m[1], def: val, min: zahl ? +zahl[1] : undefined, max: zahl ? +zahl[2] : undefined, opts: opts && opts.length ? opts : null, desc: cm.replace(/\([^)]*\)\s*/g, "").replace(/"[^"]+"(,\s*)?/g, "").replace(/[:.]\s*$/, "").trim() });
  });
  let version = "v0.4.0"; try { version = JSON.parse(stripJsonc(raw)).version || version; } catch (e) {}
  return { version, defs: out };
}
function azaharDirs() {
  const e = cfg.emuPaths.azahar, dirs = [];
  if (e && e.exe) dirs.push(path.join(path.dirname(e.exe), "user"));
  try { dirs.push(path.join(app.getPath("appData"), "Azahar")); } catch (x) {}
  return dirs;
}
function azaharModDir() { const d = azaharDirs(); const base = d.find(x => fs.existsSync(x)) || d[d.length - 1]; return path.join(base, "load", "mods", ALBW_ID); }
async function makeAlbw(key, settings) {
  const t = toolOf("A Link Between Worlds"); if (!t || !fs.existsSync(t.exe)) throw new Error("Der ALBW Randomizer ist noch nicht installiert.");
  const dir = path.dirname(t.exe), info = await albwDefs(); if (!info) throw new Error("presets/Example.json fehlt im ALBW Randomizer.");
  const base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const st = {}; info.defs.forEach(o => { const v = settings && settings[o.key]; st[o.key] = v === undefined ? o.def : (typeof o.def === "number" ? Math.min(o.max ?? 999, Math.max(o.min ?? 0, Math.round(+v) || 0)) : v); });
  // Diese Einstellungen schließen sich aus, das Programm bricht sonst ab
  if (st.sword_in_shop && st.swordless_mode) throw new Error("„Schwert in Ravios Laden“ und „Ohne Schwert“ gehen nicht zusammen. Schalte eins davon aus.");
  if (st.sword_in_shop || st.boots_in_shop) st.assured_weapon = false;
  // Ausschlüsse aus dem Beispiel übernehmen
  try { const ex = JSON.parse(stripJsonc(await fsp.readFile(path.join(dir, "presets", "Example.json"), "utf8"))); if (ex.settings && ex.settings.user_exclusions) st.user_exclusions = ex.settings.user_exclusions; } catch (e) {}
  const seed = parseInt(settings && settings.seed, 10);
  await fsp.writeFile(path.join(dir, "config.json"), JSON.stringify({ rom: base.replace(/\\/g, "/"), output: od.replace(/\\/g, "/") }, null, 2));
  // Alten Seed zur Seite legen: Der Randomizer überschreibt sonst nur einzelne Dateien und Reste vom alten Seed blieben drin
  const modSrc = path.join(od, ALBW_ID), old = modSrc + ".alt";
  if (fs.existsSync(modSrc)) { await fsp.rm(old, { recursive: true, force: true }); await fsp.rename(modSrc, old); }
  let r = null;
  try {
    // Mit fester Seed-Nummer gibt das Programm beim ersten unlösbaren Seed auf (mit manchen Einstellungen jeder dritte), deshalb hier Ersatz-Seeds
    await trySeeds(key, "ALBW Randomizer", String(seed > 0 ? seed % 4294967295 || 1 : newSeed()), 25, /kind: Game, inner: "(?:Number of empty|Only \d|No reachable)/, async used => {
      send(key, "ALBW Randomizer erstellt deinen Seed …", 20);
      await fsp.writeFile(path.join(dir, "presets", "ZeldaLauncher.json"), JSON.stringify({ seed: +used, version: info.version, settings: st }, null, 2));
      r = await runLog(t.exe, ["--preset", "ZeldaLauncher"], { cwd: dir }, key, "\n\n");
      if (!/Successfully Generated/i.test(r.log) || !fs.existsSync(modSrc)) { const L = String(r.log).split(/\r?\n/).filter(x => /\[ERROR\]/.test(x)).map(x => x.replace(/^.*?\[ERROR\]\s*/, "")); throw toolErr("ALBW Randomizer ist fehlgeschlagen", (L[0] || r.log)); }
    });
  } catch (e) {
    if (fs.existsSync(old)) { await fsp.rm(modSrc, { recursive: true, force: true }); await fsp.rename(old, modSrc); } // alter Seed bleibt spielbar
    throw e;
  }
  await fsp.rm(old, { recursive: true, force: true });
  const sm = r.log.match(/Seed:\s+(\d+)/); return { mod: modSrc, seed: sm ? sm[1] : null };
}
async function copyDir(a, b) { await fsp.mkdir(b, { recursive: true }); for (const f of await fsp.readdir(a, { withFileTypes: true })) { const s = path.join(a, f.name), d = path.join(b, f.name); if (f.isDirectory()) await copyDir(s, d); else await fsp.copyFile(s, d); } }
// Vor dem Start: Randomizer-Mod für Azahar ein- oder ausbauen. Nur Mods, die der Launcher selbst gelegt hat, werden entfernt.
// src: Mod-Ordner von Archipelago statt des eigenen Randomizer-Seeds
async function albwMod(on, src) {
  const dst = azaharModDir(), mine = fs.existsSync(path.join(dst, ".zelda-launcher"));
  if (fs.existsSync(dst) && !mine) { if (on) throw new Error("In Azahar liegt schon ein anderer Mod für A Link Between Worlds (" + dst + "). Entferne ihn zuerst."); return; }
  if (fs.existsSync(dst)) await fsp.rm(dst, { recursive: true, force: true });
  if (on) { const r = src ? { mod: src } : R()["A Link Between Worlds#0"]; if (!r || !r.mod || !fs.existsSync(r.mod)) throw new Error("Noch kein Randomizer-Seed erstellt."); await copyDir(r.mod, dst); await fsp.writeFile(path.join(dst, ".zelda-launcher"), "Von Boat2Frendian angelegt. Wird beim normalen Start wieder entfernt.\r\n"); }
}

// ---------- OoT3D / MM3D: Randomizer-App (.3dsx) läuft in Azahar ----------
// Die App schreibt ihr Ergebnis nach sdmc\luma\titles\<Title-ID> (code.ips, exheader.bin, romfs). Azahar wendet code.ips von dort
// auch beim normalen Spielen an, deshalb holt der Launcher das Ergebnis sofort in den Ausgabe-Ordner und legt es nur für
// „Randomizer spielen“ als Mod nach load\mods\<Title-ID>.
const MARK = ".boat2frendian";
function azEnv() { const e = {}; try { e.appData = app.getPath("appData"); } catch (x) {} return e; }
function azUser() { const e = cfg.emuPaths.azahar; if (e && e.exe) return require("./saves.js").azaharUserDir(e.exe, azEnv()); const d = azaharDirs(); return d.find(x => fs.existsSync(x)) || d[d.length - 1]; }
async function mvDir(a, b) { await fsp.mkdir(path.dirname(b), { recursive: true }); try { await fsp.rename(a, b); } catch (e) { await copyDir(a, b); await fsp.rm(a, { recursive: true, force: true }); } }
const REGN = { E: "US", P: "EU", J: "JP" };
function tidReg(d, tid) { const k = Object.keys(d.tids).find(r => d.tids[r] === String(tid || "").toUpperCase()); return k ? REGN[k] : "andere"; }
const busyTool = {}; // Randomizer-Programm läuft noch: Ergebnis erst danach einsammeln
async function ctrCollect(key) {
  const title = key.split("#")[0], d = RANDO[title], user = azUser();
  for (const tid of Object.values(d.tids)) {
    const src = path.join(user, "sdmc", "luma", "titles", tid);
    if (!["code.ips", "exheader.bin", "romfs"].some(n => fs.existsSync(path.join(src, n)))) continue;
    const od = path.join(outDir(key), tid); await fsp.rm(od, { recursive: true, force: true }); await mvDir(src, od);
    R()[key] = Object.assign(R()[key] || {}, { file: od, mod: od, tid, made: new Date().toISOString(), pending: null, seed: null }); await save();
    return od;
  }
  return null;
}
async function makeCtr(key) {
  const title = key.split("#")[0], t = toolOf(title); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Randomizer ist noch nicht installiert.");
  const az = cfg.emuPaths.azahar; if (!az || !fs.existsSync(az.exe)) throw new Error("Azahar ist noch nicht installiert. Installiere es zuerst unter Emulatoren.");
  if (busyTool[key]) throw new Error("Der Randomizer ist schon offen.");
  await ctrCollect(key).catch(() => {}); // altes, noch nicht abgeholtes Ergebnis zuerst sichern
  R()[key] = Object.assign(R()[key] || {}, { pending: Date.now() }); await save();
  send(key, "Azahar öffnet den Randomizer …", 30);
  const ch = spawn(az.exe, [t.exe], { cwd: path.dirname(az.exe), detached: true, stdio: "ignore" }); busyTool[key] = true;
  ch.on("error", e => { busyTool[key] = false; send(key, "Fehler: " + e.message, null); });
  ch.on("exit", async () => { busyTool[key] = false;
    try { const f = await ctrCollect(key); if (f) send(key, "Fertig: neuer Seed übernommen", 100, true); else { R()[key] = Object.assign(R()[key] || {}, { pending: null }); await save(); send(key, "Azahar wurde geschlossen, aber es wurde kein neuer Seed erstellt.", null, true); } }
    catch (e) { send(key, "Fehler: " + e.message, null, true); } });
  ch.unref();
  return { external: true, ctr: true };
}
// Vor dem Start: Mod für „Randomizer spielen“ einbauen, beim normalen Spielen wieder ausbauen. Nur Mods mit unserer Markierung werden entfernt.
async function ctrMod(key, rom, on) {
  const title = key.split("#")[0], d = RANDO[title], user = azUser();
  await ctrCollect(key).catch(e => console.error(e));
  const RID = require("./romid.js"), r = R()[key] || {};
  // Randomizer spielen: die Version nehmen, für die der Seed gemacht wurde (z. B. US), auch wenn sonst EU gewählt ist
  if (on && r.tid) { const tOf = p => { const t = p && RID.ctrTitleId(p); return t ? t.toUpperCase() : null; };
    if (tOf(rom) !== r.tid) { const c = ((cfg.cands || {})[key] || []).find(x => x && x.p && fs.existsSync(x.p) && tOf(x.p) === r.tid); if (c) rom = c.p; } }
  const rt = rom && RID.ctrTitleId(rom), tid = rt ? rt.toUpperCase() : null;
  for (const id of Object.values(d.tids)) {
    const dst = path.join(user, "load", "mods", id), mine = fs.existsSync(path.join(dst, MARK));
    if (fs.existsSync(dst) && !mine) { if (on && (id === tid || (!tid && id === r.tid))) throw new Error("In Azahar liegt schon ein anderer Mod für " + title + " (" + dst + "). Entferne ihn zuerst."); continue; }
    if (fs.existsSync(dst)) await fsp.rm(dst, { recursive: true, force: true });
  }
  if (!on) return;
  if (!r.mod || !fs.existsSync(r.mod)) throw new Error("Noch kein Randomizer-Seed erstellt.");
  if (tid && r.tid && tid !== r.tid) throw new Error("Der Seed wurde für die " + tidReg(d, r.tid) + "-Version erstellt, gewählt ist aber die " + tidReg(d, tid) + "-Version. Wähle oben bei „Spieldatei“ die passende Version oder erstelle einen neuen Seed.");
  const dst = path.join(user, "load", "mods", r.tid || tid);
  await copyDir(r.mod, dst); await fsp.writeFile(path.join(dst, MARK), "Von Boat2Frendian für „Randomizer spielen“ angelegt. Wird beim normalen Start wieder entfernt.\r\n");
  return rom;
}

// ---------- Wind Waker HD ----------
// Der Randomizer hat nur ein Fenster. Der Launcher schreibt config.yaml (Einstellungen) und preferences.yaml (Spielordner, Ausgabe)
// neben das Programm, öffnet es, du klickst nur noch auf „Randomize“.
const yq = v => "'" + String(v).replace(/'/g, "''") + "'";
function yamlSet(text, kv) {
  const lines = text ? text.split(/\r?\n/) : [];
  Object.entries(kv).forEach(([k, v]) => { const i = lines.findIndex(l => l.startsWith(k + ":")); const line = k + ": " + v; if (i >= 0) lines[i] = line; else { while (lines.length && lines[lines.length - 1] === "") lines.pop(); lines.push(line); } });
  return lines.join("\n").replace(/\n*$/, "\n");
}
function yv(o, v) { if (typeof o.def === "boolean") return v ? "true" : "false"; if (typeof o.def === "number") { const n = Number(v); return String(isFinite(n) ? Math.min(o.max ?? n, Math.max(o.min ?? n, n)) : o.def); } return yq(v); }
async function makeWwhd(key, S) {
  const title = key.split("#")[0], d = RANDO[title], t = toolOf(title); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Wind Waker HD Randomizer ist noch nicht installiert.");
  if (busyTool[key]) throw new Error("Der Randomizer ist schon offen.");
  const pick = randoSource(key); if (!pick || !pick.ok) throw new Error("Keine passende Version gefunden. Der Randomizer braucht: " + d.need + ".");
  const root = require("./romid.js").wiiuRoot(pick.p); if (!root) throw new Error("Der Randomizer braucht den entpackten Spielordner (mit code, content und meta).");
  const od = outDir(key); await fsp.mkdir(od, { recursive: true });
  const dir = path.dirname(t.exe), cf = path.join(dir, "config.yaml"), pf = path.join(dir, "preferences.yaml");
  const read = f => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
  let conf = read(cf), pref = read(pf);
  if (!conf || !pref) conf = yamlSet(conf, { program_version: yq(t.version || ""), file_version: yq("1.0"), game_version: "HD" });
  const seed = (S && S.seed) || Math.random().toString(36).slice(2, 12);
  const kv = { seed: yq(seed) }; DEFS.wwhd.forEach(o => { if (o.key === "seed") return; const v = S && S[o.key] !== undefined ? S[o.key] : o.def; kv[o.key] = yv(o, v); });
  await fsp.writeFile(cf, yamlSet(conf, kv));
  await fsp.writeFile(pf, yamlSet(pref, { gameBaseDir: yq(root), outputDir: yq(od) }));
  R()[key] = Object.assign(R()[key] || {}, { pending: Date.now(), seed }); await save();
  send(key, "Der Randomizer ist offen. Klick dort auf „Randomize“.", 20);
  const ch = spawn(t.exe, [], { cwd: dir, detached: true, stdio: "ignore" }); busyTool[key] = true;
  ch.on("error", e => { busyTool[key] = false; send(key, "Fehler: " + e.message, null); });
  ch.on("exit", async () => { busyTool[key] = false;
    try { const f = await checkOut(key, title, [".rpx"]); send(key, f ? "Fertig: neuer Seed übernommen" : "Der Randomizer wurde geschlossen, aber es wurde kein neues Spiel erstellt.", f ? 100 : null, true); } catch (e) { send(key, "Fehler: " + e.message, null, true); } });
  ch.unref();
  return { external: true, wwhd: true, out: od };
}

// ---------- Ablauf für Programme und Webseiten ----------
async function startExternal(key, title, exts) {
  const d = RANDO[title], base = await baseCopy(key), od = outDir(key); await fsp.mkdir(od, { recursive: true });
  clipboard.writeText(base);
  R()[key] = Object.assign(R()[key] || {}, { pending: Date.now() }); await save();
  if (d.type === "gui") { const t = toolOf(title); if (!t || !fs.existsSync(t.exe)) throw new Error("Der Randomizer ist noch nicht installiert."); spawn(t.exe, [], { cwd: path.dirname(t.exe), detached: true, stdio: "ignore" }).unref(); }
  else if (d.type === "web") shell.openExternal(d.url);
  shell.openPath(od);
  return { base, out: od };
}
async function checkOut(key, title, exts) {
  const r = R()[key]; const d = RANDO[title];
  if (busyTool[key]) return null; // Programm läuft noch
  if (d.tool === "ctr") return ctrCollect(key);
  if (d.tool === "wwhd") { const f = await newestOut(key, [".rpx"], r && r.pending); if (f) { R()[key] = Object.assign(r || {}, { file: f, made: new Date().toISOString(), pending: null }); await save(); return f; } return null; }
  const pend = r && r.pending, f = await newestOut(key, d.seedFile ? [".gci"] : exts, pend);
  // Gleicher Name wie beim letzten Mal zählt auch, wenn die Datei seit dem Öffnen des Randomizers neu geschrieben wurde
  if (f && (!r || r.file !== f || pend)) { R()[key] = Object.assign(r || {}, { file: f, made: new Date().toISOString(), pending: null, seed: (pend && r.pendSeed) || null, pendSeed: null, set: null, want: null }); await save(); return f; }
  return null;
}

let reload = () => {}; // Stand der anderen Fenster aus config.json übernehmen
function init(o) {
  cfg = o.cfg(); save = o.save; if (o.reload) reload = o.reload; EMU = o.EMU; const sevenZip = o.sevenZip; const games = o.games; GAMES = games; SEVEN = sevenZip;
  const W = () => (win = o.win());
  const gameOf = t => games().find(g => g.t === t);
  ipcMain.handle("rando-info", async () => {
    W(); const out = {};
    for (const t of Object.keys(RANDO)) { const d = RANDO[t]; const sp = randoSource(t + "#0"); out[t] = { source: sp ? sp.p : null, sourceOk: !!(sp && sp.ok), name: d.name, type: d.type, url: d.url, src: d.src, need: d.need, hint: d.hint, why: d.why, extra: d.extra, seedFile: !!d.seedFile, installed: !!toolOf(t), tool: d.tool || d.maker || null, hasCli: d.tool !== "mc" || !!(toolOf(t) && toolOf(t).cli), web: d.web || null, version: (toolOf(t) || {}).version || null, ship: d.type === "builtin" && !!d.emu, custom: !!(cfg.custom || {})[t] }; }
    return { games: out, ladxr: LADXR_DEFS, albw: await albwDefs(), defs: DEFS, state: R(), dir: RDIR() };
  });
  ipcMain.handle("rando-names", (_, key, L) => { const s = randoSprache(String(key)); return { lang: s.lang, texte: (Array.isArray(L) ? L : []).slice(0, 5000).map(x => NAMEN.text(s.title, String(x), s.lang)) }; });
  ipcMain.handle("rando-zora", async (_, req) => { if (!req || !["meta", "state", "change", "zchange"].includes(req.cmd)) throw new Error("Unbekannt."); return zora(req); });
  ipcMain.handle("rando-install", async (_, t) => { W(); return withLock(lockName(t), t + "#0", () => install(t, sevenZip)); });
  ipcMain.handle("rando-settings", async (_, key, s) => { R()[key] = Object.assign(R()[key] || {}, { settings: s && typeof s === "object" ? s : {} }); await save(); return true; });
  // o = { seed, settings }: Seed von einem Freund. Die eigenen Einstellungen auf der Spielseite bleiben dabei unverändert
  ipcMain.handle("rando-make", async (_, key, o) => {
    W(); const title = key.split("#")[0]; if (o && !RANDO[title]) throw new Error("Unbekanntes Spiel.");
    return withLock(lockName(title), key, async () => {
      if (o && !toolOf(title)) await install(title, sevenZip);
      const S = o ? await safeSettings(title, Object.assign({}, o.settings, { seed: o.seed })) : (R()[key] || {}).settings || {}, r = await makeWith(key, S);
      // Womit wurde der Seed gebaut? Nur so lässt er sich später an Freunde weitergeben, auch wenn die Einstellungen inzwischen anders sind
      if (r && r.done && R()[key]) { const set = Object.assign({}, S); delete set.seed; Object.assign(R()[key], { set, want: String(S.seed || "") }); await save(); } // want: gewünschter Seed, ein unlösbarer wird durch den nächsten ersetzt
      return r; });
  });
  ipcMain.handle("rando-hash", async (_, key) => hashOf(R()[String(key)] || {}));
  ipcMain.handle("rando-check", async (_, key) => { const title = key.split("#")[0], g = gameOf(title); return g ? checkOut(key, title, g.ext) : null; });
  ipcMain.handle("rando-pick", async (_, key, file) => {
    const title = key.split("#")[0], g = gameOf(title), d = RANDO[title]; if (!g || !d) return null;
    if (!file) { const ex = (d.seedFile ? [".gci"] : g.ext).map(x => x.slice(1)); const r = await dialog.showOpenDialog(W(), { title: "Randomizer-Datei wählen", filters: [{ name: "Randomizer-Datei", extensions: ex }], properties: ["openFile"] }); if (r.canceled) return null; file = r.filePaths[0]; }
    if (!fs.existsSync(file)) return null;
    const ok = (d.seedFile ? [".gci"] : g.ext).includes(path.extname(file).toLowerCase()); if (!ok) throw new Error("Diese Datei passt nicht zum Spiel.");
    const od = outDir(key); await fsp.mkdir(od, { recursive: true }); const dst = path.join(od, path.basename(file));
    if (path.resolve(dst) !== path.resolve(file)) await fsp.copyFile(file, dst);
    await setMade(key, { file: dst }); return dst;
  });
  ipcMain.handle("rando-open", async (_, key, what) => { const p = what === "base" ? path.join(gameDir(key), "Basis") : outDir(key); await fsp.mkdir(p, { recursive: true }); shell.openPath(p); });
  // ---- Randomizer-Rennen ----
  ipcMain.handle("race-info", async (_, title) => { const d = RANDO[title], t = toolOf(title); if (!d) return null;
    if (d.type === "builtin") { const e = (cfg.emuPaths || {})[d.emu] || null, custom = !!(cfg.custom || {})[title];
      return { type: d.type, tool: d.tool, installed: !!(e && e.exe && fs.existsSync(e.exe)) && !custom, custom, version: e && e.version ? String(e.version) : "", sourceOk: true, ship: true }; }
    return { type: d.type, tool: d.tool || d.maker || null, installed: !!t, version: t && t.version ? String(t.version) : "", sourceOk: !!(randoSource(title + "#0") || {}).ok }; });
  ipcMain.handle("race-make", async (_, key, s) => {
    W(); const title = String(key).split("#")[0], d = RANDO[title]; if (!d) throw new Error("Unbekanntes Spiel.");
    // Läuft für dieses Spiel noch ein älterer Auftrag (Raum verlassen und neu betreten), wartet dieser hier, bis er dran ist
    return withLock(lockName(title), key, async () => {
      if (!toolOf(title) && d.type !== "builtin") await install(title, sevenZip);
      const since = Date.now(), S = await safeSettings(title, s); if (R()[key]) delete R()[key].race;
      const r = await RACING.run(EXTERN[d.tool || d.maker] ? null : {}, () => makeWith(key, S)); if (r && r.external) return Object.assign({ since }, r);
      await dropOldRaceIsos(key).catch(() => {});
      return Object.assign({ done: true, hash: await raceHash(key), version: String((toolOf(title) || {}).version || "") }, r || {}); });
  });
  // Randomizer mit eigenem Fenster (Zelda II, OoT3D, MM3D, WWHD): Ist seit dem Öffnen ein neuer Seed da? Den kann auch schon
  // jemand anders abgeholt haben (Fenster wieder im Vordergrund, Programm geschlossen), deshalb zählt auch „made“.
  ipcMain.handle("race-check", async (_, key, since) => {
    const title = String(key).split("#")[0], g = gameOf(title); if (!g || !RANDO[title]) return null;
    const have = () => { const r = R()[key] || {}, f = r.mod || r.file; return f && r.made && Date.parse(r.made) >= Number(since) && fs.existsSync(f) ? f : null; };
    return have() || (await checkOut(key, title, g.ext), have());
  });
  ipcMain.handle("race-hash", async (_, key) => raceHash(key));
  // Welche Spieldatei würde der Randomizer für das Rennen nehmen? Mit Fingerabdruck, damit der Raum zeigen kann,
  // ob alle dieselbe Datei haben (Größe + SHA-256 über Anfang, Mitte und Ende, schnell auch bei 4-GB-ISOs).
  ipcMain.handle("race-rom", async (_, key) => {
    key = String(key || ""); const title = key.split("#")[0]; if (!RANDO[title]) return null;
    const pick = randoSource(key); if (!pick || !pick.p || !fs.existsSync(pick.p)) return { has: false };
    let fp = ""; try { fp = await romPrint(pick.p); } catch (e) {}
    return { has: true, ok: !!pick.ok, reg: pick.reg || "", fp, need: RANDO[title].need || "" };
  });
  ipcMain.handle("rando-tool-open", async (_, title) => { const t = toolOf(title); if (!t || !t.exe) throw new Error("Nicht installiert."); spawn(t.exe, [], { cwd: path.dirname(t.exe), detached: true, stdio: "ignore" }).unref(); return true; });
}

// Randomizer-Version erstellen (Einstellungen s). Für das Rennen kommen die Einstellungen vom Host.
// In welcher Sprache Orte und Items heißen: wie im Spiel, das der Randomizer erzeugt. Die meisten brauchen eine Fassung, die nur Englisch kann
function randoSprache(key) {
  const [title, slot] = key.split("#"), d = RANDO[title] || {}, g = GAMES().find(x => x.t === title), name = T.name(title, slot | 0), e = g && (cfg.emuPaths || {})[g.emu];
  const mehr = ["mc", "tp", "soh"].includes(d.tool); return { title: name, lang: NAMEN.sprache({ cfg: mehr ? cfg : { namen: cfg.namen || "en" }, title, slot: slot | 0, name, emu: d.emu || g && g.emu, exe: (cfg.custom || {})[title] || e && e.exe }) };
}
// Zu jeder neuen Lösungsdatei eine zweite mit den Namen in der Sprache des Spiels
async function loesungen(key, seit) {
  const s = randoSprache(key); if (s.lang === "en") return; const d = outDir(key), w = " (" + NAMEN.SPRACHNAME[s.lang] + ").txt";
  for (const n of await fsp.readdir(d).catch(() => [])) { if (!/spoiler.*\.txt$/i.test(n) || n.endsWith(w)) continue; const f = path.join(d, n), st = await fsp.stat(f); if (st.mtimeMs < seit - 2000 || st.size > 8e6) continue; await fsp.writeFile(f.replace(/\.txt$/i, w), NAMEN.loesung(await fsp.readFile(f, "utf8"), s)); }
}
async function makeWith(key, s) { const t0 = Date.now(), r = await makeSeed(key, s); await loesungen(key, t0).catch(e => console.error("Lösung nicht übersetzt", e)); return r; }
async function makeSeed(key, s) {
  const title = key.split("#")[0], d = RANDO[title], g = GAMES().find(x => x.t === title); if (!d || !g) throw new Error("Unbekanntes Spiel.");
    if (d.tool === "ladxr") { const r = await makeLadxr(key, s); await setMade(key, { file: r.file, seed: r.seed }); send(key, "Fertig", 100); return { done: true, file: r.file }; }
    if (d.tool === "albw") { const r = await makeAlbw(key, s); await setMade(key, { mod: r.mod, file: r.mod, seed: r.seed }); send(key, "Fertig", 100); return { done: true, file: r.mod, seed: r.seed }; }
    const mk = MAKERS[d.tool || d.maker]; if (mk) { const r = await mk(key, s); if (r.external) return r; await setMade(key, { file: r.file, seed: r.seed || s.seed || null }); send(key, "Fertig", 100); return { done: true, file: r.file }; }
    if (d.type === "gui" || d.type === "web") { const r = await startExternal(key, title, g.ext); return { external: true, base: r.base, out: r.out }; }
    throw new Error("Für dieses Spiel gibt es keinen Randomizer zum Erstellen.");
}

// Prüfsumme der fertigen Randomizer-Version (Datei oder Ordner), damit im Rennen alle sehen, ob sie denselben Seed haben
const EXTERN = { z2: 1, ctr: 1, wwhd: 1 }; // öffnen ihr eigenes Fenster und schreiben immer in den normalen Ausgabe-Ordner
let GAMES = () => [], SEVEN = null;
// Twilight Princess: Der Randomizer verschlüsselt seine Texte in jeder Datei mit einem neuen Zufallsschlüssel, gleicher Seed ergibt also
// nie genau dieselbe Datei. Fürs Vergleichen im Rennen den Schlüssel (16 Bytes) und den verschlüsselten Block ausblenden (Aufbau: Bmg0Builder.cs).
function gciForHash(b) {
  const at = b.indexOf("BMG0"); if (at < 0 || at + 0x30 > b.length) return b;
  const start = at + b.readUInt16BE(at + 0x1A) + b.readUInt16BE(at + 0x1C), end = start + b.readUInt16BE(at + 0x1E) * 8;
  if (end > b.length) return b;
  b.fill(0, at + 0x20, at + 0x30); b.fill(0, start, end); return b;
}
// Einstellungen vom Host: nur bekannte Werte übernehmen, sie landen teils auf der Kommandozeile der Randomizer
async function safeSettings(title, s) {
  s = s && typeof s === "object" ? s : {}; const d = RANDO[title], str = (v, n) => String(v == null ? "" : v).slice(0, n), o = { seed: str(s.seed, 32) };
  if (d.tool === "zora") { if (s.flags) o.flags = str(s.flags, 2000); if (s.zora) o.zora = str(s.zora, 2000); return o; }
  const defs = d.tool === "ladxr" ? LADXR_DEFS : d.tool === "albw" ? ((await albwDefs()) || { defs: [] }).defs : DEFS[d.tool || d.maker] || [];
  defs.forEach(x => { const v = s[x.key]; if (x.key === "seed" || v === undefined || v === null || typeof v === "object") return;
    if (typeof x.def === "boolean") o[x.key] = v === true || v === "true";
    else if (x.opts) { const hit = x.opts.find(y => String(y[0] !== undefined && Array.isArray(y) ? y[0] : y) === String(v)); if (hit !== undefined) o[x.key] = Array.isArray(hit) ? hit[0] : hit; }
    else if (typeof x.def === "number" || x.type === "int") { const n = Number(v); if (Number.isFinite(n)) o[x.key] = Math.min(x.max ?? n, Math.max(x.min ?? n, n)); }
    else o[x.key] = str(v, 200).replace(/^-+/, ""); });
  return o;
}
// Renn-ISOs sind mehrere GB groß: nur die vom neuesten Rennen behalten
async function dropOldRaceIsos(key) {
  const r = (R()[key] || {}).race, dir = path.join(gameDir(key), "Rennen"); if (!r || !r.file) return;
  for (const n of await fsp.readdir(dir)) if (/\.(iso|gcm)$/i.test(n) && n !== path.basename(r.file)) await fsp.rm(path.join(dir, n), { force: true }).catch(() => {});
}
async function raceHash(key) { return hashOf(raceOf(key)); }
async function hashOf(r) {
  const p = r.mod || r.file; if (!p || !fs.existsSync(p)) return null;
  const h = require("crypto").createHash("sha256"), st = await fsp.stat(p);
  // Große Dateien (Skyward-Sword-ISO über 4 GB) in Stücken lesen, nicht auf einmal
  const feed = q => new Promise((res, rej) => { const s = fs.createReadStream(q, { highWaterMark: 4 << 20 }); s.on("data", b => h.update(b)); s.on("error", rej); s.on("end", res); });
  async function walk(d, rel) { const list = (await fsp.readdir(d, { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : 1);
    for (const f of list) { if (f.name === MARK || /spoiler|\.log$|\.txt$/i.test(f.name)) continue; const q = path.join(d, f.name), rr = rel + "/" + f.name;
      if (f.isDirectory()) await walk(q, rr); else if (f.isFile()) { h.update(rr.toLowerCase() + "\0"); await feed(q); } } }
  if (st.isDirectory()) await walk(p, ""); else if (/\.gci$/i.test(p) && st.size < 4e6) h.update(gciForHash(await fsp.readFile(p))); else await feed(p);
  return h.digest("hex").slice(0, 16);
}
const ROMPRINT = new Map();
async function romPrint(p) {
  const st = await fsp.stat(p); if (!st.isFile()) return "";
  const k = p + "|" + st.size + "|" + st.mtimeMs; if (ROMPRINT.has(k)) return ROMPRINT.get(k);
  const h = require("crypto").createHash("sha256"), fh = await fsp.open(p, "r"), N = 1 << 20;
  try { h.update(String(st.size)); for (const at of [0, Math.max(0, Math.floor(st.size / 2) - N / 2), Math.max(0, st.size - N)]) { const b = Buffer.alloc(Math.min(N, st.size)); const r = await fh.read(b, 0, b.length, at); h.update(b.subarray(0, r.bytesRead)); } }
  finally { await fh.close(); }
  const v = h.digest("hex").slice(0, 12); ROMPRINT.set(k, v); return v;
}
// Für den Spielstart: welche Datei, und Vorbereitungen
function needsPrep(g) { const d = RANDO[g.t]; return !!d && (d.tool === "albw" || d.tool === "ctr"); }
// mode: „rando“ (eigener Seed), „race“ (Seed des Rennens) oder normal
async function prepareLaunch(g, slot, mode, rom) {
  const key = g.t + "#" + slot, d = RANDO[g.t], race = mode === "race", made = (race ? raceOf(key) : R()[key]) || {}; if (race) mode = "rando";
  if (g.t === "A Link Between Worlds") { try { await albwMod(mode === "rando", race ? made.mod || "-" : null); } catch (e) { if (mode === "rando") throw e; } }
  if (d && d.tool === "ctr") { if (busyTool[key]) throw new Error("Der Randomizer ist noch offen. Schließ zuerst Azahar.");
    try { const pick = await ctrMod(key, rom, mode === "rando"); if (mode === "rando" && pick && pick !== rom) return pick; } catch (e) { if (mode === "rando") throw e; console.error(e); } }
  if (mode !== "rando" || !d) return null;
  if (d.type === "builtin" || d.tool === "ctr") return null; // normale Datei, Randomizer steckt im Spiel oder im Mod
  // Mod bzw. Speicherdatei wirken nur mit der passenden Version, nicht mit der, die fürs normale Spielen gewählt ist (z. B. EU oder Wii)
  if (d.tool === "albw") { const pick = randoSource(key); if (pick && !pick.ok) throw new Error("Der Randomizer läuft nur mit dieser Version: " + d.need); return pick ? pick.p : null; }
  if (!made.file || !fs.existsSync(made.file)) throw new Error("Noch keine Randomizer-Version erstellt.");
  if (d.seedFile) {
    const fd = await fsp.open(made.file, "r"), b = Buffer.alloc(4); try { await fd.read(b, 0, 4, 0); } finally { await fd.close(); }
    const id = b.toString("latin1"), hit = tpDiscs(key).find(x => x.id.slice(0, 4) === id); if (hit) return hit.p;
    throw new Error("Die Randomizer-Speicherdatei braucht die GameCube-Version " + ({ E: "USA", P: "Europa", J: "Japan" }[id[3]] || "") + " von Twilight Princess. Sie ist nicht unter deinen Spieldateien" + (tpDiscs(key).length ? ", erstelle für deine Version einen neuen Seed." : " (die Wii-Version geht nicht)."));
  }
  return made.file;
}

module.exports = { init, prepareLaunch, needsPrep, tpCard, albwMod, ensureDotnet, RANDO };
