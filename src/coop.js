// Koop für Ocarina of Time und Majora’s Mask über „Anchor“, in eigenen Koop-Programmen. Für den Koop-Start
// trägt der Launcher Raum und Name in die Einstellungsdatei des Programms ein (Abschnitt „Anchor“, siehe KEYS), nach dem Spiel kommt genau dieser Abschnitt wieder auf den alten Stand.
// Koop hat einen eigenen Spielstand-Ordner (Saves\<Spiel>\Koop), weil Anchor Gegenstände der Mitspieler in den
// geladenen Spielstand einträgt. Normale Spielstände bleiben so unberührt.
// Quelle: soh/Network/Anchor (Menu.cpp, Anchor.cpp), OTRGlobals.cpp (Enabled = beim Start verbinden).
"use strict";
const crypto = require("crypto");
const SR = require("./shiprace.js");

// sohkoop: Ship of Harkinian 9.3.3 mit Abgleich aller beweglichen Objekte (tools/koop-soh). Bis 1.12 lief der Koop im normalen Programm,
// „soh“ steht deshalb nur noch hier, damit ein alter Rest dort aufgeräumt wird (clearStale).
// 2s2hkoop: eigenes Programm für Majora’s Mask (Zweig „anchor“ von Garrett Cox), Abschnitt CVars.gNetwork.Anchor
const KEYS = { soh: "CVars.gRemote.Anchor", sohkoop: "CVars.gRemote.Anchor", "2s2hkoop": "CVars.gNetwork.Anchor" }, MARK = "b2f-";
// „Eingaben im Hintergrund“ aus: Wer beim Koop aus dem Fenster wechselt, während er eine Taste hält, läuft sonst im Spiel weiter.
// In 2 Ship vergisst das Programm beim Fensterwechsel das Loslassen der Taste (Fehler in libultraship, ControllerStick/ControllerButton,
// in sohkoop behoben). Außerdem soll der Controller nur das Spiel steuern, das vorne ist.
const BG = "CVars.gAllowBackgroundInputs";
// „Stirbt einer, sterben alle“, liest das Koop-Programm (tools/koop-soh)
const DEATH = "CVars.gRemote.AnchorKoopDeathLink";
// „Majora-Masken“: Der Maskenhändler verkauft die Masken aus Majora’s Mask (tools/koop-soh/masks.patch)
const MASKS = "CVars.gRemote.AnchorKoopMmMasks";
// eine Farbe pro Platz im Raum, gleiche Reihenfolge wie die Platz-Schilder im Raum (.pseat): Spieler 1 rot, 2 blau, 3 grün …
const COLORS = [[230, 50, 45], [60, 120, 255], [60, 200, 90], [240, 150, 40], [160, 80, 220], [30, 190, 200], [230, 70, 150], [140, 180, 50], [150, 110, 75], [90, 105, 210]];
// sohkoop: Jeder Koop-Start beginnt mit der Spielerfarbe, als Anchor-Farbe und als Farbe aller Tuniken im Cosmetics Editor.
// Im Spiel sind beide verknüpft (tools/koop-soh/tunic.patch), dort lässt sich die Farbe jederzeit ändern. Eine gesperrte („Locked“) Tunika behält ihre Farbe.
const TUNICS = ["KokiriTunic", "GoronTunic", "ZoraTunic"].map(t => "CVars.gCosmetics.Link." + t);
// Rest vom Koop als Randomizer: nur „Randomizer“ wählbar. Bleibt stehen, wenn das Spiel nach dem Zurückstellen noch einmal speichert (Launcher
// vorher geschlossen, zwei Launcher-Fenster mit demselben Programm). Ohne Seed-Fernsteuerung käme man dann nur in einen Randomizer ohne Seed.
const randoOnly = j => SR.QUESTS.every(k => SR.getP(j, k) === (/Randomizer/.test(k) ? 0 : 1));
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const ours = a => !!(a && typeof a === "object" && String(a.RoomId || "").startsWith(MARK));

// Die Raum-ID ist bei Anchor zugleich das Passwort. Aus dem Raum-Code des Launchers wird bei allen dieselbe ID.
// Beim Randomizer gehört der Seed dazu: Mitspieler mit einem anderen Seed (oder ohne Randomizer) landen nie im selben Raum.
function roomId(code, seed) {
  const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.length !== 6) throw new Error("Kein gültiger Raum-Code für den Koop.");
  return MARK + crypto.createHash("sha256").update("boat2frendian-koop:" + c + (seed ? ":rando:" + seed : "")).digest("hex").slice(0, 24);
}
// Einstellungen aus dem Raum prüfen: { ff, deathLink, masks, rando: { seed, settings } | null }
function cleanOpt(o) {
  o = o && typeof o === "object" ? o : {}; const r = o.rando && typeof o.rando === "object" ? o.rando : null;
  if (r && !/^\d{1,9}$/.test(String(r.seed))) throw new Error("Kein gültiger Seed vom Raum.");
  return { ff: !!o.ff, deathLink: !!o.deathLink, masks: !!o.masks, rando: r ? { seed: String(r.seed), settings: r.settings && typeof r.settings === "object" ? r.settings : {} } : null };
}
function playerName(n) { return String(n || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 24) || "Spieler"; }

function prepare(id, exe, o) {
  const KEY = KEYS[id], file = SR.confFile(id, exe), j = SR.readConf(file); let old = clone(SR.getP(j, KEY)); const bg = SR.getP(j, BG);
  if (ours(old)) old = undefined; // Rest von einem früheren Koop-Start, der nicht aufgeräumt werden konnte
  const opt = cleanOpt(id === "sohkoop" ? o.opt : null);
  if (id === "sohkoop" && randoOnly(j)) for (const k of SR.QUESTS) SR.setP(j, k, undefined);
  const seat = Math.max(0, Number(o.seat) | 0), c = COLORS[seat % COLORS.length], a = clone(old) || {};
  Object.assign(a, { Enabled: 1, Host: "anchor.hm64.org", Port: 43383, RoomId: roomId(o.room, opt.rando && opt.rando.seed), TeamId: "default", Name: playerName(o.name) });
  if (id === "sohkoop") {
    const col = () => ({ R: c[0], G: c[1], B: c[2], A: 255, Type: "RGBA" });
    a.Color = Object.assign({}, a.Color, { Value: col() });
    for (const k of TUNICS) { const t = clone(SR.getP(j, k)) || {}; if (!(t.Locked && t.Changed)) SR.setP(j, k, Object.assign(t, { Value: col(), Changed: 1, Rainbow: 0 })); }
  } else { a.Color = { R: c[0], G: c[1], B: c[2], Type: "RGB" }; a.RoomSettings = Object.assign({ PvpMode: 1 }, a.RoomSettings); } // 1 = Mitspieler im selben Team verletzen sich nicht
  const keys = [KEY, BG], was = {}; if (old !== undefined) was[KEY] = old; if (bg !== undefined) was[BG] = clone(bg);
  if (id === "sohkoop") {
    // Friendly Fire: 2 = auch im selben Team, 0 = aus. Der Raum im Spiel übernimmt die Einstellungen von dem, der ihn zuerst betritt, darum schreiben alle dieselben.
    a.RoomSettings = Object.assign({}, a.RoomSettings, { PvpMode: opt.ff ? 2 : 0 });
    SR.setP(j, DEATH, opt.deathLink ? 1 : 0);
    SR.setP(j, MASKS, opt.masks ? 1 : 0);
  }
  if (id === "sohkoop") for (const k of SR.QUESTS) { keys.push(k); const v = SR.getP(j, k); if (v !== undefined) was[k] = clone(v); }
  if (id === "sohkoop" && !opt.rando) {
    // Ohne Häkchen bei „Randomizer“ gibt es im Spiel auch keinen: Eine neue Datei ist immer das normale Spiel, auch mit Majora-Masken
    SR.setP(j, "CVars.gRemote.Sail", undefined);
    for (const k of SR.QUESTS) if (/Normal|Randomizer/.test(k)) SR.setP(j, k, /Randomizer/.test(k) ? 1 : 0);
  }
  if (opt.rando) {
    // Einstellungen wie im Rennen (shiprace.js). Den Seed erstellt das Spiel über die Fernsteuerung „Sail“ an o.sailPort.
    for (const k of SR.KEYS.soh) { keys.push(k); const v = SR.getP(j, k); if (v !== undefined) was[k] = clone(v); }
    SR.setP(j, "CVars.gRandoSettings", Object.assign(SR.toValues(o.defs, opt.rando.settings), { DontGenerateSpoiler: 0, ManualSeedEntry: 0 }));
    SR.setP(j, "CVars.gRemote.Sail", { Enabled: 1, Host: "127.0.0.1", Port: o.sailPort });
    SR.setP(j, "CVars.gGeneral.SpoilerLog", "");
    // Nur „Randomizer“ zur Auswahl lassen, sonst legt jemand aus Versehen eine normale Datei im Randomizer-Raum an
    for (const k of SR.QUESTS) SR.setP(j, k, /Randomizer/.test(k) ? 0 : 1);
  }
  SR.setP(j, KEY, a); SR.setP(j, BG, 0); SR.writeConf(file, j);
  return { how: "ship", file, keys, old: was };
}
// Vor einem normalen Start: Hat das Programm nach dem Aufräumen noch den Koop-Raum gespeichert (z. B. weil der Launcher
// vorher geschlossen wurde), darf das normale Spiel sich nicht damit verbinden.
function clearStale(id, exe) {
  const KEY = KEYS[id], file = SR.confFile(id, exe), j = SR.readConf(file); if (!ours(SR.getP(j, KEY))) return false;
  SR.setP(j, KEY, undefined); SR.writeConf(file, j); return true;
}
module.exports = { KEYS, roomId, cleanOpt, prepare, clearStale };
