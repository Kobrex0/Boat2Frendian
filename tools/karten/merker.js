// Woran man im Spielstand erkennt, dass ein Fundort erledigt ist. Schreibt je Spiel { Pfad des Fundorts: "Stelle Stelle …" } (alle müssen zutreffen).
// Quellen: die PopTracker-Pakete (Nummer -> Pfad) und die Listen der Archipelago-Welten (Nummer -> Stelle im Spielstand). Es wird nur Text gelesen, nichts davon ausgeführt.
//   Ocarina of Time, Majora’s Mask (JSON-Spielstand): c<Szene>.<Bit> Truhe, k… aufgehoben, g<Gebiet>.<Bit> goldene Skulltula, e/i/n<Wort>.<Bit> eventChkInf/itemGetInf/infTable, h<Nr>.<Bit> highScores, p<Punkte> große Poes
//   Majora’s Mask außerdem: s<Szene>.<Bit> Schalter, w<Nr>.<Bit> weekEventReg, o<Bit> Eulenstatue, f<1–4> Belohnung der Großen Fee des Tempels; „a|b“: eins davon reicht
//   A Link Between Worlds, Four Swords Adventures: siehe unten
//   alle anderen: <Stelle hex>:<Maske hex>, gelesen wie in trackerread.js (ORTE) beschrieben
"use strict";
const fs = require("fs"), path = require("path");
module.exports = function merker(key, P, orte) {
  const W = "z_Archipelago/worlds/", rd = f => fs.readFileSync(path.join(P, f), "utf8"), hx = n => n.toString(16), out = {};
  // Zeilen „[Nummer] = {"@Pfad", …}“; ein Pfad kann mehrere Nummern haben (mehrere Truhen an einem Ort)
  const lesen = (f, nummer) => { const m = {}; for (const l of rd(f).split(/\r?\n/)) { if (/^\s*--/.test(l)) continue; const x = l.match(/\[(.+?)\]\s*=\s*(.*)/); if (!x) continue; const n = nummer(x[1]); if (n === null) continue;
    for (const y of x[2].matchAll(/"@([^"]+)"/g)) { const p = y[1]; (m[p] = m[p] || new Set()).add(n); } } return m; };
  const zahl = s => (/^(0x[0-9a-f]+|\d+)$/i.test(s.trim()) ? Number(s) : null);
  const setze = (map, stelle) => { for (const p in orte) { const N = map[p]; if (!N) continue; const s = [...N].map(stelle); if (s.every(Boolean)) out[p] = [...new Set(s.flatMap(x => x.split(" ")))].join(" "); } };

  if (key === "oot") {
    const map = lesen("Brian0255_ship-of-harkinian-ap-tracker/scripts/autotracking/location_mapping.lua", zahl), en = {}, name = {}, check = {};
    for (const m of rd("z_AP-SoH/worlds/oot_soh/Enums.py").matchAll(/^\s+([A-Z0-9_]+) = "([^"]+)"/gm)) en[m[1]] = en[m[1]] || m[2];
    for (const m of rd("z_AP-SoH/worlds/oot_soh/Locations.py").matchAll(/Locations\.(\w+):\s*SohLocData\((\d+)/g)) name[+m[2]] = en[m[1]] || m[1];
    const n = s => s.toLowerCase().replace(/['’\-()]/g, " ").replace(/\bmidos?\b/g, "mido").replace(/s\b/g, "").replace(/[^a-z0-9]/g, "");
    for (const m of rd("z_Archipelago/data/lua/connector_oot.lua").matchAll(/^\s*checks\["([^"]+)"\]\s*=\s*(\w+)\(([^)]*)\)/gm)) check[n(m[1])] = [m[2], ...m[3].split(",").map(Number)];
    const byte = (z, o, b) => z + (o >> 1) + "." + ((o & 1 ? 0 : 8) + b);
    const ART = { chest_check: (a, b) => "c" + a + "." + b, on_the_ground_check: (a, b) => "k" + a + "." + b, boss_item_check: a => "k" + a + ".31", skulltula_check: (a, b) => "g" + a + "." + b, event_check: (a, b) => "e" + a + "." + b, item_get_info_check: (a, b) => byte("i", a, b), info_table_check: (a, b) => byte("n", a, b) };
    // andere Namen, oder im normalen Spiel eine andere Stelle als im Randomizer (HarbourMasters/Shipwright: z_en_dns.c, z_en_tk.c, z_en_gb.c, location_list.cpp)
    const HAND = { "LH Child Fishing": "h2.10", "LH Adult Fishing": "h2.11", "Market 10 Big Poes": "p1000", "HF Deku Scrub Grotto": "i0.11", "LW Deku Scrub Near Bridge": "n25.2", "LW Deku Scrub Grotto Front": "n25.3", "Graveyard Dampe Gravedigging Tour": "i1.12",
      "GC Darunias Joy": "", "DMC Great Fairy Reward": "", "DMT Great Fairy Reward": "", "OGC Great Fairy Reward": "", "LH Sun": "",
      "GF 1 Torch Carpenter": "k12.12", "GF Double Cell Carpenter": "k12.15", "GF Dead End Carpenter": "k12.10", "GF Steep Slope Carpenter": "k12.14", "GF Freed All Carpenters": "e9.0 e9.1 e9.2 e9.3",
      "Deku Tree Queen Gohma Heart Container": "k17.31", "Dodongos Cavern King Dodongo Heart Container": "k18.31", "Jabu Jabus Belly Barinade Heart Container": "k19.31", "Forest Temple Phantom Ganon Heart Container": "k20.31", "Fire Temple Volvagia Heart Container": "k21.31",
      "Water Temple Morpha Heart Container": "k22.31", "Spirit Temple Twinrova Heart Container": "k23.31", "Shadow Temple Bongo Bongo Heart Container": "k24.31", "LW Deku Theater Skull Mask": "i1.14", "LW Deku Theater Mask of Truth": "i1.15", "Market Shooting Gallery": "i0.13",
      "HC GS in Tree": "g14.2", "HF GS Stone Bridge Tree Grotto": "g10.1", "Kak GS Guards House": "g16.1", "HC OGC GS": "g14.0", "Shadow Temple GS Like Like Room": "g7.3", "Graveyard Hookshot Chest": "c72.0", "Ganon's Castle Tower Boss Key Chest": "c10.11" };
    setze(map, i => { const t = name[i]; if (!t) return ""; if (t in HAND) return HAND[t]; const c = check[n(t)]; return c && ART[c[0]] ? ART[c[0]](...c.slice(1)) : ""; });
  }
  if (key === "mm") {
    setze(lesen("G4M3RL1F3_Majoras-Mask-AP-PopTracker-Pack/scripts/autotracking/location_mapping.lua", zahl), i => { const a = i >> 16, s = (i >> 8) & 255, b = i & 255; return b < 32 && s < 0x78 ? (a === 6 ? "c" : a === 5 ? "k" : "") && (a === 6 ? "c" : "k") + s + "." + b : ""; });
    // Was das Paket nicht oder nur für den Randomizer kennt. Quelle: HarbourMasters/2ship2harkinian (2s2h/Rando/StaticData/Checks.cpp, z64save.h); bevorzugt Merker, die den Dreitageszyklus überstehen
    const HAND = { "Clock Town": { "South Clock Town Business Scrub/Moon's Tear Trade": "w17.7", "Clock Town Postbox/Interact with Postman's Hat equipped": "w81.3", "North Clock Town - Bombers/Hide-and-Seek": "w84.7|w70.5", "Deku Playground/Win All Days": "w14.7", "Keaton/Keaton Quiz": "w79.7",
        "Mayor's Residence (10 AM - 10 PM)/Couple's Mask on Mayor": "w60.4|w70.6", "Honey and Darling (6 AM - 10 PM)/Win All Days": "w22.7", "Town Shooting Gallery (6 AM - 10 PM)/Score 40-49 Points": "w59.5", "Town Shooting Gallery (6 AM - 10 PM)/Score Perfect 50 Points": "w32.2",
        "Treasure Game (6 AM - 10 PM)/Chest (Human)": "s23.4", "Treasure Game (6 AM - 10 PM)/Chest (Goron)": "s23.1", "Treasure Game (6 AM - 10 PM)/Chest (Zora)": "s23.2", "Treasure Game (6 AM - 10 PM)/Chest (Deku)": "s23.3",
        "Stock Pot Inn/Reservation (Day 1: 1 to 4 PM)": "w75.4|w68.4", "Stock Pot Inn/Midnight Meeting (Night 1: 12 to 6 AM)": "w50.5|w68.7", "Stock Pot Inn/Midnight Toilet Hand": "w90.7|w71.0", "Stock Pot Inn/Granny Story #1": "w50.1|w71.1", "Stock Pot Inn/Granny Story #2": "w50.2|w71.2",
        "Stock Pot Inn/Anju and Kafei (Final Night: 4:30 AM)": "w51.6|w72.2", "Milk Bar (10 PM - 6 AM)/Priority Mail to Aroma (Final Night)": "w57.2|w57.3", "Rosa Sisters/Rosa Sisters (Night 1 - 2)": "w75.7|w77.2|w70.7", "Clock Town Bank/Deposit 200 Rupees": "w10.3|w59.6", "Clock Town Bank/Deposit 500 Rupees": "w59.7", "Clock Town Bank/Deposit 1000 Rupees": "w59.3|w60.0",
        "Swordsman School/Expert Course": "w63.5", "Post Office/Postman Counting (Day 1: 3 PM - Midnight)": "w77.0|w71.3", "Laundry Pool/Musician (Night 1 - 2)": "w38.6|w72.6", "Laundry Pool Frog/Frog": "w33.1|w35.7", "Curiosity Shop Backroom/Kafei's Request (Day 2, 4:30 PM)": "w50.7|w69.1", "Curiosity Shop Backroom/Curiosity Shop Salesman #2 (Final Day, 1 PM - 9 PM)": "w70.2" },
      Dungeons: { "Woodfall Temple/Miniboss Frog": "w32.6|w35.7", "Great Bay Temple/Miniboss Frog": "w32.7|w35.7", "Woodfall Temple/Heart Container": "k31.31", "Snowhead Temple/Heart Container": "k68.31", "Great Bay Temple/Heart Container": "k95.31", "Inverted Stone Tower Temple/Heart Container": "k54.31" },
      "Great Bay": { "Research Lab/Feeding Lab Fish": "w56.1", "Fisherman Island/Fisherman Game": "w82.4", "Waterfall Rapids/Beaver Bros. Race 1": "w23.7|w93.0", "Waterfall Rapids/Beaver Bros. Race 2": "w25.0", "Zora Hall/Deed Trade (as Goron)": "w62.2", "Zora Hall/Evan's Song": "w39.5", "Pinnacle Rock/Seahorse Heart Piece": "w32.0" },
      Ikana: { "Road to Ikana Stone Soldier/Stone Soldier": "w41.6|w72.5", "Near Thief's Hideout Entrance/Deed Trade (as Zora)": "w62.5", "Spirit House/Poe Sisters": "w54.6" },
      "Romani Ranch": { "Mamamu Yan's Doggy Racetrack/Doggy Race": "w8.5", "Romani Ranch Outside/Aliens": "w22.1" },
      Snowhead: { "Mountain Village/Spring Frog Choir HP": "w35.7", "Goron Racetrack/Race Prize": "w41.3", "Goron Village/Deed Trade (as Deku)": "w61.7" },
      "Southern Swamp": { "Swamp Shooting Gallery/Score 2120 Points": "w59.4", "Swamp Shooting Gallery/Score 2180 Points": "w32.1", "Tingle Southern Swamp/Woodfall Map Purchase": "w35.1", "Swamp Business Scrub/Deed Trade (as Human)": "w61.4", "Swamp Tourist Center/Boat Archery": "w26.6", "Swamp Tourist Center/Good Picture (Big Octo)": "w87.2", "Kotake Item/Kotake Item": "w12.4", "Southern Swamp Frog/Frog": "w33.0|w35.7", "Deku Shrine/Butler Race": "w93.1" },
      "Termina Field": { "Astral Observatory/Moon's Tear": "w74.6", "Business Scrub Grotto/Purchase Heart Piece": "w53.1", "Termina Gossip Stones/Reward": "w90.4" } };
    for (const g in HAND) for (const n in HAND[g]) { const p = g + "/" + n; if (!(p in orte)) throw new Error("mm: " + p); out[p] = HAND[g][n]; }
    // Verirrte Feen ohne Truhe: Nummer 0x01<Szene><Bit>, ab Bit 32 zählen die Schalter. Hat man die Belohnung der Großen Fee, sind alle des Tempels erledigt
    const T = { 27: 1, 33: 2, 73: 3, 22: 4, 24: 4 }, fee = lesen("G4M3RL1F3_Majoras-Mask-AP-PopTracker-Pack/scripts/autotracking/location_mapping.lua", zahl);
    for (const p in orte) {
      const n = [...(fee[p] || [])][0], s = (n >> 8) & 255, b = n & 255; if (n >> 16 === 1 && s in T) out[p] = (b < 32 ? "k" : "s") + s + "." + b;
      const m = /^fairy[1-4]$/.test([].concat(orte[p])[1]) && /^[cks](\d+)\.\d+$/.exec(out[p] || ""); if (m) out[p] += "|f" + T[m[1]];
    }
  }
  if (key === "tloz") { // Raumzustand ab 0x067F: Oberwelt, Labyrinthe 1–6, Labyrinthe 7–9; 0x10 = Item geholt
    const t = rd(W + "tloz/Locations.py"), blk = n => { const o = {}, m = t.match(new RegExp("^" + n + " = \\{([\\s\\S]*?)^\\}", "m")); for (const x of m[1].matchAll(/^\s*"([^"]+)":\s*(0x\w+)/gm)) o[x[1]] = Number(x[2]); return o; };
    const ow = blk("major_location_offsets"), u1 = blk("floor_location_game_offsets_early"), u2 = blk("floor_location_game_offsets_late"), st = {};
    for (const [o, z] of [[ow, 0], [u1, 0x80], [u2, 0x100]]) for (const k in o) st[k] = hx(z + o[k]) + ":10";
    // die Nummern ab 7000 zählen die Namen in der Reihenfolge der Listen durch: Oberwelt, dann die Labyrinthe
    const liste = n => [...t.match(new RegExp("^" + n + " = \\[([\\s\\S]*?)^\\]", "m"))[1].matchAll(/"([^"]+)"/g)].map(x => x[1]), namen = liste("major_locations").concat(liste("level_locations"));
    const map = lesen("Br00ty_tloz_brooty/scripts/autotracking/location_mapping.lua", zahl), kurz = {};
    // „Overworld/Moon (D2)/Key Drop (Ropes West)“ heißt auf der Karte des Labyrinths „Moon (D2)/Ropes West/Key Drop“
    for (const p in map) { const [, a, b] = p.split("/"), d = b.match(/^(\w+ Drop) \((.*)\)$/); kurz[a + "/" + (d ? d[2] + "/" + d[1] : b)] = map[p]; }
    for (const p in orte) if (!map[p]) { const [a, b, c] = p.split("/"), d = b.replace(/ \((Bomb|Key|Rupee)\)$/, ""); map[p] = / Drop$/.test(c) ? kurz[a + "/" + d + "/" + c] : kurz[a + "/" + b]; }
    setze(map, i => st[namen[i - 7000]] || "");
  }
  if (key === "alttp") {
    const t = rd(W + "alttp/Client.py"), nr = {}, st = {};
    for (const m of rd(W + "alttp/Regions.py").matchAll(/^\s*(?:'((?:[^'\\]|\\.)+)'|"([^"]+)"):\s*\((0x[0-9a-f]+)(?:,\s*(0x[0-9a-f]+))?/gm)) nr[(m[1] || m[2]).replace(/\\'/g, "'")] = Number(m[3]);
    const blk = n => { const o = {}; for (const m of t.match(new RegExp("^" + n + " = \\{([\\s\\S]*?)\\}", "m"))[1].matchAll(/(?:'([^']+)'|"([^"]+)"):\s*\(?(0x[0-9a-f]+)(?:,\s*(0x[0-9a-f]+))?/gi)) o[m[1] || m[2]] = [Number(m[3]), Number(m[4])]; return o; };
    const zwei = (a, m) => (m > 255 ? hx(a + 1) + ":" + hx(m >> 8) : hx(a) + ":" + hx(m)), nimm = (n, f) => { const o = blk(n); for (const k in o) if (nr[k] !== undefined) st[nr[k]] = f(...o[k]); };
    nimm("location_table_uw", (r, m) => zwei(r * 2, m)); nimm("location_table_ow", s => hx(0x280 + s) + ":40"); nimm("location_table_npc", m => zwei(0x410, m)); nimm("location_table_misc", (a, m) => zwei(a, m));
    setze(lesen("StripesOO7_alttp-ap-poptracker-pack/scripts/autotracking/location_mapping.lua", zahl), i => st[i] || "");
  }
  if (key === "ladx") { // Raumzustand ab 0xD800, Farben-Labyrinth ab 0xDDDA; 0x10 = Item geholt
    const EXTRA = { 0x302: 0x5E2, 0x306: 0x5E6, 0x307: 0x5E7, 0x308: 0x5E8, 0x30F: 0x5EF, 0x311: 0x5F1, 0x314: 0x5F4 }, NICHT = new Set([0x1F5, 0x2A1, 0x2A2, 0x2A3, 0x2A7, 0x223, 0x169, 0x2E9, 0x2FD, 0x301, 0x0F2]);
    setze(lesen("Ishigh1_LADX_AP_Poptracker/scripts/autotracking/location_mapping.lua", zahl), i => { const r = i - 1e7; if (r < 0 || r >= 1000 || NICHT.has(r)) return ""; const a = EXTRA[r] !== undefined ? EXTRA[r] : r < 0x300 ? r : -1; return a < 0 ? "" : hx(a) + ":10"; });
  }
  if (key === "oos" || key === "ooa") { // Raumzustand ab 0xC700 und Einkäufe um 0xC640: hier als Adresse minus 0xC600
    const teil = (a, m) => (a >= 0xC600 && a < 0xCB00 && m ? hx(a - 0xC600) + ":" + hx(m) : "");
    const oos = s => { const m = s.match(/LocationID\(([^)]*)\)?/); if (!m) return null; const [r, f, b] = m[1].split(",").map(x => zahl(x)); let a = f; if (a === null || a === undefined) { let x = r; if (x === null) return null; if (x >= 0x600) x -= 0x200; if (x >= 0x300) x -= 0x100; if (x >= 0x200) x -= 0x100; a = 0xC700 + x; } return a * 256 + (b || 0x20); };
    setze(key === "oos" ? lesen("OmegaZeron_Oracle-of-Seasons-AP-Poptracker-Pack/scripts/autotracking/location_mapping.lua", oos) : lesen("Dranzior_ooa_brooty/scripts/autotracking/generated/location_define.lua", zahl), i => teil(i >> 8, i & 255));
  }
  if (key === "tmc") { // Stellen im Spielstand (im Speicher ab 0x02002A40)
    const map = {}; for (const f of ["emo", "pop"]) { const p = "deoxis9001_tmcrando_maptracker_deoxis/" + f + "/scripts/autotracking/autotracking.lua"; if (!fs.existsSync(path.join(P, p))) continue; const t = rd(p).replace(/--.*$/gm, "");
      for (const m of t.matchAll(/updateSectionFlag\(\s*segment,\s*"@([^"]+)",\s*(0x\w+),\s*(0x\w+)\s*\)/g)) map[m[1]] = [[m[2], m[3]]];
      for (const m of t.matchAll(/updateDecreaseCount\(\s*segment,\s*"@([^"]+)",\s*\{([\s\S]*?\})\s*\}\s*\)/g)) map[m[1]] = [...m[2].matchAll(/\{\s*(0x\w+),\s*(0x\w+)\s*\}/g)].map(x => [x[1], x[2]]); }
    for (const p in orte) if (map[p]) out[p] = map[p].map(([a, m]) => hx(Number(a) - 0x2002A40) + ":" + hx(Number(m))).join(" ");
  }
  const feld = (t, i) => { let d = 0, k = i; for (; k < t.length; k++) { if (t[k] === "(") d++; else if (t[k] === ")" && --d === 0) break; } return t.slice(i + 1, k); };
  if (key === "ww") { // Stelle ab Beginn des Spielstands; Szenen je 0x24 Byte ab 0x380 (Truhen, Schalter, …, aufgehoben), Schatzkarten ab 0xF4
    const t = rd(W + "tww/Locations.py").replace(/^\s*#.*$/gm, ""), st = {}, insel = {}, B = 0x803C4C08, w32 = (a, b) => hx(a + 3 - (b >> 3)) + ":" + hx(1 << (b & 7));
    for (const m of t.slice(t.indexOf("ISLAND_NAME_TO_SALVAGE_BIT")).matchAll(/"([^"]+)":\s*(\d+)/g)) insel[m[1]] = +m[2];
    for (const m of t.matchAll(/^    "([^"]+)": TWWLocationData\(/gm)) {
      const [code, , , stage, art, bit, adr] = feld(t, m.index + m[0].length - 1).split(",").map(x => x.trim()), s = Number(stage), b = Number(bit), a = Number(adr) - B, o = 0x380 + s * 0x24, T = (art || "").split(".")[1];
      const v = T === "CHEST" ? w32(o, b) : T === "PCKUP" ? w32(o + 0x14, b) : T === "SWTCH" ? hx(o + 13 - (b >> 3)) + ":" + hx(1 << (b & 7)) : T === "EVENT" ? hx(a) + ":" + hx(1 << b) : T === "BOCTO" ? hx(a + 1 - (b >> 3)) + ":" + hx(1 << (b & 7)) : "";
      st[Number(code)] = T === "CHART" ? (x => hx(0xF4 + 7 - (x >> 3)) + ":" + hx(1 << (x & 7)))(insel[m[1].replace(/ - Sunken Treasure.*$/, "")]) : v;
    }
    Object.assign(st, { 21: "6e8:6", 165: "6d2:3", 166: "6d0:3", 174: "6c1:3", 221: "636:40 641:f" }); // Lenzos Gehilfe, drei Briefe (abgeschickt und gelesen), alle Tingle-Statuen
    setze(lesen("Mysteryem_ww-poptracker/scripts/autotracking/location_mapping.lua", zahl), i => st[i - 0x238000] || "");
  }
  if (key === "tp") { // Stelle ab Beginn des Spielstands; Gebiete je 0x20 Byte ab 0x1F0
    const t = rd("z_Twilight_Princess_apworld/Locations.py"), node = {}, st = {};
    for (const m of t.slice(t.indexOf("class NodeID")).matchAll(/^    (\w+) = (0x\w+)$/gm)) if (!(m[1] in node)) node[m[1]] = Number(m[2]);
    for (const m of t.matchAll(/^    "([^"]+)": TPLocationData\(/gm)) { const f = feld(t, m.index + m[0].length - 1), g = n => (f.match(new RegExp("\\b" + n + "=([\\w.]+)")) || [])[1], o = Number(g("offset")), b = Number(g("bit")), r = (g("region") || "").replace("NodeID.", "");
      if (!(o >= 0) || !b) continue; const typ = g("type"); if (typ === "TPLocationType.Region" && r in node) st[Number(g("code"))] = hx(0x1F0 + node[r] * 0x20 + o) + ":" + hx(b); else if (typ === "TPLocationType.Flag") st[Number(g("code"))] = hx(o) + ":" + hx(b); }
    setze(lesen("Kizugaya_TPRAP_poptracker/scripts/location_mapping.lua", s => { const m = s.match(/^BASE \+ (\d+)$/); return m ? +m[1] : null; }), i => st[i] || "");
  }
  if (key === "ss") { // Stelle ab Beginn der Story-Merker (0x100 Byte), danach die Szenen-Merker. Merker ab 900 benutzt nur der Randomizer
    const t = rd("Battlecats59_SS_APWorld/Locations.py"), st = {}, szene = {};
    for (const m of rd("Battlecats59_SS_APWorld/SSClientUtils.py").matchAll(/^    "([^"]+)": (0x80956[0-9A-F]{3}|0x80957[0-9A-F]{3}),/gm)) szene[m[1]] = Number(m[2]) - 0x80956EC8 + 0x100;
    for (const m of t.matchAll(/SSLocData\(\s*(\d+),([\s\S]*?)^    \),/gm)) {
      const x = m[2].match(/SSLocCheckedFlag\.(\w+),\s*(0x\w+),\s*(0x\w+),\s*(?:"([^"]+)"|(0x\w+)),?\s*\],?\s*(?:#(.*))?/); if (!x) continue; const nr = Number((/Flag (\d+)/.exec(x[6] || "") || [])[1] || 999);
      if (x[1] === "SCENE" && x[4] in szene) st[m[1]] = hx(szene[x[4]] + Number(x[2])) + ":" + hx(Number(x[3])); else if (x[1] === "STORY" && nr < 900 && !/Repurposed/.test(x[6])) st[m[1]] = hx(Number(x[5]) + Number(x[2]) - 0x805A9AD8) + ":" + hx(Number(x[3]));
    }
    setze(lesen("taarna23_SkywardSword_Germ/scripts/autotracking/location_mapping.lua", zahl), i => st[i - 98000] || "");
  }
  if (key === "albw") { // v<Nr> Ereignis, g<Gebiet>.<Nr> Gebiets-Merker
    const DUNG = { EP: "Eastern Palace", HG: "House of Gales", TH: "Tower of Hera", HC: "Hyrule Castle", PD: "Dark Palace", SP: "Swamp Palace", SW: "Skull Woods", TT: "Thieves' Hideout", TR: "Turtle Rock", DP: "Desert Palace", IR: "Ice Ruins", LC: "Lorule Castle" };
    const st = {}, map = lesen("guigui0246_albw-ap-poptracker/scripts/autotracking/location_mapping.lua", s => { const m = s.match(/^BASE \+ (\d+)$/); return m ? +m[1] : null; });
    for (const m of rd("randomsalience_albw-archipelago/Locations.py").matchAll(/LocationData\((\d+), (\d+|None), (\d+), "([^"]+)"/g)) {
      st[m[1]] = m[2] === "None" ? "v" + m[3] : "g" + m[2] + "." + m[3]; const d = m[4].match(/^\[(\w+)\] (.*)$/); if (!d || !DUNG[d[1]]) continue; // Labyrinthe: über den Namen
      for (const p in orte) if (p.startsWith(DUNG[d[1]] + "/") && p.split("/").slice(1, -1).some((x, i, a) => a.slice(i).join("/") === d[2])) map[p] = new Set([+m[1]]);
    }
    setze(map, i => st[i] || "");
  }
  if (key === "fsa") { // s<Bit> Stage geschafft; c/p<Stage>.<Stelle>.<Bit> Truhe bzw. Sockel in der Stage, in der man gerade ist (32-Bit-Wörter der Raum-Merker)
    const st = {}; let stage = 0;
    for (const l of rd("Drogebot_Archipelago-zfsa/worlds/zelda_fsa/static_logic.py").split("\n")) {
      const r = l.match(/ZfsaRegion\("[^"]+", (\d+), BASE_LOCATION_OFFSET\+(\d+)/); if (r) { stage = +r[1]; if (stage < 83) st[r[2]] = "s" + (((Math.floor(stage / 10) - 1) << 2) + stage % 10); }
      const m = l.match(/^\s*(Chest|Pedestal)\("[^"]+", BASE_LOCATION_OFFSET\+(\d+), LocationFlag\((\d+),(\d+),(\d+),(\d+)\)/); if (!m) continue; const [x, y, e, i] = m.slice(3).map(Number), o = y * 640 + x * 64 + e * 8;
      st[m[2]] = m[1] === "Chest" ? "c" + stage + "." + hx(o + 4 - 4 * (i >> 5)) + "." + (i & 31) : "p" + stage + "." + hx(o + 4 * (i >> 3)) + "." + (28 - ((i & 7) << 2));
    }
    setze(lesen("Drogebot_zfsa-poptracker/scripts/autotracking/location_mapping.lua", zahl), i => st[i - 379000] || "");
  }
  return out;
};
// Nur die Merker neu eintragen, ohne die Karten neu zu bauen: node merker.js <Ordner mit den Klonen> <spiel …>
if (require.main === module) { const [P, ...keys] = process.argv.slice(2); for (const k of keys) { const f = path.join(__dirname, "../../src/karten", k + ".json"), D = JSON.parse(fs.readFileSync(f, "utf8")), M = module.exports(k, P, D.orte); D.merker = Object.keys(D.orte).map(p => M[p] || ""); fs.writeFileSync(f, require("./format.js")(D)); console.log(k + ": " + D.merker.filter(Boolean).length + " von " + D.merker.length); } }
