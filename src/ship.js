// Ship of Harkinian (Ocarina of Time) und 2 Ship 2 Harkinian (Majora's Mask): Beim ersten Start brauchen beide eine
// .o2r-Datei mit den Spieldaten, die sie selbst aus einer N64-ROM erstellen. Von Hand heißt das: Datei-Dialog, die richtige
// ROM finden, und mit einer nicht unterstützten Version (falsche Region/Revision, falsches Format) klappt es nicht.
// Der Launcher sucht deshalb selbst eine unterstützte ROM aus der Bibliothek (per SHA-1 wie die Liste der Projekte) und
// übergibt sie beim Start als Argument. Beide Programme erstellen dann die .o2r ohne Datei-Dialog (Quellcode:
// OTRGlobals::RunExtract bzw. BenPort.cpp, Schritt ES_EXTRACT_ARGS).
"use strict";
const fs = require("fs"), fsp = fs.promises, path = require("path"), crypto = require("crypto");

// docs/supportedHashes.json der beiden Projekte (Stand Dezember 2026). Neuere Listen holt der Launcher bei Gelegenheit nach.
const HASHES = {
  soh: [["PAL 1.0", "328a1f1beba30ce5e178f031662019eb32c5f3b5"], ["PAL 1.1", "cfbb98d392e4a9d39da8285d10cbef3974c2f012"], ["PAL GC", "0227d7c0074f2d0ac935631990da8ec5914597b4"],
    ["PAL MQ", "f46239439f59a2a594ef83cf68ef65043b1bffe2"], ["PAL GC (Debug)", "cee6bc3c2a634b41728f2af8da54d9bf8cc14099"], ["PAL MQ (Debug)", "079b855b943d6ad8bd1eb026c0ed169ecbdac7da"],
    ["PAL MQ (Debug)", "50bebedad9e0f10746a52b07239e47fa6c284d03"], ["PAL MQ (Debug)", "cfecfdc58d650e71a200c81f033de4e6d617a9f6"], ["NTSC 1.0 (US)", "ad69c91157f6705e8ab06c79fe08aad47bb57ba7"],
    ["NTSC 1.1 (US)", "d3ecb253776cd847a5aa63d859d8c89a2f37b364"], ["NTSC 1.2 (US)", "41b3bdc48d98c48529219919015a1af22f5057c2"], ["NTSC 1.0 (JP)", "c892bbda3993e66bd0d56a10ecd30b1ee612210f"],
    ["NTSC 1.1 (JP)", "dbfc81f655187dc6fefd93fa6798face770d579d"], ["NTSC 1.2 (JP)", "fa5f5942b27480d60243c2d52c0e93e26b9e6b86"], ["NTSC GC (US)", "b82710ba2bd3b4c6ee8aa1a7e9acf787dfc72e9b"],
    ["NTSC MQ (US)", "8b5d13aac69bfbf989861cfdc50b1d840945fc1d"], ["NTSC GC (JP)", "0769c84615422d60f16925cd859593cdfa597f84"], ["NTSC GC (JP) (Collector's Edition)", "2ce2d1a9f0534c9cd9fa04ea5317b80da21e5e73"],
    ["NTSC MQ (JP)", "dd14e143c4275861fe93ea79d0c02e36ae8c6c2f"]],
  "2s2h": [["NTSC-U 1.0", "d6133ace5afaa0882cf214cf88daba39e266c078"], ["NTSC-U GC", "9743aa026e9269b339eb0e3044cd5830a440c1fd"]]
};
const LIST_URL = { soh: "https://raw.githubusercontent.com/HarbourMasters/Shipwright/develop/docs/supportedHashes.json", "2s2h": "https://raw.githubusercontent.com/HarbourMasters/2ship2harkinian/develop/docs/supportedHashes.json" };
const ARCHIVES = { soh: ["oot.o2r", "oot-mq.o2r"], sohkoop: ["oot.o2r", "oot-mq.o2r"], sohmasks: ["oot.o2r", "oot-mq.o2r"], "2s2h": ["mm.o2r"], "2s2hkoop": ["mm.o2r"] };
const NAME = { soh: "Ship of Harkinian", sohkoop: "Ship of Harkinian Koop", sohmasks: "Ship of Harkinian", "2s2h": "2 Ship 2 Harkinian", "2s2hkoop": "2 Ship 2 Harkinian Koop" };
const base = id => id === "2s2hkoop" ? "2s2h" : id === "sohkoop" || id === "sohmasks" ? "soh" : id; // gleiche ROM-Liste wie das normale Programm
const SIZES = new Set([32, 54, 64].map(n => n * 1024 * 1024));

function hashes(id, cfg) { const c = cfg && cfg.shipHashes && cfg.shipHashes[id]; return Array.isArray(c && c.list) && c.list.length ? c.list : HASHES[id]; }
// neuere Liste nachladen (höchstens einmal pro Woche, Fehler egal)
async function refreshList(id, cfg, save) {
  try {
    const c = (cfg.shipHashes = cfg.shipHashes || {})[id]; if (c && Date.now() - (c.at || 0) < 7 * 864e5) return;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
    const r = await fetch(LIST_URL[id], { signal: ac.signal }); clearTimeout(t); if (!r.ok) return;
    const j = await r.json(); const list = (Array.isArray(j) ? j : []).filter(x => x && /^[0-9a-f]{40}$/i.test(x.sha1)).map(x => [String(x.name || "?").slice(0, 60), x.sha1.toLowerCase()]);
    if (list.length) { cfg.shipHashes[id] = { at: Date.now(), list }; if (save) await save(); }
  } catch (e) {}
}
// ROM in die Big-Endian-Form (.z64) bringen, egal ob .z64, .v64 (16-Bit vertauscht) oder .n64 (32-Bit vertauscht)
function toZ64(b) {
  const m = b.readUInt32BE(0);
  if (m === 0x80371240) return b;
  const o = Buffer.from(b);
  if (m === 0x37804012) { for (let i = 0; i + 1 < o.length; i += 2) { const x = o[i]; o[i] = o[i + 1]; o[i + 1] = x; } return o; }
  if (m === 0x40123780) { for (let i = 0; i + 3 < o.length; i += 4) { const a = o[i], c = o[i + 1]; o[i] = o[i + 3]; o[i + 1] = o[i + 2]; o[i + 2] = c; o[i + 3] = a; } return o; }
  return null;
}
const CACHE = new Map();
async function check(p, list) {
  let st; try { st = await fsp.stat(p); } catch (e) { return { p, why: "Datei fehlt" }; }
  if (!st.isFile()) return { p, why: "keine Datei" };
  if (!SIZES.has(st.size)) return { p, why: "falsche Größe (" + Math.round(st.size / 1048576) + " MB), vermutlich keine echte N64-ROM" };
  const k = p + "|" + st.size + "|" + st.mtimeMs; let sha = CACHE.get(k);
  if (!sha) { const z = toZ64(await fsp.readFile(p)); if (!z) return { p, why: "unbekanntes ROM-Format" }; sha = crypto.createHash("sha1").update(z).digest("hex"); CACHE.set(k, sha); }
  const hit = list.find(x => x[1] === sha);
  return hit ? { p, ok: true, ver: hit[0], mq: /MQ/.test(hit[0]), sha } : { p, why: "Version wird nicht unterstützt", sha };
}
function haveArchive(id, dir) { return ARCHIVES[id].some(n => fs.existsSync(path.join(dir, n))); }
// Der Ordner „assets“ (über 20.000 kleine Dateien, eine Liste pro Spielversion) wird nur gebraucht, um die .o2r zu erstellen. Ihn mit zu entpacken dauert
// unter Windows Minuten. Den Ordner selbst muss es geben, sonst beendet sich das Spiel (OTRGlobals::RunExtract), darum bleibt assets/config.yml immer dabei.
const LISTS = ["ntsc_*", "pal_*"];
const big = p => { try { return fs.statSync(p).size >= 1024 * 1024; } catch (e) { return false; } };
// Schalter für 7-Zip: Listen weglassen, wenn die .o2r zur Version „data“ schon da ist oder gleich vom normalen Programm übernommen wird
function skipData(id, dir, paths, data) {
  if (!data || !ARCHIVES[id]) return [];
  const ver = x => String(x && x.version || "").replace(/^v/i, "").split(" ")[0], n = paths[base(id)];
  const own = ver(paths[id]) === data && ARCHIVES[id].some(f => big(path.join(dir, f))), from = n && ver(n) === data && ARCHIVES[id].some(f => big(path.join(path.dirname(n.exe), f)));
  return own || from ? LISTS.map(l => "-x!assets/" + l) : [];
}
// Fehlen .o2r und Listen (z. B. .o2r von Hand gelöscht), muss das Programm mit den Listen neu entpackt werden
function dataGone(id, dir) {
  if (base(id) !== "soh" || ARCHIVES[id].some(f => big(path.join(dir, f)))) return false;
  try { return fs.existsSync(path.join(dir, "assets", "config.yml")) && !fs.readdirSync(path.join(dir, "assets")).some(n => /^(ntsc|pal)_/.test(n)); } catch (e) { return false; }
}
// abgebrochene Erstellung: winzige .o2r beiseitelegen (nicht löschen), damit sie neu erstellt wird
function brokenAway(id, dir) {
  for (const n of ARCHIVES[id]) { const f = path.join(dir, n); try { const st = fs.statSync(f); if (st.isFile() && st.size < 1024 * 1024) fs.renameSync(f, f + ".unvollstaendig-" + Date.now()); } catch (e) {} }
}

// Vor dem Start: Liefert zusätzliche Argumente (ROM-Pfade) und einen Hinweis für den Launcher.
// cands: alle Dateien des Spiels aus der Bibliothek (Pfade).
async function prepare(id, exe, cands, cfg, save) {
  const dir = path.dirname(exe), out = { args: [], info: null, warn: null, extracting: false };
  if (!ARCHIVES[id]) return out; brokenAway(id, dir); if (haveArchive(id, dir)) return out;
  await refreshList(base(id), cfg, save);
  const list = hashes(base(id), cfg), seen = new Set(), res = [];
  for (const p of cands) { if (!p || seen.has(p.toLowerCase())) continue; seen.add(p.toLowerCase()); res.push(await check(p, list)); }
  const good = res.filter(r => r.ok), pick = [];
  const v = good.find(r => !r.mq), mq = good.find(r => r.mq); if (v) pick.push(v); if (mq && base(id) === "soh") pick.push(mq);
  if (pick.length) {
    // Am sichersten ist eine echte .z64 (Big Endian). Viele ROMs sind byte-vertauscht (.v64/.n64, oft trotzdem „.z64“ genannt),
    // dann legt der Launcher für die Erstellung eine richtige .z64-Kopie in den Programmordner und löscht sie danach wieder.
    out.tmp = [];
    for (const r of pick) {
      let p = r.p, big = false; try { const fh = await fsp.open(p, "r"), hb = Buffer.alloc(4); await fh.read(hb, 0, 4, 0); await fh.close(); big = hb.readUInt32BE(0) === 0x80371240; } catch (e) {}
      if (!big || !/\.z64$/i.test(p)) { const q = path.join(dir, "Boat2Frendian-ROM-" + (r.mq ? "mq" : "1") + ".z64"); try { await fsp.writeFile(q, toZ64(await fsp.readFile(p))); out.tmp.push(q); p = q; } catch (e) { continue; } }
      out.args.push(p);
    }
    out.extracting = true;
    out.info = NAME[id] + " erstellt jetzt einmalig seine Spieldaten aus deiner ROM (" + pick.map(r => r.ver).join(" und ") + "). Das dauert ein bis zwei Minuten." + (base(id) === "soh" ? " Wenn danach „Run SoH?“ kommt, auf „Yes“ klicken." : " Danach startet das Spiel von selbst.");
    return out;
  }
  const n64 = base(id) === "soh" ? "Ocarina of Time" : "Majora’s Mask", vers = list.map(x => x[0]).filter((x, i, a) => a.indexOf(x) === i && !/Debug/.test(x)).join(", ");
  if (!res.length) out.warn = NAME[id] + " braucht beim ersten Start eine N64-ROM von " + n64 + " (.z64, .n64 oder .v64). Leg sie in den Einsortier-Ordner, dann erstellt der Launcher die Spieldaten automatisch. Unterstützte Versionen: " + vers + ".";
  else out.warn = "Keine deiner " + n64 + "-Dateien passt für " + NAME[id] + ": " + res.map(r => path.basename(r.p) + " (" + r.why + ")").join(", ") + ". Unterstützt werden nur diese N64-Versionen: " + vers + ". Ohne passende ROM kann " + NAME[id] + " seine Spieldaten (.o2r) nicht erstellen.";
  return out;
}
async function cleanup(out) { for (const q of (out && out.tmp) || []) { try { await fsp.unlink(q); } catch (e) {} } }

module.exports = { prepare, cleanup, haveArchive, skipData, dataGone, toZ64, check, hashes, HASHES, ARCHIVES };
