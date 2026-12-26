// Karten für den Item-Tracker: holt die Karten und die Lage der Fundorte aus offenen PopTracker-Paketen und baut sie in unser eigenes Paket um.
// Bilder, Koordinaten und Ortsnamen kommen zur Laufzeit von der Projektseite des Pakets (fester Stand, siehe „quelle“ in karten/<spiel>.json)
// und liegen nur auf dem PC des Benutzers. Bei uns stehen je Fundort nur die nötigen Items (tools/karten/ erzeugt diese Dateien).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), fsp = fs.promises;
const ZIP = require("./zip.js"), EIGEN = require("./karten-eigen.js"), NEU = require("./karten-neu.js");

// Welches Spiel benutzt welche Karten (die Neuauflagen haben dieselben Orte wie das Original)
const SPIELE = {
  "Ocarina of Time": "oot", "Ocarina of Time 3D": "oot", "Majora’s Mask": "mm", "Majora’s Mask 3D": "mm", "The Legend of Zelda": "tloz", "A Link to the Past": "alttp",
  "Link’s Awakening": "ladx", "Oracle of Seasons": "oos", "Oracle of Ages": "ooa", "The Minish Cap": "tmc", "Four Swords Adventures": "fsa", "Twilight Princess": "tp", "Twilight Princess HD": "tp",
  "The Wind Waker": "ww", "The Wind Waker HD": "ww", "Skyward Sword": "ss", "A Link Between Worlds": "albw",
};
const DATEN = {};
function daten(name) {
  const k = SPIELE[name]; if (!k) return null;
  if (!DATEN[k]) DATEN[k] = JSON.parse(fs.readFileSync(path.join(__dirname, "karten", k + ".json"), "utf8"));
  return DATEN[k];
}

// ---------- Paket lesen ----------
// JSON, wie PopTracker es erlaubt: Kommentare, Kommas am Ende, Zeilenumbrüche in Texten
function json(text) {
  let i = text.charCodeAt(0) === 0xFEFF ? 1 : 0, out = ""; const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1; while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1).replace(/[\u0000-\u001f]/g, x => "\\u" + x.charCodeAt(0).toString(16).padStart(4, "0")); i = j + 1;
    } else if (c === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; }
    else if (c === "/" && text[i + 1] === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; }
    else if (c === "]" || c === "}") { out = out.replace(/,\s*$/, "") + c; i++; }
    else { let j = i; while (j < n && !'"/]}'.includes(text[j])) j++; if (j === i) j++; out += text.slice(i, j); i = j; }
  }
  return JSON.parse(out);
}
const arr = x => Array.isArray(x) ? x : [];
// Alle Orte mit vollem Pfad „Gebiet/…/Ort“ in der Reihenfolge der Dateien; liesDatei(name) -> Text
function orteLesen(dateien, liesDatei) {
  const out = [];
  const geh = (o, vorn) => {
    if (!o || typeof o !== "object") return; const p = vorn ? vorn + "/" + String(o.name || "") : String(o.name || "");
    out.push({ pfad: p, name: String(o.name || ""), pins: arr(o.map_locations), teile: arr(o.sections).filter(s => s && typeof s === "object").map(s => ({ name: String(s.name || ""), pfad: p + "/" + String(s.name || ""), ref: s.ref ? String(s.ref) : "", n: s.item_count == null ? 1 : Number(s.item_count) || 1, wirt: s.hosted_item || "" })) });
    arr(o.children).forEach(c => geh(c, p));
  };
  for (const f of dateien) arr(json(liesDatei(f))).forEach(o => geh(o, ""));
  return out;
}
const kurz = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);
const kartenName = n => "b2f_" + kurz(n); // Name einer Karte im gebauten Paket
const sauber = s => s.replace(/\//g, "⁄").replace(/\s+/g, " ").trim();

// Ergebnis für beide Arten von Karten: { bilder: [Pfad im Paket], maps, locations, reiter: [{ t, m } | { t, kinder }], regeln: [Text], orte: { "L…/Name/Teil": { r, id, n, s } } }
function umbauen(D, liesDatei) {
  const alle = orteLesen(D.dateien.orte, liesDatei), karten = new Map(), nutzt = new Map(), reiter = [];
  D.dateien.karten.forEach(f => arr(json(liesDatei(f))).forEach(m => { if (m && m.name) karten.set(String(m.name), m); }));
  const nimm = k => { const m = karten.get(k.m); if (!m || !m.img) return null; nutzt.set(k.m, m); return { t: k.t, m: "b2f_" + kurz(k.m) }; };
  for (const k of D.karten) { if (k.kinder) { const L = k.kinder.map(nimm).filter(Boolean); if (L.length) reiter.push({ t: k.t, kinder: L }); } else { const x = nimm(k); if (x) reiter.push(x); } }
  const erst = new Map(); alle.forEach(o => o.teile.forEach(s => { if (!s.ref && s.pfad in D.orte && !erst.has(s.pfad)) erst.set(s.pfad, o); }));
  const id = new Map(), orte = {}, locations = [], merk = {}; if (D.merker) Object.keys(D.orte).forEach((p, i) => { merk[p] = D.merker[i]; });
  const teilName = s => sauber(s.name), ortName = o => sauber(o.name) || "?";
  // eindeutige Namen der Teile innerhalb eines Orts; der Pfad „L…/Ort/Teil“ bleibt gleich, solange der Ort im Paket gleich heißt
  const fertig = [];
  alle.forEach(o => {
    const teile = o.teile.filter(s => erst.get(s.pfad) === o); if (!teile.length) return;
    const L = "L" + kurz(o.pfad), dup = {}; if (fertig.some(x => x.L === L)) return;
    const S = teile.filter((s, i) => teile.findIndex(x => x.pfad === s.pfad) === i).map(s => { let n = teilName(s); if (dup[n]) n += " " + (++dup[n]); else dup[n] = 1; const full = L + "/" + ortName(o) + "/" + n; id.set(s.pfad, full); return { s, n, full }; });
    fertig.push({ o, L, S });
  });
  const pin = o => o.pins.map((p, i) => ({ p, i })).filter(({ p, i }) => nutzt.has(String(p.map)) && (!D.pins[o.pfad] || D.pins[o.pfad].includes(i))).map(({ p }) => {
    const r = { map: "b2f_" + kurz(String(p.map)), x: Number(p.x) || 0, y: Number(p.y) || 0 }; for (const k of ["size", "border_thickness"]) if (Number(p[k]) > 0) r[k] = Number(p[k]); if (/^(rect|diamond|trapezoid)$/.test(p.shape || "")) r.shape = p.shape; return r; });
  const hat = new Set();
  fertig.forEach(({ o, L, S }) => {
    const zu = zuPin(o, S); locations.push({ name: L, children: [zu] }); hat.add(o);
    S.forEach(x => { const [r, inhalt, stufe, zahl] = [].concat(D.orte[x.s.pfad]); orte[x.full] = { r, id: inhalt || "", n: stufe === undefined ? 1 : stufe, w: zahl || 1, s: merk[x.s.pfad] && merk[x.s.pfad].split(" ").length >= x.s.n ? merk[x.s.pfad] : "" }; }); // n = 0: eine von mehreren, Reihenfolge egal; s: Stellen im Spielstand (trackerread.js)
  });
  function zuPin(o, S) {
    return { name: ortName(o), map_locations: pin(o), sections: S.map(x => ({ name: x.n, item_count: x.s.n, access_rules: ["$b2f|" + [].concat(D.orte[x.s.pfad])[0]] })).concat(verweise(o, new Set(S.map(x => x.s.pfad)))) };
  }
  // Verweise auf Teile, die schon an einem anderen Ort liegen (z. B. ein Dungeon auf der Oberwelt)
  function verweise(o, schon) {
    const ziele = D.verweise[o.pfad] || o.teile.map(s => s.ref || (id.has(s.pfad) ? s.pfad : "")), out = [], dup = {};
    const L = ziele.map(z => id.get(z)).filter(Boolean).map(f => f.split("/")), karg = /^(|Chest|Big Chest|Drop|Freestanding|Boss|Item|Heart|Heart Piece|Gift|Reward|Essence|Boss Item|Back|Front|Middle)$/;
    const vorn = L.length > 1 && L.every(t => t[1].includes(" - ") && t[1].split(" - ")[0] === L[0][1].split(" - ")[0]) ? L[0][1].split(" - ")[0].length + 3 : 0;
    ziele.forEach(z => { const f = id.get(z); if (!f || schon.has(z)) return; schon.add(z); const t = f.split("/"), o1 = t[1].slice(vorn); let n = karg.test(t[2]) || t[1] === t[2] ? o1 : t[2]; if (dup[n]) n = o1 + (t[2] ? ": " + t[2] : ""); while (dup[n]) n += "’"; dup[n] = 1; out.push({ name: n, ref: f }); });
    return out;
  }
  alle.forEach(o => { if (hat.has(o)) return; const M = pin(o); if (!M.length) return; const V = verweise(o, new Set()); if (V.length) locations.push({ name: "V" + kurz(o.pfad + JSON.stringify(M[0])), children: [{ name: ortName(o), map_locations: M, sections: V }] }); });
  // Kleine Sammelsachen, die im Paket fehlen (tools/karten/zusatz.js): [Name, Karte, x, y, Regel, Item, [Stücke], Anzahl je Stück, Stelle im Spielstand]
  (D.zusatz || []).forEach(([name, map, x, y, r, item, teile, w, stelle]) => {
    if (!nutzt.has(map)) return; const L = "L" + kurz("zusatz/" + map + "/" + name), on = sauber(name);
    teile.forEach(t => { orte[L + "/" + on + "/" + sauber(t)] = { r, id: item, n: 1, w: w || 1, s: stelle || "" }; });
    locations.push({ name: L, children: [{ name: on, map_locations: [{ map: "b2f_" + kurz(map), x, y }], sections: teile.map(t => ({ name: sauber(t), item_count: 1, access_rules: ["$b2f|" + r] })) }] });
  });
  const maps = [], bilder = [];
  nutzt.forEach((m, n) => { const b = String(m.img), r = { name: "b2f_" + kurz(n), location_size: Number(m.location_size) || 24, location_border_thickness: Number(m.location_border_thickness) || 2, img: "images/karten/" + kurz(b) + path.posix.extname(b).toLowerCase() }; if (m.location_shape) r.location_shape = String(m.location_shape); maps.push(r); bilder.push([b, r.img]); });
  return { maps, bilder, locations, reiter, regeln: D.regeln, orte };
}

// ---------- Paket holen ----------
let H; // Helfer: dir() -> Ordner für geladene Pakete, download(key, url, datei, titel); key: für die Anzeige des Fortschritts
const ordner = D => path.join(H.dir(), D.quelle.gh.split("/")[1].replace(/[^\w-]/g, "_") + "-" + D.quelle.stand.slice(0, 10) + (D.quelle.fassung ? "-" + D.quelle.fassung : ""));
const da = D => fs.existsSync(path.join(ordner(D), "fertig.txt"));
const paket = name => daten(name) || EIGEN.web[name] || null; // was aus dem Netz kommen muss
const braucht = name => !!paket(name) && !da(paket(name));
const laeuft = new Map();
async function holen(name, key) {
  const D = paket(name); if (!D || da(D)) return; const ziel = ordner(D);
  if (!laeuft.has(ziel)) laeuft.set(ziel, (async () => {
    const zip = ziel + ".zip", neu = ziel + ".neu"; await fsp.mkdir(H.dir(), { recursive: true });
    try {
      if (Array.isArray(D.dateien)) { // einzelne Dateien statt des ganzen Projekts
        await fsp.rm(neu, { recursive: true, force: true });
        for (let i = 0; i < D.dateien.length; i += 6) await Promise.all(D.dateien.slice(i, i + 6).map((f, j) => H.download(key, D.adresse ? D.adresse(f) : "https://raw.githubusercontent.com/" + D.quelle.gh + "/" + D.quelle.stand + "/" + f, path.join(neu, ...f.split("/")), "die Karten (" + (i + j + 1) + " von " + D.dateien.length + ")")));
        await fsp.writeFile(path.join(neu, "fertig.txt"), D.quelle.gh + " " + D.quelle.stand); await fsp.rm(ziel, { recursive: true, force: true }); await fsp.rename(neu, ziel); return;
      }
      await H.download(key, "https://codeload.github.com/" + D.quelle.gh + "/zip/" + D.quelle.stand, zip, "die Karten");
      const b = await fsp.readFile(zip), L = new Map(ZIP.list(b).map(x => [x.name.replace(/^[^/]+\//, ""), x]));
      const klein = new Map([...L].map(([n, x]) => [n.toLowerCase(), x])); // manche Pakete nehmen es mit Groß- und Kleinschreibung nicht genau
      const nimm = async f => { const x = L.get(f) || klein.get(f.toLowerCase()); if (!x) throw new Error("Im Kartenpaket fehlt „" + f + "“."); const p = path.join(neu, ...f.split("/")); if (!path.resolve(p).startsWith(path.resolve(neu) + path.sep)) throw new Error("Unerlaubter Dateiname im Kartenpaket."); await fsp.mkdir(path.dirname(p), { recursive: true }); await fsp.writeFile(p, ZIP.read(b, x)); };
      await fsp.rm(neu, { recursive: true, force: true });
      for (const f of D.dateien.karten.concat(D.dateien.orte)) await nimm(f);
      for (const [f] of umbauen(D, f => fs.readFileSync(path.join(neu, f), "utf8")).bilder) await nimm(f);
      for (const f of L.keys()) if (/^(LICENSE|COPYING)(\.\w+)?$/i.test(f)) await nimm(f);
      await fsp.writeFile(path.join(neu, "fertig.txt"), D.quelle.gh + " " + D.quelle.stand);
      await fsp.rm(ziel, { recursive: true, force: true }); await fsp.rename(neu, ziel);
    } finally { await fsp.rm(zip, { force: true }).catch(() => {}); await fsp.rm(neu, { recursive: true, force: true }).catch(() => {}); laeuft.delete(ziel); }
  })());
  return laeuft.get(ziel);
}
// Karten für das Paket eines Spiels, oder null (keine Karte oder noch nicht geladen). dateien: [[Quelle auf der Platte, Ziel im Paket]]
function fuer(name) {
  const W = EIGEN.web[name]; if (W) { if (!da(W)) return EIGEN.karte(name); const K = W.karte(f => fs.readFileSync(path.join(ordner(W), f), "utf8")); K.quelle = W.quelle; K.zeichnen.kacheln = K.zeichnen.kacheln.map(f => path.join(ordner(W), f)); return K; }
  if (EIGEN.all[name]) return EIGEN.karte(name);
  const D = daten(name); if (!D || !da(D)) return null; const o = ordner(D);
  const K = umbauen(NEU.anders(name, D), f => fs.readFileSync(path.join(o, f), "utf8")); K.dateien = K.bilder.map(([a, b]) => [path.join(o, a), b]); K.quelle = D.quelle; return K;
}
const quelle = name => { const D = paket(name); return D ? D.quelle : null; };
function init(h) { H = h; }
module.exports = { kartenName, init, fuer, holen, braucht, quelle, hat: n => !!(SPIELE[n] || EIGEN.all[n]), SPIELE, daten, umbauen, orteLesen, json };
