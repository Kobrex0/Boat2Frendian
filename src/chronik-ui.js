/* Hyrule-Chronik: alle Spiele in der Reihenfolge der Geschichte, mit Spielzeit, Abschluss, Erfolgen und Screenshots (Daten: chronik.js) */
(function () {
  var INFO = null, seq = 0, LEER = { shots: [], done: false };
  var err = function (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); };
  var of = function (g) { return INFO && INFO.games[g.t] || LEER; }, mins = function (g) { return (D.cfg.play[g.t] || {}).min || 0; }, tag = function (s) { return new Date(s).toLocaleDateString("de-DE"); };
  // Erfolge rechnet der Launcher selbst aus: [Zeichen, Name, Beschreibung, erreicht]
  function erfolge(g) {
    var x = of(g), p = D.cfg.play[g.t] || {}, h = x.quest ? x.quest.haupt : [0, 0], n = x.quest ? x.quest.neben : [0, 0];
    var L = [["play", "Aufbruch", "Zum ersten Mal gestartet", !!p.last], ["timer", "Eingelebt", "5 Stunden gespielt", mins(g) >= 300], ["flame", "Alter Hase", "25 Stunden gespielt", mins(g) >= 1500]];
    if (h[1] > 1) L.push(["route", "Halbzeit", "Die halbe Hauptgeschichte geschafft", x.done || h[0] * 2 >= h[1]]);
    L.push(["crown", "Heldentat", "Durchgespielt", x.done]);
    if (n[1] > 5) L.push(["heart", "Helfende Hand", "5 Nebenquests erledigt", n[0] >= 5]);
    if (n[1]) L.push(["star", "Guter Geist", "Alle Nebenquests erledigt", n[0] === n[1]]);
    L.push(["image", "Chronist", "Einen Screenshot aufgenommen", x.shots.length > 0]);
    return L;
  }
  var zahl = function (L) { return L.filter(function (a) { return a[3]; }).length; };
  function dlg(cls, label, key) {
    var bg = el("div", "zlvdlg"), box = el("div", "zlvbox " + cls), o = { box: box, close: function () { document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; } };
    function onKey(e) { if (e.key === "Escape") o.close(); else if (!key || !key(e.key)) return; e.preventDefault(); e.stopPropagation(); }
    bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", label);
    bg.addEventListener("click", function (e) { if (e.target === bg) o.close(); }); document.addEventListener("keydown", onKey, true);
    bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: o.close };
    o.focus = function (b) { if (padOn()) padMark(b); else b.focus(); }; return o;
  }
  function showErfolge(g) {
    if (window.__vdlg) return; var o = dlg("chach", "Erfolge " + g.t), L = erfolge(g), gr = el("div", "achg"), r = el("div", "row"), z = btn("x", "Schließen", "sm", o.close);
    o.box.appendChild(el("h2", null, g.t)); o.box.appendChild(el("p", "note", zahl(L) + " von " + L.length + " Erfolgen"));
    L.forEach(function (a) { var d = el("div", "ach" + (a[3] ? " on" : "")), i = el("span", "achi"), t = el("span", "achtx"); i.innerHTML = ic(a[0]); t.appendChild(el("b", null, a[1])); t.appendChild(el("span", null, a[2])); d.appendChild(i); d.appendChild(t); gr.appendChild(d); });
    o.box.appendChild(gr); r.appendChild(z); o.box.appendChild(r); o.focus(z);
  }
  function showBild(g, i) {
    if (window.__vdlg) return; var L = of(g).shots.slice(), im = el("img"), cap = el("span", "note"), r = el("div", "row");
    var o = dlg("chbild", "Screenshots " + g.t, function (k) { if (k === "ArrowLeft") go(-1); else if (k === "ArrowRight") go(1); else return false; return true; });
    function go(d) { i = (i + d + L.length) % L.length; im.src = L[i].url; im.alt = "Screenshot aus " + g.t; cap.textContent = fmtDate(L[i].t) + " · " + (i + 1) + " / " + L.length; }
    var vor = btn("left", "Zurück", "sm", function () { go(-1); }), nach = btn("right", "Weiter", "sm", function () { go(1); });
    if (L.length > 1) { r.appendChild(vor); r.appendChild(nach); }
    r.appendChild(btn("trash", "In den Papierkorb", "sm", async function () { try { await api.chronikDel(g.t, L[i].name); } catch (e) { return err(e); } L.splice(i, 1); if (L.length) go(0 - (i >= L.length ? 1 : 0)); else o.close(); load(); }));
    var z = btn("x", "Schließen", "sm", o.close); r.appendChild(z); r.appendChild(cap); o.box.appendChild(im); o.box.appendChild(r); go(0); o.focus(L.length > 1 ? nach : z);
  }
  function key(b, g, w) { b.dataset.t = g.t + "/" + w; return b; } // daran erkennt der Controller seinen Knopf nach dem Neuzeichnen wieder
  function karte(g) {
    var x = of(g), p = D.cfg.play[g.t] || {}, c = el("div", "lcard chcard" + (x.done ? " chdone" : "")), A = erfolge(g), q = x.quest && x.quest.haupt;
    var h = key(el("button", "chtop"), g, "spiel"), im = cover(g), tx = el("span", "chtx"); h.type = "button"; h.title = g.t + " öffnen"; h.onclick = function () { show("game", g); };
    if (im) { var ci = el("img"); ci.alt = ""; ci.src = im; ci.draggable = false; ci.onerror = function () { ci.remove(); }; h.appendChild(ci); }
    tx.appendChild(el("b", null, g.t)); tx.appendChild(el("small", null, g.p)); h.appendChild(tx); c.appendChild(h);
    var f = el("div", "gst"), item = function (i, b, t) { var s = el("span", "gsx"); s.innerHTML = ic(i, "s14"); s.appendChild(el("b", null, b)); if (t) s.appendChild(document.createTextNode(t)); f.appendChild(s); };
    item("timer", p.last ? fmtMin(p.min) : "Noch nicht gespielt", ""); if (p.last) item("hist", "Zuletzt", " " + tag(p.last)); c.appendChild(f);
    if (q && q[1] && q[0] && !x.done) { var bar = el("div", "bar chbar"), bi = el("i"); bi.style.width = Math.round(q[0] / q[1] * 100) + "%"; bar.title = "Hauptgeschichte"; bar.appendChild(bi); c.appendChild(bar); c.appendChild(el("small", "chsm", "Hauptgeschichte: " + q[0] + " von " + q[1] + " Kapiteln")); }
    if (x.shots.length) {
      var s = el("div", "chshots"), n = 3; x.shots.slice(0, n).forEach(function (b, i) { var t = key(el("button"), g, "bild" + i), m = el("img"), mehr = i === n - 1 && x.shots.length > n; t.type = "button"; t.setAttribute("aria-label", "Screenshot " + (i + 1) + " ansehen"); m.loading = "lazy"; m.alt = ""; m.src = b.url; t.appendChild(m); if (mehr) t.appendChild(el("span", null, "+" + (x.shots.length - n))); t.onclick = function () { showBild(g, i); }; s.appendChild(t); }); c.appendChild(s);
    }
    var r = el("div", "row"), d = key(btn(x.done ? "check" : "crown", x.done ? "Durchgespielt" + (x.date ? " " + tag(x.date) : "") : "Durchgespielt?", "sm chd", async function () { d.disabled = true; try { await api.chronikDone(g.t, !x.done); } catch (e) { err(e); } load(); }), g, "fertig");
    d.setAttribute("aria-pressed", x.done ? "true" : "false"); d.title = x.auto ? "Vom Quest-Helfer erkannt" : x.done ? "Nochmal klicken nimmt es zurück" : "Als durchgespielt eintragen"; r.appendChild(d);
    r.appendChild(key(btn("trophy", zahl(A) + "/" + A.length, "sm", function () { showErfolge(g); }), g, "erfolge")).title = "Erfolge";
    var a = key(btn("image", "", "sm", async function () { try { if (await api.chronikAdd(g.t)) load(); } catch (e) { err(e); } }), g, "dazu"); a.title = "Screenshots hinzufügen"; a.setAttribute("aria-label", a.title); r.appendChild(a);
    var o = key(btn("folder", "", "sm", function () { api.chronikOpen(g.t).catch(err); }), g, "ordner"); o.title = "Screenshot-Ordner öffnen"; o.setAttribute("aria-label", o.title); r.appendChild(o);
    c.appendChild(r); return c;
  }
  function stufe(sec, cls) { var s = el("div", "tl-stage" + (cls ? " " + cls : "")), k = el("div", "tl-col"); s.appendChild(el("h3", "tl-h", sec.h.replace(/^\d+ · /, ""))).title = sec.n; sec.g.forEach(function (g) { k.appendChild(karte(g)); }); s.appendChild(k); return s; }
  function gabel(auf) { var c = el("div", "tl-conn"); c.innerHTML = '<svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + (auf ? "M300 0V40M300 20H100V40M300 20H500V40" : "M300 0V40M100 0V20H300M500 0V20H300") + '"/></svg>'; return c; }
  function draw() {
    if (view !== "ch") return; var V = $("chsec"), y = window.scrollY; V.innerHTML = "";
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Hyrule-Chronik")); tl.appendChild(el("p", null, "Alle Spiele in der Reihenfolge der Geschichte. Strg+Umschalt+F im laufenden Spiel nimmt den Bildschirm auf, auf dem der Mauszeiger ist.")); top.appendChild(tl); V.appendChild(top);
    var E = [0, 0], tiles = el("div", "sttiles"), S = ZELDA.filter(function (s) { return /^\d/.test(s.h); });
    ALL.forEach(function (g) { var L = erfolge(g); E[0] += zahl(L); E[1] += L.length; });
    [["timer", fmtMin(ALL.reduce(function (n, g) { return n + mins(g); }, 0)), "Spielzeit"], ["crown", ALL.filter(function (g) { return of(g).done; }).length + " / " + ALL.length, "Durchgespielt"], ["trophy", E[0] + " / " + E[1], "Erfolge"], ["image", String(ALL.reduce(function (n, g) { return n + of(g).shots.length; }, 0)), "Screenshots"]]
      .forEach(function (x) { var t = el("div", "stt"); t.innerHTML = ic(x[0]); t.appendChild(el("b", null, x[1])); t.appendChild(el("span", null, x[2])); tiles.appendChild(t); }); V.appendChild(tiles);
    // Nach Ocarina of Time teilt sich die Zeitlinie in drei Äste, in der fernen Zukunft laufen sie zusammen
    var T = el("div", "tline"), B = el("div", "tl-branches"); T.appendChild(stufe(S[0])); T.appendChild(gabel(true)); S.slice(1, -1).forEach(function (s) { B.appendChild(stufe(s, "tl-branch")); }); T.appendChild(B); T.appendChild(gabel(false)); T.appendChild(stufe(S[S.length - 1]));
    ZELDA.filter(function (s) { return S.indexOf(s) < 0; }).forEach(function (s) { T.appendChild(stufe(s, "tl-out")); });
    V.appendChild(T); window.scrollTo(0, y);
  }
  async function load() { var n = ++seq, i = null; try { i = await api.chronikInfo(); } catch (e) { err(e); } if (n !== seq) return; INFO = i || INFO; await mouseUp(); draw(); }
  // Eigene Zahlen für die Freundesliste. Nur die Spiele der Spieleliste, eigene hinzugefügte Spiele bleiben privat
  async function stats() {
    INFO = await api.chronikInfo() || INFO; var A = [0, 0], q = 0, L = ALL.filter(function (g) { return (D.cfg.play[g.t] || {}).last; });
    ALL.forEach(function (g) { var e = erfolge(g), x = of(g).quest; A[0] += zahl(e); A[1] += e.length; if (x) q += x.haupt[0] + x.neben[0]; });
    var neu = homeGame();
    return { min: Math.round(ALL.reduce(function (n, g) { return n + mins(g); }, 0)), n: L.length, all: ALL.length, done: ALL.filter(function (g) { return of(g).done; }).length, ach: A[0], achAll: A[1], q: q,
      top: L.filter(function (g) { return mins(g) >= 1; }).sort(function (a, b) { return mins(b) - mins(a); }).slice(0, 5).map(function (g) { return [g.t, Math.round(mins(g))]; }), last: neu ? [neu.t, D.cfg.play[neu.t].last] : null };
  }
  window.__chronik = { stats: stats, dlg: dlg };
  window.drawChronik = function () { draw(); load(); };
  api.onRun(function () { if (view === "ch") load(); });
  api.onChronik(function (d) { if (d.error) toast("Screenshot: " + d.error); else if (d.shot) toast("Screenshot gespeichert: " + d.title); if (view === "ch" && !window.__vdlg) load(); });
  window.addEventListener("focus", function () { if (view === "ch" && !window.__vdlg) load(); }); // Bilder können von Hand in den Ordner gelegt worden sein
  if (view === "ch") window.drawChronik();
})();
