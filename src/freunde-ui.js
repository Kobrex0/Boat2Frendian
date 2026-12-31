/* Freundesliste: wer online ist, was er spielt, und mit einem Klick in seinen offenen Raum.
   Es gibt kein Konto und keinen eigenen Server. Jeder hat ein Schlüsselpaar (freunde.json), der Freundes-Code ist der Fingerabdruck
   des öffentlichen Schlüssels. Anfragen gehen in den „Briefkasten“ zum Code. Wer sich gegenseitig angenommen hat, teilt danach einen
   Kanal, dessen Schlüssel nur diese beiden berechnen können (ECDH). Nur dort steht, was man spielt und welcher Raum offen ist. */
(function () {
  var ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", BEAT = 30000, WEG = 150000, MODES = { rando: "Randomizer", ap: "Archipelago", mods: "Mit Mods" }, CURVE = { name: "ECDH", namedCurve: "P-256" };
  var F = null, priv = null, hub = null, box = null, CH = {}, BYCH = {}, ON = {}, servers = 0, last = "", drawn = "", askT = null, entf = "", queue = Promise.resolve(), HORCH = [];
  function clean(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n); }
  function norm(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function fmt(c) { return c.replace(/(.{4})(?=.)/g, "$1-"); }
  function isCode(c) { return typeof c === "string" && /^[A-HJKMNP-Z2-9]{12}$/.test(c); }
  async function codeOf(x, y) { var h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x + "." + y))); return Array.from(h.slice(0, 12), function (b) { return ABC[b % ABC.length]; }).join(""); }
  function find(L, c) { return L.find(function (f) { return f.c === c; }); }
  function fix(o) { ["list", "ask", "no"].forEach(function (k) { if (!Array.isArray(o[k])) o[k] = []; }); return o; }
  function melden() { HORCH.forEach(function (cb) { try { cb(); } catch (e) { console.error(e); } }); }
  // Alle Fenster teilen sich die Datei: immer erst den neuesten Stand holen, dann ändern
  function change(fn) { var p = queue.then(async function () { var o = fix(await api.friendsGet() || F); fn(o); await api.friendsSet(o); F = o; }); queue = p.catch(function (e) { console.error(e); toast("Freundesliste konnte nicht gespeichert werden."); }); return p.then(channels).then(function () { melden(); redraw(true); }); }

  /* ---------- Verbindung ---------- */
  async function setup() { // Schlüssel und Code anlegen
    var k = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]), j = await crypto.subtle.exportKey("jwk", k.privateKey);
    var o = fix({ key: { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }, code: await codeOf(j.x, j.y), on: true }), da = await api.friendsGet();
    if (!da) await api.friendsSet(o); F = da ? fix(da) : o; await start(); melden(); redraw(true);
  }
  async function start() {
    if (hub || !F) return;
    priv = await crypto.subtle.importKey("jwk", F.key, CURVE, false, ["deriveBits"]);
    hub = ZLRelay.hub(onMsg, function (n) { var mehr = n > servers; servers = n; if (mehr) hallo(); redraw(); });
    box = await hub.add("freund:" + F.code); await channels(); hallo(); setInterval(beat, BEAT); setInterval(tick, 2000);
  }
  // Zu jedem angenommenen Freund gehört ein Kanal
  async function channels() {
    if (!hub) return;
    for (var c of Object.keys(CH)) { var g = find(F.list, c); if (!g || !g.x) { hub.send(CH[c], { t: "x", c: F.code }); hub.remove(CH[c]); delete BYCH[CH[c]]; delete CH[c]; delete ON[c]; } }
    var neu = false;
    for (var f of F.list) if (f.x && !CH[f.c]) try {
      var pub = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: f.x, y: f.y }, CURVE, false, []), b = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, priv, 256));
      var t = await hub.add("paar:" + Array.from(b, function (v) { return ("0" + v.toString(16)).slice(-2); }).join("")); CH[f.c] = t; BYCH[t] = f.c; neu = true;
    } catch (e) { console.error(e); }
    if (neu) hallo(); bye();
  }
  // Neu verbunden: Status schicken und nach dem der anderen fragen, offene Anfragen wiederholen
  function hallo() { clearTimeout(askT); askT = setTimeout(function () { status(true); fragen(); }, 700); }
  function beat() { api.friendsGet().then(function (o) { if (o && o.code === F.code) { F = fix(o); return channels(); } }).catch(function () {}).then(function () { status(false); fragen(); redraw(); }); }
  function tick() { if (JSON.stringify(mine()) !== last) status(false); }
  function fragen() { F.list.forEach(function (f) { if (!f.x) post(f.c, "req"); }); }
  async function post(c, t) { var k = await hub.add("freund:" + c, true); return hub.send(k, { t: t, c: F.code, n: __room.name().slice(0, 24), x: F.key.x, y: F.key.y }); }
  function mine() {
    if (!F.on) return null;
    var g = Object.keys(RUN)[0] || "", m = g && !(D && D.cfg.custom[g]) && MODES[(st.rmode || {})[g]] ? st.rmode[g] : "", r = __room.meiner();
    return { t: "p", c: F.code, n: __room.name(), g: g, m: m, r: r ? { c: r.code, g: r.game, n: r.n, p: r.players, s: r.started } : null };
  }
  function status(frage) {
    var m = mine(); last = JSON.stringify(m);
    // Unsichtbar: nichts über sich verraten, auch nicht durch eine Frage
    if (m) Object.keys(CH).forEach(function (c) { hub.send(CH[c], frage ? Object.assign({ q: 1 }, m) : m); });
  }
  function bye() { hub.prepareBye(Object.keys(CH).map(function (c) { return [CH[c], { t: "x", c: F.code }]; })).catch(function () {}); }

  async function onMsg(ch, m) {
    if (ch === box) return brief(m);
    var c = BYCH[ch], f = c && find(F.list, c); if (!f || m.c !== c) return; // eigene Nachrichten aus einem zweiten Fenster zählen nicht
    var P = ON[c] = ON[c] || {};
    if (m.t === "x") { delete P[m._f]; return redraw(); }
    if (m.t !== "p") return;
    var r = m.r && typeof m.r === "object" && /^[A-Z0-9]{6}$/.test(m.r.c) && __room.spiel(m.r.g) ? { c: m.r.c, g: m.r.g, n: Number(m.r.n) | 0, p: Number(m.r.p) | 0, s: !!m.r.s } : null;
    P[m._f] = { g: clean(m.g, 60), m: MODES[m.m] ? m.m : "", r: r, at: Date.now() };
    var n = clean(m.n, 24); if (n && n !== f.n) change(function (o) { var x = find(o.list, c); if (x) x.n = n; });
    if (m.q) { var me = mine(); if (me) hub.send(ch, me); }
    redraw();
  }
  async function brief(m) {
    var c = m.c, n = clean(m.n, 24) || "Spieler", f = isCode(c) && c !== F.code && find(F.list, c);
    if ((m.t !== "req" && m.t !== "ok") || !isCode(c) || c === F.code || !/^[\w-]{43}$/.test(m.x) || !/^[\w-]{43}$/.test(m.y) || await codeOf(m.x, m.y) !== c) return;
    if (f) { // steht schon in meiner Liste: Wir wollen beide
      if (!f.x) { await change(function (o) { var x = find(o.list, c); if (x && !x.x) Object.assign(x, { n: n, x: m.x, y: m.y }); o.ask = o.ask.filter(function (y) { return y.c !== c; }); }); toast(n + " ist jetzt in deiner Freundesliste."); }
      if (m.t === "req") post(c, "ok"); return;
    }
    if (m.t !== "req" || F.no.indexOf(c) >= 0 || find(F.ask, c) || F.ask.length >= 20) return;
    await change(function (o) { if (!find(o.ask, c) && !find(o.list, c)) o.ask.push({ c: c, n: n, x: m.x, y: m.y }); });
    toast(n + " möchte dich als Freund hinzufügen (Online-Räume, Freunde).");
  }

  /* ---------- Aktionen ---------- */
  async function add(raw) {
    var c = norm(raw);
    if (!isCode(c)) { toast("Der Freundes-Code hat 12 Zeichen (z. B. ABCD-EFGH-2345)."); return false; }
    if (c === F.code) { toast("Das ist dein eigener Code."); return false; }
    if (find(F.list, c)) { toast("Steht schon in deiner Liste."); return false; }
    if (find(F.ask, c)) { await accept(c); return true; }
    await change(function (o) { o.no = o.no.filter(function (x) { return x !== c; }); if (!find(o.list, c)) o.list.push({ c: c, n: "" }); }); post(c, "req"); toast("Anfrage gesendet."); return true;
  }
  async function accept(c) { await change(function (o) { var a = find(o.ask, c); o.ask = o.ask.filter(function (x) { return x.c !== c; }); if (a && !find(o.list, c)) o.list.push(a); }); post(c, "ok"); }
  function decline(c) { return change(function (o) { o.ask = o.ask.filter(function (x) { return x.c !== c; }); o.no = o.no.filter(function (x) { return x !== c; }).concat(c).slice(-100); }); }
  // Entfernte Freunde landen bei den Abgelehnten, sonst käme von einer offenen Anfrage gleich wieder eine Meldung
  function remove(c) { entf = ""; return change(function (o) { o.list = o.list.filter(function (x) { return x.c !== c; }); o.no = o.no.filter(function (x) { return x !== c; }).concat(c).slice(-100); }); }
  async function visible(on) { await change(function (o) { o.on = on; }); if (on) hallo(); else Object.keys(CH).forEach(function (c) { hub.send(CH[c], { t: "x", c: F.code }); }); last = JSON.stringify(mine()); }

  /* ---------- Anzeige ---------- */
  // Ein Freund kann mehrere Fenster offen haben: Raum vor Spiel vor „nur online“
  function best(c) {
    var P = ON[c] || {}, L = Object.keys(P).filter(function (k) { if (Date.now() - P[k].at < WEG) return true; delete P[k]; }).map(function (k) { return P[k]; });
    return L.sort(function (a, b) { return (b.r ? 2 : b.g ? 1 : 0) - (a.r ? 2 : a.g ? 1 : 0) || b.at - a.at; })[0] || null;
  }
  function sorted() { return F.list.map(function (f) { return { f: f, p: f.x ? best(f.c) : null }; }).sort(function (a, b) { return !!b.p - !!a.p || !!(b.p && b.p.r) - !!(a.p && a.p.r) || (a.f.n || "").localeCompare(b.f.n || "", "de"); }); }
  function text(x) {
    var f = x.f, p = x.p; if (!f.x) return "Anfrage gesendet, wartet auf Bestätigung"; if (!p) return "Offline";
    var g = p.g ? "Spielt " + p.g + (p.m ? " (" + MODES[p.m] + ")" : "") : "", r = p.r;
    return r ? [g, "Raum: " + __room.spiel(r.g), r.n + " von " + r.p + " Spielern", r.s ? "läuft schon" : "wartet"].filter(Boolean).join(" · ") : g || "Online";
  }
  function offen(r) { return r && r.n < r.p && (!r.s || r.g === "coop" || r.g === "coopmm"); } // im laufenden Spiel nimmt nur der Koop noch jemanden auf
  function row(n, sub, on) { var d = el("div", "homerow frow" + (on ? " on" : "")), s = el("span"); d.appendChild(el("span", "fdot")); s.appendChild(document.createTextNode(n)); s.appendChild(el("small", null, sub)); d.appendChild(s); return d; }
  function friendRow(x, edit) {
    var d = row(x.f.n || fmt(x.f.c), text(x), !!x.p), r = x.p && x.p.r, M = __room.meiner(), c = x.f.c; d.dataset.c = c;
    if (r && M && M.code === r.c) d.appendChild(btn("right", "Zum Raum", "sm", function () { show("on"); }));
    else if (offen(r)) { var b = btn("right", __room.now() ? "Raum wechseln" : "Beitreten", "sm go", function () { __room.join(r.c); show("on"); }); b.dataset.k = "fj-" + c; d.appendChild(b); }
    if (r && r.g === "race" && !(M && M.code === r.c) && !__room.imRennen()) { var z = btn("play", "Zuschauen", "sm", function () { __room.watch(r.c); show("on"); }); z.dataset.k = "fz-" + c; d.appendChild(z); }
    if (edit) { var e = btn("trash", entf === c ? "Wirklich entfernen?" : "", "sm", function () { if (entf === c) return remove(c); entf = c; redraw(true); }); e.title = "Entfernen"; e.setAttribute("aria-label", (x.f.n || fmt(c)) + " entfernen"); e.dataset.k = "fd-" + c; d.appendChild(e); }
    return d;
  }
  function draw(V) {
    var c = card("heart", "Freunde"), l = el("div", "homelist"); V.appendChild(c);
    if (!F) {
      c.appendChild(el("p", null, "Sieh, wer online ist und was er spielt, und komm mit einem Klick in offene Räume deiner Freunde."));
      c.appendChild(el("p", "emsg", "Ohne Konto. Nur wen du annimmst, sieht deinen Namen, dein Spiel und deinen Raum."));
      var r0 = el("div", "row"), b0 = btn("check", "Freundesliste einschalten", "go", function () { b0.disabled = true; setup().catch(function (e) { b0.disabled = false; toast("Hat nicht geklappt: " + (e && e.message || e)); }); }); b0.dataset.k = "f-an"; r0.appendChild(b0); c.appendChild(r0); return;
    }
    if (!servers) c.appendChild(el("p", "emsg", "Verbinde mit den Online-Servern …"));
    F.ask.forEach(function (a) { var d = row(a.n, "Möchte dich als Freund hinzufügen · " + fmt(a.c)), j = btn("check", "Annehmen", "sm go", function () { accept(a.c); }), n = btn("x", "Ablehnen", "sm", function () { decline(a.c); }); j.dataset.k = "fa-" + a.c; n.dataset.k = "fn-" + a.c; d.appendChild(j); d.appendChild(n); l.appendChild(d); });
    sorted().forEach(function (x) { l.appendChild(friendRow(x, true)); });
    if (!l.children.length) l.appendChild(el("p", "note", "Noch keine Freunde. Tauscht unten eure Codes aus."));
    c.appendChild(l);
    var a = card("plus", "Freund hinzufügen"), i = el("input", "zin codein"), r = el("div", "row chatrow"); i.placeholder = "Freundes-Code, z. B. ABCD-EFGH-2345"; i.maxLength = 20; i.value = i.dataset.v0 = "";
    var go = function () { add(i.value).then(function (ok) { if (ok) { var x = document.querySelector("#onsec .codein"); if (x) x.value = ""; } }); };
    i.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } }); r.appendChild(i); r.appendChild(btn("plus", "Hinzufügen", "sm go", go)); a.appendChild(r); V.appendChild(a);
    var m = card("key", "Dein Freundes-Code"); m.appendChild(el("div", "roomcode fcode", fmt(F.code))); var rm = el("div", "row"); rm.appendChild(btn("checks", "Code kopieren", "sm", function () { api.clip(fmt(F.code)); toast("Freundes-Code kopiert."); })); m.appendChild(rm);
    m.appendChild(el("p", "emsg", "Deine Freunde sehen dich als „" + __room.name() + "“."));
    var lab = el("label", "modown"), cb = el("input"); cb.type = "checkbox"; cb.checked = F.on !== false; cb.dataset.k = "f-on"; cb.onchange = function () { visible(cb.checked); }; lab.appendChild(cb); lab.appendChild(document.createTextNode(" Freunde sehen, dass ich online bin und was ich spiele")); m.appendChild(lab); V.appendChild(m);
  }
  function home(l) { l.innerHTML = ""; var L = sorted().filter(function (x) { return x.p; }); L.forEach(function (x) { l.appendChild(friendRow(x)); }); if (F.ask.length) l.appendChild(el("p", "note", F.ask.length === 1 ? "Eine neue Freundschaftsanfrage." : F.ask.length + " neue Freundschaftsanfragen.")); if (!L.length && !F.ask.length) l.appendChild(el("p", "note", "Gerade ist keiner online.")); }
  // Nur neu zeichnen, wenn sich etwas Sichtbares geändert hat
  function redraw(immer) {
    if (!F) return; var k = JSON.stringify([!!servers, F.ask, sorted().map(function (x) { return [x.f.c, x.f.n, text(x), !!x.p]; })]); if (!immer && k === drawn) return; drawn = k;
    if (view === "on" && !__room.now()) drawOnline(); else if (view === "home" && $("homeFriends")) home($("homeFriends"));
  }

  window.__freunde = { an: function () { return !!F; }, anfragen: function () { return F ? F.ask.length : 0; }, draw: draw, home: home, daten: function () { return F; }, add: add };
  // Für andere Teile des Launchers (z. B. Ranglisten unter Freunden): nur angenommene Freunde, id = Freundes-Code
  window.ZLFreunde = {
    ich: function () { return F ? { id: F.code, name: __room.name() } : null; },
    liste: function () { return F ? F.list.filter(function (f) { return f.x; }).map(function (f) { return { id: f.c, name: f.n || fmt(f.c) }; }) : []; },
    onChange: function (cb) { HORCH.push(cb); }
  };
  window.addEventListener("beforeunload", function () { if (hub) hub.sendBye(); });
  api.friendsGet().then(function (o) { if (!o || F) return; F = fix(o); return start().then(function () { melden(); if (view === "home") drawHome(); else redraw(true); }); }).catch(function (e) { console.error(e); });
})();
