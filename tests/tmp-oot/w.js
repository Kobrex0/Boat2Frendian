// Einrichten der OoT-Programme unter Windows, alter gegen neuer Launcher. Aufruf: node w.js <neu> <alt>
const { _electron } = require("playwright"), fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const [NEU, ALT] = process.argv.slice(2), EXE = require(path.join(NEU, "node_modules/electron")), Z = path.join(NEU, "node_modules/7zip-bin/win/x64/7za.exe"), B = path.join(os.tmpdir(), "b2f-oot"), O = "Ocarina of Time";
const V = require(path.join(NEU, "src/emulators.js")).sohkoop.ver, sl = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; const ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad++; };
const until = async (f, ms = 20000) => { for (const e = Date.now() + ms; Date.now() < e; await sl(100)) try { const v = await f(); if (v) return v; } catch (x) {} return false; };
const ps = () => { try { return cp.execFileSync("powershell", ["-NoProfile", "-Command", "Get-Process soh -ErrorAction SilentlyContinue | % { $_.Path }"]).toString().trim(); } catch (e) { return ""; } };
const kill = n => { try { cp.execSync("taskkill /F /T /IM " + n, { stdio: "ignore" }); } catch (e) {} };
const x7 = (to, slim) => cp.execFileSync(Z, ["x", "-y", "-o" + to, path.join(NEU, "tools/soh-koop.7z")].concat(slim ? ["-x!assets/ntsc_*", "-x!assets/pal_*"] : []), { stdio: "ignore", maxBuffer: 1e8 });
function heim(n) {
  const d = path.join(B, n), E = path.join(d, "emulators"), p = {}; for (const [id, v] of [["soh", "9.3.3"], ["sohkoop", "9.3.3 Koop 4"], ["sohmasks", "9.3.3 Koop 7"]]) {
    x7(path.join(E, id), id === "soh"); fs.copyFileSync(path.join(E, id, "soh.o2r"), path.join(E, id, "oot.o2r")); /* trägt die richtige Version, sonst löscht das Spiel sie selbst */ fs.writeFileSync(path.join(E, id, "enemy.patch"), "alt"); fs.writeFileSync(path.join(E, id, "mm-masken.bin"), "x"); p[id] = { exe: path.join(E, id, "soh.exe"), version: v }; }
  fs.writeFileSync(path.join(d, "config.json"), JSON.stringify({ root: path.join(d, "Daten"), dirs: { emus: E }, romDirs: [], files: {}, cands: {}, lang: {}, custom: {}, emuPaths: p, play: {}, ootMasks: true, konsole: false })); return { d, E };
}
async function los(R, h) { const app = await _electron.launch({ executablePath: EXE, args: ["--no-sandbox", "--user-data-dir=" + h.d, R], env: { ...process.env, ZL_KEINE_ERSTEINRICHTUNG: "1" } });
  const w = await until(() => app.windows().find(x => /index\.html/.test(x.url()))); await until(() => w.evaluate(() => typeof D !== "undefined" && !!D && !!D.cfg)); await w.evaluate(() => { window.__t = []; const t = toast; toast = m => { __t.push(m); t(m); }; });
  return { app, w, start: async (m, np) => { const t = Date.now(), r = await w.evaluate(([m, np]) => api.launch("Ocarina of Time", 0, m, np).then(() => "gestartet", e => e.message), [m, np]); return { r, ms: Date.now() - t }; } }; }
const KO = ["coop", { room: "ABC234", name: "Test", seat: 0, opt: {} }], ver = (h, id) => JSON.parse(fs.readFileSync(path.join(h.d, "config.json"), "utf8")).emuPaths[id].version, neu = (h, id) => fs.statSync(path.join(h.E, id, "enemy.patch")).size > 1000 && ver(h, id) === V;
(async () => {
  fs.rmSync(B, { recursive: true, force: true }); let t = Date.now(); const a = heim("alt"), b = heim("neu"); console.log("Aufbau " + (Date.now() - t) + " ms");
  // alt: wie lange dauert es, und was sieht man?
  let A = await los(ALT, a), r = await A.start(...KO); console.log("ALT Koop: " + r.r + " nach " + r.ms + " ms, Anzeige: " + JSON.stringify(await A.w.evaluate(() => __t))); kill("soh.exe"); await sl(1500); await A.app.close().catch(() => {}); kill("electron.exe");
  // Wie auf Kais PC: alter Launcher wird mittendrin geschlossen
  A = await los(ALT, b); A.start(...KO).catch(() => {}); await sl(2500); kill("electron.exe"); await sl(1500); console.log("nach dem Abbruch: " + fs.readdirSync(b.E) + ", soh.exe in .neu: " + fs.existsSync(path.join(b.E, "sohkoop.neu/soh.exe")) + ", Version " + ver(b, "sohkoop"));
  // neu: Koop, normal mit Masken, normal ohne
  const N = await los(NEU, b); r = await N.start(...KO); const pf = await until(ps, 8000); ok(r.r === "gestartet" && neu(b, "sohkoop") && /sohkoop/.test(pf), "NEU Koop nach Abbruch: " + r.r + " nach " + r.ms + " ms, läuft: " + pf);
  const T = await N.w.evaluate(() => __t); ok(T.some(m => /wird eingerichtet, bitte den Launcher offen lassen/.test(m)), "Anzeige: " + T.join(" | ").slice(0, 300)); ok(fs.statSync(path.join(b.E, "sohkoop/oot.o2r")).size > 4e6, ".o2r bleibt"); kill("soh.exe"); await sl(2500);
  r = await N.start(); const p2 = await until(ps, 8000); ok(r.r === "gestartet" && neu(b, "sohmasks") && /sohmasks/.test(p2), "NEU normal mit Masken: " + r.r + " nach " + r.ms + " ms, läuft: " + p2); kill("soh.exe"); await sl(2500);
  await N.w.evaluate(() => api.ootMasks(false)); r = await N.start(); const p3 = await until(ps, 8000); ok(r.r === "gestartet" && /\\soh\\soh\.exe/.test(p3), "NEU normal ohne Masken: " + r.r + " nach " + r.ms + " ms, läuft: " + p3); kill("soh.exe"); await sl(2500);
  r = await N.start(...KO); ok(r.r === "gestartet", "NEU Koop nochmal: " + r.r + " nach " + r.ms + " ms"); kill("soh.exe"); await sl(2000);
  ok(await until(() => !fs.readdirSync(b.E).some(n => /\.(neu|alt-)/.test(n)), 60000), "Reste weg: " + fs.readdirSync(b.E));
  // neu: erstes Einrichten ohne jede .o2r (alle Dateien, Umbenennen statt Kopieren)
  for (const id of ["soh", "sohkoop"]) fs.rmSync(path.join(b.E, id, "oot.o2r")); fs.rmSync(path.join(b.E, "sohkoop"), { recursive: true }); r = await N.start(...KO); ok(fs.readdirSync(path.join(b.E, "sohkoop/assets")).length === 15 && r.r === "gestartet", "NEU erstes Mal mit allen Dateien: " + r.r + " nach " + r.ms + " ms, kopiert: " + (await N.w.evaluate(() => __t)).some(m => /Kopiere/.test(m)));
  kill("soh.exe"); kill("electron.exe"); console.log(bad ? bad + " FAIL" : "alles ok"); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("FAIL", e); kill("soh.exe"); kill("electron.exe"); process.exit(1); });
