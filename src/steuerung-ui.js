/* Wahl „Alte Steuerung / Neue Steuerung / Maus & Tastatur“ auf der Spielseite von Ocarina of Time und Majora’s Mask */
(function () {
  var orig = drawGame, KEYS = [["WASD", "Laufen"], ["Maus", "Umsehen und Zielen"], ["Linke Maustaste", "Schwert (B)"], ["Rechte Maustaste", "Anvisieren (Z)"], ["Leertaste", "Aktion (A)"], ["Umschalt links", "Schild (R)"],
    ["Q, E, R oder 1, 2, 3", "Gegenstände (C)"], ["F oder Mausrad drücken", "C hoch"], ["Enter oder G", "Pause"], ["M", "L"], ["Pfeiltasten", "Steuerkreuz"], ["Esc", "Menü"], ["F2", "Maus frei / fangen"]];
  drawGame = function (g) {
    orig(g); var grid = document.querySelector("#gvsec .lgrid"); if (!grid || (g.emu !== "soh" && g.emu !== "2s2h") || D.cfg.custom[g.t]) return;
    var now = (D.cfg.shipPad || {})[g.emu], c = card("settings", "Steuerung"), seg = el("div", "seg"); if (now !== "neu" && now !== "maus") now = "alt"; c.classList.add("rcard", "ctrlcard"); c.dataset.tab = "set";
    [["alt", "Alte Steuerung"], ["neu", "Neue Steuerung"], ["maus", "Maus & Tastatur"]].forEach(function (x) {
      var b = el("button", "segb" + (now === x[0] ? " on" : ""), x[1]); b.type = "button"; b.dataset.k = "ctrl-" + x[0]; b.disabled = !!RUN[g.t]; b.setAttribute("aria-pressed", String(now === x[0]));
      b.onclick = async function () { if (now === x[0]) return; try { D.cfg.shipPad = await api.shipPad(g.emu, x[0]); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } if (view === "game" && curGame === g) drawGame(g); };
      seg.appendChild(b);
    });
    c.appendChild(seg);
    if (now === "maus") {
      var l = el("div", "ctrlkeys"); KEYS.forEach(function (k) { var r = el("div"); r.appendChild(el("b", null, k[0])); r.appendChild(el("span", null, k[1])); l.appendChild(r); }); c.appendChild(l);
      var row = el("label", "ctrltempo"), s = el("input"), v = el("span", "emsg"), show = function () { v.textContent = s.value + " %"; };
      s.type = "range"; s.min = 20; s.max = 300; s.step = 10; s.value = Math.round((D.cfg.shipTempo || 1) * 100); s.disabled = !!RUN[g.t]; s.dataset.k = "ctrl-tempo"; show(); s.oninput = show;
      s.onchange = async function () { try { D.cfg.shipTempo = await api.shipTempo(s.value / 100); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } };
      row.appendChild(el("span", null, "Maus-Tempo")); row.appendChild(s); row.appendChild(v); c.appendChild(row);
      c.appendChild(el("p", "note", "Pfeil und Bogen: Taste halten, zielen, loslassen. Ein Controller geht weiter, belegt wie bei „Neue Steuerung“."));
    } else c.appendChild(el("p", "note", now === "neu" ? "Rechter Stick: frei umschauen und zielen. C-Tasten: Steuerkreuz." : "Rechter Stick: C-Tasten, wie im Original."));
    c.appendChild(el("p", "note", (now === "maus" ? "" : "Für Controller. ") + "Gilt ab dem nächsten Start, auch im Koop" + (g.emu === "soh" ? " und mit Archipelago." : ".")));
    grid.insertBefore(c, grid.firstChild);
  };
  if (view === "game" && curGame) drawGame(curGame);
})();
