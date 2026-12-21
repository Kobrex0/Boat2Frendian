// ROMs automatisch einsortieren:
//  - Einsortier-Ordner (Standard: Dokumente\Zelda Launcher\» ROMs hier reinlegen «) -> Spiele\<Spiel>\
//  - lose oder falsch einsortierte Dateien im Spiele-Ordner -> Spiele\<Spiel>\
//  - .zip/.7z/.rar im Einsortier-Ordner werden entpackt, das Archiv kommt danach nach "Entpackt (kann gelöscht werden)"
//  - Nicht erkannte Dateien aus dem Einsortier-Ordner -> "Nicht erkannt"; doppelte (gleiche Größe) -> "Doppelt"
// Es wird nie etwas gelöscht.
const path = require("path"), fs = require("fs"), fsp = fs.promises, { execFile } = require("child_process");
const ROMID = require("./romid.js");
const DIRS = require("./dirs.js");

const norm = s => s.toLowerCase().replace(/[’'_.\-]/g, " ").replace(/\s+/g, " ");
function folderName(title) { return String(title).replace(/[<>:"/\\|?*\u0000-\u001F]/g, " -").replace(/\s+/g, " ").replace(/[ .]+$/, "").trim().slice(0, 80) || "Spiel"; }
const SUB = { unknown: "Nicht erkannt", dup: "Doppelt", done: "Entpackt (kann gelöscht werden)", tmp: ".entpacken" };
const ARCH = new Set([".zip", ".7z", ".rar"]);
const SIDE = /^\.(sav|srm|ss\d|ml\d+|cht)$/i; // Begleitdateien, die mit der Spieldatei umziehen

// Welche Spiele (Schlüssel "Titel#Slot") passen zu einer Datei? Erst am Inhalt, dann am Dateinamen.
function matchKeys(p, games) {
  const ext = path.extname(p).toLowerCase(), out = [];
  const id = ROMID.identify(p);
  if (id.title) { const g = games.find(x => x.t === id.title); if (g && g.ext.includes(ext)) return [g.t + "#" + (id.slot || 0)]; }
  const n = norm(path.basename(p));
  games.forEach(g => g.slots.forEach((sl, i) => {
    if (g.ext.includes(ext) && (sl.kw || g.kw || []).some(k => n.includes(k)) && !(g.no || []).some(k => n.includes(" " + k + " ") || n.endsWith(" " + k) || n.includes(k + " ("))) out.push(g.t + "#" + i);
  }));
  return out;
}
function gameOf(p, games) { const k = matchKeys(p, games); const titles = [...new Set(k.map(x => x.split("#")[0]))]; return titles.length === 1 ? titles[0] : null; }

async function list(dir, depth, skip) {
  const out = []; let L; try { L = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const f of L) { const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (depth > 0 && !(skip && skip.has(f.name))) out.push(...await list(p, depth - 1, null)); }
    else if (f.isFile()) out.push(p); }
  return out;
}
const sizes = new Map(); // Datei wird evtl. noch kopiert: erst verschieben, wenn die Größe stabil ist
async function stable(p, strict) {
  let st; try { st = await fsp.stat(p); } catch (e) { return false; }
  const prev = sizes.get(p); sizes.set(p, st.size);
  if (strict) return prev === st.size && Date.now() - st.mtimeMs > 4000; // Archive: zweimal gleiche Größe gesehen
  return Date.now() - st.mtimeMs > 4000 && (prev === undefined ? Date.now() - st.mtimeMs > 15000 : prev === st.size);
}
async function free(dst) { let t = dst, i = 2; while (fs.existsSync(t)) t = dst.replace(/(\.[^.\\/]+)?$/, " (" + i++ + ")$1"); return t; }
async function mv(src, dst) { await fsp.mkdir(path.dirname(dst), { recursive: true }); try { await fsp.rename(src, dst); } catch (e) { if (e.code === "EXDEV") { await fsp.copyFile(src, dst); await fsp.unlink(src); } else throw e; } }

// -> { moved: [{from,to,title}], unknown: n, dup: n, extracted: n }
async function sortAll({ games, sevenZip, onMove }) {
  const inbox = DIRS.get("inbox"), roms = DIRS.get("roms"), exts = new Set(games.flatMap(g => g.ext || []));
  const res = { moved: [], unknown: 0, dup: 0, extracted: 0, pending: 0 };
  await fsp.mkdir(inbox, { recursive: true }); await fsp.mkdir(roms, { recursive: true });
  // Spiele-Ordner pro Spiel anlegen
  for (const g of games) await fsp.mkdir(path.join(roms, folderName(g.t)), { recursive: true }).catch(() => {});

  async function place(p, fromInbox) {
    const ext = path.extname(p).toLowerCase(); if (!exts.has(ext)) return false;
    const t = gameOf(p, games); if (!t) return false;
    const dir = path.join(roms, folderName(t));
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

  // 1) Einsortier-Ordner (inkl. Unterordner, außer unseren eigenen)
  const skip = new Set([SUB.unknown, SUB.dup, SUB.done, SUB.tmp]);
  for (const p of await list(inbox, 4, skip)) {
    const ext = path.extname(p).toLowerCase();
    if (ARCH.has(ext) && sevenZip) {
      if (!(await stable(p, true))) { res.pending++; continue; }
      const tmp = path.join(inbox, SUB.tmp, path.basename(p) + "-" + Date.now());
      try { await new Promise((ok, no) => execFile(sevenZip, ["x", "-y", "-o" + tmp, p], err => err ? no(err) : ok())); } catch (e) { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); await mv(p, await free(path.join(inbox, SUB.unknown, path.basename(p)))); res.unknown++; continue; }
      let any = false; for (const q of await list(tmp, 5)) { sizes.set(q, (await fsp.stat(q)).size); if (await placeNow(q)) any = true; }
      // Reste aus dem Archiv (z. B. Textdateien) bleiben nicht liegen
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
    let dst = path.join(roms, folderName(t), path.basename(q));
    if (fs.existsSync(dst)) { const a = await fsp.stat(q), b = await fsp.stat(dst); if (a.size === b.size) { res.dup++; return true; } dst = await free(dst); }
    await mv(q, dst); res.moved.push({ from: q, to: dst, title: t }); if (onMove) onMove(q, dst); return true; }

  // leere Unterordner im Einsortier-Ordner aufräumen
  (async function prune(d, top) { let L; try { L = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { return; }
    for (const f of L) if (f.isDirectory() && !(top && skip.has(f.name))) await prune(path.join(d, f.name), false);
    if (!top) { try { if (!(await fsp.readdir(d)).length) await fsp.rmdir(d); } catch (e) {} } })(inbox, true);
  // 2) Spiele-Ordner: lose oder falsch einsortierte Dateien an ihren Platz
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
  if (!want) { const c = cands.find(x => fs.existsSync(x.p)); return c ? { p: c.p, ok: true } : null; }
  let best = null, bs = 1e9;
  cands.forEach(c => {
    if (!fs.existsSync(c.p)) return;
    let s = 0;
    if (want.reg) s += c.reg ? (want.reg.includes(c.reg) ? 0 : 100) : 10;
    if (want.disc) { const id = ROMID.discId(c.p); s += id ? (want.disc.test(id) ? 0 : 1000) : 50; }
    if (want.ext) s += want.ext.includes(path.extname(c.p).toLowerCase()) ? 0 : 1000;
    if (want.noRev && /\b(rev|v1\.[1-9])\b/i.test(path.basename(c.p))) s += 5;
    if (s < bs) { bs = s; best = c; }
  });
  return best ? { p: best.p, ok: bs < 100 } : null;
}

module.exports = { sortAll, matchKeys, pickFor, folderName, SUB };
