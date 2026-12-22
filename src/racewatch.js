// Randomizer-Rennen: erkennt automatisch, wann ein Spieler das Ziel erreicht hat.
// Gelesen wird nur der Spielspeicher (nie geschrieben). Das Ziel des Randomizers (z. B. Triforce-Jagd oder
// Ganon besiegen) löst im Spiel immer das Ende bzw. den Abspann aus, darum reicht es, diesen Moment zu erkennen.
//   Mesen 2 (NES, SNES, Game Boy, GBA): kleines Lua-Skript, das Mesen beim Start mitlädt
//   Dolphin (GameCube, Wii): tools/race/memwatch.exe liest ein paar Bytes aus Dolphins Spielspeicher
//   Azahar (3DS): Azahars eingebauter RPC-Server (UDP 45987), wird für das Rennen eingeschaltet
// Quellen der Adressen: Archipelago-/MultiworldGG-Clients der jeweiligen Spiele, OoT3D-Randomizer, Z2Randomizer (ram.inc).
const PROG = require("./raceprogress.js");
const path = require("path"), fs = require("fs"), dgram = require("dgram"), { spawn } = require("child_process");

const GOALS = {
  // Ship of Harkinian meldet Szenenwechsel über seine Fernsteuerung (siehe shiprace.js), kein Speicher-Lesen nötig
  "Ocarina of Time": { how: "soh", text: "Ganon besiegt (Ship of Harkinian meldet den Raum der Weisen nach dem Endkampf)" },
  "The Legend of Zelda": { how: "mesen", mt: "nesDebug", lua: "return r(0x0012) == 0x13", text: "Abspann (Ganon besiegt, Zelda gerettet)" },
  "Zelda II: The Adventure of Link": { how: "mesen", mt: "nesDebug", lua: "return r(0x076C) == 0x04", text: "Abspann" },
  "A Link to the Past": { how: "mesen", mt: "snesDebug", lua: "local m = r(0x7E0010) return m == 0x19 or m == 0x1A", text: "Triforce-Raum bzw. Abspann (je nach Ziel: Ganon, Triforce-Jagd, Pedestal …)" },
  "Link’s Awakening": { how: "mesen", mt: "gameboyDebug", lua: "return r(0xDB95) == 0x01", text: "Abspann (Windfisch geweckt)" },
  // Seasons: Raum nach Onox (Gruppe 7, Raum 0x90) · Ages: Veran-Flag
  "Oracle of Seasons & Oracle of Ages": { how: "mesen", mt: "gameboyDebug",
    lua: "if r(0xC2EE) ~= 2 then return false end if isAges then return (r(0xC6D8) & 0x80) ~= 0 end return r(0xCC49) == 0x07 and r(0xCC4C) == 0x90",
    pre: "local t = '' for i = 0, 10 do local c = r(0x134 + i) if c > 0 then t = t .. string.char(c) end end isAges = t:find('NAYRU') ~= nil",
    text: "Onox (Seasons) bzw. Veran (Ages) besiegt" },
  "The Minish Cap": { how: "mesen", mt: "gbaDebug", lua: "return r(0x03001002) == 0x04", text: "Abspann (Vaati besiegt)" },
  "The Wind Waker": { how: "dolphin", id: "GZLE", reads: [[0x803C507D, 1], [0x803C53A4, 1], [0x803C5385, 1]], test: v => (v[0][0] & 1) !== 0 || (v[1][0] === 8 && (v[2][0] & 1) !== 0), text: "Ganondorf besiegt" },
  "Twilight Princess": { how: "dolphin", id: "GZ2", reads: [[0x804061C0 + 0x857, 1], [0x80408160 + 0x857, 1], [0x80400300 + 0x857, 1]],
    test: (v, id) => { const i = { E: 0, P: 1, J: 2 }[String(id || "")[3]]; return i != null && (v[i][0] & 0x80) !== 0; }, text: "Ganondorf besiegt" },
  "Skyward Sword": { how: "dolphin", id: "SOUE", reads: [[0x805A9B43, 1]], test: v => (v[0][0] & 0x20) !== 0, text: "Todbringer besiegt" },
  "A Link Between Worlds": { how: "azahar", tids: ["00040000000EC300"], text: "Yuga-Ganon besiegt",
    test: async rd => { const ep = (await rd(0x70B728, 4)).readUInt32LE(0); if (!ep) return false; const cur = (await rd(ep + 0x48 + 85, 1))[0];
      let sv = 0; const all = (await rd(0x711DE8, 4)).readUInt32LE(0); if (all) { const sp = (await rd(all + 0x14, 4)).readUInt32LE(0); if (sp) sv = (await rd(sp + 0x40 + 85, 1))[0]; }
      return ((cur | sv) & 0x20) !== 0; } },
  "Ocarina of Time 3D": { how: "azahar", tids: ["0004000000033500", "0004000000033600"], text: "Ganon besiegt (Abspann) bzw. Triforce-Jagd geschafft",
    test: async rd => { const b = await rd(0x587958, 12); return b.readUInt32LE(0) === 0xA0 && (b.readUInt32LE(8) & 0xFFFF) === 0xFFF8; } },
};
// Läuft dieses Spiel im Rennen mit Mesen statt mit seinem normalen Emulator? (Minish Cap: mGBA kann keine Skripte von außen laden)
const RACE_EMU = { "The Minish Cap": "mesen" };

function goal(title) { return GOALS[title] || null; }
function info(title) { const g = GOALS[title]; return g ? { auto: true, how: g.how, text: g.text } : { auto: false }; }

// ---- Mesen 2: Lua-Skript ----
// prog: Lua-Ausdruck für den Fortschritt (raceprogress.js). Er landet in einer eigenen Datei neben der Ziel-Datei.
function luaFor(title, doneFile, prog) {
  const g = GOALS[title]; if (!g || g.how !== "mesen") return null;
  const lp = s => "[==[" + String(s).replace(/\]==\]/g, "") + "]==]";
  return [
    "-- Boat2Frendian: Ziel-Erkennung für das Randomizer-Rennen (" + title.replace(/[\r\n]/g, " ") + "). Liest nur den Spielspeicher.",
    "local out = " + lp(doneFile),
    "local mt = emu.memType." + g.mt,
    "local function r(a) return emu.read(a, mt, false) end",
    "local fired, n, isAges = false, 0, false",
    "local function wr(s) if not io then return false end local f = io.open(out, 'w') if f then f:write(s) f:close() return true end return false end",
    "if not io or not wr('ready') then emu.displayMessage('Boat2Frendian', 'Ziel-Erkennung: kein Dateizugriff') end",
    "emu.displayMessage('Boat2Frendian', 'Ziel-Erkennung für das Rennen läuft')",
    "local function check() " + g.lua + " end",
  ].concat(prog ? [
    PROG.LUABITS,
    "local function progress() " + prog + " end",
    "local pseen, psent = nil, nil",
    // erst melden, wenn zweimal hintereinander dasselbe gelesen wurde (kein halb geladener Spielstand)
    "local function pcheck()",
    "  local ok, v = pcall(progress)",
    "  if not ok or v == nil then pseen = nil return end",
    "  if v == pseen and v ~= psent then local f = io and io.open(out .. '.stand', 'w') if f then f:write(string.format('%d', v)) f:close() psent = v end end",
    "  pseen = v",
    "end",
  ] : ["local function pcheck() end"], [
    "emu.addEventCallback(function()",
    "  if fired then return end",
    "  n = n + 1",
    "  if n == 30 then " + (g.pre || "") + " end",
    "  if n < 30 then return end",
    "  if n % 30 == 0 then pcheck() end",
    "  local ok, hit = pcall(check)",
    "  if ok and hit then fired = true wr('done') emu.displayMessage('Boat2Frendian', 'Ziel erreicht!') end",
    "end, emu.eventType.endFrame)",
    ""
  ]).join("\n");
}
// Mesen-Einstellungen fürs Rennen. [Bereich, Name, Wert]
//  - Skript darf Dateien schreiben (nur dafür) und startet von selbst
//  - SingleInstance aus: Sonst schließt sich ein zweites Mesen sofort wieder (zwei Launcher-Fenster auf einem PC)
//  - Minish Cap: Der Randomizer stellt das Spiel auf SRAM um, Mesens Erkennung nimmt EEPROM. Das Spiel zeigt dann nur „Save type mismatch“.
function mesenSet(title) {
  const L = [["Debug.ScriptWindow", "AllowIoOsAccess", true], ["Debug.ScriptWindow", "AutoStartScriptOnLoad", true], ["Preferences", "SingleInstance", false]];
  if (title === "The Minish Cap") L.push(["Gba", "SaveType", "Sram"]);
  return L;
}
function readJson(f) { return JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")); }
function sect(j, p) { return p.split(".").reduce((o, k) => (o[k] = o[k] || {}), j); }
// known: alter Stand aus einem Rennen, das noch nicht zurückgestellt ist (anderes Fenster). Sonst würde der Renn-Stand als „alt“ gelten.
function mesenPrep(settingsFile, title, known) {
  if (!settingsFile || !fs.existsSync(settingsFile)) return { ok: false, why: "Mesen wurde noch nie gestartet. Starte es einmal ohne Rennen, dann klappt die Ziel-Erkennung." };
  const j = readJson(settingsFile), old = {};
  mesenSet(title).forEach(([p, k, v]) => { const o = sect(j, p), id = p + "." + k; old[id] = known && id in known ? known[id] : o[k] === undefined ? null : o[k]; o[k] = v; });
  fs.writeFileSync(settingsFile, JSON.stringify(j, null, 2));
  return { ok: true, old };
}
function mesenRestore(settingsFile, old) {
  const j = readJson(settingsFile);
  Object.entries(old).forEach(([id, v]) => { const i = id.lastIndexOf("."), o = sect(j, id.slice(0, i)), k = id.slice(i + 1); if (v === null) delete o[k]; else o[k] = v; });
  fs.writeFileSync(settingsFile, JSON.stringify(j, null, 2));
}
function watchFile(doneFile, on) {
  let state = "", stop = false;
  const t = setInterval(() => { if (stop) return; let s = ""; try { s = fs.readFileSync(doneFile, "utf8").trim(); } catch (e) { return; }
    if (s === state) return; state = s; if (s === "ready") on("ready"); else if (s === "done") { on("done"); stop = true; clearInterval(t); } }, 200);
  return () => { stop = true; clearInterval(t); };
}

// Fortschritt aus der Lua-Datei
function watchStand(doneFile, on) {
  let last = ""; const t = setInterval(() => { let s = ""; try { s = fs.readFileSync(doneFile + ".stand", "utf8").trim(); } catch (e) { return; } if (s !== last && /^\d{1,3}$/.test(s)) { last = s; on(Number(s)); } }, 500);
  return () => clearInterval(t);
}

// ---- Dolphin: memwatch.exe ----
// prog (freiwillig): { reads, count, on } liest zusätzlich den Fortschritt mit
function watchDolphin(exe, pid, title, on, log, prog) {
  const g = GOALS[title], reads = g.reads.concat(prog ? prog.reads : []); let seen = null, sent = null; let ch, id = "", fired = false, alive = true, ready = false;
  try { ch = spawn(exe, ["dolphin", String(pid), g.id, reads.map(r => r[0].toString(16) + ":" + r[1]).join(","), "250"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { log("memwatch startet nicht: " + e.message); on("fail", e.message); return () => {}; }
  let buf = "";
  ch.stdout.on("data", d => { buf += d.toString(); let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); line(l); } });
  ch.stderr.on("data", d => log("memwatch: " + String(d).trim().slice(0, 200)));
  ch.on("error", e => { log("memwatch Fehler: " + e.message); if (alive) on("fail", e.message); });
  ch.on("exit", c => { alive = false; if (!fired) log("memwatch beendet (" + c + ")"); });
  function line(l) {
    if (l.startsWith("ID ")) { id = l.slice(3); log("Dolphin-Spiel erkannt: " + id); return; }
    if (l.startsWith("WAIT ")) { log("Ziel-Erkennung wartet: " + l.slice(5)); return; }
    if (l.startsWith("ERR ")) { log("memwatch: " + l.slice(4)); on("fail", l.slice(4)); return; }
    if (!l.startsWith("V ") || fired) return;
    const v = l.slice(2).split("|").map(h => Buffer.from(h, "hex"));
    if (!ready) { ready = true; on("ready"); }
    if (prog) { let n = null; try { n = prog.count(v.slice(g.reads.length), id); } catch (e) {} if (n !== null && n === seen && n !== sent) { sent = n; prog.on(n); } seen = n; }
    let hit = false; try { hit = !!g.test(v, id); } catch (e) {}
    if (hit) { fired = true; on("done"); try { ch.kill(); } catch (e) {} }
  }
  return () => { alive = false; try { ch.kill(); } catch (e) {} };
}

// ---- Azahar: RPC über UDP ----
function rpcClient(port) {
  const sock = dgram.createSocket("udp4"); let id = 1; const wait = new Map(); let closed = false;
  sock.on("message", m => { if (m.length < 16) return; const rid = m.readUInt32LE(4), w = wait.get(rid); if (w) { wait.delete(rid); clearTimeout(w.t); w.res(m.subarray(16, 16 + m.readUInt32LE(12))); } });
  sock.on("error", () => {});
  function req(type, a1, a2) {
    return new Promise((res, rej) => { if (closed) return rej(new Error("zu")); const rid = id++ >>> 0, b = Buffer.alloc(24); b.writeUInt32LE(2, 0); b.writeUInt32LE(rid, 4); b.writeUInt32LE(type, 8); b.writeUInt32LE(8, 12); b.writeUInt32LE(a1 >>> 0, 16); b.writeUInt32LE(a2 >>> 0, 20);
      const t = setTimeout(() => { wait.delete(rid); rej(new Error("keine Antwort")); }, 800); wait.set(rid, { res, t }); sock.send(b, port, "127.0.0.1", e => { if (e) { clearTimeout(t); wait.delete(rid); rej(e); } }); });
  }
  return { read: (a, n) => req(1, a, n).then(d => { if (d.length < n) throw new Error("kurz"); return d; }), list: () => req(3, 0, 0x7fffffff), setPid: pid => req(4, 1, pid), close: () => { closed = true; try { sock.close(); } catch (e) {} } };
}
function watchAzahar(title, on, log, port) {
  const g = GOALS[title], c = rpcClient(port || 45987); let stop = false, ready = false, pid = 0, lastWhy = "";
  const why = w => { if (w !== lastWhy) { lastWhy = w; log("Ziel-Erkennung (Azahar): " + w); } };
  (async () => {
    while (!stop) {
      try {
        if (!pid) {
          const d = await c.list(), n = d.readUInt32LE(0);
          for (let i = 0; i < n; i++) { const o = 4 + i * 0x14, p = d.readUInt32LE(o), tid = d.readBigUInt64LE(o + 4).toString(16).padStart(16, "0").toUpperCase(); if (g.tids.includes(tid)) { pid = p; break; } }
          if (!pid) { why("Spiel läuft noch nicht"); await sleep(1000); continue; }
          await c.setPid(pid); why("Spiel gefunden");
        }
        const hit = await g.test(c.read);
        if (!ready) { ready = true; on("ready"); }
        if (hit) { on("done"); break; }
        await sleep(250);
      } catch (e) { pid = 0; why("keine Antwort von Azahar (" + e.message + ")"); await sleep(1000); }
    }
    c.close();
  })();
  return () => { stop = true; c.close(); };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = { GOALS, RACE_EMU, goal, info, luaFor, mesenPrep, mesenRestore, watchFile, watchStand, watchDolphin, watchAzahar, rpcClient };
