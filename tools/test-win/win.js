const { _electron } = require("playwright"), fs = require("fs"), path = require("path"), cp = require("child_process");
const R = path.join(__dirname, "..", ".."), O = path.join(R, "out"), TMP = path.join(process.env.RUNNER_TEMP || "C:\\t", "b2f"), E = path.join(TMP, "emus"), sl = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(O, { recursive: true });
const ps = (...a) => { try { return cp.execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ...a.map(String)], { encoding: "utf8" }).trim(); } catch (e) { return "FEHLER " + e.message.slice(0, 300); } };
const ui = (c, a, x, y) => ps(path.join(__dirname, "ui.ps1"), "-cmd", c, ...(a ? ["-a", a] : []), ...(x != null ? ["-x", x, "-y", y] : [])), shot = n => ui("shot", path.join(O, n + ".png")), log = (...a) => { console.log(...a); fs.appendFileSync(O + "/log.txt", a.join(" ") + "\n"); };
const W = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return f; };
// winziges eigenes NES-Programm, das nur die Speicherstellen setzt, die der Tracker liest
function nes(list) { const c = [0x78, 0xD8]; for (const [a, v] of list) c.push(0xA9, v, 0x8D, a & 255, a >> 8); const o = 0xC000 + c.length; c.push(0x4C, o & 255, o >> 8); const p = Buffer.alloc(0x4000, 0xEA); Buffer.from(c).copy(p); [0xFFFA, 0xFFFC, 0xFFFE].forEach(v => p.writeUInt16LE(0xC000, v - 0xC000)); return Buffer.concat([Buffer.from([0x4E, 0x45, 0x53, 0x1A, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), p, Buffer.alloc(0x2000)]); }
(async () => {
  const soh = path.join(E, "soh", "soh.exe"); fs.mkdirSync(path.dirname(soh), { recursive: true }); log("game", ps(path.join(__dirname, "game.ps1"), "-out", soh), fs.existsSync(soh)); W(path.join(E, "soh", "oot.o2r"), "x"); W(path.join(E, "soh", "oot-mq.o2r"), "x");
  const rom = W(path.join(TMP, "roms", "Legend of Zelda, The (Europe).nes"), nes([[0x12, 5], [0x657, 2], [0x65A, 1], [0x65B, 1], [0x66F, 0x42], [0x671, 3], [0x674, 1], [0x67C, 8]]));
  W(path.join(process.env.APPDATA, "The Legend of Zelda Launcher", "config.json"), JSON.stringify({ files: { "The Legend of Zelda#0": rom }, emuPaths: { soh: { exe: soh, version: "1" } }, cands: {}, custom: {}, play: {}, lang: {}, romDirs: [], dirs: { emus: E } }));
  const app = await _electron.launch({ args: [R] }); app.process().stdout.on("data", d => log("[o] " + String(d).trim())); app.process().stderr.on("data", d => log("[e] " + String(d).trim()));
  const p = await app.firstWindow(); p.on("pageerror", e => log("PAGEERR", e.message)); await p.waitForFunction(() => typeof D !== "undefined" && D && D.emus); await sl(3000);
  await p.evaluate(() => { splashGo(); }); await sl(800); await p.evaluate(() => show("game", ALL.find(g => g.t === "Ocarina of Time"))); await p.waitForSelector(".trackcard");
  await p.locator(".trackcard input").click(); for (let i = 0; i < 60; i++) { await sl(1000); if (!(await p.evaluate(() => !!document.querySelector(".trackcard input:disabled")))) break; }
  log("Karte:", await p.evaluate(() => document.querySelector(".trackcard").innerText.replace(/\n+/g, " | "))); log("Info:", JSON.stringify(await p.evaluate(() => api.trackerInfo("Ocarina of Time", "soh"))));
  const t0 = Date.now(); await p.evaluate(() => api.launch("Ocarina of Time", 0)); log("Start dauerte", Date.now() - t0, "ms"); await sl(2500); log("Vorn:", ui("fg")); log("Fenster:", ui("rect")); shot("1-start");
  const sv = q => W(path.join(E, "soh", "Save", "file1.sav"), JSON.stringify({ sections: { base: { data: { inventory: { items: Array(24).fill(255), equipment: 0x11, upgrades: 0, questItems: q, gsTokens: 12 }, healthCapacity: 64 } } } }));
  sv((1 << 18) | (1 << 12) | (1 << 14)); await sl(4000); ui("front"); await sl(500); shot("2-gelesen");
  ui("move", "", 120, 160); await sl(1500); shot("3-hinweis"); ui("click", "", 120, 160); await sl(1000); shot("4-klick");
  ui("click", "", 386, 76); await sl(1000); shot("5-reiter"); ui("move", "", 40, 150); await sl(1200); shot("6-alle-hinweis"); for (const [t, n] of [["Breath of the Wild", "a"], ["Majora’s Mask", "b"], ["Breath of the Wild", "c"]]) { try { await p.evaluate(t => api.trackerOpen(t, 0), t); await sl(5000); ui("front"); if (n === "a") { ui("click", "", 120, 160); ui("click", "", 120, 160); await sl(600); } shot("6-" + n); } catch (e) { log(e.message); } } ui("click", "", 386, 76); await sl(800); ui("move", "", 170, 150); await sl(900); shot("6-d");
  fs.writeFileSync(path.join(E, "soh", "stop"), ""); await sl(5000); log("PopTracker nach Spielende:", ui("rect"));
  await p.evaluate(() => api.launch("Ocarina of Time", 0)); await sl(5000); ui("front"); await sl(500); shot("7-zweiter-start"); fs.writeFileSync(path.join(E, "soh", "stop"), ""); await sl(4000);
  // echtes Mesen mit eigenem Mini-Programm
  try { log("Mesen:", JSON.stringify(await p.evaluate(() => api.install("mesen")))); D = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA, "The Legend of Zelda Launcher", "config.json"), "utf8")); const m = D.emuPaths.mesen.exe; W(path.join(path.dirname(m), "settings.json"), "{}");
    await p.evaluate(() => api.trackerSet("The Legend of Zelda", true)); await p.evaluate(() => api.launch("The Legend of Zelda", 0)); await sl(16000); log("Vorn:", ui("fg")); shot("8-mesen");
    const d = path.join(process.env.APPDATA, "The Legend of Zelda Launcher", "tracker"); for (const n of fs.readdirSync(d)) log("Datei", n, /txt$/.test(n) ? fs.readFileSync(path.join(d, n), "utf8").trim() : ""); ui("front"); await sl(500); shot("9-zelda1");
    cp.execSync("taskkill /IM Mesen.exe", { stdio: "ignore" }); await sl(5000); log("PopTracker nach Mesen:", ui("rect")); log("Skriptrecht danach:", JSON.stringify(JSON.parse(fs.readFileSync(path.join(path.dirname(m), "settings.json"), "utf8").replace(/^\uFEFF/, "")).Debug?.ScriptWindow?.AllowIoOsAccess)); }
  catch (e) { log("MESEN FEHLER", e.message); shot("8-fehler"); }
  process.exit(0);
})().catch(e => { log("ABBRUCH", e.stack); shot("abbruch"); process.exit(1); });
