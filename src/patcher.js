// Fan-Übersetzungen: wendet eine Patch-Datei (.xdelta), die der Benutzer selbst hat, auf seine eigene Spieldatei an.
// Der Launcher bringt weder Patch noch Spiel mit. Die Original-Spieldatei bleibt unverändert, es entsteht eine zweite Datei.
// Patch-Dateien liegen in Spiele\<Spiel>\Patch.
const path = require("path"), fs = require("fs"), fsp = fs.promises, { execFile } = require("child_process");
const DIRS = require("./dirs.js"), ROMID = require("./romid.js"), VCD = require("./vcdiff.js");

// main: der Übersetzungs-Patch, fix: gleicht vorher eine verbreitete fehlerhafte Kopie des Spiels an.
// name/fix prüfen Dateiname und die im Patch gespeicherten Dateinamen, dl: so heißt der Download von der Projektseite.
const PATCHES = {
  "Tingle’s Balloon Trip of Love": {
    lang: "Englisch", page: "https://tingletranslation.blogspot.com/", out: "Tingle’s Balloon Trip of Love (Englisch).nds",
    main: /tlbt|balloon.?trip/i, fix: /crc.?fix/i, dl: /^tlbt[^\\/]*\.(zip|7z|rar|xdelta)$/i
  }
};
const ARCH = /\.(zip|7z|rar)$/i;
const folderName = t => String(t).replace(/[<>:"/\\|?*\u0000-\u001F]/g, " -").replace(/\s+/g, " ").replace(/[ .]+$/, "").trim().slice(0, 80);
const gameDir = t => path.join(DIRS.get("roms"), folderName(t));
const patchDir = t => path.join(gameDir(t), "Patch");

// → { title, kind: "main"|"fix" } oder null
function patchOf(file) {
  if (!/\.xdelta$/i.test(file)) return null;
  let head; try { const fd = fs.openSync(file, "r"); try { const b = Buffer.alloc(1024); head = b.slice(0, fs.readSync(fd, b, 0, 1024, 0)); } finally { fs.closeSync(fd); } } catch (e) { return null; }
  if (!VCD.isPatch(head)) return null;
  const name = path.basename(file), inner = head.toString("latin1");
  for (const t of Object.keys(PATCHES)) { const p = PATCHES[t];
    if (!p.main.test(name) && !p.main.test(inner)) continue;
    return { title: t, kind: p.fix.test(name) ? "fix" : "main" }; }
  return null;
}
function find(title) {
  const out = { main: null, fix: null }, d = patchDir(title); let L = []; try { L = fs.readdirSync(d); } catch (e) {}
  // höchste Versionsnummer im Namen zuerst
  L.sort((a, b) => b.localeCompare(a, "de", { numeric: true })).forEach(n => { const p = patchOf(path.join(d, n)); if (p && p.title === title && !out[p.kind]) out[p.kind] = path.join(d, n); });
  return out;
}
async function walk(dir, depth) { const out = []; for (const f of await fsp.readdir(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) { if (depth > 0) out.push(...await walk(p, depth - 1)); } else if (f.isFile()) out.push(p); } return out; }

// Patch-Datei oder Archiv mit Patch-Dateien in den Patch-Ordner kopieren (das Original bleibt liegen). → Anzahl der Patches
async function add(title, file, sevenZip) {
  const dir = patchDir(title); let files = [file], tmp = null, n = 0;
  await fsp.mkdir(dir, { recursive: true });
  try {
    if (ARCH.test(file)) {
      tmp = path.join(dir, ".entpacken-" + process.pid + "-" + Date.now());
      await new Promise((ok, no) => execFile(sevenZip(), ["x", "-y", "-o" + tmp, file, "*.xdelta", "-r"], e => e ? no(new Error("Das Archiv ließ sich nicht entpacken.")) : ok()));
      files = fs.existsSync(tmp) ? await walk(tmp, 4) : [];
    }
    for (const f of files) { const p = patchOf(f); if (!p || p.title !== title) continue;
      const to = path.join(dir, path.basename(f)); if (path.resolve(f).toLowerCase() !== path.resolve(to).toLowerCase()) await fsp.copyFile(f, to); n++; }
  } finally { if (tmp) await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
  return n;
}
// Liegt der Download von der Projektseite noch im Download-Ordner, von dort übernehmen
async function fromDownloads(title, downloads, sevenZip) {
  const p = PATCHES[title]; let L; try { L = await fsp.readdir(downloads); } catch (e) { return 0; }
  for (const n of L.filter(x => p.dl.test(x))) { try { const k = await add(title, path.join(downloads, n), sevenZip); if (k) return k; } catch (e) { console.warn("Patch aus Downloads:", e.message); } }
  return 0;
}

// Übersetzte Datei erstellen → Pfad der neuen Datei
async function run(title, rom, onPct) {
  const P = PATCHES[title], f = find(title); if (!P) throw new Error("Für dieses Spiel gibt es keine Übersetzung.");
  if (!f.main) throw new Error("Es fehlt noch die Patch-Datei.");
  if (!rom || !fs.existsSync(rom)) throw new Error("Es fehlt noch deine Spieldatei.");
  if (ROMID.identify(rom).trans) throw new Error("Diese Spieldatei ist schon übersetzt.");
  const dir = gameDir(title), id = process.pid + "-" + Date.now(), t1 = path.join(dir, ".patch-" + id + ".tmp"), t2 = path.join(dir, ".patch-" + id + "-fix.tmp");
  await fsp.mkdir(dir, { recursive: true });
  const pct = (a, b) => x => onPct && onPct(Math.round(a + (b - a) * x / 100));
  try {
    const main = await fsp.readFile(f.main);
    try { await VCD.apply(main, rom, t1, pct(0, 95)); }
    catch (e) {
      if (e.code !== "source") throw e;
      // Passt nicht direkt: vielleicht die bekannte fehlerhafte Kopie. Dann erst den Korrektur-Patch anwenden.
      const no = new Error("Der Patch passt nicht zu dieser Spieldatei. Er braucht eine unveränderte japanische Version." + (f.fix ? "" : " Falls im Patch-Archiv eine Datei „CRC Fix.xdelta“ liegt, füge sie auch hinzu."));
      if (!f.fix) throw no;
      try { await VCD.apply(await fsp.readFile(f.fix), rom, t2, pct(0, 50)); await VCD.apply(main, t2, t1, pct(50, 95)); } catch (x) { throw x.code === "source" ? no : x; }
    }
    const old = path.join(dir, P.out); let dst = old;
    if (fs.existsSync(old) && !ROMID.identify(old).trans) { let i = 2; do dst = old.replace(/\.nds$/, " (" + i++ + ").nds"); while (fs.existsSync(dst)); }
    await fsp.rename(t1, dst); if (onPct) onPct(100); return dst;
  } finally { await fsp.rm(t1, { force: true }).catch(() => {}); await fsp.rm(t2, { force: true }).catch(() => {}); }
}

module.exports = { PATCHES, patchOf, patchDir, find, add, fromDownloads, run };
