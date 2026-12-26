// Launcher-Update aus der Oberfläche: neueste Version bei GitHub nachsehen, auf Klick laden, prüfen, entpacken und austauschen.
// Den Austausch macht ein kleines PowerShell-Skript, sobald der Launcher zu ist (Windows sperrt die laufenden Dateien).
// Getauscht werden nur Dateien und Ordner, die im neuen Zip stehen. Alles andere im Launcher-Ordner bleibt liegen.
// Klappt etwas nicht oder startet die neue Version nicht, kommt die alte zurück. Test: ZL_UPDATE_API, ZL_UPDATE_DIR
const { app, ipcMain } = require("electron");
const fs = require("original-fs"), fsp = fs.promises, path = require("path"), crypto = require("crypto"), { execFile } = require("child_process");
const REPO = "Kobrex0/Boat2Frendian", TEST = process.env.ZL_UPDATE_API || "", API = TEST || "https://api.github.com/repos/" + REPO + "/releases/latest";
const DIR = process.env.ZL_UPDATE_DIR || path.dirname(process.execPath), EXE = process.env.ZL_UPDATE_DIR ? "Boat2Frendian.exe" : path.basename(process.execPath);
const WORK = path.join(DIR, ".update"), NEU = path.join(WORK, "neu"), ALT = path.join(WORK, "alt");
let C, STATE, rel = null, phase = "", busy = null, started = false; // phase: "" | "laden" | "bereit" | "neustart"

// "2.01" -> [2,0,1], "2.0" -> [2,0,0], "2.1.3" -> [2,1,3] (Gegenstück zu showVer in main.js)
function parse(t) { const m = String(t || "").match(/^v?(\d+)\.(\d+)(?:\.(\d+))?$/); return !m ? null : m[3] === undefined ? [+m[1], 0, +m[2]] : [+m[1], +m[2], +m[3]]; }
function newer(a, b) { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; }
const send = d => { const w = C.win(); if (w && !w.isDestroyed()) w.webContents.send("update-progress", d); };
const wipe = () => fsp.rm(WORK, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });

async function check() {
  const r = await fetch(API, { headers: { "User-Agent": "zelda-launcher", Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json(), v = parse(j.tag_name), a = (j.assets || []).find(x => /^Boat2Frendian-[\d.]+\.zip$/.test(x.name)), h = a && /^sha256:([0-9a-f]{64})$/i.exec(a.digest || "");
  if (!v || !a || !h || !newer(v, C.version.split(".").map(Number))) return null;
  if (!TEST && !/^https:\/\/github\.com\/Kobrex0\/[\w.-]+\/releases\/download\//i.test(a.browser_download_url)) return null; // Name des Repos egal, falls es wieder umbenannt wird
  return { show: String(j.tag_name).replace(/^v/, ""), url: a.browser_download_url, size: a.size, sha: h[1].toLowerCase(), notes: String(j.body || "") };
}
// Meldung nach einem Update, nur einmal
function result() {
  const f = path.join(STATE, "ergebnis.json"); let o = null;
  try { o = JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")); fs.unlinkSync(f); } catch (e) {}
  return o;
}
async function info() {
  if (!C.on) return { on: false };
  let done = null;
  if (!started) {
    started = true; done = result();
    // Zeichen für das Austausch-Skript: Die neue Version läuft. Danach stellt es nichts mehr zurück, die alten Dateien können weg.
    try { fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(path.join(STATE, "gestartet"), C.version); } catch (e) { console.error("Update:", e.message); }
    if (!done || !done.kaputt) setTimeout(() => { if (!phase) wipe().catch(e => console.error("Update:", e.message)); }, 5000);
  }
  if (!rel) try { rel = await check(); } catch (e) { console.error("Update-Suche:", e.message); }
  return { on: true, done, phase, rel: rel && { show: rel.show, size: rel.size, notes: rel.notes } };
}

async function load() {
  // Liegen eigene Daten in einem Ordner, der ausgetauscht wird? Dann nicht anfassen.
  const low = p => path.resolve(p).toLowerCase() + path.sep, own = C.paths().filter(p => typeof p === "string" && path.isAbsolute(p)).map(low);
  for (const n of ["resources", "locales"]) if (own.some(p => p.startsWith(low(path.join(DIR, n))))) throw new Error("In „" + path.join(DIR, n) + "“ liegen eigene Dateien. Bitte verschieb sie zuerst, das Update ersetzt diesen Ordner.");
  try { await wipe(); await fsp.mkdir(NEU, { recursive: true }); }
  catch (e) { throw new Error(/EPERM|EACCES|EROFS/.test(e.code || "") ? "Der Launcher darf in seinen eigenen Ordner nicht schreiben: " + DIR : e.message); }
  const zip = path.join(WORK, "neu.zip");
  try {
    try { const s = await fsp.statfs(WORK); if (s.bavail * s.bsize < rel.size * 5) throw Object.assign(new Error(), { code: "ENOSPC" }); } catch (e) { if (e.code === "ENOSPC") throw e; }
    const stop = new AbortController(); let t; const wach = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), 60000); };
    const sum = crypto.createHash("sha256"); let got = 0, last = -1;
    try {
      wach(); const r = await fetch(rel.url, { headers: { "User-Agent": "zelda-launcher" }, signal: stop.signal }); if (!r.ok) throw new Error("HTTP " + r.status);
      await require("stream/promises").pipeline(r.body, async function* (src) { for await (const b of src) { wach(); got += b.length; sum.update(b); const p = Math.min(99, Math.floor(got / rel.size * 100)); if (p !== last) send({ pct: last = p }); yield b; } }, fs.createWriteStream(zip));
    } catch (e) { if (e.code === "ENOSPC") throw e; console.error("Update:", e); throw new Error("Der Download wurde unterbrochen. Bitte nochmal versuchen."); }
    finally { clearTimeout(t); }
    if (got !== rel.size || sum.digest("hex") !== rel.sha) throw new Error("Die geladene Datei ist beschädigt. Bitte nochmal versuchen.");
    send({ pct: 100 });
    await new Promise((res, rej) => execFile(C.sevenZip(), ["x", "-y", "-o" + NEU, zip], { maxBuffer: 1 << 26, windowsHide: true }, e => e ? rej(new Error("Das Update ließ sich nicht entpacken. Bitte nochmal versuchen.")) : res()));
    await fsp.rm(zip, { force: true });
    if (!fs.existsSync(path.join(NEU, EXE)) || !fs.existsSync(path.join(NEU, "resources", "app.asar"))) throw new Error("Im Update fehlen Dateien. Bitte nochmal versuchen.");
  } catch (e) { await wipe().catch(() => {}); throw e.code === "ENOSPC" ? new Error("Auf dem Laufwerk ist nicht genug Platz für das Update.") : e; }
}

// Weitere offene Launcher-Fenster (eigene Prozesse) halten die Dateien fest
async function otherWindows() {
  const d = path.join(C.data, "Instanzen"); let L = []; try { L = fs.readdirSync(d); } catch (e) {}
  for (const n of L) {
    let pid = 0; try { pid = +fs.readFileSync(path.join(d, n, "instanz.pid"), "utf8"); } catch (e) {}
    if (!pid || pid === process.pid) continue;
    if (await new Promise(res => execFile("tasklist.exe", ["/FI", "PID eq " + pid, "/NH", "/FO", "CSV"], { windowsHide: true }, (e, o) => res(!e && String(o).toLowerCase().includes(EXE.toLowerCase()))))) return true;
  }
  return false;
}

const PS = `
$ErrorActionPreference = 'Stop'
$dir = $env:B2F_DIR; $neu = $env:B2F_NEU; $alt = $env:B2F_ALT; $st = $env:B2F_STATE; $exe = Join-Path $dir $env:B2F_EXE
$name = $env:B2F_EXE -replace '\\.exe$', ''
$gestartet = Join-Path $st 'gestartet'
function Laeuft { @(Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) }
function Merk($ok, $text, $kaputt) { @{ ok = $ok; text = $text; version = $env:B2F_VERSION; kaputt = $kaputt } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $st 'ergebnis.json') -Encoding UTF8 }
function Schieb($von, $nach) {
  for ($i = 0; ; $i++) { try { Move-Item -LiteralPath $von -Destination $nach -Force; return } catch { if ($i -ge 40) { throw }; Start-Sleep -Milliseconds 500 } }
}
$weg = New-Object System.Collections.ArrayList; $da = New-Object System.Collections.ArrayList
function Zurueck {
  try {
    foreach ($n in @($da)) { Schieb (Join-Path $dir $n) (Join-Path $neu $n) }
    foreach ($n in @($weg)) { Schieb (Join-Path $alt $n) (Join-Path $dir $n) }
    return $true
  } catch {
    Merk $false "$_" $true
    try { [void](New-Object -ComObject WScript.Shell).Popup("Das Update ist fehlgeschlagen und die alte Version liess sich nicht ganz zurueckholen.\`n\`nBitte lade Boat2Frendian neu herunter. Deine Spielstaende und Einstellungen sind nicht betroffen.", 120, 'Boat2Frendian', 16) } catch {}
    return $false
  }
}
Set-Content -LiteralPath (Join-Path $st 'bereit') -Value '1'
for ($i = 0; (Laeuft).Count -gt 0; $i++) { if ($i -ge 120) { Merk $false 'Der Launcher wurde nicht beendet.' $false; exit }; Start-Sleep -Milliseconds 500 }
try {
  New-Item -ItemType Directory -Path $alt -Force | Out-Null
  foreach ($x in @(Get-ChildItem -LiteralPath $neu -Force)) {
    $n = $x.Name; $ziel = Join-Path $dir $n
    if (Test-Path -LiteralPath $ziel) { Schieb $ziel (Join-Path $alt $n); [void]$weg.Add($n) }
    Schieb $x.FullName $ziel; [void]$da.Add($n)
  }
} catch {
  $t = "$_"; if (Zurueck) { Merk $false $t $false; Start-Process -FilePath $exe -WorkingDirectory $dir }; exit
}
Remove-Item -LiteralPath $gestartet -Force -ErrorAction SilentlyContinue
Merk $true '' $false
$ok = $false
try {
  Start-Process -FilePath $exe -WorkingDirectory $dir
  for ($i = 0; $i -lt 360; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-Path -LiteralPath $gestartet) { $ok = $true; break }
    if ($i -gt 10 -and (Laeuft).Count -eq 0) { $ok = Test-Path -LiteralPath $gestartet; break }
  }
} catch {}
if (-not $ok) {
  Laeuft | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Seconds 1
  if (Zurueck) { Merk $false 'Die neue Version ist nicht gestartet.' $false; Start-Process -FilePath $exe -WorkingDirectory $dir }
}
`;
const b64 = s => Buffer.from(s, "utf16le").toString("base64");
async function swap() {
  if (process.platform !== "win32") throw new Error("Das Update geht nur unter Windows.");
  if (await otherWindows()) throw new Error("Bitte schließ zuerst die anderen Launcher-Fenster.");
  fs.mkdirSync(STATE, { recursive: true }); const ready = path.join(STATE, "bereit"); fs.rmSync(ready, { force: true }); fs.rmSync(path.join(STATE, "ergebnis.json"), { force: true });
  // Ein direkt gestartetes Skript würde mit dem Launcher beendet, deshalb der Umweg über Start-Process
  const env = Object.assign({}, process.env, { B2F_DIR: DIR, B2F_NEU: NEU, B2F_ALT: ALT, B2F_STATE: STATE, B2F_EXE: EXE, B2F_VERSION: rel.show, B2F_SKRIPT: b64(PS) });
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", b64("Start-Process powershell.exe -WindowStyle Hidden -WorkingDirectory $env:TEMP -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand',$env:B2F_SKRIPT")], { windowsHide: true, env }, e => { if (e) console.error("Update:", e.message); });
  for (let i = 0; !fs.existsSync(ready); i++) { if (i > 120) throw new Error("Der Austausch ließ sich nicht starten. Es wurde nichts geändert."); await new Promise(r => setTimeout(r, 250)); }
}

// c: { version, data, first, on, win(), sevenZip(), paths(), blocked() -> Text oder "", flush() }
function init(c) {
  C = c; STATE = path.join(c.data, "Update"); C.on = c.first && (c.on || !!TEST);
  ipcMain.handle("update-info", info);
  ipcMain.handle("update-get", () => {
    if (busy) return busy; if (!rel) throw new Error("Es gibt kein Update."); if (phase === "bereit") return;
    phase = "laden"; return busy = load().then(() => { phase = "bereit"; }, e => { phase = ""; throw e; }).finally(() => { busy = null; });
  });
  ipcMain.handle("update-go", async () => {
    if (phase !== "bereit") throw new Error("Das Update ist noch nicht geladen.");
    const b = C.blocked(); if (b) throw new Error(b);
    phase = "neustart"; try { await swap(); await C.flush(); } catch (e) { phase = "bereit"; throw e; }
    app.quit();
  });
}
module.exports = { init, parse, newer };
