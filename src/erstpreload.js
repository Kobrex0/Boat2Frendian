// Fenster der Ersteinrichtung: nur diese paar Aufrufe, sonst kein Zugriff
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("erst", Object.fromEntries(["info", "ordner", "standard", "weiter", "verknuepfung", "fertig", "sprache"].map(k => [k, a => ipcRenderer.invoke("erst-" + k, a)])));
try { contextBridge.exposeInMainWorld("zlSprache", ipcRenderer.sendSync("sprache-get")); } catch (e) {} // Sprache und Wörterbuch für sprache.js
