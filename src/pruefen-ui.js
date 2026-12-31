/* Knopf „Alles prüfen“ neben „Spielen“: ein Fenster, das jeden Punkt nacheinander prüft und dabei richtet, was geht (Logik: pruefen.js). */
(function () {
  var STEPS = [["programm", "hdd", "Emulator"], ["datei", "folder", "Spieldatei"], ["controller", "sword", "Controller"], ["saves", "shield", "Spielstände"], ["verbindung", "external", "Verbindung"]];
  var WORD = { ok: "In Ordnung", fix: "Repariert", warn: "Hinweis", bad: "Problem" }, ICN = { ok: "check", fix: "sparkle", warn: "info", bad: "alert" };
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  // Antwortet ein Raum-Server? Nur Verbindung auf und wieder zu, es wird nichts gesendet.
  function ping(url) { return new Promise(function (ok) { var ws, t = setTimeout(function () { end(false); }, 7000); function end(v) { clearTimeout(t); ok(v); try { ws.close(); } catch (e) {} } try { ws = new WebSocket(url, ["mqtt"]); ws.onopen = function () { end(true); }; ws.onerror = function () { end(false); }; } catch (e) { end(false); } }); }
  async function extra(k) {
    if (k === "controller") return window.padNow ? padNow() : null;
    if (k === "verbindung") { var L = ZLRelay.servers(), r = await Promise.all(L.map(ping)); return [r.filter(Boolean).length, L.length]; }
  }
  window.checkAll = function (g) {
    if (document.querySelector(".zlvdlg")) return;
    var bg = el("div", "zlvdlg"), box = el("div", "zlvbox"), res = {}, busy = false, open = true, rows = {}; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Alles prüfen");
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
    function close() { open = false; document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
    function focus(b) { if (!b) return; if (document.documentElement.classList.contains("padnav") && window.padMark) padMark(b); else b.focus(); }
    box.appendChild(el("h2", null, "Alles prüfen")); var sub = el("p", "note", g.t); box.appendChild(sub);
    STEPS.forEach(function (s) { var r = el("div", "chkrow"), i = el("span", "chkic"), t = el("div", "chktx"); t.appendChild(el("b", null, s[2])); var n = el("small", null, "Wartet …"); n.setAttribute("aria-live", "polite"); t.appendChild(n); r.appendChild(i); r.appendChild(t); i.innerHTML = ic(s[1], "s14"); box.appendChild(r); rows[s[0]] = { r: r, i: i, n: n, s: s }; });
    var foot = el("div", "row"), again = btn("refresh", "Nochmal prüfen", "sm", function () { run(STEPS); }), go = btn("play", "Spielen", "sm go", function () { close(); play(g); }), end = btn("x", "Schließen", "sm", close), rep = btn("note", "Fehlerbericht", "sm", function () { var L = STEPS.filter(function (s) { return res[s[0]]; }).map(function (s) { return [s[2], WORD[res[s[0]].s] + ": " + res[s[0]].t]; }); close(); reportShow(g, L); });
    foot.style.cssText = "margin-top:14px;display:flex;flex-wrap:wrap;gap:8px"; [go, again, rep, end].forEach(function (b) { foot.appendChild(b); }); box.appendChild(foot);
    async function fixIt(a, k) {
      if (a.indexOf("abgleich:") === 0) { close(); return window.syncAsk && syncAsk(a.slice(9)); }
      if (a === "ordner") { close(); return toast("Den Ordner änderst du unter Einstellungen, Speicherorte."); }
      if (a === "nochmal") return run(STEPS.filter(function (s) { return s[0] === k; }));
      try {
        if (a === "programm") { var x = await api.pickCustom(g.t); if (!x) return; D.cfg.custom[g.t] = x; }
        if (a === "datei") { var i = g.slots.findIndex(function (_, n) { return !D.cfg.files[g.t + "#" + n] || gone(g.t + "#" + n); }), f = await api.pickFile(g.t + "#" + Math.max(0, i)); if (!f) return; }
      } catch (e) { return toast(msg(e)); }
      run(STEPS.filter(function (s) { return s[0] === k; }));
    }
    async function run(L) {
      if (busy) return; busy = true; again.disabled = true; go.disabled = true;
      L.forEach(function (s) { var R = rows[s[0]]; R.r.className = "chkrow"; R.n.textContent = "Wartet …"; R.i.innerHTML = ic(s[1], "s14"); var b = R.r.querySelector(".btn"); if (b) b.remove(); });
      for (var i = 0; i < L.length && open; i++) {
        var k = L[i][0], R = rows[k], r; R.r.classList.add("run"); R.n.textContent = k === "programm" && !emuReady(g) ? "Wird installiert, das kann etwas dauern …" : "Wird geprüft …";
        try { r = await api.checkStep(g.t, k, await extra(k)); } catch (e) { r = { s: "bad", t: msg(e) }; }
        res[k] = r; R.r.className = "chkrow " + r.s; R.i.innerHTML = ic(ICN[r.s], "s14"); R.n.textContent = WORD[r.s] + ": " + r.t;
        if (r.a) (function (a, k) { R.r.appendChild(btn(a === "nochmal" ? "refresh" : "pen", a === "nochmal" ? "Nochmal" : a === "datei" ? "Datei wählen" : a === "programm" ? "Programm wählen" : "Ansehen", "sm", function () { if (!busy) fixIt(a, k); })); })(r.a, k);
      }
      busy = false; try { D = await api.state(); D.cfg.play = D.cfg.play || {}; refreshTabs(); if (view === "game" && curGame === g) drawGame(g); } catch (e) {}
      if (!open) return; var S = STEPS.map(function (s) { return (res[s[0]] || {}).s; }), bad = S.filter(function (x) { return x === "bad"; }).length, fix = S.filter(function (x) { return x === "fix"; }).length;
      sub.textContent = g.t + ": " + (bad ? (bad === 1 ? "Ein Problem ist" : bad + " Probleme sind") + " noch offen." : "Du kannst loslegen." + (fix ? " " + (fix === 1 ? "Ein Punkt wurde" : fix + " Punkte wurden") + " repariert." : ""));
      again.disabled = false; go.disabled = !!bad || !!RUN[g.t]; focus(go.disabled ? box.querySelector(".chkrow .btn") || again : go);
    }
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); }); document.addEventListener("keydown", onKey, true);
    bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: close }; focus(end); run(STEPS);
  };
  var orig = drawGame;
  drawGame = function (g) {
    orig(g); var p = $("playBtn"); if (!p || $("checkBtn")) return;
    var b = btn("checks", "Alles prüfen", "", function () { checkAll(g); }); b.id = "checkBtn"; b.disabled = !!RUN[g.t]; b.title = "Prüft Spieldatei, Emulator, Controller, Spielstände und Verbindung und repariert, was geht"; (p.closest(".slotbtns") || p).insertAdjacentElement("afterend", b); // zwei Spiele auf einer Seite: hinter beide Startknöpfe
  };
})();
