// Zuschauen beim Rennen: Welches Fenster gehört dem laufenden Rennspiel? Nur dieses Fenster darf gezeigt werden, nie der ganze Bildschirm.
const { ipcMain, desktopCapturer } = require("electron"), { execFile } = require("child_process");
let H = null, last = { pid: 0, id: "" };
const main = e => { const w = H.win(); return !!w && !w.isDestroyed() && e.sender === w.webContents; };
// Hauptfenster eines Programms (nur wenn das Spiel nicht im Launcher-Fenster läuft, sonst kennt es der Konsolen-Modus)
const byPid = pid => new Promise(res => { if (process.platform !== "win32") return res(""); execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "(Get-Process -Id " + (pid | 0) + ").MainWindowHandle"], { windowsHide: true, timeout: 15000 }, (e, out) => { const n = String(out || "").trim(); res(!e && /^[1-9]\d*$/.test(n) ? n : ""); }); });
async function fenster() {
  const ch = H.child(); if (!ch) return ""; if (process.env.ZL_CAP) return process.env.ZL_CAP; // ZL_CAP: nur eigene Tests
  const k = H.hwnd(ch); if (k) return "window:" + k + ":0"; if (last.pid === ch.pid && last.id) return last.id;
  const h = await byPid(ch.pid); if (h) last = { pid: ch.pid, id: "window:" + h + ":0" }; return h ? last.id : "";
}
module.exports = { byPid, init(o) { H = o;
  ipcMain.handle("race-cap", e => main(e) ? fenster() : "");
  // Einzelbild (JPEG, Base64) für Zuschauer, zu denen keine direkte Verbindung klappt
  ipcMain.handle("race-shot", async e => {
    const id = main(e) ? await fenster() : ""; if (!id) return ""; const vor = id.replace(/:[^:]*$/, ":");
    const L = await desktopCapturer.getSources({ types: [id.split(":")[0]], thumbnailSize: { width: 480, height: 270 } }), s = L.find(x => x.id.startsWith(vor));
    return s && !s.thumbnail.isEmpty() ? s.thumbnail.toJPEG(45).toString("base64") : ""; });
} };
