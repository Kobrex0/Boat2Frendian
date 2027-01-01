// Grafik pro Spiel (cfg.grafik[Titel]): "original", "schoen" oder "schwach". Ohne Eintrag gelten die eigenen Einstellungen im Programm.
//   Dolphin            nur Schalter beim Start (-C), es bleibt nichts zurück
//   SoH, 2S2H          Einstellungsdatei; was vorher galt, steht in MARK in derselben Datei (sie wandert zwischen den Programmen)
//   Azahar, melonDS, mGBA, Mesen   Einstellungsdatei; was vorher galt, steht in cfg.grafikAlt[Programm]
//   Cemu               fertige Auflösungs-Pakete aus tools/cemu-grafik (cemu_graphic_packs, CC0), als eigenes Graphic Pack abgelegt
// Diese Programme kennen nur eine Einstellung für alle Spiele. Darum stellt der Launcher vor jedem Start erst zurück und dann neu ein.
// Was im Programm selbst danach geändert wurde, bleibt.
"use strict";
const fs = require("fs"), path = require("path");
const SR = require("./shiprace.js"), SAVES = require("./saves.js"), PADS = require("./padcfg.js");
const ART = ["original", "schoen", "schwach"], MARK = "CVars.gBoat2Frendian.Grafik", CEMU_DIR = "Boat2Frendian Grafik", MESEN = "Video.";
const SHIP = /^(soh|2s2h)/, NO_WEAK = ["mesen", "mgba", "melonds"]; // alte 2D- und DS-Spiele laufen auch auf schwachen PCs
const KNOWN = ["dolphin", "azahar", "melonds", "mgba", "mesen", "cemu", "soh", "2s2h"];
const arten = emu => !KNOWN.includes(emu) ? [] : NO_WEAK.includes(emu) ? ART.slice(0, 2) : ART.slice();
const wahl = (cfg, title, emu) => { const w = (cfg.grafik || {})[title]; return arten(emu).includes(w) ? w : ""; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), H = h => Number(h) > 0 ? Number(h) : 1080;

// ---------- Dolphin ----------
function dolphinArgs(art, h) {
  if (!ART.includes(art)) return [];
  const G = { "Settings.InternalResolution": art === "schoen" ? clamp(Math.ceil(H(h) / 360), 3, 6) : 1, "Settings.MSAA": 1, "Settings.SSAA": "False", "Enhancements.MaxAnisotropy": art === "schoen" ? 4 : 0, "Enhancements.ForceTextureFiltering": 0 };
  if (art === "schwach") G["Settings.ShaderCompilationMode"] = 3; // Bilder nicht aufhalten, wenn ein Effekt zum ersten Mal vorkommt
  return Object.keys(G).flatMap(k => ["-C", "Graphics." + k + "=" + G[k]]);
}

// ---------- Ship of Harkinian / 2 Ship 2 Harkinian ----------
function shipSet(id, art) {
  const S = "CVars.gSettings.", F = /^2s2h/.test(id) ? "CVars.g" : S;
  // LowResMode 1 = „N64 Mode“ (320 × 240), 20 Bilder pro Sekunde wie auf dem N64
  return [[S + "AdvancedResolution.Enabled", 0], [S + "LowResMode", art === "original" ? 1 : 0], [S + "InternalResolution", art === "schwach" ? 0.5 : 1, true], [S + "MSAAValue", art === "schoen" ? 4 : 1],
    [F + "MatchRefreshRate", art === "schoen" ? 1 : 0], [F + "InterpolationFPS", art === "schwach" ? 30 : art === "schoen" ? 60 : 20]];
}
function shipChange(j, id, art) {
  const m = SR.getP(j, MARK) || {}; if ((m.Art || "") === art && !art) return false;
  if (m.Werte) { let L = []; try { L = JSON.parse(m.Werte); } catch (e) {} for (const [k, set, old, isF] of L) if (SR.getP(j, k) === set) { if (isF) SR.setF(j, k, old); else SR.setP(j, k, old === null ? undefined : old); } }
  if (!art) { SR.setP(j, MARK, undefined); return true; }
  const L = []; for (const [k, v, f] of shipSet(id, art)) { const o = SR.getP(j, k); L.push([k, v, o === undefined ? null : o, o !== undefined && SR.isF(j, k)]); if (f) SR.setF(j, k, v); else SR.setP(j, k, v); }
  SR.setP(j, MARK, { Art: art, Werte: JSON.stringify(L) }); return true;
}

// ---------- Einstellungsdateien mit Abschnitten (ini, toml) ----------
function lineOf(L, sec, key) {
  const h = L.findIndex(l => l.trim() === "[" + sec + "]"); if (h < 0) return { h, i: -1 };
  for (let i = h + 1; i < L.length && !/^\s*\[/.test(L[i]); i++) { const m = L[i].match(/^\s*([^=]+?)\s*=\s*(.*?)\s*$/); if (m && m[1] === key) return { h, i, v: m[2] }; }
  return { h, i: -1 };
}
const iniGet = (t, sec, key) => { const r = lineOf(t.split(/\r?\n/), sec, key); return r.i < 0 ? null : r.v; };
function iniSet(t, sec, key, v, gap) {
  const nl = /\r\n/.test(t) ? "\r\n" : "\n", L = t.split(/\r?\n/), r = lineOf(L, sec, key), line = key + (gap ? " = " : "=") + v;
  if (v === null) { if (r.i >= 0) L.splice(r.i, 1); }
  else if (r.i >= 0) L[r.i] = line; else if (r.h >= 0) L.splice(r.h + 1, 0, line);
  else { while (L.length && !L[L.length - 1].trim()) L.pop(); if (L.length) L.push(""); L.push("[" + sec + "]", line, ""); }
  return L.join(nl);
}
// → { file, set: [[Abschnitt, Schlüssel, Wert]], kind } oder null, wenn es (noch) keine Einstellungsdatei gibt
function plan(emu, exe, art, env, h) {
  const s = art === "schoen";
  if (emu === "azahar") return { kind: "azahar", file: path.join(SAVES.azaharUserDir(exe, env), "config", "qt-config.ini"), set: [["Renderer", "resolution_factor", String(s ? clamp(Math.ceil(H(h) / 240), 4, 8) : 1)], ["Renderer", "texture_filter", "0"], ["Renderer", "async_shader_compilation", String(art === "schwach")]] };
  if (emu === "melonds") return { kind: "toml", file: SAVES.melonToml(exe, env)[0], set: [["3D", "Renderer", s ? "1" : "0"], ["3D.GL", "ScaleFactor", String(s ? clamp(Math.ceil(H(h) / 270), 4, 8) : 1)], ["3D.GL", "HiresCoordinates", "true"], ["3D.Soft", "Threaded", "true"]] };
  if (emu === "mgba") { const sh = path.join(path.dirname(exe), "shaders", "xbr-lv2.shader"); return { kind: "ini", file: PADS.mgbaFile(exe, env), set: [["ports.qt", "resampleVideo", "0"], ["ports.qt", "interframeBlending", "0"], ["ports.qt", "shader", s && fs.existsSync(sh) ? sh : null]] }; }
  if (emu === "mesen") { const f = SAVES.mesenSettings(exe, env); return f && fs.existsSync(f) ? { kind: "json", file: f, set: [["", MESEN + "VideoFilter", s ? "xBRZ4x" : "None"], ["", MESEN + "UseBilinearInterpolation", false]] } : null; }
  return null;
}
const read = f => { try { return fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""); } catch (e) { if (e.code === "ENOENT") return ""; throw e; } };
function write(f, t) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".boat2frendian-tmp", t); fs.renameSync(f + ".boat2frendian-tmp", f); }
const same = (a, b) => String(a).replace(/\\+/g, "/").toLowerCase() === String(b).replace(/\\+/g, "/").toLowerCase();
function opener(kind, file) {
  const t0 = read(file); let t = t0;
  if (kind === "json") { const j = JSON.parse(t0 || "{}"); let ch = false; return { get: (s, k) => { const v = SR.getP(j, k); return v === undefined ? null : v; }, set: (s, k, v) => { ch = true; SR.setP(j, k, v === null ? undefined : v); }, save: () => { if (ch) write(file, JSON.stringify(j, null, 2)); } }; }
  return { get: (s, k) => iniGet(t, s, k), set: (s, k, v) => { t = iniSet(t, s, k, v, kind === "toml"); }, save: () => { if (t !== t0) write(file, t); } };
}
// Azahar liest einen Wert nur, wenn daneben nicht „default=true“ steht
const DEF = k => k + "\\default";

// Eigene Einstellungen zurückholen. → true, wenn sich cfg geändert hat
function back(cfg, emu, exe) {
  if (SHIP.test(emu)) { const f = SR.confFile(emu, exe); if (!fs.existsSync(f)) return false; const j = SR.readConf(f); if (shipChange(j, emu, "")) SR.writeConf(f, j); return false; }
  const a = (cfg.grafikAlt || {})[emu]; if (!a) return false;
  if (fs.existsSync(a.file)) { const o = opener(a.kind, a.file);
    for (const [s, k, set, old, def] of a.items) { if (!same(o.get(s, k), set)) continue; o.set(s, k, old); if (a.kind === "azahar") o.set(s, DEF(k), def); }
    o.save(); }
  delete cfg.grafikAlt[emu]; return true;
}
// Vor dem Start einstellen (emu: das Programm, das wirklich startet). → true, wenn sich cfg geändert hat
function apply(cfg, emu, exe, art, env, h) {
  if (SHIP.test(emu)) { const f = SR.confFile(emu, exe); if (!art && !fs.existsSync(f)) return false; const j = SR.readConf(f); if (shipChange(j, emu, art)) SR.writeConf(f, j); return false; }
  const ch = back(cfg, emu, exe), p = art ? plan(emu, exe, art, env, h) : null; if (!p) return ch;
  const o = opener(p.kind, p.file), items = [];
  for (const [s, k, v] of p.set) { items.push([s, k, v, o.get(s, k), p.kind === "azahar" ? o.get(s, DEF(k)) : null]); o.set(s, k, v); if (p.kind === "azahar") o.set(s, DEF(k), "false"); }
  cfg.grafikAlt = Object.assign({}, cfg.grafikAlt, { [emu]: { file: p.file, kind: p.kind, items } }); o.save(); return true;
}

// ---------- Cemu ----------
const PACK = {
  "The Wind Waker HD": { schoen: ["wwhd", { "": h => H(h) > 1080 ? "3840x2160" : "2560x1440" }], schwach: ["wwhd", { "": () => "1280x720" }], own: /WindWakerHD_Resolution/i },
  "Twilight Princess HD": { schoen: ["tphd", { "": h => H(h) > 1080 ? "3840x2160 (4k - Native x2)" : "2560x1440" }], schwach: ["tphd-schwach", { "": () => "1280x720" }], own: /TwilightPrincessHD_(Performance_)?Resolution/i },
  "Breath of the Wild": { own: /BreathOfTheWild[\\/]+Graphics/i,
    schoen: ["botw", { "Aspect Ratio": () => "16:9 (Default)", Resolution: h => H(h) > 1440 ? "3840x2160 (4K)" : H(h) > 1080 ? "2560x1440 (2K)" : "1920x1080 (Full HD)", "Anti-Aliasing": () => "Normal FXAA (Default)", Shadows: () => "High (200%)", "Shadow Draw Distance": () => "Very High (Recommended)" }],
    schwach: ["botw", { "Aspect Ratio": () => "16:9 (Default)", Resolution: () => "960x540", "Anti-Aliasing": () => "Normal FXAA (Default)", Shadows: () => "Low (50%)", "Shadow Draw Distance": () => "Low (Low Draw Distance, Sharp Shadows)" }] }
};
// Von jeder Gruppe bleibt nur die gewünschte Voreinstellung stehen, dann kann Cemu keine andere nehmen
function rules(txt, pick, h) {
  const parts = txt.replace(/^\uFEFF/, "").replace(/\r/g, "").split(/^(?=[ \t]*\[[^\]\n]+\])/m), used = new Set(); let out = "";
  for (let p of parts) {
    if (/^\s*\[Definition\]/i.test(p)) p = p.replace(/^(\s*\[Definition\][^\n]*\n)/i, "$1default = true\n");
    else if (/^\s*\[Preset\]/i.test(p)) { const v = k => { const m = p.match(new RegExp("^[ \\t]*" + k + "[ \\t]*=[ \\t]*(.*?)[ \\t]*$", "mi")); return m ? m[1] : ""; }, c = v("category");
      if (pick[c]) { if (used.has(c) || v("name") !== pick[c](h)) continue; used.add(c); } }
    out += p;
  }
  for (const c of Object.keys(pick)) if (!used.has(c)) throw new Error("Voreinstellung fehlt: " + (c || "Auflösung")); return out;
}
// → Hinweis für den Spieler oder ""
function cemu(title, exe, art, env, h, tools) {
  const user = SAVES.cemuPaths(exe, env).user, base = path.join(user, "graphicPacks", CEMU_DIR); fs.rmSync(base, { recursive: true, force: true });
  const P = PACK[title], x = P && P[art]; if (!x) return "";
  // Zwei Auflösungs-Pakete zugleich vertragen sich nicht
  const on = (read(path.join(user, "settings.xml")).match(/<Entry\b[^>]*>/g) || []).filter(e => /filename=/.test(e) && !/disabled="(true|1)"/.test(e) && !e.includes(CEMU_DIR));
  if (on.some(e => P.own.test(e))) return "In Cemu ist schon ein eigenes Grafik-Paket für die Auflösung eingeschaltet. Es gilt weiter, die Grafikstufe aus dem Launcher nicht.";
  const from = path.join(tools, "cemu-grafik", x[0]), r = rules(fs.readFileSync(path.join(from, "rules.txt"), "utf8"), x[1], h);
  // Cemu merkt sich die Wahl pro Ordner, darum hat jede Stufe und Auflösung ihren eigenen
  const res = (x[1][""] || x[1].Resolution)(h).split(" ")[0], d = path.join(base, x[0] + " " + art + " " + res); fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(from)) if (f !== "rules.txt") fs.copyFileSync(path.join(from, f), path.join(d, f));
  fs.writeFileSync(path.join(d, "rules.txt"), r); return "";
}
module.exports = { ART, arten, wahl, dolphinArgs, apply, back, cemu, _: { rules, iniSet, iniGet, shipChange, PACK } };
