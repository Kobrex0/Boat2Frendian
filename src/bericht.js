// Fehlerbericht: ein Text zum Weitergeben, wenn etwas nicht geht. Entsteht nur auf Knopfdruck und wird nirgendwohin gesendet.
// Die letzten Meldungen stehen nur im Arbeitsspeicher, es gibt keine Protokolldateien (Kai). Namen, Ordner, Raum-Codes und Zugangsdaten werden entfernt.
"use strict";
const os = require("os"), path = require("path"), fsp = require("fs").promises, util = require("util");
const DIRS = require("./dirs.js");
const RING = [], MAX = 250; let H = null;
const zeit = t => new Date(t).toLocaleTimeString("de-DE", { hour12: false });
function note(s, w) { const t = String(s).replace(/\s+$/, "").slice(0, 1500), l = RING[RING.length - 1]; if (!t) return; if (l && l.s === t && l.w === w) { l.n++; l.t = Date.now(); return; } RING.push({ t: Date.now(), s: t, w: w || "", n: 1 }); if (RING.length > MAX) RING.shift(); }
// so früh wie möglich aufrufen: ab dann wird alles gemerkt, was der Launcher meldet
function hook() {
  for (const [k, w] of [["log", ""], ["warn", "Warnung"], ["error", "Fehler"]]) { const f = console[k]; console[k] = (...a) => { try { note(a.map(x => typeof x === "string" ? x : x instanceof Error ? x.stack || x.message : util.inspect(x, { depth: 2 })).join(" "), w); } catch (e) {} f.apply(console, a); }; }
  process.on("uncaughtExceptionMonitor", e => note("Absturz: " + (e && e.stack || e), "Fehler"));
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// dirs: [[Ordner, Name]], names: Wörter, die nicht hineindürfen (Benutzer, PC, Spielername)
function clean(text, dirs, names) {
  let s = String(text);
  // Ordner des Launchers heißen beim Namen, alle anderen Pfade verschwinden ganz (bis zum Zeilenende, wenn kein Anführungszeichen das Ende zeigt)
  for (const [d, n] of dirs.filter(x => x[0] && x[0].length > 3).sort((a, b) => b[0].length - a[0].length)) for (const v of [...new Set([d.replace(/\\/g, "\\\\"), d, d.replace(/\\/g, "/"), encodeURI(d.replace(/\\/g, "/"))])]) s = s.replace(new RegExp("(file:/{2,3})?" + esc(v) + "(?=$|[\\\\/\\s\"'`,;:)>])", "gi"), "<" + n + ">");
  s = s.replace(/(Archipelago|Rennen|Koop|Multiworld)([\\/]+)[^\\/\n"'<>|]+/g, "$1$2<…>");
  s = s.replace(/\b(https?|wss?|turns?|stun):(\/\/)?([^\s"'<>()]+)/gi, (_, p, q, r) => { const h = r.split(/[/?#]/)[0].split("@").pop().replace(/:\d+$/, ""); return p + ":" + (q || "") + h + (/[/?#]/.test(r) ? "/…" : ""); });
  s = s.replace(/[^\s@"'<>()\\/:;,=]+@[^\s@"'<>()\\/:;,=]+\.[a-z]{2,}/gi, "<E-Mail>");
  s = s.replace(/(?:file:\/{2,3})?(?<![A-Za-z])[A-Za-z]:[\\/][^"'`<>|\n]*/g, "<Pfad>").replace(/\\\\[^\s\\][^"'`<>|\n]*/g, "<Pfad>").replace(/(^|[\s"'`(=:])\/(?:home|Users|root|mnt|media|tmp|var|opt)\/[^"'`<>|\n:)]*/g, "$1<Pfad>");
  s = s.replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, "<IP>").replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){3,7}[0-9a-f:]*[0-9a-f]\b/gi, "<IP>").replace(/(?<![\w:])(?:[0-9a-f]{1,4}:)+:[0-9a-f:]*/gi, "<IP>");
  s = s.replace(/\b(password|passwort|credential|token|secret|username|user|code|room|raum)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi, "$1$2<…>").replace(/\b[A-Z0-9]{3}-[A-Z0-9]{3,4}\b/g, "<Code>").replace(/\b(?=[A-Za-z0-9+_-]*\d)[A-Za-z0-9+_-]{24,}={0,2}/g, "<…>");
  s = s.replace(/(empfange \S+ von )[^\n]*/g, "$1<Name>").replace(/("(?:name|nick|from)"\s*:\s*)"[^"]*"/gi, "$1<Name>"); // Mitspieler im Online-Raum
  for (const n of [...new Set(names.map(x => String(x || "").trim()))].filter(x => x.length > 2).sort((a, b) => b.length - a.length)) s = s.replace(new RegExp("(?<![\\p{L}\\p{N}])" + esc(n) + "(?![\\p{L}\\p{N}])", "giu"), "<Name>");
  return s;
}
const gb = n => (n / 1073741824).toFixed(1) + " GB", ja = v => v ? "ja" : "nein";
async function frei(d) { for (let p = d, i = 0; i < 20; i++) { try { const s = await fsp.statfs(p); return gb(s.bavail * s.bsize); } catch (e) { const u = path.dirname(p); if (u === p) break; p = u; } } return "unbekannt"; }
// x: { title, checks: [[Name, Ergebnis]], names, pads } aus der Oberfläche
async function text(x) {
  x = x && typeof x === "object" ? x : {}; const c = H.cfg(), S = H.screens(), L = ["Boat2Frendian – Fehlerbericht", "Erstellt: " + new Date().toLocaleString("de-DE"), "Version: " + H.version + (H.second ? " (zweites Fenster)" : ""), ""];
  let gpu = ""; try { const G = await Promise.race([H.gpu(), new Promise(r => setTimeout(r, 3000))]); gpu = (G && G.gpuDevice || []).map(d => (d.deviceString || { 4318: "NVIDIA", 4098: "AMD", 32902: "Intel" }[d.vendorId] || "Hersteller " + d.vendorId) + (d.driverVersion ? ", Treiber " + d.driverVersion : "")).join(" · "); } catch (e) {}
  L.push("== PC ==", "System: " + (os.version ? os.version() : os.type()) + " " + os.release(), "Prozessor: " + ((os.cpus()[0] || {}).model || "?").trim() + ", " + os.cpus().length + " Kerne", "Speicher: " + gb(os.totalmem()) + ", frei " + gb(os.freemem()), "Grafik: " + (gpu || "unbekannt"), "Bildschirme: " + S.map(s => s.size.width + "x" + s.size.height + " bei " + Math.round(s.scaleFactor * 100) + " %").join(", "),
    "Freier Platz: Spielstände " + await frei(DIRS.get("saves")) + ", Emulatoren " + await frei(DIRS.get("emus")), "Controller: " + ((Array.isArray(x.pads) ? x.pads : []).map(p => String(p).slice(0, 80)).join(" · ") || "keiner erkannt"), "");
  L.push("== Einstellungen ==", "Konsolen-Modus: " + ja(c.konsole !== false) + ", Streamen: " + ja(c.konStream), "Majora-Masken in Ocarina of Time: " + ja(c.ootMasks), "Eigene Ordner: " + (Object.keys(c.dirs || {}).filter(k => c.dirs[k]).join(", ") || "keine"), "Umzug der Spielstände offen: " + ja(c.umzug), "");
  L.push("== Emulatoren =="); const P = c.emuPaths || {}; Object.keys(P).forEach(k => L.push((H.EMU[k] ? H.EMU[k].name : k) + " " + P[k].version + (require("fs").existsSync(P[k].exe) ? "" : " (Programm fehlt)"))); if (!Object.keys(P).length) L.push("keine installiert"); L.push("");
  const g = H.games().find(y => y.t === x.title);
  if (g) { L.push("== Spiel: " + g.t + " ==", "Programm: " + (c.custom[g.t] ? "eigenes" : g.emu), "Spieldatei: " + g.slots.map((s, i) => { const f = c.files[g.t + "#" + i]; return (s.l ? s.l + " " : "") + (f ? path.extname(f) + (require("fs").existsSync(f) ? "" : " (fehlt)") : "keine"); }).join(", "));
    (Array.isArray(x.checks) ? x.checks : []).slice(0, 10).forEach(k => L.push("Prüfung " + String(k[0]).slice(0, 40) + ": " + String(k[1]).slice(0, 400))); L.push(""); }
  L.push("== Letzte Meldungen seit dem Öffnen des Launchers =="); RING.forEach(r => L.push(zeit(r.t) + " " + (r.w ? r.w + ": " : "") + r.s + (r.n > 1 ? " (" + r.n + "×)" : ""))); if (!RING.length) L.push("keine");
  let user = ""; try { user = os.userInfo().username; } catch (e) {}
  return clean(L.join("\n"), H.dirs(), [user, os.hostname(), path.basename(os.homedir())].concat(Array.isArray(x.names) ? x.names : [])) + "\n";
}
module.exports = { hook, note, init: h => { H = h; }, text, _test: { clean, RING } };
