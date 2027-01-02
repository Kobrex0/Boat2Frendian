// Ranglisten-Fenster: bekommt nur fertige Daten zum Anzeigen, hat sonst keinen Zugriff
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("rank", { onData: fn => { ipcRenderer.on("rank-data", (_, d) => fn(d)); ipcRenderer.send("rank-ready"); }, full: () => ipcRenderer.send("rank-full") });
try { contextBridge.exposeInMainWorld("zlSprache", ipcRenderer.sendSync("sprache-get")); } catch (e) {} // Sprache und Wörterbuch für sprache.js
