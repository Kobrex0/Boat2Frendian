/* Seite „Freunde“: links die Liste, rechts der Chat mit dem gewählten Freund, dazu wer online ist in der rechten Leiste.
   Nachrichten gehen über denselben verschlüsselten Kanal wie der Status (freunde-ui.js). Es gibt keinen Server, der sie aufhebt:
   Was der andere noch nicht bestätigt hat, schickt der Launcher noch einmal, sobald beide online sind.
   Muss vor freunde-ui.js geladen werden. Gespeichert: { Freundes-Code: [{ i: Kennung, m: 1 von mir, t: Text, s: Seed, a: Zeit, ok: 1 angekommen, n: 1 ungelesen, b: 1 gleicher Seed, 0 anderer }] } */
(function () {
  var M = {}, SEL = "", DRAFT = {}, TRY = {}, BAU = {}, drawnNav = "", queue = Promise.resolve(), MAX = 300, TLEN = 1000, da = false;
  function F() { return __freunde.daten(); }
  function freund(c) { return F() && F().list.find(function (f) { return f.c === c; }); }
  function name(c) { var f = freund(c); return f && f.n || __freunde.fmt(c); }
  function chat(c) { return Array.isArray(M[c]) ? M[c] : []; }
  function neu(c) { return c ? chat(c).filter(function (x) { return x.n; }).length : Object.keys(M).reduce(function (n, k) { return n + (freund(k) ? neu(k) : 0); }, 0); }
  function offenAuf(c) { return view === "fr" && SEL === c && document.hasFocus() && !window.__vdlg; }
  // Mehrere Fenster teilen sich die Datei: immer erst den neuesten Stand holen, dann ändern
  function change(fn) { var p = queue.then(async function () { var o = await api.friendsChatGet(); fn(o); await api.friendsChatSet(o); M = o; da = true; }); queue = p.catch(function (e) { console.error(e); toast("Chat konnte nicht gespeichert werden."); }); return queue.then(function () { __freunde.neu(); }); }
  function lesen() { queue = queue.then(function () { return api.friendsChatGet(); }).then(function (o) { M = o; da = true; }).catch(function (e) { console.error(e); }); return queue; }
  function gelesen(c) { if (neu(c)) change(function (o) { (o[c] || []).forEach(function (x) { delete x.n; }); }); }

  /* ---------- Senden und Empfangen ---------- */
  // Seed: { g: Spiel, k: Teil, t: Randomizer, e: Seed, o: Einstellungen, n: Name der Einstellungen, h: Prüfsumme der fertigen Datei }
  function seedFix(s) {
    if (!s || typeof s !== "object" || typeof s.g !== "string" || typeof s.e !== "string" || !/^[\w-]{1,32}$/.test(s.e) || !s.o || typeof s.o !== "object" || Array.isArray(s.o) || JSON.stringify(s.o).length > 8000) return null;
    return { g: s.g.slice(0, 80), k: Math.max(0, Math.min(3, Number(s.k) | 0)), t: String(s.t || "").slice(0, 20), e: s.e, o: s.o, n: __freunde.clean(s.n, 60), h: /^[0-9a-f]{16}$/.test(s.h) ? s.h : "" };
  }
  function raus(c, x) { TRY[x.i] = Date.now(); return __freunde.sende(c, { t: "m", i: x.i, x: x.t, s: x.s, a: x.a }); }
  function senden(c, t, s) {
    t = String(t || "").trim().slice(0, TLEN); if (!freund(c) || (!t && !s)) return Promise.resolve();
    var x = { i: Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""), m: 1, t: t, a: Date.now() }; if (s) x.s = s;
    return change(function (o) { o[c] = (Array.isArray(o[c]) ? o[c] : []).concat(x).slice(-MAX); }).then(function () { return raus(c, x); });
  }
  // Freund ist da: alles schicken, was er noch nicht bestätigt hat. frisch: Er war eben noch offline
  function nachholen(c, frisch) { var p = __freunde.best(c); if (!p || !p.v) return; chat(c).forEach(function (x) { if (x.m && !x.ok && (frisch || !(Date.now() - TRY[x.i] < 8000))) raus(c, x); }); }
  function post(c, m) {
    if (m.t === "mk") { var L = Array.isArray(m.i) ? m.i : []; if (chat(c).some(function (x) { return x.m && !x.ok && L.indexOf(x.i) >= 0; })) change(function (o) { (o[c] || []).forEach(function (x) { if (x.m && L.indexOf(x.i) >= 0) x.ok = 1; }); }); return; }
    if (typeof m.i !== "string" || !/^[0-9a-f]{16}$/.test(m.i)) return; var s = m.s ? seedFix(m.s) : null, t = String(m.x == null ? "" : m.x).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, TLEN); if (!t && !s) return;
    // Unsichtbar: nicht bestätigen, das würde verraten, dass man da ist. Nachgeholt wird es, sobald man wieder sichtbar ist
    var ja = function () { if (F().on) __freunde.sende(c, { t: "mk", i: [m.i] }); }, auf = offenAuf(c), neuDa = false;
    if (chat(c).some(function (x) { return x.i === m.i; })) return ja();
    change(function (o) { var L = Array.isArray(o[c]) ? o[c] : []; if (L.some(function (x) { return x.i === m.i; })) return; neuDa = true; var x = { i: m.i, t: t, a: Math.min(Date.now(), Number(m.a) || Date.now()) }; if (s) x.s = s; if (!auf) x.n = 1; o[c] = L.concat(x).slice(-MAX); })
      .then(function () { if (!chat(c).some(function (x) { return x.i === m.i; })) return; ja(); if (neuDa && !auf) toast(name(c) + (s ? " hat dir einen Seed geschickt: " + titel(s) : ": " + (t.length > 80 ? t.slice(0, 80) + " …" : t))); });
  }
  function weg(c) { if (SEL === c) SEL = ""; delete DRAFT[c]; if (M[c]) change(function (o) { delete o[c]; }); }

  /* ---------- Seeds ---------- */
  function titel(s) { var g = ALL.find(function (x) { return x.t === s.g; }); return g && g.slots.length > 1 && g.slots[s.k] && g.slots[s.k].l || s.g; }
  function zahl() { return String(10000000 + crypto.getRandomValues(new Uint32Array(1))[0] % 89999999); }
  function err(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  async function teilen(c) {
    await randoTeilen.laden(true); if (window.__vdlg) return; var L = randoTeilen.alle(); if (!L.length) return toast("Die Randomizer konnten nicht geladen werden.");
    var o = __chronik.dlg("fseed", "Seed teilen"), sw = el("span", "selw sm racesel"), se = el("select"), V = el("div"), busy = false; o.box.appendChild(el("h2", null, "Seed an " + name(c) + " schicken"));
    sw.innerHTML = ic("sparkle"); se.setAttribute("aria-label", "Spiel"); L.forEach(function (e, i) { var x = el("option", null, e.name + (e.seed ? " (Seed " + e.seed + ")" : "")); x.value = i; se.appendChild(x); }); sw.appendChild(se); o.box.appendChild(sw); o.box.appendChild(V);
    function wahl(t, sub, k, fn) {
      var b = el("button", "zlvopt"), h = el("b", null, t), sm = el("small", null, sub); b.type = "button"; b.dataset.k = k; b.appendChild(h); b.appendChild(sm); V.appendChild(b);
      b.onclick = async function () { if (busy) return; busy = true; se.disabled = true; sm.textContent = "Wird geschickt …"; try { var s = seedFix(await fn()); if (!s) throw new Error("Dieser Seed lässt sich nicht teilen."); o.close(); await senden(c, "", s); } catch (e) { busy = false; se.disabled = false; zeig(); toast(err(e)); } }; return b;
    }
    function zeig() {
      V.innerHTML = ""; var e = L[Number(se.value) || 0], b = null, pack = function (seed, s, h) { return { g: e.g.t, k: e.slot, t: e.I.tool, e: seed, o: s, n: randoTeilen.nenne(e.I, s), h: h || "" }; };
      if (e.seed) b = wahl("Mein jetziger Seed", "Seed " + e.seed + " · " + randoTeilen.nenne(e.I, e.set) + (e.made ? " · " + fmtDate(e.made) : ""), "fs-jetzt", async function () { var h = ""; try { h = await api.randoHash(e.key); } catch (x) { console.error(x); } return pack(e.seed, e.set, h); });
      var n = wahl("Neuer Seed", "Mit deinen Einstellungen von der Spielseite. Ihr erstellt ihn danach beide im Chat.", "fs-neu", async function () { return pack(zahl(), await randoTeilen.jetzt(e)); });
      V.appendChild(el("p", "note", "Ocarina of Time und Majora’s Mask bauen ihre Seeds erst im Spiel. Dafür geht ein Rennen oder der Koop mit Randomizer unter „Online-Räume“.")); return b || n;
    }
    se.onchange = zeig; var r = el("div", "row"); r.appendChild(btn("x", "Abbrechen", "sm", o.close)); o.box.appendChild(r); o.focus(zeig());
  }
  function bauen(c, x) {
    var s = x.s, e = randoTeilen.eintrag(s.g, s.k), B; if (!e) return; if (RUN[s.g]) return toast(s.g + " läuft gerade. Schließ es zuerst.");
    if (e.file && !(BAU[x.i] && BAU[x.i].sure > Date.now())) { BAU[x.i] = { sure: Date.now() + 5000 }; zeichne(); setTimeout(zeichne, 5050); return; }
    if (Object.keys(BAU).some(function (k) { return BAU[k].busy; })) return toast("Es wird gerade schon ein Seed erstellt."); B = BAU[x.i] = { busy: true, key: e.key, txt: "Seed wird erstellt …" }; zeichne();
    randoTeilen.bauen(e, s.e, s.o).then(async function (ext) {
      if (ext) { BAU[x.i] = { txt: ext }; toast(ext); return; }
      delete BAU[x.i]; toast("Der Seed ist fertig."); if (!s.h || x.m) return; var h = ""; try { h = await api.randoHash(e.key); } catch (y) { console.error(y); }
      if (h) return change(function (o) { (o[c] || []).forEach(function (y) { if (y.i === x.i) y.b = h === s.h ? 1 : 0; }); });
    }).catch(function (y) { BAU[x.i] = { txt: "Fehler: " + err(y) }; }).then(function () { zeichne(); });
  }
  api.onRando(function (d) { Object.keys(BAU).forEach(function (i) { var B = BAU[i], p; if (!B.busy || B.key !== d.key || !d.msg) return; B.txt = d.msg; if ((p = document.querySelector('#frLog [data-b="' + i + '"]'))) p.textContent = d.msg; }); });
  function seedKarte(c, x) {
    var s = x.s, k = el("div", "fsk"), g = ALL.find(function (y) { return y.t === s.g; }), cv = g && cover(g), h = el("div", "fskh"), tx = el("span"), B = BAU[x.i], r = el("div", "row"); if (cv) { var im = el("img"); im.src = cv; im.alt = ""; h.appendChild(im); }
    tx.appendChild(el("b", null, titel(s))); tx.appendChild(el("small", null, "Seed " + s.e)); tx.appendChild(el("small", null, s.n)); h.appendChild(tx); k.appendChild(h);
    if (!randoTeilen.da()) { randoTeilen.laden().then(function (ok) { if (ok) zeichne(); }); return k; }
    var e = randoTeilen.eintrag(s.g, s.k), note = function (t, cl) { var p = el("p", "emsg" + (cl ? " " + cl : ""), t); p.dataset.b = x.i; k.appendChild(p); };
    if (!e || e.I.tool !== s.t) { note("Diesen Seed kann dein Launcher nicht erstellen. Hol dir die neueste Version."); return k; }
    var hab = e.file && (e.seed === s.e || e.want === s.e) && JSON.stringify(e.set) === JSON.stringify(randoTeilen.klein(e.I, s.o)), b;
    if (B && B.txt) note(B.txt, /^Fehler/.test(B.txt) ? "warn" : "");
    if (hab) { note(x.b === 0 ? "Erstellt, aber die Datei ist anders. Vielleicht habt ihr verschiedene Versionen vom Randomizer oder vom Spiel." : x.b === 1 ? "Bereit. Ihr habt genau denselben Seed." : "Bereit auf deinem PC.", x.b === 0 ? "warn" : "okmsg"); b = btn("play", "Zum Spiel", "sm go", function () { show("game", e.g); }); }
    else if (!e.I.sourceOk) { note("Dir fehlt die passende Spieldatei. " + (e.I.need ? "Gebraucht: " + e.I.need : ""), "warn"); return k; }
    else { b = btn("sparkle", B && B.busy ? "Erstellt …" : B && B.sure > Date.now() ? "Jetzigen Seed ersetzen?" : "Seed erstellen", "sm go", function () { bauen(c, x); }); b.disabled = !!(B && B.busy); }
    b.dataset.k = "fb-" + x.i; r.appendChild(b); k.appendChild(r); return k;
  }

  /* ---------- Rechte Leiste ---------- */
  function spielText(p) { var r = p && p.r, g = p && p.g && ALL.find(function (x) { return x.t === p.g; }); return !p ? "Offline" : p.g ? g ? g.s : p.g : r ? "In einem Raum" : "Online"; }
  function leiste(immer) {
    var t = tabEls.fr, V = $("navFr"); if (!t || !V) return; var an = __freundeDa(), ask = an ? __freunde.anfragen() : 0, n = an ? neu() : 0;
    var L = an ? __freunde.liste().filter(function (x) { return x.p || neu(x.f.c); }) : [], k = JSON.stringify([ask, n, SEL, view, L.map(function (x) { return [x.f.c, x.f.n, x.f.b && !!__profil.bekannt(x.f.b) && x.f.b, spielText(x.p), neu(x.f.c)]; })]); if (k === drawnNav && !immer) return; drawnNav = k;
    var b = t.querySelector(".nb"), z = ask + n; b.textContent = z > 99 ? "99+" : z; b.classList.toggle("hide", !z); b.title = [n ? n + (n === 1 ? " neue Nachricht" : " neue Nachrichten") : "", ask ? ask + (ask === 1 ? " Anfrage" : " Anfragen") : ""].filter(Boolean).join(", "); $("navTgl").classList.toggle("hatneu", !!z);
    halten(V, function () {
      L.slice(0, 5).forEach(function (x) {
        var c = x.f.c, q = el("button", "tab fnav" + (x.p ? " on" : "") + (view === "fr" && SEL === c ? " sel" : "")), s = el("span", "tlab"), u = neu(c); q.type = "button"; q.dataset.k = "fl-" + c; q.title = __freunde.text(x);
        q.appendChild(bild(x, "mini")); s.appendChild(el("span", null, name(c))); s.appendChild(el("small", null, spielText(x.p))); q.appendChild(s); if (u) q.appendChild(el("i", "nb", String(u))); q.onclick = function () { oeffnen(c); }; V.appendChild(q);
      });
      if (L.length > 5) { var m = el("button", "tab fnav mehr", "+ " + (L.length - 5) + " weitere"); m.type = "button"; m.onclick = function () { show("fr"); }; V.appendChild(m); }
    });
  }
  function __freundeDa() { return !!window.__freunde && __freunde.an(); }

  /* ---------- Seite ---------- */
  // Bereich neu füllen, Tastatur und Controller bleiben dabei auf demselben Knopf
  function halten(V, fn) { var a = document.activeElement, k = a && V.contains(a) && a.dataset.k, pad = padOn() && padCur === a; V.innerHTML = ""; fn(); if (!k) return; var b = [].find.call(V.querySelectorAll("[data-k]"), function (x) { return x.dataset.k === k; }); if (b) { if (pad) padMark(b, true); else b.focus({ preventScroll: true }); } }
  function oeffnen(c) { SEL = c; entwurf(); if (view === "fr") { zeichne(true); leiste(); } else show("fr"); var p = document.querySelector(".frchat"); if (p && p.getBoundingClientRect().bottom > innerHeight) p.scrollIntoView({ block: "nearest" }); } // im schmalen Fenster steht der Chat unter der Liste
  function entwurf() { var i = $("frText"); if (i && i.dataset.c) DRAFT[i.dataset.c] = i.value; }
  function seite() {
    var V = $("frsec"), top = el("div", "ptop"), tl = el("div"); entwurf(); V.innerHTML = ""; if (!da) lesen().then(function () { if (view === "fr") zeichne(); leiste(); });
    tl.appendChild(el("h2", null, "Freunde")); var sub = el("p", null, "Schreiben, zusammen spielen und Seeds teilen."); sub.id = "frSub"; tl.appendChild(sub); top.appendChild(tl); V.appendChild(top);
    if (!__freundeDa()) {
      var c = card("users", "Freundesliste einschalten"); c.classList.add("frintro"); c.appendChild(el("p", null, "Sieh, wer online ist und was er spielt, schreib mit deinen Freunden und schick ihnen Randomizer-Seeds. In offene Räume kommst du mit einem Klick."));
      c.appendChild(el("p", "emsg", "Ohne Konto. Nur wen du annimmst, sieht deinen Namen, dein Spiel, deinen Raum und deine Statistik (Spielzeit, Erfolge)."));
      var r0 = el("div", "row"), b0 = btn("check", "Freundesliste einschalten", "go", function () { b0.disabled = true; __freunde.setup().then(function () { if (view === "fr") seite(); }).catch(function (e) { b0.disabled = false; toast("Hat nicht geklappt: " + err(e)); }); }); b0.dataset.k = "f-an"; r0.appendChild(b0); c.appendChild(r0); V.appendChild(c); return;
    }
    var g = el("div", "frg"), L = el("div", "oncol"), R = el("div", "lcard frchat"), l = card("users", "Deine Freunde"), ul = el("div", "homelist"); ul.id = "frList"; l.appendChild(ul); L.appendChild(l);
    var a = card("plus", "Freund hinzufügen"), i = el("input", "zin codein"), r = el("div", "row chatrow"), go = function () { __freunde.add(i.value).then(function (ok) { if (ok) i.value = ""; }); }; i.placeholder = "ABCD-EFGH-2345"; i.maxLength = 20; i.setAttribute("aria-label", "Freundes-Code");
    i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } }); r.appendChild(i); r.appendChild(btn("plus", "Hinzufügen", "sm go", go)); a.appendChild(r);
    var me = el("div", "frcode"), ich = el("div", "onich"), pk = btn("pen", "Profil ändern", "sm", __profil.oeffnen), mt = el("span"), code = __freunde.fmt(F().code); mt.appendChild(el("small", null, "Dein Code")); mt.appendChild(el("b", null, code)); pk.dataset.k = "profil"; ich.appendChild(__profil.avatar(__room.name(), __profil.bild())); ich.appendChild(el("b", null, __room.name())); ich.appendChild(pk); a.appendChild(ich); me.appendChild(mt); me.appendChild(btn("checks", "Kopieren", "sm", function () { api.clip(code); toast("Freundes-Code kopiert."); })); a.appendChild(me);
    var lab = el("label", "modown"), cb = el("input"); cb.type = "checkbox"; cb.checked = F().on !== false; cb.dataset.k = "f-on"; cb.onchange = function () { __freunde.sichtbar(cb.checked); }; lab.appendChild(cb); lab.appendChild(document.createTextNode(" Freunde sehen, dass ich online bin und was ich spiele")); a.appendChild(lab); L.appendChild(a);
    g.appendChild(L); g.appendChild(R); V.appendChild(g);
    var H = el("div", "frhead"), log = el("div", "frlog"), w = el("div", "row chatrow frform"), t = el("input", "zin"); H.id = "frHead"; log.id = "frLog"; log.setAttribute("role", "log"); log.setAttribute("aria-label", "Chat"); log.tabIndex = 0; t.id = "frText"; t.maxLength = TLEN; t.autocomplete = "off"; t.setAttribute("aria-label", "Nachricht");
    var ab = function () { var x = t.value; if (!x.trim() || !SEL) return; t.value = ""; DRAFT[SEL] = ""; senden(SEL, x); }; t.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ab(); } });
    var sb = btn("sparkle", "Seed", "", function () { teilen(SEL); }); sb.title = "Randomizer-Seed teilen"; sb.id = "frSeed"; var se = btn("send", "Senden", "go", ab); se.id = "frSend"; w.id = "frForm"; [sb, t, se].forEach(function (x) { w.appendChild(x); }); [H, log, w].forEach(function (x) { R.appendChild(x); });
    zeichne(true);
  }
  function listZeile(x) {
    var c = x.f.c, d = el("button", "homerow frow" + (x.p ? " on" : "") + (SEL === c ? " sel" : "")), s = el("span"), u = neu(c); d.type = "button"; d.dataset.k = "fc-" + c; d.dataset.c = c; d.setAttribute("aria-pressed", String(SEL === c)); d.appendChild(bild(x));
    s.appendChild(document.createTextNode(name(c))); s.appendChild(el("small", null, __freunde.text(x))); d.appendChild(s); if (u) d.appendChild(el("i", "nb", String(u))); d.onclick = function () { oeffnen(c); }; return d;
  }
  function bild(x, cls) { var a = __profil.avatar(name(x.f.c), x.f.b, cls); a.appendChild(el("span", "fdot")); return a; }
  function tagText(ms) { var d = new Date(ms), h = new Date(), g = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1); return d.toDateString() === h.toDateString() ? "Heute" : d.toDateString() === g.toDateString() ? "Gestern" : d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" }); }
  // unten: nach dem Öffnen ganz nach unten, sonst nur, wenn man schon unten war oder selbst geschrieben hat
  function zeichne(unten) {
    if (view !== "fr" || !$("frList")) return; var A = __freunde.liste(), ask = F().ask; if (!freund(SEL)) SEL = (A.find(function (x) { return neu(x.f.c); }) || A[0] || { f: { c: "" } }).f.c;
    var on = A.filter(function (x) { return x.p; }).length; $("frSub").textContent = !__freunde.netz() ? "Verbinde mit den Online-Servern …" : A.length ? on + " von " + A.length + " online" : "Schreiben, zusammen spielen und Seeds teilen.";
    halten($("frList"), function () {
      var l = $("frList"); ask.forEach(function (a) { var d = __freunde.zeile(a.n, "Möchte dich als Freund hinzufügen · " + __freunde.fmt(a.c)), j = btn("check", "Annehmen", "sm go", function () { __freunde.annehmen(a.c); }), n = btn("x", "Ablehnen", "sm", function () { __freunde.ablehnen(a.c); }); d.classList.add("fask"); j.dataset.k = "fa-" + a.c; n.dataset.k = "fn-" + a.c; d.appendChild(j); d.appendChild(n); l.appendChild(d); });
      A.forEach(function (x) { l.appendChild(listZeile(x)); }); if (!l.children.length) l.appendChild(el("p", "note", "Noch keine Freunde. Tauscht unten eure Codes aus."));
    });
    var x = A.find(function (y) { return y.f.c === SEL; }), H = $("frHead"), log = $("frLog"), t = $("frText"); $("frForm").classList.toggle("hide", !x || !x.f.x);
    halten(H, function () {
      if (!x) return; var s = el("span", "frwer"), gg = x.p && x.p.g && ALL.find(function (y) { return y.t === x.p.g; }), cv = gg && cover(gg); H.appendChild(bild(x)); H.firstChild.classList.toggle("on", !!x.p); s.appendChild(el("b", null, name(SEL))); s.appendChild(el("small", null, __freunde.text(x))); H.appendChild(s);
      if (cv) { var im = el("img", "frcov"); im.src = cv; im.alt = ""; H.insertBefore(im, H.lastChild.nextSibling); } var k = el("div", "frkn"); __freunde.raumKnoepfe(k, x);
      if (x.f.x) { var b = btn("chart", "Statistik", "sm", function () { __freunde.statistik(SEL); }); b.dataset.k = "fs-" + SEL; k.appendChild(b); } k.appendChild(__freunde.entfernen(SEL, name(SEL))); H.appendChild(k);
    });
    if (t.dataset.c !== SEL) { entwurf(); t.dataset.c = SEL; t.value = DRAFT[SEL] || ""; unten = true; } var alt = !!x && !!x.p && !x.p.v; $("frSend").disabled = $("frSeed").disabled = t.disabled = alt; t.placeholder = alt ? name(SEL) + " braucht erst die neueste Launcher-Version" : "Nachricht an " + (x ? name(SEL) : "");
    var nah = unten === true || log.scrollHeight - log.scrollTop - log.clientHeight < 60, pos = log.scrollTop, C = chat(SEL), last = C[C.length - 1], tag = ""; if (last && last.m && log.dataset.l !== last.i) nah = true; log.dataset.l = last ? last.i : "";
    halten(log, function () {
      if (!x) return log.appendChild(el("div", "frleer", "Füge links einen Freund hinzu. Danach könnt ihr hier schreiben und Seeds teilen.")); if (!x.f.x) return log.appendChild(el("div", "frleer", name(SEL) + " muss deine Anfrage noch annehmen. Dafür müsst ihr beide gleichzeitig online sein."));
      if (!C.length) return log.appendChild(el("div", "frleer", "Noch keine Nachrichten. Alles hier ist verschlüsselt, nur ihr beide könnt es lesen."));
      C.forEach(function (m) {
        var tt = tagText(m.a), d = el("div", "fmsg" + (m.m ? " me" : "") + (m.s ? " seed" : "")), f = el("small", null, new Date(m.a).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })); if (tt !== tag) { tag = tt; log.appendChild(el("div", "fday", tt)); }
        if (m.s) d.appendChild(seedKarte(SEL, m)); if (m.t) d.appendChild(el("span", "ftxt", m.t)).setAttribute("translate", "no"); if (m.m) { f.insertAdjacentHTML("beforeend", ic(m.ok ? "checks" : "timer", "s12")); f.title = m.ok ? "Angekommen" : "Kommt an, sobald ihr beide online seid"; f.appendChild(el("span", "sr", f.title)); } d.appendChild(f); log.appendChild(d);
      });
      if (last && last.m && !last.ok && !x.p) log.appendChild(el("div", "fday", "Kommt an, sobald ihr beide online seid."));
    });
    log.scrollTop = nah ? log.scrollHeight : pos; if (offenAuf(SEL)) gelesen(SEL);
  }
  window.addEventListener("focus", function () { if (view === "fr" && SEL) gelesen(SEL); });

  window.__fchat = { post: post, da: nachholen, weg: weg, lesen: lesen, neu: function () { return neu(); }, seite: seite, zeichne: zeichne, leiste: leiste, oeffnen: oeffnen, senden: senden, chat: function (c) { return chat(c).slice(); } };
})();
