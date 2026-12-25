// Mods auf echtem Windows: .rar, Sonderzeichen in Pfaden, Hardlinks, Riivolution-Datei
const Mod = require("module"), o = Mod._load, fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const T = path.join(os.tmpdir(), "Spieler Ü ’ テスト"); fs.rmSync(T, { recursive: true, force: true }); fs.mkdirSync(T, { recursive: true });
Mod._load = (n, ...a) => n === "electron" ? { app: { getPath: () => path.join(T, "home") } } : o(n, ...a);
const cfg = { dirs: { mods: path.join(T, "Mods"), saves: path.join(T, "Saves") }, emuPaths: {} };
const R = path.join(__dirname, "..", "src"), D = require(R + "/dirs.js"); D.init(() => cfg);
const M = require(R + "/mods.js"), G = require(R + "/games.js"), L = G.ZELDA.flatMap(s => Object.values(s).filter(Array.isArray).flat()); const game = t => L.find(g => g.t === t);
M.init({ cfg: () => cfg, save: async () => {}, sevenZip: () => path.join(__dirname, "../node_modules/7zip-bin/win/x64/7za.exe"), tell() {}, log() {}, env: () => process.env, running: () => false, azaharIni: async () => {} });
let bad = 0; const chk = (n, c, i) => { if (!c) bad++; console.log((c ? "  ok     " : "  FEHLER ") + n, i === undefined ? "" : typeof i === "string" ? i : JSON.stringify(i)); };
async function dl(id, re) {
  const j = await (await fetch("https://gamebanana.com/apiv11/Mod/" + id + "/ProfilePage")).json(), f = j._aFiles.find(x => re.test(x._sFile)), b = Buffer.from(await (await fetch(f._sDownloadUrl)).arrayBuffer());
  const p = path.join(T, "Lädt’s テ " + f._sFile); fs.writeFileSync(p, b); return p;
}
function iso(files) { // kleine GameCube-Disc mit leeren Dateien
  const root = { d: {}, n: "" }; for (const p of files) { let r = root; const q = p.split("/"); q.forEach((x, i) => { if (i < q.length - 1) r = r.d[x] = r.d[x] || { n: x, d: {} }; else r.d[x] = { n: x }; }); }
  const ent = [], names = []; let no = 0; const add = (e, par) => { const i = ent.length, r = { dir: !!e.d, name: no, a: par, b: 0 }; ent.push(r); if (i) { names.push(Buffer.from(e.n + "\0", "latin1")); no += e.n.length + 1; } if (e.d) { for (const k in e.d) add(e.d[k], i); r.b = ent.length; } }; add(root, 0);
  const fst = Buffer.alloc(ent.length * 12); ent.forEach((e, i) => { fst.writeUInt32BE((e.dir ? 1 << 24 : 0) | e.name, i * 12); fst.writeUInt32BE(e.dir ? e.a : 0x100000, i * 12 + 4); fst.writeUInt32BE(e.b, i * 12 + 8); });
  const t = Buffer.concat([fst, ...names]), d = Buffer.alloc(0x600000); d.write("GZLE01"); d.writeUInt32BE(0xC2339F3D, 0x1C); d.writeUInt32BE(0x3FFF00, 0x424); d.writeUInt32BE(t.length, 0x428); t.copy(d, 0x3FFF00); return d;
}
(async () => {
  console.log(cp.execFileSync("C:\\Windows\\System32\\tar.exe", ["--version"]).toString().trim());
  // .rar für Ocarina of Time, dann wie beim Start in das Spiel legen
  const a = await M.add("Ocarina of Time#0", [await dl(753815, /\.rar$/i), await dl(749581, /\.rar$/i)]); chk(".rar hinzugefügt", a.n === 3 && !a.err.length, a);
  const dir = path.join(T, "Emus", "soh"); fs.mkdirSync(dir, { recursive: true }); const exe = path.join(dir, "soh.exe"); fs.writeFileSync(exe, ""); fs.writeFileSync(path.join(dir, "shipofharkinian.json"), "{}");
  await M.prepare(game("Ocarina of Time"), 0, exe, "", []); const inn = fs.readdirSync(path.join(dir, "mods")); chk("im mods-Ordner", inn.filter(f => /\.(o2r|otr)$/.test(f)).length >= 2, inn);
  const first = inn.find(f => /\.(o2r|otr)$/.test(f)); chk("harter Link statt Kopie", fs.statSync(path.join(dir, "mods", first)).nlink > 1);
  await M.clean(game("Ocarina of Time"), exe).catch(e => chk("aufräumen", false, e.stack)); chk("danach wieder leer", !fs.existsSync(path.join(dir, "mods")) || !fs.readdirSync(path.join(dir, "mods")).some(f => /\.(o2r|otr)$/.test(f)));
  // Wind Waker: lose Dateien der Disc aus einer .rar
  const f = path.join(T, "Wind Waker.iso"); fs.writeFileSync(f, iso(["res/Object/Link.arc", "res/Object/Always.arc", "res/Msg/bmgres.arc", "res/Stage/sea/Room1.arc", "res/Stage/sea/Stage.arc", "Audiores/JaiInit.aaf"]));
  const w = await M.add("The Wind Waker#0", [await dl(663845, /\.rar$/i)]); chk("Wind Waker .rar", w.n >= 1 && !w.err.length, w);
  const r = await M.prepare(game("The Wind Waker"), 0, path.join(T, "Dolphin.exe"), f, []); const j = JSON.parse(fs.readFileSync(r.run)); console.log(JSON.stringify(j));
  for (const p of j.riivolution.patches) { const x = fs.readFileSync(p.xml, "utf8"); console.log(x); const ext = [...x.matchAll(/external="([^"]+)"/g)].map(m => m[1]); chk("Dateien zum XML vorhanden, nur /", ext.length > 0 && ext.every(e => !e.includes("\\") && fs.existsSync(path.join(p.root, e.replace(/&amp;/g, "&").replace(/&apos;/g, "'")))), ext); }
  // Azahar (3DS), Cemu (Wii U) und 2 Ship 2 Harkinian, .zip und .7z mit Sonderzeichen im Pfad
  const az = path.join(T, "Emus", "azahar", "azahar.exe"); fs.mkdirSync(path.join(path.dirname(az), "user"), { recursive: true }); fs.writeFileSync(az, ""); cfg.saveIds = { "Ocarina of Time 3D": "0004000000033600" };
  const a3 = await M.add("Ocarina of Time 3D#0", [await dl(725346, /linkle.*\.7z$/i), await dl(752895, /textures.*\.zip$/i)]); chk("OoT 3D .7z und .zip", a3.n >= 2, a3);
  const r3 = await M.prepare(game("Ocarina of Time 3D"), 0, az, path.join(T, "x.3ds"), []); const load = path.join(path.dirname(az), "user", "load"); chk("Azahar", fs.existsSync(load), [r3.warn, fs.existsSync(load) && fs.readdirSync(load, { recursive: true }).slice(0, 8)]);
  await M.clean(game("Ocarina of Time 3D"), az); chk("Azahar danach leer", !fs.readdirSync(load, { recursive: true }).some(f => /\.(png|bcsar|zar|bin)$/i.test(f)));
  const ce = path.join(T, "Emus", "cemu", "Cemu.exe"); fs.mkdirSync(path.join(path.dirname(ce), "portable"), { recursive: true }); fs.writeFileSync(ce, "");
  const w3 = await M.add("The Wind Waker HD#0", [await dl(727687, /\.zip$/i), await dl(721826, /\.rar$/i)]); chk("Wind Waker HD", w3.n >= 2, w3);
  const r4 = await M.prepare(game("The Wind Waker HD"), 0, ce, path.join(T, "x.wua"), []); const gp = fs.readdirSync(path.dirname(ce), { recursive: true }).filter(f => /rules\.txt$/.test(f)); chk("Cemu", gp.length >= 2, [r4.warn, gp]);
  await M.clean(game("The Wind Waker HD"), ce); chk("Cemu danach leer", !fs.readdirSync(path.dirname(ce), { recursive: true }).some(f => /rules\.txt$/.test(f)));
  const s2 = path.join(T, "Emus", "2s2h", "2ship.exe"); fs.mkdirSync(path.dirname(s2), { recursive: true }); fs.writeFileSync(s2, ""); fs.writeFileSync(path.join(path.dirname(s2), "2ship2harkinian.json"), "{}");
  const m2 = await M.add("Majora’s Mask#0", [await dl(697965, /wolf.*\.7z$/i), await dl(756096, /\.zip$/i)]); chk("Majora’s Mask", m2.n >= 2, m2);
  await M.prepare(game("Majora’s Mask"), 0, s2, "", []); chk("2S2H mods", fs.readdirSync(path.join(path.dirname(s2), "mods")).length >= 3, fs.readdirSync(path.join(path.dirname(s2), "mods")));
  console.log(bad ? bad + " Fehler" : "alles gut"); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
