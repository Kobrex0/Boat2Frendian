// Randomizer-Rennen: wie weit ist ein Spieler auf dem Weg zum Ziel?
// Gezählt werden nur Dinge, die man für das Ziel wirklich braucht (z. B. Triforce-Splitter) und deren Speicherstelle geprüft ist.
// Der Endkampf zählt als letzter Schritt, 100 % gibt es also erst im Ziel. Lässt sich ein Spiel oder eine Einstellung nicht
// sauber messen, sagt der Launcher das, statt etwas zu schätzen.
// Quellen der Speicherstellen: Data Crystal (Zelda 1, Zelda 2), Z2Randomizer ram.inc, z3randomizer sram.asm/goalitem.asm,
// LADX-Disassembly, oracles-disasm wram.s, minishmaker/randomizer, zeldaret/tww, zeldaret/tp d_save.h, zeldaret/oot, zeldaret/mm.
const fs = require("fs"), path = require("path");

const NOADDR = "Für dieses Spiel gibt es keine geprüfte Speicherstelle, an der sich der Fortschritt ablesen lässt.";
const no = why => ({ ok: false, why });
const bits = n => { let c = 0; for (n = n >>> 0; n; n >>>= 1) c += n & 1; return c; };
const num = (S, k, d) => { const v = S && S[k] !== undefined && S[k] !== "" && S[k] !== null ? Number(S[k]) : d; return Number.isInteger(v) ? v : NaN; };
const str = (S, k, d) => (S && S[k] !== undefined && S[k] !== null && S[k] !== "" ? String(S[k]) : d);
const yes = (S, k) => !!S && (S[k] === true || S[k] === "true");
const LUABITS = "local function bits(v) local c = 0 while v > 0 do c = c + (v & 1) v = v >> 1 end return c end";

// plan(): was wird gezählt? { ok, need, unit, last, lua | reads+count | save } oder { ok: false, why }.
// need = null: Anzahl ist zufällig und wird aus dem ersten gemessenen Rest abgeleitet.
// nopct: Anzahl ist messbar, der Anteil am Ziel aber nicht (Grund als Text).
const PLANS = {
  "The Legend of Zelda": (S, x) => {
    // Eingang zu Level 9: „LDA $0671 / CMP #$FF / BNE“ steht nur dann noch in der ROM, wenn wirklich alle 8 Splitter nötig sind
    let rom = null; try { rom = fs.readFileSync(x.rom); } catch (e) {}
    const i = rom ? rom.indexOf(Buffer.from([0xAD, 0x71, 0x06, 0xC9, 0xFF, 0xD0])) : -1;
    if (i < 0x4A00 || i > 0x4C00) return no("Bei diesen Einstellungen verlangt Level 9 nicht einfach alle 8 Triforce-Splitter.");
    return { ok: true, need: 8, unit: "Triforce-Splitter", last: "Ganon", lua: "if r(0x0012) ~= 5 then return nil end return bits(r(0x0671))" };
  },
  "Zelda II: The Adventure of Link": S => {
    const a = num(S, "PalacesToCompleteMin", 6), b = num(S, "PalacesToCompleteMax", 6);
    if (!(a >= 0 && a <= 6 && b >= 0 && b <= 6)) return no("Die Zahl der nötigen Paläste ist unbekannt.");
    if (a === 0 && b === 0) return no("Mit diesen Einstellungen zählt nur der Große Palast, davor gibt es nichts zu messen.");
    // $0794 zählt die noch fehlenden Kristalle herunter. Herz- und Magiecontainer (1–8) zeigen, dass ein Spielstand geladen ist.
    return { ok: true, need: a === b ? a : null, left: true, max: Math.max(a, b), unit: "Kristalle", last: "der Große Palast",
      lua: "local h, m = r(0x0784), r(0x0783) if h < 1 or h > 8 or m < 1 or m > 8 then return nil end return r(0x0794)" };
  },
  "A Link to the Past": S => {
    const g = str(S, "goal", "ganon"), cg = num(S, "crystals_ganon", 7), ct = num(S, "crystals_gt", 7);
    const ing = "local m = r(0x7E0010) if m ~= 7 and m ~= 9 and m ~= 0x0B then return nil end ", cr = "bits(r(0x7EF37A) & 0x7F)", pe = "bits(r(0x7EF374) & 7)";
    if (g === "pedestal") return { ok: true, need: 3, unit: "Amulette", last: "das Master-Schwert", lua: ing + "return " + pe };
    if (g === "dungeons") return { ok: true, need: 10, unit: "Amulette und Kristalle", last: "Ganon", lua: ing + "return " + cr + " + " + pe };
    if (g === "ganon" || g === "crystals") {
      const n = g === "ganon" ? Math.max(cg, ct) : cg; // bei „ganon“ muss man auch in Ganons Turm
      if (!(n >= 0 && n <= 7)) return no("Die Zahl der nötigen Kristalle ist zufällig und bleibt geheim.");
      if (n === 0) return no("Mit diesen Einstellungen sind keine Kristalle nötig, vor dem Endkampf gibt es nichts zu messen.");
      return { ok: true, need: n, unit: "Kristalle", last: "Ganon", lua: ing + "return " + cr };
    }
    return no(g === "triforcehunt" || g === "ganonhunt" ? "Bei der Triforce-Jagd kennt der Launcher die nötige Anzahl nicht." : "Beim Ziel „" + g.slice(0, 20) + "“ gibt es mehrere Wege, ein Prozentwert wäre geraten.");
  },
  "Link’s Awakening": S => {
    const g = str(S, "goal", "vanilla"), n = g === "vanilla" ? 8 : g === "instruments" ? num(S, "goalcount", 4) : NaN;
    if (g === "open" || n === 0) return no("Das Ei ist von Anfang an offen, vor dem Endkampf gibt es nichts zu messen.");
    if (g === "specific") return no("Es zählen nur bestimmte Instrumente, und welche das sind, verrät erst das Spiel.");
    if (!(n >= 1 && n <= 8)) return no(g === "instruments" || g === "open-4" || g === "5-8" ? "Die Zahl der nötigen Instrumente ist zufällig und bleibt geheim." : "Dieses Ziel lässt sich nicht an Instrumenten ablesen.");
    return { ok: true, need: n, unit: "Instrumente", last: "der Albtraum im Ei", lua: "if r(0xDB95) ~= 0x0B then return nil end local c = 0 for i = 0, 7 do if (r(0xDB65 + i) & 2) ~= 0 then c = c + 1 end end return c" };
  },
  "Oracle of Seasons & Oracle of Ages": () => ({ ok: true, need: 8, unit: "Essenzen", last: "Onox bzw. Veran", lua: "if r(0xC2EE) ~= 2 then return nil end return bits(r(isAges and 0xC6BF or 0xC6BB))" }),
  "The Minish Cap": () => ({ ok: true, need: 4, unit: "Elemente", last: "Vaati", nopct: "Je nach Seed braucht man für Vaati noch anderes als die Elemente, ein Prozentwert wäre geraten.",
    lua: "if r(0x03001002) ~= 2 then return nil end return bits(r(0x02002B42) & 0x55)" }),
  "The Wind Waker": () => ({ ok: true, need: 8, unit: "Triforce-Splitter", last: "Ganondorf", reads: [[0x803C4CC6, 1]], count: v => bits(v[0][0]) }),
  "Twilight Princess": S => {
    const c = str(S, "castleRequirementsFieldset", "4"), n = num(S, "castleRequirementsSlider", 0), w = c === "1" ? [0x109, 7, 3, "Schattenkristall-Teile"] : c === "2" ? [0x10A, 15, 4, "Spiegelscherben"] : null;
    if (!w) return no("Bei dieser Bedingung für Schloss Hyrule gibt es nichts, was der Launcher sicher zählen kann (geht nur bei „Fused Shadows“ und „Mirror Shards“).");
    if (!(n >= 1 && n <= w[2])) return no("Die nötige Anzahl für Schloss Hyrule ist nicht eindeutig eingestellt.");
    return { ok: true, need: n, unit: w[3], last: "Ganondorf", reads: [[0x804061C0 + w[0], 1], [0x80408160 + w[0], 1], [0x80400300 + w[0], 1]],
      count: (v, id) => { const i = { E: 0, P: 1, J: 2 }[String(id || "")[3]]; return i == null ? null : bits(v[i][0] & w[1]); } };
  },
  "Ocarina of Time": S => {
    const b = str(S, "RainbowBridge", "0"), M = 0x3F, ST = 7 << 18, q = m => i => bits(i.questItems & m);
    const one = (need, max, unit, count) => (need >= 1 && need <= max ? { ok: true, need, unit, last: "Ganon", save: "soh", count, note: "Stand vom letzten Speichern im Spiel" } : no("Die nötige Anzahl für die Regenbogenbrücke lässt sich so nicht messen."));
    if (b === "0") return one(3, 3, "Schatten- und Geist-Amulett, Lichtpfeile", i => bits(i.questItems & 0x18) + (Array.isArray(i.items) && i.items[0x10] === 0x12 ? 1 : 0));
    if (b === "2") return one(num(S, "StoneCount", 3), 3, "Heilige Steine", q(ST));
    if (b === "3") return one(num(S, "MedallionCount", 6), 6, "Amulette", q(M));
    if (b === "4") return one(num(S, "RewardCount", 9), 9, "Steine und Amulette", q(M | ST));
    return no(b === "1" ? "Die Regenbogenbrücke ist von Anfang an offen, vor dem Endkampf gibt es nichts zu messen." : "Die Bedingung für die Regenbogenbrücke lässt sich nicht sicher ablesen.");
  },
  "Majora’s Mask": S => {
    const n = num(S, "RO_ACCESS_MOON_REMAINS_COUNT", 4);
    return n >= 1 && n <= 4 ? { ok: true, need: n, unit: "Boss-Überreste", last: "Majora", save: "2s2h", count: i => bits(i.questItems & 15), note: "Stand vom letzten Speichern im Spiel" } : no("Mit diesen Einstellungen ist der Mond ohne Überreste offen, vor dem Endkampf gibt es nichts zu messen.");
  }
};

function plan(title, settings, x) {
  const f = PLANS[title]; if (!f) return no(NOADDR);
  try { return f(settings && typeof settings === "object" ? settings : {}, x || {}); } catch (e) { return no("Der Fortschritt lässt sich hier nicht lesen."); }
}
// Aus dem gemessenen Rohwert „geschafft / nötig“ machen. mem merkt sich bei zufälliger Anzahl den höchsten Rest (= Startwert).
function value(p, raw, mem) {
  if (!Number.isInteger(raw) || raw < 0) return null;
  let have = raw, need = p.need;
  if (p.left) { if (raw > p.max || (need !== null && raw > need)) return null; if (need === null) need = mem.top = Math.max(mem.top || 0, raw); if (!need) return null; have = need - raw; }
  return { have: Math.min(have, need), need };
}

// ---- Speicherdatei von Ship of Harkinian / 2 Ship 2 Harkinian (JSON) ----
// Sucht alle Inventare mit „questItems“, egal wie tief sie in der Datei liegen
function inventories(o, out, depth) {
  if (!o || typeof o !== "object" || depth > 8) return out;
  if (!Array.isArray(o) && o.inventory && typeof o.inventory === "object" && Number.isInteger(o.inventory.questItems)) out.push(o.inventory);
  for (const k of Object.keys(o)) if (k !== "inventory" && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) inventories(o[k], out, depth + 1);
  return out;
}
function readSave(dir, count) {
  let best = null;
  for (const n of fs.readdirSync(dir)) { if (!/^file\w*\.(sav|json)$/i.test(n)) continue; const f = path.join(dir, n), t = fs.statSync(f).mtimeMs; if (!best || t > best.t) best = { f, t }; }
  if (!best) return null;
  const inv = inventories(JSON.parse(fs.readFileSync(best.f, "utf8")), [], 0);
  return inv.length ? Math.max(...inv.map(count)) : null; // 2S2H: Eulen- und Zyklus-Spielstand stehen in einer Datei
}
function watchSave(dir, p, on) {
  const go = () => { let n = null; try { n = readSave(dir, p.count); } catch (e) { return; } if (n !== null) on(n); };
  const t = setInterval(go, 2000); go(); return () => clearInterval(t);
}

module.exports = { plan, value, readSave, watchSave, LUABITS, bits };
