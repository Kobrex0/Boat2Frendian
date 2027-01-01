// Archipelago: Multiworld-Spiele aus dem Launcher starten, PopTracker startet mit und verbindet sich mit demselben Raum.
// Was jedes Spiel braucht, steht in ap-defs.js. Hier: einrichten (Archipelago, Welt, Tracker, Emulator), ROM prüfen, starten.
"use strict";
const { app, ipcMain, shell, clipboard, dialog } = require("electron");
const path = require("path"), fs = require("fs"), fsp = fs.promises, crypto = require("crypto"), { spawn, execFile } = require("child_process"), CISO = require("./ciso.js");
const { DEFS, NONE, TOOLS, TP_SITE } = require("./ap-defs.js");
const ZIP = require("./zip.js"), ROMID = require("./romid.js"), SHIP = require("./ship.js"), DIRS = require("./dirs.js"), SAVES = require("./saves.js"), SR = require("./shiprace.js"), STEU = require("./steuerung.js");
const WIN = process.platform === "win32";
// Eigene Multiworld (multi.js): Innerhalb von inWorld() gelten Verbindung, Patch-Datei und Spielstand dieser Welt statt des eingetragenen Raums
const WORLD = new (require("async_hooks").AsyncLocalStorage)();
const worldOf = () => { const id = WORLD.getStore(); if (!id) return null; const w = ((cfg().mw || {}).worlds || {})[id]; if (!w) throw new Error("Diese Multiworld gibt es nicht mehr."); return w; };
const worldDir = id => path.join(ROOT(), "Multiworld", id);

let H; // Helfer aus main.js: cfg(), save, reload, win(), EMU, sevenZip, install(id), launch(title, slot, rom, tag, mod), log(text), dotnet(key, ver)
const cfg = () => H.cfg();
const ROOT = () => DIRS.get("ap");
const A = () => { const c = cfg(); c.ap = c.ap || {}; ["worlds", "packs", "tools", "conn", "variant", "prog"].forEach(k => { c.ap[k] = c.ap[k] || {}; }); return c.ap; };
function def(key) { if (!Object.prototype.hasOwnProperty.call(DEFS, key)) throw new Error("Für dieses Spiel gibt es keine Archipelago-Anbindung."); return DEFS[key]; }
const titleOf = key => key.split("#")[0];
// „Ocarina of Time#n64“ ist eine zweite Variante desselben Spiels, die Spieldateien liegen unter #0
const romKey = key => titleOf(key) + "#" + (/#\d+$/.test(key) ? key.split("#")[1] : "0");
function send(key, msg, pct) { const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("ap-progress", { key, msg, pct: pct == null ? null : pct }); }
function hint(key, msg) { const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("game-error", { title: titleOf(key), info: true, msg }); }
const log = t => { try { H.log(t); } catch (e) {} };
const exists = p => { try { return !!p && fs.existsSync(p); } catch (e) { return false; } };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Herunterladen ----------
const UA = { "User-Agent": "zelda-launcher" };
async function get(url, opt) {
  if (!/^https:\/\//i.test(url)) throw new Error("Unsichere Adresse abgelehnt: " + url);
  const r = await fetch(url, Object.assign({ headers: UA }, opt)); if (!r.ok) throw new Error("HTTP " + r.status + " bei " + url); return r;
}
async function download(key, url, file, label) {
  // Bei gepackter Übertragung gilt die gemeldete Länge nicht für das, was ankommt
  const r = await get(url), total = r.headers.get("content-encoding") ? 0 : +r.headers.get("content-length") || 0; let got = 0, last = -1;
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const fh = await fsp.open(file, "w"), h = crypto.createHash("sha256");
  try { for await (const c of r.body) { const b = Buffer.from(c); got += b.length; h.update(b); await fh.write(b); const p = total ? Math.round(got / total * 100) : null; if (p !== last) { last = p; send(key, "Lade " + label + " …", p); } } }
  finally { await fh.close(); }
  if (total && got !== total) { await fsp.rm(file, { force: true }); throw new Error("Download von " + label + " wurde abgebrochen."); }
  return h.digest("hex");
}
// Passende Datei aus den GitHub-Releases. Ist das Kontingent der GitHub-Schnittstelle aufgebraucht, über die normale Release-Seite.
async function ghAsset(o) {
  const api = `https://api.github.com/repos/${o.gh}/releases`, okTag = t => !o.tag || o.tag.test(t), okFile = n => o.asset.test(n) && !/linux|macos|darwin|arm64|appimage|source|debug|symbols/i.test(n);
  let err = null;
  try {
    let L = []; if (!o.tag) { try { L = [await (await get(api + "/latest")).json()]; } catch (e) { if (/HTTP (403|429)/.test(e.message)) throw e; } }
    let hit = null; const find = () => { for (const r of L) { if (r.draft || !okTag(r.tag_name)) continue; const a = (r.assets || []).find(x => okFile(x.name)); if (a) return { url: a.browser_download_url, name: a.name, version: r.tag_name }; } return null; };
    hit = find(); if (!hit) { L = await (await get(api + "?per_page=30")).json(); hit = find(); }
    if (hit) return hit; err = new Error("Keine passende Datei bei " + o.gh + " gefunden.");
  } catch (e) { err = e; }
  try {
    let html = ""; for (let n = 1; n <= (o.tag ? 4 : 1); n++) html += await (await get(`https://github.com/${o.gh}/releases?page=${n}`)).text();
    const tags = [...new Set([...html.matchAll(/\/releases\/tag\/([^"'?#<>\s]+)/g)].map(m => decodeURIComponent(m[1])))].filter(okTag);
    for (const t of tags.slice(0, 6)) {
      const h2 = await (await get(`https://github.com/${o.gh}/releases/expanded_assets/${encodeURIComponent(t)}`)).text();
      for (const m of h2.matchAll(/href="(\/[^"]+\/releases\/download\/[^"]+)"/g)) { const n = decodeURIComponent(m[1].split("/").pop()); if (m[1].toLowerCase().startsWith("/" + o.gh.toLowerCase() + "/") && okFile(n)) return { url: "https://github.com" + m[1].replace(/&amp;/g, "&"), name: n, version: t }; }
    }
  } catch (e) {}
  throw err;
}
function unzip(file, dest) { return new Promise((res, rej) => execFile(H.sevenZip(), ["x", "-y", "-o" + dest, file], { windowsHide: true }, e => e ? rej(new Error("Entpacken fehlgeschlagen: " + path.basename(file))) : res())); }
async function findFile(dir, re, depth = 0) {
  let L; try { L = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return null; }
  for (const f of L) if (f.isFile() && re.test(f.name)) return path.join(dir, f.name);
  for (const f of L) if (f.isDirectory() && depth < 5) { const r = await findFile(path.join(dir, f.name), re, depth + 1); if (r) return r; }
  return null;
}
// Archiv in einen frischen Ordner entpacken und über den alten kopieren: Einstellungen und Spielstände darin bleiben
async function unpackOver(file, dest, exe, name) {
  const tmp = dest + ".neu"; await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp, { recursive: true });
  try {
    if (/\.exe$/i.test(file)) await fsp.copyFile(file, path.join(tmp, path.basename(file))); else await unzip(file, tmp);
    const e = await findFile(tmp, exe); if (!e) throw new Error(name + ": Programmdatei nach dem Entpacken nicht gefunden.");
    const src = path.dirname(e); await fsp.mkdir(dest, { recursive: true });
    try { await fsp.cp(src, dest, { recursive: true, force: true }); }
    catch (x) { throw new Error(/EBUSY|EPERM|EACCES/.test(x.code || x.message) ? name + " läuft gerade. Bitte schließen und nochmal versuchen." : x.message); }
    return path.join(dest, path.basename(e));
  } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}
async function dl(key, asset, label) { const f = path.join(ROOT(), "Downloads", asset.name.replace(/[<>:"/\\|?*]/g, "_")); await download(key, asset.url, f, label); return f; }

// ---------- Archipelago selbst ----------
// Vorhandene Installation benutzen (Standard: C:\ProgramData\Archipelago), sonst den offiziellen Installer in den Archipelago-Ordner.
const AP_EXE = "ArchipelagoLauncher.exe";
function apDir() {
  const L = [A().prog.dir, path.join(ROOT(), "Archipelago"), path.join(process.env.ProgramData || "C:\\ProgramData", "Archipelago")].filter(Boolean);
  return L.find(d => exists(path.join(d, AP_EXE))) || null;
}
const psq = s => "'" + String(s).replace(/'/g, "''") + "'";
async function installAp(key) {
  const a = await ghAsset({ gh: "ArchipelagoMW/Archipelago", asset: /^Setup\.Archipelago.*\.exe$/i }), f = await dl(key, a, "Archipelago");
  const dest = apDir() || path.join(ROOT(), "Archipelago");
  send(key, "Archipelago wird installiert. Windows fragt gleich nach deiner Zustimmung, bitte mit „Ja“ bestätigen …", null);
  // Der Installer verlangt Administratorrechte, deshalb Start über die Windows-Abfrage
  const args = ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/NOICONS", "/MERGETASKS=!desktopicon", '/DIR="' + dest + '"'].join(" ");
  const ps = "$ErrorActionPreference='Stop'; $p = Start-Process -FilePath " + psq(f) + " -ArgumentList " + psq(args) + " -Verb RunAs -Wait -PassThru; exit $p.ExitCode";
  await new Promise((res, rej) => { const t = setTimeout(() => {}, 0); clearTimeout(t);
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { windowsHide: true, timeout: 20 * 60000 }, e => e ? rej(new Error("Archipelago wurde nicht installiert. Hast du die Windows-Abfrage bestätigt?")) : res()); });
  if (!exists(path.join(dest, AP_EXE))) throw new Error("Archipelago wurde nach der Installation nicht gefunden.");
  A().prog = { dir: dest, version: a.version }; await H.save(); await fsp.rm(f, { force: true });
}

// ---------- host.yaml und _persistent_storage.yaml ----------
// Setzt einzelne Werte in „gruppe:\n  schlüssel: wert“, alles andere bleibt Zeile für Zeile stehen.
function yamlGroup(text, group, kv) {
  const L = text ? text.replace(/^\uFEFF/, "").split(/\r?\n/) : []; while (L.length && L[L.length - 1] === "") L.pop();
  if (L.length === 1 && /^\{\s*\}$/.test(L[0])) L.pop();
  let g = L.findIndex(l => new RegExp("^" + group + ":\\s*(\\{\\s*\\}|null|~)?\\s*(#.*)?$").test(l)); if (g < 0) { L.push(group + ":"); g = L.length - 1; } else L[g] = group + ":";
  let end = L.length; for (let i = g + 1; i < L.length; i++) if (/^[^\s#]/.test(L[i])) { end = i; break; }
  const first = L.slice(g + 1, end).find(l => /^\s+[^\s#]/.test(l)), ind = first ? first.match(/^\s+/)[0] : "  ";
  for (const [k, v] of Object.entries(kv)) {
    const line = ind + k + ": " + v; let i = -1; for (let j = g + 1; j < end; j++) if (L[j].startsWith(ind + k + ":")) { i = j; break; }
    if (i < 0) { L.splice(g + 1, 0, line); end++; continue; }
    // mehrzeilige Werte (weiter eingerückte Zeilen) mit ersetzen
    let n = 1; while (i + n < end && /^\s/.test(L[i + n]) && !/^\s*#/.test(L[i + n]) && L[i + n].match(/^\s*/)[0].length > ind.length) n++;
    L.splice(i, n, line); end -= n - 1;
  }
  return L.join("\n") + "\n";
}
const yv = v => typeof v === "boolean" ? String(v) : JSON.stringify(String(v)); // JSON-Zeichenketten sind gültiges YAML
async function editYaml(file, groups) {
  let t = ""; try { t = await fsp.readFile(file, "utf8"); } catch (e) {}
  const bak = file + ".vor-boat2frendian"; if (t && !exists(bak)) await fsp.writeFile(bak, t);
  let n = t; for (const [g, kv] of Object.entries(groups)) n = yamlGroup(n, g, Object.fromEntries(Object.entries(kv).map(([k, v]) => [k, yv(v)])));
  if (n !== t) { await fsp.writeFile(file + ".tmp", n); await fsp.rename(file + ".tmp", file); }
}

// ---------- Verbindung ----------
// Nimmt „archipelago.gg:38281“, „/connect …“, ws(s):// und die archipelago://-Links der Raum-Seite an
function parseServer(s) {
  s = String(s || "").trim().replace(/^\/connect\s+/i, ""); const o = {}; if (!s) return o;
  const m = s.match(/^(?:[a-z]+:\/\/)?(?:([^@/]*)@)?([^/?#\s]+)/i); if (!m) return o;
  const dec = x => { try { return decodeURIComponent(x); } catch (e) { return x; } };
  if (m[1]) { const i = m[1].indexOf(":"); o.slot = dec(i < 0 ? m[1] : m[1].slice(0, i)); if (i >= 0) { const p = dec(m[1].slice(i + 1)); if (p && p !== "None") o.pw = p; } }
  if (/^https?:\/\/[^/]+\/./i.test(s)) return o; // Link zur Raum-Seite: Die Adresse mit dem richtigen Port steht erst auf der Seite
  let h = m[2]; if (!/:\d+$/.test(h)) h += ":38281";
  if (/^(\[[0-9a-f:.]+\]|[a-z0-9.-]+):\d{1,5}$/i.test(h) && +h.split(":").pop() > 0 && +h.split(":").pop() < 65536) o.server = h; return o;
}
// Die Clients lesen Name und Passwort aus der Adresse. Der Doppelpunkt muss auch ohne Passwort stehen.
function netloc(c) { return encodeURIComponent(c.slot) + ":" + encodeURIComponent(c.pw || "") + "@" + c.server; }
function trackerArgs(c, uid, variant) { return ["--load-pack", uid].concat(variant ? ["--pack-variant", variant] : [], ["--ap-host", c.server, "--ap-slot", c.slot], c.pw ? ["--ap-password", c.pw] : []); }
const conn = key => { const w = worldOf(); if (w) { if (!w.games[key]) throw new Error("Dieses Spiel gehört nicht zur Multiworld."); return w.games[key]; } return (A().conn[key] = A().conn[key] || { server: "", slot: "", pw: "" }); };
function needConn(key) { const c = conn(key); if (/^https?:\/\//i.test(c.server)) throw new Error("Das ist der Link zur Raum-Seite. Öffne ihn im Browser und trag die Adresse ein, die dort hinter „/connect“ steht, z. B. archipelago.gg:38281."); if (!parseServer(c.server).server) throw new Error("Trag zuerst die Server-Adresse ein, z. B. archipelago.gg:38281."); if (!c.slot) throw new Error("Trag zuerst deinen Slot-Namen ein. Das ist der Name, mit dem du im Raum angemeldet bist."); return c; }

// ---------- Patch-Dateien ----------
function patchInfo(file) {
  let m = null; try { const b = fs.readFileSync(file), t = ZIP.read(b, "archipelago.json"); if (t) m = JSON.parse(t.toString("utf8")); } catch (e) {}
  return m && typeof m === "object" ? { game: String(m.game || ""), server: String(m.server || ""), player: String(m.player_name || "") } : null;
}
const EXTS = () => Object.keys(DEFS).filter(k => DEFS[k].ext).reduce((o, k) => { o[DEFS[k].ext] = k; return o; }, {});
function gameDir(key) { return path.join(ROOT(), "Spiele", SAVES.folderName(titleOf(key) + (DEFS[key].label ? " " + DEFS[key].label : /#[1-9]/.test(key) ? " 2" : ""))); }
async function setPatch(key, file) {
  const d = def(key), ext = path.extname(file).toLowerCase();
  if (ext !== d.ext) { const k = EXTS()[ext]; throw new Error(k ? "Diese Patch-Datei gehört zu „" + DEFS[k].game + "“." : "Das ist keine Patch-Datei für dieses Spiel. Gebraucht wird eine Datei mit der Endung " + d.ext + "."); }
  const dst = path.join(gameDir(key), path.basename(file)); await fsp.mkdir(path.dirname(dst), { recursive: true });
  if (path.resolve(dst).toLowerCase() !== path.resolve(file).toLowerCase()) await fsp.copyFile(file, dst);
  const c = conn(key), i = patchInfo(dst); if (c.patch !== dst) { delete c.iso; delete c.prep; } c.patch = dst; // die ISO vom alten Raum passt nicht zum neuen Patch
  if (i) { const s = parseServer(i.server); if (s.server) c.server = s.server; if (i.player) c.slot = i.player; }
  await H.save(); return true;
}
// Die Clients nehmen die Adresse aus der Patch-Datei. Damit Spiel und Tracker sicher im selben Raum landen, bekommt eine
// Arbeitskopie die eingetragene Verbindung. Der Dateiname bleibt gleich, daran hängt der Spielstand im Emulator.
async function workPatch(key, c) {
  if (!c.patch || !exists(c.patch)) throw new Error("Wähle zuerst deine Patch-Datei (" + DEFS[key].ext + "). Du bekommst sie auf der Raum-Seite oder vom Host.");
  const dir = path.join(path.dirname(c.patch), "Start"), dst = path.join(dir, path.basename(c.patch)); await fsp.mkdir(dir, { recursive: true });
  let b = await fsp.readFile(c.patch);
  try { const t = ZIP.read(b, "archipelago.json"); if (t) { const m = JSON.parse(t.toString("utf8")); m.server = netloc(c); b = ZIP.replace(b, "archipelago.json", Buffer.from(JSON.stringify(m))); } }
  catch (e) { log("Patch-Datei bleibt unverändert: " + e.message); }
  await fsp.writeFile(dst, b); return dst;
}

// ---------- Spieldatei prüfen ----------
const HC = new Map();
async function hashOf(p, algo, z64) {
  const st = await fsp.stat(p), k = [p, st.size, st.mtimeMs, algo, z64 ? 1 : 0].join("|"); if (HC.has(k)) return HC.get(k);
  if (st.size > 128 * 1024 * 1024) return null; let b = await fsp.readFile(p);
  if (z64) { b = SHIP.toZ64(b); if (!b) return null; } else if (/\.(smc|sfc)$/i.test(p) && b.length % 1024 === 512) b = b.subarray(512); // alter Kopier-Kopf, den lässt Archipelago auch weg
  const h = crypto.createHash(algo).update(b).digest("hex"); HC.set(k, h); return h;
}
function bytes(p, pos, n) { let fd; try { fd = fs.openSync(p, "r"); const b = Buffer.alloc(n), r = fs.readSync(fd, b, 0, n, pos); return b.subarray(0, r); } catch (e) { return Buffer.alloc(0); } finally { if (fd !== undefined) fs.closeSync(fd); } }
// „NoCrypto“-Kennzeichen im NCCH-Kopf der ersten Partition
function ctrPlain(p) { let base = 0; if (bytes(p, 0x100, 4).toString("latin1") === "NCSD") base = bytes(p, 0x120, 4).readUInt32LE(0) * 0x200; const f = bytes(p, base + 0x18F, 1); return f.length === 1 && (f[0] & 4) === 4; }
const REG = { E: "USA", P: "Europa", J: "Japan", D: "Deutschland", F: "Frankreich", S: "Spanien", I: "Italien", K: "Korea" };
async function romCheck(p, r) {
  const ext = path.extname(p).toLowerCase(), region = () => { const i = ROMID.identify(p); return i.trans ? "Fan-Übersetzung" : i.region ? "Version: " + i.region : "andere Version"; };
  if (!r.ext.includes(ext)) return { p, why: r.disc ? "Format " + ext + ", gebraucht wird " + r.ext.join(" oder ") + (r.disc.test(ROMID.discId(p) || "") ? ". In Dolphin: Rechtsklick auf das Spiel → „Datei konvertieren“ → ISO" : "") : "Dateityp " + ext };
  if (r.md5) return r.md5.includes(await hashOf(p, "md5")) ? { p, ok: true } : { p, why: region() + (r.md5.length ? ", passt nicht genau" : "") };
  if (r.n64) return r.n64.includes(await hashOf(p, "sha1", true)) ? { p, ok: true } : { p, why: region() };
  if (r.soh) { const x = await SHIP.check(p, SHIP.HASHES.soh); return x.ok && !x.mq ? { p, ok: true } : { p, why: x.mq ? "Master Quest" : x.why }; }
  if (r.disc) { const id = ROMID.discId(p); if (!id || !r.disc.test(id)) return { p, why: id ? (/^RZD/.test(id) ? "Wii-Version, " : "") + (REG[id[3]] || "andere Region") : "keine lesbare Disc" };
    const rev = bytes(p, 7, 1)[0]; return r.rev != null && rev !== r.rev ? { p, why: "spätere Fassung (1.0" + rev + ")" } : { p, ok: true }; }
  if (r.ctr) { const t = (ROMID.ctrTitleId(p) || "").toUpperCase(); if (t !== r.ctr) return { p, why: region() }; return ctrPlain(p) ? { p, ok: true } : { p, why: "noch verschlüsselt" }; }
  if (r.nds) { const c = bytes(p, 0x0C, 4).toString("latin1"); if (c !== r.nds) return { p, why: region() }; const rev = bytes(p, 0x1E, 1)[0]; return r.rev != null && rev !== r.rev ? { p, why: "spätere Fassung (1." + rev + ")" } : { p, ok: true }; }
  return { p, why: "unbekannt" };
}
// -> { state: ok | wrong | missing, need, file, have: [{ name, why }] }
async function romState(key) {
  const d = def(key), k = romKey(key), c = cfg(), seen = new Set(), L = [c.files[k]].concat(((c.cands || {})[k] || []).map(x => x.p)).filter(p => p && exists(p) && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
  const have = []; for (const p of L) { let r; try { r = await romCheck(p, d.rom); } catch (e) { r = { p, why: "nicht lesbar" }; } if (r.ok) return { state: "ok", need: d.rom.text, file: p, have: [] }; have.push({ name: path.basename(p), why: r.why }); }
  return { state: have.length ? "wrong" : "missing", need: d.rom.text, file: null, have };
}
function romError(r) { return "Für Archipelago fehlt die passende Spieldatei. Gebraucht wird: " + r.need + "." + (r.have.length ? " Gefunden: " + r.have.map(x => x.name + " (" + x.why + ")").join(", ") + "." : "") + " Leg sie in den Einsortier-Ordner."; }

// ---------- Bausteine: was ist eingerichtet, was fehlt ----------
const popDir = () => path.join(ROOT(), "PopTracker"), popExe = () => path.join(popDir(), "poptracker.exe");
const packFile = uid => path.join(popDir(), "packs", uid.replace(/[^\w.-]/g, "_") + ".zip");
function emusOf(d) { return d.emu ? [d.emu] : d.sys ? ["bizhawk"] : []; }
function parts(key) {
  const d = def(key), a = A(), dir = apDir(), out = [];
  const needsClient = !!d.client;
  if (needsClient || d.world) out.push({ id: "ap", name: "Archipelago", ok: !!dir, version: dir && a.prog.dir === dir ? a.prog.version : dir ? "vorhanden" : "", opt: !needsClient });
  if (d.world) { const w = a.worlds[d.world.id]; out.push({ id: "world", name: "Spielwelt (" + d.world.file + ")", ok: !!(dir && w && exists(path.join(dir, "custom_worlds", w.file))), version: w ? w.version : "", opt: !needsClient }); }
  for (const id of emusOf(d)) { const e = cfg().emuPaths[id]; out.push({ id: "emu:" + id, name: H.EMU[id].name, ok: !!(e && exists(e.exe)), version: e ? e.version : "" }); }
  if (d.tool) { const t = a.tools[d.tool]; out.push({ id: "tool", name: TOOLS[d.tool].name, ok: !!(t && exists(t.exe)), version: t ? t.version : "" }); }
  out.push({ id: "pop", name: "PopTracker", ok: exists(popExe()), version: a.pop ? a.pop.version : "" });
  const p = a.packs[d.pack.uid]; out.push({ id: "pack", name: "Tracker-Paket für dieses Spiel", ok: !!p && exists(packFile(d.pack.uid)), version: p ? p.version : "" });
  return out;
}
async function installWorld(key) {
  const w = def(key).world, dir = apDir(); if (!dir) throw new Error("Archipelago ist noch nicht installiert.");
  const a = await ghAsset(w), f = await dl(key, a, "Spielwelt"); await putWorld(w, f, a.name, a.version); await fsp.rm(f, { force: true });
}
async function putWorld(w, file, name, version) {
  if (!ZIP.list(await fsp.readFile(file)).some(x => /\/__init__\.py[co]?$/.test(x.name))) throw new Error("Das ist keine gültige .apworld-Datei.");
  const cw = path.join(apDir(), "custom_worlds"), old = A().worlds[w.id]; await fsp.mkdir(cw, { recursive: true });
  if (old && old.file !== name && old.file) await fsp.rm(path.join(cw, old.file), { force: true });
  await fsp.copyFile(file, path.join(cw, name)); A().worlds[w.id] = { file: name, version }; await H.save();
}
async function installTool(key) {
  const id = def(key).tool, t = TOOLS[id], dest = path.join(ROOT(), "Programme", id), a = await ghAsset(t), f = await dl(key, a, t.name);
  const exe = await unpackOver(f, dest, t.exe, t.name); await fsp.rm(f, { force: true });
  if (t.dotnet) await H.dotnet(key, t.dotnet, m => send(key, m, null));
  if (t.mod) { // Randomizer-Mod: .nrm-Dateien gehören in den Ordner „mods“
    const m = await ghAsset(t.mod), mf = await dl(key, m, "Randomizer-Mod"), tmp = path.join(ROOT(), "Downloads", "mod.neu");
    await fsp.rm(tmp, { recursive: true, force: true }); await unzip(mf, tmp); await fsp.mkdir(path.join(dest, "mods"), { recursive: true });
    let n = 0; for (const x of await walk(tmp)) if (/\.(nrm|dll)$/i.test(x)) { if (/\.nrm$/i.test(x)) n++; await fsp.copyFile(x, path.join(dest, "mods", path.basename(x))); }
    await fsp.rm(tmp, { recursive: true, force: true }); await fsp.rm(mf, { force: true }); if (!n) throw new Error("In der Randomizer-Mod wurde keine .nrm-Datei gefunden.");
    await fsp.writeFile(path.join(dest, "portable.txt"), ""); // Einstellungen und Mods neben dem Programm, getrennt von einer eigenen Installation
  }
  A().tools[id] = { exe, version: a.version }; await H.save();
}
async function walk(d) { const o = []; for (const f of await fsp.readdir(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) o.push(...await walk(p)); else if (f.isFile()) o.push(p); } return o; }
async function installPop(key) {
  const a = await ghAsset({ gh: "black-sliver/PopTracker", asset: /win64\.zip$/i }), f = await dl(key, a, "PopTracker");
  await unpackOver(f, popDir(), /^poptracker\.exe$/i, "PopTracker"); await fsp.rm(f, { force: true });
  await fsp.writeFile(path.join(popDir(), "portable.txt"), ""); // Pakete liegen dann im Ordner „packs“ neben dem Programm
  await fsp.mkdir(path.join(popDir(), "packs"), { recursive: true }); A().pop = { version: a.version }; await H.save();
}
// PopTracker fragt beim allerersten Start in zwei Fenstern nach (eigene Updates, EmoTracker-Ordner) und wartet so lange. Beides mit „Nein“ vorbelegen, es lässt sich in PopTracker ändern.
async function popConf() {
  const f = path.join(popDir(), "portable-config", "PopTracker", "PopTracker.json"); let j = {};
  if (exists(f)) { try { j = JSON.parse(await fsp.readFile(f, "utf8")); } catch (e) { return; } }
  if ("check_for_updates" in j && "add_emo_packs" in j) return;
  await fsp.mkdir(path.dirname(f), { recursive: true }); await fsp.writeFile(f, JSON.stringify(Object.assign({ check_for_updates: false, add_emo_packs: false }, j), null, 4));
}
// Manche Pakete haben Kommentare oder überzählige Kommas in der manifest.json, PopTracker stört das nicht
function loose(t) {
  t = t.replace(/^\uFEFF/, ""); let o = "", i = 0;
  while (i < t.length) { const c = t[i];
    if (c === '"') { let j = i + 1; while (j < t.length && t[j] !== '"') j += t[j] === "\\" ? 2 : 1; o += t.slice(i, j + 1); i = j + 1; }
    else if (c === "/" && t[i + 1] === "/") { while (i < t.length && t[i] !== "\n") i++; }
    else if (c === "/" && t[i + 1] === "*") { const j = t.indexOf("*/", i + 2); i = j < 0 ? t.length : j + 2; }
    else if (c === ",") { const m = t.slice(i + 1).match(/^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*[}\]]/); if (!m) o += c; i++; }
    else { o += c; i++; } }
  return JSON.parse(o);
}
function manifest(buf) {
  const x = ZIP.list(buf).filter(e => /^([^/]+\/)?manifest\.json$/.test(e.name)).sort((p, q) => p.name.length - q.name.length)[0]; if (!x) throw new Error("Im Tracker-Paket fehlt die manifest.json.");
  const m = loose(ZIP.read(buf, x).toString("utf8")), v = m.variants && typeof m.variants === "object" ? m.variants : {};
  return { uid: String(m.package_uid || ""), version: String(m.package_version || ""), variants: Object.keys(v).filter(k => v[k] && Array.isArray(v[k].flags) && v[k].flags.includes("ap")).map(k => [k, String(v[k].display_name || k)]) };
}
async function installPack(key) {
  const p = def(key).pack; let a, sha = null;
  if (p.src === "versions") { const j = await (await get(p.url)).json(), v = (j.versions || [])[0]; if (!v || !/^https:\/\//i.test(v.download_url || "")) throw new Error("Die Versionsliste des Tracker-Pakets ist leer."); a = { url: v.download_url, name: p.uid + ".zip", version: String(v.package_version) }; sha = String(v.sha256 || "").toLowerCase() || null; }
  else if (p.src === "rel") { try { a = await ghAsset(p); } catch (e) { if (!p.fallback) throw e; a = { url: p.fallback, name: p.uid + ".zip" }; } }
  else a = { url: p.url, name: p.uid + ".zip" };
  const f = path.join(ROOT(), "Downloads", "paket.zip"), got = await download(key, a.url, f, "Tracker-Paket");
  if (sha && sha !== got) { await fsp.rm(f, { force: true }); throw new Error("Das Tracker-Paket ist beschädigt oder verändert (falsche Prüfsumme). Es wurde nicht installiert."); }
  const m = manifest(await fsp.readFile(f)); if (!m.uid || !m.variants.length) throw new Error("Das Tracker-Paket hat keine Archipelago-Ansicht.");
  await fsp.mkdir(path.dirname(packFile(p.uid)), { recursive: true }); await fsp.copyFile(f, packFile(p.uid)); await fsp.rm(f, { force: true });
  A().packs[p.uid] = { version: m.version || a.version || "", uid: m.uid, variants: m.variants }; await H.save();
}
function variantOf(key) { const d = def(key), p = A().packs[d.pack.uid], L = p ? p.variants : [], w = A().variant[key]; const has = x => L.some(v => v[0] === x); return has(w) ? w : has(d.pack.variant) ? d.pack.variant : L.length ? L[0][0] : d.pack.variant; }
let busy = null;
async function exclusive(key, fn) { if (busy) throw new Error("Gerade wird schon etwas eingerichtet. Bitte kurz warten."); busy = key; try { H.reload(); return await fn(); } finally { busy = null; } }
async function setup(key, all, strict) {
  const DO = { ap: installAp, world: installWorld, tool: installTool, pop: installPop, pack: installPack };
  // Was nur für eigene Räume nötig ist, kommt zuletzt und hält den Rest nicht auf (z. B. wenn man die Windows-Abfrage ablehnt)
  const L = parts(key); let opt = null;
  for (const p of L.filter(x => !x.opt).concat(L.filter(x => x.opt))) {
    if (p.ok && !all) continue; log("Archipelago einrichten: " + p.name); send(key, p.name + " …", null);
    try { if (p.id.startsWith("emu:")) await H.install(p.id.slice(4)); else await DO[p.id](key); }
    catch (e) { if (!p.opt || strict) throw e; log(p.name + ": " + e.message); opt = opt || e.message; }
  }
  if (opt) hint(key, "Zum Spielen ist alles da. Für eigene Räume fehlt noch etwas: " + opt);
  send(key, "Fertig eingerichtet.", 100); return true;
}

// ---------- Starten ----------
const RUN = {}; // key -> { client, pop }
const alive = ch => !!ch && ch.exitCode === null && ch.signalCode === null;
function run(exe, args, opt) {
  const ch = spawn(exe, args, Object.assign({ cwd: path.dirname(exe), detached: true, stdio: "ignore" }, opt)); ch.unref();
  return new Promise((res, rej) => { ch.once("error", rej); ch.once("spawn", () => res(ch)); });
}
async function client(args) { const exe = path.join(apDir(), AP_EXE); return run(exe, args); }
// Laufende Tracker schließen. PopTracker sichert seinen Stand dabei selbst.
async function closePop(old) {
  if (!alive(old)) return; const gone = new Promise(res => old.once("exit", res));
  if (WIN) execFile("taskkill", ["/PID", String(old.pid)], { windowsHide: true }, () => {}); else old.kill();
  await Promise.race([gone, wait(4000)]); if (alive(old)) old.kill();
}
// Spiele derselben Multiworld dürfen ihre Tracker nebeneinander offen haben
async function closePops(key) { const w = WORLD.getStore(); for (const k in RUN) if (!w || k === key || RUN[k].world !== w) await closePop(RUN[k].pop); }
// Für den Item-Tracker der normalen Spiele (tracker.js): dasselbe PopTracker, eigene Pakete
const POP = {
  dir: popDir, ok: () => exists(popExe()), version: () => (A().pop || {}).version || "",
  install: key => exclusive(key, () => installPop(key)), close: closePop, alive,
  async start(args, vorher) { await closePops(); if (vorher) await vorher(); await popConf(); const ch = await run(popExe(), args); RUN["#tracker"] = { pop: ch }; return ch; }
};
async function track(key) {
  const c = needConn(key), d = def(key), p = A().packs[d.pack.uid];
  if (!exists(popExe()) || !p || !exists(packFile(d.pack.uid))) throw new Error("PopTracker oder das Tracker-Paket ist noch nicht eingerichtet.");
  await closePops(key); // der Tracker vom letzten Start zeigt noch auf den alten Raum
  await popConf(); const ch = await run(popExe(), trackerArgs(c, p.uid, variantOf(key))); Object.assign(RUN[key] = RUN[key] || {}, { pop: ch, world: WORLD.getStore() });
  log("PopTracker gestartet (Paket " + p.uid + ", Ansicht " + variantOf(key) + ")"); return true;
}
// wartet, bis der Client eine neue Datei fertig geschrieben hat (Größe ändert sich nicht mehr)
async function waitNew(dir, re, not, since, ch, limit = 10 * 60000) {
  const t0 = Date.now(); let last = null;
  while (Date.now() - t0 < limit) {
    let best = null; try { for (const n of await fsp.readdir(dir)) { if (!re.test(n) || (not && not.test(n))) continue; const s = await fsp.stat(path.join(dir, n)); if (s.mtimeMs >= since - 1500 && s.size > 0 && (!best || s.mtimeMs > best.t)) best = { p: path.join(dir, n), t: s.mtimeMs, s: s.size }; } } catch (e) {}
    if (best && last && last.p === best.p && last.s === best.s && last.t === best.t) return best.p;
    last = best; if (!best && !alive(ch)) break; await wait(700);
  }
  throw new Error("Der Archipelago-Client hat keine Spieldatei erstellt. Steht im Client-Fenster eine Fehlermeldung?");
}
// BizHawk: Einstellungsdatei vorbereiten und Spielstände in den Saves-Ordner umlenken
const BIZ = () => cfg().emuPaths.bizhawk.exe;
async function bizPrep(key) {
  const d = def(key), exe = BIZ(), f = path.join(path.dirname(exe), "config.ini"); let j = null;
  if (exists(f)) { try { j = JSON.parse((await fsp.readFile(f, "utf8")).replace(/^\uFEFF/, "")); } catch (e) {} } else j = { LastWrittenFrom: String(cfg().emuPaths.bizhawk.version || "").replace(/^v/i, "") };
  // Der SNES-Kern „Snes9x“ (Voreinstellung) lässt den Archipelago-Zugriff nicht zu
  if (j && d.sys === "SNES" && (j.PreferredCores || {}).SNES !== "BSNESv115+") { j.PreferredCores = Object.assign({}, j.PreferredCores, { SNES: "BSNESv115+" }); await fsp.writeFile(f, JSON.stringify(j, null, 2)); }
  else if (j && !exists(f)) await fsp.writeFile(f, JSON.stringify(j, null, 2));
  linkSaves(path.join(path.dirname(exe), d.sys, "SaveRAM"), key, exe);
}
// Eigener Spielstand pro Raum: Der Slot-Name allein reicht nicht, denselben Namen benutzt man in vielen Räumen. Die Patch-Datei heißt nach dem Seed
// des Raums (AP_<Seed>_P1_<Name>), ohne Patch-Datei zählt die Adresse.
function apTag(key) {
  const w = worldOf(); if (w) return "Multiworld " + w.id + " " + w.games[key].slot;
  const c = conn(key), m = exists(c.patch) && /AP_(\d{6,})_P(\d+)/i.exec(path.basename(c.patch)), more = DEFS[key].label ? " " + DEFS[key].label : /#[1-9]/.test(key) ? " 2" : "";
  const id = m ? "Seed " + m[1].slice(-10) + " P" + m[2] : exists(c.patch) ? path.basename(c.patch).replace(/\.[^.]+$/, "").slice(-24) : String(c.server).replace(/:/g, " ");
  return SAVES.folderName(id + more).slice(0, 38).trim() + " " + SAVES.folderName(c.slot).slice(0, 20);
}
const savesRoot = key => path.join(DIRS.get("saves"), SAVES.folderName(titleOf(key)), "Archipelago");
// Bis 1.18 lagen alle Räume zusammen (BizHawk, Ship of Harkinian, Zelda64Recomp) oder nur nach dem Slot-Namen getrennt (Dolphin, Azahar). Der erste Start
// danach übernimmt eine Kopie, außer die Patch-Datei ist neuer als der Spielstand: Dann ist es ein neuer Raum.
function savesDir(key) {
  if (WORLD.getStore()) { const p = path.join(savesRoot(key), apTag(key)); fs.mkdirSync(p, { recursive: true }); return p; } // neue Welt, nichts zu übernehmen
  const c = conn(key), d = DEFS[key], dir = path.join(savesRoot(key), apTag(key)), old = d.flow === "disc" || d.flow === "albw" ? path.join(savesRoot(key), SAVES.folderName(c.slot).slice(0, 60)) : savesRoot(key);
  let at = 0; try { if (c.patch) at = fs.statSync(c.patch).mtimeMs; } catch (e) {}
  const pick = f => { try { return old !== savesRoot(key) || !fs.statSync(f).isDirectory(); } catch (e) { return false; } }; // die Ordner der Räume nicht mitkopieren
  if (path.resolve(old).toLowerCase() !== path.resolve(dir).toLowerCase() && !(at && SAVES.newestSave(old) < at)) SAVES.firstCopy(cfg(), "ap:" + key + (old === savesRoot(key) ? "" : ":" + c.slot.toLowerCase()), old, dir, pick);
  fs.mkdirSync(dir, { recursive: true }); return dir;
}
// Klappt das Umstellen nicht, startet nichts: Sonst käme der Spielstand aus einem anderen Raum
function linkSaves(place, key, exe) {
  try { SAVES.linkDir(place, savesDir(key), () => H.runs(exe)); } catch (e) { throw new Error("Das Spiel wurde nicht gestartet, damit kein falscher Spielstand geladen wird. " + e.message); }
}
async function luaFor(d) {
  const dir = apDir(); let f;
  if (d.lua === "sni") f = await findFile(path.join(dir, "SNI", "lua"), /^Connector\.lua$/i) || await findFile(path.join(dir, "SNI"), /^Connector\.lua$/i);
  else f = path.join(dir, "data", "lua", d.lua || "connector_bizhawk_generic.lua");
  if (!f || !exists(f)) throw new Error("Das Verbindungs-Skript für BizHawk fehlt in Archipelago. Klick auf „Alles aktualisieren“."); return f;
}
async function writeHost(key, rom, keepMod) {
  const d = def(key), g = {}; if (!d.host && !d.sys) return;
  for (const [n, v] of Object.entries(d.host || {})) { g[n] = {}; if (Array.isArray(v)) v.forEach(k => { g[n][k] = rom; }); else Object.entries(v).forEach(([k, x]) => { g[n][k] = x === 1 ? rom : x; }); }
  // zweite Spieldatei, die nur manche Räume brauchen (Oracle of Seasons mit „Cross Items“ braucht auch Ages)
  if (d.also) { const x = await romState(d.also.key); if (x.file) g[d.also.group][d.also.field] = x.file; }
  if (d.flow === "patch" && !d.ladxStart) g.bizhawkclient_options = { emuhawk_path: BIZ(), rom_start: true };
  if (d.ladxStart) { const s = p => '"' + p.replace(/\\/g, "/") + '"'; g.ladx_options.rom_start = s(BIZ()) + " " + s("--lua=" + path.join(apDir(), "data", "lua", "connector_ladx_bizhawk.lua")); }
  if (d.flow === "albw" && !keepMod) { const m = albwOut(); await fsp.rm(m, { recursive: true, force: true }); await fsp.mkdir(m, { recursive: true }); g.albw_settings.mod_path = m.replace(/\\/g, "/"); }
  await editYaml(path.join(apDir(), "host.yaml"), g);
}
const albwOut = () => path.join(gameDir("A Link Between Worlds#0"), "Mod");
// Adresse in den Clients vorausfüllen, die beim Start keine annehmen
async function presetAddress(c) { await editYaml(path.join(apDir(), "_persistent_storage.yaml"), { client: { last_server_address: netloc(c) } }); }
async function n64Copy(rom, dst) { const b = SHIP.toZ64(await fsp.readFile(rom)); if (!b) throw new Error("Die N64-Datei hat ein unbekanntes Format."); await fsp.writeFile(dst, b); }

async function start(key) {
  H.reload(); const d = def(key), c = needConn(key), title = titleOf(key), tag = apTag(key); await H.backup(SAVES.folderName(title));
  const miss = parts(key).filter(p => !p.ok && !p.opt); if (miss.length) throw new Error("Es fehlt noch: " + miss.map(p => p.name).join(", ") + ". Klick zuerst auf „Alles einrichten“.");
  const r = await romState(key); if (r.state !== "ok") throw new Error(romError(r));
  if (alive((RUN[key] || {}).client)) throw new Error("Vom letzten Start ist noch " + (d.client ? "der Archipelago-Client" : "das Spiel") + " offen. Schließ zuerst dieses Fenster.");
  log("Archipelago: " + title + " wird gestartet (" + d.flow + ")"); send(key, "Starte …", null);
  const R = RUN[key] = RUN[key] || {}, url = "archipelago://" + netloc(c), since = Date.now(); let ch = null, biz = null; // biz: BizHawk, wenn wir es selbst öffnen
  if (d.sys) await bizPrep(key);
  if (d.client) await writeHost(key, r.file);
  if (d.flow === "patch" || d.flow === "wait" || d.flow === "albw") {
    const p = await workPatch(key, c); ch = R.client = await client([p, "--", "--connect", url]);
    if (d.flow === "wait") {
      const lua = await luaFor(d); send(key, "Der Client erstellt deine Spieldatei …", null);
      const rom = await waitNew(path.dirname(p), d.out, d.outNot, since, ch); biz = await run(BIZ(), ["--lua=" + lua, rom]);
    } else if (d.flow === "albw") {
      send(key, "Der Client erstellt den Mod für Azahar …", null); const mod = path.join(albwOut(), d.rom.ctr), t0 = Date.now(); let prev = "";
      for (;;) { let s = ""; try { s = (await walk(mod)).map(f => f + fs.statSync(f).size).join("|"); } catch (e) {} if (s && s === prev) break; prev = s;
        if (Date.now() - t0 > 10 * 60000 || (!s && !alive(ch))) throw new Error("Der Archipelago-Client hat keinen Mod erstellt. Steht im Client-Fenster eine Fehlermeldung?"); await wait(1500); }
      savesDir(key); await H.launch(title, 0, { rom: r.file, tag, mod });
    }
  } else if (d.flow === "ds") { biz = await run(BIZ(), ["--lua=" + await luaFor(d), r.file]); ch = R.client = await client([d.client, "--", "--connect", url]); }
  else if (d.flow === "disc") {
    const iso = await isoOf(key); if (!iso) { if (d.prep === "fsa") { await prep(key); return start(key); } throw new Error("Es fehlt noch die fertige ISO für diesen Raum. Klick zuerst auf „" + d.prepLabel + "“."); }
    savesDir(key); await H.launch(title, 0, { rom: iso, tag });
    if (d.clientArgs) ch = R.client = await client([d.client, "--", "--connect", url]); else { await presetAddress(c); ch = R.client = await client([d.client]); hint(key, "Klick im Archipelago-Client einmal auf „Connect“, sobald du im Spiel bist. Die Adresse ist schon eingetragen."); }
  } else if (d.flow === "soh") ch = R.client = await startSoh(key, c);
  else if (d.flow === "mm") ch = R.client = await startMm(key, c, r.file);
  let popErr = null; try { await track(key); } catch (e) { popErr = e.message; log("PopTracker startet nicht: " + e.message); }
  if (d.flow !== "disc" && d.flow !== "albw") H.played(title, biz || ch); // Spielzeit bei Dolphin und Azahar misst der normale Start
  send(key, popErr ? "Das Spiel startet, PopTracker nicht: " + popErr : "Spiel und PopTracker sind gestartet.", 100);
  return { popErr };
}
async function startSoh(key, c) {
  const t = A().tools.sohap, dir = path.dirname(t.exe), f = path.join(dir, "shipofharkinian.json"), k = romKey(key), g = cfg(), j = SR.readConf(f);
  const obj = (o, n) => (o[n] = o[n] && typeof o[n] === "object" ? o[n] : {}), ap = obj(obj(obj(j, "CVars"), "gRemote"), "Archipelago");
  Object.assign(ap, { ServerAddress: c.server, SlotName: c.slot, Password: c.pw || "" });
  const dt = obj(j.CVars, "gDeveloperTools"); if (dt.DebugSaveFileMode === undefined) dt.DebugSaveFileMode = 0; // neue Dateien sind auch mit Debug-Modus leer
  try { STEU.change(j, "soh", STEU.wahl(g, "soh"), g.shipTempo); } catch (e) { log("Steuerung nicht umgestellt: " + e.message); } // Schalter „Steuerung“ auf der Spielseite
  SR.writeConf(f, j);
  linkSaves(path.join(dir, "Save"), key, t.exe);
  const s = await SHIP.prepare("soh", t.exe, [g.files[k]].concat(((g.cands || {})[k] || []).map(x => x.p)).filter(Boolean), g, H.save); if (s.info || s.warn) hint(key, s.info || s.warn);
  const ch = await run(t.exe, s.args); if (STEU.wahl(g, "soh") === "maus") require("./mausfang.js").fang(ch.pid); ch.on("exit", () => SHIP.cleanup(s)); return ch;
}
async function startMm(key, c, rom) {
  const t = A().tools.mmrecomp, dir = path.dirname(t.exe), z = path.join(dir, "mm.n64.us.1.0.z64"); // unter diesem Namen sucht Zelda64Recomp seine Spieldatei
  if (!exists(z)) await n64Copy(rom, z);
  linkSaves(path.join(dir, "saves"), key, t.exe);
  return run(t.exe, []);
}

// ---------- ISO für Wind Waker, Twilight Princess, Skyward Sword, Four Swords Adventures ----------
// Die ISO von Four Swords Adventures passt für jeden Raum, alle anderen gehören zu genau einer Welt
const isoDir = key => { const w = WORLD.getStore(); return w && DEFS[key].prep !== "fsa" ? path.join(worldDir(w), "ISO", SAVES.folderName(titleOf(key))) : path.join(gameDir(key), "ISO"); };
async function isoOf(key) {
  const c = conn(key), d = def(key); if (exists(c.iso)) return c.iso; let since = 0; if (d.prep !== "fsa") { if (!c.prep) return null; since = c.prep; }
  let best = null; try { for (const p of await walk(isoDir(key))) { if (!/\.(iso|gcm|rvz)$/i.test(p) || (d.prep === "fsa" && !/_modified/i.test(p))) continue; const s = await fsp.stat(p); if (s.mtimeMs >= since - 2000 && Date.now() - s.mtimeMs > 3000 && s.size > 1e6 && (!best || s.mtimeMs > best.t)) best = { p, t: s.mtimeMs }; } } catch (e) {}
  return best && best.p;
}
async function prep(key) {
  H.reload(); const d = def(key), c = conn(key), r = await romState(key); if (r.state !== "ok") throw new Error(romError(r));
  const od = isoDir(key); await fsp.mkdir(od, { recursive: true });
  if (d.ext && !exists(c.patch)) throw new Error("Wähle zuerst deine Patch-Datei (" + d.ext + ").");
  const t = d.tool && A().tools[d.tool]; if (d.tool && !(t && exists(t.exe))) throw new Error(TOOLS[d.tool].name + " ist noch nicht eingerichtet. Klick zuerst auf „Alles einrichten“.");
  if (d.prep === "fsa") {
    const src = path.join(od, "Four Swords Adventures AP.iso"); try { send(key, "Kopiere die ISO …", null); if (CISO.isCiso(r.file)) await CISO.toIso(r.file, src); else await fsp.copyFile(r.file, src);
    const dn = await H.dotnet(key, 10, m => send(key, m, null)); send(key, "Passe die ISO an (dauert ein paar Minuten) …", null);
    const since = Date.now(), out = await new Promise((res, rej) => { const ch = spawn(t.exe, [], { cwd: od, windowsHide: true, env: Object.assign({}, process.env, { DOTNET_ROOT: path.dirname(dn) }) }); let l = ""; const on = b => { l = (l + b).slice(-4000); };
      const tm = setTimeout(() => ch.kill(), 30 * 60000); ch.stdout.on("data", on); ch.stderr.on("data", on); ch.stdin.on("error", () => {}); ch.stdin.end(src + "\n\n"); ch.on("error", e => { clearTimeout(tm); rej(e); }); ch.on("close", () => { clearTimeout(tm); res(l); }); });
    let iso = null; for (const p of await walk(od)) if (/\.iso$/i.test(p) && p !== src && (await fsp.stat(p)).mtimeMs >= since - 2000 && (await fsp.stat(p)).size > 1e8) iso = p;
    if (!iso) { log("FSA AP Patcher: " + out); throw new Error("Der FSA AP Patcher hat keine ISO erstellt. " + (out.trim().split(/\r?\n/).pop() || "")); }
    c.iso = iso; await H.save(); send(key, "Die ISO ist fertig.", 100); return { done: true }; }
    finally { await fsp.rm(src, { force: true }).catch(() => {}); }
  }
  // Der Wind Waker Randomizer liest nur volle Discs. In einen eigenen Ordner, sonst hielte der Launcher sie für die fertige ISO.
  const clean = d.prep === "ww" && CISO.isCiso(r.file) ? await CISO.cached(r.file, path.join(gameDir(key), "Basis"), p => send(key, "Wandle die Disc einmalig in eine .iso um …", p)) : r.file;
  delete c.iso; c.prep = Date.now(); await H.save();
  if (d.prep === "ww") {
    const f = path.join(path.dirname(t.exe), "settings.txt"); let s = ""; try { s = await fsp.readFile(f, "utf8"); } catch (e) {}
    const L = s.split(/\r?\n/).filter(l => l && !/^(clean_iso_path|output_folder|plando_file):/.test(l) && !/^\s*\{\s*\}\s*$/.test(l));
    await fsp.writeFile(f, L.concat(["clean_iso_path: " + yv(clean), "output_folder: " + yv(od), "plando_file: " + yv(c.patch)]).join("\n") + "\n");
    await run(t.exe, []); return { msg: "Alles ist eingetragen. Klick im Wind Waker AP Randomizer auf „Randomize“." };
  }
  clipboard.writeText(c.patch); shell.openPath(od);
  if (d.prep === "tp") { shell.openExternal(TP_SITE); return { msg: "Lade auf der Webseite die .aptp-Datei hoch (Pfad ist in der Zwischenablage) und speichere die ISO in den geöffneten Ordner." }; }
  await run(t.exe, []); return { msg: "Wähle im Patcher deine .apssr-Datei (Pfad ist in der Zwischenablage) und als Ausgabe den geöffneten Ordner." };
}

// ---------- Schnittstelle für die Oberfläche ----------
async function info(title) {
  if (Object.prototype.hasOwnProperty.call(NONE, title)) return { none: NONE[title] };
  const keys = Object.keys(DEFS).filter(k => titleOf(k) === title); if (!keys.length) return null;
  const out = { keys: {} };
  for (const k of keys) {
    const d = DEFS[k], c = conn(k), p = A().packs[d.pack.uid], w = d.world;
    out.keys[k] = { label: d.label || "", game: d.game, ext: d.ext || null, flow: d.flow, manual: !!d.manual, note: d.note || "", steps: d.steps || [], rom: await romState(k), parts: parts(k),
      conn: { server: c.server || "", slot: c.slot || "", pw: c.pw || "", patch: exists(c.patch) ? path.basename(c.patch) : "" }, prep: d.prepLabel || null, iso: d.prep ? await isoOf(k) : null, pickIso: !!d.prep,
      pack: { note: d.pack.note || "", variants: p ? p.variants : [], variant: variantOf(k) }, busy: busy === k,
      links: [["Tracker-Paket", d.pack.home]].concat(w ? [["Spielwelt", w.home]] : [], d.tool ? [[TOOLS[d.tool].name, TOOLS[d.tool].home]] : []) };
  }
  return out;
}
const AP_TOOLS = { launcher: [], options: ["Options Creator"], generate: ["Generate"] };
function init(h) {
  H = h; const on = (n, f) => ipcMain.handle(n, (_, ...a) => f(...a));
  on("ap-info", info);
  on("ap-setup", (key, all) => { def(key); return exclusive(key, () => setup(key, !!all)); });
  on("ap-conn", async (key, o) => {
    def(key); const c = conn(key); o = o && typeof o === "object" ? o : {};
    if (typeof o.server === "string") { const s = parseServer(o.server); c.server = s.server || o.server.trim().slice(0, 200); if (s.slot) c.slot = s.slot; if (s.pw) c.pw = s.pw; }
    if (typeof o.slot === "string") c.slot = o.slot.trim().slice(0, 64); if (typeof o.pw === "string") c.pw = o.pw.slice(0, 200); await H.save(); return { server: c.server, slot: c.slot, pw: c.pw };
  });
  on("ap-variant", async (key, v) => { def(key); A().variant[key] = String(v).slice(0, 200); await H.save(); });
  on("ap-patch", async key => {
    const d = def(key); let dp; try { dp = app.getPath("downloads"); } catch (e) {}
    const r = await dialog.showOpenDialog(H.win(), { properties: ["openFile"], title: "Patch-Datei wählen (" + d.ext + ")", defaultPath: dp, filters: [{ name: "Archipelago-Patch", extensions: [d.ext.slice(1)] }, { name: "Alle Dateien", extensions: ["*"] }] });
    return r.canceled ? false : setPatch(key, r.filePaths[0]);
  });
  on("ap-iso", async key => { const c = conn(def(key) && key); const r = await dialog.showOpenDialog(H.win(), { properties: ["openFile"], title: "Fertige Archipelago-ISO wählen", defaultPath: isoDir(key), filters: [{ name: "GameCube/Wii", extensions: ["iso", "gcm", "rvz"] }] }); if (r.canceled) return false; c.iso = r.filePaths[0]; await H.save(); return true; });
  on("ap-world", async key => { const w = def(key).world; if (!w) throw new Error("Diese Welt ist in Archipelago enthalten."); if (!apDir()) throw new Error("Archipelago ist noch nicht installiert.");
    const r = await dialog.showOpenDialog(H.win(), { properties: ["openFile"], title: "Andere Fassung der Spielwelt wählen (.apworld)", filters: [{ name: "Archipelago-Welt", extensions: ["apworld"] }] }); if (r.canceled) return false;
    await putWorld(w, r.filePaths[0], w.file, "eigene Datei"); return true; });
  on("ap-prep", key => { def(key); return exclusive(key, () => prep(key)); });
  on("ap-start", key => { def(key); return exclusive(key, () => start(key)); });
  on("ap-track", key => { H.reload(); return track(key); });
  on("ap-tool", async n => { if (!Object.prototype.hasOwnProperty.call(AP_TOOLS, n)) return; if (!apDir()) throw new Error("Archipelago ist noch nicht installiert."); await client(AP_TOOLS[n]); return true; });
  on("ap-folder", async (what, key) => { const d = what === "players" ? apDir() && path.join(apDir(), "Players") : what === "output" ? apDir() && path.join(apDir(), "output") : key ? gameDir(def(key) && key) : ROOT(); if (!d) throw new Error("Archipelago ist noch nicht installiert."); await fsp.mkdir(d, { recursive: true }); return shell.openPath(d); });
}
// Für multi.js. inWorld(id, fn) führt fn mit den Daten dieser Multiworld aus.
const MW = { inWorld: (id, fn) => WORLD.run(id, fn), worldDir, exclusive, apDir, def, DEFS, titleOf, romState, romError, romCheck, parts, setup, writeHost, start, prep, isoOf, isoDir, track, savesDir, linkSaves, yv, send,
  running: (key, id) => !!RUN[key] && RUN[key].world === id && alive(RUN[key].client), busy: () => busy };
module.exports = { init, POP, MW, download, _test: { yamlGroup, parseServer, netloc, trackerArgs, loose, manifest, romCheck, romState, parts, setPatch, workPatch, patchInfo, ghAsset, start, info, A } };
