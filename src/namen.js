// Orte und Items in der Sprache des Spiels, mit den offiziellen Namen: für den Item-Tracker, die Randomizer und die Multiworld.
// Daten in src/namen/: items.txt (Liste des Trackers je Spiel), orte.txt (Orte und Begriffe der Karten), wiki.json (vom Zelda Wiki, gebaut von tools/namen/bauen.js).
"use strict";
const fs = require("fs"), path = require("path");
const ABSCHNITT = {
  "Ocarina of Time": "oot", "Ocarina of Time 3D": "oot", "Majora’s Mask": "mm", "Majora’s Mask 3D": "mm", "The Legend of Zelda": "tloz", "Zelda II: The Adventure of Link": "zelda2", "A Link to the Past": "alttp", "Link’s Awakening": "ladx",
  "Oracle of Seasons": "oos", "Oracle of Ages": "ooa", "The Minish Cap": "tmc", "Four Swords": "fs", "Four Swords Adventures": "fsa", "Twilight Princess": "tp", "Twilight Princess HD": "tp", "The Wind Waker": "ww", "The Wind Waker HD": "ww",
  "Skyward Sword": "ss", "Phantom Hourglass": "ph", "Spirit Tracks": "st", "A Link Between Worlds": "albw", "Tri Force Heroes": "tfh", "Breath of the Wild": "botw", "Freshly-Picked Tingle’s Rosy Rupeeland": "tingle", "Tingle’s Balloon Trip of Love": "tingle2"
};
const SPRACHEN = ["de", "en", "fr", "es", "it"], WIKI = { de: 0, fr: 1, es: 2, it: 3 };
const grund = t => t.replace(/ (3D|HD)$/, "");
const lies = f => fs.readFileSync(path.join(__dirname, "namen", f), "utf8").split(/\r?\n/).filter(l => l && l[0] !== "#");
const einmal = f => { let v; return () => v || (v = f()); };

// ---------- Daten ----------
const ITEMS = einmal(() => { const A = {}; let S; lies("items.txt").forEach(l => { if (l.startsWith("@@ ")) { S = A[l.slice(3)] = {}; return; } const [, id, en, de] = l.match(/^([^=]+)=([^|]*)(?:\|(.*))?$/) || []; if (id) S[id] = { en: en.split(";"), de: de ? de.split(";") : null }; }); return A; });
const ORTE = einmal(() => { // je Abschnitt: Map Englisch -> { de, alt: [andere Schreibweisen], name: Eigenname }
  const A = {}; let S; lies("orte.txt").forEach(l => { if (l.startsWith("@@ ")) { S = A[l.slice(3)] = new Map(); S.anders = []; return; } if (l.startsWith("+ ")) { l.slice(2).split("|").forEach(p => { const [a, en] = p.split("="); S.anders.push([a, en]); }); return; } const name = l.startsWith("! "); (name ? l.slice(2) : l).split("|").forEach(p => { const i = p.indexOf("="); if (i < 1) return; const [de, ...alt] = p.slice(i + 1).split("/"); S.set(p.slice(0, i), { de, alt, name }); }); }); return A;
});
const NETZ = einmal(() => JSON.parse(fs.readFileSync(path.join(__dirname, "namen", "wiki.json"), "utf8")));
const wiki = (key, en, lang) => { const z = (NETZ()[key] || {})[en]; return z && z.split("|")[WIKI[lang]] || ""; };

// ---------- Items ----------
// Namen eines Items je Stufe; de0: Namen aus tracker-defs.js, wenn items.txt keine eigenen nennt
function item(title, id, lang, de0) {
  const x = (ITEMS()[grund(title)] || {})[id]; if (!x) return de0; const de = x.de || de0; if (lang === "de") return de;
  return x.en.map(e => (lang !== "en" && wiki(ABSCHNITT[title], e, lang)) || e);
}

// ---------- Begriffe in einem Satz ersetzen ----------
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ERSATZ = new Map(), BUCH = "A-Za-z0-9À-ÖØ-öø-ÿ";
function ersatz(title, lang) { // -> { re, ziel: Map } für alle Namen, die in dieser Sprache anders heißen
  const k = title + "|" + lang; if (ERSATZ.has(k)) return ERSATZ.get(k);
  const key = ABSCHNITT[title], ziel = new Map(), O = ORTE()[key] || new Map(), A = ORTE().allgemein, W = NETZ()[key] || {};
  const nurGanz = new Set(); // kurze Wörter („Schild“) nur ersetzen, wenn sie allein stehen
  const dazu = (namen, z, kurz) => { if (z) namen.forEach(n => { if (!n || n.length < 3 || ziel.has(n)) return; ziel.set(n, z); if (lang === "de" && n.length < 9 && /^[A-ZÄÖÜ][a-zäöüß]+$/.test(n) && kurz) nurGanz.add(n); if (lang !== "de" && /^[A-ZÄÖÜ][a-zäöüß]+e [A-ZÄÖÜ]\S+$/.test(n)) [n.replace(/e /, "en "), n.replace(/e /, "en ") + "n"].forEach(b => { if (!ziel.has(b)) ziel.set(b, z); }); }); };
  O.forEach((o, en) => { if (o.name) dazu([en, o.de, ...o.alt], lang === "de" ? o.de : lang === "en" ? en : wiki(key, en, lang) || en); });
  (O.anders || []).forEach(([a, en]) => { const o = O.get(en), de = o ? o.de : wiki(key, en, "de"); if (!de && !W[en]) throw new Error("namen/orte.txt: „" + en + "“ fehlt in " + key); dazu([a], lang === "de" ? de : lang === "en" ? en : wiki(key, en, lang) || en); });
  const G = require("./tracker-defs.js").all[title]; if (G) G.items.forEach(i => { const x = (ITEMS()[grund(title)] || {})[i.id]; if (!x) return; const de = x.de || i.names, z = item(title, i.id, lang, i.names); // nur eindeutige Paare je Stufe
    x.en.forEach((en, s) => { if (A.has(en)) nurGanz.add(en); dazu([en], z[s] || z[0], true); if (x.en.length === de.length || !s) dazu([de[s], i.names.length === de.length ? i.names[s] : ""], z[s] || z[0], true); }); });
  for (const en in W) { if (A.has(en) || O.has(en)) continue; const L = W[en].split("|"); if (L[0] === en) continue; dazu([en, L[0]], lang === "en" ? en : L[WIKI[lang]] || (lang === "de" ? "" : en)); }
  const alle = [...ziel.keys()].filter(n => !nurGanz.has(n)).sort((a, b) => b.length - a.length), engl = new Set([...O.keys(), ...Object.keys(W), ...(G ? G.items : []).flatMap(i => ((ITEMS()[grund(title)] || {})[i.id] || { en: [] }).en)]), R = { ziel, engl, re: alle.length ? new RegExp("(?<![" + BUCH + "])(" + alle.map(esc).join("|") + ")(s(?![" + BUCH + "’'])|n(?![" + BUCH + "]))?(?![" + BUCH + "])", "g") : null };
  ERSATZ.set(k, R); return R;
}
function text(title, s, lang) { if (!s || !ABSCHNITT[title]) return s; const R = ersatz(title, lang); if (R.ziel.has(s)) return R.ziel.get(s); return R.re ? String(s).replace(R.re, (m, n, e) => { const z = R.ziel.get(n); return z === n ? m : z + (e === "s" && lang === "de" && !R.engl.has(n) ? "s" : ""); }) : s; }

// ---------- Orte auf den Karten (Texte der englischen Kartenpakete) ----------
const RICHTUNG = /^(Nord|Süd)?(ost|west|Ost|West)?en$|^(Nord|Süd)en$/;
const LISTE = new Map(); // je Abschnitt: Item Englisch -> Deutsch
function dinge(key) {
  if (LISTE.has(key)) return LISTE.get(key); const M = new Map(), title = Object.keys(ABSCHNITT).find(t => ABSCHNITT[t] === key), G = require("./tracker-defs.js").all[title]; LISTE.set(key, M);
  if (G) G.items.forEach(i => { const x = (ITEMS()[title] || {})[i.id], de = x && (x.de || i.names); if (x) x.en.forEach((en, s) => { if (x.en.length === de.length && !M.has(en)) M.set(en, de[s]); }); }); return M;
}
function uebersetze(key, s) { // ein Stück Englisch -> { t: Deutsch, offen: unbekannte Wörter, n: Wörter }
  const O = ORTE()[key] || new Map(), A = ORTE().allgemein, W = NETZ()[key] || {};
  const such = p => { const a = O.get(p); if (a) return a.de; const i = dinge(key).get(p); if (i) return i; const w = W[p]; if (w && w.split("|")[0]) return w.split("|")[0]; const b = A.get(p); return b ? b.de : null; };
  const ganz = such(s); if (ganz !== null && ganz !== "-") return { t: ganz.replace(/^~/, ""), offen: 0, n: 1 };
  const w = s.replace(/([(),]|\[|\])/g, " $1 ").split(/\s+/).filter(Boolean), T = []; let offen = 0, zahl = 0;
  for (let i = 0; i < w.length;) {
    if (/^[(),[\]]$/.test(w[i])) { T.push({ z: w[i++].replace("[", "(").replace("]", ")") }); continue; }
    if (w[i + 1] === "AM" && /^\d/.test(w[i])) { T.push({ t: w[i] + " Uhr", fest: true }); i += 2; continue; }
    if (/^#?[\d:+'-]*\d[\d:+'-]*$|^[A-Z]\d?$|^[?&]$/.test(w[i])) { T.push({ nr: w[i++] }); continue; }
    let n = Math.min(8, w.length - i), de = null; for (; n > 0; n--) { const p = w.slice(i, i + n).join(" "); de = such(p); if (de === null && n === 1) de = such(p.replace(/^[a-z]/, c => c.toUpperCase())); if (de !== null) break; }
    zahl += Math.max(1, n); if (de === null) { offen++; T.push({ t: w[i++], u: true }); continue; }
    if (de !== "-") de.split(/ (?=~)/).forEach(d => T.push(d[0] === "~" ? { v: d.slice(1) } : { t: d })); i += n;
  }
  // Eigenschaften und Richtungen hinter ihr Hauptwort: „Upper Left Chest“ -> „Truhe oben links“
  let out = "", klebt = true, einzeln = false, mods = []; const mod = t => RICHTUNG.test(t) ? "im " + t : t === "Mitte" ? "in der Mitte" : t, istMod = x => !x.u && (/^[a-zäöü]/.test(x.t) || RICHTUNG.test(x.t) || /^Nr\. |^(Mitte|[♀♂])$/.test(x.t));
  const an = t => { const eng = /^(Raum|Grotte|Höhle|Plattform)$/.test(t) && !klebt && /(^|, | )[A-ZÄÖÜ][a-zäöüß]+$/.test(out) && !mods.length && einzeln; out += (out ? eng ? "-" : klebt ? " " : ", " : "") + t; einzeln = !/ /.test(t); klebt = / (von|in|vor|hinter|unter)$/.test(t); }, leer = () => { if (!mods.length) return; if (!out || klebt) an(mods.join(" ")); else out += " " + mods.map(mod).join(" "); mods = []; };
  T.forEach((x, i) => {
    if (x.z) { leer(); if (x.z === "(") { out += out ? " (" : "("; klebt = true; out += "\u0001"; } else if (x.z === ")") { out += ")"; klebt = false; } else klebt = false; return; }
    if (x.nr) { if (mods.length && !(T[i + 1] && T[i + 1].t)) leer(); if (mods.length) mods.push(x.nr); else { const vorn = klebt && T[i + 1] && T[i + 1].t; out += (out ? " " : "") + x.nr; klebt = !!vorn; } return; }
    if (x.v) { leer(); out += (out ? " " : "") + x.v; klebt = true; return; }
    if (istMod(x)) { mods.push(x.t); return; }
    an(x.t); if (mods.length) { out += " " + mods.map(mod).join(" "); mods = []; einzeln = false; }
  }); leer();
  return { t: out.replace(/\u0001 ?/g, ""), offen, n: zahl };
}
const DEUTSCH = /[äöüß]|\b(der|die|das|im|bei|hinter|Truhe|Insel|Höhle|und)\b/;
function ort(title, name, lang) {
  if (!name || lang === "en" && !DEUTSCH.test(name)) return name; const key = ABSCHNITT[title]; if (!key) return name;
  if (lang !== "de" || DEUTSCH.test(name) || !ORTE()[key]) return text(title, name, lang);
  const R = String(name).replace(/\b(\d+) to (\d+) (AM|PM)\b/g, "$1 $3 - $2 $3").replace(/\b(\d+)((?::\d\d)?) (AM|PM)\b/g, (_, h, m, x) => (h % 12 + (x === "PM" ? 12 : 0)) + m + " AM").split(/(: | --? |⁄)/).map((s, i) => i % 2 ? { t: s === "⁄" ? " ⁄ " : s, offen: 0, n: 0 } : s.trim() ? uebersetze(key, s.trim()) : { t: s, offen: 0, n: 0 });
  const t = R.map(r => r.t).join("").replace(/ {2,}/g, " ").trim(); if (!t) return name; return R.some(r => r.offen > 1 && r.offen * 2 > r.n) ? text(title, name, lang) : t[0].toUpperCase() + t.slice(1);
}


// Ein Ort oder Item aus einem Randomizer („Kokiri Forest - Mido Chest“, „Small Key (Fire Temple)“). Ganz deutsch nur, wenn jedes Wort bekannt ist, sonst nur die Eigennamen
function begriff(title, s, lang) {
  s = String(s); const key = ABSCHNITT[title]; if (!key || lang === "en" || !s.trim()) return s; const R = ersatz(title, lang); if (R.ziel.has(s)) return R.ziel.get(s);
  if (lang === "de" && ORTE()[key] && s.split(/: | --? |⁄/).every(p => { const r = p.trim() && uebersetze(key, p.trim()); return !r || r.offen * 3 <= r.n; })) return ort(title, s, lang);
  return text(title, s, lang);
}
// Lösungsdatei: Zeilen „Ort: Item“, in einer Multiworld „Ort (Name): Item (Name)“; spiel(Name) -> { title, lang }
function loesung(t, eins, spiel) {
  return t.split("\n").map(z => {
    const m = z.match(/^(\s*)(\S.*?)(\r?)$/); if (!m || /^(Seed|Version|Settings|Player|Logic|Mode|Goal|Hash|Flags|Permalink|Date|Generated)\b/i.test(m[2])) return z; const v = spiel && m[2].match(/^(.+) \(([^()]+)\): (.+) \(([^()]+)\)$/);
    if (spiel) { const a = v && spiel(v[2]), b = v && spiel(v[4]); return a && b ? m[1] + begriff(a.title, v[1], a.lang) + " (" + v[2] + "): " + begriff(b.title, v[3], b.lang) + " (" + v[4] + ")" + m[3] : z; }
    return m[1] + m[2].split(/(:\s+|\s{2,}|\t+|: ?$)/).map((p, i) => i % 2 || /https?:|^[\d.:]*$/.test(p) ? p : begriff(eins.title, p, eins.lang)).join("") + m[3];
  }).join("\n");
}
const SPRACHNAME = { de: "Deutsch", en: "Englisch", fr: "Französisch", es: "Spanisch", it: "Italienisch" };

// ---------- Tracker: Liste und Karte eines Spiels ----------
const oben = s => s.replace(/\//g, "⁄");
function liste(title, G, lang) { return { ...G, items: G.items.map(i => ({ ...i, names: item(title, i.id, lang, i.names), where: i.where.map(w => text(title, w, lang)), group: text(title, i.group, lang) })) }; }
// Ändert K; liefert Map alter Pfad -> neuer Pfad. PopTracker merkt sich Haken unter dem Pfad „L…/Ort/Teil“
function karte(title, K, lang) {
  const neu = new Map(), ein = (L, n) => { const b = n; for (let i = 2; L.has(n); i++) n = b + " " + i; L.add(n); return n; }, u = n => oben(ort(title, n, lang)), verweise = [];
  K.locations.forEach(l => { const orte = new Set(); l.children.forEach(c => { const alt = c.name, teile = new Set(); c.name = ein(orte, u(alt));
    c.sections.forEach(s => { const a = s.name; s.name = ein(teile, u(a)); if (s.ref) verweise.push(s); else neu.set(l.name + "/" + alt + "/" + a, l.name + "/" + c.name + "/" + s.name); }); }); });
  verweise.forEach(s => { s.ref = neu.get(s.ref) || s.ref; });
  K.orte = Object.fromEntries(Object.entries(K.orte).map(([p, o]) => [neu.get(p) || p, o]));
  (function geh(L) { L.forEach(r => { r.t = u(r.t); if (r.kinder) geh(r.kinder); }); })(K.reiter = structuredClone(K.reiter));
  if (K.zeichnen) { const z = K.zeichnen = structuredClone(K.zeichnen), t = (L, i) => (L || []).forEach(x => { if (x[i]) x[i] = u(x[i]); }); if (z.schema) { t(z.schema.orte, 0); t(z.schema.flaechen, 5); } t(z.namen, 0); t(z.felder, 4); }
  return neu;
}
// Gespeicherte Haken auf die neuen Namen umschreiben. bekannt: früherer Pfad -> ursprünglicher Pfad (wächst mit jeder Sprache)
function haken(text, neu, bekannt) {
  const j = JSON.parse(text), S = j.tracker && j.tracker.sections; if (!S || typeof S !== "object" || Array.isArray(S)) return null; const N = {}; let n = 0;
  for (const k in S) { const z = neu.get(bekannt[k] || k); if (z && z !== k) { n++; if (!(z in S)) N[z] = S[k]; } else N[k] = S[k]; }
  if (!n) return null; j.tracker.sections = N; return JSON.stringify(j);
}

// ---------- Welche Sprache hat das Spiel? ----------
const liesT = f => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
const NUR_EN = new Set(["The Legend of Zelda", "Zelda II: The Adventure of Link"]), N64 = { "Ocarina of Time": ["en", "de", "fr"], "Majora’s Mask": ["en", "de", "fr", "es"] };
// Was im Emulator eingestellt ist, wenn auf der Spielseite „Automatisch“ steht
function imEmulator(emu, exe) {
  const d = path.dirname(exe || "");
  if (emu === "dolphin") { // Wii: Systemsprache, GameCube: Dolphin.ini
    let b = null; try { b = fs.readFileSync(path.join(d, "User", "Wii", "shared2", "sys", "SYSCONF")); } catch (e) {} const i = b ? b.indexOf("IPL.LNG") : -1, m = liesT(path.join(d, "User", "Config", "Dolphin.ini")).match(/^SelectedLanguage\s*=\s*(\d+)/m);
    return { gc: ["en", "de", "fr", "es", "it"][m ? +m[1] : 0] || "en", wii: ["ja", "en", "de", "fr", "es", "it"][i < 0 ? 1 : b[i + 7]] || "en" };
  }
  if (emu === "cemu") { let t = ""; for (const p of ["portable", ""]) t = t || liesT(path.join(d, p, "settings.xml")); const m = t.match(/<console_language>(\d+)</); return m && ["ja", "en", "fr", "de", "it", "es"][+m[1]] || ""; }
  if (emu === "melonds") { const m = liesT(path.join(d, "melonDS.toml")).match(/\.Firmware\][^[]*?\bLanguage\s*=\s*(\d+)/); return m && ["ja", "en", "fr", "de", "it", "es"][+m[1]] || ""; }
  return "";
}
// o: { cfg, title (Eintrag im Launcher), slot, emu, exe, name (einzelnes Spiel) } -> "de", "en", "fr", "es" oder "it"
function sprache(o) {
  const c = o.cfg, name = o.name || o.title, wahl = SPRACHEN.includes(c.namen) ? c.namen : "", key = o.title + "#" + (o.slot || 0), f = (c.files || {})[key]; if (wahl) return wahl;
  if (/^2s2h/.test(o.emu || "")) return "en"; // das Programm kann nur Englisch
  if (/^soh/.test(o.emu || "")) { let l = 0; try { l = JSON.parse(liesT(path.join(path.dirname(o.exe), "shipofharkinian.json"))).CVars.gSettings.Languages; } catch (e) {} return ["en", "de", "fr"][l | 0] || "en"; }
  const k = ((c.cands || {})[key] || []).find(x => x.p === f) || {}, L = (k.trans ? [k.trans] : k.langs || k.reg === "P" && N64[name] || (NUR_EN.has(name) ? ["en"] : [])).filter(l => SPRACHEN.includes(l)); if (!L.length) return "de";
  const fest = (c.lang || {})[o.title]; if (L.length > 1 && L.includes(fest)) return fest; if (L.length === 1) return L[0];
  let e = (c.custom || {})[o.title] ? "" : imEmulator(o.emu, o.exe); if (e && e.gc) { let id = ""; try { id = require("./romid.js").discId(f) || ""; } catch (x) {} e = /^[RS]/.test(id) ? e.wii : e.gc; }
  return L.includes(e) ? e : L.includes("de") ? "de" : L[0];
}

module.exports = { ABSCHNITT, SPRACHEN, item, ort, text, begriff, loesung, SPRACHNAME, liste, karte, haken, sprache, _test: { ITEMS, ORTE, NETZ, uebersetze } };
