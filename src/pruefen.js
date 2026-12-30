// „Alles prüfen“ auf der Spielseite: Spieldatei, Programm, Controller, Spielstände und Verbindung. Was der Launcher selbst richten kann, richtet er gleich.
// Ergebnis je Schritt: { s: "ok" | "fix" (war kaputt, ist gerichtet) | "warn" (Spielen geht trotzdem) | "bad", t: Text, a: Knopf für den Nutzer }
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises;
const DIRS = require("./dirs.js"), SHIP = require("./ship.js"), SORTER = require("./sorter.js"), SAVES = require("./saves.js");
let C = null;
const R = (s, t, a) => ({ s, t, a: a || "" }), base = p => path.basename(p);
const readable = async f => { let h; try { h = await fsp.open(f, "r"); const b = Buffer.alloc(16); return (await h.read(b, 0, 16, 0)).bytesRead === 16; } catch (e) { return false; } finally { if (h) await h.close().catch(() => {}); } };

async function datei(g) {
  const cfg = C.cfg(), own = cfg.custom[g.t], E = C.EMU[g.emu];
  if (E && E.noRom && !own) { // PC-Ports brauchen die Spieldatei nur, um einmal ihre Daten daraus zu bauen
    const e = cfg.emuPaths[g.emu], id = SHIP.HASHES[g.emu] ? g.emu : null; if (!id) return R("ok", "Dieses Spiel braucht keine Spieldatei.");
    if (e && SHIP.haveArchive(id, path.dirname(e.exe))) return R("ok", "Die Spieldaten sind fertig eingerichtet.");
    const L = () => [cfg.files[g.t + "#0"]].concat(((cfg.cands || {})[g.t + "#0"] || []).map(c => c.p)).filter((p, i, a) => p && a.indexOf(p) === i), good = async () => { let why = ""; for (const p of L()) { const r = await SHIP.check(p, SHIP.hashes(id, cfg)); if (r.ok) return [p, ""]; why = why || base(p) + ": " + r.why; } return [null, why]; };
    let [p, why] = await good(), neu = false; if (!p) { await C.scan(); [p, why] = await good(); neu = true; }
    return p ? R(neu ? "fix" : "ok", (neu ? "Spieldatei gefunden: " : "Passende Spieldatei ist da: ") + base(p) + ". Der erste Start richtet sie ein.") : R("bad", why ? "Die Spieldatei passt nicht. " + why + "." : "Keine Spieldatei gefunden.", "datei");
  }
  const keys = g.slots.map((_, i) => g.t + "#" + i), miss = () => keys.filter(k => !cfg.files[k] || !fs.existsSync(cfg.files[k]));
  const gone = keys.filter(k => cfg.files[k] && !fs.existsSync(cfg.files[k])), before = miss(); if (before.length) await C.scan(); // verschoben oder neu dazugekommen: neu suchen
  const now = miss(), have = keys.filter(k => !now.includes(k)), nm = k => (g.slots[keys.indexOf(k)] || {}).l || g.t;
  if (!have.length) return R("bad", gone.length ? "Die Spieldatei ist nicht mehr da: " + cfg.files[gone[0]] + ". Ist das Laufwerk angeschlossen?" : "Keine Spieldatei gefunden.", "datei");
  for (const k of have) if (!await readable(cfg.files[k])) return R("bad", "Diese Datei ist leer oder lässt sich nicht lesen: " + base(cfg.files[k]) + ".", "datei");
  const games = C.games(), odd = have.find(k => { try { return !SORTER.matchKeys(cfg.files[k], games).includes(k); } catch (e) { return false; } });
  if (odd) return R("warn", base(cfg.files[odd]) + " sieht nicht nach diesem Spiel aus.", "datei");
  const found = have.filter(k => before.includes(k)), rest = now.length ? " Es fehlt noch: " + now.map(nm).join(", ") + "." : "";
  return R(found.length ? "fix" : "ok", (found.length ? "Neu zugeordnet: " + found.map(k => base(cfg.files[k])).join(", ") : have.map(k => base(cfg.files[k])).join(", ")) + "." + rest);
}

async function programm(g) {
  const cfg = C.cfg(), own = cfg.custom[g.t]; if (own) return fs.existsSync(own) ? R("ok", "Eigenes Programm: " + base(own) + ".") : R("bad", "Dein eigenes Programm gibt es nicht mehr: " + own + ".", "programm");
  const E = C.EMU[g.emu]; if (!E) return R("bad", "Wähle zuerst ein Programm für dieses Spiel.", "programm");
  const e = cfg.emuPaths[g.emu], there = e && fs.existsSync(e.exe), ok = there && (await fsp.stat(e.exe)).size > 0 && !(SHIP.HASHES[g.emu] && SHIP.dataGone(g.emu, path.dirname(e.exe)));
  if (ok) return R("ok", E.name + " " + e.version + " ist bereit.");
  try { await C.install(g.emu); } catch (x) { return R("bad", E.name + " fehlt und ließ sich nicht installieren: " + String(x.message || x).replace(/\.$/, "") + "."); }
  return R("fix", E.name + (e ? " war beschädigt und ist neu installiert." : " ist jetzt installiert."));
}

// info: Controller, den die Oberfläche gerade sieht ({ kind, id }), sonst null
async function controller(g, info) {
  if (!info || !info.id) return R("warn", "Kein Controller erkannt. Drück eine Taste darauf und prüf nochmal. Mit der Tastatur geht es auch so.", "nochmal");
  const cfg = C.cfg(), name = String(info.id).replace(/\s*\(.*$/, "").trim() || "Controller", E = C.EMU[g.emu];
  if (cfg.custom[g.t] || !E) return R("ok", name + " ist verbunden.");
  if (g.emu === "cemu" && (info.kind === "ps" || info.kind === "nx")) return R("warn", name + " ist verbunden. Cemu bekommt die Tasten nur bei Xbox-Controllern vom Launcher, sonst stellst du sie in Cemu ein.");
  const done = !C.runs(g.emu) && C.pads(g.emu); return R("ok", name + " ist verbunden" + (done ? ", die Tasten sind in " + E.name + " eingetragen." : "."));
}

async function saves(g) {
  const cfg = C.cfg(), d = DIRS.get("saves"); if (cfg.umzug) return R("bad", "Die Spielstände ziehen noch um. Bitte starte den Launcher neu.");
  const neu = !fs.existsSync(d), f = path.join(d, ".b2f-test-" + process.pid);
  try { await fsp.mkdir(path.join(d, SAVES.folderName(g.t)), { recursive: true }); await fsp.writeFile(f, "x"); await fsp.rm(f, { force: true }); } catch (e) { return R("bad", "In den Saves-Ordner lässt sich nicht schreiben: " + d + ".", "ordner"); }
  let free = Infinity; try { const s = await fsp.statfs(d); free = s.bavail * s.bsize; } catch (e) {} if (free < 200 * 1048576) return R("warn", "Auf dem Laufwerk der Spielstände sind nur noch " + Math.round(free / 1048576) + " MB frei.");
  const S = C.sync; if (S.on()) { await S.run(g.t); const l = S.state().last || {}, q = (l.ask || []).find(a => a.title === g.t);
    if (q) return R("bad", "Von einem Spielstand gibt es zwei Fassungen (" + q.way + ", " + q.name + ").", "abgleich:" + q.key);
    if (l.err) return R("warn", l.err); const w = (l.wait || []).find(x => x.startsWith(g.t + " (")); if (w) return R("warn", "Abgleich: " + w + "."); }
  return R(neu ? "fix" : "ok", neu ? "Der Saves-Ordner fehlte und ist wieder da. War er auf einem anderen Laufwerk, schließ es an." : S.on() ? "Speichern geht, der Abgleich ist aktuell." : "Speichern geht.");
}

// rooms: [erreichbar, alle] der Raum-Server, prüft die Oberfläche
async function verbindung(g, rooms) {
  const url = process.env.ZL_PRUEF_URL || "https://github.com/", go = () => fetch(url, { method: "HEAD", signal: AbortSignal.timeout(7000) }).then(() => true, () => false);
  const net = await go() || await go(), [n, all] = Array.isArray(rooms) ? rooms : [0, 0];
  if (n > 0) return R("ok", net ? "Internet und Online-Räume sind erreichbar." : "Online-Räume sind erreichbar, GitHub (Emulatoren und Updates) gerade nicht.");
  if (net) return R("warn", "Internet geht, aber keiner der " + all + " Raum-Server antwortet. Online-Räume gehen gerade nicht, allein spielen schon.", "nochmal");
  return R("warn", "Kein Internet. Allein spielen geht trotzdem.", "nochmal");
}
const STEPS = { datei, programm, controller, saves, verbindung };
async function step(title, k, x) {
  const g = C.games().find(g => g.t === title); if (!g || !Object.prototype.hasOwnProperty.call(STEPS, k)) throw new Error("Unbekannte Prüfung.");
  try { return await STEPS[k](g, x); } catch (e) { console.error("Prüfen:", k, e); return R("bad", "Prüfung abgebrochen: " + (e.message || e)); }
}
module.exports = { init: o => { C = o; }, step };
