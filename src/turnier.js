/* Turnier: mehrere Rennen in einem Raum, für jeden Platz gibt es Punkte. Der Host rechnet, alle anderen bekommen den fertigen Stand mit dem
   Raum-Zustand. Hier liegt nur das Rechnen und Prüfen, die Oberfläche steht in room.js.
   Turnier: { n: Anzahl Rennen, pts: Punkte-Art, names: [Name], ids: [Kennung, nur beim Host], rounds: [{ k, t: Spiel, r: [[Spieler, Platz, Punkte, ms]] }] }
   ms: -1 = aufgegeben, -2 = nicht im Ziel. Platz 0 = ohne Platz */
(function (root) {
  var MAX = 10, FEST = [10, 8, 6, 5, 4, 3, 2, 1, 1, 1];
  var ARTEN = [["fest", "Punkte: 10, 8, 6, 5, 4, 3, 2, 1"], ["zahl", "Punkte: nach Spielerzahl (bei 4 Spielern 4, 3, 2, 1)"], ["sieg", "Punkte: nur der Sieger bekommt 1 Punkt"]];
  function art(p) { return ARTEN.some(function (x) { return x[0] === p; }) ? p : "fest"; }
  function neu(n, pts) { return { n: Math.max(2, Math.min(MAX, n | 0)), pts: art(pts), names: [], ids: [], rounds: [] }; }
  function punkte(p, platz, zahl) { return !platz ? 0 : p === "sieg" ? (platz === 1 ? 1 : 0) : p === "zahl" ? Math.max(0, zahl - platz + 1) : FEST[platz - 1] || 0; }
  // Nummer eines Spielers im Turnier. Die Kennung zählt, nicht der Name: So bleibt er derselbe, auch wenn er neu beitritt oder anders heißt.
  function spieler(c, id, name) { var i = c.ids.indexOf(id); if (i < 0) { i = c.ids.length; c.ids.push(id); } c.names[i] = name; return i; }
  // Ein Rennen werten. L = [{ i: Spieler, x: Ergebnis aus dem Raum }]. Dieselbe Runde (k) wird ersetzt, falls ein Ergebnis später ankommt.
  function werten(c, k, title, L) {
    var ok = L.filter(function (q) { return q.x && !q.x.ff; }), r = L.map(function (q) {
      var p = q.x && !q.x.ff ? 1 + ok.filter(function (o) { return o.x.ms < q.x.ms; }).length : 0;
      return [q.i, p, punkte(c.pts, p, L.length), !q.x ? -2 : q.x.ff ? -1 : Math.round(q.x.ms)]; }).sort(function (a, b) { return (a[1] || 99) - (b[1] || 99) || a[0] - b[0]; });
    var o = { k: k, t: title, r: r }, at = c.rounds.findIndex(function (x) { return x.k === k; }); if (at < 0) { if (c.rounds.length >= c.n) return; c.rounds.push(o); } else c.rounds[at] = o;
  }
  // Stand: Punkte, bei Gleichstand mehr Siege, dann der bessere Platz im letzten Rennen. Sonst teilen sie sich den Platz.
  function tabelle(c) {
    var last = c.rounds[c.rounds.length - 1], T = c.names.map(function (n, i) {
      var per = c.rounds.map(function (o) { return o.r.find(function (x) { return x[0] === i; }) || null; }), l = last && last.r.find(function (x) { return x[0] === i; });
      return { i: i, name: n, per: per, sum: per.reduce(function (s, x) { return s + (x ? x[2] : 0); }, 0), wins: per.filter(function (x) { return x && x[1] === 1; }).length, last: l && l[1] || 99 }; });
    function cmp(a, b) { return b.sum - a.sum || b.wins - a.wins || a.last - b.last; }
    T.sort(function (a, b) { return cmp(a, b) || a.i - b.i; }); T.forEach(function (x, i) { x.place = i && !cmp(T[i - 1], x) ? T[i - 1].place : i + 1; }); return T;
  }
  function fertig(c) { return !!c && c.rounds.length >= c.n; }
  function sieger(c) { return tabelle(c).filter(function (x) { return x.place === 1 && x.sum > 0; }).map(function (x) { return x.name; }); }
  function pub(c) { return c ? { n: c.n, pts: c.pts, names: c.names, rounds: c.rounds } : null; }
  function txt(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n); }
  function clean(x) { // vom Host oder aus dem eigenen Speicher
    if (!x || typeof x !== "object" || !Array.isArray(x.rounds) || !Array.isArray(x.names)) return null;
    var c = neu(x.n, x.pts); c.names = x.names.slice(0, 40).map(function (n) { return txt(n, 24) || "Spieler"; }); c.n = Math.max(1, Math.min(MAX, x.n | 0));
    c.ids = Array.isArray(x.ids) && x.ids.length === x.names.length ? x.ids.slice(0, 40).map(function (n) { return txt(n, 40); }) : [];
    c.rounds = x.rounds.slice(0, c.n).map(function (o) { o = o && typeof o === "object" ? o : {}; return { k: txt(o.k, 24), t: txt(o.t, 80), r: (Array.isArray(o.r) ? o.r : []).slice(0, 10).filter(Array.isArray).map(function (q) { return [q[0] | 0, Math.max(0, Math.min(10, q[1] | 0)), Math.max(0, Math.min(99, q[2] | 0)), Math.max(-2, Math.min(864e5 * 7, Number(q[3]) || 0))]; }).filter(function (q) { return q[0] >= 0 && q[0] < c.names.length; }) }; });
    return c;
  }
  var o = { MAX: MAX, ARTEN: ARTEN, neu: neu, punkte: punkte, spieler: spieler, werten: werten, tabelle: tabelle, fertig: fertig, sieger: sieger, pub: pub, clean: clean };
  if (typeof module === "object" && module.exports) module.exports = o; else root.ZLTurnier = o;
})(this);
