/* Mods auf der Spielseite: hinzufügen, an und aus, Reihenfolge, „Mit Mods spielen“ */
(function () {
  var INFO = {}, BUSY = {}, seq = 0;
  // So lädt das jeweilige Spiel seine Mods
  var HOW = {
    ship: "Dieses Spiel hat einen eingebauten Mod-Loader. Der Launcher legt die eingeschalteten Mods hinein und schaltet sie im Spiel frei.",
    dusk: "Mods laufen hier über Dusklight, einen PC-Port von Twilight Princess mit eingebautem Mod-Loader. Er nutzt deine GameCube- oder Wii-Disc und eigene Spielstände. Ohne Mods startet das Spiel weiter in Dolphin.",
    dolphin: "Dolphin lädt Riivolution-Mods und Textur-Pakete selbst. Deine Disc bleibt unverändert.",
    azahar: "Azahar lädt Mods aus einem eigenen Ordner. Der Launcher füllt ihn beim Start und räumt ihn danach wieder auf.",
    cemu: "Cemu lädt Mods als Graphic Packs. Der Launcher schaltet sie nur für „Mit Mods spielen“ ein.",
    rom: "Für dieses Spiel gibt es keinen Mod-Loader. Mods sind hier ROM-Hacks: Der Launcher wendet sie auf eine Kopie deiner Spieldatei an, das Original bleibt unverändert. Jeder ROM-Hack hat eigene Spielstände."
  };
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function isMods(g) { return !!(st.rmode && st.rmode[g.t] === "mods") && !D.cfg.custom[g.t]; }
  function usable(I) { return I && I.kind; }
  async function load(g) { var n = ++seq, i = null; try { i = await api.modsInfo(g.t); } catch (e) { console.error(e); } INFO[g.t] = i; if (i && i.adopted) toast((i.adopted === 1 ? "Ein Mod" : i.adopted + " Mods") + " aus dem Programmordner übernommen."); if (n === seq && view === "game" && curGame === g) drawGame(g); }
  function slotOf(g, I) { var i = st.modslot && st.modslot[g.t] || 0; return I.slots[i] ? i : 0; }
  function setMode(g, m) { st.rmode = st.rmode || {}; st.rmode[g.t] = m; save(); drawGame(g); window.scrollTo(0, 0); }

  var orig = drawGame, forD = null, forT = null;
  drawGame = function (g) {
    orig(g);
    if (forD !== D || forT !== g.t) { forD = D; forT = g.t; load(g); }
    var I = INFO[g.t], grid = document.querySelector("#gvsec .lgrid"), pb = $("playBtn"); if (!usable(I) || !grid) return;
    var on = isMods(g);
    if (pb) {
      var seg = document.querySelector("#gvsec .modeseg");
      if (!seg) { seg = el("div", "seg modeseg"); var nb = el("button", "act", "Normal"); nb.type = "button"; nb.onclick = function () { setMode(g, "normal"); }; seg.appendChild(nb); pb.parentNode.insertBefore(seg, pb); }
      if (on) [].forEach.call(seg.children, function (b) { b.classList.remove("act"); });
      var mb = el("button", on ? "act" : "", "Mit Mods"); mb.type = "button"; mb.onclick = function () { setMode(g, "mods"); }; seg.appendChild(mb);
      if (on) { if (!RUN[g.t]) pb.lastChild.textContent = "Mit Mods spielen"; pb.disabled = !!RUN[g.t] || !!BUSY[g.t]; pb.onclick = function () { start(g, slotOf(g, I)); }; }
    }
    if (on) return grid.insertBefore(modCard(g, I), grid.firstChild);
    var all = I.slots.reduce(function (n, s) { return n + s.mods.length; }, 0), c = card("layers", "Mods");
    c.appendChild(el("p", null, HOW[I.kind])); c.appendChild(el("p", "note", all ? all + (all === 1 ? " Mod vorhanden." : " Mods vorhanden.") : "Noch keine Mods vorhanden."));
    var r = el("div", "row"); r.appendChild(btn("layers", "Mods öffnen", "sm", function () { setMode(g, "mods"); })); c.appendChild(r); grid.appendChild(c);
  };

  // Mit Erfolg oder Fehler danach immer den echten Stand zeigen
  async function change(g, fn) { try { await fn(); } catch (e) { toast(msg(e)); } await load(g); }
  function modCard(g, I) {
    var si = slotOf(g, I), S = I.slots[si], c = card("layers", "Mods"); c.classList.add("rcard");
    if (I.slots.length > 1) { var ss = el("div", "seg catseg"); I.slots.forEach(function (s, i) { var b = el("button", "segb" + (i === si ? " on" : ""), s.label); b.type = "button"; b.onclick = function () { st.modslot = st.modslot || {}; st.modslot[g.t] = i; save(); drawGame(g); }; ss.appendChild(b); }); c.appendChild(ss); }
    c.appendChild(el("p", null, HOW[I.kind]));
    c.appendChild(el("p", "note", "Passt: " + I.files + (I.hd ? ". HD-Pakete für Mesen gehen auch." : ".")));
    if (S.mods.length) {
      var L = el("div", "modlist"), names = S.mods.map(function (m) { return m.name; });
      S.mods.forEach(function (m, i) { L.appendChild(modRow(g, I, S, m, i, names)); }); c.appendChild(L);
      if (S.mods.length > 1 && I.kind !== "dusk") c.appendChild(el("p", "note", "Ändern zwei Mods dasselbe, gewinnt der obere."));
    } else c.appendChild(el("div", "rstat", I.kind === "dusk" ? "Noch keine Mods vorhanden. In Dusklight kannst du auch direkt nach Mods suchen, sie erscheinen dann hier." : "Noch keine Mods vorhanden."));
    if (I.ukmm) {
      var U = D.cfg.emuPaths.ukmm, u = el("div", "rstat"); u.appendChild(el("b", null, "Mods im Format .bnp"));
      u.appendChild(el("span", null, "Die meisten Breath-of-the-Wild-Mods brauchen den Mod-Manager UKMM, der sie zusammenführt. Stell in den UKMM-Einstellungen für Wii U als Ausgabe-Ordner (Deploy) den Mods-Ordner dieses Spiels ein, wähle die Ordner-Variante mit Namen und schalte die rules.txt für Cemu ein. Nach dem Deploy erscheint das Ergebnis hier als ein Mod."));
      var ur = el("div", "row"); ur.appendChild(btn(U ? "external" : "download", U ? "UKMM öffnen" : "UKMM installieren", "sm", async function () { try { if (U) await api.emuOpen("ukmm"); else { this.disabled = true; toast("UKMM wird installiert …"); await install("ukmm"); drawGame(g); } } catch (e) { toast(msg(e)); drawGame(g); } })); u.appendChild(ur); c.appendChild(u);
    }
    if (S.ownShow) { var ol = el("label", "modown"), oc = el("input"); oc.type = "checkbox"; oc.checked = S.own; oc.onchange = function () { change(g, function () { return api.modsSet(S.key, { own: oc.checked }); }); }; ol.appendChild(oc); ol.appendChild(el("span", null, "Eigener Spielstand für „Mit Mods“ (dein normaler Spielstand bleibt unberührt)")); c.appendChild(ol); }
    var r = el("div", "row"), busy = !!BUSY[g.t];
    function add(folder) { return async function () { BUSY[g.t] = 1; drawGame(g); try { var x = await api.modsAdd(S.key, folder); if (x) toast((x.n ? x.n + (x.n === 1 ? " Mod" : " Mods") + " hinzugefügt. " : "") + x.err.join(" ")); } catch (e) { toast(msg(e)); } delete BUSY[g.t]; await load(g); }; }
    [btn("folderplus", busy ? "Einen Moment …" : "Mods hinzufügen", "sm go", add(false)), btn("folderplus", "Ordner hinzufügen", "sm", add(true))].forEach(function (b) { b.disabled = busy; r.appendChild(b); });
    r.appendChild(btn("folder", "Mods-Ordner öffnen", "sm", function () { api.modsOpen(S.key); }));
    I.links.forEach(function (l) { r.appendChild(btn("external", l.name, "sm", function () { api.open(l.url); })); });
    c.appendChild(r);
    if (I.kind === "dusk") c.appendChild(el("p", "note", "Dusklight-Mods können Programmcode enthalten. Nimm nur Mods aus Quellen, denen du vertraust."));
    if (I.kind === "ship") c.appendChild(el("p", "note", "Normales Spiel, Koop und Rennen starten immer ohne Mods."));
    return c;
  }
  function modRow(g, I, S, m, i, names) {
    var d = el("div", "modrow" + (m.bad ? " bad" : "") + (m.on ? "" : " off")), cb = el("input"), t = el("div", "mt"), b = el("div", "mb");
    cb.type = "checkbox"; cb.checked = m.on; cb.disabled = !!m.bad; cb.setAttribute("aria-label", m.title + " einschalten"); cb.onchange = function () { change(g, function () { return api.modsSet(S.key, { name: m.name, on: cb.checked }); }); }; d.appendChild(cb);
    t.appendChild(el("b", null, m.title)); t.appendChild(el("small", null, m.bad || m.label)); d.appendChild(t);
    function mv(by, cls, lb) { var x = btn("left", "", "sm " + cls, function () { var o = names.slice(); o.splice(i, 1); o.splice(i + by, 0, m.name); change(g, function () { return api.modsSet(S.key, { order: o }); }); }); x.title = lb; x.setAttribute("aria-label", m.title + ": " + lb); x.disabled = i + by < 0 || i + by >= names.length; return x; }
    if (names.length > 1 && I.kind !== "dusk") { b.appendChild(mv(-1, "up", "nach oben")); b.appendChild(mv(1, "down", "nach unten")); }
    var del = btn("trash", "", "sm", function () { change(g, async function () { await api.modsDel(S.key, m.name); toast("„" + m.title + "“ liegt jetzt im Papierkorb."); }); }); del.title = "In den Papierkorb"; del.setAttribute("aria-label", m.title + " in den Papierkorb"); b.appendChild(del); d.appendChild(b);
    if (m.on && m.opts.length) { var o = el("div", "modopts"); m.opts.forEach(function (p) { var l = el("label", null, p.name), se = el("select"); ["Aus"].concat(p.choices).forEach(function (n, k) { var x = el("option", null, n); x.value = k; se.appendChild(x); }); se.value = p.v; se.onchange = function () { change(g, function () { return api.modsSet(S.key, { name: m.name, opt: p.k, choice: +se.value }); }); }; l.appendChild(se); o.appendChild(l); }); d.appendChild(o); }
    return d;
  }

  async function start(g, slot) {
    if (RUN[g.t]) return toast(g.t + " läuft bereits."); if (BUSY[g.t]) return;
    var I = INFO[g.t], emu = I.kind === "dusk" ? "dusklight" : g.emu;
    BUSY[g.t] = 1; if (view === "game" && curGame === g) drawGame(g);
    try {
      if (!noRom(g) && !D.cfg.files[g.t + "#" + slot]) toast("Ordne zuerst deine Spieldatei zu.");
      else { if (!D.cfg.emuPaths[emu]) { toast(D.emus[emu].name + " wird installiert …"); await install(emu); }
        await api.launch(g.t, slot, "mods"); toast(g.t + " startet mit Mods …"); }
    } catch (e) { toast(msg(e)); }
    delete BUSY[g.t]; await load(g);
  }
  // „Spielen“ in der Bibliothek (Doppelklick) nimmt die zuletzt gewählte Art
  var play0 = play;
  play = async function (g, slot, m, opt) {
    if (m || opt || !isMods(g)) return play0(g, slot, m, opt);
    if (!INFO[g.t]) { try { INFO[g.t] = await api.modsInfo(g.t); } catch (e) {} } if (!usable(INFO[g.t])) return play0(g, slot, m, opt);
    if (slot === undefined && g.slots.length > 1) { show("game", g); return toast("Wähle auf der Spielseite, welches Oracle-Spiel du starten willst."); }
    return start(g, slot || 0);
  };
  window.addEventListener("focus", function () { if (view === "game" && curGame && isMods(curGame) && !BUSY[curGame.t] && !(document.activeElement && document.activeElement.tagName === "SELECT")) load(curGame); });
  if (view === "game" && curGame) drawGame(curGame);
})();
