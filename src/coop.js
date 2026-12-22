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
// eine Farbe pro Platz im Raum, damit man sich im Spiel unterscheiden kann
const COLORS = [[100, 255, 100], [90, 160, 255], [255, 100, 100], [255, 220, 80], [200, 120, 255], [255, 160, 70], [90, 235, 235], [255, 150, 210], [240, 240, 240], [170, 200, 90]];
// Hat der Spieler im Spiel selbst eine Farbe gewählt (F1 → Network → Anchor), bleibt sie. Eine Farbe aus der Liste oben kam vom Launcher.
const rgb = v => v && typeof v === "object" ? [v.R | 0, v.G | 0, v.B | 0].join() : "";
const picked = a => { const v = rgb(a && a.Color && a.Color.Value); return !!v && !COLORS.some(c => c.join() === v); };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const ours = a => !!(a && typeof a === "object" && String(a.RoomId || "").startsWith(MARK));

// Die Raum-ID ist bei Anchor zugleich das Passwort. Aus dem Raum-Code des Launchers wird bei allen dieselbe ID.
function roomId(code) {
  const c = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.length !== 6) throw new Error("Kein gültiger Raum-Code für den Koop.");
  return MARK + crypto.createHash("sha256").update("boat2frendian-koop:" + c).digest("hex").slice(0, 24);
}
function playerName(n) { return String(n || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 24) || "Spieler"; }

function prepare(id, exe, o) {
  const KEY = KEYS[id], file = SR.confFile(id, exe), j = SR.readConf(file); let old = clone(SR.getP(j, KEY)); const bg = SR.getP(j, BG);
  if (ours(old)) old = id === "sohkoop" && picked(old) ? { Color: old.Color } : undefined; // Rest von einem früheren Koop-Start, der nicht aufgeräumt werden konnte
  const seat = Math.max(0, Number(o.seat) | 0), c = COLORS[seat % COLORS.length], a = clone(old) || {};
  Object.assign(a, { Enabled: 1, Host: "anchor.hm64.org", Port: 43383, RoomId: roomId(o.room), TeamId: "default", Name: playerName(o.name) });
  if (id === "sohkoop") { if (!picked(a)) a.Color = Object.assign({}, a.Color, { Value: { R: c[0], G: c[1], B: c[2], A: 255, Type: "RGBA" } }); }
  else { a.Color = { R: c[0], G: c[1], B: c[2], Type: "RGB" }; a.RoomSettings = Object.assign({ PvpMode: 1 }, a.RoomSettings); } // 1 = Mitspieler im selben Team verletzen sich nicht
  SR.setP(j, KEY, a); SR.setP(j, BG, 0); SR.writeConf(file, j);
  const was = {}; if (old !== undefined) was[KEY] = old; if (bg !== undefined) was[BG] = clone(bg);
  // autoColors: Eine andere Farbe hat der Spieler selbst gewählt, sie überlebt das Zurückstellen (shiprace.js)
  return Object.assign({ how: "ship", file, keys: [KEY, BG], old: was }, id === "sohkoop" ? { autoColors: COLORS.map(c => c.join()) } : {});
}
// Vor einem normalen Start: Hat das Programm nach dem Aufräumen noch den Koop-Raum gespeichert (z. B. weil der Launcher
// vorher geschlossen wurde), darf das normale Spiel sich nicht damit verbinden.
function clearStale(id, exe) {
  const KEY = KEYS[id], file = SR.confFile(id, exe), j = SR.readConf(file); if (!ours(SR.getP(j, KEY))) return false;
  SR.setP(j, KEY, undefined); SR.writeConf(file, j); return true;
}
module.exports = { KEYS, roomId, prepare, clearStale };
