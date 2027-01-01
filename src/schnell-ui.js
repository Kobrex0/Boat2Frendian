/* Schnellmenü: Der Home-Knopf im Spiel öffnet es über dem letzten Spielbild. Speicherstand, Screenshot, Karte, Quest-Helfer, Lautstärke, Bibliothek.
   Wann es auf- und zugeht, sagt konsole-ui.js (schnellAuf, schnellZu). Dazu die Karte: dieselben Karten und Orte wie im Item-Tracker, auch mit dem Controller. */
(function () {
  var M = null, VOL = {}, HAT = {}; // HAT: Titel -> { karte, quest }, was es für das Spiel gibt; M: { k: Spiel, zu() } das offene Menü
  function err(e) { toast(String(e && e.message || e).replace(/^.*Error: /, "")); }
  function fokus(b) { if (b) { padHold(); padMark(b); } }

  /* ---------- Menü ---------- */
  function menue(k, wo) {
    var g = ALL.find(function (x) { return x.t === k.title; }), bg = el("div", "zlvdlg smbg"), box = el("div", "smbox"), offen = true;
    bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Schnellmenü " + k.title);
    box.appendChild(el("h2", null, k.title)); box.appendChild(el("p", "note", k.online ? "Das Spiel läuft weiter, weil ihr online spielt." : "Das Spiel ist angehalten."));
    function punkt(icn, t, sub, fn, key) {
      var b = el("button", "zlvopt smopt"), x = el("span", "smtx"); b.type = "button"; b.innerHTML = ic(icn, "s18"); x.appendChild(el("b", null, t)); if (sub) x.appendChild(el("small", null, sub)); b.appendChild(x); b.dataset.k = key; b.onclick = function () { fn(b, x); }; box.appendChild(b); return b;
    }
    function weg() { if (!offen) return; offen = false; document.removeEventListener("keydown", taste, true); bg.remove(); if (window.__vdlg === D0) window.__vdlg = null; }
    function weiter() { api.konResume(k.pid); }
    // Quest-Helfer und Karte legen sich an die Stelle des Menüs, danach kommt es wieder
    function unter(key, f) { weg(); var los = Promise.resolve().then(f).catch(err); los.then(function () { (function warte() { if (!M || M.k !== k) return; if (window.__vdlg) return setTimeout(warte, 60); M.weg = menue(k, key); })(); }); }
    var erst = punkt("play", "Weiterspielen", "", weiter, "weiter");
    if (k.zustand) {
      punkt("download", "Speicherstand anlegen", "Merkt sich genau diese Stelle", function (b) { b.disabled = true; api.konZustand(k.pid, "save").catch(function (e) { b.disabled = false; err(e); }); }, "save");
      // Laden wirft weg, was seitdem passiert ist: erst beim zweiten Druck
      punkt("upload", "Speicherstand laden", "Zurück zur gemerkten Stelle", function (b, x) { if (!b._ja) { b._ja = 1; b.classList.add("smja"); x.innerHTML = ""; x.appendChild(el("b", null, "Wirklich laden?")); x.appendChild(el("small", null, "Alles seit dem Speicherstand geht verloren")); return; } b.disabled = true; api.konZustand(k.pid, "load").catch(function (e) { b.disabled = false; err(e); }); }, "load");
    }
    var fb = punkt("image", "Screenshot", "Kommt in die Hyrule-Chronik", function (b, x) { b.disabled = true; api.konFoto(k.pid).then(function () { x.lastChild.textContent = "Gespeichert"; fokus(erst); }).catch(function (e) { b.disabled = false; err(e); }); }, "foto"); if (!window.schnellBild(k.title)) fb.classList.add("hide");
    if (k.original && g) {
      var kb = punkt("map", "Karte", "Wo noch etwas liegt", function () { unter("karte", function () { return karte(k); }); }, "karte"), qb = punkt("bulb", "Quest-Helfer", "Tipps in Stufen", function () { unter("quest", function () { return api.questInfo(g.t, g.emu).then(function (I) { var n = TRACKER.name(g.t, k.slot); return window.questOeffnen(g, I.namen.indexOf(n) >= 0 ? n : I.namen[0]); }); }); }, "quest");
      var hat = HAT[k.title] = HAT[k.title] || {}, zeige = function () { kb.classList.toggle("hide", !hat.karte); qb.classList.toggle("hide", !hat.quest); }; zeige(); // erst zeigen, wenn es sie für dieses Spiel gibt
      api.trackerInfo(g.t, g.emu).then(function (I) { hat.karte = !!(I && I.karte); zeige(); }).catch(function () {}); api.questInfo(g.t, g.emu).then(function (I) { hat.quest = !!(I && I.namen.length); zeige(); }).catch(function () {});
    }
    var vr = el("label", "smvol hide"), v = el("input"), vt = el("span", "smvz"), vz = 0; vr.innerHTML = ic("vol", "s18"); v.type = "range"; v.min = 0; v.max = 100; v.step = 5; v.setAttribute("aria-label", "Lautstärke des Spiels"); v.dataset.k = "vol"; vr.appendChild(v); vr.appendChild(vt); box.appendChild(vr);
    function vol(n) { if (n < 0) return; VOL[k.title] = n; v.value = n; vt.textContent = n + " %"; vr.classList.remove("hide"); }
    v.oninput = function () { vt.textContent = v.value + " %"; clearTimeout(vz); vz = setTimeout(function () { VOL[k.title] = +v.value; api.konVol(k.pid, +v.value); }, 80); };
    if (VOL[k.title] !== undefined) vol(VOL[k.title]); api.konVol(k.pid).then(vol).catch(function () {});
    var fuss = el("div", "row smfuss"); fuss.appendChild(btn("left", "Zur Bibliothek", "sm", function () { api.konLib(k.pid); })); fuss.appendChild(btn("x", "Spiel schließen", "sm", function () { api.konLib(k.pid).then(function () { api.konClose(k.pid); }); })); box.appendChild(fuss);
    function taste(e) {
      var d = { ArrowUp: "up", ArrowDown: "down" }[e.key]; if (e.target === v && /^Arrow(Left|Right)$/.test(e.key)) return;
      if (e.key === "Escape") weiter(); else if (d) moveFocus(d); else return; e.preventDefault(); e.stopPropagation();
    }
    document.addEventListener("keydown", taste, true); bg.appendChild(box); document.body.appendChild(bg);
    // Regler: links und rechts ändern sofort, ohne vorher A zu drücken
    var D0 = window.__vdlg = { close: weiter, scroller: box, pad: function (a) { if (padCur !== v || a !== "left" && a !== "right") return false; v.value = +v.value + (a === "right" ? 5 : -5); v.oninput(); return true; } };
    fokus(wo && box.querySelector('[data-k="' + wo + '"]:not(.hide)') || erst); return weg;
  }
  window.schnellAuf = function (k) { if (M && M.k.pid === k.pid) return; window.schnellZu(); if (window.__vdlg) window.__vdlg.close(null); M = { k: k }; M.weg = menue(k); };
  window.schnellZu = function () { var m = M; if (!m) return; M = null; m.weg(); for (var i = 0; i < 12 && window.__vdlg; i++) window.__vdlg.close(null); }; // auch, was darüber offen ist

  /* ---------- Karte ---------- */
  var ZULETZT = {}, FARBE = { frei: "#37c26a", zu: "#d9534f", weg: "#8a8f94", offen: "#e2b23a" };
  async function karte(k) {
    var X = await api.trackerKarte(k.title, false); if (X.laden) { toast("Die Karte wird geladen …"); X = await api.trackerKarte(k.title, true); }
    if (!M || M.k !== k) return; if (X.keine || !X.reiter.length) return toast("Für dieses Spiel gibt es keine Karte."); zeig(k, X);
  }
  function zeig(k, X) {
    var hierNr = X.hier ? X.reiter.findIndex(function (r) { return r.name === X.hier.karte; }) : -1, nr = hierNr >= 0 ? hierNr : Math.min(ZULETZT[k.title] || 0, X.reiter.length - 1), zoom = 1, cx = .5, cy = .5, fertig = false; // cx, cy: Bildmitte als Anteil der Karte
    var bg = el("div", "zlvdlg manbg smkarte"), head = el("div", "manhead"), stage = el("div", "smkbild"), cv = el("canvas"), foot = el("div", "manfoot"), im = null, wahl = el("select"), info = el("span", "smkinfo");
    bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Karte " + k.title); info.setAttribute("role", "status");
    X.reiter.forEach(function (r, i) { var o = el("option", null, r.t); o.value = i; wahl.appendChild(o); }); wahl.setAttribute("aria-label", "Karte wählen"); wahl.onchange = function () { lade(+wahl.value); };
    head.appendChild(el("b", null, k.title)); if (X.reiter.length > 1) head.appendChild(wahl); head.appendChild(btn("x", "Schließen", "sm", zu)); foot.appendChild(info);
    foot.appendChild(el("span", "smkleg", (X.da ? "Grün: jetzt erreichbar, rot: noch nicht, grau: erledigt. " : "Gelb: hier liegt etwas. Was du schon hast, ist nicht bekannt. ") + (X.reiter.length > 1 ? "LB/RB: andere Karte. " : "") + "A: größer"));
    stage.appendChild(cv); bg.appendChild(head); bg.appendChild(stage); bg.appendChild(foot);
    function mass() { var W = stage.clientWidth, H = stage.clientHeight, f = Math.min(W / im.naturalWidth, H / im.naturalHeight), s = f * zoom, w = im.naturalWidth * s, h = im.naturalHeight * s;
      if (w <= W) cx = .5; else cx = Math.min(1 - W / 2 / w, Math.max(W / 2 / w, cx)); if (h <= H) cy = .5; else cy = Math.min(1 - H / 2 / h, Math.max(H / 2 / h, cy)); return { W: W, H: H, s: s, x: W / 2 - cx * w, y: H / 2 - cy * h }; }
    function male(mx, my) {
      if (!im || fertig) return; var R = X.reiter[nr], r = window.devicePixelRatio || 1, m = mass(), c = cv.getContext("2d"); cv.width = Math.round(m.W * r); cv.height = Math.round(m.H * r); c.setTransform(r, 0, 0, r, 0, 0);
      c.imageSmoothingEnabled = m.s < 2; c.drawImage(im, m.x, m.y, im.naturalWidth * m.s, im.naturalHeight * m.s);
      var q = Math.max(4, Math.min(13, R.pin * m.s / 2)), nah = null, nd = 1e9, zx = mx === undefined ? m.W / 2 : mx, zy = my === undefined ? m.H / 2 : my, zeigen = mx !== undefined || zoom > 1;
      // erledigte zuerst, damit offene Orte darüber liegen
      R.orte.slice().sort(function (a, b) { return (a[3] === "weg" ? 0 : 1) - (b[3] === "weg" ? 0 : 1); }).forEach(function (o) {
        var x = m.x + o[0] * m.s, y = m.y + o[1] * m.s; if (x < -20 || y < -20 || x > m.W + 20 || y > m.H + 20) return; c.globalAlpha = o[3] === "weg" ? .55 : 1; c.fillStyle = FARBE[o[3]]; c.strokeStyle = "#101614"; c.lineWidth = 1.5; c.beginPath(); c.rect(x - q, y - q, 2 * q, 2 * q); c.fill(); c.stroke();
        var d = Math.hypot(x - zx, y - zy); if (d < nd) { nd = d; nah = { o: o, x: x, y: y }; } }); c.globalAlpha = 1;
      if (X.hier && X.hier.karte === R.name && X.hier.x !== null) { var hx = m.x + X.hier.x * m.s, hy = m.y + X.hier.y * m.s; c.fillStyle = "#3d8bff"; c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.arc(hx, hy, q + 3, 0, 7); c.fill(); c.stroke(); }
      if (zeigen && nah && nd < 90) { c.strokeStyle = "#fff"; c.lineWidth = 2.5; c.strokeRect(nah.x - q - 3, nah.y - q - 3, 2 * q + 6, 2 * q + 6); info.textContent = nah.o[2] + (nah.o[4] > 1 ? " (" + nah.o[4] + ")" : nah.o[3] === "weg" ? " (erledigt)" : ""); }
      else { var n = R.orte.filter(function (o) { return o[3] !== "weg"; }).length; info.textContent = R.t + (X.da ? ": " + n + " von " + R.orte.length + " Stellen offen" : ""); }
    }
    function lade(i) {
      nr = (i + X.reiter.length) % X.reiter.length; ZULETZT[k.title] = nr; wahl.value = nr; zoom = 1; cx = cy = .5; im = null; var b = new Image(), my = nr; if (X.hier && X.hier.x !== null && X.hier.karte === X.reiter[nr].name) b._hier = X.hier;
      b.onload = function () { if (fertig || my !== nr) return; im = b; male(); }; b.onerror = function () { if (my === nr && !fertig) info.textContent = "Das Kartenbild lässt sich nicht anzeigen."; }; b.src = X.reiter[nr].bild;
    }
    function gross(d) { if (!im) return; var z = zoom; zoom = d ? Math.max(1, Math.min(8, zoom * d)) : zoom > 1 ? 1 : 3; if (z === 1 && zoom > 1 && im._hier) { cx = im._hier.x / im.naturalWidth; cy = im._hier.y / im.naturalHeight; } male(); }
    function schieb(dx, dy) { if (!im) return; var m = mass(); cx += dx / (im.naturalWidth * m.s); cy += dy / (im.naturalHeight * m.s); male(); }
    function zu() { if (fertig) return; fertig = true; document.removeEventListener("keydown", taste, true); window.removeEventListener("resize", neu); bg.remove(); window.__vdlg = null; }
    function neu() { male(); }
    function taste(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.target === wahl && e.key !== "Escape") return; var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === "Escape" || e.key === "Backspace") zu(); else if (d) schieb(d[0] * 80, d[1] * 80); else if (e.key === "+") gross(1.5); else if (e.key === "-") gross(1 / 1.5); else if (e.key === "PageDown") lade(nr + 1); else if (e.key === "PageUp") lade(nr - 1); else return; e.preventDefault(); e.stopPropagation();
    }
    function pad(a) { var d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a]; if (a === "b") return false; if (d) schieb(d[0] * 60, d[1] * 60); else if (a === "lb") lade(nr - 1); else if (a === "rb") lade(nr + 1); else if (a === "a") gross(); else if (a === "x") gross(zoom >= 8 ? 1 / 8 : 1.5); return true; }
    var zug = null; cv.addEventListener("pointerdown", function (e) { zug = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener("pointerup", function () { zug = null; });
    cv.addEventListener("pointermove", function (e) { if (zug) { schieb(zug[0] - e.clientX, zug[1] - e.clientY); zug = [e.clientX, e.clientY]; } else { var r = cv.getBoundingClientRect(); male(e.clientX - r.left, e.clientY - r.top); } });
    cv.addEventListener("wheel", function (e) { e.preventDefault(); if (!im) return; var r = cv.getBoundingClientRect(), m = mass(), px = (e.clientX - r.left - m.x) / m.s, py = (e.clientY - r.top - m.y) / m.s; zoom = Math.max(1, Math.min(8, zoom * (e.deltaY < 0 ? 1.25 : .8))); var s = mass().s; cx = (px + (m.W / 2 - (e.clientX - r.left)) / s) / im.naturalWidth; cy = (py + (m.H / 2 - (e.clientY - r.top)) / s) / im.naturalHeight; male(); }, { passive: false }); // zum Mauszeiger hin
    document.addEventListener("keydown", taste, true); window.addEventListener("resize", neu); document.body.appendChild(bg); window.__vdlg = { close: zu, pad: pad, scroller: stage }; lade(nr);
  }
})();
