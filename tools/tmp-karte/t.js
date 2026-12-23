const { _electron } = require("playwright-core"), fs = require("fs"), path = require("path"), cp = require("child_process"), os = require("os");
const R = path.join(__dirname, "../.."), OUT = path.join(R, "out"), sl = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(OUT, { recursive: true });
const ps = (...a) => { const r = cp.spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "win.ps1"), ...a], { encoding: "utf8", timeout: 60000 }); return (r.stdout + r.stderr).trim(); };
const frist = (x, ms, w) => Promise.race([x, new Promise((_, n) => setTimeout(() => n(new Error("Zeit um: " + w)), ms))]);
setTimeout(() => { console.log("ABBRUCH nach 20 Minuten"); process.exit(3); }, 12e5);
const alt = console.log; console.log = (...a) => { alt(...a); fs.appendFileSync(path.join(OUT, "log.txt"), a.join(" ") + "\n"); };
const plan = JSON.parse(fs.readFileSync(path.join(__dirname, "plan.json"), "utf8"));
(async () => {
  try { cp.execSync('powershell -NoProfile -Command "Set-DisplayResolution -Width 1920 -Height 1080 -Force"', { stdio: "inherit" }); } catch (e) { console.log("Auflösung bleibt"); }
  const app = await _electron.launch({ executablePath: require(path.join(R, "node_modules/electron")), args: [R] });
  const p = await app.firstWindow(); p.on("pageerror", e => console.log("PAGEERR", e.message));
  await p.waitForFunction(() => typeof D !== "undefined" && D && D.emus, null, { timeout: 60000 }); await sl(3000);
  let n = 0;
  for (const [titel, slot, klicks, werte] of plan) {
    n++; const t0 = Date.now(); let r;
    try { r = await frist(p.evaluate(async ([t, s]) => { const h = await api.trackerInstall(t); await api.trackerOpen(t, s); return h; }, [titel, slot]), 150000, "öffnen"); } catch (e) { console.log("FEHLER", titel, e.message.slice(0, 400)); continue; }
    const t1 = Date.now(); await sl(3500);
    if (werte) { const vor = Date.now(); try { console.log("gesetzt", await app.evaluate(({}, w) => { const r = process.mainModule.require(w[2])._test; r.setVars({ live: "an", items: w[0], orte: Array.from({ length: w[1] }, (_, i) => i).join(" ") }); return Object.keys(r.VARS).join(); }, [...werte, path.join(R, "src", "tracker.js")])); } catch (e) { console.log("FEHLER setzen", e.message.slice(0, 300)); } await sl(4000); void vor; }
    const base = String(n).padStart(2, "0"); console.log("==", base, titel, slot, "Hinweis:", r || "-", "bereit nach", t1 - t0, "ms");
    (klicks || [""]).forEach((k, i) => console.log("  ", ps("-aktion", "x", "-datei", path.join(OUT, base + "-" + i + ".png"), "-klicks", k || " ")));
    if (n === 1) { const doc = await app.evaluate(({ app }) => app.getPath("documents")); console.log("Dokumente", doc);
      const f = cp.execSync('powershell -NoProfile -Command "Get-ChildItem -Recurse -Filter PopTracker.json -Path \'' + doc + '\' | ForEach-Object FullName"', { encoding: "utf8" }).trim().split(/\r?\n/)[0]; console.log("Einstellungen", f);
      if (f) { const j = JSON.parse(fs.readFileSync(f, "utf8")); console.log(JSON.stringify(j).slice(0, 600)); global.POPCFG = f; } }
  }
  await frist(app.close(), 5000, "zu").catch(e => console.log(e.message)); cp.spawnSync("taskkill", ["/im", "poptracker.exe", "/f"]);
  if (global.POPCFG) { const d = path.dirname(path.dirname(path.dirname(global.POPCFG))); console.log(fs.readdirSync(d).join(" ")); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
