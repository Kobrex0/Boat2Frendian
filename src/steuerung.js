// Alte und neue Steuerung für Ship of Harkinian (Ocarina of Time) und 2 Ship 2 Harkinian (Majora's Mask), Schalter auf der Spielseite (cfg.shipPad).
//   alt: C-Tasten auf dem rechten Stick (Standard der Programme)
//   neu: rechter Stick = freie Kamera („Free Look“ der Programme) und Zielen, C-Tasten auf dem Steuerkreuz
// Der Launcher ändert dafür vor dem Start nur die Einstellungsdatei: die Belegung von Controller 1 am rechten Stick und am Steuerkreuz, alles andere
// (Tastatur, übrige Tasten) bleibt. Umgestellt wird nur beim Wechsel, danach zählt, was im Spiel selbst eingestellt wird. Was vorher galt, steht in MARK
// (die Programme lassen den Abschnitt stehen, und er wandert mit, wenn der Launcher die Datei auf ein anderes Programm überträgt).
// Namen und Kennungen wie in libultraship (ship/controller/controldevice/controller): „P0-B8-SDLB11“ = Controller 1, Taste 0x8 (C-Hoch), SDL-Taste 11.
"use strict";
const SR = require("./shiprace.js");
// Wo die Belegung steht, legt jedes Programm selbst fest (CMake/lus-cvars.cmake, CVAR_PREFIX_CONTROLLERS), bei allen fünf ist es gSettings.Controllers.
// Bis 1.18 stand sie in ALT (Vorgabe von libultraship). Das liest keines der Programme, deshalb blieb die Belegung dort immer die alte.
const C = "CVars.gSettings.Controllers", ALT = "CVars.gControllers", P1 = C + ".Port1", MARK = "CVars.gBoat2Frendian.Steuerung", STAND = 2;
const LOOK = { soh: "CVars.gSettings.FreeLook.Enabled", "2s2h": "CVars.gEnhancements.Camera.FreeLook.Enable" };
// Umsehen aus Links Augen (C-Hoch) und Zielen mit Bogen und Co.: geht sonst nur mit dem linken Stick, bei „neu“ mit beiden
const AIM = { soh: "CVars.gSettings.Controls.RightStickAim", "2s2h": "CVars.gEnhancements.Camera.FirstPerson.RightStickEnabled" };
const base = id => /^2s2h/.test(id) ? "2s2h" : "soh", look = id => LOOK[base(id)], aim = id => AIM[base(id)];
const view = (j, id, m) => { SR.setP(j, look(id), m.Kamera ? 1 : 0); if (m.Zielen !== undefined) SR.setP(j, aim(id), m.Zielen ? 1 : 0); };
const BIT = { CRight: 1, CLeft: 2, CDown: 4, CUp: 8, R: 16, L: 32, DRight: 256, DLeft: 512, DDown: 1024, DUp: 2048, Start: 4096, Z: 8192, B: 16384, A: 32768 };
const nameOf = bit => Object.keys(BIT).find(k => BIT[k] === bit) || String(bit);
// Steuerkreuz in SDL: 11 hoch, 12 runter, 13 links, 14 rechts. Rechter Stick: Achse 2 (links/rechts) und 3 (hoch/runter).
const PAD = { CUp: 11, CDown: 12, CLeft: 13, CRight: 14 };
const TAKEN = /^P0-B\d+-SDL(B1[1-4]|A[23]-AD[PN])$/;
// Standardbelegung, falls das Programm noch nie gestartet wurde (ControllerDefaultMappings.cpp)
const STD = { A: ["SDLB0", "KB45"], B: ["SDLB1", "KB46"], L: ["SDLB9", "KB18"], R: ["SDLA5-ADP", "KB19"], Z: ["SDLA4-ADP", "KB44"], Start: ["SDLB6", "KB57"],
  CUp: ["SDLA3-ADN", "KB328"], CDown: ["SDLA3-ADP", "KB336"], CLeft: ["SDLA2-ADN", "KB331"], CRight: ["SDLA2-ADP", "KB333"],
  DUp: ["SDLB11", "KB20"], DDown: ["SDLB12", "KB34"], DLeft: ["SDLB13", "KB33"], DRight: ["SDLB14", "KB35"] };
const DIR = ["Left", "Right", "Up", "Down"], KEYS = [30, 32, 17, 31]; // WASD
const axis = (stick, d) => "P0-S" + stick + "-D" + d + "-SDLA" + (stick * 2 + (d > 1 ? 1 : 0)) + "-AD" + (d % 2 ? "P" : "N");

const split = v => String(v || "").split(",").filter(Boolean);
function setIds(j, key, ids) { SR.setP(j, key, ids.length ? ids.join(",") + "," : undefined); }
function define(j, id) {
  const m = /^P0-(?:B(\d+)|S(\d)-D(\d))-(?:SDLB(\d+)|SDLA(\d+)-AD([PN])|KB(\d+))$/.exec(id), o = {}; if (!m) return;
  const how = m[4] ? "SDLButton" : m[5] ? "SDLAxisDirection" : "KeyboardKey";
  if (m[1]) Object.assign(o, { ButtonMappingClass: how + "ToButtonMapping", Bitmask: +m[1] });
  else Object.assign(o, { AxisDirectionMappingClass: how + "ToAxisDirectionMapping", Stick: +m[2], Direction: +m[3] });
  if (m[4]) o.SDLControllerButton = +m[4]; else if (m[5]) Object.assign(o, { SDLControllerAxis: +m[5], AxisDirection: m[6] === "P" ? 1 : -1 }); else o.KeyboardScancode = +m[7];
  SR.setP(j, C + (m[1] ? ".ButtonMappings." : ".AxisDirectionMappings.") + id, o);
}
// Tasten heißen in der Datei nach ihrer Nummer („8ButtonMappingIds“ = C-Hoch). Namen („CUpButtonMappingIds“) sind im Programm vorgesehen, werden dort aber nie
// gesetzt (ship/…/ControlDeck.cpp, mButtonNames bleibt leer). Stehen in einer Datei nur Namen, weil eine neuere Version das ändert, gelten die Namen.
const byName = j => { const k = Object.keys(SR.getP(j, P1 + ".Buttons") || {}); return k.includes("AButtonMappingIds") && !k.some(x => /^\d/.test(x)); };
const btnKey = (j, n) => P1 + ".Buttons." + (byName(j) ? n : BIT[n]) + "ButtonMappingIds", stickKey = (s, d) => P1 + (s ? ".RightStick." : ".LeftStick.") + DIR[d] + "AxisDirectionMappingIds";
function add(j, key, id) { const l = split(SR.getP(j, key)); if (!l.includes(id)) l.push(id); setIds(j, key, l); define(j, id); }

function defaults(j) {
  for (const n in STD) for (const x of STD[n]) add(j, btnKey(j, n), "P0-B" + BIT[n] + "-" + x);
  for (let d = 0; d < 4; d++) { add(j, stickKey(0, d), axis(0, d)); add(j, stickKey(0, d), "P0-S0-D" + d + "-KB" + KEYS[d]); add(j, stickKey(1, d), axis(1, d)); }
  SR.setP(j, P1 + ".RumbleMappingIds", "P0,"); SR.setP(j, C + ".RumbleMappings.P0", { RumbleMappingClass: "SDLRumbleMapping", LowFrequencyIntensity: 50, HighFrequencyIntensity: 50 });
  SR.setP(j, P1 + ".HasConfig", 1);
}
// Alles, was auf dem rechten Stick oder dem Steuerkreuz liegt, von den Tasten nehmen
function free(j) {
  const B = SR.getP(j, P1 + ".Buttons") || {}, gone = [];
  for (const k of Object.keys(B)) { const l = split(B[k]), t = l.filter(x => TAKEN.test(x)); if (t.length) { gone.push(...t); setIds(j, P1 + ".Buttons." + k, l.filter(x => !TAKEN.test(x))); } }
  return gone;
}
// Rest von 1.18 wegräumen: Dort wurde nur die freie Kamera wirklich umgestellt
function tidy(j, id) {
  const m = SR.getP(j, MARK); if (!m || m.Stand === STAND) return false;
  if (m.Art === "neu") view(j, id, m);
  SR.setP(j, ALT, undefined); SR.setP(j, MARK, { Art: "alt", Stand: STAND }); return true;
}
// Im Spiel auf „Standard“ zurückgesetzt: Alle vier C-Tasten liegen wieder auf dem rechten Stick, die neue Steuerung ist also weg
const reset = j => Object.keys(PAD).every(n => split(SR.getP(j, btnKey(j, n))).includes("P0-B" + BIT[n] + "-" + STD[n][0]));
function change(j, id, want) {
  const old = tidy(j, id); let m = SR.getP(j, MARK), isNew = !!(m && m.Art === "neu");
  if (isNew && want === "neu" && SR.getP(j, P1 + ".HasConfig") && reset(j)) { view(j, id, m); isNew = false; }
  if (isNew === (want === "neu")) return old;
  if (want === "neu") {
    if (!SR.getP(j, P1 + ".HasConfig")) defaults(j);
    const was = SR.getP(j, look(id)), wasAim = SR.getP(j, aim(id)), gone = free(j);
    for (const n in PAD) add(j, btnKey(j, n), "P0-B" + BIT[n] + "-SDLB" + PAD[n]);
    for (let d = 0; d < 4; d++) if (!split(SR.getP(j, stickKey(1, d))).some(x => /-SDLA/.test(x))) add(j, stickKey(1, d), axis(1, d));
    SR.setP(j, look(id), 1); SR.setP(j, aim(id), 1); SR.setP(j, MARK, { Art: "neu", Vorher: gone.join(","), Kamera: was ? 1 : 0, Zielen: wasAim ? 1 : 0, Stand: STAND });
  } else {
    if (SR.getP(j, P1 + ".HasConfig")) { free(j); for (const x of split(m.Vorher)) if (TAKEN.test(x)) add(j, btnKey(j, nameOf(+/B(\d+)/.exec(x)[1])), x); }
    view(j, id, m); SR.setP(j, MARK, { Art: "alt", Stand: STAND });
  }
  return true;
}
// Vor dem Start: Einstellungsdatei von id (soh, sohkoop, sohmasks, 2s2h, 2s2hkoop) auf die gewählte Steuerung bringen
function apply(id, exe, want) { const f = SR.confFile(id, exe), j = SR.readConf(f); if (!change(j, id, want)) return false; SR.writeConf(f, j); return true; }
// Vorauswahl für den Schalter, wenn noch nichts gewählt ist: Wer weder Ocarina of Time noch Majora's Mask hier gespielt hat, kennt die alte Belegung nicht und
// bekommt die neue. Alle anderen behalten, was sie gewohnt sind. Ist erst ein Spiel eingestellt, gilt dieselbe Wahl auch für das andere.
function preset(cfg) {
  const p = Object.assign({}, cfg.shipPad), ids = Object.keys(LOOK); if (ids.every(id => p[id])) return false;
  const used = () => ["Ocarina of Time", "Majora’s Mask"].some(t => cfg.play && cfg.play[t]) || Object.keys(SR.CONF).some(id => { const e = cfg.emuPaths && cfg.emuPaths[id];
    try { return !!(e && SR.getP(SR.readConf(SR.confFile(id, e.exe)), P1 + ".HasConfig")); } catch (x) { return true; } });
  const d = p.soh || p["2s2h"] || (used() ? "alt" : "neu"); for (const id of ids) p[id] = p[id] || d;
  cfg.shipPad = p; return true;
}
module.exports = { apply, change, preset };
