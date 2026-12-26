// .ciso (verkleinerte GameCube-/Wii-Disc: leere Blöcke weggelassen) zurück in eine volle .iso, die Randomizer lesen können.
// Aufbau: „CISO“, Blockgröße (4 Byte), danach je Block ein Byte (1 = vorhanden), ab 0x8000 die vorhandenen Blöcke hintereinander.
const fs = require("fs"), fsp = fs.promises, path = require("path");
const GC = 1459978240, WII = 4699979776;
async function toIso(src, dst, progress) {
  const tmp = dst + ".teil", a = await fsp.open(src, "r"); let b = null;
  try {
    const h = Buffer.alloc(0x8000); await a.read(h, 0, h.length, 0); const bs = h.readUInt32LE(4);
    if (h.toString("latin1", 0, 4) !== "CISO" || bs < 0x8000 || bs > 1 << 28 || bs % 0x8000) throw new Error("Die .ciso-Datei ist beschädigt.");
    const da = []; for (let i = 8; i < h.length; i++) if (h[i] === 1) da.push(i - 8);
    if (!da.length || (await a.stat()).size < 0x8000 + (da.length - 1) * bs + 1) throw new Error("Die .ciso-Datei ist unvollständig.");
    const buf = Buffer.allocUnsafe(bs); let pos = 0x8000, size = 0, end = 0, pz = -1; b = await fsp.open(tmp, "w");
    for (let i = 0; i < da.length; i++) {
      const { bytesRead: n } = await a.read(buf, 0, bs, pos); pos += n;
      if (!i) size = buf.readUInt32BE(0x1C) === 0xC2339F3D ? GC : buf.readUInt32BE(0x18) === 0x5D1C9EA3 ? WII : 0;
      const at = da[i] * bs, len = size ? Math.min(n, Math.max(0, size - at)) : n; await b.write(buf, 0, len, at); end = at + len;
      const p = Math.floor((i + 1) * 100 / da.length); if (progress && p !== pz) progress(pz = p);
    }
    await b.truncate(Math.max(size, end)); await b.close(); b = null; await fsp.rm(dst, { force: true }); await fsp.rename(tmp, dst); return dst;
  } catch (e) { if (b) await b.close().catch(() => {}); await fsp.rm(tmp, { force: true }).catch(() => {}); if (e.code === "ENOSPC") throw new Error("Nicht genug Platz auf der Festplatte, um die Disc umzuwandeln."); throw e; }
  finally { await a.close().catch(() => {}); }
}
// Umgewandelte Disc in dir, wird nur neu erstellt, wenn die Vorlage neuer ist
async function cached(src, dir, progress) {
  const dst = path.join(dir, path.basename(src).replace(/\.ciso$/i, "") + ".iso"), s = await fsp.stat(src);
  try { const t = await fsp.stat(dst); if (t.size > s.size - 0x8000 && t.mtimeMs >= s.mtimeMs) return dst; } catch (e) {}
  await fsp.mkdir(dir, { recursive: true }); return toIso(src, dst, progress);
}
const isCiso = p => /\.ciso$/i.test(p);
module.exports = { toIso, cached, isCiso };
