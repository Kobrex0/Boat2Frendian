// Nur zum Testen auf einem echten Windows (GitHub Actions): Schließen über taskkill und Löschen in den Papierkorb aus src/roomsaves.js
const { app, shell } = require("electron"), fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const DIRS = require("../../src/dirs.js"), tmp = path.join(process.env.RUNNER_TEMP || app.getPath("temp"), "rs"), saves = path.join(tmp, "Saves"); DIRS.init(() => ({ dirs: { saves } }));
const load = () => { const f = require.resolve("../../src/roomsaves.js"); delete require.cache[f]; const m = require(f); m.init({ file: path.join(tmp, "r.json"), trash: p => shell.trashItem(p), closeGba: async () => false, games: () => [{ t: "Ocarina of Time", dir: "Ocarina of Time", online: "" }], log: t => out.push("  " + t) }); return m; };
const out = [], ok = (c, t) => { out.push((c ? "ok   " : "FAIL ") + t); if (!c) bad++; }, sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const put = f => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, "x"); return f; }, up = p => { try { process.kill(p, 0); return true; } catch (e) { return false; } };
const go = (exe, args) => spawn(exe, args, { detached: !/powershell/.test(exe), windowsHide: true, stdio: "ignore" });
app.whenReady().then(async () => { try {
  let R = load(); const G = path.join(saves, "Ocarina of Time"), sys = process.env.SystemRoot + "\\System32\\", ps = sys + "WindowsPowerShell\\v1.0\\powershell.exe", code = "ABC234";
  const lock = f => ["-NoProfile", "-Command", "$f=[IO.File]::Open('" + f + "','Open','ReadWrite','None'); Start-Sleep 600"];
  // 1. Fensterprogramm: schließt sich höflich
  const mm = sys + "charmap.exe", n = go(mm, []); await sleep(2500); R.track({ code, n: 0 }, { title: "Ocarina of Time", slots: path.join(G, "Koop") }, n, mm); await sleep(50); const f1 = put(path.join(G, "Koop", "file1.sav")), f2 = put(path.join(G, "Koop", "file2.sav")), t = new Date(Date.now() - 864e5); fs.utimesSync(f2, t, t); const nf = put(path.join(G, "file1.sav"));
  let t0 = Date.now(), r = await R.reset({ code, resets: "d" }); ok(r.closed === 1 && !up(n.pid) && !r.errors.length, "Fensterprogramm geschlossen in " + (Date.now() - t0) + " ms " + JSON.stringify(r)); ok(!fs.existsSync(f1) && fs.existsSync(f2) && fs.existsSync(nf), "nur die Datei aus dem Raum gelöscht"); ok(!fs.existsSync(path.join(saves, "Gelöscht")), "über den Papierkorb, nicht verschoben");
  // 2. Programm ohne Fenster, sperrt den Spielstand: wird erzwungen
  const d = path.join(G, "Koop", "Randomizer 12345678"), f3 = put(path.join(d, "file1.sav")), p = go(ps, lock(f3)); for (let i = 0; i < 60; i++) { await sleep(500); try { fs.readFileSync(f3); } catch (e) { break; } } R.track({ code, n: 1 }, { title: "Ocarina of Time", dirs: [d] }, p, ps);
  let locked = false; try { fs.readFileSync(f3); } catch (e) { locked = true; } ok(locked, "Datei ist gesperrt"); t0 = Date.now(); r = await R.reset({ code, resets: "dd" }); ok(r.closed === 1 && !up(p.pid) && !fs.existsSync(d) && r.seeds[0] === "12345678", "erzwungen und gelöscht in " + (Date.now() - t0) + " ms " + JSON.stringify(r));
  // 3. Launcher neu gestartet: Programm nur noch über die Prozessnummer bekannt
  put(path.join(d, "file1.sav")); const q = go(mm, []); await sleep(2500); ok(up(q.pid), "läuft"); R.track({ code, n: 2 }, { title: "Ocarina of Time", dirs: [d] }, q, mm); R = load(); r = await R.reset({ code, resets: "ddk" }); ok(r.closed === 1 && !up(q.pid) && fs.existsSync(d), "nach Neustart geschlossen, Spielstand behalten " + JSON.stringify(r));
  // 4. Prozessnummer gehört inzwischen einem anderen Programm
  const o = go(mm, []); await sleep(2500); ok(up(o.pid), "läuft"); R.track({ code, n: 3 }, { title: "Ocarina of Time" }, o, "C:\\x\\soh.exe"); R = load(); r = await R.reset({ code, resets: "ddkd" }); ok(r.closed === 0 && up(o.pid), "fremdes Programm bleibt offen"); o.kill();
  // 5. von Hand
  const L = R.list(); ok(L.length === 2, "Liste " + JSON.stringify(L)); for (const x of L) await R.remove(x.id); ok(R.list().length === 0 && fs.existsSync(nf), "von Hand gelöscht, normaler Spielstand bleibt");
} catch (e) { ok(false, e.stack); }
  fs.writeFileSync(path.join(process.env.RUNNER_TEMP || ".", "ergebnis.txt"), out.join("\n") + "\n"); app.exit(bad ? 1 : 0); });
