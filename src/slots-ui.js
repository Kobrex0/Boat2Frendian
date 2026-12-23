/* Zwei Spiele auf einer Seite (Oracle of Seasons und Oracle of Ages): ein eigener Startknopf pro Spiel statt „Spielen“.
   Wird als Letztes geladen, damit Randomizer, Archipelago und Mods ihren Knopf schon eingestellt haben. Die gewählte Art gilt für beide Knöpfe. */
(function () {
  var LAST = {}, orig = drawGame;
  function start(g, i) {
    var m = st.rmode && st.rmode[g.t], key = g.t + "#" + i;
    if (m !== "rando" && m !== "ap" && !noRom(g) && (!D.cfg.files[key] || gone(key))) return toast("Ordne zuerst deine Spieldatei von " + g.slots[i].l + " zu.");
    LAST[g.t] = i; play(g, i);
  }
  drawGame = function (g) {
    orig(g);
    var pb = $("playBtn"); if (!pb || g.slots.length < 2) return;
    var box = el("div", "slotbtns"), off = pb.disabled; pb.parentNode.insertBefore(box, pb);
    g.slots.forEach(function (s, i) {
      var b = i ? btn("play", "", "go") : pb; box.appendChild(b); b.disabled = off; b.dataset.slot = i;
      b.lastChild.textContent = s.l + (RUN[g.t] && LAST[g.t] === i ? " läuft …" : ""); b.onclick = function () { start(g, i); };
    });
  };
  if (view === "game" && curGame) drawGame(curGame);
})();
