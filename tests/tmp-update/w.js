// Echter Austausch unter Windows: node w.js <fall> <alt.zip> <neu.zip>   Fälle: gut, gesperrt, kaputt, fenster, github
const { _electron } = require("playwright"), fs = require("fs"), cp = require("child_process"), assert = require("assert"), http = require("http"), crypto = require("crypto"), path = require("path");
const [, , fall, alt, neu] = process.argv, B = "C:\\upd test\\Größe & Co", APP = B + "\\Boat2Frendian", EXE = APP + "\\Boat2Frendian.exe", DATA = process.env.APPDATA + "\\The Legend of Zelda Launcher", ST = DATA + "\\Update";
const sl = ms => new Promise(r => setTimeout(r, ms)), Z = path.resolve("node_modules/7zip-bin/win/x64/7za.exe"), log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const until = async (n, f, ms) => { for (let t = Date.now(); Date.now() - t < ms;) { if (await f()) return log("ok  ", n); await sl(500); } throw new Error("Zeit um: " + n); };
const h = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"), ver = () => { const s = fs.readFileSync(APP + "\\resources\\app.asar").toString("latin1"), m = [...s.matchAll(/"name": ?"zelda-launcher",\s*"version": ?"([\d.]+)"/g)]; return m.length ? m[0][1] : "kaputt"; };
const procs = () => +cp.execFileSync("powershell", ["-NoProfile", "-Command", "@(Get-Process Boat2Frendian -ErrorAction SilentlyContinue).Count"]).toString();
const read = f => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
(async () => {
  fs.mkdirSync(APP, { recursive: true }); cp.execFileSync(Z, ["x", "-y", "-bso0", "-o" + APP, alt]);
  fs.writeFileSync(APP + "\\Mein Foto.txt", "bleibt"); fs.mkdirSync(APP + "\\Eigene Saves"); fs.writeFileSync(APP + "\\Eigene Saves\\a.sav", "stand");
  const v0 = ver(), asar0 = h(APP + "\\resources\\app.asar"), n0 = fs.readdirSync(APP).length; log("vorher", v0, n0 + " Einträge");
  let env = Object.assign({}, process.env), srv;
  if (fall !== "github") {
    const size = fs.statSync(neu).size, sum = h(neu);
    srv = http.createServer((q, r) => q.url === "/api" ? r.end(JSON.stringify({ tag_name: "v9.01", body: "- Test", assets: [{ name: "Boat2Frendian-9.01.zip", size, digest: "sha256:" + sum, browser_download_url: `http://127.0.0.1:${srv.address().port}/zip` }] })) : fs.createReadStream(neu).pipe(r));
    await new Promise(r => srv.listen(0, "127.0.0.1", r)); env.ZL_UPDATE_API = `http://127.0.0.1:${srv.address().port}/api`;
  }
  const app = await _electron.launch({ executablePath: EXE, env, timeout: 90000 }), p = await app.firstWindow();
  await p.waitForFunction(() => typeof D !== "undefined" && D && D.emus, null, { timeout: 60000 }); await sl(1500); await p.evaluate(() => splashGo()); await sl(800);
  await until("Knopf da: ", async () => !(await p.evaluate(() => document.getElementById("updBtn").classList.contains("hide"))), 20000);
  fs.writeFileSync(DATA + "\\probe.txt", "bleibt");
  if (fall === "github") { const e = await p.evaluate(() => api.updateGet().then(() => "", e => e.message)); assert.equal(e, ""); assert(fs.existsSync(APP + "\\.update\\neu\\Boat2Frendian.exe")); log("ok   echtes GitHub-Release geladen und geprüft"); await app.close(); return; }
  let halter; if (fall === "gesperrt") { halter = cp.spawn("powershell", ["-NoProfile", "-Command", `$f=[IO.File]::Open('${APP}\\resources\\app.asar','Open','Read','ReadWrite'); Start-Sleep 600`]); await sl(4000); }
  let zweit; if (fall === "fenster") { zweit = cp.spawn(EXE, [], { env, detached: true, stdio: "ignore" }); await until("zweites Fenster", () => fs.existsSync(DATA + "\\Instanzen\\2\\instanz.pid"), 40000); await sl(2000); }
  fs.rmSync(ST + "\\gestartet", { force: true });
  await p.click("#updBtn"); await p.click(".zlvbox .btn.go");
  if (fall === "fenster") {
    await until("Hinweis auf anderes Fenster", async () => /anderen Launcher-Fenster/.test(await p.textContent("#toast")), 180000); assert.equal(ver(), v0);
    cp.execFileSync("taskkill", ["/PID", String(zweit.pid), "/T", "/F"]); await sl(2000); await p.click("#updBtn"); await p.click(".zlvbox .btn.go");
  }
  await until("alter Launcher zu", () => { try { process.kill(app.process().pid, 0); return false; } catch (e) { return true; } }, 240000);
  await until("Launcher läuft wieder", () => read(ST + "\\gestartet") !== "", 240000);
  log("gestartet:", read(ST + "\\gestartet"), "Ordner:", ver()); await sl(9000);
  if (halter) halter.kill();
  if (fall === "gut" || fall === "fenster") { assert.equal(read(ST + "\\gestartet"), "9.0.1"); assert.equal(ver(), "9.0.1"); }
  else { assert.equal(read(ST + "\\gestartet"), v0); assert.equal(h(APP + "\\resources\\app.asar"), asar0); }
  await until("Reste weg", () => !fs.existsSync(APP + "\\.update"), 20000);
  assert.equal(fs.readdirSync(APP).length, n0); assert.equal(read(APP + "\\Mein Foto.txt"), "bleibt"); assert.equal(read(APP + "\\Eigene Saves\\a.sav"), "stand"); assert.equal(read(DATA + "\\probe.txt"), "bleibt"); assert(procs() > 0); assert(!fs.existsSync(ST + "\\ergebnis.json"), "Meldung nicht gelesen");
  log("alles ok:", fall);
})().then(() => process.exit(0), e => { console.log("FAIL", fall, e.stack); try { console.log("ergebnis", read(ST + "\\ergebnis.json"), "bereit", fs.existsSync(ST + "\\bereit"), "Ordner", fs.readdirSync(APP).join("|")); } catch (x) {} process.exit(1); });
