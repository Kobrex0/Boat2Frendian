/* Item-Tracker auf der Spielseite: Schalter „startet mit dem Spiel“, nur den Tracker öffnen. Zeichnet außerdem die Bilder für das PopTracker-Paket. */
(function () {
  var INFO = {}, BUSY = {}, PROG = {}, seq = 0;
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  async function load(g) { var n = ++seq, i = null; try { i = await api.trackerInfo(g.t, g.emu); } catch (e) { console.error(e); } INFO[g.t] = i; if (n === seq && view === "game" && curGame === g) drawGame(g); }

  var orig = drawGame, forD = null, forT = null;
  drawGame = function (g) {
    orig(g);
    if (forD !== D || forT !== g.t) { forD = D; forT = g.t; load(g); }
    var I = INFO[g.t], grid = document.querySelector("#gvsec .lgrid"), m = st.rmode && st.rmode[g.t]; if (!I || !grid) return;
    if (m === "rando" || m === "ap") return; // dort sind die Items vertauscht, dafür gibt es eigene Tracker
    grid.insertBefore(trackCard(g, I), m === "mods" ? grid.children[1] || null : grid.firstChild);
  };
  window.namenWahl = function (neu, sprache) {
    var w = el("div", "namenwahl"), v = D.cfg.namen || "", sg = el("div", "seg catseg"); w.appendChild(el("p", null, "Namen von Orten und Items"));
    [["", "Wie im Spiel" + (v || !sprache ? "" : " (" + (LANGN[sprache] || sprache) + ")")], ["de", "Deutsch"], ["en", "English"]].forEach(function (x) {
      var b = el("button", "segb" + (x[0] === v ? " on" : ""), x[1]); b.type = "button";
      b.onclick = async function () { try { await api.namesSet(x[0]); if (x[0]) D.cfg.namen = x[0]; else delete D.cfg.namen; window.dispatchEvent(new Event("namen")); } catch (e) { toast(msg(e)); } neu(); }; sg.appendChild(b); });
    w.appendChild(sg); return w;
  };
  function trackCard(g, I) {
    var c = card("checks", "Item-Tracker"), busy = !!BUSY[g.t]; c.classList.add("trackcard", "rcard"); c.dataset.tab = "help";
    c.appendChild(el("p", null, "PopTracker zeigt dir, welche Items du jetzt holen kannst, wo sie sind und wofür du sie brauchst. Ein weiterer Reiter zeigt alle Items."));
    if (I.karte) c.appendChild(el("p", null, "Im Reiter „Karte“ siehst du, wo noch etwas liegt: grün ist jetzt erreichbar, rot noch nicht, grau ist erledigt. Ein Klick auf einen Pin hakt auch das passende Item ab."));
    if (I.karte && !I.quelle) c.appendChild(el("p", "note", "Für dieses Spiel gibt es keine offene Karte im Internet, deshalb ist sie eine selbst gezeichnete Übersicht."));
    if (I.karte && I.quelle) { var q = el("p", "note", I.quelle.text || "Karten: " + I.quelle.gh + " auf GitHub"); c.appendChild(q); }
    var l = el("label", "modown"), cb = el("input"); cb.type = "checkbox"; cb.checked = I.on; cb.disabled = busy; cb.onchange = function () { toggle(g, cb.checked); };
    l.appendChild(cb); l.appendChild(el("span", null, "Startet zusammen mit dem Spiel")); c.appendChild(l);
    c.appendChild(el("p", "note", I.how === "save" ? "Was du hast, liest der Launcher aus deinem Spielstand. Der Tracker ist also auf dem Stand vom letzten Speichern im Spiel. Was er nicht erkennt, klickst du an."
      : I.how === "live" ? "Was du hast, liest der Launcher laufend aus dem Spiel. Was er nicht erkennt, klickst du an." : "Bei diesem Spiel hakst du selbst ab: Klick im Tracker auf ein Item, sobald du es hast."));
    // In welcher Sprache Orte und Items heißen (gilt für Tracker, Randomizer und Multiworld)
    c.appendChild(namenWahl(function () { load(g); }, I.sprache));
    var pb = el("div", "eprog"), pi = el("i"), pm = el("div", "emsg"), P = PROG[g.t] = PROG[g.t] || {}; pb.appendChild(pi); c.appendChild(pb); c.appendChild(pm); P.pb = pb; P.pi = pi; P.pm = pm; paint(P);
    var r = el("div", "row");
    g.slots.forEach(function (s, i) { var b = btn("grid", g.slots.length > 1 ? "Tracker für " + s.l : "Nur Tracker öffnen", "sm", function () { open(g, i); }); b.disabled = busy; r.appendChild(b); });
    c.appendChild(r); return c;
  }
  function paint(P) { if (!P.pm) return; P.pm.textContent = P.text || ""; P.pm.style.display = P.text ? "" : "none"; P.pb.style.display = P.pct != null ? "" : "none"; if (P.pct != null) P.pi.style.width = P.pct + "%"; }
  function say(t, text, pct) { var P = PROG[t] = PROG[t] || {}; P.text = text; P.pct = pct; paint(P); }
  api.onAp(function (d) { if (/^tracker#/.test(d.key)) say(d.key.slice(8), d.msg, d.pct); });
  // PopTracker wird erst geladen, wenn man den Tracker zum ersten Mal will
  async function work(g, fn) {
    if (BUSY[g.t]) return; BUSY[g.t] = 1; drawGame(g);
    var hinweis = "";
    try { if (!INFO[g.t].pop || INFO[g.t].fehlt) { say(g.t, INFO[g.t].pop ? "Symbole und Karten werden geladen …" : "PopTracker wird geladen …", null); hinweis = await api.trackerInstall(g.t) || ""; } await fn(); say(g.t, hinweis, null); }
    catch (e) { say(g.t, "Fehler: " + msg(e), null); toast(msg(e)); }
    delete BUSY[g.t]; await load(g);
  }
  function toggle(g, on) {
    INFO[g.t].on = on;
    if (!on) return api.trackerSet(g.t, false).catch(function (e) { toast(msg(e)); });
    return work(g, async function () { await api.trackerSet(g.t, true); });
  }
  function open(g, slot) { return work(g, async function () { await api.trackerOpen(g.t, slot); toast("Der Item-Tracker startet."); }); }

  // ---------- Bilder für das Paket ----------
  var FONT = '"Segoe UI", "Noto Sans", sans-serif', GOLD = "#e2b23a";
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function png(c) { return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(ok); }, "image/png"); }); }
  function loadSvg(name, size) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error("Symbol " + name)); }; i.src = "data:image/svg+xml;utf8," + encodeURIComponent(TRACKERICONS.svg(name, size)); }); }
  function box(x, w, h, fill, line, lw) { x.beginPath(); x.roundRect(lw / 2, lw / 2, w - lw, h - lw, 7); x.fillStyle = fill; x.fill(); if (line) { x.strokeStyle = line; x.lineWidth = lw; x.stroke(); } }
  // Text in höchstens n Zeilen, der Rest wird mit … gekürzt
  function lines(x, text, w, n) {
    var out = [], cur = "", words = text.split(" ");
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + " " + words[i] : words[i];
      if (x.measureText(t).width <= w || !cur) { cur = t; continue; }
      if (out.length === n - 1) { cur = t; while (cur && x.measureText(cur + " …").width > w) cur = cur.slice(0, -1); out.push(cur.trimEnd() + " …"); return out; }
      out.push(cur); cur = words[i];
    }
    if (x.measureText(cur).width > w) { while (cur && x.measureText(cur + "…").width > w) cur = cur.slice(0, -1); cur += "…"; }
    out.push(cur); return out;
  }
  // so viele ganze Namen wie passen, der Rest als Zahl
  function fitList(x, head, L, w) {
    for (var n = L.length; n > 1; n--) { var t = head + L.slice(0, n).join(", ") + (n < L.length ? " +" + (L.length - n) : ""); if (x.measureText(t).width <= w) return t; }
    return lines(x, head + L[0], w - (L.length > 1 ? 24 : 0), 1)[0] + (L.length > 1 ? " +" + (L.length - 1) : "");
  }
  function cardPng(G, it, n, img, W, H) {
    var c = canvas(W, H), x = c.getContext("2d"), big = it.count && it.max > 9, tx = 54, w = W - tx - 6;
    box(x, W, H, "#20312c", big ? "#48645b" : "#8a7331", 1); x.imageSmoothingQuality = "high"; x.drawImage(img, 8, (H - 40) / 2, 40, 40); x.textBaseline = "alphabetic";
    x.font = "600 14px " + FONT; x.fillStyle = "#fff"; x.fillText(lines(x, TRACKER.nameFor(it, n), w, 1)[0], tx, 16);
    var use = TRACKER.usedFor(G, it, n), y = 30; x.font = "11px " + FONT; x.fillStyle = "#c9d6d0";
    lines(x, ZLSprache.t("Wo: " + TRACKER.whereFor(it, n)), w, use.length ? 2 : 3).forEach(function (t) { x.fillText(t, tx, y); y += 13; });
    if (use.length) { x.fillStyle = "#f0cd6a"; x.fillText(fitList(x, ZLSprache.t("Nötig für: "), use, w - (it.count ? 58 : 0)), tx, H - 7); }
    return png(c);
  }
  function iconPng(img, look, S) {
    var c = canvas(S, S), x = c.getContext("2d"); box(x, S, S, look === "n" ? "#1a2220" : look === "j" ? "#3a3218" : "#24493c", look === "j" ? GOLD : null, look === "j" ? 2 : 0);
    if (look === "n") { x.filter = "grayscale(.6) brightness(.8)"; x.globalAlpha = .7; }
    x.imageSmoothingQuality = "high"; x.drawImage(img, 4, 4, S - 8, S - 8); return png(c);
  }
  function bar(W, H, text, fill, col, right) { var c = canvas(W, H), x = c.getContext("2d"); box(x, W, H, fill, null, 0); x.font = "600 13px " + FONT; x.fillStyle = col; x.textBaseline = "middle"; x.fillText(lines(x, text, W - 20 - (right || 0), 1)[0], 10, H / 2 + 1); return png(c); }
  // Hintergrund der Karte: entweder Kacheln zusammensetzen oder eine schematische Übersicht zeichnen. Die Pins setzt PopTracker darauf.
  var LAND = { wasser: "#1f4a63", wiese: "#3f6b3a", wald: "#2b5138", berg: "#6b4a33", wueste: "#8a7340", schnee: "#7f96a3", wolke: "#5d6a8c", sumpf: "#4a5638", feld: "#33463f", dunkel: "#2a2436" };
  async function kartePng(b, out) {
    var W = b.w || b.schema.w, H = b.h || b.schema.h, c = canvas(W, H), x = c.getContext("2d");
    // unter jedem Pin sein Name, mit dunklem Rand, damit man ihn auf jedem Untergrund lesen kann
    var beschriften = function (L) {
      x.font = "600 14px " + FONT; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round"; x.lineWidth = 4; x.strokeStyle = "rgba(0,0,0,.85)"; x.fillStyle = "#fff";
      L.forEach(function (o) { lines(x, o[0], 150, 2).forEach(function (t, i) { var hw = x.measureText(t).width / 2 + 6, tx = Math.max(hw, Math.min(W - hw, o[1])), ty = o[2] + 34 + i * 16; if (o[2] > H - 60) ty = o[2] - 22 - i * 16; x.strokeText(t, tx, ty); x.fillText(t, tx, ty); }); });
    };
    if (b.felder) { // Kartenbilder aus dem Spiel: je Feld ein Bild, ausfüllend zugeschnitten
      x.fillStyle = LAND[b.grund]; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high";
      for (var k = 0; k < b.felder.length; k++) {
        var F = b.felder[k], m = await createImageBitmap(new Blob([b.kacheln[k]], { type: "image/png" })), a = F[5] || [0, 0, 1, 1], aw = a[2] * m.width, ah = a[3] * m.height, z = Math.max(F[2] / aw, F[3] / ah), sw = F[2] / z, sh = F[3] / z;
        x.save(); x.beginPath(); if (F[4]) x.roundRect(F[0], F[1], F[2], F[3], 26); else x.rect(F[0], F[1], F[2], F[3]); x.clip(); x.imageSmoothingEnabled = z < 2.5;
        x.drawImage(m, a[0] * m.width + (aw - sw) / 2, a[1] * m.height + (ah - sh) / 2, sw, sh, F[0], F[1], F[2], F[3]); m.close();
        if (F[4]) { x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(F[0], F[1], F[2], F[3]); } x.restore();
        if (F[4]) { x.font = "700 19px " + FONT; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.lineJoin = "round"; x.lineWidth = 5; x.strokeStyle = "rgba(0,0,0,.8)"; x.strokeText(F[4], F[0] + 16, F[1] + 28); x.fillStyle = "#fff"; x.fillText(F[4], F[0] + 16, F[1] + 28); }
      }
      beschriften(b.namen); return png(c);
    }
    if (b.kacheln) {
      var s = W / b.n; for (var i = 0; i < b.kacheln.length; i++) { var im = await createImageBitmap(new Blob([b.kacheln[i]], { type: "image/jpeg" })); x.drawImage(im, (i % b.n) * s, Math.floor(i / b.n) * s, s, s); im.close(); }
      // zusätzliche Karten: Ausschnitte in voller Schärfe, je b.teilgross Punkte breit
      for (var t = 0; t < (b.teile || []).length; t++) {
        var T = b.teile[t], g = b.teilgross, tc = canvas(g, g), tx = tc.getContext("2d"), ks = g * b.je / b.n; tx.imageSmoothingQuality = "high";
        for (var q = 0; q < b.kacheln.length; q++) { var kx = (q % b.n) * ks - T[1] * g, ky = Math.floor(q / b.n) * ks - T[2] * g; if (kx >= g || ky >= g || kx + ks <= 0 || ky + ks <= 0) continue; var ki = await createImageBitmap(new Blob([b.kacheln[q]], { type: "image/jpeg" })); tx.drawImage(ki, kx, ky, ks, ks); ki.close(); }
        out["karte_" + T[0]] = await png(tc);
      }
      return png(c);
    }
    var K = b.schema; x.fillStyle = LAND[K.grund]; x.fillRect(0, 0, W, H); x.lineCap = "round";
    K.wege.forEach(function (w) { x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 6; x.setLineDash([2, 14]); x.beginPath(); x.moveTo(w[0], w[1]); x.lineTo(w[2], w[3]); x.stroke(); }); x.setLineDash([]);
    K.flaechen.forEach(function (f) { x.beginPath(); x.roundRect(f[1], f[2], f[3], f[4], 26); x.fillStyle = LAND[f[0]]; x.fill(); x.strokeStyle = "rgba(255,255,255,.22)"; x.lineWidth = 2; x.stroke(); x.font = "700 19px " + FONT; x.fillStyle = "rgba(255,255,255,.75)"; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.fillText(f[5], f[1] + 16, f[2] + 28); });
    x.font = "600 14px " + FONT; x.textAlign = "center"; x.fillStyle = "#fff"; x.shadowColor = "#000"; x.shadowBlur = 4;
    K.orte.forEach(function (o) { lines(x, o[0], 150, 2).forEach(function (t, i) { x.fillText(t, Math.max(70, Math.min(W - 70, o[1])), o[2] + 34 + i * 16); }); });
    return png(c);
  }
  // Original-Symbol aus dem Spiel: leeren Rand weg, quadratisch einpassen; kleine Pixelbilder erst ohne Weichzeichnen vergrößern
  async function loadPng(bytes, size, foto) {
    var im = await createImageBitmap(new Blob([bytes], { type: "image/png" })), c = canvas(im.width, im.height), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close();
    var d = x.getImageData(0, 0, c.width, c.height).data, l = c.width, r = -1, t = c.height, b = -1, hell = 0, voll = 0;
    for (var i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 16) { hell += d[i - 3] * .3 + d[i - 2] * .59 + d[i - 1] * .11; voll++; var px = n % c.width, py = (n - px) / c.width; if (px < l) l = px; if (px > r) r = px; if (py < t) t = py; if (py > b) b = py; }
    if (r < 0) throw new Error("leeres Bild");
    var w = r - l + 1, h = b - t + 1; if (foto) { var q = Math.min(w, h); l += (w - q) >> 1; t += (h - q) >> 1; w = h = q; } // Fotos (Orte): die Mitte statt breiter Ränder
    var g = Math.max(w, h), f = g <= 40 ? Math.ceil(size / g) : size / g, o = canvas(Math.max(size, Math.round(g * f)), Math.max(size, Math.round(g * f))), y = o.getContext("2d");
    var auf = Math.min(1.7, 100 / Math.max(1, hell / voll)); if (auf > 1.05) y.filter = "brightness(" + auf.toFixed(2) + ")"; // sehr dunkle Bilder (Twilight Princess) aufhellen, sonst erkennt man sie auf dem dunklen Grund nicht
    y.imageSmoothingEnabled = g > 40; y.imageSmoothingQuality = "high"; y.drawImage(c, l, t, w, h, (o.width - w * f) / 2, (o.height - h * f) / 2, w * f, h * f); return o;
  }
  async function drawAll(name, cardSize, S, bild, symbole, spiel) {
    var G = spiel || TRACKER.all[name], W = cardSize[0], H = cardSize[1], out = {}, sym = {};
    // alle zugleich, das Umwandeln in PNG wartet sonst jedes Mal einzeln
    var jobs = [], put = function (k, p) { jobs.push(p.then(function (b) { out[k] = b; })); };
    await Promise.all([...new Set(G.items.map(function (it) { return it.icon; }))].map(async function (n) { sym[n] = await loadSvg(n, 80); }));
    var echt = {}, SY = symbole || { bilder: {}, liste: {} };
    await Promise.all(Object.keys(SY.bilder).map(async function (f) { try { echt[f] = await loadPng(SY.bilder[f], 80, f[0] === "@"); } catch (e) { console.error("Symbol " + f, e); } }));
    var symbol = function (it, stufe) { var L = SY.liste[it.id]; return L && echt[L[Math.min(stufe, L.length - 1)]] || sym[it.icon]; };
    G.items.forEach(function (it) {
      it.names.forEach(function (_, k) { ["x", "j", "n"].forEach(function (l) { put(it.id + "_" + l + (k ? "_" + k : ""), iconPng(symbol(it, k), l, S)); }); });
      for (var n = 0; n < TRACKER.cards(G, it); n++) put("k_" + it.id + "_" + n, cardPng(G, it, n, symbol(it, Math.min(n, it.names.length - 1)), W, H));
    });
    await Promise.all(jobs); if (bild) out.karte = await kartePng(bild, out);
    out.leer = await png(canvas(W, H)); out.leer2 = await png(canvas(163, 34));
    out.st_an = await bar(330, 34, "Liest dein Spiel mit", "#1d5a45", "#d9ffee", 70); out.st_warten = await bar(330, 34, "Wartet auf deinen Spielstand …", "#5a4a1d", "#fff0c4", 70); out.st_aus = await bar(330, 34, "Zum Abhaken anklicken", "#2f3f4d", "#dcebf7", 70);
    out.undo = await bar(163, 34, "↶ Rückgängig", "#33403c", "#fff"); out.orte = await bar(163, 34, "Jetzt offen:", "#24493c", "#d9ffee", 44); out.mehr = await bar(163, 34, "weitere holbar", "#4a3f1c", "#ffe9ae", 40);
    return out;
  }
  api.onTrackerDraw(async function (d) { try { api.trackerDrawn(d.id, { files: await drawAll(d.name, d.card, d.icon, d.bild, d.symbole, d.spiel) }); } catch (e) { console.error(e); api.trackerDrawn(d.id, { err: "Die Bilder für den Tracker konnten nicht gezeichnet werden: " + msg(e) }); } });
  if (view === "game" && curGame) drawGame(curGame);
})();
