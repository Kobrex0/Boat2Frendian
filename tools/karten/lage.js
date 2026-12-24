// Position der Spielfigur auf der Karte: Welche Stelle im Spiel liegt wo auf dem Kartenbild? Schreibt src/karten/lage.json (Aufbau siehe src/trackerlage.js).
// Aufruf: node lage.js <Ordner mit den Karten-Klonen> <Klon von HarbourMasters/Shipwright> <Klon von zeldaret/tmc>
// Ocarina of Time: Die Karten nennen je Pin die Namen aus dem Randomizer von Ship of Harkinian, und der kennt von Krügen, Kisten, Gras … die Koordinaten.
// The Minish Cap: Truhen und Kinstone-Stellen haben im Quelltext Koordinaten und denselben Merker wie der Pin.
// Spiele mit Räumen im Raster (Zelda 1, Link’s Awakening, Oracles): Der Pin nennt den Raum, der Rest ist gerechnet.
"use strict";
const fs = require("fs"), path = require("path"), KARTEN = require("../../src/karten.js"), SP = require("./spiele.js"), [P, SOH, TMC] = process.argv.slice(2);
const rd = f => fs.readFileSync(f, "utf8"), r1 = n => Math.round(n * 10) / 10, r5 = n => Number(n.toPrecision(5)), out = {};
const key = (o, k) => o[k] = o[k] || [];

// Maßstab: Die Karten zeigen alles von oben, Norden oben. Gesucht ist der Maßstab, zu dem die meisten Stellen passen. Räume eines Labyrinths liegen auf dem Bild oft auseinander
function massstab(L) {
  let best = null; const paare = [];
  for (const a of L) for (const b of L) { const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy; if (q < 300 * 300) continue; const px = b[2] - a[2], py = b[3] - a[3], s = (px * dx + py * dy) / q, d = (py * dx - px * dy) / q; if (s > 0 && Math.abs(d) < s * 0.06) paare.push([s, a]); }
  for (const [s, a] of paare) { const drin = L.filter(l => Math.hypot(a[2] + s * (l[0] - a[0]) - l[2], a[3] + s * (l[1] - a[1]) - l[3]) < 25); if (!best || drin.length > best.drin.length) best = { s, drin }; }
  return best;
}
{ // Ocarina of Time
  const Z = {}, nr = {}; for (const m of rd(SOH + "/soh/include/tables/scene_table.h").matchAll(/\/\* (0x\w+) \*\/ DEFINE_SCENE\(.*?(SCENE_\w+)/g)) nr[m[2]] = Number(m[1]);
  const R = SOH + "/soh/soh/Enhancements/randomizer/"; for (const f of fs.readdirSync(R)) if (f.endsWith(".cpp")) for (const m of rd(R + f).matchAll(/locationTable\[RC_(\w+)\]\s*=\s*Location::\w+\(([\s\S]*?)\);/g)) {
    const s = m[2].match(/\bSCENE_\w+/), t = m[2].match(/TWO_ACTOR_PARAMS\(\s*(-?\w+),\s*(-?\w+)\)/); if (s && t && s[0] in nr && !/RCQUEST_MQ/.test(m[2])) Z[m[1].replace(/_/g, "")] = [nr[s[0]], Number(t[1]), Number(t[2])]; }
  const O = out.oot = {}, D = KARTEN.daten("Ocarina of Time"), d = path.join(P, SP.oot.q.dir), da = {};
  const geh = o => { const N = new Set((o.sections || []).flatMap(s => [].concat(s.access_rules || [], s.visibility_rules || []).flatMap(r => String(r).match(/\w+/g) || []).map(x => x.replace(/_/g, "")))), je = {};
    for (const n of N) if (Z[n]) key(je, Z[n][0]).push(Z[n]);
    for (const m of o.map_locations || []) if (m.map !== "Overworld") for (const s in je) { const L = je[s], mit = i => L.reduce((a, x) => a + x[i], 0) / L.length, x = mit(1), y = mit(2); if (L.every(l => Math.hypot(l[1] - x, l[2] - y) < 400)) key(da[m.map] = da[m.map] || {}, s).push([x, y, m.x, m.y]); }
    (o.children || []).forEach(geh); };
  for (const f of D.dateien.orte) KARTEN.json(rd(path.join(d, f))).forEach(geh);
  for (const m in da) for (const s in da[m]) { let L = da[m][s]; const b = +s === nr.SCENE_GROTTOS ? null : massstab(L), gut = b && b.drin.length >= 2; if (gut && b.drin.length >= L.length * 0.6 && b.drin.length > 2) L = b.drin; key(O, s).push([m, gut ? r5(b.s) : 0, L.map(l => l.map(r1))]); }
}
{ // The Minish Cap
  const eh = rd(TMC + "/data/map/entity_headers.s"), T = {}, gebiet = [], raeume = {}; let c = "";
  for (const l of eh.split("\n")) { const m = l.match(/^(\w+)::?/); if (m) T[c = m[1]] = []; else if (c && l.trim()) T[c].push(l.trim()); const a = l.match(/^\s*\.4byte Area_(\w+)\s*@ 0x(\w+)\s*$/); if (a) gebiet[parseInt(a[2], 16)] = a[1]; }
  for (const l of rd(TMC + "/data/map/room_headers.s").split("\n")) { const m = l.match(/^gAreaRoomHeaders_(\w+)::/), h = l.match(/room_header (\w+), (\w+)/); if (m) raeume[c = m[1]] = []; if (h) raeume[c].push([Number(h[1]) * 16, Number(h[2]) * 16]); }
  const baenke = [0, 0, 0x100, 0x200, 0x300, 0x400, 0x500, 0x5C0, 0x680, 0x740, 0x800, 0x8C0, 0x9C0, 0xA80], bank = [...rd(TMC + "/src/data/areaMetadata.c").matchAll(/^\s*\{ [^{}]*?, (\w+), \w+ \},/gm)].map(m => { const n = m[1].match(/LOCAL_BANK_(\w+)/); return n ? baenke[n[1] === "G" ? 0 : +n[1] + 1] : 0; }), F = {};
  gebiet.forEach((g, i) => (T["Area_" + g] || []).forEach((l, r) => { const R = l.replace(".4byte ", "").trim(), te = (T[R] || []).map(x => x.replace(".4byte ", "").trim()).find(x => /^TileEntities_/.test(x)), o = (raeume[g] || [])[r]; if (!te || !o) return;
    for (const x of T[te] || []) { const v = n => Number((x.match(new RegExp(n + "=(\\w+)")) || [])[1] || 0); if (![2, 3].includes(v("type"))) continue; const b = bank[i] + v("paramA"), p = v("paramC"); F[(0x25C + (b >> 3)).toString(16) + ":" + (1 << (b & 7)).toString(16)] = [i, o[0] + (p & 63) * 16 + 8, o[1] + (p >> 6) * 16 + 8]; } }));
  const O = out.tmc = {}; for (const [m, x, y, s] of pins("The Minish Cap")) { const f = s.split(" ").length === 1 && F[s]; if (!f) continue; const L = key(O, f[0]); let e = L.find(e => e[0] === m); if (!e) L.push(e = [m, 0, []]); e[2].push([f[1], f[2], x, y]); }
  for (const k in O) for (const e of O[k]) { const b = massstab(e[2]); if (b && b.drin.length > 1) e[1] = r5(b.s); }
  for (const k of [0, 2, 3, 4, 5, 6, 7, 9, 10, 11]) O[k] = [["map", r5(2108 / 3168), [[0, 0, 0, 0]]]]; // Oberwelt: ein gemeinsames Bild, 3168 Punkte hoch
}
function pins(n) { // [Karte, x, y, Merker]
  const D = KARTEN.daten(n), d = path.join(P, SP[KARTEN.SPIELE[n]].q.dir), k = KARTEN.umbauen(D, f => rd(path.join(d, f))), nm = {}, o = [], alle = new Set(D.karten.flatMap(x => x.kinder ? x.kinder.map(y => y.m) : [x.m]));
  alle.forEach(m => { nm[KARTEN.kartenName(m)] = m; }); k.locations.forEach(l => l.children.forEach(c => c.sections.forEach(s => { const e = k.orte[l.name + "/" + c.name + "/" + s.name]; if (e && e.s && !s.ref) c.map_locations.forEach(m => o.push([nm[m.map], m.x, m.y, e.s])); }))); return o;
}
// Räume im Raster: je Raum die linke obere Ecke auf dem Bild
function raster(n, k, B, H, nur, raum) { const O = out[k] = out[k] || {}; for (const [m, x, y, s] of pins(n)) { if (!nur.test(m) || s.includes(" ")) continue; const r = raum(parseInt(s, 16), m); if (!r) continue; const [name, wx, wy] = r, L = key(O, name), e = [m, 1, [[wx, wy, Math.floor(x / B) * B, Math.floor(y / H) * H]]]; if (!L.some(z => z[0] === m && JSON.stringify(z[2]) === JSON.stringify(e[2]))) L.push(e); } }
raster("The Legend of Zelda", "tloz", 256, 176, /^level/, (o, m) => ["L" + m.slice(5), (o & 15) * 256, (((o - (o >= 0x100 ? 0x100 : 0x80)) >> 4) & 7) * 176]);
out.tloz.o = [["overworld", 1, [[0, 0, 0, 0]]]];
raster("Link’s Awakening", "ladx", 161, 129, /^dungeon/, o => ["r" + o.toString(16), 0, 0]);
out.ladx.o = [["overworld", 1.00625, [[0, 0, 0, 0]]]];
raster("Oracle of Seasons", "oos", 240, 176, /^(heros|gnarled|snakes|poison|dancing|unicorns)/, o => (o >= 0x300 ? ["r" + o.toString(16), 0, 0] : null));
out.oos.g0 = [["holodrum", 1, [[0, 0, 0, 0]]]];
raster("Oracle of Ages", "ooa", 240, 176, /^d\d/, o => (o >= 0x300 ? ["r" + o.toString(16), 0, 0] : null));
const gross = f => { const b = fs.readFileSync(path.join(P, SP.ooa.q.dir, f)); return b.readUInt32BE(16) / 2240; }; // 14 Räume breit
out.ooa.g0 = [["present", r5(gross("images/maps/Present.png")), [[0, 0, 0, 0]]]]; out.ooa.g1 = [["past", r5(gross("images/maps/Past.png")), [[0, 0, 0, 0]]]];
// ganze Welt auf einem Bild
out.alttp = { hell: [["Lightworld", 2007 / 4096, [[0, 0, 0, 0]]]], dunkel: [["Darkworld", 2007 / 4096, [[0, 0, 0, 0]]]] };
out.ww = { sea: [["seachart", 0.00085, [[0, 0, 297.5, 297.5]]]] };
fs.writeFileSync(path.join(__dirname, "../../src/karten/lage.json"), "{\n" + Object.entries(out).map(([k, v]) => JSON.stringify(k) + ": {\n" + Object.entries(v).map(([a, b]) => JSON.stringify(a) + ":" + JSON.stringify(b)).join(",\n") + "\n}").join(",\n") + "\n}\n");
for (const k in out) console.log(k, Object.keys(out[k]).length, Object.entries(out[k]).slice(0, 40).map(([a, L]) => a + ":" + L.map(e => e[1] + "/" + e[2].length).join("+")).join(" "));
