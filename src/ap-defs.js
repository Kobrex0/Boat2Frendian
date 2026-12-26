// Archipelago: was jedes Spiel braucht (Stand der Projekte: Dezember 2026).
// Schlüssel: "<Spieltitel>#<Slot>". Alle Programme, Welten und Tracker-Pakete holt der Launcher beim Einrichten aus den
// offiziellen Quellen der Projekte. Spieldateien (ROMs) lädt er nie, er sagt nur, welche Version gebraucht wird.
//
// flow: patch  = der Archipelago-Client baut aus der Patch-Datei die ROM und startet BizHawk selbst
//       wait   = der Client baut die ROM, der Launcher startet BizHawk mit dem passenden Verbindungs-Skript
//       ds     = BizHawk mit der unveränderten Spieldatei, kein Patch nötig
//       albw   = der Client baut einen Mod, der Launcher startet Azahar damit
//       disc   = Dolphin mit einer vorbereiteten ISO, dazu der Client
//       soh/mm = eigenes PC-Programm, das sich selbst verbindet
// rom.check: md5 (Liste), n64 (SHA-1 der .z64-Form), disc (Disc-Kennung), ctr (Title-ID), nds (Kennung), soh
// world: null = in Archipelago enthalten. pack.src: versions (versions.json des Pakets mit Prüfsumme), rel (GitHub-Release), zip (Projektstand)
"use strict";
const RAW = "https://raw.githubusercontent.com/";
const DEFS = {
  "A Link to the Past#0": {
    game: "A Link to the Past", ext: ".aplttp", flow: "wait", sys: "SNES", out: /\.sfc$/i, lua: "sni", client: "SNI Client", host: { lttp_options: ["rom_file"], sni_options: { snes_rom_start: false } },
    rom: { text: "Japanische Version 1.0 (.sfc)", md5: ["03a63945398191337e896e5771f77173"], ext: [".sfc", ".smc"] },
    pack: { uid: "ap_alltp", variant: "Map Tracker - AP", src: "versions", url: RAW + "StripesOO7/alttp-ap-poptracker-pack/versions/versions.json", home: "https://github.com/StripesOO7/alttp-ap-poptracker-pack" }
  },
  "Link’s Awakening#0": {
    game: "Links Awakening DX", ext: ".apladx", flow: "patch", sys: "Gameboy", client: "Links Awakening DX Client", host: { ladx_options: ["rom_file"] }, ladxStart: true,
    rom: { text: "Link’s Awakening DX, englische Version 1.0 (.gbc)", md5: ["07c211479386825042efb4ad31bb525f"], ext: [".gbc", ".gb"] },
    pack: { uid: "LADX-AP-rando-Ishigh", variant: "base", src: "zip", url: "https://codeload.github.com/Ishigh1/LADX_AP_Poptracker/zip/refs/heads/main", home: "https://github.com/Ishigh1/LADX_AP_Poptracker", note: "Dieses Tracker-Paket ist von 2024, neuere Einstellungen kennt es eventuell nicht." }
  },
  "The Legend of Zelda#0": {
    game: "The Legend of Zelda", ext: ".aptloz", flow: "wait", sys: "NES", out: /\.nes$/i, lua: "connector_tloz.lua", client: "Zelda 1 Client", host: { tloz_options: { rom_file: 1, rom_start: false } },
    rom: { text: "US-Version, erste Fassung (PRG0, .nes)", md5: ["337bd6f1a1163df31bf2633665589ab0"], ext: [".nes"] },
    pack: { uid: "tloz_brooty", variant: "standard", src: "versions", url: RAW + "Br00ty/tloz_brooty/master/versions.json", home: "https://github.com/Br00ty/tloz_brooty" }
  },
  "Ocarina of Time#0": {
    game: "Ship of Harkinian", flow: "soh", tool: "sohap",
    rom: { text: "N64-Version (alles außer Master Quest)", soh: true, ext: [".z64", ".n64", ".v64"] },
    world: { id: "oot_soh", file: "oot_soh.apworld", gh: "HarbourMasters/Archipelago-SoH", asset: /\.apworld$/i, home: "https://github.com/HarbourMasters/Archipelago-SoH" },
    pack: { uid: "ship_of_harkinian_ap", variant: "map_tracker_horizontal", src: "versions", url: RAW + "Brian0255/ship-of-harkinian-ap-tracker/versions/versions.json", home: "https://github.com/Brian0255/ship-of-harkinian-ap-tracker" },
    steps: ["Server, Name und Passwort trägt der Launcher in Ship of Harkinian ein.", "Leg im Spiel eine neue Datei an und wähle bei der Aufgabe (Quest) „Archipelago“. Das Spiel verbindet sich dann."],
    note: "Für Räume mit dem Spiel „Ship of Harkinian“. Räume mit dem Archipelago-Spiel „Ocarina of Time“ (N64) erkennst du an der .apz5-Datei, dafür gibt es die zweite Auswahl."
  },
  "Ocarina of Time#n64": {
    label: "N64 (.apz5)", game: "Ocarina of Time", ext: ".apz5", flow: "wait", sys: "N64", out: /\.z64$/i, outNot: /-decomp\.z64$/i, lua: "connector_oot.lua", client: "OoT Client", host: { oot_options: { rom_file: 1, rom_start: false } },
    rom: { text: "N64-Version, USA 1.0", md5: ["5bd1fe107bf8106b2ab6650abecd54d6", "6697768a7a7df2dd27a692a2638ea90b", "05f0f3ebacbc8df9243b6148ffe4792f"], ext: [".z64", ".n64", ".v64"] },
    pack: { uid: "ootr_pack", variant: "Map Tracker", src: "zip", url: "https://codeload.github.com/shirosoluna/ootr-poptracker/zip/refs/heads/main", home: "https://github.com/shirosoluna/ootr-poptracker" }
  },
  "Majora’s Mask#0": {
    game: "Majora's Mask Recompiled", flow: "mm", tool: "mmrecomp",
    rom: { text: "N64-Version, USA 1.0", n64: ["d6133ace5afaa0882cf214cf88daba39e266c078"], ext: [".z64", ".n64", ".v64"] },
    world: { id: "mm_recomp", file: "mm_recomp.apworld", gh: "RecompRando/MMRecompRando", asset: /\.apworld$/i, home: "https://github.com/RecompRando/MMRecompRando" },
    pack: { uid: "MM_AP", variant: "standard", src: "versions", url: RAW + "G4M3RL1F3/Majoras-Mask-AP-PopTracker-Pack/refs/heads/cube/versions.json", home: "https://github.com/G4M3RL1F3/Majoras-Mask-AP-PopTracker-Pack" },
    steps: ["Das Spiel läuft hier in Zelda64Recomp, nicht in 2 Ship 2 Harkinian. Für 2 Ship 2 Harkinian gibt es nur inoffizielle Umbauten, die andere Räume brauchen oder noch nicht durchgetestet sind.", "Wähle im Randomizer-Menü des Spiels „Multiworld“ und tippe Server, Name und Passwort ein. Diese Felder kann der Launcher nicht vorausfüllen."],
    manual: true
  },
  "The Minish Cap#0": {
    game: "The Minish Cap", ext: ".aptmc", flow: "patch", sys: "GBA", client: "BizHawk Client", host: { tmc_options: ["rom_file"] },
    rom: { text: "Europa-Version (.gba)", md5: ["2af78edbe244b5de44471368ae2b6f0b"], ext: [".gba"] },
    world: { id: "tmc", file: "tmc.apworld", gh: "eternalcode0/TMC-APWorld", asset: /^tmc\.apworld$/i, home: "https://github.com/eternalcode0/TMC-APWorld" },
    pack: { uid: "StableTmcrTrackerDeoxis", variant: "AP_h", src: "versions", url: "https://en-minish-cap.deoxis9001.ovh/dev/version.json", home: "https://github.com/deoxis9001/tmcrando_maptracker_deoxis" }
  },
  "Oracle of Seasons & Oracle of Ages#0": {
    game: "The Legend of Zelda - Oracle of Seasons", ext: ".apoos", flow: "patch", sys: "Gameboy", client: "BizHawk Client", host: { tloz_oos_options: ["rom_file"] },
    rom: { text: "Oracle of Seasons, US-Version (.gbc)", md5: ["f2dc6c4e093e4f8c6cbea80e8dbd62cb"], ext: [".gbc"] },
    world: { id: "tloz_oos", file: "tloz_oos.apworld", gh: "Ishigh1/Oracle-of-Seasons-apworld", asset: /^tloz_oos\.apworld$/i, home: "https://github.com/Ishigh1/Oracle-of-Seasons-apworld" },
    pack: { uid: "seasons_ap", variant: "standard", src: "versions", url: RAW + "OmegaZeron/Oracle-of-Seasons-AP-Poptracker-Pack/versions/versions.json", home: "https://github.com/OmegaZeron/Oracle-of-Seasons-AP-Poptracker-Pack" },
    also: { key: "Oracle of Seasons & Oracle of Ages#1", group: "tloz_oos_options", field: "ages_rom_file" },
    note: "Ist im Raum „Cross Items“ eingeschaltet, brauchst du zusätzlich Oracle of Ages in der US-Version. Der Launcher trägt sie von selbst ein."
  },
  "Oracle of Seasons & Oracle of Ages#1": {
    game: "The Legend of Zelda - Oracle of Ages", ext: ".apooa", flow: "patch", sys: "Gameboy", client: "BizHawk Client", host: { tloz_ooa_options: ["rom_file"] },
    rom: { text: "Oracle of Ages, US-Version (.gbc)", md5: ["c4639cc61c049e5a085526bb6cac03bb"], ext: [".gbc"] },
    world: { id: "tloz_ooa", file: "tloz_ooa.apworld", gh: "josephanimate2021/ArchipelagoOoA", asset: /^tloz_ooa\.apworld$/i, home: "https://github.com/josephanimate2021/ArchipelagoOoA" },
    pack: { uid: "ooa_brooty", variant: "standard", src: "versions", url: RAW + "Dranzior/ooa_brooty/master/versions.json", home: "https://github.com/Dranzior/ooa_brooty" }
  },
  "A Link Between Worlds#0": {
    game: "A Link Between Worlds", ext: ".apalbw", flow: "albw", emu: "azahar", client: "A Link Between Worlds Client", host: { albw_settings: ["rom_file"] },
    rom: { text: "US-Version, entschlüsselt (.3ds oder .cci)", ctr: "00040000000EC300", ext: [".3ds", ".cci"] },
    world: { id: "albw", file: "albw.apworld", gh: "randomsalience/albw-archipelago", asset: /^albw\.apworld$/i, home: "https://github.com/randomsalience/albw-archipelago" },
    pack: { uid: "albw-ap-poptracker", variant: "map_horizontal_compact", src: "versions", url: RAW + "guigui0246/albw-ap-poptracker/refs/heads/versions/versions.json", home: "https://github.com/guigui0246/albw-ap-poptracker" },
    steps: ["Spiel auf Englisch. Andere Sprachen unterstützt die Archipelago-Welt nicht (Azahar → Emulation → Konfigurieren → System)."]
  },
  "The Wind Waker#0": {
    game: "The Wind Waker", ext: ".aptww", flow: "disc", emu: "dolphin", client: "The Wind Waker Client", clientArgs: true, tool: "wwap", prep: "ww",
    rom: { text: "GameCube-Version USA (.iso, .gcm oder .ciso)", disc: /^GZLE01/, ext: [".iso", ".gcm", ".ciso"] },
    pack: { uid: "ap_windwaker", variant: "standard", src: "versions", url: RAW + "Mysteryem/ww-poptracker/main/versions.json", home: "https://github.com/Mysteryem/ww-poptracker" },
    prepLabel: "ISO erstellen", steps: ["„ISO erstellen“ öffnet den Wind Waker AP Randomizer, alles ist schon eingetragen. Klick dort auf „Randomize“.", "Ist die ISO fertig, startet „Spielen“ Dolphin, den Client und PopTracker zusammen."]
  },
  "Twilight Princess#0": {
    game: "Twilight Princess", ext: ".aptp", flow: "disc", emu: "dolphin", client: "Twilight Princess Client", prep: "tp",
    rom: { text: "GameCube-Version USA (.iso oder .gcm). Die Wii-Version geht nicht.", disc: /^GZ2E01/, ext: [".iso", ".gcm"] },
    world: { id: "twilight_princess", file: "twilight_princess.apworld", gh: "WritingHusky/Twilight_Princess_apworld", asset: /\.apworld$/i, home: "https://github.com/WritingHusky/Twilight_Princess_apworld" },
    pack: { uid: "tpr_ap_tracker", variant: "standard", src: "versions", url: RAW + "Kizugaya/TPRAP_poptracker/versions/versions.json", home: "https://github.com/Kizugaya/TPRAP_poptracker" },
    prepLabel: "ISO auf der Webseite erstellen", steps: ["Die gepatchte ISO gibt es nur über die Webseite des Projekts. Lade dort die .aptp-Datei hoch (der Pfad ist in der Zwischenablage), wähle „Patch ISO“ und speichere das Ergebnis in den Ordner, der sich mit öffnet.", "Lade nach dem Start zuerst einen Spielstand oder leg einen neuen an und klick dann im Client einmal auf „Connect“. Die Adresse ist schon eingetragen."]
  },
  "Skyward Sword#0": {
    game: "Skyward Sword", ext: ".apssr", flow: "disc", emu: "dolphin", client: "Skyward Sword Client", tool: "ssap", prep: "ss",
    rom: { text: "Wii-Version USA 1.00, vollständiges Abbild (.iso)", disc: /^SOUE01/, rev: 0, ext: [".iso"] },
    world: { id: "ss", file: "ss.apworld", gh: "Battlecats59/SS_APWorld", asset: /^ss\.apworld$/i, home: "https://github.com/Battlecats59/SS_APWorld" },
    pack: { uid: "SkywardSword_Germ", variant: "standard", src: "zip", url: "https://codeload.github.com/taarna23/SkywardSword_Germ/zip/refs/heads/master", home: "https://github.com/taarna23/SkywardSword_Germ" },
    prepLabel: "ISO erstellen", steps: ["„ISO erstellen“ öffnet den Skyward Sword AP Patcher. Wähle dort deine .apssr-Datei (der Pfad ist in der Zwischenablage) und als Ausgabe den Ordner, der sich mit öffnet, dann „Randomize“.", "Spiele im Spiel auf Datei 1 und klick im Client einmal auf „Connect“. Die Adresse ist schon eingetragen."]
  },
  "Four Swords Adventures#0": {
    game: "The Legend of Zelda: Four Swords Adventures", flow: "disc", emu: "dolphin", client: "Zelda Four Swords Adventures Client", tool: "fsaap", prep: "fsa",
    rom: { text: "GameCube-Version USA (.iso, .gcm oder .ciso)", disc: /^G4SE01/, ext: [".iso", ".gcm", ".ciso"] },
    world: { id: "ZeldaFSA", file: "ZeldaFSA.apworld", gh: "Drogebot/Archipelago-zfsa", asset: /\.apworld$/i, home: "https://github.com/Drogebot/Archipelago-zfsa" },
    pack: { uid: "zfsa_ap", variant: "Map Tracker", src: "rel", gh: "Drogebot/zfsa-poptracker", asset: /\.zip$/i, home: "https://github.com/Drogebot/zfsa-poptracker" },
    prepLabel: "ISO vorbereiten", steps: ["Die ISO wird nur einmal angepasst und passt danach für jeden Raum. Eine Patch-Datei gibt es bei diesem Spiel nicht.", "Leg im Spiel eine neue Datei an und klick im Client einmal auf „Connect“. Die Adresse ist schon eingetragen."]
  },
  "Phantom Hourglass#0": {
    game: "The Legend of Zelda - Phantom Hourglass", flow: "ds", sys: "NDS", client: "BizHawk Client",
    rom: { text: "Europa-Version (.nds)", nds: "AZEP", ext: [".nds"] },
    world: { id: "tloz_ph", file: "tloz_ph.apworld", gh: "carrotinator/Archipelago", asset: /^tloz_ph\.apworld$/i, home: "https://github.com/carrotinator/Archipelago" },
    pack: { uid: "PH_ap", variant: "Full Tracker", src: "zip", url: "https://codeload.github.com/ZobeePlays/PH-AP-Item-Tracker/zip/refs/heads/main", home: "https://github.com/ZobeePlays/PH-AP-Item-Tracker", note: "Der Tracker zeigt nur die Gegenstände, keine Karte." },
    steps: ["Das Spiel braucht keine Patch-Datei, es läuft mit deiner unveränderten Spieldatei. Leg einen neuen Spielstand an.", "Spiel auf Englisch."]
  },
  "Spirit Tracks#0": {
    game: "Spirit Tracks", flow: "ds", sys: "NDS", client: "BizHawk Client",
    rom: { text: "Europa-Version, erste Fassung (1.0, .nds)", nds: "BKIP", rev: 0, ext: [".nds"] },
    world: { id: "tloz_st", file: "tloz_st.apworld", gh: "DayKat/spirit-tracks", asset: /^tloz_st\.apworld$/i, home: "https://github.com/DayKat/spirit-tracks" },
    pack: { uid: "spirit tracks_ap", variant: "Items Tracker", src: "rel", gh: "carrotinator/spirit-tracks-poptracker-ap", asset: /\.zip$/i, fallback: "https://codeload.github.com/carrotinator/spirit-tracks-poptracker-ap/zip/refs/heads/main", home: "https://github.com/carrotinator/spirit-tracks-poptracker-ap" },
    steps: ["Das Spiel braucht keine Patch-Datei, es läuft mit deiner unveränderten Spieldatei. Leg einen neuen Spielstand an."]
  }
};
// Spiele ohne Anbindung: kurzer Grund für die Spielseite
const NONE = {
  "Zelda II: The Adventure of Link": "Für Zelda II gibt es eine Archipelago-Welt, ihr Autor möchte aber nicht, dass andere Programme sie einbinden. Deshalb ist sie hier nicht dabei.",
  "Four Swords": "Für Four Swords (GBA) gibt es keine Archipelago-Welt.",
  "Ocarina of Time 3D": "Für die 3DS-Fassung gibt es keine Archipelago-Welt. Archipelago geht mit „Ocarina of Time“.",
  "Majora’s Mask 3D": "Für die 3DS-Fassung gibt es keine Archipelago-Welt. Archipelago geht mit „Majora’s Mask“.",
  "The Wind Waker HD": "Für die HD-Fassung gibt es keine Archipelago-Welt. Archipelago geht mit „The Wind Waker“ (GameCube).",
  "Twilight Princess HD": "Für die HD-Fassung gibt es keine Archipelago-Welt. Archipelago geht mit „Twilight Princess“ (GameCube).",
  "Tri Force Heroes": "Für Tri Force Heroes gibt es keine Archipelago-Welt.",
  "Breath of the Wild": "Für Breath of the Wild gibt es nur Archipelago-Welten, bei denen man alles von Hand abhakt. Eine Verbindung zum Spiel haben sie nicht."
};
// Zusatzprogramme, die nur Archipelago braucht (offizielle Releases)
const TOOLS = {
  sohap: { name: "Ship of Harkinian (Archipelago-Version)", gh: "HarbourMasters/Archipelago-SoH", asset: /windows.*\.zip$/i, exe: /^soh\.exe$/i, home: "https://github.com/HarbourMasters/Archipelago-SoH/releases" },
  mmrecomp: { name: "Zelda64Recomp", gh: "Zelda64Recomp/Zelda64Recomp", asset: /windows.*\.zip$/i, exe: /^Zelda64Recompiled\.exe$/i, home: "https://github.com/Zelda64Recomp/Zelda64Recomp/releases", mod: { gh: "RecompRando/MMRecompRando", asset: /\.zip$/i, file: /\.nrm$/i } },
  wwap: { name: "Wind Waker AP Randomizer", gh: "tanjo3/wwrando", tag: /^ap_/i, asset: /\.zip$/i, exe: /^wwrando.*\.exe$/i, home: "https://github.com/tanjo3/wwrando/releases" },
  ssap: { name: "Skyward Sword AP Patcher", gh: "Battlecats59/SS_APWorld", asset: /patcher.*\.zip$/i, exe: /\.exe$/i, home: "https://github.com/Battlecats59/SS_APWorld/releases" },
  fsaap: { name: "FSA AP Patcher", gh: "Drogebot/ZeldaFSA-APPatcher", asset: /\.(zip|7z|exe)$/i, exe: /^FSAAPPatcher.*\.exe$/i, dotnet: 10, home: "https://github.com/Drogebot/ZeldaFSA-APPatcher/releases" }
};
const TP_SITE = "https://ap.tprandomizer.com";
module.exports = { DEFS, NONE, TOOLS, TP_SITE };
