// Controller-Kategorien (emulierte Controller) und Schreiben der Belegung in die Emulatoren.
// Physische Eingaben nach dem Standard-Layout: a b x y lb rb lt rt back start ls rs guide up down left right
// sowie Stick-Richtungen lx- lx+ ly- ly+ rx- rx+ ry- ry+ (ly- = Stick nach oben).
const fs = require("fs"), path = require("path");

const CATS = [
  { id: "nes", name: "NES", emus: ["mesen"], auto: false, inputs: [["A", "b"], ["B", "a"], ["Start", "start"], ["Select", "back"], ["Hoch", "up"], ["Runter", "down"], ["Links", "left"], ["Rechts", "right"]] },
  { id: "snes", name: "SNES", emus: ["mesen"], auto: false, inputs: [["A", "b"], ["B", "a"], ["X", "y"], ["Y", "x"], ["L", "lb"], ["R", "rb"], ["Start", "start"], ["Select", "back"], ["Hoch", "up"], ["Runter", "down"], ["Links", "left"], ["Rechts", "right"]] },
  { id: "gb", name: "Game Boy / Color", emus: ["mesen"], auto: false, inputs: [["A", "b"], ["B", "a"], ["Start", "start"], ["Select", "back"], ["Hoch", "up"], ["Runter", "down"], ["Links", "left"], ["Rechts", "right"]] },
  { id: "gba", name: "Game Boy Advance", emus: ["mgba"], auto: true, inputs: [["A", "b"], ["B", "a"], ["L", "lb"], ["R", "rb"], ["Start", "start"], ["Select", "back"], ["Hoch", "up"], ["Runter", "down"], ["Links", "left"], ["Rechts", "right"]] },
  { id: "n64", name: "Nintendo 64", emus: ["soh", "2s2h"], auto: false, inputs: [["A", "a"], ["B", "x"], ["Z", "lt"], ["L", "lb"], ["R", "rt"], ["Start", "start"], ["C-Hoch", "ry-"], ["C-Runter", "ry+"], ["C-Links", "rx-"], ["C-Rechts", "rx+"], ["Stick hoch", "ly-"], ["Stick runter", "ly+"], ["Stick links", "lx-"], ["Stick rechts", "lx+"]] },
  { id: "gc", name: "GameCube-Controller", emus: ["dolphin"], auto: true, inputs: [["A", "a"], ["B", "x"], ["X", "b"], ["Y", "y"], ["Z", "rb"], ["L", "lt"], ["R", "rt"], ["Start", "start"], ["Stick hoch", "ly-"], ["Stick runter", "ly+"], ["Stick links", "lx-"], ["Stick rechts", "lx+"], ["C-Stick hoch", "ry-"], ["C-Stick runter", "ry+"], ["C-Stick links", "rx-"], ["C-Stick rechts", "rx+"], ["Steuerkreuz hoch", "up"], ["Steuerkreuz runter", "down"], ["Steuerkreuz links", "left"], ["Steuerkreuz rechts", "right"]] },
  { id: "wii", name: "Wii-Fernbedienung + Nunchuk", emus: ["dolphin"], auto: true, inputs: [["A", "a"], ["B", "rt"], ["1", "x"], ["2", "y"], ["−", "back"], ["+", "start"], ["Home", "guide"], ["Steuerkreuz hoch", "up"], ["Steuerkreuz runter", "down"], ["Steuerkreuz links", "left"], ["Steuerkreuz rechts", "right"], ["Schütteln", "b"], ["Zeiger hoch", "ry-"], ["Zeiger runter", "ry+"], ["Zeiger links", "rx-"], ["Zeiger rechts", "rx+"], ["Schwert schwingen hoch", "ry-"], ["Schwert schwingen runter", "ry+"], ["Schwert schwingen links", "rx-"], ["Schwert schwingen rechts", "rx+"], ["Nunchuk C", "lb"], ["Nunchuk Z", "lt"], ["Nunchuk-Stick hoch", "ly-"], ["Nunchuk-Stick runter", "ly+"], ["Nunchuk-Stick links", "lx-"], ["Nunchuk-Stick rechts", "lx+"], ["Nunchuk schütteln", "rs"]] },
  { id: "ds", name: "Nintendo DS", emus: ["melonds"], auto: false, inputs: [["A", "b"], ["B", "a"], ["X", "y"], ["Y", "x"], ["L", "lb"], ["R", "rb"], ["Start", "start"], ["Select", "back"], ["Hoch", "up"], ["Runter", "down"], ["Links", "left"], ["Rechts", "right"]] },
  { id: "3ds", name: "Nintendo 3DS", emus: ["azahar"], auto: false, inputs: [["A", "b"], ["B", "a"], ["X", "y"], ["Y", "x"], ["L", "lb"], ["R", "rb"], ["ZL", "lt"], ["ZR", "rt"], ["Start", "start"], ["Select", "back"], ["Home", "guide"], ["Circle Pad hoch", "ly-"], ["Circle Pad runter", "ly+"], ["Circle Pad links", "lx-"], ["Circle Pad rechts", "lx+"], ["Steuerkreuz hoch", "up"], ["Steuerkreuz runter", "down"], ["Steuerkreuz links", "left"], ["Steuerkreuz rechts", "right"]] }
];
function defaults(id) { const c = CATS.find(x => x.id === id); const o = {}; c.inputs.forEach(([n, p]) => { o[n] = p; }); return o; }
function mapFor(cfg, id) { return Object.assign(defaults(id), (cfg.pads && cfg.pads[id]) || {}); }

// ---------- INI-Hilfen ----------
function readIni(file) { try { return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch (e) { return ""; } }
function setSection(text, name, lines) {
  const out = [], src = text.split(/\r?\n/); let skip = false, done = false;
  for (const l of src) {
    const m = l.match(/^\s*\[(.+)\]\s*$/);
    if (m) { if (skip) skip = false; if (m[1] === name) { out.push("[" + name + "]", ...lines); skip = true; done = true; continue; } }
    if (!skip) out.push(l);
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  if (!done) { if (out.length) out.push(""); out.push("[" + name + "]", ...lines); }
  return out.join("\r\n") + "\r\n";
}
function getKey(text, section, key) {
  let inS = false; for (const l of text.split(/\r?\n/)) { const m = l.match(/^\s*\[(.+)\]\s*$/); if (m) { inS = m[1] === section; continue; } if (inS) { const k = l.match(/^\s*([^=]+?)\s*=\s*(.*)$/); if (k && k[1] === key) return k[2]; } }
  return null;
}

// ---------- Dolphin ----------
const DOL = { a: "Button A", b: "Button B", x: "Button X", y: "Button Y", lb: "Shoulder L", rb: "Shoulder R", lt: "Trigger L", rt: "Trigger R", back: "Back", start: "Start", ls: "Thumb L", rs: "Thumb R", guide: "Guide",
  up: "Pad N", down: "Pad S", left: "Pad W", right: "Pad E", "lx-": "Left X-", "lx+": "Left X+", "ly-": "Left Y+", "ly+": "Left Y-", "rx-": "Right X-", "rx+": "Right X+", "ry-": "Right Y+", "ry+": "Right Y-" };
function dex(p) { return p && DOL[p] ? "`" + DOL[p] + "`" : ""; }
function dolphinDevice(pad) {
  const k = pad && pad.kind, id = ((pad && pad.id) || "").toLowerCase();
  if (k === "ps") return "SDL/0/" + (/0ce6|0df2|dualsense/.test(id) ? "PS5 Controller" : "PS4 Controller");
  if (k === "nx") return "SDL/0/Nintendo Switch Pro Controller";
  return "XInput/0/Gamepad";
}
// Benutzerordner so wählen wie Dolphin selbst: portable.txt → Dokumente → AppData → sonst portabel anlegen
function dolphinConf(exe, env) {
  const dir = path.dirname(exe);
  if (fs.existsSync(path.join(dir, "portable.txt"))) return path.join(dir, "User", "Config");
  for (const d of [env.documents && path.join(env.documents, "Dolphin Emulator"), env.appData && path.join(env.appData, "Dolphin Emulator")])
    if (d && fs.existsSync(d)) return path.join(d, "Config");
  fs.writeFileSync(path.join(dir, "portable.txt"), ""); return path.join(dir, "User", "Config");
}
function writeDolphin(exe, cfg, env) {
  const conf = dolphinConf(exe, env || {});
  fs.mkdirSync(conf, { recursive: true });
  const dev = dolphinDevice(cfg.padInfo), g = mapFor(cfg, "gc"), w = mapFor(cfg, "wii");
  const L = (k, n) => k + " = " + dex(g[n]);
  const gc = ["Device = " + dev, L("Buttons/A", "A"), L("Buttons/B", "B"), L("Buttons/X", "X"), L("Buttons/Y", "Y"), L("Buttons/Z", "Z"), L("Buttons/Start", "Start"),
    L("Main Stick/Up", "Stick hoch"), L("Main Stick/Down", "Stick runter"), L("Main Stick/Left", "Stick links"), L("Main Stick/Right", "Stick rechts"),
    L("C-Stick/Up", "C-Stick hoch"), L("C-Stick/Down", "C-Stick runter"), L("C-Stick/Left", "C-Stick links"), L("C-Stick/Right", "C-Stick rechts"),
    L("Triggers/L", "L"), L("Triggers/R", "R"), L("Triggers/L-Analog", "L"), L("Triggers/R-Analog", "R"),
    L("D-Pad/Up", "Steuerkreuz hoch"), L("D-Pad/Down", "Steuerkreuz runter"), L("D-Pad/Left", "Steuerkreuz links"), L("D-Pad/Right", "Steuerkreuz rechts")];
  const gf = path.join(conf, "GCPadNew.ini"); fs.writeFileSync(gf, setSection(readIni(gf), "GCPad1", gc));
  const W = (k, n) => k + " = " + dex(w[n]);
  const wm = ["Device = " + dev, "Source = 1", W("Buttons/A", "A"), W("Buttons/B", "B"), W("Buttons/1", "1"), W("Buttons/2", "2"), W("Buttons/-", "−"), W("Buttons/+", "+"), W("Buttons/Home", "Home"),
    W("D-Pad/Up", "Steuerkreuz hoch"), W("D-Pad/Down", "Steuerkreuz runter"), W("D-Pad/Left", "Steuerkreuz links"), W("D-Pad/Right", "Steuerkreuz rechts"),
    W("Shake/X", "Schütteln"), W("Shake/Y", "Schütteln"), W("Shake/Z", "Schütteln"),
    W("IR/Up", "Zeiger hoch"), W("IR/Down", "Zeiger runter"), W("IR/Left", "Zeiger links"), W("IR/Right", "Zeiger rechts"),
    W("Swing/Up", "Schwert schwingen hoch"), W("Swing/Down", "Schwert schwingen runter"), W("Swing/Left", "Schwert schwingen links"), W("Swing/Right", "Schwert schwingen rechts"),
    "Extension = Nunchuk", W("Nunchuk/Buttons/C", "Nunchuk C"), W("Nunchuk/Buttons/Z", "Nunchuk Z"),
    W("Nunchuk/Stick/Up", "Nunchuk-Stick hoch"), W("Nunchuk/Stick/Down", "Nunchuk-Stick runter"), W("Nunchuk/Stick/Left", "Nunchuk-Stick links"), W("Nunchuk/Stick/Right", "Nunchuk-Stick rechts"),
    W("Nunchuk/Shake/X", "Nunchuk schütteln"), W("Nunchuk/Shake/Y", "Nunchuk schütteln"), W("Nunchuk/Shake/Z", "Nunchuk schütteln")];
  const wf = path.join(conf, "WiimoteNew.ini"); fs.writeFileSync(wf, setSection(readIni(wf), "Wiimote1", wm));
}

// ---------- mGBA (SDL-Joystick-Indizes, 0.10.x) ----------
const SDLB = {
  xbox: { btn: { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, back: 6, start: 7, ls: 8, rs: 9, guide: 10 }, hat: true },
  hid: { btn: { a: 0, b: 1, x: 2, y: 3, back: 4, guide: 5, start: 6, ls: 7, rs: 8, lb: 9, rb: 10, up: 11, down: 12, left: 13, right: 14 }, hat: false }
};
const AX = { "lx-": "-0", "lx+": "+0", "ly-": "-1", "ly+": "+1", "rx-": "-2", "rx+": "+2", "ry-": "-3", "ry+": "+3", lt: "+4", rt: "+5" };
function mgbaFile(exe, env) {
  const dir = path.dirname(exe);
  if (fs.existsSync(path.join(dir, "portable.ini"))) return path.join(dir, "config.ini");
  const a = env.appData && path.join(env.appData, "mGBA");
  if (a && fs.existsSync(a)) return path.join(a, "config.ini");
  fs.writeFileSync(path.join(dir, "portable.ini"), ""); return path.join(dir, "config.ini");
}
function writeMgba(exe, cfg, env) {
  const file = mgbaFile(exe, env || {});
  const T = (cfg.padInfo && (cfg.padInfo.kind === "ps" || cfg.padInfo.kind === "nx")) ? SDLB.hid : SDLB.xbox;
  const m = mapFor(cfg, "gba"), KEYS = { A: 0, B: 1, Select: 2, Start: 3, Rechts: 4, Links: 5, Hoch: 6, Runter: 7, R: 8, L: 9 };
  const NAME = { A: "A", B: "B", Select: "Select", Start: "Start", Rechts: "Right", Links: "Left", Hoch: "Up", Runter: "Down", R: "R", L: "L" };
  const HAT = { up: "Up", down: "Down", left: "Left", right: "Right" };
  const lines = [], axisUsed = {};
  Object.keys(KEYS).forEach(k => {
    const p = m[k]; if (!p) return; const n = NAME[k];
    if (T.btn[p] != null) lines.push("key" + n + "=" + T.btn[p]);
    else if (HAT[p] && T.hat) lines.push("hat0" + HAT[p] + "=" + KEYS[k]);
    else if (AX[p]) { lines.push("axis" + n + "Axis=" + AX[p], "axis" + n + "Value=" + (AX[p][0] === "-" ? -16384 : 16384)); axisUsed[n] = 1; }
  });
  // Linker Stick bewegt zusätzlich immer das Steuerkreuz
  [["Up", "-1"], ["Down", "+1"], ["Left", "-0"], ["Right", "+0"]].forEach(([n, a]) => { if (!axisUsed[n]) lines.push("axis" + n + "Axis=" + a, "axis" + n + "Value=" + (a[0] === "-" ? -16384 : 16384)); });
  fs.writeFileSync(file, setSection(readIni(file), "gba.input.SDLB", lines));
}

function apply(emuId, exe, cfg, env) {
  if (!exe || !fs.existsSync(exe)) return false;
  if (emuId === "dolphin") { writeDolphin(exe, cfg, env); return true; }
  if (emuId === "mgba") { writeMgba(exe, cfg, env); return true; }
  return false;
}
module.exports = { CATS, defaults, apply, dolphinConf, _test: { setSection, getKey, writeDolphin, writeMgba } };
