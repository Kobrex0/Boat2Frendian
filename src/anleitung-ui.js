/* Karte „Anleitung“ auf der Spielseite und das Heft zum Blättern (pdf.js). Bedienung mit Maus, Tastatur und Controller */
(function () {
  var orig = drawGame, LIB = null, LAST = {}, err = function (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); };
  function lib() { return LIB || (LIB = import("./pdf/pdf.min.mjs").then(function (m) { m.GlobalWorkerOptions.workerSrc = new URL("pdf/pdf.worker.min.mjs", location.href).href; return m; }).catch(function (e) { LIB = null; throw e; })); }
  drawGame = function (g) {
    orig(g); var grid = document.querySelector("#gvsec .lgrid"); if (!grid) return;
    var c = card("book", "Anleitung"), row = el("div", "row"), hint = el("p", null, ""); c.classList.add("mancard"); c.dataset.tab = "help"; c.appendChild(hint); c.appendChild(row); grid.appendChild(c);
    function fill(L) {
      row.innerHTML = ""; (row._hint = function () { hint.textContent = !L.length ? "Für dieses Spiel gibt es keine von Nintendo. Du kannst eine eigene PDF hinzufügen." : L.some(function (x) { return !x.have; }) ? "Wird beim ersten Öffnen von Nintendo geladen." : "Zum Durchblättern."; })();
      L.forEach(function (x) { var b = btn("book", x.name, "sm", function () { open(g, x, b); }); b.dataset.k = "man-" + x.file; row.appendChild(b); });
      row.appendChild(btn("folder", "Eigene PDF", "sm", async function () { try { var n = await api.manualAdd(g.t); if (n) fill(n); } catch (e) { err(e); } }));
      row.appendChild(btn("folder", "Ordner öffnen", "sm", function () { api.dirOpen("manuals", g.t); }));
    }
    api.manualInfo(g.t).then(fill).catch(err);
  };
  async function open(g, x, b) {
    if (window.__vdlg || b.disabled) return; b.disabled = true; var tx = b.lastChild, old = tx.textContent; tx.textContent = x.have ? "Öffnet …" : "Wird geladen …";
    try { var data = await api.manualGet(g.t, x.file), m = await lib(); if (!x.have) { x.have = true; if (b.parentNode && b.parentNode._hint) b.parentNode._hint(); }
      var doc = await m.getDocument({ data: new Uint8Array(data), wasmUrl: new URL("pdf/wasm/", location.href).href, isEvalSupported: false }).promise;
      if (window.__vdlg || view !== "game" || curGame !== g) doc.loadingTask.destroy(); else book(g, x, doc);
    } catch (e) { err(e && e.name === "PasswordException" ? "Diese PDF ist mit einem Passwort geschützt." : e && /PDF|Format/.test(e.name || "") ? "„" + x.name + "“ ist keine lesbare PDF." : e); }
    b.disabled = false; tx.textContent = old;
  }
  function book(g, x, doc) {
    var bg = el("div", "zlvdlg manbg"), head = el("div", "manhead"), stage = el("div", "manstage"), foot = el("div", "manfoot"), key = g.t + "/" + x.file, n = Math.min(LAST[key] || 1, doc.numPages), zoom = 1, seq = 0, task = null, rt = 0, gone = false;
    bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Anleitung " + g.t); stage.tabIndex = -1;
    head.appendChild(el("b", null, g.t)); head.appendChild(el("span", null, x.name));
    var zu = btn("x", "Schließen", "sm", close), prev = btn("left", "Zurück", "sm", function () { go(-1); }), next = btn("right", "Weiter", "sm", function () { go(1); }), num = el("span", "mannum"), zb = btn("search", "Größer", "sm", big); head.appendChild(zu);
    foot.appendChild(prev); foot.appendChild(num); foot.appendChild(next); foot.appendChild(zb); bg.appendChild(head); bg.appendChild(stage); bg.appendChild(foot);
    async function draw(dir) {
      var my = ++seq; if (task) task.cancel(); LAST[key] = n; num.textContent = n + " / " + doc.numPages; prev.disabled = n < 2; next.disabled = n >= doc.numPages; zb.lastChild.textContent = zoom > 1 ? "Ganze Seite" : "Größer";
      try {
        var p = await doc.getPage(n); if (my !== seq || gone) return;
        var v = p.getViewport({ scale: 1 }), W = stage.clientWidth - 24, H = stage.clientHeight - 24, fit = Math.min(W / v.width, H / v.height), s = zoom > 1 ? Math.max(fit * 1.8, Math.min(W / v.width, fit * 3)) : fit, r = window.devicePixelRatio || 1;
        r = Math.min(r, 4096 / (Math.max(v.width, v.height) * s)); v = p.getViewport({ scale: s * r });
        var c = el("canvas", "manpage" + (dir ? dir > 0 ? " mnext" : " mprev" : "")); c.width = Math.round(v.width); c.height = Math.round(v.height); c.style.width = Math.round(v.width / r) + "px"; c.style.height = Math.round(v.height / r) + "px";
        task = p.render({ canvas: c, viewport: v }); await task.promise; if (my !== seq || gone) return;
        stage.innerHTML = ""; stage.appendChild(c); stage.classList.toggle("big", zoom > 1); stage.scrollTop = 0; stage.scrollLeft = 0;
      } catch (e) { if (my === seq && !gone && e.name !== "RenderingCancelledException") toast("Diese Seite lässt sich nicht anzeigen."); }
    }
    function go(d) { var m = Math.max(1, Math.min(doc.numPages, n + d)); if (m === n) return; n = m; draw(d); }
    function big() { zoom = zoom > 1 ? 1 : 2; draw(0); }
    function move(dx, dy) { stage.scrollBy({ left: dx * 90, top: dy * 90 }); }
    function resize() { clearTimeout(rt); rt = setTimeout(function () { draw(0); }, 120); }
    function close() { if (gone) return; gone = true; if (task) task.cancel(); document.removeEventListener("keydown", onKey, true); window.removeEventListener("resize", resize); bg.remove(); window.__vdlg = null; doc.loadingTask.destroy(); }
    function onKey(e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return; var k = e.key, hit = true;
      if (k === "Escape" || k === "Backspace") close(); else if (k === "ArrowRight" || k === "PageDown") go(1); else if (k === "ArrowLeft" || k === "PageUp") go(-1); else if (k === "Home") go(-n); else if (k === "End") go(doc.numPages);
      else if (k === "ArrowDown") move(0, 1); else if (k === "ArrowUp") move(0, -1); else if (k === "+" && zoom < 2 || k === "-" && zoom > 1) big(); else hit = false;
      if (hit) { e.preventDefault(); e.stopPropagation(); }
    }
    // Controller: links/rechts oder LB/RB blättern, A vergrößert, B schließt. Vergrößert verschiebt das Steuerkreuz die Seite, am Rand blättert es weiter
    function pad(a, rep) {
      if (a === "b") return false; if (a === "lb") go(-1); else if (a === "rb") go(1); else if (a === "a" || a === "x") big(); else if (a === "up") move(0, -1); else if (a === "down") move(0, 1);
      else if (a === "left" || a === "right") { var d = a === "left" ? -1 : 1, max = stage.scrollWidth - stage.clientWidth; if (zoom > 1 && (d < 0 ? stage.scrollLeft > 2 : stage.scrollLeft < max - 2)) move(d, 0); else if (!rep || zoom < 2) go(d); }
      return true;
    }
    stage.addEventListener("click", function (e) { var r = stage.getBoundingClientRect(); go(e.clientX < r.left + r.width / 2 ? -1 : 1); });
    stage.addEventListener("wheel", function (e) { if (zoom > 1 || !e.deltaY) return; e.preventDefault(); if (e.timeStamp - (stage._w || 0) > 250) { stage._w = e.timeStamp; go(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
    document.addEventListener("keydown", onKey, true); window.addEventListener("resize", resize);
    document.body.appendChild(bg); window.__vdlg = { close: close, pad: pad, scroller: stage }; stage.focus({ preventScroll: true }); draw(0);
    if (!st.manTip && padOn()) { st.manTip = 1; save(); toast("Links und rechts blättern, A vergrößert, B schließt."); }
  }
  if (view === "game" && curGame) drawGame(curGame);
})();
