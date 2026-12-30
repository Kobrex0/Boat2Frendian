// Quest-Helfer: Haupt- und Nebenquests mit Tipps in Stufen. Die Texte stehen in quests/<spiel>.txt, der Fortschritt in quests.json im Datenordner.
// Aufbau der Textdateien (eine Zeile je Angabe, # am Anfang = Kommentar):
//   == haupt | neben            ab hier Kapitel der Main-Quest bzw. Nebenquests
//   * id | Name | Gegend | Suchwörter | nötig | fertig     Beginn einer Quest. Die id nie ändern, der Fortschritt hängt daran
//   ? Spur                      leichter Anhaltspunkt, verrät weder Namen noch genauen Ort
//   - Tipp => genau {Stelle}    ein Schritt; Stelle (optional) = daran erkennt der Launcher, dass er geschafft ist
//   + Belohnung
//   @1 / @2 am Zeilenanfang     Zeile gilt nur in der ersten bzw. zweiten Fassung (z. B. Original und HD), siehe DATEI
// quests/<spiel>-notiz.txt (NOTIZ) = Personen mit Terminen, bisher nur das Bomber-Notizbuch:
//   * id | Name | Gegend | ids passender Nebenquests | getroffen      ? und + wie oben
//   - Tage | Uhrzeit | Ort | Tipp => genau {Stelle}     ein Termin, z. B. „1 2 | 22:00–5:00 | Milchbar | …“
// nötig, fertig, Stelle: „a b|c“ = (a und b) oder c. a = Item aus tracker-defs.js, a:3 = mindestens 3 Stück, @w17.7 = Stelle im Spielstand wie bei „merker“ (trackerread.js)
"use strict";
const fs = require("fs"), path = require("path"), { ipcMain } = require("electron"), T = require("./tracker-defs.js");
const DATEI = {
  "Majora’s Mask": ["mm", 1], "Majora’s Mask 3D": ["mm", 2], "Ocarina of Time": ["oot", 1], "Ocarina of Time 3D": ["oot", 2], "The Wind Waker": ["ww", 1], "The Wind Waker HD": ["ww", 2],
  "Twilight Princess": ["tp", 1], "Twilight Princess HD": ["tp", 2], "Skyward Sword": ["ss"], "The Minish Cap": ["tmc"], "Four Swords": ["fs"], "Four Swords Adventures": ["fsa"], "Phantom Hourglass": ["ph"], "Spirit Tracks": ["st"],
  "A Link to the Past": ["alttp"], "Link’s Awakening": ["ladx"], "Oracle of Seasons": ["oos"], "Oracle of Ages": ["ooa"], "A Link Between Worlds": ["albw"], "Tri Force Heroes": ["tfh"], "The Legend of Zelda": ["tloz"],
  "Zelda II: The Adventure of Link": ["z2"], "Breath of the Wild": ["botw"], "Freshly-Picked Tingle’s Rosy Rupeeland": ["rupeeland"], "Tingle’s Balloon Trip of Love": ["balloon"]
};
const NOTIZ = { "Majora’s Mask": ["mm-notiz", 1], "Majora’s Mask 3D": ["mm-notiz", 2] };
let H, LIST = {}, NLIST = {}, S = null, LIVE = ""; // H aus tracker.js: cfg(), save(), win(), file (quests.json), how(title, name, emu): wie mitgelesen wird oder null, jetzt(title, name, emu, ab): gespeicherter Stand oder null

// ---------- Texte ----------
function lies(text, fassung) {
  const L = []; let haupt = false, q = null;
  text.split(/\r?\n/).forEach((z, i) => {
    const f = /^@([12])\s*(.*)$/.exec(z); if (f) { if (+f[1] !== (fassung || 1)) return; z = f[2]; }
    if (!z.trim() || z[0] === "#") return; const r = z.slice(1).trim(), err = t => { throw new Error("Zeile " + (i + 1) + ": " + t); };
    if (z.startsWith("==")) { haupt = /haupt/.test(z); q = null; }
    else if (z[0] === "*") { const [id, n, o, k, nach, f] = r.split("|").length > 6 ? teilen(r) : r.split("|").map(x => x.trim()); if (!id || !n) err("id oder Name fehlt"); L.push(q = { id, n, o: o || "", k: k || "", nach: nach || "", f: f || "", haupt, spur: "", schritte: [], lohn: "" }); }
    else if (!q) err("gehört zu keiner Quest"); else if (z[0] === "?") q.spur = r; else if (z[0] === "+") q.lohn = r;
    else if (z[0] === "-") { const m = /^(.*?)\s*=>\s*(.*?)(?:\s*\{([^}]*)\})?$/.exec(r); if (!m) err("=> fehlt"); q.schritte.push({ t: m[1], l: m[2], f: m[3] || "" }); }
    else err("unbekannt");
  });
  return L;
}
// In „fertig“ darf selbst ein | vorkommen: alles ab dem sechsten Feld gehört dazu
function teilen(r) { const a = r.split("|"); return a.slice(0, 5).concat(a.slice(5).join("|")).map(x => x.trim()); }
function liste(name) { const d = DATEI[name]; if (!d) return null; return LIST[name] || (LIST[name] = lies(fs.readFileSync(path.join(__dirname, "quests", d[0] + ".txt"), "utf8"), d[1])); }

function liesNotiz(text, fassung) {
  const L = []; let p = null;
  text.split(/\r?\n/).forEach((z, i) => {
    const f = /^@([12])\s*(.*)$/.exec(z); if (f) { if (+f[1] !== fassung) return; z = f[2]; }
    if (!z.trim() || z[0] === "#") return; const r = z.slice(1).trim(), err = t => { throw new Error("Notizbuch, Zeile " + (i + 1) + ": " + t); };
    if (z[0] === "*") { const [id, n, o, q, ...g] = r.split("|").map(x => x.trim()); if (!id || !n) err("id oder Name fehlt"); L.push(p = { id: "n:" + id, n, o, quests: (q || "").split(/\s+/).filter(Boolean), f: g.join("|"), spur: "", termine: [], lohn: "" }); }
    else if (!p) err("gehört zu niemandem"); else if (z[0] === "?") p.spur = r; else if (z[0] === "+") p.lohn = r;
    else if (z[0] === "-") { const m = /^([123 ]+)\|([^|]+)\|([^|]+)\|(.*?)\s*=>\s*(.*?)(?:\s*\{([^}]*)\})?$/.exec(r); if (!m) err("Termin falsch"); p.termine.push({ tage: m[1].trim().split(/\s+/).map(Number), zeit: m[2].trim(), ort: m[3].trim(), t: m[4].trim(), l: m[5], f: m[6] || "" }); }
    else err("unbekannt");
  });
  return L;
}
function notiz(name) { const d = NOTIZ[name]; if (!d) return []; return NLIST[name] || (NLIST[name] = liesNotiz(fs.readFileSync(path.join(__dirname, "quests", d[0] + ".txt"), "utf8"), d[1])); }

// ---------- Erkennen ----------
const oder = e => e.split("|").map(a => a.trim().split(/\s+/).filter(Boolean)).filter(a => a.length);
function wahr(e, hat, zahl) { return !!e && oder(e).some(a => a.every(t => { if (t[0] === "@") return hat(t.slice(1)); const [id, n] = t.split(":"); return zahl(id) >= (+n || 1); })); }
const alle = q => [q.nach, q.f, ...q.schritte.map(s => s.f)].filter(Boolean);
// Stellen für die Leser in trackerread.js/trackerlive.js, mit „q“ davor, damit sie sich nicht mit den Fundorten der Karte mischen
const stellen = name => [...new Set([...(liste(name) || []).flatMap(alle), ...notiz(name).flatMap(p => [p.f, ...p.termine.map(t => t.f)])].flatMap(oder).flat().filter(t => t[0] === "@").map(t => t.slice(1)))].map(t => ["q" + t, t]);
const lesen = r => { const da = new Set(String(r.orte || "").split(" ").filter(x => x[0] === "q").map(x => x.slice(1))); return [t => da.has(t), id => Math.max((r.eq || {})[id] || 0, (r.min || {})[id] || 0)]; };
// Notizbuch: { id: { a: getroffen, s: erledigte Termine als Bits } }
function werteNotiz(N, r) { const [hat, zahl] = lesen(r), o = {}; N.forEach(p => { let s = 0; p.termine.forEach((t, i) => { if (wahr(t.f, hat, zahl)) s |= 1 << i; }); o[p.id] = { a: s || wahr(p.f, hat, zahl) ? 1 : 0, s }; }); return o; }
// Aus dem gelesenen Stand: { id: { s: geschaffte Schritte, d: fertig, zu: es fehlt noch etwas } }
function werte(L, r) {
  const [hat, zahl] = lesen(r), o = {};
  L.forEach(q => { const w = { s: 0, d: wahr(q.f, hat, zahl) }; q.schritte.forEach((s, i) => { if (wahr(s.f, hat, zahl)) w.s = i + 1; }); if (w.s === q.schritte.length && w.s) w.d = true; if (q.nach && !wahr(q.nach, hat, zahl)) w.zu = true; o[q.id] = w; });
  let spaeter = false; L.filter(q => q.haupt).reverse().forEach(q => { const w = o[q.id]; if (spaeter) w.d = true; else if (w.d || w.s) spaeter = true; }); // wer ein späteres Kapitel hat, ist mit den früheren fertig
  return o;
}

// ---------- Fortschritt ----------
function laden() { if (!S) { try { S = JSON.parse(fs.readFileSync(H.file, "utf8")); } catch (e) { S = null; } if (!S || typeof S !== "object" || Array.isArray(S)) S = {}; } return S; }
function stand(name) { const s = laden(), x = s[name] = s[name] || {}; x.q = x.q || {}; x.auto = x.auto || {}; return x; }
function sichern() { try { fs.mkdirSync(path.dirname(H.file), { recursive: true }); fs.writeFileSync(H.file + ".tmp", JSON.stringify(S)); fs.renameSync(H.file + ".tmp", H.file); } catch (e) { console.error("quests.json: " + e.message); } }
const melde = name => { const w = H.win(); if (w && !w.isDestroyed()) w.webContents.send("quest-live", { name, stand: stand(name), live: LIVE === name }); };
// Einmal Erkanntes bleibt: in Majora’s Mask setzt die Hymne der Zeit viele Merker zurück
function gelesen(name, r, datei) { // datei: nur der gespeicherte Stand, das Spiel läuft nicht
  const L = liste(name); if (!L) return; S = null; const x = stand(name), neu = werte(L, r); let anders = !datei && LIVE !== name; if (!datei) LIVE = name;
  // Zeit zurückgedreht: Angefangenes beginnt wieder vorn. Was wirklich bleibt, wird gleich darunter neu erkannt
  if (r.zyklus && r.zyklus !== x.zyklus) { if (r.zyklus > x.zyklus) schritteWeg(L, x); x.zyklus = r.zyklus; anders = true; }
  L.forEach(q => { const a = x.auto[q.id] || {}, w = neu[q.id], b = {}; const s = Math.max(a.s || 0, w.s); if (s) b.s = s; if (a.d || w.d) b.d = 1; if (w.zu && !b.d && !b.s) b.zu = 1; if (JSON.stringify(a) !== JSON.stringify(b)) { anders = true; x.auto[q.id] = b; } });
  const N = notiz(name), nn = werteNotiz(N, r); N.forEach(p => { const a = x.auto[p.id] || {}, w = nn[p.id], s = (a.s || 0) | w.s; if (w.a && !a.a || s !== (a.s || 0)) { anders = true; x.auto[p.id] = { a: 1, s }; } });
  if (anders) { x.gelesen = 1; sichern(); melde(name); }
}
function schritteWeg(L, x) { L.forEach(q => { if (!q.haupt) vonVorn(q, x); }); }
// Eine angefangene Quest zurück auf Schritt 1, ihr Name bleibt aufgedeckt
function vonVorn(q, x, auch) { const u = x.q[q.id] || {}, a = x.auto[q.id] || {}; if (!auch && fertig(u, a)) return; delete x.auto[q.id]; if (u.a === 2 || a.s || u.s) x.q[q.id] = { a: 2 }; }
function ende(name) { if (LIVE === name) { LIVE = ""; melde(name); } }
const an = title => (H && (H.cfg().quest || {})[title]) === true;

function init(h) {
  H = h; const on = (n, f) => ipcMain.handle(n, (_, ...a) => f(...a)), namen = title => [...new Set([0, 1, 2, 3].map(i => T.name(title, i)).filter(n => DATEI[n]))];
  on("quest-info", (title, emu) => { title = String(title); const N = namen(title); return N.length ? { namen: N, on: an(title), gefragt: (H.cfg().quest || {})[title] !== undefined, how: H.how(title, N[0], emu) } : null; });
  const frisch = (name, title, emu) => { S = null; if (LIVE !== name && an(title) && namen(title).includes(name)) try { const r = H.jetzt(title, name, emu, stand(name).ab); if (r) gelesen(name, r, true); } catch (e) { console.error("Quest-Helfer: " + e.message); } S = null; };
  on("quest-open", (name, title, emu) => { name = String(name); title = String(title); const L = liste(name); if (!L) throw new Error("Für dieses Spiel gibt es keinen Quest-Helfer.");
    frisch(name, title, emu); return { liste: L, notiz: notiz(name), stand: stand(name), live: LIVE === name }; });
  // Startseite: woran man gerade ist. Namen nur, wenn sie im Quest-Helfer schon aufgedeckt sind; da = es gibt überhaupt einen Fortschritt
  on("quest-now", (title, emu) => { title = String(title); return namen(title).map(name => { frisch(name, title, emu); return { name, ...jetzt(liste(name), stand(name)) }; }); });
  on("quest-on", async (title, v) => { title = String(title); if (!namen(title).length) return; const c = H.cfg(); c.quest = c.quest || {}; c.quest[title] = !!v; await H.save(); });
  // p: { a: 1 Spur gesehen, 2 aufgedeckt; t: Tippstufe; s: Schritt; d: fertig; l: ganze Lösung }; im Notizbuch sind s (erledigt), t (Tipp) und l (genau) Bits je Termin, d = Belohnung, b = alle Termine
  on("quest-set", (name, id, p) => { name = String(name); if (![...(liste(name) || []), ...notiz(name)].some(q => q.id === id) || !p) return null; S = null; const x = stand(name), q = x.q[id] = x.q[id] || {}; ["a", "t", "s", "d", "l", "b"].forEach(k => { if (Number.isInteger(p[k])) q[k] = p[k]; }); sichern(); return x; });
  // was: "alles" = neues Spiel, "schritte" = nur angefangene Quests zurück auf Schritt 1 (Zeit zurückgedreht), sonst die id einer Quest
  on("quest-reset", (name, was) => { name = String(name); const L = liste(name); if (!L) return null; S = null; const x = stand(name);
    if (was === "alles") S[name] = { ab: Date.now() }; else if (was === "schritte") schritteWeg(L, x); else L.filter(q => q.id === was).forEach(q => vonVorn(q, x, true)); // ab: ältere Spielstände gehören zum alten Spiel
    const r = stand(name); sichern(); return r; });
}
const fertig = (u, a) => (u.d !== undefined ? !!u.d : !!a.d);
// Für die Chronik: je Titel [erledigt, alle] der Main-Quest und der Nebenquests. Liest nur, legt nichts an
function summen(titel) {
  let s; try { s = JSON.parse(fs.readFileSync(H.file, "utf8")) || {}; } catch (e) { s = {}; }
  const out = {}; titel.forEach(t => { const N = [...new Set([0, 1, 2, 3].map(i => T.name(t, i)).filter(n => DATEI[n]))]; if (!N.length) return; const r = out[t] = { haupt: [0, 0], neben: [0, 0] };
    N.forEach(n => { const x = s[n] || {}; liste(n).forEach(q => { const z = r[q.haupt ? "haupt" : "neben"]; z[1]++; if (fertig((x.q || {})[q.id] || {}, (x.auto || {})[q.id] || {})) z[0]++; }); }); });
  return out;
}
function jetzt(L, x) {
  const u = q => x.q[q.id] || {}, a = q => x.auto[q.id] || {}, auf = q => (u(q).a || 0) > 1 || !!a(q).s, z = q => ({ id: q.id, n: q.n, s: Math.min(q.schritte.length, Math.max(u(q).s || 0, a(q).s || 0) + 1), von: q.schritte.length });
  const H = L.filter(q => q.haupt), i = H.findIndex(q => !fertig(u(q), a(q)));
  return { da: !!x.gelesen || Object.keys(x.q).length > 0, haupt: H.length ? i < 0 ? { fertig: true, von: H.length } : { kap: i + 1, von: H.length, n: auf(H[i]) ? H[i].n : "" } : null, neben: L.filter(q => !q.haupt && auf(q) && !fertig(u(q), a(q))).map(z) };
}
module.exports = { summen, init, an, stellen, gelesen, ende, DATEI, _test: { jetzt, lies, liste, werte, oder, notiz, werteNotiz } };
