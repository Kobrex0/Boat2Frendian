// Alte und neue Steuerung für Ship of Harkinian (Ocarina of Time) und 2 Ship 2 Harkinian (Majora's Mask), Schalter auf der Spielseite (cfg.shipPad).
//   alt: C-Tasten auf dem rechten Stick (Standard der Programme)
//   neu: rechter Stick = freie Kamera („Free Look“ der Programme) und Zielen, C-Tasten auf dem Steuerkreuz
//   maus: Controller wie „neu“, dazu Umsehen und Zielen mit der Maus und eine passende Tastenbelegung (Abschnitt „Maus und Tastatur“ unten)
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
  const m = /^P0-(?:B(\d+)|S(\d)-D(\d))-(?:SDLB(\d+)|SDLA(\d+)-AD([PN])|KB(\d+)|MOUSE(\d))$/.exec(id), o = {}; if (!m) return;
  const how = m[4] ? "SDLButton" : m[5] ? "SDLAxisDirection" : m[8] ? "MouseButton" : "KeyboardKey";
  if (m[1]) Object.assign(o, { ButtonMappingClass: how + "ToButtonMapping", Bitmask: +m[1] });
  else Object.assign(o, { AxisDirectionMappingClass: how + "ToAxisDirectionMapping", Stick: +m[2], Direction: +m[3] });
  if (m[4]) o.SDLControllerButton = +m[4]; else if (m[5]) Object.assign(o, { SDLControllerAxis: +m[5], AxisDirection: m[6] === "P" ? 1 : -1 }); else if (m[8]) o.MouseButton = +m[8]; else o.KeyboardScancode = +m[7];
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
function pad(j, id, want) {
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

// ---------- Maus und Tastatur ----------
// Ship of Harkinian kann das Umsehen mit der Maus selbst (soh/Enhancements/controls/Mouse.cpp), 2 Ship 2 Harkinian nur mit unserem Patch
// (tools/koop-2ship/maus.patch: Koop-Programm und 2ship-maus.exe, siehe exeMaus in main.js). Beide lesen gSettings.EnableMouse.
// Kennungen wie in libultraship: KB = Tastatur (Scancode), MOUSE0 links, MOUSE1 Rad gedrückt, MOUSE2 rechts.
// Frei bleiben müssen: Tab (HD-Texturen), Esc/F1 (Menü), F2 (Maus frei), Strg (Strg+R setzt das Spiel zurück).
const MAUS = "CVars.gBoat2Frendian.Maus", S = "CVars.gSettings.";
const TASTEN = { A: ["KB57"], B: ["MOUSE0"], Z: ["MOUSE2"], R: ["KB42"], L: ["KB50"], Start: ["KB28", "KB34"], CUp: ["KB33", "MOUSE1"], CLeft: ["KB16", "KB2"], CDown: ["KB18", "KB3"], CRight: ["KB19", "KB4"],
  DUp: ["KB328"], DLeft: ["KB331"], DRight: ["KB333"], DDown: ["KB336"] };
// Maus nach vorn = nach oben schauen. In Ship of Harkinian gelten Umkehrung und Tempo auch für die Sticks, darum kommt beim Zurückschalten alles auf den alten Stand.
const AN = { soh: { EnableMouse: 1, AutoCaptureMouse: 1, DisableThirdPersonMouse: 0, DisableFirstPersonAutoCenterView: 1, "FreeLook.InvertYAxis": 0, "Controls.InvertAimingYAxis": 0, "FirstPersonCameraSensitivity.Enabled": 1 },
  "2s2h": { EnableMouse: 1, AutoCaptureMouse: 1 } };
const TEMPO = { soh: { "FreeLook.CameraSensitivity.X": 0.5, "FreeLook.CameraSensitivity.Y": 0.5, "FirstPersonCameraSensitivity.X": 1.5, "FirstPersonCameraSensitivity.Y": 1.5 }, "2s2h": { MouseSensitivity: 1 } };
const KM = /^P0-(?:B\d+|S\d-D\d)-(?:KB|MOUSE|WHEEL)/, PLACES = ["Buttons", "LeftStick", "RightStick"];
const tempo = t => Math.min(3, Math.max(0.2, Number(t) || 1));
// Alles, was auf Tastatur und Maus liegt, wegnehmen und als [Stelle, Kennung] zurückgeben
function takeKeys(j) {
  const out = [];
  for (const p of PLACES) { const o = SR.getP(j, P1 + "." + p) || {}; for (const k of Object.keys(o)) { const l = split(o[k]), t = l.filter(x => KM.test(x)); if (!t.length) continue; for (const x of t) out.push([p + "." + k, x]); setIds(j, P1 + "." + p + "." + k, l.filter(x => !KM.test(x))); } }
  return out;
}
function putKeys(j, list) { for (const [k, x] of list) { const key = P1 + "." + k, l = split(SR.getP(j, key)); if (!l.includes(x)) l.push(x); setIds(j, key, l); if (!/-WHEEL/.test(x)) define(j, x); } }
function ourKeys(j) {
  for (const n in TASTEN) for (const x of TASTEN[n]) add(j, btnKey(j, n), "P0-B" + BIT[n] + "-" + x);
  for (let d = 0; d < 4; d++) add(j, stickKey(0, d), "P0-S0-D" + d + "-KB" + KEYS[d]);
}
const parse = s => { try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
// Im Spiel auf „Standard“ zurückgesetzt: A wieder auf X, C-Hoch wieder auf Pfeil hoch
const keysReset = j => ["A", "CUp"].every(n => split(SR.getP(j, btnKey(j, n))).includes("P0-B" + BIT[n] + "-" + STD[n][1]));
function mouse(j, id, on, t) {
  const m = SR.getP(j, MAUS) || {}, b = base(id); t = tempo(t); if (!on && !m.An) return false;
  if (on) {
    if (!SR.getP(j, P1 + ".HasConfig")) defaults(j);
    const first = !m.An; if (!first && m.Tempo === String(t) && !keysReset(j)) return false;
    if (first) {
      const all = Object.keys(AN[b]).concat(Object.keys(TEMPO[b]));
      m.Werte = JSON.stringify(all.map(k => [k, SR.getP(j, S + k), SR.isF(j, S + k)]).filter(x => x[1] !== undefined));
      m.Tasten = JSON.stringify(takeKeys(j)); const own = parse(m.Eigene); if (own.length) putKeys(j, own); else ourKeys(j);
      for (const k in AN[b]) SR.setP(j, S + k, AN[b][k]);
    } else if (keysReset(j)) { takeKeys(j); ourKeys(j); }
    if (m.Tempo !== String(t) || first) for (const k in TEMPO[b]) SR.setF(j, S + k, Math.round(TEMPO[b][k] * t * 100) / 100);
    SR.setP(j, MAUS, { An: 1, Tempo: String(t), Werte: m.Werte, Tasten: m.Tasten });
  } else {
    // Im Spiel geänderte Tasten für das nächste Mal merken
    const own = takeKeys(j), was = parse(m.Werte); putKeys(j, parse(m.Tasten));
    for (const k of Object.keys(AN[b]).concat(Object.keys(TEMPO[b]))) { const x = was.find(y => y[0] === k); if (x && x[2]) SR.setF(j, S + k, x[1]); else SR.setP(j, S + k, x ? x[1] : undefined); }
    for (const k of ["FirstPersonCameraSensitivity", "FreeLook.CameraSensitivity"]) { const o = SR.getP(j, S + k); if (o && !Object.keys(o).length) SR.setP(j, S + k, undefined); } // keine leeren Abschnitte
    SR.setP(j, MAUS, { An: 0, Eigene: JSON.stringify(own) });
  }
  return true;
}
function change(j, id, want, t) { const a = pad(j, id, want === "alt" ? "alt" : "neu"), b = mouse(j, id, want === "maus", t); return a || b; }
const ART = ["alt", "neu", "maus"], wahl = (cfg, id) => { const w = (cfg.shipPad || {})[id]; return ART.includes(w) ? w : "alt"; };

// Vor dem Start: Einstellungsdatei von id (soh, sohkoop, sohmasks, 2s2h, 2s2hkoop) auf die gewählte Steuerung bringen
function apply(id, exe, want, t) { const f = SR.confFile(id, exe), j = SR.readConf(f); if (!change(j, id, want, t)) return false; SR.writeConf(f, j); return true; }
// Vorauswahl für den Schalter, wenn noch nichts gewählt ist: Wer weder Ocarina of Time noch Majora's Mask hier gespielt hat, kennt die alte Belegung nicht und
// bekommt die neue. Alle anderen behalten, was sie gewohnt sind. Ist erst ein Spiel eingestellt, gilt dieselbe Wahl auch für das andere.
function preset(cfg) {
  const p = Object.assign({}, cfg.shipPad), ids = Object.keys(LOOK); if (ids.every(id => p[id])) return false;
  const used = () => ["Ocarina of Time", "Majora’s Mask"].some(t => cfg.play && cfg.play[t]) || Object.keys(SR.CONF).some(id => { const e = cfg.emuPaths && cfg.emuPaths[id];
    try { return !!(e && SR.getP(SR.readConf(SR.confFile(id, e.exe)), P1 + ".HasConfig")); } catch (x) { return true; } });
  const d = p.soh || p["2s2h"] || (used() ? "alt" : "neu"); for (const id of ids) p[id] = p[id] || d;
  cfg.shipPad = p; return true;
}
module.exports = { apply, change, preset, wahl, tempo, ART };
