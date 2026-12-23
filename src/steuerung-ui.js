/* Wahl „Alte Steuerung / Neue Steuerung“ auf der Spielseite von Ocarina of Time und Majora’s Mask */
(function () {
  var orig = drawGame;
  drawGame = function (g) {
    orig(g); var grid = document.querySelector("#gvsec .lgrid"); if (!grid || (g.emu !== "soh" && g.emu !== "2s2h") || D.cfg.custom[g.t]) return;
    var now = (D.cfg.shipPad || {})[g.emu] === "neu" ? "neu" : "alt", c = card("settings", "Steuerung"), seg = el("div", "seg"); c.classList.add("rcard", "ctrlcard");
    [["alt", "Alte Steuerung"], ["neu", "Neue Steuerung"]].forEach(function (x) {
      var b = el("button", "segb" + (now === x[0] ? " on" : ""), x[1]); b.type = "button"; b.dataset.k = "ctrl-" + x[0]; b.disabled = !!RUN[g.t]; b.setAttribute("aria-pressed", String(now === x[0]));
      b.onclick = async function () { if (now === x[0]) return; try { D.cfg.shipPad = await api.shipPad(g.emu, x[0]); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } if (view === "game" && curGame === g) drawGame(g); };
      seg.appendChild(b);
    });
    c.appendChild(seg);
    c.appendChild(el("p", "note", now === "neu" ? "Rechter Stick: frei umschauen und zielen. C-Tasten: Steuerkreuz." : "Rechter Stick: C-Tasten, wie im Original."));
    c.appendChild(el("p", "note", "Für Controller. Gilt ab dem nächsten Start, auch im Koop" + (g.emu === "soh" ? " und mit Archipelago." : ".")));
    grid.insertBefore(c, grid.firstChild);
  };
  if (view === "game" && curGame) drawGame(curGame);
})();
