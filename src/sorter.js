// ROMs automatisch einsortieren:
//  - Einsortier-Ordner (Standard: Dokumente\Boat2Frendian\» ROMs hier reinlegen «) -> Spiele\<Spiel>\
//  - lose oder falsch einsortierte Dateien im Spiele-Ordner -> Spiele\<Spiel>\
//  - .zip/.7z/.rar im Einsortier-Ordner werden entpackt, das Archiv kommt danach nach "Entpackt (kann gelöscht werden)"
//  - Nicht erkannte Dateien aus dem Einsortier-Ordner -> "Nicht erkannt"; doppelte (gleiche Größe) -> "Doppelt"
// Es wird nie etwas gelöscht.
const path = require("path"), fs = require("fs"), fsp = fs.promises, { execFile } = require("child_process");
const ROMID = require("./romid.js");
const DIRS = require("./dirs.js");
const PATCHER = require("./patcher.js");

const norm = s => s.toLowerCase().replace(/[’'_.\-]/g, " ").replace(/\s+/g, " ");
function folderName(title) { return String(title).replace(/[<>:"/\\|?*\u0000-\u001F]/g, " -").replace(/\s+/g, " ").replace(/[ .]+$/, "").trim().slice(0, 80) || "Spiel"; }
const SUB = { unknown: "Nicht erkannt", dup: "Doppelt", done: "Entpackt (kann gelöscht werden)", tmp: ".entpacken" };
const ARCH = new Set([".zip", ".7z", ".rar"]);
const SIDE = /^\.(sav|srm|ss\d|ml\d+|cht)$/i; // Begleitdateien, die mit der Spieldatei umziehen

// Systemdateien und Downloads, die noch laufen: nicht anfassen
const IGNORE = /^(desktop\.ini|thumbs\.db|\.ds_store|liesmich\.txt)$|\.(crdownload|part|partial|opdownload|download|aria2|tmp)$/i;
// 7za kann kein .rar. Dafür nimmt der Launcher das tar, das bei Windows dabei ist.
function unpack(sevenZip, file, to) {
  const run = (exe, args, opt) => new Promise((ok, no) => execFile(exe, args, Object.assign({ maxBuffer: 64 * 1024 * 1024 }, opt), err => err ? no(err) : ok()));
  if (!/\.rar$/i.test(file)) return run(sevenZip, ["x", "-y", "-o" + to, file]);
  // tar.exe öffnet keine Pfade mit Zeichen außerhalb der Windows-Codepage (z. B. Japanisch): darum im Zielordner unter einfachem Namen
  fs.mkdirSync(to, { recursive: true }); const n = "boat2frendian.rar.tmp", t = path.join(to, n);
  try { fs.rmSync(t, { force: true }); fs.linkSync(file, t); } catch (e) { fs.copyFileSync(file, t); }
  return run(process.platform === "win32" || process.env.SystemRoot ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "bsdtar", ["-xf", n, "-C", "."], { cwd: to }).finally(() => fsp.rm(t, { force: true }).catch(() => {}));
}

// Welche Spiele (Schlüssel "Titel#Slot") passen zu einer Datei? Erst am Inhalt, dann am Dateinamen.
function matchKeys(p, games) {
  const ext = path.extname(p).toLowerCase(), out = [];
  const id = ROMID.identify(p); if (id.skip) return []; // Wii-U-Update oder DLC: kein eigenes Spiel
  if (id.title) { const g = games.find(x => x.t === id.title); if (g && g.ext.includes(ext)) return [g.t + "#" + (id.slot || 0)]; }
  const n = norm(path.basename(p));
  games.forEach(g => g.slots.forEach((sl, i) => {
    if (g.ext.includes(ext) && (sl.kw || g.kw || []).some(k => n.includes(k)) && !(g.no || []).some(k => n.includes(" " + k + " ") || n.endsWith(" " + k) || n.includes(k + " ("))) out.push(g.t + "#" + i);
  }));
  return out;
}
function gameOf(p, games) { if (/\.cia$/i.test(p)) { const x = ROMID.identify(p); if (x.skip) return x.of && games.some(g => g.t === x.of) ? x.of : null; } // 3DS-Update oder DLC: zu seinem Spiel
  if (/\.xdelta$/i.test(p)) { const x = PATCHER.patchOf(p); return x && games.some(g => g.t === x.title) ? x.title : null; }
  const k = matchKeys(p, games); const titles = [...new Set(k.map(x => x.split("#")[0]))]; return titles.length === 1 ? titles[0] : null; }

// Entpackte Wii-U-Spiele sind Ordner (code, content, meta). Sie ziehen immer als Ganzes um, nie Datei für Datei.
function isUnit(dir) { return fs.existsSync(path.join(dir, "code")) && fs.existsSync(path.join(dir, "meta", "meta.xml")); }
async function list(dir, depth, skip) {
  const out = []; let L; try { L = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const f of L) { const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (depth > 0 && !(skip && skip.has(f.name)) && !isUnit(p)) out.push(...await list(p, depth - 1, null)); }
    else if (f.isFile()) out.push(p); }
  return out;
}
// Alle Wii-U-Spielordner unterhalb von dir (ohne in sie hineinzugehen)
async function units(dir, depth, skip) {
  const out = []; let L; try { L = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const f of L) { if (!f.isDirectory() || (skip && skip.has(f.name))) continue; const p = path.join(dir, f.name);
    if (isUnit(p)) out.push(p); else if (depth > 0) out.push(...await units(p, depth - 1, null)); }
  return out;
}
const rpxOf = root => { try { return fs.readdirSync(path.join(root, "code")).filter(n => /\.rpx$/i.test(n)).map(n => path.join(root, "code", n)); } catch (e) { return []; } };
// Zu welchem Spiel gehört der Ordner? Updates und DLCs (Title-ID 0005000E/0005000C) gehören zu ihrem Spiel.
function unitGame(root, games) {
  const m = ROMID.wiiuMeta(root); if (!m) return null;
  const base = "00050000" + m.tid.slice(8), w = ROMID.WUP[base]; if (!w) return null;
  return games.some(g => g.t === w[0]) ? w[0] : null;
}
function treeInfo(d) { let size = 0, mt = 0; (function w(x) { let L; try { L = fs.readdirSync(x, { withFileTypes: true }); } catch (e) { return; }
  for (const f of L) { const p = path.join(x, f.name); if (f.isDirectory()) w(p); else { try { const st = fs.statSync(p); size += st.size; mt = Math.max(mt, st.mtimeMs); } catch (e) {} } } })(d); return { size, mt }; }
async function stableDir(d) {
  const { size, mt } = treeInfo(d), prev = sizes.get(d); sizes.set(d, size);
  return Date.now() - mt > 4000 && (prev === undefined ? Date.now() - mt > 15000 : prev === size);
}
const sizes = new Map(); // Datei wird evtl. noch kopiert: erst verschieben, wenn die Größe stabil ist
async function stable(p, strict) {
  let st; try { st = await fsp.stat(p); } catch (e) { return false; }
  const prev = sizes.get(p); sizes.set(p, st.size);
  if (strict) return prev === st.size && Date.now() - st.mtimeMs > 4000; // Archive: zweimal gleiche Größe gesehen
  return Date.now() - st.mtimeMs > 4000 && (prev === undefined ? Date.now() - st.mtimeMs > 15000 : prev === st.size);
}
async function free(dst) { let t = dst, i = 2; while (fs.existsSync(t)) t = dst.replace(/(\.[^.\\/]+)?$/, " (" + i++ + ")$1"); return t; }
async function mv(src, dst) { await fsp.mkdir(path.dirname(dst), { recursive: true }); try { await fsp.rename(src, dst); } catch (e) {
  if (e.code !== "EXDEV") throw e;
  if ((await fsp.stat(src)).isDirectory()) { await fsp.cp(src, dst, { recursive: true, errorOnExist: true }); await fsp.rm(src, { recursive: true, force: true }); }
  else { await fsp.copyFile(src, dst); await fsp.unlink(src); } } }

// -> { moved: [{from,to,title}], unknown: n, dup: n, extracted: n }
async function sortAll({ games, sevenZip, onMove }) {
  const inbox = DIRS.get("inbox"), roms = DIRS.get("roms"), exts = new Set(games.flatMap(g => g.ext || []).concat(".xdelta")); // .xdelta: Übersetzungs-Patch, kommt nach Patches\<Spiel>
  const dirOf = (p, t) => /\.xdelta$/i.test(p) ? PATCHER.patchDir(t) : path.join(roms, folderName(t));
  const res = { moved: [], unknown: 0, dup: 0, extracted: 0, pending: 0 };
  await fsp.mkdir(inbox, { recursive: true }); await fsp.mkdir(roms, { recursive: true });
  // Spiele-Ordner pro Spiel anlegen
  for (const g of games) await fsp.mkdir(path.join(roms, folderName(g.t)), { recursive: true }).catch(() => {});

  async function place(p, fromInbox) {
    const ext = path.extname(p).toLowerCase(); if (!exts.has(ext)) return false;
    const t = gameOf(p, games); if (!t) return false;
    const dir = dirOf(p, t);
    if (path.resolve(path.dirname(p)).toLowerCase() === path.resolve(dir).toLowerCase()) return true;
    if (!(await stable(p))) { res.pending++; return true; } // später nochmal
    let dst = path.join(dir, path.basename(p));
    if (fs.existsSync(dst)) {
      const a = await fsp.stat(p), b = await fsp.stat(dst);
      if (a.size === b.size) { if (fromInbox) { await mv(p, await free(path.join(inbox, SUB.dup, path.basename(p)))); res.dup++; } return true; }
      dst = await free(dst);
    }
    try { await mv(p, dst); } catch (e) { res.pending++; return true; } // gesperrt (läuft gerade?) -> später
    res.moved.push({ from: p, to: dst, title: t }); if (onMove) onMove(p, dst);
    // Begleitdateien (Spielstände, Savestates) mitnehmen
    const base = path.basename(p).replace(/\.[^.]+$/, ""), sd = path.dirname(p), nb = path.basename(dst).replace(/\.[^.]+$/, "");
    try { for (const n of await fsp.readdir(sd)) { if (!n.startsWith(base + ".")) continue; const e2 = n.slice(base.length); if (!SIDE.test(e2)) continue;
      const to = await free(path.join(dir, nb + e2)); await mv(path.join(sd, n), to); if (onMove) onMove(path.join(sd, n), to); } } catch (e) {}
    return true;
  }

  // Wii-U-Spielordner als Ganzes verschieben; die .rpx-Pfade in den Einstellungen ziehen mit
  async function placeUnit(root, fromInbox, wait) {
    const t = unitGame(root, games);
    if (!t) { if (!fromInbox) return false; if (wait && !(await stableDir(root))) { res.pending++; return true; }
      await mv(root, await free(path.join(inbox, SUB.unknown, path.basename(root)))).catch(() => {}); res.unknown++; return true; }
    const dir = path.join(roms, folderName(t));
    if (path.resolve(path.dirname(root)).toLowerCase() === path.resolve(dir).toLowerCase()) return true;
    if (wait && !(await stableDir(root))) { res.pending++; return true; }
    let dst = path.join(dir, path.basename(root));
    if (fs.existsSync(dst)) {
      if (treeInfo(dst).size === treeInfo(root).size) { if (fromInbox) { await mv(root, await free(path.join(inbox, SUB.dup, path.basename(root)))).catch(() => {}); res.dup++; } return true; }
      dst = await free(dst);
    }
    const before = rpxOf(root);
    try { await mv(root, dst); } catch (e) { res.pending++; return true; }
    res.moved.push({ from: root, to: dst, title: t });
    if (onMove) before.forEach(r => onMove(r, path.join(dst, "code", path.basename(r))));
    return true;
  }

  // 1) Einsortier-Ordner (inkl. Unterordner, außer unseren eigenen)
  const skip = new Set([SUB.unknown, SUB.dup, SUB.done, SUB.tmp]);
  for (const u of await units(inbox, 4, skip)) await placeUnit(u, true, true);
  for (const p of await list(inbox, 4, skip)) {
    const ext = path.extname(p).toLowerCase(); if (IGNORE.test(path.basename(p))) continue;
    if (ARCH.has(ext) && sevenZip) {
      if (!(await stable(p, true))) { res.pending++; continue; }
      const tmp = path.join(inbox, SUB.tmp, path.basename(p) + "-" + Date.now());
      try { await unpack(sevenZip, p, tmp); } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); await mv(p, await free(path.join(inbox, SUB.unknown, path.basename(p)))); res.unknown++; continue; }
      let any = false; for (const u of await units(tmp, 5)) { if (unitGame(u, games)) { await placeUnit(u, false, false); any = true; } }
      for (const q of await list(tmp, 5)) { sizes.set(q, (await fsp.stat(q)).size); if (await placeNow(q)) any = true; }
      // Reste aus dem Archiv (z. B. Textdateien) bleiben nicht liegen
      for (const u of await units(tmp, 5)) { await mv(u, await free(path.join(inbox, SUB.unknown, path.basename(u)))).catch(() => {}); res.unknown++; }
      const rest = await list(tmp, 5); for (const q of rest) if (exts.has(path.extname(q).toLowerCase())) { await mv(q, await free(path.join(inbox, SUB.unknown, path.basename(q)))); res.unknown++; }
      await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {});
      await mv(p, await free(path.join(inbox, any ? SUB.done : SUB.unknown, path.basename(p)))); if (any) res.extracted++; else res.unknown++;
      continue;
    }
    if (await place(p, true)) continue;
    if (SIDE.test(ext)) continue; // Spielstand ohne Spieldatei: liegen lassen
    if (!(await stable(p))) { res.pending++; continue; }
    await mv(p, await free(path.join(inbox, SUB.unknown, path.basename(p)))).catch(() => {}); res.unknown++;
  }
  async function placeNow(q) { const ext = path.extname(q).toLowerCase(); if (!exts.has(ext)) return false; const t = gameOf(q, games); if (!t) return false;
    let dst = path.join(dirOf(q, t), path.basename(q));
    if (fs.existsSync(dst)) { const a = await fsp.stat(q), b = await fsp.stat(dst); if (a.size === b.size) { res.dup++; return true; } dst = await free(dst); }
    await mv(q, dst); res.moved.push({ from: q, to: dst, title: t }); if (onMove) onMove(q, dst); return true; }

  // leere Unterordner im Einsortier-Ordner aufräumen
  (async function prune(d, top) { let L; try { L = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return; }
    for (const f of L) if (f.isDirectory() && !(top && skip.has(f.name))) await prune(path.join(d, f.name), false);
    if (!top) { try { if (!(await fsp.readdir(d)).length) await fsp.rmdir(d); } catch (e) {} } })(inbox, true);
  // 2) Spiele-Ordner: lose oder falsch einsortierte Dateien an ihren Platz
  for (const u of await units(roms, 5)) {
    const t = unitGame(u, games); if (!t) continue;
    const rel = path.relative(roms, u).split(path.sep); if (rel.length >= 2 && rel[0] === folderName(t)) continue;
    await placeUnit(u, false, true);
  }
  for (const p of await list(roms, 5)) {
    const rel = path.relative(roms, p).split(path.sep);
    const t = exts.has(path.extname(p).toLowerCase()) ? gameOf(p, games) : null; if (!t) continue;
    if (rel.length >= 2 && rel[0] === folderName(t)) continue;
    await place(p, false);
  }
  return res;
}

// Randomizer: aus allen Versionen eines Spiels die passende Datei aussuchen
// want: { reg: ["E"], disc: /^GZ2/, noRev: true }
function pickFor(cands, want) {
  if (!cands || !cands.length) return null;
  if (!want) { const c = cands.find(x => fs.existsSync(x.p)); return c ? { p: c.p, ok: true, reg: c.reg || null } : null; }
  let best = null, bs = 1e9;
  cands.forEach(c => {
    if (!fs.existsSync(c.p)) return;
    let s = 0;
    if (want.reg) s += c.reg ? (want.reg.includes(c.reg) ? 0 : 100) : 10;
    if (want.disc) { const id = ROMID.discId(c.p); s += id ? (want.disc.test(id) ? 0 : 1000) : 50; }
    if (want.ext) s += want.ext.includes(path.extname(c.p).toLowerCase()) ? 0 : 1000;
    if (want.wiiu) s += ROMID.wiiuTitleId(c.p) === want.wiiu ? 0 : 1000;
    if (want.noRev && /\b(rev|v1\.[1-9])\b/i.test(path.basename(c.p))) s += 5;
    if (s < bs) { bs = s; best = c; }
  });
  return best ? { p: best.p, ok: bs < 100, reg: best.reg || null } : null;
}

module.exports = { sortAll, unpack, matchKeys, pickFor, folderName, SUB, isUnit };
