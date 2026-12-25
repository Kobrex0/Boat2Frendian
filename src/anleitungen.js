// Original-Spielanleitungen: geladen wird erst auf Wunsch und nur von Nintendo selbst, abgelegt im Ordner „Anleitungen“.
// Im Programm steckt keine Anleitung (urheberrechtlich geschützt). Eigene PDFs im Ordner des Spiels erscheinen automatisch mit.
const fs = require("fs"), path = require("path"), DIRS = require("./dirs.js"), { folderName } = require("./saves.js");
const EU = "https://www.nintendo.com/eu/media/downloads/games_8/emanuals/", VC = "https://m1.nintendo.net/docvc/", US = "https://csassets.nintendo.com/noaext/image/private/t_KA_PDF/", MINI = "https://www.nintendo.co.jp/";
// Je Spiel [Name (auch Dateiname), Adresse]. „Heft“ = das gedruckte Heft aus der Hülle, „Digital“ = Anleitung, die es nur auf der Konsole gab
const LIST = {
  "The Legend of Zelda": [["Heft (Englisch)", MINI + "clv/manuals/en/pdf/CLV-P-NAANE.pdf"], ["Kurzfassung vom NES Mini (Deutsch)", MINI + "clv/manuals/de/pdf/CLV-P-NAANE_de.pdf"]],
  "Zelda II: The Adventure of Link": [["Heft (Englisch)", MINI + "clv/manuals/en/pdf/CLV-P-NAASE.pdf"], ["Kurzfassung vom NES Mini (Deutsch)", MINI + "clv/manuals/de/pdf/CLV-P-NAASE_de.pdf"]],
  "A Link to the Past": [["Heft (Englisch)", MINI + "clvs/manuals/common/pdf/CLV-P-SAAEE.pdf"]],
  "Ocarina of Time": [["Heft (Englisch)", EU + "nintendo_8/Manual_Nintendo64_TheLegendOfZeldaOcarinaOfTime_EN.pdf"]],
  "Majora’s Mask": [["Heft (Englisch)", EU + "nintendo_8/Manual_Nintendo64_TheLegendOfZeldaMajorasMask_EN.pdf"]],
  "The Wind Waker": [["Heft (Englisch)", US + "GCN_Legend_of_Zelda_the_Wind_Waker"]],
  "The Minish Cap": [["Heft (Englisch)", US + "AGB_Legend_of_Zelda_the_Minish_Cap"]],
  "Twilight Princess": [["Heft der Wii-Fassung (Englisch)", US + "Wii_Legend_of_Zelda_Twilight_Princess"]],
  "Skyward Sword": [["Heft (Deutsch)", VC + "RVL/EUR/SOUP/SOUP_G.pdf"]],
  "Phantom Hourglass": [["Heft (Deutsch)", EU + "nintendo_ds_21/Manual_NintendoDS_TheLegendOfZeldaPhantomHourglass_DE.pdf"]],
  "Spirit Tracks": [["Heft (Deutsch)", EU + "nintendo_ds_21/Manual_NintendoDS_TheLegendOfZeldaSpiritTracks_DE.pdf"]],
  "Ocarina of Time 3D": [["Digital (Deutsch)", EU + "nintendo_3ds_2/the_legend_of_zelda__ocarina_of_time/ElectronicManual_Nintendo3DS_TheLegendOfZeldaOcarinaOfTime_DE.pdf"]],
  "Majora’s Mask 3D": [["Digital (Deutsch)", EU + "nintendo_3ds_2/the_legend_of_zelda__majora_s_mask_3d/ElectronicManual_Nintendo3DS_TheLegendOfZeldaMajorasMask3D_DE.pdf"]],
  "A Link Between Worlds": [["Digital (Deutsch)", EU + "nintendo_3ds_2/the_legend_of_zelda_a_link_between_worlds/ElectronicManual_TheLegendOfZeldaALinkBetweenWorlds_DE.pdf"]],
  "Tri Force Heroes": [["Digital (Deutsch)", EU + "nintendo_3ds_2/the_legend_of_zelda__tri_force_heroes/ElectronicManual_Nintendo3DS_TheLegendOfZeldaTriForceHeroes_DE.pdf"]],
  "The Wind Waker HD": [["Digital (Deutsch)", EU + "wii_u_6/thelegendofzelda_windwaker_hd/ElectronicManual_WiiU_TLOZWWHD_DE.pdf"]],
  "Twilight Princess HD": [["Digital (Deutsch)", EU + "wii_u_6/the_legend_of_zelda__twilight_princess_hd/ElectronicManual_WiiU_TheLegendOfZeldaTwilightPrincessHD_DE.pdf"]]
};
const PDF = f => { let h; try { h = fs.openSync(f, "r"); const b = Buffer.alloc(1024); fs.readSync(h, b, 0, 1024, 0); return b.includes("%PDF-"); } catch (e) { return false; } finally { if (h !== undefined) fs.closeSync(h); } };
const dir = t => path.join(DIRS.get("manuals"), folderName(t));
const running = {};
/* Knöpfe für die Spielseite: erst Nintendos Anleitungen, dann die eigenen PDFs aus dem Ordner */
function info(t) {
  const d = dir(t), out = (LIST[t] || []).map(([n]) => ({ file: n + ".pdf", name: n, have: fs.existsSync(path.join(d, n + ".pdf")) }));
  let own = []; try { own = fs.readdirSync(d).filter(n => /\.pdf$/i.test(n) && !out.some(x => x.file === n)); } catch (e) {}
  return out.concat(own.sort((a, b) => a.localeCompare(b, "de", { numeric: true })).map(n => ({ file: n, name: n.replace(/\.pdf$/i, ""), have: true, own: true })));
}
async function load(url, f) {
  const tmp = f + ".teil"; let r;
  try { r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw new Error("HTTP " + r.status); fs.mkdirSync(path.dirname(f), { recursive: true }); await fs.promises.writeFile(tmp, Buffer.from(await r.arrayBuffer())); }
  catch (e) { fs.rmSync(tmp, { force: true }); throw new Error(e.code === "ENOSPC" ? "Auf der Festplatte ist kein Platz mehr frei." : "Nintendo liefert die Anleitung gerade nicht (" + (r ? "HTTP " + r.status : "keine Verbindung") + ")."); }
  if (!PDF(tmp)) { fs.rmSync(tmp, { force: true }); throw new Error("Nintendo liefert die Anleitung gerade nicht (keine PDF)."); }
  fs.renameSync(tmp, f);
}
/* Inhalt einer Anleitung, beim ersten Mal wird sie geladen */
async function get(t, file) {
  const x = info(t).find(y => y.file === file); if (!x) throw new Error("Diese Anleitung ist nicht mehr da.");
  const f = path.join(dir(t), x.file), src = (LIST[t] || []).find(y => y[0] + ".pdf" === file);
  if (src && !PDF(f)) await (running[f] = running[f] || load(src[1], f).finally(() => delete running[f]));
  if (!PDF(f)) throw new Error("„" + x.name + "“ ist keine lesbare PDF.");
  return fs.promises.readFile(f);
}
function add(t, files) {
  const d = dir(t); fs.mkdirSync(d, { recursive: true });
  for (const f of files) { if (!PDF(f)) throw new Error("„" + path.basename(f) + "“ ist keine lesbare PDF."); if (path.resolve(path.dirname(f)) === path.resolve(d)) continue;
    const p = path.parse(f); let to = path.join(d, p.base), i = 2; while (fs.existsSync(to)) to = path.join(d, p.name + " " + i++ + p.ext); fs.copyFileSync(f, to); }
  return info(t);
}
module.exports = { info, get, add, LIST };
