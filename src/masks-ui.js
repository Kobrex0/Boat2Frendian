/* Schalter „Majora-Masken“ auf der Spielseite von Ocarina of Time (nur „Normal“, der Koop hat seinen eigenen im Raum) */
(function () {
  var INFO = null, forD = null, seq = 0;
  function here(g) { return g.emu === "soh" && !D.cfg.custom[g.t]; }
  async function load(g, on) {
    var n = ++seq, i = null; try { i = await api.ootMasks(on); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); }
    if (n !== seq) return; INFO = i || INFO; if (view === "game" && curGame === g) drawGame(g);
  }
  var orig = drawGame;
  drawGame = function (g) {
    orig(g); if (!here(g)) return;
    if (forD !== D) { forD = D; load(g); }
    var grid = document.querySelector("#gvsec .lgrid"), m = st.rmode && st.rmode[g.t]; if (!INFO || !grid || m === "rando" || m === "ap" || m === "mods") return;
    var c = card("sparkle", "Majora-Masken"); c.classList.add("rcard", "maskcard");
    c.appendChild(el("p", null, "Der Maskenhändler verkauft zusätzlich alle 24 Masken aus Majora’s Mask, viele mit ihrer Wirkung. Mit Deku-Schale, Goronen-Haut, Zora-Schuppen und dem Gesicht der grimmigen Gottheit verwandelst du dich. Mit Masken hast du einen eigenen Spielstand. Beim ersten Mal ist er eine Kopie von deinem normalen, der bleibt unverändert."));
    var l = el("label", "modown"), cb = el("input"); cb.type = "checkbox"; cb.dataset.k = "oot-masks"; cb.checked = INFO.on; cb.disabled = !!RUN[g.t]; cb.onchange = function () { INFO.on = cb.checked; load(g, cb.checked); };
    l.appendChild(cb); l.appendChild(el("span", null, "Mit Majora-Masken spielen")); c.appendChild(l);
    if (INFO.on && !INFO.ok) c.appendChild(el("p", "note", INFO.why + " Leg die amerikanische Fassung für das Nintendo 64 in den Einsortier-Ordner. Bis dahin startet das Spiel ohne die Masken."));
    else if (INFO.on) c.appendChild(el("p", "note", "Du kaufst sie als Kind beim Maskenhändler auf dem Marktplatz. Er macht auf, sobald du der Wache in Kakariko Zeldas Brief gezeigt hast. Sie liegen gleich im Regal, die Masken aus Hyrule findest du ganz links. Im Pausenmenü findest du sie bei den Gegenständen mit L."));
    c.appendChild(el("p", "note", INFO.on ? "Schaltest du sie aus, bleiben gekaufte Masken gespeichert und sind beim Einschalten wieder da." : "Dafür brauchst du Majora’s Mask als eigene Spieldatei (Nintendo 64, amerikanische Fassung)."));
    grid.insertBefore(c, grid.firstChild);
  };
  if (view === "game" && curGame) drawGame(curGame);
})();
