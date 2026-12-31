// Baut src/namen/wiki.json: offizielle Namen (Orte, Items, Figuren, Gegner) je Sprache aus der Tabelle „Nomenclature“ des Zelda Wiki.
// Aufruf: node tools/namen/bauen.js [fertige Abfrage als JSON]
const { execFile } = require("child_process"), fs = require("fs"), path = require("path");
const API = "https://zeldawiki.wiki/w/api.php", LANGS = { de: 0, frF: 1, esS: 2, it: 3 };
// Abschnitt -> Kürzel im Wiki; das erste mit einem Namen gewinnt
const SPIELE = {
  oot: ["OoT", "OoT3D"], mm: ["MM", "MM3D"], tloz: ["TLoZ"], zelda2: ["TAoL"], alttp: ["ALttP"], ladx: ["LADX", "LA"], oos: ["OoS"], ooa: ["OoA"], tmc: ["TMC"],
  fs: ["FS"], fsa: ["FSA"], tp: ["TP", "TPHD"], ww: ["TWWHD", "TWW"], ss: ["SS", "SSHD"], ph: ["PH"], st: ["ST"], albw: ["ALBW"], tfh: ["TFH"]
};
const WEG = /^(Letter|Interface|Menu|Screen|Hint Movie|Map Screen|Mode|Title|Game Title|Figure)$/;
// Im Wiki stehen manche deutschen Namen gebeugt („Kleinen Schlüssel“)
const gerade = t => t.replace(/^Großen (?=Eisfeld)/, "Großes ").replace(/^(Nord|Süd)(öst|west)lichen See$/, "$1$2liche See").replace(/^(Klein|Groß|Schmal|Leuchtend|Rund|Gefleckt|Viereckig|Dreieckig|Fahrend)en (?=[A-Z])/, "$1er ").replace(/^Sieben Weisen Männern$/, "Sieben Weise");
const seite = (von, codes) => new Promise((ok, nein) => {
  const a = { format: "json", action: "cargoquery", tables: "Nomenclature", fields: "game,subjectType,subject,lang,translation", where: `lang IN ("${Object.keys(LANGS).join('","')}") AND game IN ("${codes.join('","')}")`, order_by: "_ID", limit: 500, offset: von };
  execFile("curl", ["-s", "--retry", "3", "-G", "-A", "Mozilla/5.0 (generic script)", API].concat(...Object.entries(a).map(([k, v]) => ["--data-urlencode", k + "=" + v])), { maxBuffer: 1e8 }, (e, o) => {
    try { ok(JSON.parse(o).cargoquery.map(r => r.title)); } catch (x) { nein(new Error(String(o).slice(0, 200))); }
  });
});
const rein = s => String(s || "").replace(/<span class="zw-tooltip__text[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]*>/g, "").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
(async () => {
  let R = [];
  if (process.argv[2]) R = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  else for (let o = 0, s; (s = await seite(o, Object.values(SPIELE).flat())).length; o += 500) R.push(...s);
  const aus = {};
  for (const [key, codes] of Object.entries(SPIELE)) {
    const A = aus[key] = {};
    for (const c of codes) for (const r of R) {
      const i = LANGS[r.lang]; if (r.game !== c || i === undefined || WEG.test(r.subjectType)) continue;
      const en = rein(r.subject).replace(/ \((?!Child|Adult)[^)]*\)$/, ""), t = i ? rein(r.translation) : gerade(rein(r.translation));
      if (!en || !t || /\?\)?$/.test(t) && !/\?$/.test(en) || t.length > 60) continue;
      const z = A[en] = A[en] || ["", "", "", ""]; if (!z[i]) z[i] = t;
    }
  }
  const zeilen = Object.entries(aus).map(([k, A]) => JSON.stringify(k) + ":{\n" + Object.keys(A).sort().map(e => JSON.stringify(e) + ":" + JSON.stringify(A[e].join("|").replace(/\|+$/, ""))).join(",\n") + "}");
  const d = path.join(__dirname, "../../src/namen/wiki.json");
  fs.writeFileSync(d, "{" + zeilen.join(",\n") + "}\n"); JSON.parse(fs.readFileSync(d, "utf8"));
  console.log(R.length + " Zeilen, " + Object.values(aus).reduce((n, A) => n + Object.keys(A).length, 0) + " Namen, " + Math.round(fs.statSync(d).size / 1024) + " KB");
})().catch(e => { console.error(e.message); process.exit(1); });
