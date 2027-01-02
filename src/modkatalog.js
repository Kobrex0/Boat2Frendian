// Beliebte Mods und ROM-Hacks: eine kleine Auswahl pro Spiel auf der Mods-Karte, mit einem Klick eingerichtet.
// Ausgewählt nach Downloads auf GameBanana und den bekannten Bestenlisten für ROM-Hacks, nur Mods, die der Launcher auch laden kann.
// Der Launcher enthält keine Mods. Er holt sie erst auf Klick direkt beim Autor und gibt sie dann an mods.js weiter, als hätte man die Datei selbst hinzugefügt.
"use strict";
const path = require("path"), fs = require("fs"), fsp = fs.promises, crypto = require("crypto");
const DIRS = require("./dirs.js"), MODS = require("./mods.js"), M = MODS._, HD = require("./texturen.js");

const RAW = "https://raw.githubusercontent.com/ShadowOne333/", GIT = "https://github.com/ShadowOne333/", RH = "https://www.romhacking.net/hacks/", RP = "https://romhackplaza.org/romhacks/";
// gb: Nummer des Mods bei GameBanana. re: welche Datei (es gilt die neueste, die passt), on: nur diese Teile sind danach eingeschaltet
// keep: nur diese Dateien aus dem Archiv nehmen (mehrere Ausdrücke: je ein eigener Eintrag), into: fehlender Ordner, in den alles gehört
// url: feste Adresse der Patch-Datei. Nur page: Die Seite erlaubt keinen direkten Download, der Launcher öffnet sie.
const gb = (id, name, by, desc, re, o) => Object.assign({ id: "gb" + id, gb: id, name, by, desc, re, page: "https://gamebanana.com/mods/" + id }, o);
const web = (id, name, by, desc, page, url) => ({ id, name, by, desc, page, url });
const US = "braucht die US-Fassung";
const CATALOG = {
  "Ocarina of Time#0": [
    gb(477979, "Djipi’s 3DS Experience", "Djipi", "Welt, Figuren und Menüs wie in der 3DS-Fassung", /3ds_experience/i, { keep: /^(?!.*OPTIONAL)/ }),
    gb(475743, "3DS-Link", "Playa", "Link-Modell aus der 3DS-Fassung", /3ds_oot_link__/i),
    gb(578470, "Enhanced 3DS Overhaul", "", "verbesserte 3DS-Figuren", /overhaul/i, { keep: /^(?!.*OPTIONAL)/ }),
    gb(445818, "Melee Overhaul", "", "Link, Zelda, Sheik und Ganondorf wie in Smash Bros. Melee", /melee/i),
    gb(653426, "1998 NPC Overhaul", "Hugamuffin", "Figuren wie auf den alten Werbebildern", /1998/i),
    gb(463484, "Twilight-Princess-Link", "", "Link aus Twilight Princess", /princesslink/i),
    gb(460431, "Linkle 64", "", "Linkle statt Link", /v1-3/i),
    gb(462822, "Xbox-Tasten", "", "zeigt Xbox-Tasten an", /natural_layout/i, { keep: /^[^/]*\/2_xbox_natural\.otr$/i }),
    gb(462822, "PlayStation-Tasten", "", "zeigt PlayStation-Tasten an", /natural_layout/i, { id: "gb462822ps", keep: /^[^/]*\/2_playstation_natural\.otr$/i })
  ],
  "Majora’s Mask#0": [
    gb(586094, "Deutsche Übersetzung", "", "deutsche Texte", /deutsch/i),
    gb(644553, "3DS-Link", "", "Link-Modell aus der 3DS-Fassung", /link_-_standard/i, { keep: /^(?!.*OPTIONAL)/ }),
    gb(518912, "3DS-Symbole in HD", "", "Gegenstände im Menü", /3ds_hd_icons/i, { keep: /_base\.o2r$/i }),
    gb(518635, "Xbox-Tasten", "", "zeigt Xbox-Tasten an", /controllerhud/i, { keep: /\/HD 3ds style\/xbox\.o2r$/i }),
    gb(518635, "PlayStation-Tasten", "", "zeigt PlayStation-Tasten an", /controllerhud/i, { id: "gb518635ps", keep: /\/HD 3ds style\/playstation\.o2r$/i }),
    gb(516265, "3DS-Oberfläche", "", "Anzeigen wie in der 3DS-Fassung", /o2r/i),
    gb(516269, "3DS-Mond", "", "Mond aus der 3DS-Fassung", /3ds_moon/i),
    gb(554755, "3DS-Uhr in HD", "", "Uhr aus der 3DS-Fassung", /clock/i),
    gb(602940, "Fadós Ausrüstung", "Fadó", "neue Schwerter und Schilde", /equipment/i)
  ],
  "Twilight Princess#0": [
    gb(676792, "Dawnlight", "", "Oberfläche und Extras zum Einstellen", /dawnlight/i),
    gb(701642, "Twilight HD", "", "Oberfläche wie in Twilight Princess HD", /desktop/i),
    gb(677356, "Multi Button Swap", "", "Tasten-Symbole für andere Controller", /multi_button/i),
    gb(676371, "Gatos Link", "Gato", "neues Link-Modell", /mix_n_match/i),
    gb(735337, "Spielbare Zelda", "", "Zelda statt Link", /playablezelda_v[\d_]+\.zip/i),
    gb(680050, "Wolf-Link aus den Konzeptbildern", "", "neues Fell für Wolf-Link", /concept_art/i)
  ],
  "The Wind Waker#0": [
    gb(250757, "Linka", "", "weiblicher Link", /linka/i, { keep: /^(Link|Ship)\.arc$|^sound\//i }),
    gb(539498, "Midna", "", "kleine Midna statt Link", /midna/i, { keep: /^WW Toon Imp Midna\/files\//i }),
    gb(458723, "Linkle", "pokisofiii", "Linkle statt Link", /linkle/i),
    gb(250753, "Young Link", "", "Link aus Ocarina of Time und Majora’s Mask", /young_link\.zip/i),
    gb(250754, "Malon und Romani", "", "Malon statt Link", /malon/i, { keep: /Romani\/(Link|Ship)\.arc$|\/sound\/|\/Optimized[^/]*\/|\/GZLE01\//i }),
    gb(639786, "Twilight-Princess-Link", "", "Link aus Twilight Princess", /tp_link_mod/i, { keep: /\/Link with Hawkeye Hero.s Charm and Auru.s Telescope\// }),
    gb(250755, "Vaati", "", "Vaati statt Link", /vaati/i),
    gb(620981, "Wolf-Link", "", "als Wolf über das Meer", /wolf/i, { keep: /^Without Shirt.*\/Manual Patching\// })
  ],
  "Skyward Sword#0": [
    gb(247060, "Roter Link", "", "rote Kleidung, dazu schönere Lippen", /recolors/i, { keep: /\/Fixed Lip\/|\/Recolors\/Red\//i }),
    gb(247060, "Blauer Link", "", "blaue Kleidung, dazu schönere Lippen", /recolors/i, { id: "gb247060b", keep: /\/Fixed Lip\/|\/Recolors\/Blue\//i }),
    gb(247059, "Twilight-Princess-Farben", "", "Link in den Farben von Twilight Princess", /twilight/i),
    gb(544207, "Lila Hylia-Schild", "", "Schild in Lila", /soup/i)
  ],
  "Four Swords Adventures#0": [
    gb(413831, "Tetra’s Trackers auf Englisch", "", "Übersetzung des japanischen Modus", /dolphi/i),
    gb(768064, "Figuren wie in The Minish Cap", "", "neue Figuren", /characters/i),
    gb(581017, "Karte der E3 2003", "", "altes Gebiet aus der Messe-Fassung", /boss010/i),
    gb(752025, "Tingle-Brüder", "", "Tingles Brüder", /tingle/i)
  ],
  "Ocarina of Time 3D#0": [
    gb(695893, "Single Screen Experience", "", "alles auf einem Bildschirm", /singlescreen/i, { keep: [/\/Emulator\/load\/mods\//i, /\/Emulator\/load\/textures\//i] }),
    gb(705890, "Vanilla+", "", "neues Link-Modell und schärfere Gegenstände", /vanilla_plus/i, { into: "romfs" }),
    gb(379045, "Better Link", "", "schöneres Link-Modell", /betterlinkv3_/i, { keep: /(Europe|Japan|Friendly)\/Citra\// }),
    gb(643864, "1998 NPC Overhaul", "", "Figuren wie auf den alten Werbebildern", /1998/i),
    gb(150246, "Blut im Brunnen", "", "Grund des Brunnens wie im Original", /blood/i),
    gb(297645, "Hirnsauger wie früher", "", "Dead Hand sieht aus wie auf dem N64", /dead_hand/i, { keep: /^4x/i }),
    gb(250773, "Mehr Gesichtsausdrücke", "", "für den jungen Link", /textures_v2/i)
  ],
  "Majora’s Mask 3D#0": [
    gb(250766, "Mehr Gesichtsausdrücke", "", "für Link", /v30/i),
    gb(329196, "Reisekleidung", "", "neues Aussehen für Link", /re-design_10/i),
    gb(250765, "Klassischer Zora-Link", "", "Aussehen wie auf dem N64", /zora/i),
    gb(250760, "Klassischer Deku-Link", "", "Aussehen wie auf dem N64", /deku/i),
    gb(250764, "Klassische Grimmige Gottheit", "", "Farben wie auf dem N64", /fierce/i),
    gb(391777, "Feen wie auf den Zeichnungen", "", "neue Feen", /fairies/i),
    web("restoration", "Project Restoration", "leoetlino", "Steuerung und Bosse näher am Original", "https://restoration.zora.re/")
  ],
  "A Link Between Worlds#0": [
    gb(659766, "Held der Zeit", "", "erwachsener Link aus Ocarina of Time", /adult_link\.7z/i),
    gb(484137, "Toon-Link", "", "Link aus The Wind Waker", /toon_link/i),
    gb(694590, "Linkle", "", "Linkle statt Link", /hooded_linkle_(?!pink)/i),
    gb(679885, "Wolf-Link", "", "Wolf statt Link", /wolf/i),
    gb(483954, "Grimmige Gottheit", "", "aus Majora’s Mask", /fierce/i),
    gb(474536, "Mario Between Worlds", "", "Mario statt Link", /mario/i)
  ],
  "Tri Force Heroes#0": [
    gb(664643, "Kleidung des Helden der Zeit", "", "neue Kleidung", /outfits/i),
    gb(670896, "Blonde Links", "", "blonde Haare für alle drei", /blond/i),
    gb(499743, "Link aus A Link Between Worlds", "", "anderes Aussehen", /blonde/i),
    gb(676018, "Hemd von Präludien", "", "Kleidung aus The Wind Waker", /blond/i)
  ],
  "The Wind Waker HD#0": [
    gb(359761, "Linkle", "", "Linkle statt Link", /linkle/i),
    gb(543444, "Xbox-Tasten", "", "zeigt Xbox-Tasten an", /xbox_ui/i),
    gb(385841, "PlayStation-Tasten", "", "zeigt PlayStation-Tasten an", /ps_ui_(?!swapped)/i),
    gb(531825, "Midna", "", "kleine Midna statt Link", /version_12/i, { keep: /^WWHD Toon Imp Midna\// }),
    gb(248073, "Salia", "", "Salia statt Link", /hd_11/i),
    gb(248072, "Dunkler Link", "", "Link in Schwarz", /dark/i),
    gb(727687, "Karte in HD", "", "schärfere Minikarte", /minimap/i)
  ],
  "Twilight Princess HD#0": [
    gb(660889, "Linkle", "", "Linkle statt Link", /linkle/i),
    gb(543255, "Xbox-Tasten", "", "zeigt Xbox-Tasten an", /xbox/i),
    gb(524640, "PlayStation-Tasten", "", "zeigt PlayStation-Tasten an", /ps_ui/i),
    gb(498206, "Link ohne Mütze", "", "ohne grüne Mütze", /hatless/i),
    gb(454590, "Wettfahrt mit Hunden", "", "stellt die entfernten Hunde im Kanu wieder her", /canoe/i)
  ],
  "Breath of the Wild#0": [
    gb(168235, "Linkle", "", "Linkle statt Link", /wii_u/i, { keep: /^wii u\/content\//i }),
    gb(167741, "Zelda", "QNando", "Zelda statt Link", /pack1/i),
    gb(414822, "Relics of the Past", "", "neue Dungeons und Gebiete, noch in Arbeit", /wiiu/i),
    web("rebalance", "Hyrule Rebalance", "", "neue Balance, mehr Herausforderung, braucht UKMM", "https://gamebanana.com/mods/49532"),
    gb(33468, "Symbole und Karte in HD", "", "schärfere Karte und Symbole", /map_and_icons.*zip/i),
    gb(373804, "Xbox-Tasten", "", "zeigt Xbox-Tasten an", /_st_/i),
    gb(406620, "PS5-Tasten", "", "zeigt PS5-Tasten an", /_st_/i)
  ],
  "A Link to the Past#0": [
    web("alttpredux", "A Link to the Past Redux", "ShadowOne333", "bequemer und näher am japanischen Original, " + US, GIT + "A-Link-to-the-Past-Redux", RAW + "A-Link-to-the-Past-Redux/main/patches/Link%20to%20the%20Past%20Redux.bps"),
    web("parallel", "Parallel Worlds", "", "neues, sehr schweres Abenteuer, " + US, RH + "197/"),
    web("goddess", "Goddess of Wisdom", "", "neues Abenteuer, " + US, RH + "662/"),
    web("hunter", "The Hunter’s Song", "", "neues Abenteuer, " + US, RP + "the-legend-of-zelda-the-hunters-song-snes"),
    web("allhallows", "Allhallow’s Eve", "Letterbomb", "neues Abenteuer", RP + "the-legend-of-zelda-allhallows-eve-snes"),
    web("alttpcoop", "A Link to the Past Co-Op", "", "zu zweit auf einem Bildschirm, " + US, RP + "zelda-a-link-to-the-past-co-op-super-nintendo-romhack"),
    gb(247481, "Fuchs-Link", "", "anderes Aussehen, eingerichtet für die US-Fassung (Europa und Japan liegen ausgeschaltet dabei)", /fox/i, { on: /USA/ })
  ],
  "Link’s Awakening#0": [
    web("dreaming", "The Dreaming Island", "", "sieht aus wie A Link to the Past, für die Fassung von 1993 (US und Europa)", RP + "legend-of-zelda-dreaming-island-game-boy"),
    web("laredux", "Link’s Awakening Redux", "ShadowOne333", "bequemer, mit besserer Schrift, braucht DX in der US-Fassung 1.2", RP + "the-legend-of-zelda-links-awakening-redux-game-boy-color"),
    gb(666139, "Linkle’s Awakening DX", "", "Linkle statt Link, für DX 1.2", /visuals_text.*for12/i, { keep: /\.bps$/i }),
    gb(659658, "Ralsei", "", "Ralsei aus Deltarune statt Link, für DX", /ralsei/i)
  ],
  "Oracle of Seasons & Oracle of Ages#0": [
    web("temple", "Temple of Seasons", "Jay", "fünf neue Dungeons ohne Schwert, " + US, RH + "9951/"),
    gb(659568, "Ralsei", "", "Ralsei aus Deltarune statt Link", /./),
    gb(659788, "Kris", "", "Kris aus Deltarune statt Link", /./)
  ],
  "Oracle of Seasons & Oracle of Ages#1": [
    gb(659567, "Ralsei", "", "Ralsei aus Deltarune statt Link", /./),
    gb(659787, "Kris", "", "Kris aus Deltarune statt Link", /./)
  ],
  "The Minish Cap#0": [
    web("nightmare", "Minish Nightmare", "", "schwere neue Räume, Demo, " + US, RP + "minish-nightmare-gameplay-demo-game-boy-advance")
  ],
  "The Legend of Zelda#0": [
    web("z1redux", "The Legend of Zelda Redux", "ShadowOne333", "bequemer, mit Karte und neuer Anzeige, " + US, GIT + "The-Legend-of-Zelda-Redux", RAW + "The-Legend-of-Zelda-Redux/main/patches/Zelda1_Redux.bps"),
    web("ancient", "Ancient Dungeon", "", "jeder Durchgang ist anders, braucht die US-Fassung (Rev A)", RP + "the-legend-of-zelda-ancient-dungeon-nes-2"),
    web("outlands", "Zelda Challenge: Outlands", "", "der Klassiker mit neuer Welt, " + US, RH + "10/"),
    web("legendoflink", "The Legend of Link", "", "neue Welt, Waffen und Geschichte, " + US, RP + "zelda-the-legend-of-link-nes"),
    web("perils", "Perils of Darkness", "", "neues Abenteuer mit neuer Musik, " + US, RP + "the-legend-of-zelda-perils-of-darkness-nintendo-entertainment-system-romhack"),
    gb(253295, "Salia", "", "Salia statt Link", /saria/i),
    gb(687584, "Linkle", "", "Linkle statt Link, für die erste US-Fassung", /v1-1/i, { keep: /Rev 1\.0/ })
  ],
  "Zelda II: The Adventure of Link#0": [
    web("z2redux", "Zelda II Redux", "ShadowOne333", "fairer und bequemer, " + US, GIT + "Zelda2-Redux", RAW + "Zelda2-Redux/main/patches/Zelda2_Redux.bps"),
    web("amida", "Amida’s Curse", "", "ganz neues Abenteuer, " + US, RP + "zelda-ii-amidas-curse-nes"),
    gb(253296, "Salia", "", "Salia statt Link", /saria/i)
  ],
  "Phantom Hourglass#0": [
    gb(618778, "Salem – Hero of Winds", "", "Salem statt Link", /xdelta/i),
    gb(664103, "Tetra", "", "Tetra statt Link", /tetra/i),
    gb(694169, "Toon-Zelda", "", "Zelda statt Link", /hourglass/i)
  ],
  "Spirit Tracks#0": [
    gb(624348, "Salem – Hero of Trains", "", "Salem statt Link", /xdelta/i),
    gb(378842, "A Nightmarish Journey", "", "alle Texte mehrfach durch Google Übersetzer geschickt (Englisch), eingerichtet für die EU-Fassung", /google/i, { on: /EU/ })
  ]
};

let X = null; // { cfg, save, send }
const busy = new Map(); // Schlüssel der Liste (Spiel#Nummer) -> { id, pct, msg, ab }
const have = (key, c, names) => { const s = (X.cfg().mods || {})[key], L = s && s.kat && s.kat[c.id]; return !!L && L.some(n => names.includes(n)); };
// names: Mods, die gerade im Ordner liegen
function list(key, names) {
  const b = busy.get(key);
  return { busy: b ? { id: b.id, pct: b.pct, msg: b.msg } : null, cat: (CATALOG[key] || []).map(c => ({ id: c.id, name: c.name, by: c.by, desc: c.desc, page: c.page, dl: !!(c.gb || c.url), have: have(key, c, names) })) };
}

// GameBanana: aktuelle Datei mit Prüfsumme. Dateien, die dort beim Virenscan auffallen, nimmt der Launcher nicht
async function findFile(c, signal) {
  if (c.url) return { url: c.url, name: decodeURIComponent(path.posix.basename(new URL(c.url).pathname)), size: 0 };
  const r = await HD.net("https://gamebanana.com/apiv11/Mod/" + c.gb + "/DownloadPage", { signal }); if (!r.ok) throw new Error("GameBanana antwortet nicht (HTTP " + r.status + ")."); 
  const j = await r.json(), f = (j._bIsTrashed || j._bIsWithheld ? [] : j._aFiles || []).filter(x => !x._bIsArchived && c.re.test(x._sFile)).sort((a, b) => b._tsDateAdded - a._tsDateAdded)[0];
  if (!f) throw new Error("Diesen Mod gibt es auf GameBanana so nicht mehr. Schau auf der Seite des Mods nach.");
  if (f._sAnalysisResult !== "ok" || f._sAvResult !== "clean") throw new Error("GameBanana hat diese Datei nicht als sauber geprüft, darum lädt der Launcher sie nicht.");
  const u = new URL(f._sDownloadUrl); if (u.protocol !== "https:" || u.host !== "gamebanana.com") throw new Error("Unsichere Adresse abgelehnt.");
  return { url: u.href, name: path.basename(String(f._sFile).replace(/\\/g, "/")), size: f._nFilesize, md5: f._sMd5Checksum };
}
const safe = n => n.replace(/[<>:"/\\|?*]/g, "-");
const md5 = async file => { const h = crypto.createHash("md5"); for await (const b of fs.createReadStream(file)) h.update(b); return h.digest("hex"); };

// Nur die passenden Teile eines Archivs (viele Archive enthalten Varianten, die sich gegenseitig stören) -> Ordner für MODS.add
async function pick(c, file, to) {
  await fsp.rm(to, { recursive: true, force: true }); const all = path.join(to, "alles"), out = []; await M.unpack(file, all); const files = (await M.tree(all)).files;
  for (const re of [].concat(c.keep || /./)) {
    const dir = path.join(to, String(out.length), safe(c.name) + (out.length ? " (Texturen)" : "")), L = files.filter(f => re.test(f)); if (!L.length) throw new Error("Der Mod ist anders aufgebaut als erwartet. Lade ihn von der Seite des Mods und füge ihn hier hinzu.");
    for (const f of L) { const d = path.join(dir, c.into || "", f); await fsp.mkdir(path.dirname(d), { recursive: true }); await fsp.rename(path.join(all, f), d); }
    out.push(dir);
  }
  return out;
}

async function get(key, id) {
  const c = (CATALOG[key] || []).find(x => x.id === id); if (!c || !c.gb && !c.url) throw new Error("Diesen Mod gibt es hier nicht."); if (busy.has(key)) throw new Error("Es wird schon ein Mod eingerichtet.");
  MODS.parse(key); const ab = new AbortController(), b = { id, pct: 0, msg: "Lade herunter …", ab };
  const say = (pct, msg) => { if (pct === b.pct && msg === b.msg) return; b.pct = pct; b.msg = msg; X.send({ key, id, pct, msg }); }; busy.set(key, b);
  try {
    const f = await findFile(c, ab.signal), tmp = path.join(DIRS.get("mods"), ".laden", crypto.createHash("sha1").update(key).digest("hex").slice(0, 8)), sub = path.join(tmp, c.id + "-" + (f.md5 || "neu")); await fsp.mkdir(sub, { recursive: true });
    for (const n of await fsp.readdir(tmp)) if (n !== path.basename(sub)) await fsp.rm(path.join(tmp, n), { recursive: true, force: true }); // Reste eines anderen Mods oder einer alten Version
    // Der Name der Datei wird bei Ordner-Mods der Name in der Liste
    const ext = path.extname(f.name), file = path.join(sub, M.ARCH.test(f.name) || c.url ? safe(c.name) + ext : f.name);
    if (!f.md5) await fsp.rm(file, { force: true });
    const size = async () => { try { return (await fsp.stat(file)).size; } catch (e) { return 0; } };
    for (let tries = 0; !(f.size && await size() === f.size); tries++) { const at = await size(); // reißt die Verbindung ab, geht es an derselben Stelle weiter
      try { await HD.fetchTo(f.url, file, ab.signal, (got, total) => say(total || f.size ? Math.min(100, Math.floor(got / (total || f.size) * 100)) : null, "Lade herunter …")); break; }
      catch (e) { if (ab.signal.aborted || e.code === "ENOSPC" || /HTTP/.test(e.message) || tries > 9 || await size() <= at) throw e; } }
    if (f.md5 && await md5(file) !== f.md5) { await fsp.rm(file, { force: true }); throw new Error("Der Download war beschädigt. Versuch es noch einmal."); }
    say(null, "Wird eingerichtet …");
    const old = await MODS.names(key), r = await MODS.add(key, c.keep || c.into ? await pick(c, file, path.join(sub, "teile")) : [file]), neu = (await MODS.names(key)).filter(n => !old.includes(n)); await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {});
    if (c.on && neu.some(n => c.on.test(n))) for (const n of neu) if (!c.on.test(n)) await MODS.set(key, { name: n, on: false });
    if (!r.n) throw new Error(r.err.join(" ") || "In diesem Mod war nichts Passendes.");
    const S = X.cfg().mods[key]; (S.kat = S.kat || {})[c.id] = neu; await X.save();
    return { name: c.name, n: neu.length, err: r.err };
  } catch (e) {
    if (ab.signal.aborted) return { stopped: true }; console.error(e);
    throw e.code === "ENOSPC" ? new Error("Auf dem Laufwerk ist nicht genug Platz für diesen Mod.") : /terminated|ECONNRESET|socket|network/i.test(e.message) ? new Error("Der Download wurde unterbrochen. Beim nächsten Mal geht es dort weiter.") : e;
  } finally { busy.delete(key); X.send({ key, id, done: true }); }
}
const stop = key => { const b = busy.get(key); if (b) b.ab.abort(); return true; };
module.exports = { init: o => { X = o; }, list, get, stop, findFile, CATALOG };
