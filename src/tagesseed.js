/* Seed des Tages: Jeder Launcher rechnet aus dem Datum denselben Seed aus, es braucht keinen Server dafür. Pro Tag gibt es für jedes Spiel
   einen Seed, eines davon ist das Spiel des Tages. Hier liegt nur das Rechnen und Prüfen, die Oberfläche steht in tages-ui.js.
   Ergebnis: [Stand, ms, Prüfsumme des Seeds, von Hand gemeldet], Stand 0 = angefangen, 1 = im Ziel, 2 = aufgegeben */
(function (root) {
  // Nur Spiele, bei denen der Launcher den Seed selbst baut und das Ziel erkennt. Lange und kurze wechseln sich ab.
  // Reihenfolge und Länge dieser Liste nicht ändern, sonst haben Freunde mit verschiedenen Launcher-Versionen verschiedene Spiele des Tages.
  var OR = "Oracle of Seasons & Oracle of Ages";
  var LISTE = ["A Link to the Past#0", "Ocarina of Time#0", "The Legend of Zelda#0", "The Wind Waker#0", "Link’s Awakening#0", "Twilight Princess#0", OR + "#0", "A Link Between Worlds#0", "The Minish Cap#0", "Skyward Sword#0", OR + "#1"];
  var TAGE = 14; // so lange bleiben Ergebnisse gespeichert
  var DF = null;
  function tag(ms) { DF = DF || new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }); return DF.format(new Date(ms == null ? Date.now() : ms)); } // neuer Tag um Mitternacht deutscher Zeit, für alle gleich
  function ok(d) { return /^20\d\d-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + "T00:00:00Z")); }
  function nr(d) { return Math.round(Date.parse(d + "T00:00:00Z") / 864e5); }
  function plus(d, n) { return new Date((nr(d) + n) * 864e5).toISOString().slice(0, 10); }
  function spiel(d) { var n = LISTE.length; return LISTE[(nr(d) % n + n) % n]; }
  function seed(d, key) { var s = "boat2frendian " + d + " " + LISTE.indexOf(key), h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return String(10000000 + (h >>> 0) % 89999999); }
  function erg(x) { if (!Array.isArray(x)) return null; var k = x[0] | 0; if (k < 0 || k > 2) return null; return [k, Math.max(0, Math.min(864e5 * 14, Math.round(Number(x[1]) || 0))), /^[0-9a-f]{16}$/.test(x[2]) ? x[2] : "", x[3] ? 1 : 0]; }
  function clean(r, heute) { // Ergebnisse von Freunden: { Tag: { Spielnummer: Ergebnis } }
    var o = {}, a = plus(heute, -TAGE), b = plus(heute, 1); if (!r || typeof r !== "object") return o;
    Object.keys(r).slice(0, 60).forEach(function (d) { if (!ok(d) || d <= a || d > b || !r[d] || typeof r[d] !== "object") return; Object.keys(r[d]).slice(0, 20).forEach(function (k) { var x = LISTE[k] !== undefined && erg(r[d][k]); if (x) (o[d] = o[d] || {})[k] = x; }); }); return o;
  }
  // Zusammenlegen: Was einmal fertig ist, ändert sich nicht mehr. So schadet eine alte Nachricht von einem der Server nichts.
  function dazu(alt, neu) { var o = JSON.parse(JSON.stringify(alt || {})); Object.keys(neu).forEach(function (d) { o[d] = o[d] || {}; Object.keys(neu[d]).forEach(function (k) { if (!o[d][k] || !o[d][k][0]) o[d][k] = neu[d][k]; }); }); return o; }
  // Rangliste eines Tages: L = [{ name, me, r }] -> nur wer mitgemacht hat, Ziel nach Zeit, dann wer noch läuft, dann aufgegeben
  function rang(L, d, key) {
    var k = LISTE.indexOf(key), O = { 1: 0, 0: 1, 2: 2 }, T = L.map(function (p) { var x = p.r && p.r[d] && p.r[d][k]; return x ? { name: p.name, me: !!p.me, st: x[0], ms: x[1], h: x[2], man: !!x[3], place: 0 } : null; }).filter(Boolean);
    T.sort(function (a, b) { return O[a.st] - O[b.st] || (a.st === 1 ? a.ms - b.ms : 0); }); T.forEach(function (x, i) { if (x.st === 1) x.place = i && T[i - 1].ms === x.ms ? T[i - 1].place : i + 1; }); return T;
  }
  // Tagessiege der letzten 7 Tage (alle Spiele, nur wenn mindestens zwei im Ziel waren)
  function siege(L, heute) {
    var W = L.map(function (p) { return { name: p.name, me: !!p.me, n: 0 }; });
    for (var i = 0; i < 7; i++) LISTE.forEach(function (key) { var d = plus(heute, -i), T = rang(L.map(function (p, j) { return { name: j, r: p.r }; }), d, key).filter(function (x) { return x.st === 1; }); if (T.length > 1) T.forEach(function (x) { if (x.place === 1) W[x.name].n++; }); });
    return W.filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; });
  }
  var o = { LISTE: LISTE, TAGE: TAGE, tag: tag, ok: ok, plus: plus, spiel: spiel, seed: seed, erg: erg, clean: clean, dazu: dazu, rang: rang, siege: siege };
  if (typeof module === "object" && module.exports) module.exports = o; else root.ZLTag = o;
})(this);
