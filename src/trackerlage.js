// Item-Tracker: zeigt auf der Karte, wo die Spielfigur gerade ist (blauer Pin „Du bist hier“).
// PopTracker kann Pins nicht verschieben. Darum liegt über jeder Karte ein unsichtbares Raster aus Pins, und sichtbar ist nur der an der richtigen Stelle (tracker-pack.lua, „pos“).
// Die Leser melden ort = { k: Gebiet, u: genauere Unterscheidung (sonst wie k), x, y (fehlen, wenn nur das Gebiet bekannt ist), raum }.
// Wo das auf dem Bild liegt, sagen Bezugspunkte [x, y im Spiel, x, y auf dem Bild] und der Maßstab (0 = unbekannt, dann gilt der Bezugspunkt selbst):
//   1. karten/lage.json (tools/karten/lage.js): { spiel: { gebiet: [[Karte, Maßstab, [Bezugspunkte]]] } }
//   2. gelernt: Hakt sich beim Spielen ein Fundort ab, steht die Figur genau an dessen Pin. Damit wird die Anzeige mit jedem Fund genauer
//   3. die Pins, die laut ihren Merkern im selben Gebiet liegen
"use strict";
const fs = require("fs"), path = require("path"), KARTEN = require("./karten.js");
const LAGE = JSON.parse(fs.readFileSync(path.join(__dirname, "karten", "lage.json"), "utf8")), hex = n => n.toString(16);
// Merker eines Fundorts -> Gebiet
const MM_SZENE = { 0x00: 0x45, 0x5A: 0x50, 0x48: 0x4D, 0x5E: 0x5D, 0x59: 0x58 }, stelle = f => s => (/^[0-9a-f]+:/.test(s) ? f(parseInt(s, 16)) : null), szene = s => (/^[cks](\d+)\./.exec(s) || [])[1] || null, ab = (von, len, zahl) => stelle(o => (o >= von && o < von + len * zahl ? String(Math.floor((o - von) / len)) : null));
const GEBIET = { oot: szene, mm: szene, alttp: stelle(o => (o < 0x250 ? "r" + (o >> 1) : null)), ladx: stelle(o => (o >= 0x100 ? "r" + hex(o) : null)), oos: stelle(o => (o >= 0x100 ? "r" + hex(o) : null)), ooa: stelle(o => (o >= 0x100 ? "r" + hex(o) : null)),
  tp: ab(0x1F0, 0x20, 0x1C), ww: ab(0x380, 0x24, 0x10), ss: ab(0x100, 0x10, 26), fsa: s => (/^[cp](\d+)\./.exec(s) || [])[1] || null };
const UEBERSICHT = new Set(["oot", "ww"]); // hier zeigt die erste Karte die Eingänge der Labyrinthe noch einmal

function groesse(f) { // Breite und Höhe aus dem Kopf der Bilddatei (PNG, JPEG)
  const b = Buffer.alloc(65536 * 4), h = fs.openSync(f, "r"); let n; try { n = fs.readSync(h, b, 0, b.length, 0); } finally { fs.closeSync(h); }
  if (b.readUInt32BE(0) === 0x89504E47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.readUInt16BE(0) === 0xFFD8) for (let i = 2; i + 9 < n && b[i] === 0xFF;) { const m = b[i + 1]; if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
const PINS = 24000; // so viele Rasterpins höchstens, sonst wird PopTracker träge
// Alles, was für ein Spiel gebraucht wird, oder null (3DS, Wii U: dort ist die Position nicht zu lesen). locations: die Rasterpins fürs Paket
function fuer(name, K) {
  const key = KARTEN.SPIELE[name]; if (/ (3D|HD)$/.test(name) || !K || !K.dateien || !(LAGE[key] || GEBIET[key])) return null;
  const reiter = {}; (function geh(L, oben) { L.forEach(x => { if (x.kinder) geh(x.kinder, oben.concat(x.t)); else reiter[x.m] = oben.concat(x.t); }); })(K.reiter, []);
  const alle = K.locations.flatMap(l => l.children.flatMap(c => c.map_locations)), karten = K.maps.map((m, i) => {
    const d = K.dateien.find(x => x[1] === m.img); let g = null; try { g = d && groesse(d[0]); } catch (e) {}
    if (!g) { const P = alle.filter(p => p.map === m.name); g = [Math.max(...P.map(p => p.x)) * 1.1, Math.max(...P.map(p => p.y)) * 1.1]; } return { name: m.name, reiter: reiter[m.name] || [], w: g[0], h: g[1], pin: m.location_size, nr: i }; });
  let n = 80; for (; n > 12; n -= 2) if (karten.reduce((a, m) => a + Math.ceil(n * m.w / Math.max(m.w, m.h)) * Math.ceil(n * m.h / Math.max(m.w, m.h)), 0) <= PINS) break;
  const locations = karten.map(m => { m.s = Math.max(m.w, m.h) / n; m.nx = Math.ceil(m.w / m.s); m.ny = Math.ceil(m.h / m.s); const L = []; for (let y = 0; y < m.ny; y++) for (let x = 0; x < m.nx; x++) L.push({ map: m.name, x: Math.round((x + 0.5) * m.s), y: Math.round((y + 0.5) * m.s), size: Math.round(m.pin * 1.3), shape: "trapezoid", restrict_visibility_rules: ["pm" + m.nr + ",px" + x + ",py" + y] });
    return { name: "Du" + m.nr, children: [{ name: "Du bist hier", map_locations: L, sections: [{ name: "Link", item_count: 1, access_rules: ["{}"] }] }] }; });
  // Pins je Gebiet und je Fundort
  const gebiet = {}, orte = [], stellen = {}; K.locations.forEach(l => l.children.forEach(c => c.sections.forEach(s => { if (!s.ref) stellen[l.name + "/" + c.name + "/" + s.name] = c.map_locations; })));
  Object.entries(K.orte).forEach(([p, o], i) => { const P = (stellen[p] || []).map(q => [q.map, q.x, q.y]); orte[i] = P; const k = GEBIET[key] && o.s && GEBIET[key](o.s.split(" ")[0]); if (k !== null && k !== undefined && k !== false) (gebiet[k] = gebiet[k] || []).push(...P); });
  const fest = {}; Object.entries(LAGE[key] || {}).forEach(([k, L]) => { fest[k] = L.map(([m, s, p]) => ({ m: KARTEN.kartenName(m), s, p })); });
  return { key, karten, locations, gebiet, orte, fest, erste: UEBERSICHT.has(key) ? karten[0].name : "" };
}
const naechster = (L, o) => L.reduce((a, r) => { const d = Math.hypot(r[0] - o.x, r[1] - o.y); return !a || d < a.d ? { r, d } : a; }, null);
// Maßstab aus gelernten Punkten einer Karte: Zwei Punkte zählen, wenn sie in beiden Richtungen dasselbe ergeben
function massstab(L) {
  const S = []; L.forEach((a, i) => L.slice(0, i).forEach(b => { const dx = a[0] - b[0], dy = a[1] - b[1], q = dx * dx + dy * dy, px = a[2] - b[2], py = a[3] - b[3]; if (q < 100 || Math.hypot(px, py) < 25) return; const s = (px * dx + py * dy) / q, d = (py * dx - px * dy) / q; if (s > 0 && Math.abs(d) < s * 0.15) S.push(s); }));
  return S.sort((a, b) => a - b)[S.length >> 1] || 0;
}
// -> { m: Karte, x, y (auf dem Bild) } oder { m } (nur die Karte ist sicher) oder null
function finde(G, wissen, o) {
  const k = String(o.k), u = String(o.u || o.k), da = o.x !== undefined, W = wissen[u] || [];
  if (da) {
    const K = [...(G.fest[k] || [])], je = {}; W.forEach(([m, x, y, px, py, raum]) => { (je[m] = je[m] || []).push([x, y, px, py, raum]); });
    for (const m in je) { const f = K.find(e => e.m === m && e.s), raum = je[m].filter(r => r[4] !== undefined && r[4] === o.raum); K.push({ m, s: f ? f.s : massstab(raum.length > 1 ? raum : je[m]), p: raum.length ? raum : je[m], raum: raum.length > 0 }); }
    let best = null; for (const e of K) { const n = naechster(e.p, o); if (n && (!best || (e.raum || false) > best.raum || (e.raum || false) === best.raum && n.d < best.d)) best = { d: n.d, r: n.r, m: e.m, s: e.s, raum: e.raum || false }; }
    if (best) return { m: best.m, x: best.r[2] + best.s * (o.x - best.r[0]), y: best.r[3] + best.s * (o.y - best.r[1]) };
  }
  let P = G.gebiet[k] || []; if (!P.length) return null; if (P.some(p => p[0] !== G.erste)) P = P.filter(p => p[0] !== G.erste);
  const zahl = {}; P.forEach(p => { zahl[p[0]] = (zahl[p[0]] || 0) + 1; }); const m = Object.keys(zahl).sort((a, b) => zahl[b] - zahl[a])[0], Q = P.filter(p => p[0] === m), K = G.karten.find(e => e.name === m); if (!K) return null;
  // Alle Pins dicht beieinander: Dort ist man ungefähr. Sonst nur die Karte zeigen
  const mit = i => (Math.min(...Q.map(q => q[i])) + Math.max(...Q.map(q => q[i]))) / 2, x = mit(1), y = mit(2); return Q.every(q => Math.hypot(q[1] - x, q[2] - y) < Math.max(K.w, K.h) * 0.08) ? { m, x, y } : { m };
}
// Anzeige fürs Paket: "Karte Spalte Zeile" bzw. "Karte"
function text(G, t) {
  const K = t && G.karten.find(e => e.name === t.m); if (!K) return ""; if (t.x === undefined) return String(K.nr); const i = Math.floor(t.x / K.s), j = Math.floor(t.y / K.s);
  return i < -1 || j < -1 || i > K.nx || j > K.ny ? String(K.nr) : [K.nr, Math.min(K.nx - 1, Math.max(0, i)), Math.min(K.ny - 1, Math.max(0, j))].join(" ");
}
// Ein Tracker-Lauf: neu(orte, ort) nach jeder Meldung aus dem Spiel -> Anzeige. datei: was in diesem Spiel gelernt wurde
function lauf(G, datei) {
  let wissen = {}, alt = null, ort = null; try { wissen = JSON.parse(fs.readFileSync(datei, "utf8")); } catch (e) {}
  return (orte, o) => {
    if (o !== undefined) ort = o;
    if (orte !== undefined) {
      const jetzt = new Set(orte.split(" ").filter(x => x && x[0] !== "-")), neu = alt ? [...jetzt].filter(n => !alt.has(n)) : []; alt = jetzt;
      if (neu.length === 1 && ort && ort.x !== undefined) { // mehrere auf einmal: anderer Spielstand oder ein Geschenk
        const P = (G.orte[neu[0]] || []).filter(p => p[0] !== G.erste), k = GEBIET[G.key], u = String(ort.u || ort.k), W = wissen[u] = wissen[u] || [];
        if (P.length === 1 && k) { const [m, px, py] = P[0], e = [m, Math.round(ort.x), Math.round(ort.y), px, py]; if (ort.raum !== undefined) e.push(ort.raum); const i = W.findIndex(w => w[0] === m && w[3] === px && w[4] === py && w[5] === e[5]); if (i >= 0) W.splice(i, 1); W.push(e); if (W.length > 60) W.shift();
          try { fs.mkdirSync(path.dirname(datei), { recursive: true }); fs.writeFileSync(datei, JSON.stringify(wissen)); } catch (x) {} }
      }
    }
    return ort ? text(G, finde(G, wissen, ort)) : "";
  };
}
module.exports = { fuer, finde, text, lauf, groesse, MM_SZENE };
