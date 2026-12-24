// Kleine Sammelsachen an Fundorten, die inhalt.js nicht kennt: liest aus offenen Projekten, was im normalen Spiel dort liegt.
// Braucht unter QUELLEN geklont (nur Text wird gelesen): wwrando (LagoLunatic), Randomizer-Web-Generator (zsrtp), ssrando (ssrando), oracles-randomizer-ng (Stewmath), LADX-Disassembly (zladx), 2ship2harkinian (HarbourMasters, nur mm/2s2h/Rando/StaticData).
// Ergebnis: { Pfad des Fundorts: [Item, Anzahl] }
"use strict";
const fs = require("fs"), path = require("path");
module.exports = function vanilla(key, P, orte, merker) { // merker: Stellen im Spielstand aus merker.js
  const Q = process.env.QUELLEN; if (!Q) throw new Error("QUELLEN fehlt");
  const rd = f => fs.readFileSync(path.join(P, f), "utf8"), rq = f => fs.readFileSync(path.join(Q, f), "utf8"), out = {}, W = "z_Archipelago/worlds/";
  const zeilen = (f, je) => { for (const l of rd(f).split(/\r?\n/)) { if (/^\s*--/.test(l)) continue; const x = l.match(/\[(.+?)\]\s*=\s*(.*)/); if (x) for (const y of x[2].matchAll(/"@([^"]+)"/g)) je(x[1], y[1]); } };
  const setze = (p, t, n) => { if (t && p in orte) out[p] = [t, n || 1]; };
  if (key === "ww") {
    const name = {}, was = {}; for (const m of rd(W + "tww/Locations.py").matchAll(/^    "([^"]+)": TWWLocationData\(\s*(\d+)/gm)) name[+m[2] + 0x238000] = m[1];
    for (const m of rq("wwrando/logic/item_locations.txt").matchAll(/^([^\s#][^\n]*):\n(?:  [^\n]*\n)*?  Original item: ([^\n]+)/gm)) was[m[1]] = m[2];
    const T = [[/^Piece of Heart/, "hp"], [/^Joy Pendant/, "joy"], [/^Treasure Chart/, "tcharts"], [/^Triforce Chart/, "trichart"], [/^Knight's Crest/, "crests"], [/^Empty Bottle/, "bottle"]];
    zeilen("Mysteryem_ww-poptracker/scripts/autotracking/location_mapping.lua", (n, p) => { const t = T.find(x => x[0].test(was[name[+n]] || "")); if (t) setze(p, t[1]); });
  }
  if (key === "tp") {
    const was = {}, geh = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) geh(f); else was[e.name.replace(/\.jsonc?$/, "")] = (fs.readFileSync(f, "utf8").match(/"itemId": *"([^"]+)/) || [])[1]; });
    geh(path.join(Q, "zsrtp_Randomizer-Web-Generator/Generator/World/Checks")); const n = s => s.toLowerCase().replace(/[^a-z0-9]/g, ""), HP = Object.keys(was).filter(k => was[k] === "Piece_of_Heart"), da = new Set();
    // Pfade: „…/Ort/Teil“, mal steht der Name im Ort, mal zusätzlich im Teil, in Dungeons fehlt der Name des Dungeons
    for (const p in orte) { const t = p.split("/").filter(Boolean), a = n(t[t.length - 1]), b = n(t.slice(-2).join("")), c = n(t[0] + t[t.length - 1]), h = HP.find(k => [a, b, c].includes(n(k))); if (h) { setze(p, "hp"); da.add(h); } }
    if (process.env.MEHR) console.log("  tp, Herzteile ohne Pin:", HP.filter(k => !da.has(k)).join(" | "));
  }
  if (key === "ss") {
    const was = {}, n = s => s.toLowerCase().replace(/[^a-z0-9]/g, ""), da = new Set();
    for (const m of rq("ssrando/checks.yaml").matchAll(/^([^\s#][^\n]*):\n(?: +[^\n]*\n)*? +original item: ([^\n#]+)/gm)) was[m[1]] = m[2].trim();
    const T = { "Heart Piece": ["hp"], "Gratitude Crystal Pack": ["crystals", 5] }, L = Object.keys(was).filter(k => T[was[k]]);
    for (const p in orte) { const t = p.split("/"), a = n(t.slice(1).join("")), b = n(t.join("")), h = L.find(k => [a, b].includes(n(k)) || n(k.replace(/^[^-]+ - /, "")) === n(t.slice(2).join("") || t[1])); if (h) { setze(p, ...T[was[h]]); da.add(h); } }
    if (process.env.MEHR) console.log("  ss, ohne Pin:", L.filter(k => !da.has(k)).join(" | "));
  }
  if (key === "oos" || key === "ooa") {
    const t = rq("Stewmath_oracles-randomizer-ng/randomizer/romdata/" + (key === "oos" ? "seasons" : "ages") + "_slots.yaml"), was = {}, zahl = s => (/^\s*0x[0-9a-f]+\s*$/i.test(s) ? Number(s) : NaN);
    for (const m of t.matchAll(/^([^\s#][^\n]*):\n((?:  [^\n]*\n)+)/gm)) { const r = m[2].match(/room: (0x\w+)/), w = m[2].match(/treasure: ([^\n#]+)/); if (r && w) (was[+r[1]] = was[+r[1]] || []).push(w[1].trim()); }
    const je = (r, p) => { const w = was[r]; if (!w || w.length !== 1) return; setze(p, w[0] === "piece of heart" ? "hp" : / ring( |$)/.test(w[0]) ? "rings" : ""); };
    if (key === "oos") zeilen("OmegaZeron_Oracle-of-Seasons-AP-Poptracker-Pack/scripts/autotracking/location_mapping.lua", (a, p) => je(zahl((a.match(/\(([^,)]*)/) || [])[1] || ""), p));
    else zeilen("Dranzior_ooa_brooty/scripts/autotracking/generated/location_define.lua", (a, p) => { let x = Number(a) >> 8; x -= 0xC700; je(x >= 0x300 ? x + 0x200 : x >= 0x200 ? x + 0x200 : x, p); });
  }
  if (key === "ladx") {
    const B = "LADX-Disassembly/src/data/", was = {}, rein = (r, w) => { (was[r] = was[r] || new Set()).add(w); };
    [["overworld", 0], ["indoors_a", 0x100], ["indoors_b", 0x200]].forEach(([f, o]) => {
      let i = 0; for (const l of rq(B + "chests/" + f + ".asm").split("\n")) { const m = l.match(/^\s+db\s+(.+?)\s*(;.*)?$/); if (m) m[1].split(",").forEach(x => { if (/CHEST_SEASHELL/.test(x)) rein(o + i, "shell"); i++; }); }
      if (i !== 256) throw new Error("ladx: Tabelle " + f + " hat " + i);
      const roh = rq(B + "entities/" + f + ".asm"); let r = -1; for (const l of roh.split("\n")) { const m = l.match(/^(?:Overworld|IndoorsA|IndoorsB)([0-9A-F]{2})Entities/); if (m) r = parseInt(m[1], 16); if (r >= 0 && /ENTITY_DROPPABLE_SECRET_SEASHELL/.test(l)) rein(o + r, "shell"); if (r >= 0 && /ENTITY_HEART_PIECE/.test(l)) rein(o + r, "hp"); }
    });
    const da = new Set(); zeilen("Ishigh1_LADX_AP_Poptracker/scripts/autotracking/location_mapping.lua", (a, p) => { const r = Number(a) - 1e7, w = was[r]; if (!w || !(p in orte)) return; da.add(r); setze(p, [...w][0]); });
    if (process.env.MEHR) console.log("  ladx, ohne Pin:", Object.keys(was).filter(r => !da.has(+r)).map(r => (+r).toString(16) + ":" + [...was[r]]).join(" "));
  }
  if (key === "mm") { // Truhen im Felsenturm-Tempel: Nummer der Truhe, umgedreht zählt der Tempel als Szene 24
    const nr = new Set([...rq("2ship2harkinian/mm/2s2h/Rando/StaticData/Checks.cpp").matchAll(/SCENE_INISIE_N,\s*FLAG_CYCL_SCENE_CHEST,\s*(0x\w+),\s*RI_STONE_TOWER_STRAY_FAIRY/g)].map(m => Number(m[1])));
    for (const p in orte) { const m = (merker[p] || "").match(/^c(22|24)\.(\d+)$/); if (m && nr.has(+m[2])) setze(p, "fairy4"); }
  }
  return out;
};
