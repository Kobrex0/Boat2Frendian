/* Startseite „Weiterspielen“: zuletzt gespieltes Spiel mit offener Quest, darunter Favoriten und offene Online-Räume */
function homeGame() { return ALL.reduce(function (b, g) { var l = (D.cfg.play[g.t] || {}).last; return l && (!b || l > D.cfg.play[b.t].last) ? g : b; }, null); }
function homeFavs() { return ALL.filter(isFav).sort(function (a, b) { return st.fav.indexOf(a.t) - st.fav.indexOf(b.t); }); }
(function () {
  var QUEST = {}, qseq = 0, ROOMS = [], rseq = 0, sucht = false, MODES = { rando: "Randomizer", ap: "Archipelago", mods: "Mit Mods" };
  function modeOf(g) { return D.cfg.custom[g.t] ? "" : (st.rmode && st.rmode[g.t]) || ""; }
  function wann(s) {
    var d = new Date(s), h = new Date(), t = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); h.setHours(0, 0, 0, 0); var n = Math.ceil((h - d) / 864e5);
    return n <= 0 ? "heute, " + t : n === 1 ? "gestern, " + t : n < 7 ? "vor " + n + " Tagen" : "am " + d.toLocaleDateString("de-DE");
  }
  function zeile(tag, t, sub, k) { var b = el(tag, "homerow"), s = el("span"); if (tag === "button") b.type = "button"; b.dataset.k = k; s.appendChild(document.createTextNode(t)); if (sub) s.appendChild(el("small", null, sub)); b.appendChild(s); return b; }

  // neu: Seite wurde gerade geöffnet, dann Quest und Räume frisch holen
  window.drawHome = function (neu) {
    var V = $("homesec"), g = homeGame(), F = homeFavs(); V.innerHTML = "";
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, g ? "Weiterspielen" : "Start")); tl.appendChild(el("p", null, g ? "Dein zuletzt gespieltes Spiel." : "Hier steht bald dein zuletzt gespieltes Spiel.")); top.appendChild(tl); V.appendChild(top);
    if (g) { V.appendChild(hero(g)); var q = card("bulb", "Offene Quest"), ql = el("div", "homelist"); q.id = "homeQuest"; q.appendChild(ql); q.classList.add("hide"); V.appendChild(q); quests(g); if (neu) loadQuest(g); }
    else { var r = el("div", "row"); r.appendChild(btn("grid", "Zur Bibliothek", "go", function () { show("lib"); })); V.appendChild(r); }
    var tc = card("cal", "Seed des Tages"), t0 = el("div", "homelist"); t0.id = "homeTag"; tc.appendChild(t0); V.appendChild(tc); homeTag();
    V.appendChild(el("h2", "lib-h", "Favoriten"));
    if (F.length) { var G = el("div", "libgrid"); F.forEach(function (x) { G.appendChild(gameCard(x, x.p)); }); V.appendChild(G); }
    else V.appendChild(el("p", "lib-n", "Noch keine. Der Stern auf einer Spielseite legt das Spiel hier ab."));
    if (__freunde.an()) { var fc = card("heart", "Freunde"), fl = el("div", "homelist"), fr = el("div", "row"); fl.id = "homeFriends"; fc.appendChild(fl); fr.appendChild(btn("heart", "Freundesliste", "sm", function () { __room.tab("friends"); show("on"); })); fc.appendChild(fr); V.appendChild(fc); __freunde.home(fl); }
    var c = card("sword", "Offene Online-Räume"), l = el("div", "homelist"), rr = el("div", "row"); l.id = "homeRooms"; c.appendChild(l);
    rr.appendChild(btn("sword", "Raum erstellen oder beitreten", "sm", function () { show("on"); })); c.appendChild(rr); V.appendChild(c); homeRooms(); if (neu) loadRooms();
  };
  function hero(g) {
    var p = D.cfg.play[g.t] || {}, m = MODES[modeOf(g)], hb = heroBox(g, [g.p, fmtMin(p.min) + " gespielt", "zuletzt " + wann(p.last)].concat(m || []).join(" · ")), K = window.konsKnoepfe && konsKnoepfe(g.t); hb.hero.dataset.t = g.t;
    if (K) K.forEach(function (b) { hb.act.appendChild(b); });
    else g.slots.forEach(function (s, i) { var viele = g.slots.length > 1, b = btn("play", RUN[g.t] ? "Läuft …" : viele ? s.l : "Weiterspielen", "go", function () { if (viele) play(g, i); else play(g); }); b.disabled = !!RUN[g.t]; b.dataset.k = "home-" + i; if (!RUN[g.t] || !i) hb.act.appendChild(b); });
    hb.act.appendChild(btn("right", "Spielseite", "", function () { show("game", g); })); return hb.hero;
  }

  window.homeTag = function () { var l = $("homeTag"); if (!l) return; l.innerHTML = ""; var k = ZLTages.kurz(), r = zeile("div", k.t, k.s, "homeTag"); r.appendChild(btn(k.offen ? "play" : "right", k.offen ? "Zum Lauf" : "Ansehen", "sm", ZLTages.oeffnen)); l.appendChild(r); };

  /* ---------- Quest ---------- */
  async function loadQuest(g) { var n = ++qseq, m = modeOf(g), L = []; try { if (m !== "rando" && m !== "ap") L = await api.questNow(g.t, g.emu); } catch (e) { console.error(e); } if (n !== qseq) return; QUEST[g.t] = L; if (view === "home" && homeGame() === g) quests(g); }
  function quests(g) {
    var c = $("homeQuest"), L = QUEST[g.t] || [], m = modeOf(g); if (!c) return; var l = c.querySelector(".homelist"); l.innerHTML = ""; c.classList.toggle("hide", !L.length || m === "rando" || m === "ap");
    L.forEach(function (x) {
      var vor = L.length > 1 ? x.name + ": " : "", h = x.haupt;
      function add(t, sub, ziel) { var b = zeile("button", vor + t, sub, "hq-" + x.name + (ziel || "")); b.insertAdjacentHTML("beforeend", ic("right", "s14")); b.onclick = function () { questOeffnen(g, x.name, ziel); }; l.appendChild(b); }
      if (!x.da) return add("Quest-Helfer öffnen", "Noch kein Fortschritt bekannt.");
      if (h) { if (h.fertig) add("Main-Quest geschafft", "Alle " + h.von + " Kapitel"); else add("Main-Quest" + (h.n ? ": " + h.n : ""), "Kapitel " + h.kap + " von " + h.von, "haupt"); }
      x.neben.slice(0, 3).forEach(function (q) { add(q.n, q.von > 1 ? "Nebenquest · Schritt " + q.s + " von " + q.von : "Nebenquest", q.id); });
      if (x.neben.length > 3) add(x.neben.length - 3 === 1 ? "1 weitere Nebenquest" : x.neben.length - 3 + " weitere Nebenquests"); else if (!h && !x.neben.length) add("Quest-Helfer öffnen", "Keine Quest offen.");
    });
  }
  api.onQuest(function () { var g = view === "home" && homeGame(); if (g) { loadQuest(g); } });

  /* ---------- Online-Räume ---------- */
  async function loadRooms() { var n = ++rseq; sucht = true; homeRooms(); var L = []; try { L = await __room.offene(); } catch (e) { console.error(e); } if (n !== rseq) return; sucht = false; ROOMS = L; if (view === "home") homeRooms(); }
  window.homeRooms = function () {
    var l = $("homeRooms"); if (!l || !window.__room) return; l.innerHTML = ""; var M = __room.meiner(), L = (M ? [M] : []).concat(ROOMS.filter(function (x) { return !M || x.code !== M.code; }));
    L.forEach(function (x) {
      var r = zeile("div", __room.spiel(x.game), [__room.fmt(x.code), x.mine ? "du bist drin" : x.host ? "Host " + x.host : "", x.n + " von " + x.players + " Spielern", x.started ? "läuft schon" : "wartet"].filter(Boolean).join(" · "), "hr-" + x.code);
      if (x.game === "race" && !x.mine) r.appendChild(btn("play", "Zuschauen", "sm", function () { __room.watch(x.code); show("on"); }));
      r.appendChild(btn("right", x.mine ? "Zum Raum" : "Beitreten", "sm go", function () { if (!x.mine) __room.join(x.code); show("on"); })); l.appendChild(r);
    });
    if (!L.length) l.appendChild(el("p", "note", sucht ? "Sucht …" : "Gerade ist keiner offen. Hier stehen Räume, in denen du in den letzten 24 Stunden warst."));
  };
})();
