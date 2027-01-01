/* Randomizer auf der Spielseite: Normal oder Randomizer starten, Einstellungen, Seed erstellen */
(function () {
  var RI = null, PROG = {}, timers = {};
  // Änderungen werden kurz verzögert gespeichert. Vor „Seed erstellen“ und vor dem Rennen sofort speichern, sonst zählt noch der alte Stand
  var PEND = {}, ZASK = {};
  async function flush(key) { for (var k in PEND) if (!key || k === key) await PEND[k](); for (var z in ZASK) if (!key || z === key) await ZASK[z]; }
  window.randoFlush = flush;
  async function load() { try { RI = await api.randoInfo(); } catch (e) { RI = null; } }
  function info(g) { return RI && RI.games[g.t]; }
  function rstate(key) { return (RI && RI.state[key]) || {}; }
  function mode(g) { st.rmode = st.rmode || {}; return st.rmode[g.t] === "rando" && info(g) && info(g).type !== "none" ? "rando" : "normal"; }
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function fname(p) { return window.fileLabel ? fileLabel(p) : String(p || "").split(/[\\/]/).pop(); }
  function fdate(s) { try { return new Date(s).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }

  // ---------- Starten: Normal oder Randomizer ----------
  // Mehrere Versionen gefunden: alle untereinander zeigen (Knopf auf der Spielseite; vor dem Start nur, solange noch keine gewählt wurde)
  window.chooseVersion = chooseVersion;
  function chooseVersion(g, key, C, title) {
    return new Promise(function (done) {
      var bg = el("div", "zlvdlg"), box = el("div", "zlvbox"); bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true");
      box.appendChild(el("h2", null, title || "Welche Version starten?")); box.appendChild(el("p", "note", g.t + ": " + C.length + " Versionen gefunden."));
      var cur = D.cfg.files[key], first = null;
      C.forEach(function (c) {
        var b = el("button", "zlvopt" + (c.p === cur ? " cur" : "")); b.type = "button";
        b.appendChild(el("b", null, verName(c)));
        b.appendChild(el("small", null, fname(c.p) + (c.p === cur ? "  (ausgewählt)" : "")));
        b.onclick = function () { close(c.p); }; box.appendChild(b); if (!first || c.p === cur) first = b;
      });
      var cx = el("button", "btn sm", "Abbrechen"); cx.type = "button"; cx.onclick = function () { close(null); }; var rr = el("div", "row"); rr.style.marginTop = "10px"; rr.appendChild(cx); box.appendChild(rr);
      bg.appendChild(box); document.body.appendChild(bg);
      function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } }
      document.addEventListener("keydown", onKey, true);
      bg.addEventListener("click", function (e) { if (e.target === bg) close(null); });
      function close(v) { document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; done(v); }
      window.__vdlg = { close: close };
      setTimeout(function () { if (first) { if (document.documentElement.classList.contains("padnav") && window.padMark) padMark(first); else first.focus(); } }, 30);
    });
  }
  play = async function (g, slot, m, opt) {
    m = m || mode(g);
    if (RUN[g.t]) return toast(g.t + " läuft bereits.");
    if (!emuReady(g)) { if (g.emu === "custom") { show("game", g); return toast("Wähle zuerst unter „Programm“ deinen Emulator."); } toast(SYS[g.emu] + " wird installiert …"); try { await install(g.emu); } catch (e) { return; } }
    if (slot === undefined && g.slots.length > 1) { show("game", g); return toast("Wähle oben, welches Oracle-Spiel du starten willst."); }
    if (!hasFile(g)) { show("game", g); return toast("Ordne zuerst deine Spieldatei zu."); }
    if (m !== "rando" && !opt) { try { D = await api.state(); } catch (e) {} var key = g.t + "#" + (slot || 0), C = (D.cfg.cands || {})[key] || [];
      if (C.length > 1 && !noRom(g) && (D.cfg.picked || {})[key] !== D.cfg.files[key] && !C.some(function (c) { return c.trans; })) { var pick = await chooseVersion(g, key, C); if (!pick) return; try { await api.setFile(key, pick); D = await api.state(); } catch (e) { return toast(msg(e)); } } }
    try { await api.launch(g.t, slot || 0, m === "rando" ? "rando" : undefined); toast(g.t + (m === "rando" ? " startet im Randomizer …" : " startet …")); } catch (e) { toast(msg(e)); }
  };

  var orig = drawGame;
  var riFor = null; // Randomizer-Infos passen zu diesem Stand der Einstellungen (nach dem Suchen neuer Spieldateien neu laden)
  drawGame = function (g) {
    orig(g);
    if (riFor !== D) { riFor = D; load().then(function () { if (view === "game" && curGame === g) drawGame(g); }); }
    var I = info(g); if (!I || I.type === "none" && !I.src) return;
    // Umschalter neben „Spielen“
    var pb = $("playBtn");
    if (pb && I.type !== "none") {
      var m = mode(g), seg = el("div", "seg modeseg");
      [["normal", "Normal"], ["rando", "Randomizer"]].forEach(function (x) {
        var b = el("button", x[0] === m ? "act" : "", x[1]); b.type = "button";
        b.onclick = function () { st.rmode = st.rmode || {}; st.rmode[g.t] = x[0]; save(); drawGame(g); }; seg.appendChild(b);
      });
      pb.parentNode.insertBefore(seg, pb);
      if (!RUN[g.t]) pb.lastChild.textContent = m === "rando" ? "Randomizer spielen" : "Spielen";
      if (g.slots.length > 1) pb.onclick = function () { play(g); };
    }
    var grid = document.querySelector("#gvsec .lgrid"); if (!grid) return;
    grid.insertBefore(randoCard(g, I), grid.firstChild);
  };

  function slotKeys(g) { return g.slots.map(function (_, i) { return g.t + "#" + i; }); }

  function randoCard(g, I) {
    var c = card("sparkle", "Randomizer"); c.classList.add("rcard");
    if (I.type === "none") { c.appendChild(el("p", null, I.why)); if (I.src) addLink(c, "Projekt ansehen", I.src); return c; }
    var hd = el("p", "rname"); hd.appendChild(el("b", null, I.name)); if (I.type === "builtin") hd.appendChild(document.createTextNode(" · im Spiel eingebaut")); c.appendChild(hd);
    if (I.need) c.appendChild(el("p", "note", "Braucht: " + I.need));
    if (I.type !== "none" && I.need && I.tool !== "ctr") c.appendChild(el("p", "note", I.source ? (I.sourceOk ? "Nimmt automatisch: " : "Keine passende Version gefunden, vorhanden ist nur: ") + fname(I.source) : "Noch keine Version dieses Spiels gefunden."));
    if (I.type === "builtin") { c.appendChild(el("p", null, I.hint)); c.appendChild(el("p", "note", "Mit „Randomizer“ oben startest du das Spiel ganz normal. Die Randomizer-Datei legst du im Spiel an.")); return c; }

    var keys = slotKeys(g), sel = st.rslot && st.rslot[g.t] != null ? st.rslot[g.t] : 0; if (sel >= keys.length) sel = 0;
    if (keys.length > 1) {
      var ss = el("div", "seg catseg"); g.slots.forEach(function (s, i) { var b = el("button", "segb" + (i === sel ? " on" : ""), s.l || ("Teil " + (i + 1))); b.type = "button"; b.onclick = function () { st.rslot = st.rslot || {}; st.rslot[g.t] = i; save(); drawGame(g); }; ss.appendChild(b); }); c.appendChild(ss);
    }
    var key = keys[sel], R = rstate(key);

    // Stand
    var stt = el("div", "rstat");
    if (R.file) { stt.appendChild(el("b", null, "Randomizer-Version bereit")); stt.appendChild(el("span", null, (I.seedFile ? "Speicherdatei: " : "") + (I.tool === "ctr" ? "Seed für Azahar (" + ({ "0004000000033500": "US", "0004000000033600": "EU", "0004000000125500": "US" }[fname(R.file)] || fname(R.file)) + "-Version)" : I.tool === "wwhd" ? "Randomizer-Spielordner" : fname(R.file)) + (R.seed ? " · Seed " + R.seed : "") + (R.made ? " · " + fdate(R.made) : ""))); }
    else stt.appendChild(el("span", null, R.pending ? "Warte auf die fertige Datei im Ausgabe-Ordner …" : "Noch keine Randomizer-Version erstellt."));
    c.appendChild(stt);
    if (I.seedFile && R.file) c.appendChild(el("p", "note", "„Randomizer spielen“ legt die .gci-Datei in Dolphins Speicherkarte (Slot A als Ordner) und startet das Spiel. Im Spiel dann die Randomizer-Datei wählen."));

    var pr = el("div", "eprog"), pi = el("i"); pr.appendChild(pi); var pm = el("div", "emsg"); pr.style.display = "none"; c.appendChild(pr); c.appendChild(pm);
    PROG[key] = { pi: pi, pm: pm, pr: pr };
    var row = el("div", "row");

    if (I.type === "cli") {
      if (!I.installed) { c.appendChild(el("p", null, I.tool === "fsa" || I.tool === "tp" ? "Dieser Randomizer liegt dem Launcher bei. Beim Einrichten lädt der Launcher einmalig die .NET 8 Laufzeit von Microsoft, falls sie fehlt." : "Der Launcher lädt den Randomizer von der offiziellen Projektseite und erstellt die Seeds dann selbst.")); row.appendChild(btn("download", I.tool === "fsa" || I.tool === "tp" ? "Randomizer einrichten" : "Randomizer installieren", "sm go", function () { doInstall(g, key); })); }
      else if (!I.hasCli) {
        c.appendChild(el("p", "note", "Diese Version des Randomizers bringt kein Kommandozeilen-Programm mit. Öffne ihn mit „Programm öffnen“ und stell dort alles ein."));
        row.appendChild(btn("sparkle", "Seed erstellen", "sm go", async function () { try { await api.randoToolOpen(g.t); } catch (e) { toast(msg(e)); } }));
      } else {
        if (CLINOTE[I.tool]) c.appendChild(el("p", "note", CLINOTE[I.tool]));
        if (I.tool === "ctr") { var ol3 = el("ol");
          ["„Seed erstellen“ öffnet den Randomizer in Azahar.", "Stell dort alles ein (Steuerkreuz und A), dann „Generate Randomizer“ wählen.", g.t === "Majora’s Mask 3D" ? "Vorher im Menü bei „Console/Emulator“ „Emulator“ und bei „Game Region“ deine Region einstellen (North America für die US-Version)." : "Bei „How will you play?“ „Citra Emulator“ wählen, danach deine Region (North America für die US-Version).", "Wenn er fertig ist, Azahar schließen. Der Launcher übernimmt den Seed von selbst."].forEach(function (t) { ol3.appendChild(el("li", null, t)); });
          c.appendChild(ol3); }
        else c.appendChild(fold(g, I.tool === "zora" ? zoraBox(g, key) : settingsBox(g, key, I))); if (window.namenWahl) c.appendChild(namenWahl(function () { drawGame(g); }));
        row.appendChild(btn("sparkle", R.file ? "Neuen Seed erstellen" : "Seed erstellen", "sm go", function () { doMake(g, key); }));
        if (I.tool !== "fsa" && I.tool !== "tp") row.appendChild(btn("refresh", "Randomizer aktualisieren", "sm", function () { doInstall(g, key); }));
      }
      if (I.installed && ["ww", "ss", "mc", "albw", "z2", "wwhd"].indexOf(I.tool) >= 0) row.appendChild(btn("external", "Programm öffnen", "sm", async function () { try { await api.randoToolOpen(g.t); } catch (e) { toast(msg(e)); } }));
      if (I.web) row.appendChild(btn("external", "Alternativ: Webseite", "sm", function () { api.open(I.web); }));
      if (I.tool !== "ctr" && I.tool !== "wwhd" && I.tool !== "albw") row.appendChild(btn("folderplus", "Fertige Datei wählen", "sm", async function () { try { var f = await api.randoPick(key); if (f) { await load(); toast("Randomizer-Version übernommen."); drawGame(g); } } catch (e) { toast(msg(e)); } }));
    } else {
      var ol = el("ol");
      [I.type === "gui" ? "„Seed erstellen“ legt eine Kopie deiner Spieldatei an, öffnet " + I.name + " und kopiert den Pfad der Kopie in die Zwischenablage." : "„Seed erstellen“ legt eine Kopie deiner Spieldatei an und öffnet die offizielle Seite von " + I.name + ".",
       I.type === "gui" ? "Wähle dort die Kopie (Strg+V), stell die Einstellungen ein und speichere das Ergebnis in den Ausgabe-Ordner, der sich mit öffnet." : "Wähle dort die Kopie (Strg+V), stell die Einstellungen ein und speichere die fertige Datei in den Ausgabe-Ordner, der sich mit öffnet.",
       "Sobald du zurück in den Launcher klickst, findet er die neue Datei. Deine Originaldatei bleibt unverändert."].forEach(function (t) { ol.appendChild(el("li", null, t)); });
      c.appendChild(ol);
      if (I.type === "gui" && !I.installed) row.appendChild(btn("download", "Randomizer installieren", "sm go", function () { doInstall(g, key); }));
      else row.appendChild(btn("sparkle", R.file ? "Neuen Seed erstellen" : "Seed erstellen", "sm go", function () { doMake(g, key); }));
      row.appendChild(btn("folderplus", "Fertige Datei wählen", "sm", async function () { try { var f = await api.randoPick(key); if (f) { await load(); toast("Randomizer-Version übernommen."); drawGame(g); } } catch (e) { toast(msg(e)); } }));
      if (I.type === "gui" && I.installed) row.appendChild(btn("refresh", "Randomizer aktualisieren", "sm", function () { doInstall(g, key); }));
      if (I.extra) row.appendChild(btn("external", I.extra.label, "sm", function () { api.open(I.extra.url); }));
    }
    row.appendChild(btn("folder", "Ausgabe-Ordner", "sm", function () { api.randoOpen(key, "out"); }));
    c.appendChild(row);
    if (I.src) addLink(c, "Quellcode von " + I.name, I.src);
    return c;
  }
  function addLink(c, t, u) { var a = el("a", "rsrc", t); a.href = "#"; a.onclick = function (e) { e.preventDefault(); api.open(u); }; c.appendChild(a); }

  // Einstellungen ein- und ausklappbar (Zustand wird gemerkt)
  // Orte und Items so nennen wie im Spiel. Die Übersetzung kommt vom Launcher (namen.js), Werte bleiben unverändert
  var NM = {};
  function benenne(key, box) {
    var N = NM[key] = NM[key] || {}, L = [], will = {};
    [].forEach.call(box.querySelectorAll(".rl, option, summary"), function (n) { if (n.childElementCount) return; if (!n._o) n._o = [n.textContent, n.title]; n._o.forEach(function (s, i) { if (s) L.push([n, i, s]); if (s && N[s] === undefined) will[s] = 1; }); });
    var setz = function () { L.forEach(function (x) { var t = N[x[2]]; if (t === undefined) return; if (x[1]) x[0].title = t; else if (x[0].textContent !== t) x[0].textContent = t; }); }; setz();
    var W = Object.keys(will); if (!W.length) return box;
    api.randoNames(key, W).then(function (r) { W.forEach(function (s, i) { N[s] = r.texte[i]; }); setz(); }).catch(function (e) { console.error(e); }); return box;
  }
  window.addEventListener("namen", function () { NM = {}; }); window.addEventListener("focus", function () { NM = {}; });
  function fold(g, inner) {
    st.rfold = st.rfold || {}; var d = el("details", "rfold"); d.open = st.rfold[g.t] !== false;
    var sm = el("summary"); sm.appendChild(el("span", null, "Randomizer-Einstellungen"));
    var tools = el("span", "rftools");
    var all = function (open) { return function (e) { e.preventDefault(); e.stopPropagation(); d.open = true; st.rfold[g.t] = true; [].forEach.call(inner.querySelectorAll("details.rgrp"), function (x) { x.open = open; x.dispatchEvent(new Event("toggle")); }); save(); }; };
    var b1 = el("button", "lnk", "Alle aufklappen"); b1.type = "button"; b1.onclick = all(true);
    var b2 = el("button", "lnk", "Alle zuklappen"); b2.type = "button"; b2.onclick = all(false);
    tools.appendChild(b1); tools.appendChild(b2); sm.appendChild(tools); d.appendChild(sm);
    d.addEventListener("toggle", function (e) { if (e.target !== d) return; st.rfold[g.t] = d.open; save(); });
    d.appendChild(inner); return d;
  }
  function grp(key, name, first) {
    st.rgrp = st.rgrp || {}; var id = key + "|" + name, det = el("details", "rgrp");
    det.open = st.rgrp[id] != null ? !!st.rgrp[id] : !!first;
    det.addEventListener("toggle", function (e) { if (e.target !== det) return; st.rgrp[id] = det.open; save(); });
    det.appendChild(el("summary", null, name)); return det;
  }
  // ---------- Voreinstellungen: fertige (rando-presets.js) und eigene (st.rpre), teilbar als Code ----------
  // Nur bekannte Werte, ohne Seed und ohne alles, was dem Standard entspricht. So sind zwei Stände auch direkt vergleichbar
  function pclean(tool, defs, s) {
    var o = {}; s = s && typeof s === "object" && !Array.isArray(s) ? s : {};
    if (tool === "zora") { ["flags", "zora"].forEach(function (k) { if (typeof s[k] === "string" && /^[\x21-\x7e]{1,2000}$/.test(s[k])) o[k] = s[k]; }); return o; }
    defs.forEach(function (d) {
      var v = Object.prototype.hasOwnProperty.call(s, d.key) ? s[d.key] : undefined; if (d.key === "seed" || v === undefined || v === null || typeof v === "object") return;
      if (typeof d.def === "boolean") v = v === true || v === "true";
      else if (d.opts) { var hit = d.opts.find(function (x) { return String(x[0]) === String(v); }); if (!hit) return; v = hit[0]; }
      else if (typeof d.def === "number" || d.type === "int") { v = Math.round(Number(v)); if (!isFinite(v)) return; if (d.min != null) v = Math.max(d.min, v); if (d.max != null) v = Math.min(d.max, v); }
      else v = String(v).slice(0, 200);
      if (String(v) !== String(d.def)) o[d.key] = v;
    });
    return o;
  }
  async function pump(bytes, S) { var r = new Blob([bytes]).stream().pipeThrough(S).getReader(), L = [], n = 0; for (;;) { var x = await r.read(); if (x.done) break; n += x.value.length; if (n > 200000) throw new Error("zu groß"); L.push(x.value); } return new Uint8Array(await new Blob(L).arrayBuffer()); }
  async function encode(o) { var b = await pump(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream("deflate-raw")), s = ""; b.forEach(function (c) { s += String.fromCharCode(c); }); return "B2F-" + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  async function decode(t) {
    var m = /^B2F-([\w-]{4,20000})$/.exec(String(t || "").replace(/\s+/g, "")), o = null;
    if (m) try { o = JSON.parse(new TextDecoder().decode(await pump(Uint8Array.from(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")), function (c) { return c.charCodeAt(0); }), new DecompressionStream("deflate-raw")))); } catch (e) {}
    if (!o || typeof o !== "object" || typeof o.t !== "string" || !o.s || typeof o.s !== "object") throw new Error("Das ist kein gültiger Code. Bitte vollständig kopieren (er beginnt mit B2F-)."); return o;
  }
  function pname(n) { return String(n || "").replace(/\s+/g, " ").trim().slice(0, 40); }
  function own(tool) { var P = st.rpre && typeof st.rpre === "object" ? st.rpre : st.rpre = {}; return Array.isArray(P[tool]) ? P[tool] : P[tool] = []; }
  // Kleines Fenster mit einem Textfeld. ok(Text) schließt es, außer es wirft einen Fehler
  function askText(title, note, o) {
    if (window.__vdlg) return; var bg = el("div", "zlvdlg"), box = el("div", "zlvbox rpdlg"), inp = el(o.area ? "textarea" : "input"), er = el("p", "note rperr"), r = el("div", "row");
    bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", title); inp.setAttribute("aria-label", title); er.setAttribute("role", "alert");
    function close() { document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
    async function go() { try { await o.ok(inp.value); } catch (e) { er.textContent = msg(e); return; } close(); }
    function onKey(e) { if (e.key === "Escape") close(); else if (e.key === "Enter" && e.target === inp) go(); else return; e.preventDefault(); e.stopPropagation(); }
    if (!o.area) inp.type = "text"; if (o.max) inp.maxLength = o.max; inp.value = o.value || ""; inp.readOnly = !!o.ro; inp.spellcheck = false;
    box.appendChild(el("h2", null, title)); box.appendChild(el("p", "note", note)); box.appendChild(inp); box.appendChild(er);
    r.appendChild(btn(o.icon, o.label, "sm go", go)); r.appendChild(btn("x", "Schließen", "sm", close)); box.appendChild(r);
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); }); document.addEventListener("keydown", onKey, true); bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: close };
    setTimeout(function () { inp.focus(); inp.select(); }, 30);
  }
  // cur() liefert die aktuellen Einstellungen, apply(s) übernimmt neue. Gibt { el, refresh } zurück
  function presetBar(I, defs, cur, apply) {
    var tool = I.tool, F = (window.RPRESETS || {})[tool], w = el("div", "rpre"), l = el("label", "rrow"), s = el("select"), r = el("div", "row"), cl = function (x) { return pclean(tool, defs, x); };
    var fertig = F ? [["leicht", "Leicht"], ["normal", "Normal"], ["chaos", "Chaos"]].map(function (x) { return { n: x[1], s: cl(F[x[0]] || {}) }; }) : [];
    l.appendChild(el("span", "rl", F ? "Voreinstellung" : "Eigene Voreinstellung")); l.appendChild(s); w.appendChild(l); w.appendChild(r);
    var pick = function () { var m = /^([fo])(\d+)$/.exec(s.value); return m ? (m[1] === "f" ? fertig : own(tool))[+m[2]] : null; };
    function refresh(name) {
      var now = JSON.stringify(cl(cur())), hit = ""; s.innerHTML = "";
      var add = function (p, v, t) { var o = el("option", null, t); o.value = v; p.appendChild(o); return o; }; add(s, "", F ? "Selbst eingestellt" : "Keine");
      var set = function (L, k, t) { if (!L.length) return; var g = el("optgroup"); g.label = t; L.forEach(function (x, i) { add(g, k + i, x.n); if (JSON.stringify(cl(x.s)) === now && (!hit || x.n === name)) hit = k + i; }); s.appendChild(g); };
      set(fertig, "f", "Fertig"); set(own(tool), "o", "Eigene"); s.value = hit; del.style.display = hit[0] === "o" ? "" : "none";
    }
    s.onchange = function () { var p = pick(); if (p) apply(cl(p.s)); else refresh(); };
    function put(name, x) { var L = own(tool), i = L.findIndex(function (y) { return y.n === name; }); if (i < 0) { if (L.length >= 50) throw new Error("Mehr als 50 eigene Voreinstellungen gehen nicht. Lösche zuerst eine."); L.push({ n: name, s: x }); } else L[i] = { n: name, s: x }; save(); }
    r.appendChild(btn("check", "Speichern", "sm", function () {
      var p = /^o/.test(s.value) ? pick() : null;
      askText("Voreinstellung speichern", "Speichert deine jetzigen Einstellungen ohne den Seed. Ein vorhandener Name wird ersetzt.", { value: p ? p.n : "", max: 40, icon: "check", label: "Speichern", ok: function (t) { var n = pname(t); if (!n) throw new Error("Gib einen Namen ein."); put(n, cl(cur())); refresh(n); toast("Voreinstellung „" + n + "“ gespeichert."); } });
    }));
    r.appendChild(btn("external", "Teilen", "sm", async function () {
      var p = pick(), c; try { c = await encode({ t: tool, n: p ? p.n : "", s: cl(cur()) }); } catch (e) { return toast(msg(e)); }
      askText("Einstellungen teilen", "Schick diesen Code weiter. Mit „Code einfügen“ bekommt dein Freund dieselben Einstellungen, ohne Seed.", { value: c, ro: true, area: true, icon: "check", label: "Kopieren", ok: async function () { await api.clip(c); toast("Code kopiert."); } });
    }));
    r.appendChild(btn("plus", "Code einfügen", "sm", function () {
      askText("Code einfügen", "Füge den Code mit Strg+V ein. Die Voreinstellung wird gespeichert und gleich benutzt.", { area: true, icon: "check", label: "Übernehmen", ok: async function (t) {
        var o = await decode(t); if (o.t !== tool) { var a = Object.keys(RI.games).find(function (k) { return RI.games[k].tool === o.t; }); throw new Error(a ? "Dieser Code gehört zu „" + a + "“." : "Dieser Code gehört zu einem anderen Spiel."); }
        var x = cl(o.s), b = pname(o.n) || "Von einem Freund", n = b, L = own(tool), i = 2; while (L.concat(fertig).some(function (y) { return y.n === n && JSON.stringify(cl(y.s)) !== JSON.stringify(x); })) n = b.slice(0, 34) + " (" + i++ + ")";
        if (!fertig.some(function (y) { return y.n === n; })) put(n, x); apply(x); toast("Voreinstellung „" + n + "“ übernommen."); } });
    }));
    var del = btn("trash", "Löschen", "sm", function () { var p = pick(), L = own(tool), i = L.indexOf(p); if (i < 0) return; L.splice(i, 1); save(); refresh(); toast("Voreinstellung „" + p.n + "“ gelöscht."); }); r.appendChild(del);
    refresh(); return { el: w, refresh: refresh };
  }
  window.randoPresets = { clean: pclean, encode: encode, decode: decode };

  // ---------- Einstellungen ----------
  function defsOf(I) {
    return I.tool === "ladxr" ? RI.ladxr.map(function (o) { return { key: o.key, label: o.label, cat: o.cat, def: o.def, opts: o.opts, vis: o.vis }; })
      : I.tool === "albw" ? (RI.albw ? [{ key: "seed", label: "Seed", cat: "Allgemein", def: "" }].concat(RI.albw.defs.map(function (o) { return { key: o.key, label: ALBWDE[o.key] || o.key.replace(/_/g, " "), desc: o.desc, cat: "Einstellungen", def: o.def, min: o.min, max: o.max, opts: o.opts ? o.opts.map(function (x) { return [x, x]; }) : null }; })) : [])
      : ((RI.defs && RI.defs[I.tool]) || []);
  }
  function settingsBox(g, key, I, opt) {
    opt = opt || {}; var redraw = opt.redraw || function () { drawGame(g); };
    var box = el("div", "rset"), S = Object.assign({}, rstate(key).settings || {});
    var defs = defsOf(I);
    if (!defs.length) { box.appendChild(el("p", "note", "Einstellungen werden geladen, sobald der Randomizer installiert ist.")); return box; }
    var cats = []; defs.forEach(function (o) { if (cats.indexOf(o.cat) < 0) cats.push(o.cat); });
    var store = function () { PB.refresh(); clearTimeout(timers[key]); PEND[key] = function () { clearTimeout(timers[key]); delete PEND[key]; var p = api.randoSettings(key, S); if (RI.state[key]) RI.state[key].settings = S; else RI.state[key] = { settings: S }; if (opt.onChange) opt.onChange(); return p; }; timers[key] = setTimeout(PEND[key], 300); };
    var val = function (o) { return S[o.key] !== undefined ? S[o.key] : o.def; };
    var rows = [];
    var replace = function (s) { S = s; clearTimeout(timers[key]); delete PEND[key]; api.randoSettings(key, S); if (RI.state[key]) RI.state[key].settings = S; else RI.state[key] = { settings: S }; if (opt.onChange) opt.onChange(); redraw(); };
    var PB = presetBar(I, defs, function () { return S; }, function (s) { replace(Object.assign(S.seed ? { seed: S.seed } : {}, s)); }); box.appendChild(PB.el);
    cats.forEach(function (cat, ci) {
      var det = grp(key, cat, ci === 0);
      defs.filter(function (o) { return o.cat === cat && !(opt.hideSeed && o.key === "seed"); }).forEach(function (o) {
        var r = el("label", "rrow"), l = el("span", "rl", o.label); if (o.desc) l.title = o.desc; r.appendChild(l); var inp;
        if (o.key === "seed") { inp = el("input"); inp.type = "text"; inp.placeholder = "leer = zufällig"; inp.value = S.seed || ""; inp.oninput = function () { S.seed = inp.value.trim(); store(); }; }
        else if (typeof o.def === "boolean") { inp = el("input"); inp.type = "checkbox"; inp.className = "chk"; inp.checked = !!val(o); inp.onchange = function () { S[o.key] = inp.checked; store(); refresh(); }; }
        else if (o.opts) { inp = el("select"); o.opts.forEach(function (x) { var op = el("option", null, x[1] || x[0] || "Standard"); op.value = x[0]; inp.appendChild(op); }); inp.value = val(o); inp.onchange = function () { S[o.key] = inp.value; store(); refresh(); }; }
        else if (typeof o.def === "number") { inp = el("input"); inp.type = "number"; if (o.min != null) inp.min = o.min; if (o.max != null) inp.max = o.max; inp.value = val(o); inp.onchange = function () { var n = Math.round(+inp.value) || 0; if (o.min != null) n = Math.max(o.min, n); if (o.max != null) n = Math.min(o.max, n); inp.value = S[o.key] = n; store(); }; }
        else { inp = el("input"); inp.type = "text"; inp.value = val(o); inp.onchange = function () { S[o.key] = inp.value; store(); }; }
        r.appendChild(inp); det.appendChild(r); rows.push({ o: o, r: r });
      });
      box.appendChild(det);
    });
    function refresh() { rows.forEach(function (x) { var v = x.o.vis; if (!v) return; var cur = S[v[0]] !== undefined ? S[v[0]] : (defs.find(function (d) { return d.key === v[0]; }) || {}).def; x.r.style.display = v.slice(1).indexOf(cur) >= 0 ? "" : "none"; }); }
    refresh();
    var rs = el("div", "row"); rs.appendChild(btn("undo", "Einstellungen zurücksetzen", "sm", function () { replace({}); })); box.appendChild(rs);
    return benenne(key, box);
  }

  // ---------- ZORA: Einstellungen direkt aus ZORA ----------
  var ZM = null;
  function zoraBox(g, key, opt) {
    opt = opt || {}; var redraw = opt.redraw || function () { if (view === "game" && curGame === g) drawGame(g); };
    var box = el("div", "rset"), S = Object.assign({}, rstate(key).settings || {});
    var persist = function () { api.randoSettings(key, S); if (RI.state[key]) RI.state[key].settings = S; else RI.state[key] = { settings: S }; if (opt.onChange) opt.onChange(); };
    var holder = el("div"); box.appendChild(holder);
    if (!ZM) { holder.appendChild(el("p", "note", "Lade die Einstellungen aus ZORA …")); api.randoZora({ cmd: "meta" }).then(function (m) { ZM = m; redraw(); }).catch(function (e) { holder.textContent = "ZORA-Einstellungen konnten nicht geladen werden: " + msg(e); }); return box; }
    var state = null, busy = false;
    var PB = presetBar(info(g), [], function () { return { flags: S.flags, zora: S.zora }; }, function (s) { if (s.flags) ask({ cmd: "state", flags: s.flags, zora: s.zora || "" }); });
    function render() {
      holder.innerHTML = ""; PB.refresh(); holder.appendChild(PB.el);
      var top = grp(key, "Allgemein", true);
      var r1 = el("label", "rrow"); r1.appendChild(el("span", "rl", "Seed (Zahl, leer = zufällig)")); var si = el("input"); si.type = "text"; si.placeholder = "leer = zufällig"; si.value = S.seed || ""; si.oninput = function () { S.seed = si.value.trim(); persist(); }; r1.appendChild(si); if (!opt.hideSeed) top.appendChild(r1);
      var r2 = el("label", "rrow"); r2.appendChild(el("span", "rl", "Voreinstellung von ZORA")); var ps = el("select"); var o0 = el("option", null, "Eigene Einstellungen"); o0.value = ""; ps.appendChild(o0);
      (ZM.presets || []).forEach(function (p, i) { var o = el("option", null, p.label + (p.available ? "" : " (nicht verfügbar)")); o.value = String(i); o.disabled = !p.available; ps.appendChild(o); });
      ps.value = state && state.preset ? String((ZM.presets || []).findIndex(function (p) { return p.name === state.preset; })) : "";
      ps.onchange = function () { var p = ZM.presets[+ps.value]; if (!p) return; ask({ cmd: "state", flags: p.flags, zora: p.zoraFlags || "" }); }; r2.appendChild(ps); top.appendChild(r2);
      var r3 = el("label", "rrow"); r3.appendChild(el("span", "rl", "Flags (wie auf zora.gg)")); var fi = el("input"); fi.type = "text"; fi.value = S.flags || ""; fi.onchange = function () { ask({ cmd: "state", flags: fi.value.trim(), zora: S.zora || "" }); }; r3.appendChild(fi); top.appendChild(r3);
      var r4 = el("label", "rrow"); r4.appendChild(el("span", "rl", "ZORA-Flags")); var zi = el("input"); zi.type = "text"; zi.value = S.zora || ""; zi.onchange = function () { ask({ cmd: "state", flags: S.flags || "", zora: zi.value.trim() }); }; r4.appendChild(zi); top.appendChild(r4);
      holder.appendChild(top);
      if (state && state.ok === false) holder.appendChild(el("p", "note", state.error));
      var fs = state && state.fields || {};
      var z1 = grp(key, "Z1R-Einstellungen", false);
      ZM.fields.forEach(function (f) {
        var fst = fs[f.id] || {}; var r = el("label", "rrow"), l = el("span", "rl", f.label); if (fst.reason) l.title = fst.reason; r.appendChild(l);
        var sel = el("select"); (f.values || []).forEach(function (v) { if (f.supportedValues && f.supportedValues.indexOf(v.value) < 0) return; var o = el("option", null, v.label); o.value = String(v.value); if (fst.blocked && fst.blocked[String(v.value)]) { o.disabled = true; o.title = fst.blocked[String(v.value)]; } sel.appendChild(o); });
        if (fst.value != null) sel.value = String(fst.value); sel.disabled = !!fst.disabled || busy;
        sel.onchange = function () { var vals = {}; ZM.fields.forEach(function (x) { vals[x.id] = (fs[x.id] || {}).value; }); vals[f.id] = +sel.value; ask({ cmd: "change", flags: S.flags || ZM.defaultFlags, values: vals, zora: S.zora || "" }); };
        r.appendChild(sel); z1.appendChild(r);
      });
      holder.appendChild(z1);
      var zs = state && state.zora && state.zora.ok ? state.zora : null, zv = zs ? zs.values : {};
      var z2 = grp(key, (ZM.zora && ZM.zora.tab) || "ZORA-Extras", false);
      ((ZM.zora && ZM.zora.fields) || []).forEach(function (f) {
        var r = el("label", "rrow"), l = el("span", "rl", f.label); if (f.help) l.title = f.help; r.appendChild(l);
        var sel = el("select"); (f.values || []).forEach(function (v) { var o = el("option", null, v.label); o.value = String(v.value); sel.appendChild(o); });
        if (zv[f.name] != null) sel.value = String(zv[f.name]); sel.disabled = busy || (zs && zs.unavailable && zs.unavailable.indexOf && zs.unavailable.indexOf(f.name) >= 0);
        sel.onchange = function () { var vals = Object.assign({}, zv); vals[f.name] = +sel.value; ask({ cmd: "zchange", flags: S.flags || ZM.defaultFlags, zvalues: vals }); };
        r.appendChild(sel); z2.appendChild(r);
      });
      holder.appendChild(z2);
      var notes = [].concat(state && state.blockedChange ? ["Nicht möglich: " + state.blockedChange] : [], state && state.generateRefusals || [], zs && zs.conflicts ? zs.conflicts.map(function (c) { return c.message; }) : []);
      notes.forEach(function (t) { holder.appendChild(el("p", "note", t)); });
      var rs = el("div", "row"); rs.appendChild(btn("undo", "Einstellungen zurücksetzen", "sm", function () { S = { seed: S.seed }; ask({ cmd: "state", flags: ZM.defaultFlags, zora: "" }); })); holder.appendChild(rs); benenne(key, holder);
    }
    function ask(req) {
      busy = true; render();
      var job = ZASK[key] = api.randoZora(req).then(function (st2) { state = st2; if (st2.ok !== false) { S.flags = st2.flags; S.zora = st2.zora && st2.zora.ok ? st2.zora.flags : (req.zora || ""); persist(); } busy = false; render(); })
        .catch(function (e) { busy = false; toast(msg(e)); render(); }).then(function () { if (ZASK[key] === job) delete ZASK[key]; });
    }
    if (S.flags) ask({ cmd: "state", flags: S.flags, zora: S.zora || "" }); else { state = ZM.state; S.flags = ZM.state.flags; S.zora = ""; render(); } // nur anzeigen: Standard speichern sähe im Rennen aus wie eine Änderung des Hosts
    return box;
  }
  var CLINOTE = {
    ww: "Stell hier alles ein. „Seed erstellen“ startet den Wind Waker Randomizer mit genau diesen Einstellungen. Er mischt sofort los und schließt sich selbst, wenn die ISO fertig ist.",
    ss: "Der Launcher macht alles selbst. Beim ersten Mal entpackt er deine ISO, das dauert ein paar Minuten und braucht etwa 15 GB freien Platz. Deine Original-ISO bleibt unverändert.",
    mc: "Der Launcher erstellt den Seed mit dem Kommandozeilen-Programm des Randomizers.",
    alttp: "Der Launcher nutzt den ALttP Door Randomizer (mit Python). Türen „vanilla“ ergibt einen normalen Gegenstands-Randomizer.",
    zora: "Der Launcher erstellt den Seed mit ZORA selbst, genau wie zora.gg. Die Einstellungen kommen direkt aus ZORA, Regeln zwischen den Optionen werden beim Ändern geprüft.",
    z2: "Stell hier alles ein. „Seed erstellen“ öffnet den Zelda II Randomizer mit diesen Einstellungen und deiner ROM-Kopie, dort klickst du nur noch auf „Generate“. Die fertige Datei landet im Ausgabe-Ordner und wird erkannt.",
    fsa: "Der Launcher erstellt die Randomizer-ISO selbst, mit einer Kommandozeilen-Version des FSA Randomizers.",
    tp: "Der Launcher erstellt die Speicherdatei selbst, mit demselben Generator wie tprandomizer.com.",
    oracles: "Der Launcher nutzt den klassischen Oracles Randomizer von jangle.dev. Seasons und Ages erstellst du jeweils oben über die Auswahl.",
    wwhd: "Stell hier alles ein. „Seed erstellen“ öffnet den Wind Waker HD Randomizer mit diesen Einstellungen, deinem Spielordner und dem Ausgabe-Ordner, dort klickst du nur noch auf „Randomize“. Beim ersten Mal kopiert er das ganze Spiel (etwa 3 GB), das dauert ein paar Minuten. Danach den Randomizer schließen, Cemu startet dann die Randomizer-Version.",
    ctr: "Dieser Randomizer ist ein 3DS-Programm. Seine Einstellungen wählst du im Randomizer selbst, er läuft in Azahar. Deine Spieldatei bleibt unverändert, der Launcher legt den Seed nur für „Randomizer spielen“ in Azahar ein."
  };
  var ALBWDE = { logic_mode: "Logik", lc_requirement: "Porträts für Schloss Lorule", ped_requirement: "Amulette für das Master-Schwert", dungeon_prize_shuffle: "Dungeon-Belohnungen mischen", cracks: "Risse", cracksanity: "Risse mischen", keysy: "Schlüssel weglassen", trials_door: "Prüfungstür", weather_vanes: "Wetterfahnen", maiamai_limit: "Maimai höchstens nötig", maiamai_madness: "Maimai mischen", nice_items: "Verbesserte Gegenstände", super_items: "Super-Gegenstände", bow_of_light_in_castle: "Lichtbogen im Schloss", minigames_excluded: "Minispiele ausschließen", no_progression_enemies: "Keine nötigen Gegner", purple_potion_bottles: "Flaschen mit Lila-Trank", skip_big_bomb_flower: "Große Bombenblume überspringen", treacherous_tower_floors: "Stockwerke im Turm der Prüfungen", swordless_mode: "Ohne Schwert", dark_rooms_lampless: "Dunkle Räume ohne Lampe", lamp_and_net_as_weapons: "Lampe und Netz als Waffe", start_with_merge: "Mit Wandlauf starten", start_with_pouch: "Mit Beutel starten", bell_in_shop: "Glocke in Ravios Laden", sword_in_shop: "Schwert in Ravios Laden", boots_in_shop: "Pegasus-Stiefel in Ravios Laden", assured_weapon: "Sichere Waffe in Ravios Laden", chest_size_matches_contents: "Truhengröße zeigt Inhalt", night_mode: "Nachtmodus" };

  // ---------- Aktionen ----------
  async function doInstall(g, key) {
    var P = PROG[key]; if (P) { P.pr.style.display = ""; P.pm.textContent = "Starte …"; }
    try { await api.randoInstall(g.t); await load(); toast("Randomizer ist installiert."); drawGame(g); }
    catch (e) { if (P) P.pm.textContent = "Fehler: " + msg(e); toast(msg(e)); }
  }
  // Randomizer mit eigenem Fenster: was dort noch zu tun ist
  function extern(r) { return !r ? "" : r.z2 ? "Der Zelda II Randomizer ist offen, alles ist schon eingestellt. Klick dort auf „Generate“." : r.wwhd ? "Der Wind Waker HD Randomizer ist offen. Klick dort auf „Randomize“ und schließ ihn danach." : r.ctr ? "Azahar öffnet den Randomizer. Schließ Azahar, wenn der Seed fertig ist." : r.external ? "Kopie angelegt. Der Pfad ist in der Zwischenablage." : ""; }
  async function doMake(g, key) {
    var P = PROG[key]; if (P) { P.pr.style.display = ""; P.pm.textContent = "Lege eine Kopie deiner Spieldatei an …"; }
    try {
      await flush(key); var r = await api.randoMake(key); await load();
      if (extern(r)) toast(extern(r)); else { toast("Randomizer-Version ist fertig."); st.rmode = st.rmode || {}; st.rmode[g.t] = "rando"; save(); }
      drawGame(g);
    } catch (e) { if (P) P.pm.textContent = "Fehler: " + msg(e); toast(msg(e)); }
  }
  api.onRando(function (d) { if (d.done) load().then(function () { if (d.pct === 100) { st.rmode = st.rmode || {}; st.rmode[d.key.split("#")[0]] = "rando"; save(); } if (view === "game" && curGame) drawGame(curGame); var P2 = PROG[d.key]; if (P2) { P2.pr.style.display = ""; if (d.pct != null) P2.pi.style.width = d.pct + "%"; P2.pm.textContent = d.msg || ""; } });
    var P = PROG[d.key]; if (!P) return; P.pr.style.display = ""; if (d.pct != null) P.pi.style.width = d.pct + "%"; if (d.msg) P.pm.textContent = d.msg; });

  // Fertige Dateien aus Programmen und Webseiten einsammeln, sobald du zurück ins Fenster kommst
  async function collect() {
    if (!RI) return; var changed = false;
    for (var k in RI.state) if (RI.state[k] && RI.state[k].pending) { try { if (await api.randoCheck(k)) changed = true; } catch (e) {} }
    if (changed) { await load(); toast("Neue Randomizer-Version gefunden."); if (view === "game" && curGame) drawGame(curGame); }
  }
  window.addEventListener("focus", collect);
  // Für den Rennraum: dieselben Einstellungen wie auf der Spielseite, ohne Seed (den gibt der Raum vor)
  window.randoPanel = function (t, slot, opt) {
    opt = opt || {}; var g = ALL.find(function (x) { return x.t === t; }); if (!g) return null;
    if (!RI) { load().then(function () { if (opt.redraw) opt.redraw(); }); return el("p", "note", "Lade die Randomizer-Einstellungen …"); }
    var I = info(g), key = t + "#" + (slot | 0); if (!I) return null;
    var o = { hideSeed: true, onChange: opt.onChange, redraw: opt.redraw };
    if (I.type === "cli" && I.tool !== "ctr" && (!I.installed || I.hasCli)) return I.tool === "zora" ? zoraBox(g, key, o) : settingsBox(g, key, I, o);
    if (I.type === "builtin" && RI.defs && RI.defs[I.tool]) { var w = el("div"); w.appendChild(el("p", "note", opt.note || "Diese Einstellungen gibt der Launcher beim Rennstart an " + I.name + " weiter. Seed: der aus dem Raum.")); w.appendChild(settingsBox(g, key, I, o)); return w; }
    return el("p", "note", I.type === "builtin" ? "Die Einstellungen stellt jeder im Spiel selbst ein (Randomizer-Menü), mit dem Seed aus dem Raum." : "Bei " + I.name + " stellt man die Einstellungen im Randomizer-Programm selbst ein.");
  };
  window.randoCurSettings = function (key) { var x = RI && RI.state && RI.state[key] && RI.state[key].settings; return x ? JSON.parse(JSON.stringify(x)) : {}; };

  // ---------- Seeds an Freunde geben (Seite „Freunde“) ----------
  // Geht bei allen Randomizern, denen der Launcher Seed und Einstellungen selbst vorgibt
  function teilbar(I) { return !!I && I.type === "cli" && I.tool !== "ctr" && (!I.installed || I.hasCli); }
  function eintrag(t, slot) {
    var g = ALL.find(function (x) { return x.t === t; }), I = g && info(g); if (!teilbar(I) || !g.slots[slot]) return null;
    var key = t + "#" + slot, R = rstate(key), ok = !!R.set && /^[\w-]{1,32}$/.test(R.seed || "");
    return { g: g, slot: slot, key: key, I: I, name: g.slots.length > 1 && g.slots[slot].l ? g.slots[slot].l : g.t, seed: ok ? String(R.seed) : "", want: ok ? R.want || "" : "", set: ok ? klein(I, R.set) : null, made: R.made || "", file: !!R.file };
  }
  function klein(I, s) { return pclean(I.tool, I.tool === "zora" ? [] : defsOf(I), s); }
  window.randoTeilen = {
    laden: async function (neu) { if (neu || !RI) await load(); return !!RI; }, da: function () { return !!RI; }, eintrag: eintrag, klein: klein,
    // zuletzt gebaute zuerst, dann was man spielen kann
    alle: function () {
      var L = []; ALL.forEach(function (g) { g.slots.forEach(function (_, i) { var e = eintrag(g.t, i); if (e) L.push(e); }); });
      return L.sort(function (a, b) { return !!b.seed - !!a.seed || (a.seed && Date.parse(b.made) - Date.parse(a.made)) || !!b.I.sourceOk - !!a.I.sourceOk; });
    },
    jetzt: async function (e) { await flush(e.key); return klein(e.I, rstate(e.key).settings || {}); }, // Einstellungen von der Spielseite
    nenne: function (I, s) { // Name der Voreinstellung, sonst wie viel geändert ist
      var F = (window.RPRESETS || {})[I.tool], x = JSON.stringify(s), n = Object.keys(s).length, hit = (F ? [["leicht", "Leicht"], ["normal", "Normal"], ["chaos", "Chaos"]].map(function (p) { return { n: p[1], s: F[p[0]] || {} }; }) : []).concat(own(I.tool)).find(function (p) { return JSON.stringify(klein(I, p.s)) === x; });
      return hit ? "Voreinstellung „" + hit.n + "“" : !n ? "Standard-Einstellungen" : I.tool === "zora" ? "Eigene Einstellungen" : n === 1 ? "1 Einstellung geändert" : n + " Einstellungen geändert";
    },
    bauen: async function (e, seed, settings) {
      var r = await api.randoMake(e.key, { seed: seed, settings: settings }); await load(); var x = extern(r);
      if (!x) { st.rmode = st.rmode || {}; st.rmode[e.g.t] = "rando"; if (e.g.slots.length > 1) { st.rslot = st.rslot || {}; st.rslot[e.g.t] = e.slot; } save(); } return x;
    }
  };
  load().then(function () { if (view === "game" && curGame) drawGame(curGame); });
})();
