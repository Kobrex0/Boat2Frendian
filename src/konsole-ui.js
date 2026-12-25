/* Konsolen-Modus: Übergang beim Starten und Zurückkehren, „Weiterspielen“ und „Schließen“ neben dem Spielknopf, Leiste für laufende Spiele.
   Der Ablauf liegt in konsole.js, die Fensterarbeit im Helfer. Wird nach allen anderen Oberflächen-Dateien geladen. */
(function () {
  var KS = {}, OV = null, late = 0; // KS: Titel -> laufendes Spiel
  function game(t) { return ALL.find(function (g) { return g.t === t; }); }
  function calm() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }

  /* ---------- Übergang ---------- */
  // Das Bild wächst vom Spiel in der Bibliothek auf das ganze Fenster und schrumpft beim Zurückkehren wieder dorthin
  function spot(t) {
    var e = view === "game" && curGame && curGame.t === t ? document.querySelector("#gvsec .hero") : view === "lib" ? [].find.call(document.querySelectorAll(".gcard"), function (c) { return c.dataset.t === t; }) : null;
    var r = e && e.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight ? r : { left: innerWidth * .35, top: innerHeight * .35, width: innerWidth * .3, height: innerHeight * .3 };
  }
  function clip(r) { return "inset(" + [r.top, innerWidth - r.left - r.width, innerHeight - r.top - r.height, r.left].map(function (v) { return Math.max(0, v) + "px"; }).join(" ") + " round 10px)"; }
  function open(t) {
    if (OV && OV.dataset.t === t) return; if (OV) OV.remove(); window.__kons = true;
    var g = game(t), c = g && cover(g); OV = el("div", "kons"); OV.dataset.t = t;
    if (c) { var im = el("img"); im.src = c; im.alt = ""; OV.appendChild(im); }
    var b = el("div", "konsb"); b.appendChild(el("b", null, t)); b.appendChild(el("span", "konsd")); b.setAttribute("role", "status"); OV.appendChild(b);
    var z = btn("left", "Zur Bibliothek", "sm konsz hide", function () { back(t); }); OV.appendChild(z);
    document.body.appendChild(OV); var me = OV;
    if (!calm()) me.animate([{ clipPath: clip(spot(t)), opacity: .4 }, { clipPath: "inset(0px round 0px)", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    clearTimeout(late); late = setTimeout(function () { if (OV === me) z.classList.remove("hide"); }, 6000); // nur zu sehen, wenn das Spielfenster nicht kommt
  }
  // Kommt das Spielfenster nicht, führt B am Controller zurück
  window.konsBack = function () { if (OV && !OV.querySelector(".konsz").classList.contains("hide")) back(OV.dataset.t); };
  function shut() {
    clearTimeout(late); window.__kons = false; if (!OV) return; var me = OV, t = me.dataset.t; OV = null; me.classList.add("konsweg");
    if (calm()) return me.remove();
    me.animate([{ clipPath: "inset(0px round 0px)", opacity: 1 }, { clipPath: clip(spot(t)), opacity: 0 }], { duration: 300, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).onfinish = function () { me.remove(); };
    setTimeout(function () { me.remove(); }, 600);
  }
  function back(t) { var k = KS[t]; if (k && k.state === "play") api.konHome(k.pid); shut(); }
  // Solange das Spiel zu sehen ist, soll die Seite dahinter nichts von Tastatur und Controller mitbekommen
  document.addEventListener("keydown", function (e) { if (!window.__kons) return; if (e.key === "Escape" && OV) back(OV.dataset.t); if (OV && OV.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation(); }, true);

  /* ---------- Knöpfe ---------- */
  function resume(k) { if (k.state !== "closing") api.konResume(k.pid); }
  function close(k) { api.konClose(k.pid, k.state === "stuck"); }
  function closeTxt(k) { return k.state === "closing" ? "Schließt …" : k.state === "stuck" ? "Sofort beenden" : "Schließen"; }
  function buttons(k, sm) {
    var a = btn("play", k.embed ? "Weiterspielen" : "Zum Spiel", (sm ? "sm " : "") + "go konsgo", function () { resume(k); }), b = btn("x", closeTxt(k), (sm ? "sm " : "") + "konsx", function () { close(k); });
    a.disabled = b.disabled = k.state === "closing"; if (k.state === "start") a.disabled = true; return [a, b];
  }
  var draw0 = drawGame;
  drawGame = function (g) {
    draw0(g); var k = KS[g.t], act = document.querySelector("#gvsec .hact"), pb = $("playBtn"); if (!k || !act || !pb) return;
    pb.classList.add("hide"); [].forEach.call(act.querySelectorAll(".slotbtns"), function (x) { x.classList.add("hide"); });
    buttons(k).reverse().forEach(function (b) { act.insertBefore(b, act.firstChild); });
  };
  // Auf den anderen Seiten (Bibliothek, Online-Räume, Multiworld) steht das laufende Spiel in einer Leiste unten
  function bar() {
    var b = $("konsbar"), L = Object.keys(KS).map(function (t) { return KS[t]; }).filter(function (k) { return !(view === "game" && curGame && curGame.t === k.title); });
    if (!L.length) { if (b) b.remove(); return; }
    if (!b) { b = el("div"); b.id = "konsbar"; document.querySelector("main").appendChild(b); } b.innerHTML = "";
    L.forEach(function (k) {
      var r = el("div", "konsr"), tx = el("div", "konst"); tx.appendChild(el("b", null, k.title));
      tx.appendChild(el("small", null, k.state === "home" ? (k.online ? "Läuft weiter" : "Angehalten") : k.state === "closing" ? "Wird geschlossen" : k.state === "stuck" ? "Reagiert nicht" : k.state === "ask" ? "Fragt noch etwas" : "Läuft")); r.appendChild(tx);
      buttons(k, true).forEach(function (x) { r.appendChild(x); }); b.appendChild(r);
    });
  }
  var show0 = show; show = function (v, g, o) { show0(v, g, o); bar(); };
  // Vom Druck auf „Spielen“ bis zum Start vergehen je nach Spiel ein paar Sekunden. Ein zweiter Druck darf dann nicht noch einmal starten.
  var busy = {}, play0 = play;
  play = async function (g) {
    var k = KS[g.t]; if (k) return resume(k); if (busy[g.t]) return toast(g.t + " wird gerade vorbereitet …");
    busy[g.t] = 1; try { return await play0.apply(this, arguments); } finally { delete busy[g.t]; }
  };
  // Controller: nach dem Zurückkehren steht die Markierung wieder dort, wo das Spiel gestartet wurde
  function mark(t) {
    padHold(); if (!padCur && !padSeen()) return; var e = view === "game" ? document.querySelector("#gvsec .konsgo") : view === "lib" ? [].find.call(document.querySelectorAll(".gcard"), function (c) { return c.dataset.t === t; }) : document.querySelector("#konsbar .konsgo"); if (e) padMark(e);
  }
  function redraw(t) { var y = window.scrollY; if (view === "game" && curGame && curGame.t === t) { drawGame(curGame); window.scrollTo(0, y); } bar(); }
  api.onKonsole(function (d) {
    var t = d.title, old = KS[t];
    if (d.state === "gone") { if (!old || old.pid === d.pid) delete KS[t]; } else KS[t] = d;
    redraw(t);
    if (d.embed && (d.state === "start" || d.state === "back" || d.state === "play")) open(t);
    else if (OV && OV.dataset.t === t) { if (d.state === "home") mark(t); shut(); }
    if (d.state === "ask") toast(t + ": Im Spiel ist noch eine Frage offen.");
    if (d.state === "stuck") toast(t + " reagiert nicht. „Sofort beenden“ schließt es ohne zu speichern.");
    if (d.state === "home" && !st.konsTip) { st.konsTip = 1; save(); toast(d.online ? "Das Spiel läuft weiter, weil ihr online spielt." : "Das Spiel ist angehalten. Home-Knopf oder Strg+Pos1 führt zurück."); }
  });
  api.konList().then(function (L) { L.forEach(function (d) { KS[d.title] = d; }); bar(); });

  /* ---------- Einstellung ---------- */
  (function () {
    var cb = $("konsOn"); if (!cb) return; api.konSet().then(function (v) { cb.checked = v; });
    cb.onchange = function () { api.konSet(cb.checked).then(function (v) { cb.checked = v; }); };
  })();
})();
