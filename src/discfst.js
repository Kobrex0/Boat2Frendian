// Dateiliste einer GameCube-Disc (.iso, .gcm, .ciso), damit der Launcher prüfen kann, wohin die Dateien eines Mods gehören.
// Wii-Discs sind verschlüsselt und andere Formate gepackt: dann null, Dolphin sucht die Dateien in dem Fall selbst über den Namen.
"use strict";
const fs = require("fs");
function list(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try {
    const raw = (pos, len) => { const b = Buffer.alloc(len); let n = 0; while (n < len) { const k = fs.readSync(fd, b, n, len - n, pos + n); if (!k) break; n += k; } return b; };
    const h = raw(0, 0x8000); let at = raw;
    if (h.toString("latin1", 0, 4) === "CISO") { // nur die belegten Blöcke sind gespeichert
      const bs = h.readUInt32LE(4), map = []; if (!bs || bs % 0x800) return null; let n = 0; for (let i = 8; i < 0x8000; i++) map.push(h[i] ? n++ : -1);
      at = (pos, len) => { const out = Buffer.alloc(len); for (let o = 0; o < len;) { const i = Math.floor((pos + o) / bs), r = (pos + o) % bs, k = Math.min(bs - r, len - o); if (map[i] >= 0) raw(0x8000 + map[i] * bs + r, k).copy(out, o); o += k; } return out; };
    }
    const d = at(0, 0x440); if (d.readUInt32BE(0x1C) !== 0xC2339F3D) return null;
    const pos = d.readUInt32BE(0x424), size = d.readUInt32BE(0x428); if (size < 12 || size > 8 << 20) return null;
    const t = at(pos, size), n = t.readUInt32BE(8), names = n * 12; if (names > size) return null;
    const out = [], open = [{ p: "", end: n }];
    for (let i = 1; i < n; i++) {
      while (open.length > 1 && i >= open[open.length - 1].end) open.pop();
      const a = names + (t.readUInt32BE(i * 12) & 0xFFFFFF), z = t.indexOf(0, a), p = open[open.length - 1].p + t.toString("latin1", a, z < 0 ? size : z);
      if (t[i * 12]) open.push({ p: p + "/", end: t.readUInt32BE(i * 12 + 8) }); else out.push(p);
    }
    return out;
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}
module.exports = { list };
