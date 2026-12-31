/* Seed des Tages: Reiter auf der Seite „Online-Räume“ und Karte auf der Startseite. Gestartet wird wie ein Rennen (eigener Spielstand,
   Ziel-Erkennung), nur ohne Raum. Die Rangliste kommt über den Aushang (ZLRelay.brett) der Freunde aus der Freundesliste (ZLFreunde).
   st.tage = { Tag: { Spielnummer: { go, tag, h, st, ms, man } } }, st.tageF = { Freund: { name, r } } */
(function () {
  var T = ZLTag, TAGWAHL = null, KEY = null, RI = null, RG = null, BAU = null, ZIEL = {}, B = null, NETZ = 0, uhr = null, sure = 0;
  function heute() { return T.tag(); }
  function alle() { return st.tage && typeof st.tage === "object" ? st.tage : {}; }
  function mein(d, key) { return (alle()[d] || {})[T.LISTE.indexOf(key)] || null; }
  function setzen(d, key, x) { var S = alle(), a = T.plus(heute(), -T.TAGE); Object.keys(S).forEach(function (k) { if (k <= a) delete S[k]; }); (S[d] = S[d] || {})[T.LISTE.indexOf(key)] = x; st.tage = S; save(); aushang(); neu(); }
  function spiel(key) { var p = key.split("#"); return ALL.find(function (g) { return g.t === p[0]; }); }
  function titel(key) { var g = spiel(key), i = Number(key.split("#")[1]); return g && g.slots.length > 1 && g.slots[i] ? g.slots[i].l : key.split("#")[0]; }
  function offen() { var S = alle(), r = null; Object.keys(S).forEach(function (d) { Object.keys(S[d]).forEach(function (k) { var x = S[d][k]; if (x && !x.st && x.go && (!r || x.go > r.x.go)) r = { d: d, key: T.LISTE[k], x: x }; }); }); return r; } // zuletzt gestarteter Lauf ohne Ergebnis
  function laeuft() { var o = offen(); return !!(o && RUN[o.key.split("#")[0]] && ZIEL[o.x.tag]); } // das Spiel dazu ist gerade offen
  function datum(d) { var h = heute(), t = new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "UTC" }); return d === h ? "Heute, " + t : d === T.plus(h, -1) ? "Gestern, " + t : t; }
  function neu() { if (view === "on") drawOnline(); else if (view === "home" && window.homeTag) homeTag(); }

  /* ---------- Freunde und Aushang ---------- */
  function ich() { try { var x = window.ZLFreunde && ZLFreunde.ich(); return x && x.id ? x : null; } catch (e) { return null; } }
  function freunde() { try { return (window.ZLFreunde && ZLFreunde.liste() || []).filter(function (f) { return f && f.id; }).slice(0, 50); } catch (e) { return []; } }
  function versteckt() { var d = window.__freunde && __freunde.daten(); return !!d && d.on === false; } // wer sich in der Freundesliste unsichtbar macht, hängt auch keine Zeiten aus
  function meine() { var S = alle(), o = {}; Object.keys(S).forEach(function (d) { Object.keys(S[d]).forEach(function (k) { var x = S[d][k]; (o[d] = o[d] || {})[k] = [x.st || 0, x.ms || 0, x.h || "", x.man ? 1 : 0]; }); }); return T.clean(o, heute()); }
  function leute() { var F = st.tageF && typeof st.tageF === "object" ? st.tageF : {}; return [{ name: (st.name || "").trim() || "Du", me: true, r: meine() }].concat(freunde().map(function (f) { return { name: f.name || (F[f.id] || {}).name || "Freund", r: (F[f.id] || {}).r || {} }; })); }
  // Verbinden, solange man auf der Seite ist oder gerade etwas zu melden hat. Danach wieder trennen.
  function netz() {
    var i = ich(), ids = freunde().map(function (f) { return f.id; }), k = JSON.stringify([i && i.id, ids]); if (B && B.k !== k) netzAus(); if (B || (!i && !ids.length)) return;
    var me = B = { k: k, ab: Date.now(), n: 0 };
    ZLRelay.brett((i ? [i.id] : []).concat(ids), function (id, m) { if (B === me) lesen(id, m); }, function (n) { if (B !== me) return; var mehr = n > me.n; me.n = n; if (mehr && me.ch) schreiben(me); if (NETZ !== n) { NETZ = n; neu(); } })
      .then(function (ch) { if (B !== me) return ch.close(); me.ch = ch; if (me.n) schreiben(me); }, function (e) { console.warn("Aushang:", e); if (B === me) B = null; });
    me.t = setInterval(function () { if (B === me && !(view === "on" && __room.istTab("tag")) && Date.now() - me.ab > 30000) netzAus(); }, 5000);
  }
  function netzAus() { if (!B) return; clearInterval(B.t); if (B.ch) B.ch.close(); B = null; NETZ = 0; }
  function schreiben(me) { var i = ich(), r = meine(); if (i && !versteckt() && Object.keys(r).length) me.ch.put(i.id, { v: 1, name: i.name || (st.name || "").trim(), r: r }).catch(function () {}); }
  function aushang() { if (B) { B.ab = Date.now(); if (B.ch) schreiben(B); } else netz(); }
  function lesen(id, m) {
    var i = ich(), r = T.clean(m.r, heute()); if (i && i.id === id) return; if (!freunde().some(function (f) { return f.id === id; })) return;
    var F = st.tageF && typeof st.tageF === "object" ? st.tageF : {}, alt = F[id] || {}, x = { name: String(m.name || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 24), r: T.dazu(T.clean(alt.r, heute()), r) };
    if (JSON.stringify(x) === JSON.stringify(alt)) return; F[id] = x; st.tageF = F; save(); neu();
  }

  /* ---------- Spielen ---------- */
  function meta() { if (RI && RG) return; Promise.all([api.randoInfo(), api.raceGoals()]).then(function (x) { RI = x[0]; RG = x[1]; neu(); }, function (e) { console.error(e); }); }
  function err(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  async function bauen(d, key) { // Seed mit den Standard-Einstellungen erstellen, dauert je nach Spiel Sekunden bis Minuten
    var t = key.split("#")[0], I = await api.raceInfo(t); if (!I) throw new Error("Für dieses Spiel gibt es keinen Randomizer.");
    if (I.type === "builtin") { if (I.custom) throw new Error("Für dieses Spiel ist ein eigenes Programm eingestellt."); if (!I.installed) throw new Error("Ship of Harkinian ist noch nicht installiert (Seite „Emulatoren“)."); return ""; }
    if (!I.sourceOk) throw new Error("Keine passende Spieldatei für den Randomizer (siehe Spielseite)."); await __room.raceEmu(t);
    var r = await api.raceMake(key, { seed: T.seed(d, key) }); if (!r || !r.done) throw new Error("Der Seed konnte nicht erstellt werden."); return r.hash || "";
  }
  function frei(wo) { if (!__room.imRennen()) return true; toast("Du bist gerade in einem Rennen. " + wo); return false; }
  function vorbereiten(d, key) {
    if (BAU && BAU.busy || !frei("Danach geht der Seed des Tages.")) return; var me = BAU = { d: d, key: key, busy: true }; neu();
    bauen(d, key).then(function (h) { me.h = h; me.ok = true; }, function (e) { me.err = err(e); }).then(function () { me.busy = false; if (BAU === me) neu(); });
  }
  function starten(x, d, key) { var p = key.split("#"); return api.launch(p[0], Number(p[1]), "race", { tag: x.tag, seed: T.seed(d, key), settings: {} }); }
  function los(d, key) {
    var b = BAU; if (!b || !b.ok || b.d !== d || b.key !== key || mein(d, key) || !frei("Danach geht der Seed des Tages.")) return; BAU = null;
    var x = { go: Date.now(), tag: "Seed des Tages " + d + " " + T.seed(d, key), h: b.h }; ZIEL[x.tag] = { state: "wait" };
    // Startet das Spiel gar nicht erst, zählt der Versuch nicht
    starten(x, d, key).then(function () { setzen(d, key, x); }, function (e) { delete ZIEL[x.tag]; BAU = b; toast(err(e)); neu(); });
  }
  function weiter(d, key) { // Spiel wieder öffnen: Ein Rennen im selben Spiel hat den Seed vielleicht ersetzt, darum wird er geprüft und sonst neu gebaut
    var x = mein(d, key); if (!x || x.st || BAU && BAU.busy || !frei("Danach geht der Seed des Tages.")) return; var me = BAU = { d: d, key: key, busy: true }; neu();
    Promise.resolve(x.h ? api.raceHash(key).then(function (h) { return h === x.h ? h : bauen(d, key); }) : "").then(function () { ZIEL[x.tag] = { state: "wait" }; return starten(x, d, key); }).catch(function (e) { toast(err(e)); }).then(function () { if (BAU === me) BAU = null; neu(); });
  }
  function fertig(d, key, man, at) { var x = mein(d, key); if (!x || x.st) return; x.st = 1; x.ms = Math.max(0, (at || Date.now()) - x.go); x.man = !!man; setzen(d, key, x); toast("Seed des Tages geschafft: " + __room.zeit(x.ms)); }
  function finde(tag) { var S = alle(), r = null; if (/^Seed des Tages /.test(tag || "")) Object.keys(S).forEach(function (d) { Object.keys(S[d]).forEach(function (k) { if (S[d][k].tag === tag) r = { d: d, key: T.LISTE[k], x: S[d][k] }; }); }); return r; }
  function meldung(e) {
    if (!e || !/^Seed des Tages /.test(e.tag || "")) return; ZIEL[e.tag] = { state: e.state, why: e.why || "" }; var f = finde(e.tag);
    if (f && e.state === "done" && !f.x.st) { if (e.at >= f.x.go) return fertig(f.d, f.key, false, e.at); ZIEL[e.tag] = { state: "fail", why: "Ziel schon vor dem Start erkannt" }; } neu();
  }
  api.onRaceGoal(meldung);
  api.raceLast().then(function (e) { if (e && e.state === "done") meldung(e); }, function () {});
  api.onRaceSeed(function (e) { var o = offen(); if (!e || e.coop || !o || __room.imRennen() || o.key.split("#")[0] !== e.title || !/^[0-9a-f]{16}$/.test(e.hash || "") || o.x.h === e.hash) return; o.x.h = e.hash; setzen(o.d, o.key, o.x); }); // Ship of Harkinian baut den Seed erst im Spiel

  /* ---------- Oberfläche ---------- */
  function zeile(x, i) {
    var li = el("div", "pl"), n = el("span", "pname", x.name); if (x.me) n.appendChild(el("i", "tagx me", "du")); li.appendChild(el("span", "zsp", x.place ? x.place + "." : "–")); if (i) n.appendChild(el("small", "pwarn", i)); li.appendChild(n);
    li.appendChild(el("b", null, x.st === 1 ? __room.zeit(x.ms) : x.st === 2 ? "Aufgegeben" : "Noch nicht im Ziel")); return li;
  }
  function wahl(d, key) {
    var sw = el("span", "selw sm racesel"), se = el("select"), S = T.spiel(d); sw.innerHTML = ic("sparkle"); se.setAttribute("aria-label", "Spiel");
    [S].concat(T.LISTE.filter(function (k) { return k !== S; })).forEach(function (k) { if (!spiel(k)) return; var o = el("option", null, (k === S ? "Spiel des Tages: " : "") + titel(k)); o.value = k; se.appendChild(o); }); se.value = key; se.onchange = function () { KEY = se.value === S ? null : se.value; neu(); }; sw.appendChild(se); return sw;
  }
  function links(d, key) {
    var c = card("cal", "Seed des Tages"), h = heute(), nav = el("div", "tagnav"), a = btn("left", "Früher", "sm", function () { TAGWAHL = T.plus(d, -1); KEY = null; neu(); }), z = btn("right", "Später", "sm", function () { TAGWAHL = T.plus(d, 1); if (TAGWAHL >= heute()) TAGWAHL = null; KEY = null; neu(); });
    a.disabled = d <= T.plus(h, -6); z.disabled = d >= h; nav.appendChild(a); nav.appendChild(el("b", null, datum(d))); nav.appendChild(z); c.appendChild(nav); c.appendChild(wahl(d, key));
    var x = mein(d, key), g = spiel(key), t = key.split("#")[0], b = BAU && BAU.d === d && BAU.key === key ? BAU : null, r = el("div", "row"), G = RG && RG[t], I = RI && RI.games && RI.games[t];
    var f = el("div", "onfacts"); [["Seed", T.seed(d, key)], ["Einstellungen", "Standard"]].forEach(function (q) { var s = el("span"); s.appendChild(el("small", null, q[0])); s.appendChild(el("b", null, q[1])); f.appendChild(s); }); c.appendChild(f);
    if (x && x.st) { c.appendChild(el("div", "roomcode racetime", x.st === 1 ? __room.zeit(x.ms) : "Aufgegeben")); c.appendChild(el("p", null, x.st === 1 ? "Du bist im Ziel." : "Dieser Lauf ist vorbei.")); return c; }
    if (x) {
      var tm = el("div", "roomcode racetime", __room.zeit(Date.now() - x.go)); tm.id = "tagzeit"; tm.dataset.go = x.go; c.appendChild(tm);
      var Z = ZIEL[x.tag], auf = !!RUN[t] && !!Z, hand = Z && (Z.state === "manual" || Z.state === "fail");
      c.appendChild(el("p", null, hand ? "Das Ziel wird gerade nicht erkannt" + (Z.why ? " (" + Z.why + ")" : "") + ". Drück am Ende „Ziel erreicht“." : auf ? "Viel Erfolg! Im Ziel stoppt die Zeit von selbst." : "Dein Spiel ist zu. Die Zeit läuft weiter, bis du im Ziel bist."));
      if (!auf) { var w = btn("play", b && b.busy ? "Öffnet …" : "Weiterspielen", "go", function () { weiter(d, key); }); w.disabled = !!(BAU && BAU.busy); r.appendChild(w); }
      if (hand) r.appendChild(btn("trophy", "Ziel erreicht", "sm go", function () { fertig(d, key, true); }));
      var ff = btn("x", sure > Date.now() ? "Wirklich aufgeben?" : "Aufgeben", "sm", function () { if (!(sure > Date.now())) { sure = Date.now() + 4000; neu(); setTimeout(neu, 4050); return; } sure = 0; x.st = 2; setzen(d, key, x); }); ff.dataset.k = "tagff"; r.appendChild(ff); c.appendChild(r);
      if (!hand) { var de = el("details", "oldway"), r2 = el("div", "row"); de.appendChild(el("summary", null, "Ziel wird nicht erkannt?")); r2.appendChild(btn("trophy", "Ziel von Hand melden", "sm", function () { fertig(d, key, true); })); de.appendChild(r2); c.appendChild(de); }
      return c;
    }
    if (d !== h) { c.appendChild(el("p", null, "Diesen Seed hast du nicht gespielt. Starten geht nur am selben Tag.")); return c; }
    c.appendChild(el("p", null, "Alle haben heute denselben Seed. Du hast einen Versuch, die Zeit läuft durch, auch wenn du das Spiel schließt.")); if (G && G.text) c.appendChild(el("p", null, "Ziel: " + G.text + "."));
    if (b && b.err) c.appendChild(el("p", "emsg warn", b.err));
    if (b && b.ok) { r.appendChild(btn("timer", "Los! Zeit starten", "go", function () { los(d, key); })); c.appendChild(el("p", "emsg okmsg", "Der Seed ist fertig. Die Zeit läuft ab dem Klick.")); }
    else { var v = btn("sparkle", b && b.busy ? "Seed wird erstellt …" : b && b.err ? "Nochmal versuchen" : "Seed vorbereiten", "go", function () { vorbereiten(d, key); }); v.disabled = !!(BAU && BAU.busy) || !g || !I; r.appendChild(v); }
    c.appendChild(r); return c;
  }
  function rechts(d, key) {
    var S = el("div", "oncol onside"), c = card("trophy", "Rangliste: " + titel(key)), L = leute(), R = T.rang(L, d, key), ul = el("div", "plist zsr"), F = freunde().length, me = R.find(function (x) { return x.me; }), bezug = me && me.h || (R.find(function (x) { return x.h; }) || {}).h;
    R.forEach(function (x) { ul.appendChild(zeile(x, [x.man ? "von Hand gemeldet" : "", x.h && bezug && x.h !== bezug ? "anderer Seed (andere Version von Randomizer oder Spieldatei)" : ""].filter(Boolean).join(" · "))); }); if (R.length) c.appendChild(ul); else c.appendChild(el("p", null, d === heute() ? "Noch hat niemand diesen Seed gespielt." : "Diesen Seed hat niemand gespielt."));
    if (!ich() || !F) c.appendChild(el("p", "emsg", !window.ZLFreunde || ich() ? "Hier stehen auch deine Freunde, sobald du welche in der Freundesliste hast." : "Schalte die Freundesliste ein, dann siehst du hier auch die Zeiten deiner Freunde."));
    else c.appendChild(el("p", "emsg", versteckt() ? "Du bist in der Freundesliste unsichtbar, darum sehen deine Freunde deine Zeiten nicht." : NETZ ? "Zeiten deiner Freunde kommen von selbst dazu." : "Verbinde mit den Online-Servern …")); S.appendChild(c);
    var W = T.siege(L, heute()); if (W.length) { var k = card("crown", "Tagessiege in den letzten 7 Tagen"), u = el("div", "plist zsr"); W.forEach(function (x) { var li = el("div", "pl"), n = el("span", "pname", x.name); if (x.me) n.appendChild(el("i", "tagx me", "du")); li.appendChild(n); li.appendChild(el("b", null, String(x.n))); u.appendChild(li); }); k.appendChild(u); S.appendChild(k); }
    return S;
  }
  function gewaehlt() { var h = heute(), o; if (TAGWAHL && (TAGWAHL > h || TAGWAHL < T.plus(h, -6))) TAGWAHL = null; if (!TAGWAHL && !KEY && (o = offen()) && o.d === T.plus(h, -1) && !mein(h, T.spiel(h))) return [o.d, o.key]; var d = TAGWAHL || h; return [d, KEY || T.spiel(d)]; } // ein Lauf von gestern Abend geht nach Mitternacht weiter
  window.ZLTages = {
    laeuft: laeuft,
    zeichnen: function (V) {
      meta(); netz(); var p = gewaehlt(), g = el("div", "onroom"), L = el("div", "oncol"); L.appendChild(links(p[0], p[1])); g.appendChild(L); g.appendChild(rechts(p[0], p[1])); V.appendChild(g);
      if (!uhr) uhr = setInterval(function () { var x = $("tagzeit"); if (x) x.textContent = __room.zeit(Date.now() - Number(x.dataset.go)); }, 100);
    },
    oeffnen: function () { if (__room.now()) return toast("Du bist gerade in einem Online-Raum. Verlass ihn zuerst."); TAGWAHL = null; KEY = null; __room.tab("tag"); show("on"); },
    // Zeile für die Startseite
    kurz: function () { var p = gewaehlt(), x = mein(p[0], p[1]), n = T.rang(leute().filter(function (q) { return !q.me; }), p[0], p[1]).filter(function (q) { return q.st === 1; }).length; return { t: titel(p[1]), s: [x ? x.st === 1 ? "Deine Zeit: " + __room.zeit(x.ms) : x.st === 2 ? "Aufgegeben" : "Dein Lauf ist noch offen" : "Noch nicht gespielt", n ? n + (n === 1 ? " Freund" : " Freunde") + " im Ziel" : ""].filter(Boolean).join(" · "), offen: !!x && !x.st }; }
  };
  if (window.ZLFreunde && ZLFreunde.onChange) ZLFreunde.onChange(function () { if (view === "home" || view === "on" && document.querySelector(".tagnav")) { netz(); neu(); } });
  setTimeout(function () { if (Object.keys(meine()).length || freunde().length) netz(); }, 8000); // einmal nach dem Start: eigene Zeiten auffrischen, neue holen
})();
