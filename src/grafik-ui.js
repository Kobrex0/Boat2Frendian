/* Spielseite: Grafikstufe („Original“, „Schön“, „Schwacher PC“) und HD-Texturen */
(function () {
  var orig = drawGame, INFO = {}, seq = 0, forD = null, forT = null, NOWEAK = { mesen: 1, mgba: 1, melonds: 1 }, EMUS = ["dolphin", "azahar", "melonds", "mgba", "mesen", "cemu", "soh", "2s2h"];
  var ART = [["", "Eigene"], ["original", "Original"], ["schoen", "Schön"], ["schwach", "Schwacher PC"]];
  function text(g, a) {
    var ship = g.emu === "soh" || g.emu === "2s2h", two = g.emu === "mesen" || g.emu === "mgba";
    if (!a) return "Es gilt, was du im Programm selbst eingestellt hast.";
    if (a === "original") return ship ? "Wie auf dem N64: grobe Pixel und 20 Bilder pro Sekunde." : "Wie auf der Konsole, ohne Verschönerung.";
    if (a === "schoen") return ship ? "Glatte Kanten und flüssige Bewegungen, so schnell dein Bildschirm kann." : two ? "Geglättete Pixel." : "Scharfe Auflösung, passend zu deinem Bildschirm.";
    return ship ? "Halbe Auflösung und 30 Bilder pro Sekunde." : g.emu === "cemu" ? "Niedrigere Auflösung, damit das Spiel flüssig läuft." : "Einfache Auflösung, Effekte halten das Spiel nicht auf.";
  }
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function redraw(g) { if (view === "game" && curGame === g) drawGame(g); }
  async function load(g) { var n = ++seq, i = null; try { i = await api.hdInfo(g.t); } catch (e) { console.error(e); } INFO[g.t] = i; if (n === seq) redraw(g); }
  async function change(g, fn) { try { await fn(); } catch (e) { toast(msg(e)); } await load(g); }
  function gb(n) { return (n >= 1e9 ? (n / 1e9).toFixed(1).replace(".", ",") + " GB" : Math.round(n / 1e6) + " MB"); }

  function grafCard(g) {
    var c = card("image", "Grafik"), seg = el("div", "seg"), now = (D.cfg.grafik || {})[g.t] || ""; c.classList.add("rcard", "grafcard"); c.dataset.tab = "set";
    if (now === "schwach" && NOWEAK[g.emu]) now = "";
    ART.forEach(function (x) {
      if (x[0] === "schwach" && NOWEAK[g.emu]) return;
      var b = el("button", "segb" + (now === x[0] ? " on" : ""), x[1]); b.type = "button"; b.dataset.k = "graf-" + (x[0] || "eigene"); b.disabled = !!RUN[g.t]; b.setAttribute("aria-pressed", String(now === x[0]));
      b.onclick = async function () { if (now === x[0]) return; try { D.cfg.grafik = await api.grafik(g.t, x[0]); } catch (e) { toast(msg(e)); } redraw(g); };
      seg.appendChild(b);
    });
    c.appendChild(seg); c.appendChild(el("p", "note", text(g, now) + (now ? " Gilt ab dem nächsten Start." : ""))); return c;
  }

  function hdRow(g, o) { // o: name, sub, on, bad, btns
    var d = el("div", "modrow" + (o.bad ? " bad" : "") + (o.on || !o.toggle ? "" : " off")), t = el("div", "mt"), b = el("div", "mb hdbtns");
    if (o.toggle) { var cb = el("input"); cb.type = "checkbox"; cb.checked = !!o.on; cb.disabled = !!o.bad || !!RUN[g.t]; cb.dataset.k = "hd-" + o.name; cb.setAttribute("aria-label", o.name + " einschalten"); cb.onchange = function () { change(g, function () { return api.hdSet(g.t, cb.checked ? o.name : ""); }); }; d.appendChild(cb); }
    t.appendChild(el("b", null, o.name)); if (o.sub) t.appendChild(el("small", null, o.sub)); d.appendChild(t);
    o.btns.forEach(function (x) { b.appendChild(x); }); d.appendChild(b); if (o.bar) d.appendChild(o.bar); return d;
  }
  function hdCard(g, I) {
    var c = card("image", "HD-Texturen"), L = el("div", "modlist"), busy = I.busy; c.classList.add("rcard", "hdcard"); c.dataset.tab = "set";
    c.appendChild(el("p", "note", "Schärfere Bilder und Oberflächen. Dein Spielstand bleibt derselbe, es gilt immer ein Paket."));
    I.packs.forEach(function (p) {
      var del = btn("trash", "Löschen", "sm", function () { change(g, async function () { await api.hdDel(g.t, p.name); if (I.on === p.name) await api.hdSet(g.t, ""); toast("„" + p.name + "“ liegt jetzt im Papierkorb."); }); }); del.disabled = !!RUN[g.t]; del.setAttribute("aria-label", p.name + " löschen");
      L.appendChild(hdRow(g, { name: p.name, sub: p.bad || (I.on === p.name ? "An" : "Aus"), bad: p.bad, on: I.on === p.name, toggle: true, btns: [del] }));
    });
    I.cat.forEach(function (k) {
      if (k.have) return; var mine = busy && busy.id === k.id, B = [], bar = null, sub = ["von " + k.by, k.size ? gb(k.size) : "", k.desc].filter(Boolean).join(" · ");
      if (mine) { sub = busy.msg + (busy.pct === null ? "" : " " + busy.pct + " %"); bar = el("div", "hdbar"); var i = el("i"); i.style.width = (busy.pct === null ? 100 : busy.pct) + "%"; bar.appendChild(i); if (busy.pct !== null) B.push(btn("x", "Abbrechen", "sm", function () { api.hdStop(g.t); })); }
      else if (k.dl) { var x = btn("download", "Herunterladen", "sm go", function () { get(g, k); }); x.disabled = !!busy; x.dataset.k = "hdget-" + k.id; B.push(x); }
      else B.push(btn("external", "Seite öffnen", "sm", function () { api.open(k.page); }));
      var r = hdRow(g, { name: k.name, sub: sub, btns: B, bar: bar }); if (mine) r.dataset.busy = "1"; L.appendChild(r);
    });
    if (L.children.length) c.appendChild(L);
    if (I.cat.some(function (k) { return !k.dl && !k.have; })) c.appendChild(el("p", "note", "Dieses Paket gibt es nur auf der Seite des Autors. Lade es dort herunter und füge die Datei hier hinzu."));
    var r = el("div", "row"), add = function (folder) { return async function () { try { var p = api.hdAdd(g.t, folder); toast("Große Pakete brauchen nach der Auswahl einen Moment."); var x = await p; if (x) toast((x.n ? "HD-Texturen hinzugefügt und eingeschaltet. " : "") + x.err.join(" ")); } catch (e) { toast(msg(e)); } await load(g); }; };
    [btn("folderplus", "Datei hinzufügen", "sm", add(false)), btn("folderplus", "Ordner hinzufügen", "sm", add(true))].forEach(function (b) { b.disabled = !!busy; r.appendChild(b); });
    r.appendChild(btn("folder", "Ordner öffnen", "sm", function () { api.hdOpen(g.t); })); c.appendChild(r);
    c.appendChild(el("p", "note", "Passt: " + I.files + "." + ((D.cfg.grafik || {})[g.t] === "original" ? " Mit der Grafikstufe „Original“ sieht man davon wenig." : "")));
    return c;
  }
  async function get(g, k) {
    var p = api.hdGet(g.t, k.id); load(g);
    try { var r = await p; toast(r.stopped ? "Abgebrochen. Beim nächsten Mal geht es dort weiter." : "„" + r.name + "“ ist eingerichtet und eingeschaltet."); } catch (e) { toast(msg(e)); } await load(g);
  }
  // Fortschritt nur in der Zeile ändern, sonst verliert die Seite bei jedem Prozent den Fokus
  api.onHd(function (d) {
    var I = INFO[d.title]; if (!I || d.done) return; var old = I.busy; I.busy = { id: d.id, pct: d.pct, msg: d.msg };
    if (view !== "game" || !curGame || curGame.t !== d.title) return; var r = document.querySelector('.hdcard .modrow[data-busy]'); if (!r || !old || (old.pct === null) !== (d.pct === null)) return redraw(curGame);
    r.querySelector("small").textContent = d.msg + (d.pct === null ? "" : " " + d.pct + " %"); r.querySelector(".hdbar i").style.width = (d.pct === null ? 100 : d.pct) + "%";
  });

  drawGame = function (g) {
    orig(g); if (forD !== D || forT !== g.t) { forD = D; forT = g.t; load(g); }
    var grid = document.querySelector("#gvsec .lgrid"); if (!grid || D.cfg.custom[g.t] || EMUS.indexOf(g.emu) < 0) return;
    var I = INFO[g.t], st0 = grid.querySelector(".ctrlcard"), at = st0 ? st0.nextSibling : grid.firstChild; grid.insertBefore(grafCard(g), at); if (I) grid.insertBefore(hdCard(g, I), at);
  };
  if (view === "game" && curGame) drawGame(curGame);
})();
