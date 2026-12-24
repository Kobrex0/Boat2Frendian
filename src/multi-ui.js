/* Multiworld: mehrere Spiele auswählen, zu einem Randomizer mischen und allein durchspielen */
(function () {
  var I = null, LIVE = null, BUSY = null, PROG = { text: "", pct: null }, OPT = {}, seq = 0, sure = null;
  function dr() { var m = st.mw = st.mw || {}; m.keys = m.keys || []; m.opts = m.opts || {}; return m; }
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function row() { return el("div", "row"); }
  function gOf(t) { return ALL.find(function (g) { return g.t === t; }); }
  function thumb(t) { var g = gOf(t), src = g && cover(g), d = el("span", "onthumb"); d.innerHTML = ic("sword", "s18"); if (src) { var im = el("img"); im.alt = ""; im.draggable = false; im.onerror = function () { im.remove(); }; im.src = src; d.appendChild(im); } return d; }
  function line(ok, t) { var p = el("div", "need" + (ok === true ? " ok" : ok === false ? " bad" : "")); p.innerHTML = ic(ok === true ? "check" : ok === false ? "alert" : "info", "s14"); p.appendChild(el("span", null, t)); return p; }
  async function load() { var n = ++seq; try { var i = await api.mwInfo(); if (n !== seq) return; I = i; LIVE = i.live; } catch (e) { if (n !== seq) return; I = { err: msg(e), games: [], worlds: [] }; } draw(true); }
  // Neu zeichnen, ohne eine Eingabe zu unterbrechen
  function draw(soft) { if (view !== "mw") return; var a = document.activeElement; if (soft && a && $("mwsec").contains(a) && /INPUT|SELECT/.test(a.tagName)) { a.addEventListener("blur", function () { setTimeout(function () { draw(true); }, 50); }, { once: true }); return; } page(); }
  window.drawMulti = function () { page(); load(); };

  // Eine Aufgabe zur Zeit, mit Fortschritt
  async function work(what, fn, ok) {
    if (BUSY) return toast("Bitte kurz warten, es läuft noch etwas."); BUSY = what; PROG = { text: "Einen Moment …", pct: null }; page(); var good = false;
    try { var r = await fn(); good = true; if (ok) toast(typeof ok === "function" ? ok(r) : ok); PROG = { text: "", pct: null }; } catch (e) { PROG = { text: "Fehler: " + msg(e), pct: null, bad: true }; toast(msg(e)); }
    BUSY = null; try { D = await api.state(); } catch (e) {} await load(); return good;
  }
  function paint() { var m = $("mwMsg"), b = $("mwBar"); if (!m) return; m.textContent = PROG.text || ""; m.className = "emsg" + (PROG.bad ? " warn" : ""); b.style.display = PROG.pct == null ? "none" : ""; if (PROG.pct != null) b.firstChild.style.width = PROG.pct + "%"; }
  function progress(p) { var b = el("div", "eprog"); b.id = "mwBar"; b.appendChild(el("i")); var m = el("div", "emsg"); m.id = "mwMsg"; m.setAttribute("role", "status"); p.appendChild(b); p.appendChild(m); setTimeout(paint, 0); paint0(b, m); }
  function paint0(b, m) { m.textContent = PROG.text || ""; if (PROG.bad) m.className = "emsg warn"; b.style.display = PROG.pct == null ? "none" : ""; if (PROG.pct != null) b.firstChild.style.width = PROG.pct + "%"; }
  api.onAp(function (d) { if (!BUSY) return; PROG.text = d.msg; PROG.pct = d.pct; paint(); });
  api.onMw(function (l) { LIVE = l; draw(true); });

  function page() {
    var V = $("mwsec"), m = dr(), y = window.scrollY; V.innerHTML = "";
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Multiworld"));
    tl.appendChild(el("p", null, "Ein Randomizer über mehrere Spiele, für dich allein: Eine Truhe in dem einen Spiel kann einen Gegenstand für ein anderes enthalten. Er kommt dort von selbst an.")); top.appendChild(tl); V.appendChild(top);
    if (!I) { V.appendChild(el("p", "emsg", "Lade …")); return; }
    if (I.err) V.appendChild(line(false, I.err));
    var W = I.worlds, cur = W.find(function (w) { return w.id === m.tab; }) || (m.tab === "neu" ? null : W.find(function (w) { return w.id === I.last; }) || W[0]);
    if (W.length) {
      var tabs = el("div", "row ontabs mwtabs"); W.forEach(function (w) { tabs.appendChild(tab(LIVE && LIVE.id === w.id ? "play" : "layers", w.name, cur === w, w.id)); }); tabs.appendChild(tab("plus", "Neue Multiworld", !cur, "neu")); V.appendChild(tabs);
    }
    if (cur) worldPage(V, cur); else makePage(V); window.scrollTo(0, y);
  }
  function tab(i, t, on, id) { var b = btn(i, t, "sm" + (on ? " on" : ""), function () { dr().tab = id; sure = null; if (!BUSY) PROG = { text: "", pct: null }; save(); page(); }); b.setAttribute("aria-pressed", on ? "true" : "false"); return b; }

  /* ---------- Welt spielen ---------- */
  function worldPage(V, w) {
    var on = !!LIVE && LIVE.id === w.id, S = on ? LIVE.slots : {}, prog = function (g) { return S[g.slot] && S[g.slot].all ? [S[g.slot].done, S[g.slot].all, S[g.slot].goal] : g.prog; };
    var won = w.games.filter(function (g) { var p = prog(g); return p && p[2]; }).length, all = won === w.games.length;
    var bar = el("div", "onbar" + (on ? " ok" : "")), bi = el("span", "onbi"), bt = el("div", "onbt"); bi.innerHTML = ic(all ? "trophy" : on ? "check" : "info", "s18"); bar.appendChild(bi);
    bt.appendChild(el("b", null, all ? "Geschafft! Alle Spiele sind durchgespielt." : won + " von " + w.games.length + " Spielen durchgespielt"));
    bt.appendChild(el("p", null, on ? "Die Spiele sind verbunden. Lass den Launcher offen, solange du spielst: Er schickt die Gegenstände weiter." : "Starte einfach ein Spiel, die Verbindung baut der Launcher selbst auf.")); bar.appendChild(bt);
    if (on) { var sb = btn("stop", "Verbindung beenden", "", function () { work("stop", function () { return api.mwStop(); }); }); sb.disabled = !!BUSY; bar.appendChild(sb); } V.appendChild(bar);
    if (PROG.text) { var pc = el("div", "mwprog"); progress(pc); V.appendChild(pc); }
    var grid = el("div", "onroom"), L = el("div", "oncol"), R = el("div", "oncol onside"); grid.appendChild(L); grid.appendChild(R); V.appendChild(grid);
    w.games.forEach(function (g) {
      var c = el("div", "lcard mwgame"), t = el("div", "mwinfo"), p = prog(g), act = el("div", "mwact"); c.appendChild(thumb(g.title)); t.appendChild(el("b", null, g.name));
      var pb = el("div", "eprog"), pi = el("i"); pi.style.width = (p && p[1] ? Math.round(p[0] / p[1] * 100) : 0) + "%"; pb.appendChild(pi); t.appendChild(pb);
      t.appendChild(el("small", p && p[2] ? "good" : null, p ? (p[2] ? "Durchgespielt · " : "") + p[0] + " von " + p[1] + " Orten gefunden" : "Noch nicht gestartet"));
      if (g.steps.length) { var de = el("details", "mwhow"); de.appendChild(el("summary", null, "So geht’s")); var ol = el("ol"); g.steps.forEach(function (x) { ol.appendChild(el("li", null, x)); }); if (g.manual && w.port) ol.appendChild(el("li", null, "Server: 127.0.0.1:" + w.port + ", Name: " + g.slot + ", kein Passwort.")); de.appendChild(ol); t.appendChild(de); }
      c.appendChild(t);
      if (g.prep && !g.iso) { var z = btn("sparkle", g.prep, "go", function () { work("prep", function () { return api.mwPrep(w.id, g.key); }, function (r) { return r && r.msg || "Die ISO ist fertig."; }); }); z.disabled = !!BUSY; act.appendChild(z); }
      else { var b = btn("play", g.running ? "Läuft" : "Spielen", "go", function () { work("start", function () { return api.mwStart(w.id, g.key); }, function (r) { return r && r.popErr ? "Das Spiel startet, der Tracker nicht: " + r.popErr : g.name + " startet …"; }); }); b.disabled = !!BUSY || g.running; act.appendChild(b); }
      var tb = btn("grid", "Tracker", "sm", function () { work("track", function () { return api.mwTrack(w.id, g.key); }, "PopTracker startet."); }); tb.disabled = !!BUSY; act.appendChild(tb); c.appendChild(act); L.appendChild(c);
    });
    var fc = card("route", "Verschickte Gegenstände"), feed = (on ? LIVE.feed : w.feed) || [], fl = el("div", "mwfeed"), nm = {}; w.games.forEach(function (g) { nm[g.slot] = g.name; });
    if (!feed.length) fl.appendChild(el("p", "note", "Noch nichts gefunden."));
    feed.slice().reverse().forEach(function (f) { var d = el("div", f.from !== f.to ? "x" : ""); d.appendChild(el("b", null, f.item)); d.appendChild(el("span", null, f.from === f.to ? "in " + (nm[f.from] || f.from) + " gefunden" : (nm[f.from] || f.from) + " → " + (nm[f.to] || f.to))); d.appendChild(el("small", null, f.loc)); fl.appendChild(d); }); fc.appendChild(fl); R.appendChild(fc);
    var oc = card("settings", "Diese Multiworld"), ni = el("input", "zin"); ni.value = w.name; ni.maxLength = 40; ni.setAttribute("aria-label", "Name der Multiworld"); ni.onchange = async function () { try { await api.mwRename(w.id, ni.value); } catch (e) { toast(msg(e)); } load(); }; oc.appendChild(ni);
    oc.appendChild(el("p", "note", "Erstellt am " + fmtDate(w.created) + ". Hast du ein Spiel durch, gehen alle Gegenstände, die darin noch für andere Spiele liegen, von selbst raus.")); var r = row();
    if (w.spoiler) r.appendChild(btn("book", "Lösung ansehen", "sm", function () { api.mwSpoiler(w.id); })); r.appendChild(btn("folder", "Ordner", "sm", function () { api.mwFolder(w.id); }));
    var del = btn("trash", sure === w.id ? "Wirklich löschen?" : "Löschen", "sm", function () { if (sure !== w.id) { sure = w.id; return page(); } sure = null; work("del", function () { return api.mwDelete(w.id); }, "Multiworld gelöscht. Die Spielstände bleiben im Saves-Ordner."); }); del.disabled = !!BUSY; r.appendChild(del); oc.appendChild(r); R.appendChild(oc);
  }

  /* ---------- Neue Welt ---------- */
  function makePage(V) {
    var m = dr(), G = I.games; m.keys = m.keys.filter(function (k) { return G.some(function (g) { return g.key === k && g.rom === "ok"; }); });
    var grid = el("div", "onmake mwmake"), L = el("div", "ongames"), P = card("layers", "Deine Auswahl"); P.classList.add("onpick"); grid.appendChild(L); grid.appendChild(P); V.appendChild(grid);
    [["Bereit", G.filter(function (g) { return g.rom === "ok"; }), "Klick alle Spiele an, die verbunden werden sollen."], ["Hier fehlt die passende Spieldatei", G.filter(function (g) { return g.rom !== "ok"; }), "Der Randomizer braucht genau die genannte Version. Leg sie in den Einsortier-Ordner."]].forEach(function (s) {
      if (!s[1].length) return; var h = el("h3", "lib-h", s[0]); h.appendChild(el("small", null, s[2])); L.appendChild(h); var t = el("div", "ontiles"); L.appendChild(t);
      s[1].forEach(function (g) {
        var ok = g.rom === "ok", on = m.keys.indexOf(g.key) >= 0, b = el("button", "ontile" + (on ? " on" : "") + (ok ? "" : " mwoff")), x = el("span", "ontx"), f = el("span", "onft"), a = el("span", ok ? "ok" : "bad"); b.type = "button"; b.dataset.k = g.key; b.disabled = !!BUSY || !ok; b.setAttribute("aria-pressed", on ? "true" : "false");
        b.appendChild(thumb(g.title)); x.appendChild(el("b", null, g.name));
        if (ok) { a.innerHTML = on ? ic("check", "s14") : ""; a.appendChild(document.createTextNode(on ? "Ausgewählt" : g.missing.length ? "Wird beim Erstellen eingerichtet" : "Eingerichtet")); if (!on) a.className = ""; } else a.textContent = (g.rom === "wrong" ? "Andere Version vorhanden. " : "") + "Gebraucht: " + g.need;
        f.appendChild(a); x.appendChild(f); b.appendChild(x); b.onclick = function () { var i = m.keys.indexOf(g.key); if (i >= 0) m.keys.splice(i, 1); else m.keys.push(g.key); if (OPT.open === g.key) OPT.open = null; save(); page(); var n = document.querySelector('#mwsec [data-k="' + CSS.escape(g.key) + '"]'); if (n) n.focus({ preventScroll: true }); }; t.appendChild(b);
      });
      if (s[1][0].rom !== "ok") { var r = row(); r.appendChild(btn("folder", "Einsortier-Ordner öffnen", "sm", function () { api.dirOpen("inbox"); })); L.appendChild(r); }
    });
    // rechts: Auswahl, Einstellungen, erstellen
    var sel = m.keys.map(function (k) { return G.find(function (g) { return g.key === k; }); }), miss = {}; if (!sel.length) P.appendChild(el("p", "note", "Noch kein Spiel gewählt. Nimm mindestens zwei."));
    sel.forEach(function (g) {
      var n = Object.keys(m.opts[g.key] || {}).length, d = el("div", "mwsel"); d.appendChild(el("b", null, g.name)); d.appendChild(el("small", null, n ? n + (n === 1 ? " Einstellung" : " Einstellungen") + " geändert" : "Voreinstellung"));
      var b = btn("settings", "Einstellungen", "sm" + (OPT.open === g.key ? " on" : ""), function () { openOpts(g); }); b.disabled = !!BUSY; d.appendChild(b); P.appendChild(d); g.missing.forEach(function (x) { miss[x] = 1; }); if (g.web) miss.web = 1; });
    var web = miss.web; delete miss.web;
    if (Object.keys(miss).length) P.appendChild(line(null, "Wird vorher automatisch geladen: " + Object.keys(miss).join(", ") + "." + (miss.Archipelago ? " Windows fragt dabei einmal nach deiner Zustimmung." : "")));
    if (web) P.appendChild(line(null, "Twilight Princess: Die ISO gibt es nur über die Webseite des Projekts, der Launcher führt dich hin."));
    var ni = el("input", "zin"); ni.placeholder = "Name, z. B. Winter-Abenteuer"; ni.maxLength = 40; ni.value = m.name || ""; ni.setAttribute("aria-label", "Name der Multiworld"); ni.oninput = function () { m.name = ni.value; save(); }; if (sel.length) { P.appendChild(el("div", "onlbl", "Name (freiwillig)")); P.appendChild(ni); }
    var go = btn("sparkle", BUSY === "make" ? "Wird erstellt …" : "Multiworld erstellen", "go onbig", function () { var keys = m.keys.slice(), o = {}; keys.forEach(function (k) { o[k] = m.opts[k] || {}; }); OPT.open = null; work("make", async function () { var id = await api.mwCreate({ keys: keys, opts: o, name: m.name }); m.tab = id; m.name = ""; save(); }, "Deine Multiworld ist fertig."); }); go.id = "mwGo"; go.disabled = !!BUSY || sel.length < 2; P.appendChild(go); progress(P);
    if (OPT.open && m.keys.indexOf(OPT.open) >= 0) L.insertBefore(optCard(sel.find(function (g) { return g.key === OPT.open; })), L.firstChild);
  }

  /* ---------- Einstellungen eines Spiels ---------- */
  var DE = { goal: "Ziel", logic: "Logik", logic_rules: "Logik", accessibility: "Erreichbarkeit", progression_balancing: "Fortschritt ausgleichen", death_link: "Death Link (stirbst du, sterben alle offenen Spiele)", difficulty: "Schwierigkeit", hard_mode: "Schwerer Modus", required_dungeons: "Nötige Dungeons", mode: "Anfang des Spiels", music: "Musik" };
  var GR = { "Game Options": "Allgemein", "Item & Location Options": "Gegenstände und Orte", "Goal": "Ziel", "Goal Options": "Ziel", "General": "Allgemein", "Logic Options": "Logik", "Logic Settings": "Logik", "Item Pool": "Gegenstände", "Timesavers": "Zeit sparen", "Difficulty": "Schwierigkeit", "Difficulty Options": "Schwierigkeit", "Hints": "Hinweise", "Hint Options": "Hinweise", "Starting Items": "Startausrüstung", "Cosmetics": "Aussehen", "Cosmetic Options": "Aussehen" };
  function nice(k) { var s = String(k).replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); }
  function vname(v) { return v === "true" ? "An" : v === "false" ? "Aus" : v === "random" ? "Zufall" : v === "full" ? "Alles erreichbar" : v === "minimal" ? "Nur das Nötige erreichbar" : nice(v); }
  function openOpts(g) {
    if (OPT.open === g.key) { OPT.open = null; return page(); }
    var show = function () { OPT.open = g.key; page(); var c = $("mwOpts"); if (c) c.scrollIntoView({ block: "start", behavior: "smooth" }); };
    var get = async function () { OPT[g.key] = await api.mwOptions(g.key); };
    if (OPT[g.key] && OPT[g.key].groups) return show();
    work("opts", async function () { await get(); if (OPT[g.key].missing) { await api.mwSetup([g.key]); await get(); } }).then(function (ok) { if (ok && OPT[g.key] && OPT[g.key].groups) show(); });
  }
  function optCard(g) {
    var c = card("settings", "Einstellungen: " + g.name), m = dr(), sel = m.opts[g.key] = m.opts[g.key] || {}, O = OPT[g.key]; c.id = "mwOpts"; c.classList.add("mwopts"); if (!O || !O.groups) return c;
    c.appendChild(el("p", "note", "Die Namen und Erklärungen kommen vom Randomizer-Projekt und sind englisch. Was du nicht änderst, bleibt auf der Voreinstellung."));
    var set = function (x, v, l) { if (v == null || v === x.def) delete sel[x.k]; else sel[x.k] = v; l.classList.toggle("chg", x.k in sel); save(); };
    O.groups.forEach(function (gr, gi) {
      var de = el("details", "rfold"), n = gr.opts.filter(function (x) { return x.k in sel; }).length; OPT.fold = OPT.fold || {}; var fk = g.key + gr.name; de.open = fk in OPT.fold ? OPT.fold[fk] : gi === 0; de.addEventListener("toggle", function () { OPT.fold[fk] = de.open; });
      de.appendChild(el("summary", null, (GR[gr.name] || gr.name) + (n ? " (" + n + " geändert)" : ""))); var bx = el("div", "mwolist");
      gr.opts.forEach(function (x) {
        var l = el("label", "mwopt" + (x.k in sel ? " chg" : "")), t = el("span"), v = x.k in sel ? sel[x.k] : x.def, s = el("select"), w = el("span", "mwval"); t.appendChild(el("b", null, DE[x.k] || nice(x.k)));
        var doc = x.doc.replace(/\*\*/g, "").replace(/\n\s*\n/g, "\n"); if (doc) { t.appendChild(el("small", null, doc.length > 220 ? doc.slice(0, 218).replace(/\s+\S*$/, "") + " …" : doc)); l.title = doc; }
        var add = function (val, txt) { var o = el("option", null, txt + (val === x.def ? " (Voreinstellung)" : "")); o.value = val; s.appendChild(o); };
        if (x.vals) { x.vals.forEach(function (z) { add(z, vname(z)); }); if (x.vals.indexOf("random") < 0) add("random", "Zufall"); s.value = v; s.onchange = function () { set(x, s.value, l); }; w.appendChild(s); }
        else {
          var num = el("input"), isN = /^-?\d+$/.test(v); num.type = "number"; num.min = x.min; num.max = x.max; num.title = x.min + " bis " + x.max; num.value = isN ? v : /^-?\d+$/.test(x.def) ? x.def : x.min;
          var put = function () { var z = Math.max(x.min, Math.min(x.max, Math.round(+num.value || 0))); num.value = z; set(x, String(z), l); };
          x.named.forEach(function (z) { add(z[0], vname(z[0]) + (z[1] ? " = " + z[1] : "")); }); add("random", "Zufall"); s.appendChild(new Option("Zahl (" + x.min + " bis " + x.max + ")", "#")); s.value = isN ? "#" : v;
          num.style.display = isN ? "" : "none"; num.onchange = put; s.onchange = function () { num.style.display = s.value === "#" ? "" : "none"; if (s.value === "#") put(); else set(x, s.value, l); }; w.appendChild(s); w.appendChild(num);
        }
        l.appendChild(t); l.appendChild(w); bx.appendChild(l);
      }); de.appendChild(bx); c.appendChild(de);
    });
    var r = row(); r.appendChild(btn("check", "Fertig", "sm go", function () { OPT.open = null; page(); })); r.appendChild(btn("undo", "Alles auf Voreinstellung", "sm", function () { m.opts[g.key] = {}; save(); page(); })); c.appendChild(r); return c;
  }
  window.addEventListener("focus", function () { if (view === "mw" && !BUSY) load(); });
  if (view === "mw") window.drawMulti();
})();
