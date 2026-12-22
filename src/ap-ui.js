/* Archipelago auf der Spielseite: Verbindung eintragen, einrichten, Spiel und PopTracker zusammen starten */
(function () {
  var INFO = {}, PROG = {}, BUSY = {}, seq = 0;
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function infoOf(g) { return INFO[g.t]; }
  function isAp(g) { return !!(st.rmode && st.rmode[g.t] === "ap"); }
  function keyOf(g, I) { var ks = Object.keys(I.keys), k = st.apkey && st.apkey[g.t]; return ks.indexOf(k) >= 0 ? k : ks[0]; }
  async function load(g) { var n = ++seq, i = null; try { i = await api.apInfo(g.t); } catch (e) {} INFO[g.t] = i; if (n === seq && view === "game" && curGame === g) drawGame(g); }
  async function reload(g) { try { D = await api.state(); } catch (e) {} await load(g); }

  // ---------- Spielseite ----------
  var orig = drawGame, forD = null, forT = null;
  drawGame = function (g) {
    orig(g);
    if (forD !== D || forT !== g.t) { forD = D; forT = g.t; load(g); }
    var I = infoOf(g), grid = document.querySelector("#gvsec .lgrid"), pb = $("playBtn"); if (!I || !grid) return;
    if (I.none) { var c = card("sword", "Archipelago"); c.appendChild(el("p", null, I.none)); grid.appendChild(c); return; }
    if (pb) {
      var seg = document.querySelector("#gvsec .modeseg"), on = isAp(g);
      if (!seg) { seg = el("div", "seg modeseg"); seg.appendChild(modeBtn(g, "normal", "Normal")); pb.parentNode.insertBefore(seg, pb); }
      if (on) [].forEach.call(seg.children, function (b) { b.classList.remove("act"); }); else if (!seg.querySelector(".act") && seg.firstChild) seg.firstChild.classList.add("act");
      seg.appendChild(modeBtn(g, "ap", "Archipelago"));
      if (on) { if (!RUN[g.t]) pb.lastChild.textContent = "Mit Archipelago spielen"; pb.disabled = !!RUN[g.t] || !!BUSY[g.t]; pb.onclick = function () { start(g, keyOf(g, I)); }; }
    }
    if (isAp(g)) grid.insertBefore(apCard(g, I), grid.firstChild);
    else {
      var k = I.keys[keyOf(g, I)], s = card("sword", "Archipelago");
      s.appendChild(el("p", null, "Multiworld: Deine Gegenstände sind über die Spiele aller Mitspieler verteilt. PopTracker startet mit und verbindet sich mit demselben Raum."));
      s.appendChild(el("p", "note", "Braucht: " + k.rom.need + (k.rom.state === "ok" ? " (vorhanden)" : k.rom.state === "wrong" ? " (du hast nur andere Versionen)" : " (fehlt noch)")));
      var r = el("div", "row"); r.appendChild(btn("sword", "Archipelago öffnen", "sm", function () { setMode(g, "ap"); })); s.appendChild(r); grid.appendChild(s);
    }
  };
  function setMode(g, m) { st.rmode = st.rmode || {}; st.rmode[g.t] = m; save(); drawGame(g); window.scrollTo(0, 0); }
  function modeBtn(g, m, t) { var b = el("button", m === "ap" ? (isAp(g) ? "act" : "") : isAp(g) ? "" : "act", t); b.type = "button"; b.onclick = function () { setMode(g, m); }; return b; }

  function row() { return el("div", "row"); }
  function act(g, key, fn) { return async function () { try { await fn(); } catch (e) { say(key, "Fehler: " + msg(e)); toast(msg(e)); } }; }
  function apCard(g, I) {
    var key = keyOf(g, I), K = I.keys[key], c = card("sword", "Archipelago"); c.classList.add("rcard");
    var ks = Object.keys(I.keys);
    if (ks.length > 1) {
      var seg = el("div", "seg catseg"); ks.forEach(function (k) {
        var n = +k.split("#")[1], t = I.keys[k].label || (g.slots.length > 1 && g.slots[n] ? g.slots[n].l : "Ship of Harkinian"), b = el("button", "segb" + (k === key ? " on" : ""), t); b.type = "button";
        b.onclick = function () { st.apkey = st.apkey || {}; st.apkey[g.t] = k; save(); drawGame(g); }; seg.appendChild(b); }); c.appendChild(seg);
    }
    if (K.note) c.appendChild(el("p", "note", K.note));

    // Welche ROM wird gebraucht?
    var R = K.rom, box = el("div", "rstat aprom" + (R.state === "ok" ? "" : " bad")), tx = el("div");
    tx.appendChild(el("b", null, R.state === "ok" ? "Spieldatei passt" : R.state === "wrong" ? "Falsche Version der Spieldatei" : "Spieldatei fehlt"));
    tx.appendChild(el("div", null, "Gebraucht wird: " + R.need));
    if (R.state === "ok") tx.appendChild(el("div", null, "Benutzt: " + R.file.split(/[\\/]/).pop()));
    R.have.forEach(function (h) { tx.appendChild(el("div", null, "Vorhanden: " + h.name + " (" + h.why + ")")); });
    if (R.state !== "ok") tx.appendChild(el("div", null, "Der Launcher lädt keine Spieldateien. Leg deine eigene in den Einsortier-Ordner, sie wird dann erkannt."));
    box.appendChild(tx); c.appendChild(box);
    if (R.state !== "ok") { var rr = row(); rr.appendChild(btn("folder", "Einsortier-Ordner öffnen", "sm", function () { api.dirOpen("inbox"); })); c.appendChild(rr); }

    // Verbindung
    c.appendChild(el("h4", null, "1. Raum"));
    var cn = el("div", "apconn"), F = {};
    [["server", "Server-Adresse", "archipelago.gg:38281"], ["slot", "Dein Name im Raum (Slot)", "z. B. Link"], ["pw", "Passwort (nur falls der Raum eins hat)", ""]].forEach(function (x) {
      var l = el("label", null, x[1]), i = el("input"); i.type = x[0] === "pw" ? "password" : "text"; i.placeholder = x[2]; i.value = K.conn[x[0]]; i.spellcheck = false; i.autocomplete = "off"; F[x[0]] = i;
      i.onchange = act(g, key, async function () { var o = {}; o[x[0]] = i.value; var n = await api.apConn(key, o); ["server", "slot", "pw"].forEach(function (z) { if (z === x[0] || F[z].value === K.conn[z]) F[z].value = n[z]; K.conn[z] = n[z]; }); });
      l.appendChild(i); cn.appendChild(l); });
    c.appendChild(cn);
    if (K.ext) {
      c.appendChild(el("div", "path", K.conn.patch ? "Patch-Datei: " + K.conn.patch : "Noch keine Patch-Datei gewählt. Du bekommst sie auf der Raum-Seite neben deinem Namen (Endung " + K.ext + "). Server und Name liest der Launcher daraus aus, wenn sie drinstehen."));
      var pr = row(); pr.appendChild(btn("folderplus", K.conn.patch ? "Andere Patch-Datei wählen" : "Patch-Datei wählen", "sm" + (K.conn.patch ? "" : " go"), act(g, key, async function () { if (await api.apPatch(key)) { toast("Patch-Datei übernommen."); await reload(g); } }))); c.appendChild(pr);
    }

    // Programme
    c.appendChild(el("h4", null, "2. Programme"));
    var pl = el("div", "apparts"), missing = K.parts.filter(function (p) { return !p.ok; });
    K.parts.forEach(function (p) { var d = el("div", p.ok ? "ok" : ""), s = el("span", "st"); if (p.ok) s.innerHTML = ic("check", "s14"); else s.textContent = "–"; d.appendChild(s); d.appendChild(el("span", null, p.name)); d.appendChild(el("small", null, p.ok ? p.version : p.opt ? "fehlt, nur zum Erstellen eigener Räume nötig" : "fehlt")); pl.appendChild(d); });
    c.appendChild(pl);
    var pb = el("div", "eprog"), pi = el("i"); pb.appendChild(pi); pb.style.display = "none"; var pm = el("div", "emsg"); c.appendChild(pb); c.appendChild(pm);
    var old = PROG[key]; PROG[key] = { pb: pb, pi: pi, pm: pm, text: old && old.text, pct: old && old.pct }; if (BUSY[g.t] || old && /^Fehler/.test(old.text || "")) paint(key);
    var ir = row(), busy = !!BUSY[g.t];
    var ib = btn(missing.length ? "download" : "refresh", missing.length ? "Alles einrichten" : "Alles aktualisieren", "sm" + (missing.length ? " go" : ""), function () { work(g, key, function () { return api.apSetup(key, !missing.length); }, "Alles eingerichtet."); }); ib.disabled = busy; ir.appendChild(ib);
    if (K.parts.some(function (p) { return p.id === "world" && p.ok; })) ir.appendChild(btn("folderplus", "Andere Fassung der Spielwelt", "sm", act(g, key, async function () { if (await api.apWorld(key)) { toast("Spielwelt übernommen."); await reload(g); } })));
    c.appendChild(ir);
    if (K.parts.some(function (p) { return p.id === "world"; })) c.appendChild(el("p", "note", "Spielwelt und Raum müssen zusammenpassen: Nimm dieselbe Fassung wie der Host. Der Launcher installiert die neueste."));
    if (missing.some(function (p) { return p.id === "ap"; })) c.appendChild(el("p", "note", "Beim Installieren von Archipelago fragt Windows einmal nach deiner Zustimmung. Das verlangt der offizielle Installer."));

    // ISO vorbereiten
    var step = 3;
    if (K.prep) {
      c.appendChild(el("h4", null, step++ + ". ISO")); c.appendChild(el("div", "path", K.iso ? "Fertig: " + K.iso.split(/[\\/]/).pop() : "Noch keine ISO für Archipelago vorhanden."));
      var zr = row(), zb = btn("sparkle", K.prep, "sm" + (K.iso ? "" : " go"), function () { work(g, key, async function () { var r = await api.apPrep(key); if (r && r.msg) toast(r.msg); }); }); zb.disabled = busy; zr.appendChild(zb);
      zr.appendChild(btn("folderplus", "Fertige ISO wählen", "sm", act(g, key, async function () { if (await api.apIso(key)) await reload(g); }))); c.appendChild(zr);
    }

    // Starten
    c.appendChild(el("h4", null, step + ". Spielen"));
    c.appendChild(el("p", null, K.manual ? "„Mit Archipelago spielen“ startet das Spiel und PopTracker. PopTracker verbindet sich von selbst, im Spiel tippst du die Verbindung einmal ein." : "„Mit Archipelago spielen“ startet das Spiel und PopTracker mit derselben Adresse, demselben Namen und demselben Passwort."));
    if (K.steps.length) { var ol = el("ol"); K.steps.forEach(function (t) { ol.appendChild(el("li", null, t)); }); c.appendChild(ol); }
    if (K.pack.variants.length > 1) {
      var vl = el("div", "apconn"), l = el("label", null, "Ansicht in PopTracker"), se = el("select"); K.pack.variants.forEach(function (v) { var o = el("option", null, v[1]); o.value = v[0]; se.appendChild(o); }); se.value = K.pack.variant;
      se.onchange = function () { K.pack.variant = se.value; api.apVariant(key, se.value); }; l.appendChild(se); vl.appendChild(l); c.appendChild(vl);
    }
    if (K.pack.note) c.appendChild(el("p", "note", K.pack.note));
    var sr = row(), sb = btn("play", "Mit Archipelago spielen", "go", function () { start(g, key); }); sb.disabled = busy || !!RUN[g.t]; sr.appendChild(sb);
    sr.appendChild(btn("grid", "Nur PopTracker starten", "sm", act(g, key, async function () { await api.apTrack(key); toast("PopTracker startet."); }))); c.appendChild(sr);

    // Eigener Raum
    var de = el("details", "rfold"); st.apfold = st.apfold || {}; de.open = !!st.apfold[g.t]; de.addEventListener("toggle", function () { st.apfold[g.t] = de.open; save(); });
    de.appendChild(el("summary", null, "Selbst einen Raum erstellen")); var o2 = el("ol");
    ["Mit „Einstellungen erstellen“ legst du für dein Spiel „" + K.game + "“ eine Einstellungsdatei an. Speichere sie im Players-Ordner. Die Dateien deiner Mitspieler kommen auch dorthin.", "„Multiworld erzeugen“ mischt alles und legt eine .zip-Datei in den Ausgabe-Ordner.", "Lade die .zip auf archipelago.gg hoch und erstelle dort einen Raum. Auf der Raum-Seite stehen Adresse, Namen und Patch-Dateien."].forEach(function (t) { o2.appendChild(el("li", null, t)); }); de.appendChild(o2);
    var tr = row(); [["Einstellungen erstellen", function () { return api.apTool("options"); }], ["Players-Ordner", function () { return api.apFolder("players"); }], ["Multiworld erzeugen", function () { return api.apTool("generate"); }], ["Ausgabe-Ordner", function () { return api.apFolder("output"); }], ["archipelago.gg", function () { return api.open("https://archipelago.gg/uploads"); }], ["Archipelago öffnen", function () { return api.apTool("launcher"); }]].forEach(function (x) { tr.appendChild(btn(/Ordner/.test(x[0]) ? "folder" : "external", x[0], "sm", act(g, key, x[1]))); });
    de.appendChild(tr); c.appendChild(de);
    var ln = el("p", "note"); ln.appendChild(document.createTextNode("Projektseiten: ")); [["Archipelago", "https://archipelago.gg"], ["PopTracker", "https://poptracker.github.io"]].concat(K.links).forEach(function (x, i) { if (i) ln.appendChild(document.createTextNode(" · ")); var a = el("a", null, x[0]); a.href = "#"; a.onclick = function (e) { e.preventDefault(); api.open(x[1]); }; ln.appendChild(a); }); c.appendChild(ln);
    return c;
  }

  // ---------- Aktionen ----------
  function paint(key) { var P = PROG[key]; if (!P) return; P.pm.textContent = P.text || ""; P.pb.style.display = P.pct != null ? "" : "none"; if (P.pct != null) P.pi.style.width = P.pct + "%"; }
  function say(key, text, pct) { var P = PROG[key] = PROG[key] || {}; P.text = text; P.pct = pct; if (P.pm) paint(key); }
  api.onAp(function (d) { say(d.key, d.msg, d.pct); });
  async function work(g, key, fn, ok) {
    if (BUSY[g.t]) return; BUSY[g.t] = 1; say(key, "Einen Moment …"); drawGame(g);
    try { await fn(); if (ok) toast(ok); say(key, ""); } catch (e) { say(key, "Fehler: " + msg(e)); toast(msg(e)); }
    delete BUSY[g.t]; await reload(g);
  }
  function start(g, key) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // noch offene Eingabe übernehmen
    setTimeout(function () { work(g, key, async function () { var r = await api.apStart(key); toast(r && r.popErr ? "Das Spiel startet, PopTracker nicht: " + r.popErr : g.t + " und PopTracker starten …"); }); }, 60);
  }
  // „Spielen“ in der Bibliothek (Doppelklick) nimmt die zuletzt gewählte Art
  var play0 = play;
  play = async function (g, slot, m, opt) {
    if (m || opt || !isAp(g)) return play0(g, slot, m, opt);
    if (!infoOf(g)) { try { INFO[g.t] = await api.apInfo(g.t); } catch (e) {} } var I = infoOf(g); if (!I || !I.keys) return play0(g, slot, m, opt);
    if (view !== "game" || curGame !== g) show("game", g); start(g, slot != null && I.keys[g.t + "#" + slot] ? g.t + "#" + slot : keyOf(g, I));
  };
  window.addEventListener("focus", function () { if (view === "game" && curGame && isAp(curGame) && !BUSY[curGame.t] && !(document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName))) load(curGame); });
  if (view === "game" && curGame) drawGame(curGame);
})();
