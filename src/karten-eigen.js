// Karten für Spiele, für die es kein offenes PopTracker-Paket mit Karte gibt.
// Sieben Spiele bekommen Kartenbilder aus dem Spiel vom Zelda Wiki (WIKI), ohne Internet eine selbst gezeichnete Übersicht (SCHEMA, nicht maßstabsgetreu). Breath of the Wild die offene Weltkarte von zeldadungeon/maps.
// Ein Fundort ist hier immer ein Item (oder eine Stufe) aus tracker-defs.js, die Bedingung kommt also von dort.
"use strict";
const crypto = require("crypto"), T = require("./tracker-defs.js"), KLEIN = require("./karten-klein.js");
const kurz = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);

// flaechen: [Art, x, y, Breite, Höhe, Name], orte: [Name, x, y, Items], alles auf 1000 × 640. Items: „id“, „id:Stufe“ oder „id*Anzahl“ (Zähl-Items: bis 4 einzeln, darüber ein Pin mit Zahl)
const SCHEMA = {
  "Zelda II: The Adventure of Link": { t: "Hyrule", grund: "wasser", flaechen: [["wiese", 30, 40, 440, 330, "West-Hyrule"], ["berg", 60, 380, 360, 220, "Todesberg und Süden"], ["wiese", 540, 40, 430, 330, "Ost-Hyrule"], ["wald", 560, 385, 410, 220, "Süd-Ost-Hyrule"]], wege: [[470, 210, 540, 210]], orte: [
    ["Rauru", 90, 110, "shield"], ["Parapa-Palast", 380, 95, "candle p1"], ["Ruto", 90, 220, "jump"], ["Höhle bei Ruto", 235, 110, "trophy"], ["Saria", 235, 230, "life mirror"], ["Midoro-Palast", 90, 320, "glove p2"], ["Moruge-Sumpf", 235, 325, "medicine"], ["Mido", 380, 250, "fairy downstab"],
    ["Todesberg-Höhlen", 120, 450, "hammer"], ["Insel-Palast", 300, 530, "raft p3"], ["Nabooru", 600, 200, "fire water"], ["Labyrinth-Insel", 880, 210, "boots p4 child"], ["Darunia", 740, 100, "reflect upstab"], ["Palast im Meer", 600, 320, "flute p5"],
    ["Verstecktes Kasuto", 720, 440, "spell key"], ["Drei-Augen-Fels", 880, 460, "cross p6"], ["Alt-Kasuto", 610, 540, "thunder"], ["Großer Palast", 790, 560, "win"], ["Irgendwo in der Oberwelt", 740, 300, "hc*4 mc*4"]] },
  "Four Swords": { t: "Stages", grund: "wiese", flaechen: [["wald", 40, 60, 290, 330, "Meer der Bäume"], ["wasser", 355, 60, 290, 330, "Taluns Höhle"], ["berg", 670, 60, 290, 330, "Todesberg"], ["wolke", 250, 430, 500, 180, "Vaatis Palast"]], wege: [[185, 390, 420, 430], [500, 390, 500, 430], [815, 390, 580, 430]], orte: [
    ["Endgegner und Silberschlüssel", 80, 150, "s1"], ["3.000 Rubine", 80, 230, "g1"], ["5.000 Rubine", 80, 310, "h1"], ["Endgegner und Silberschlüssel", 395, 150, "s2"], ["3.000 Rubine", 395, 230, "g2"], ["5.000 Rubine", 395, 310, "h2"], ["Endgegner und Silberschlüssel", 710, 150, "s3"], ["3.000 Rubine", 710, 230, "g3"], ["5.000 Rubine", 710, 310, "h3"],
    ["Palasttor", 300, 520, "palace"], ["Vaati", 480, 520, "win"], ["Medaillen", 620, 520, "medal*10"]] },
  "Phantom Hourglass": { t: "Meer", grund: "wasser", flaechen: [["feld", 15, 15, 478, 298, "Nordwesten"], ["feld", 507, 15, 478, 298, "Nordosten"], ["feld", 15, 327, 478, 298, "Südwesten"], ["feld", 507, 327, 478, 298, "Südosten"]], wege: [], orte: [
    ["Insel Merkay", 330, 400, "sword:1 shield sword:2"], ["Tempel des Meereskönigs", 330, 480, "hourglass chart1 chart2 chart3 chart4 win"], ["Kanoneninsel", 70, 400, "cannon arm"], ["Insel des Feuers", 200, 400, "boomerang spirit1"], ["Insel Molida", 70, 540, "shovel bow spirit3 quiver:2"], ["Auf dem Meeresgrund", 200, 540, "sunkey"],
    ["Insel der Winde", 70, 90, "bombs spirit2"], ["Insel des Schmieds Zauz", 230, 90, "blade"], ["Geisterschiff", 370, 90, "ghostkey"], ["Frosch-Insel", 230, 210, "cyclone"], ["Goronen-Insel", 570, 400, "bombchu metal1 bchubag:1"], ["Eisinsel", 760, 400, "grapple metal2"],
    ["Toteninsel", 570, 90, "necklace"], ["Ruineninsel", 760, 90, "kingkey hammer metal3"], ["Beedles Schiffsladen", 370, 210, "quiver:1 bombbag:1"], ["Angler auf See", 760, 540, "rod fish*6"]] },
  "Spirit Tracks": { t: "Gebiete", grund: "wiese", flaechen: [["schnee", 30, 30, 330, 260, "Schneegebiet"], ["wald", 30, 330, 330, 280, "Waldgebiet"], ["berg", 640, 30, 330, 200, "Feuergebiet"], ["wueste", 640, 240, 330, 140, "Sandgebiet"], ["wasser", 640, 395, 330, 220, "Meeresgebiet"], ["feld", 385, 30, 230, 580, "Hyrule"]], wege: [[360, 160, 420, 200], [360, 460, 420, 420], [640, 130, 580, 200], [640, 310, 580, 310], [640, 500, 580, 440]], orte: [
    ["Turm der Geister", 430, 130, "rail1 rail2 rail3 rail4 rail5 sword:2 compass"], ["Schloss Hyrule", 430, 270, "sword:1 flute"], ["Reich der Finsternis", 430, 380, "win"], ["Beedles Luftladen", 430, 490, "bombs:1"], ["Aboda", 70, 540, "cannon shield:2 cloth"], ["Waldtempel", 70, 420, "whirl r1"], ["Hasen-Rettung", 220, 420, "net rabbits*50"],
    ["Schneetempel", 70, 130, "boomerang r2"], ["Meerestempel", 690, 480, "whip r3"], ["Piratenversteck", 840, 480, "bow:3"], ["Feuertempel", 690, 120, "bow:1 r4"], ["Goronen-Dorf", 840, 120, "freight bow:2"], ["Sandtempel", 690, 310, "sandwand r5 lightbow"], ["Stempelstationen", 220, 540, "stamps*20"], ["Lokomos und Luftsteine", 220, 210, "duets*5 songs*5"]] },
  "Tri Force Heroes": { t: "Schattenland", grund: "dunkel", flaechen: [["wald", 30, 40, 220, 170, "Wald-Welt"], ["wasser", 270, 40, 220, 170, "Fluss-Welt"], ["berg", 510, 40, 220, 170, "Vulkan-Welt"], ["schnee", 750, 40, 220, 170, "Eis-Welt"], ["feld", 30, 235, 220, 170, "Festungs-Welt"], ["wueste", 270, 235, 220, 170, "Dünen-Welt"], ["wiese", 510, 235, 220, 170, "Ruinen-Welt"], ["wolke", 750, 235, 220, 170, "Himmelreich"], ["feld", 30, 430, 940, 180, "Königreich Textilia"]], wege: [], orte: [
    ...["Wald", "Fluss", "Vulkan", "Eis", "Festung", "Dünen", "Ruinen", "Himmel"].map((n, i) => [n + ": 4 Level", 70 + (i % 4) * 240, i < 4 ? 130 : 325, "w" + (i + 1) + "*4"]), ["Höhle der Prüfungen", 90, 520, "den*8"], ["Madame Couture", 380, 520, "costumes*38"], ["Hexe", 925, 352, "win"]] },
  "Freshly-Picked Tingle’s Rosy Rupeeland": { t: "Rubinland", grund: "wasser", flaechen: [["wiese", 30, 340, 300, 270, "Lon-Lon-Wiese"], ["wueste", 350, 380, 290, 230, "Kap der Schätze"], ["wald", 30, 40, 300, 280, "Deku-Wald"], ["sumpf", 350, 40, 290, 320, "Zäher Sumpf"], ["berg", 660, 40, 310, 270, "Berg Desma"], ["wolke", 660, 330, 310, 280, "Turm und Ruinen"]], wege: [], orte: [
    ["Dukes Laden", 80, 460, "shovel"], ["Piratenversteck", 400, 500, "pirate ocarina"], ["Deku-Tempel", 80, 170, "deku"], ["Insekten-Höhle", 400, 190, "insect"], ["Desmas Labyrinth", 700, 140, "desma"], ["Feengarten", 830, 230, "fairy rupeekey"], ["Auros-Ruinen", 700, 440, "auros"], ["Onkel Rubins Turm", 830, 540, "win"], ["Händler und Truhen", 200, 560, "jar"], ["In allen Gebieten", 500, 300, "goods*30"]] },
  "Tingle’s Balloon Trip of Love": { t: "Bilderbuch", grund: "feld", flaechen: [["wiese", 40, 60, 280, 240, "Gelber Weg"], ["wald", 360, 60, 280, 240, "Wald"], ["wueste", 680, 60, 280, 240, "Fremde Länder"], ["wolke", 40, 340, 440, 260, "Dörfer und Städte"], ["dunkel", 520, 340, 440, 260, "Letzte Buchseite"]], wege: [[320, 180, 360, 180], [640, 180, 680, 180]], orte: [
    ["Kakashi", 90, 180, "kakashi"], ["Buriki", 410, 180, "buriki"], ["Lion", 730, 180, "lion"], ["Damen", 90, 460, "ladies*5"], ["Laden", 290, 460, "pad"], ["Ausgang", 570, 460, "win"]] },
};

// ---------- Umbau in dasselbe Format wie karten.js ----------
// orte: [{ name, x, y, items, mehr }], x/y in Bildpunkten. mehr = Bedingung, die zusätzlich gilt
// klein: statt items die kleinen Sammelsachen, [[Item, Text, Bedingung], …]; karte: Name einer der weiteren Karten, mehrKarten = { t, kinder: [{ t, n, groesse }] }
function bauen(name, titel, bild, orte, groesse, mehrKarten) { // id hält den Namen des Orts fest, wenn der Pin woanders liegt
  const G = T.all[name], BY = new Map(G.items.map(i => [i.id, i])), map = "b2f_" + kurz(name), regeln = [], O = {}, locations = [];
  const text = alts => alts.map(a => a.map(x => x.id + (x.n > 1 ? ":" + x.n : "")).join(",")).join("/"), regel = (id, n, mehr) => {
    const it = BY.get(id), nd = it.need[Math.min(n - 1, it.need.length - 1)], alts = !mehr ? nd : (nd.length ? nd : [[]]).map(a => a.some(x => x.id === mehr) ? a : a.concat({ id: mehr, n: 1 })), r = text(alts); let i = regeln.indexOf(r); if (i < 0) { i = regeln.length; regeln.push(r); } return i; };
  orte.forEach(o => {
    const L = "L" + kurz(name + "/" + (o.id || o.name + o.x + "," + o.y)), on = o.name.replace(/\//g, "⁄"), sections = [], teil = (t, id, n, stufe, zahl) => { t = t.replace(/\//g, "⁄"); const r = regel(id, stufe, o.mehr); sections.push({ name: t, item_count: zahl || 1, access_rules: ["$b2f|" + r] }); O[L + "/" + on + "/" + t] = zahl ? { r, id, n, m: true } : { r, id, n }; };
    (o.klein || []).forEach(([id, t, r]) => { if (!BY.has(id)) throw new Error(name + ": " + id); const x = text(T.expr(r)); let i = regeln.indexOf(x); if (i < 0) i = regeln.push(x) - 1; t = t.replace(/\//g, "⁄"); sections.push({ name: t, item_count: 1, access_rules: ["$b2f|" + i] }); O[L + "/" + on + "/" + t] = { r: i, id, n: 1 }; });
    if (o.items) o.items.split(" ").forEach(x => {
      const [, id, stufe, zahl] = /^(\w+)(?::(\d+))?(?:\*(\d+))?$/.exec(x), it = BY.get(id); if (!it) throw new Error(name + ": " + id);
      if (+zahl > 4) teil(it.names[0], id, 1, 1, +zahl); else if (zahl) for (let i = 1; i <= +zahl; i++) teil(it.names[0].replace(/, \d+ .*$/, "") + (+zahl > 1 ? " " + i : ""), id, 1, 1); else teil(it.names[(+stufe || 1) - 1] || it.names[0], id, +stufe || 1, +stufe || 1);
    });
    locations.push({ name: L, children: [{ name: on, map_locations: [{ map: o.karte ? map + "_" + o.karte : map, x: Math.round(o.x), y: Math.round(o.y) }], sections }] });
  });
  const M = mehrKarten ? mehrKarten.kinder : [];
  return { maps: [{ name: map, location_size: groesse, location_border_thickness: 3, img: "images/karte.png" }].concat(M.map(k => ({ name: map + "_" + k.n, location_size: k.groesse, location_border_thickness: 2, img: "images/karte_" + k.n + ".png" }))), bilder: [], dateien: [], zeichnen: bild, locations,
    reiter: [{ t: titel, m: map }].concat(mehrKarten ? [{ t: mehrKarten.t, kinder: M.map(k => ({ t: k.t, m: map + "_" + k.n })) }] : []), regeln, orte: O, quelle: null };
}
// Die Namen stehen mittig unter dem Pin: so weit einrücken, dass sie in ihrer Fläche bleiben (Schrift 14 px, umbrochen bei 150 px)
const ruecken = (S, [n, x, y, ...rest]) => { const f = S.flaechen.find(([, a, b, w, h]) => x >= a && x <= a + w && y >= b && y <= b + h), halb = Math.min(75, n.length * 4) + 10; return [n, f ? Math.max(f[1] + halb, Math.min(f[1] + f[3] - halb, x)) : x, y, ...rest]; };
const mitPlatz = name => Object.assign({}, SCHEMA[name], { orte: SCHEMA[name].orte.map(o => ruecken(SCHEMA[name], o)) });
const schema = name => { const S = mitPlatz(name); return bauen(name, S.t, { schema: Object.assign({ w: 1000, h: 640 }, S, { orte: S.orte.map(([n, x, y]) => [n, x, y]) }) }, S.orte.map(([n, x, y, items]) => ({ name: n, x, y, items })), 26); };

// ---------- Kartenbilder aus den Spielen, vom Zelda Wiki geladen (Nintendo-Material, liegt nur auf dem PC des Benutzers) ----------
// bild: eine Karte für alles, w/h = Größe im Tracker, aus = Ausschnitt [x, y, Breite, Höhe] des Bilds als Anteil, pins = Lage der Orte in der Reihenfolge von SCHEMA.
// felder: keine Gesamtkarte vorhanden, dafür je Fläche von SCHEMA ein Bild der Gegend.
const WIKI = {
  "Zelda II: The Adventure of Link": { bild: "TAoL Hyrule Map.png", w: 1173, h: 798, pins: [[327, 201], [423, 69], [63, 93], [225, 66], [99, 411], [117, 261], [262, 292], [410, 327],
    [111, 687], [393, 465], [681, 387], [1095, 213], [560, 225], [915, 387], [910, 525], [834, 597], [738, 637], [567, 465], [480, 735]] },
  "Four Swords": { bild: "FS Overworld.png", w: 1024, h: 704, pins: [[720, 410], [720, 480], [720, 550], [230, 410], [230, 480], [230, 550], [380, 80], [380, 150], [380, 220], [720, 130], [830, 150], [930, 130]] },
  "Phantom Hourglass": { bild: "PH Sea Chart.png", w: 1024, h: 768, pins: [[355, 475], [400, 535], [330, 650], [425, 700], [128, 605], [210, 520], [295, 250], [255, 45], [120, 250], [403, 190], [685, 650], [925, 490], [893, 115], [710, 185], [110, 100], [890, 620]] },
  "Spirit Tracks": { bild: "ST New Hyrule Map.png", w: 1024, h: 768, pins: [[512, 330], [378, 430], [62, 700], [450, 150], [230, 695], [190, 420], [95, 505], [125, 90], [930, 580], [560, 550], [832, 120], [730, 200], [875, 430], [330, 580], [75, 210]] },
  "Tri Force Heroes": { bild: "TFH Drablands Map.png", w: 1200, h: 620, aus: [0, .139, 1, .861], pins: [[500, 490], [840, 460], [350, 210], [810, 180], [980, 310], [190, 350], [210, 180], [500, 90], [250, 550], [590, 330], [610, 90]] },
  "Freshly-Picked Tingle’s Rosy Rupeeland": { felder: ["FPTRR Lon Lon Meadow.png", "FPTRR Cape Treasure.png", "FPTRR Deku Forest.png", "FPTRR Gooey Swamp.png", "FPTRR Mount Desma.png", "FPTRR Rupee Tower.png"] },
  "Tingle’s Balloon Trip of Love": { felder: ["RTBToL Page 1 Map.png", "RTBToL Page 4 Map.png", "RTBToL Train screenshot.png", "RTBToL Emerald City screenshot.png", "RTBToL Emerald City Map.png"] },
};
const wikiAdresse = f => { const n = f.replace(/ /g, "_"), h = crypto.createHash("md5").update(n).digest("hex"); return "https://cdn.wikimg.net/en/zeldawiki/images/" + h[0] + "/" + h.slice(0, 2) + "/" + encodeURIComponent(n); };
function ausWiki(name) {
  const W = WIKI[name], dateien = W.felder || [W.bild];
  return {
    quelle: { gh: "wiki/" + T.slug(name), stand: kurz(dateien.join("\n")), lizenz: "", text: "Kartenbilder: Zelda Wiki" }, dateien, adresse: wikiAdresse,
    karte() {
      const S = mitPlatz(name), w = W.w || 1000, h = W.h || 640, L = KLEIN[name] || [], einzeln = new Set(L.flatMap(k => k[3].map(x => x[0]))); // was einzeln auf der Karte liegt, braucht den Sammel-Pin („stamps*20“) nicht
      const orte = S.orte.map(([n, x, y, items], i) => ({ id: n + x + "," + y, name: n, x: W.pins ? W.pins[i][0] : x, y: W.pins ? W.pins[i][1] : y, items: items.split(" ").filter(t => !(/\*\d+$/.test(t) && einzeln.has(t.split("*")[0]))).join(" ") })).filter(o => o.items);
      const namen = orte.map(o => [o.name, o.x, o.y]).concat(L.filter(k => k[4]).map(k => k.slice(0, 3)));
      L.forEach(([n, x, y, klein]) => orte.push({ id: "klein/" + n, name: n, x, y, klein }));
      const felder = W.felder ? S.flaechen.map(([, x, y, b, t, titel]) => [x, y, b, t, titel]) : [[0, 0, w, h, "", W.aus]];
      return bauen(name, S.t, { kacheln: dateien, felder, grund: S.grund, w, h, namen }, orte, 26);
    },
  };
}

// ---------- Breath of the Wild: Weltkarte und Markierungen von zeldadungeon/maps ----------
const BOTW = "Breath of the Wild", KACHELN = 8, GROSS = 2400, WELT = 24000, TEILE = 3, TEILGROSS = 1200;
const GEGEND = ["Nordwesten", "Norden", "Nordosten", "Westen", "Mitte", "Osten", "Südwesten", "Süden", "Südosten"]; // Karten der Krog-Samen: neun Ausschnitte, sonst liegen 900 Pins übereinander
const PLATEAU = { "Ja Baij Shrine": "bombs", "Oman Au Shrine": "magnet", "Owa Daim Shrine": "stasis", "Keh Namut Shrine": "cryo" };
const STADT = { "Goron City": ["Goronia", "fire daruk"], "Zora's Domain": ["Reich der Zoras", "zora mipha"], "Rito Village": ["Orni-Dorf", "revali"], "Gerudo Town": ["Gerudo-Stadt", "urbosa"], "Kakariko Village": ["Kakariko", "stealth*3"], "Korok Forest": ["Krog-Wald", "msword mswordup"], "Hyrule Castle": ["Schloss Hyrule", "hshield lightbow win"], "Kara Kara Bazaar": ["Kara-Kara-Basar", "gerudo"], "Yiga Clan Hideout": ["Versteck der Yiga-Bande", "helm"], "Hateno Ancient Tech Lab": ["Institut in Hateno", "camera sensor upgrades*3"] };
const web = {
  [BOTW]: {
    quelle: { gh: "zeldadungeon/maps", stand: "21d209f2fbe044846fa7c46dfba0972a609d05c7", lizenz: "", fassung: "2" }, // fassung hochzählen, wenn andere Dateien gebraucht werden
    dateien: ["public/botw/markers/pins.json", "public/botw/markers/seeds.json"].concat(Array.from({ length: KACHELN * KACHELN }, (_, i) => "public/botw/tiles/3/" + (i % KACHELN) + "_" + Math.floor(i / KACHELN) + ".jpg")),
    karte(lies) { // lies(datei) -> Text
      const P = JSON.parse(lies("public/botw/markers/pins.json")), orte = [], px = v => (WELT / 2 + v) * GROSS / WELT;
      const rein = (m, name, items, mehr) => { if (Array.isArray(m.coords) && isFinite(m.coords[0]) && isFinite(m.coords[1])) orte.push({ id: String(m.id), name, x: px(m.coords[1]), y: px(-m.coords[0]), items, mehr }); };
      P.forEach(g => (g.layers || []).forEach((l, li) => (l.markers || []).forEach(m => {
        const id = String(m.id), n = String(m.name || id);
        if (g.name === "Sheikah Tower") rein(m, n, "towers*1", id === "Great Plateau Tower" ? "" : "glider");
        else if (g.name === "Shrine") { if (id === "Shrine of Resurrection") return; const dlc = li > 0; rein(m, n, (dlc ? "dlcshrines*1" : "shrines*1") + (PLATEAU[id] ? " " + PLATEAU[id] : ""), PLATEAU[id] ? "" : "glider"); }
        else if (g.name === "Memory" && /^Recovered Memory/.test(n)) rein(m, n.replace(/^Recovered Memory/, "Erinnerung").replace("Picture", "Foto"), "memories*1", "glider");
        else if (g.name === "Great Fairy" && /^Great Fairy/.test(n)) rein(m, n.replace("Great Fairy", "Große Fee"), "fairies*1", "glider");
        else if (STADT[id]) rein(m, STADT[id][0], STADT[id][1], "glider");
      })));
      const stueck = GROSS / TEILE;
      JSON.parse(lies("public/botw/markers/seeds.json")).forEach(g => (g.layers || []).forEach(l => (l.markers || []).forEach(m => {
        const c = Array.isArray(m.coords) && Array.isArray(m.coords[0]) ? m.coords[0] : m.coords, x = c && px(c[1]), y = c && px(-c[0]); if (!isFinite(x) || !isFinite(y)) return; // mehrere Punkte: Start und Ziel, der Start zählt
        const i = Math.max(0, Math.min(TEILE - 1, Math.floor(x / stueck))), j = Math.max(0, Math.min(TEILE - 1, Math.floor(y / stueck))), f = TEILGROSS / stueck, nr = String(m.id).replace(/\D/g, "");
        orte.push({ id: String(m.id), name: "Krog " + nr + ": " + String(m.loc || g.name), x: (x - i * stueck) * f, y: (y - j * stueck) * f, karte: "k" + (j * TEILE + i + 1), klein: [["korok", "Krog-Samen", g.name === "Great Plateau" ? "" : "glider"]] });
      })));
      const teile = GEGEND.map((t, k) => ({ t, n: "k" + (k + 1), groesse: 24 }));
      return bauen(BOTW, "Hyrule", { kacheln: this.dateien.slice(2), n: KACHELN, w: GROSS, h: GROSS, teile: teile.map((k, i) => [k.n, i % TEILE, Math.floor(i / TEILE)]), je: TEILE, teilgross: TEILGROSS }, orte, 26, { t: "Krog-Samen", kinder: teile });
    },
  },
};
Object.keys(WIKI).forEach(n => { web[n] = ausWiki(n); });
const all = Object.fromEntries(Object.keys(SCHEMA).concat(BOTW).map(n => [n, 1]));
module.exports = { all, web, karte: n => SCHEMA[n] ? schema(n) : null };
