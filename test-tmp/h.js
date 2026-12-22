// echter Launcher, nur Seed-Bau und Spielstart ersetzt
const { app, ipcMain, BrowserWindow } = require("electron"), path = require("path"), fs = require("fs"), os = require("os");
const name = process.env.T_NAME, base = fs.mkdtempSync(path.join(os.tmpdir(), "b2f-"));
for (const k of ["userData", "documents", "appData"]) { const p = path.join(base, k); fs.mkdirSync(p); app.setPath(k, p); }
app.setPath("sessionData", path.join(base, "userData"));
process.on("uncaughtException", e => { process.send({ err: String(e.stack) }); });
require("../src/main.js");
app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 3000));
  const over = (c, f) => { ipcMain.removeHandler(c); ipcMain.handle(c, f); };
  over("race-info", () => ({ type: "builtin", ship: false })); over("launch", () => true); over("race-rom", () => ({ has: true, ok: true, reg: "", fp: "" })); 
  const w = BrowserWindow.getAllWindows().find(x => x.isVisible()) || BrowserWindow.getAllWindows()[0];
  w.webContents.on("console-message", (e) => { const m = e.message || ""; if (/^T:/.test(m)) process.send({ log: m }); });
  process.on("message", async m => {
    let r; try {
      if (m.min) { w.minimize(); r = w.isMinimized(); }
      else if (m.goal) { w.webContents.send("race-goal", { state: "done", title: m.goal, at: Date.now() - (m.ago || 0) }); r = true; }
      else if (m.shot) { fs.writeFileSync(m.shot, (await w.webContents.capturePage()).toPNG()); r = true; }
      else r = await w.webContents.executeJavaScript(m.js, true);
    } catch (e) { r = "FEHLER " + e; }
    process.send({ id: m.id, r });
  });
  process.send({ up: name });
});
