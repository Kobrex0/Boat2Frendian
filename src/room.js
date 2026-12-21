/* Online-Räume: Raum-Code (6 Zeichen) -> verschlüsselter Kanal über mehrere öffentliche MQTT-Server (relay.js).
   Kein PC-zu-PC-Aufbau nötig, daher klappt der Beitritt auch hinter strengen Routern.
   Spiel läuft über Dolphin-Netplay (Four Swords Adventures) bzw. die mgba-splitscreen-Web-Version (Four Swords GBA). */
(function () {
  var R = null; // aktueller Raum
  var ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var GAMES = { gba: "Four Swords (GBA)", dolphin: "Four Swords Adventures (GameCube)", tfh: "Tri Force Heroes (3DS)" };
  var TUNGAME = { dolphin: 1, tfh: 1 }; // laufen über den eigenen Verbindungs-Tunnel
  var HEART = 4000, LOST = 25000;
  function myName() { return (st.name || "").trim() || "Spieler"; }
  function clean(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n); }
  function fmtCode(c) { return c.slice(0, 3) + "-" + c.slice(3); }
  function normCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function newCode() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.from(a, function (b) { return ABC[b % ABC.length]; }).join(""); }
  function fsa() { return ALL.find(function (g) { return g.online === "dolphin"; }); }
  function fsg() { return ALL.find(function (g) { return g.online === "gba"; }); }
  function tfhG() { return ALL.find(function (g) { return g.online === "tfh"; }); }
  function gameOf(k) { return k === "tfh" ? tfhG() : k === "gba" ? fsg() : fsa(); }
  function errText(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }

  function pub() { return { code: R.code, game: R.game, players: R.players, assist: !!R.assist, started: !!R.started, dolphinCode: R.dolphinCode || "",
    members: R.members.map(function (m) { return { name: m.name, seat: m.seat, ready: !!m.ready, host: !!m.host, info: m.info || {} }; }) }; }
  // Was hat dieser Launcher für das Online-Spiel? (Spieldatei, Region, Dolphin)
  function myInfo() {
    var o = { dol: !!(D && D.cfg.emuPaths && D.cfg.emuPaths.dolphin), lv: String(api.version || "") }, g = fsa(), k = g && g.t + "#0", f = k && D.cfg.files[k];
    if (f) { var c = ((D.cfg.cands || {})[k] || []).find(function (x) { return x.p === f; }); o.fsa = (c && c.reg) || "?"; }
    var gk = fsg() && fsg().t + "#0", gl = gk ? [D.cfg.files[gk]].concat(((D.cfg.cands || {})[gk] || []).map(function (x) { return x.p; })) : [];
    o.gba = gl.some(function (p) { return p && /\.gba$/i.test(p); });
    var tg = tfhG(), tk = tg && tg.t + "#0", tf = tk && D.cfg.files[tk]; o.az = !!(D && D.cfg.emuPaths && D.cfg.emuPaths.azahar);
    if (tf) { var tc = ((D.cfg.cands || {})[tk] || []).find(function (x) { return x.p === tf; }); o.tfh = (tc && tc.reg) || "?"; }
    return o;
  }
  function cleanInfo(i) { i = i && typeof i === "object" ? i : {}; return { dol: !!i.dol, gba: !!i.gba, az: !!i.az, fsa: typeof i.fsa === "string" ? i.fsa.slice(0, 2) : null, tfh: typeof i.tfh === "string" ? i.tfh.slice(0, 2) : null, lv: typeof i.lv === "string" && /^\d+(\.\d+){0,3}$/.test(i.lv) ? i.lv : "" }; }
  // Launcher-Versionen vergleichen: Im Online-Raum sollen alle die neueste haben
  function vcmp(a, b) { a = String(a || "0").split(".").map(Number); b = String(b || "0").split(".").map(Number); for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; }
  function seatNames() { var a = ["", "", "", ""]; (R ? R.members : []).forEach(function (m) { if (m.seat >= 0 && m.seat < 4) a[m.seat] = m.name || ""; }); return a; }
  function themeVars() { try { var cs = getComputedStyle(document.documentElement), g = function (k) { return (cs.getPropertyValue(k) || "").trim(); }; return { bg: g("--bg"), surf: g("--surf"), elev: g("--elev"), acc: g("--acc"), onAcc: g("--on-acc"), tx: g("--tx"), tx2: g("--tx2"), bd: g("--bd") }; } catch (e) { return null; } }
  function gbaOpts(o) { o.names = seatNames(); o.theme = themeVars(); return o; }
  function newestLv() { var n = ""; (R ? R.members : []).forEach(function (m) { var v = m.info && m.info.lv; if (v && (!n || vcmp(v, n) > 0)) n = v; }); return n; }
  function lvText(m) { var n = newestLv(), v = m.info && m.info.lv; if (!n) return ""; if (!v) return "alte Launcher-Version (vor 0.9.6), bitte auf " + showVer(n) + " updaten"; return vcmp(v, n) < 0 ? "Launcher " + showVer(v) + ", bitte auf " + showVer(n) + " updaten" : ""; }
  function lvMismatch() { var n = newestLv(); return !!n && R.members.some(function (m) { return lvText(m); }); }
  function infoText(m) { if (!R || !m.info) return ""; var a = lvText(m), b = infoText0(m); return a && b ? a + " · " + b : a || b; }
  function infoText0(m) {
    if (R.game === "dolphin") { var x = []; if (!m.info.fsa) x.push("keine Spieldatei"); if (!m.info.dol && !m.host) x.push("Dolphin wird beim Start installiert");
      var h = R.members.find(function (y) { return y.host; }); if (m.info.fsa && h && h.info && h.info.fsa && m.info.fsa !== "?" && h.info.fsa !== "?" && m.info.fsa !== h.info.fsa) x.push("andere Version als der Host (" + regName(m.info.fsa) + ")");
      return x.join(" · "); }
    if (R.game === "tfh") { var y = []; if (!m.info.tfh) y.push("keine Spieldatei"); if (!m.info.az) y.push("Azahar wird beim Start installiert");
      var h2 = R.members.find(function (z) { return z.host; }); if (m.info.tfh && h2 && h2.info && h2.info.tfh && m.info.tfh !== "?" && h2.info.tfh !== "?" && m.info.tfh !== h2.info.tfh) y.push("andere Version als der Host (" + regName(m.info.tfh) + ")");
      return y.join(" · "); }
    if (m.host && !m.info.gba) return "keine Four-Swords-Datei (.gba)";
    return "";
  }
  function regName(r) { return { E: "USA", P: "Europa", J: "Japan", D: "Deutschland" }[r] || r; }
  // Relais-Server prüfen: nur über diesen Server verbinden lassen und schauen, ob ein Relais-Kandidat entsteht
  function testTurn(t) {
    return new Promise(function (res) {
      var pc, done = false, errs = [];
      function fin(r) { if (done) return; done = true; try { pc.close(); } catch (e) {} res(r); }
      try { pc = new RTCPeerConnection({ iceServers: [{ urls: t.urls, username: t.username, credential: t.credential }], iceTransportPolicy: "relay" }); } catch (e) { return res("Ungültige Angaben: " + errText(e)); }
      pc.onicecandidate = function (e) { if (e.candidate && / typ relay/.test(e.candidate.candidate)) fin("Funktioniert. Der Relais-Server ist erreichbar und die Zugangsdaten stimmen."); else if (!e.candidate) fin(errs.length ? "Geht nicht: " + errs.join(" · ") : "Geht nicht: keine Antwort vom Relais-Server."); };
      pc.onicecandidateerror = function (e) { var c = e.errorCode, w = c === 401 ? "Benutzername oder Passwort falsch" : c === 701 ? "Server nicht erreichbar (" + (e.errorText || "") + ")" : "Fehler " + c + " " + (e.errorText || ""); if (errs.indexOf(w) < 0) errs.push(w); };
      pc.createDataChannel("t"); pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function (e) { fin("Fehler: " + errText(e)); });
      setTimeout(function () { fin(errs.length ? "Geht nicht: " + errs.join(" · ") : "Geht nicht: keine Antwort vom Relais-Server (Zeitüberschreitung)."); }, 10000);
    });
  }
  function myTurn() { return (D && D.cfg && D.cfg.turn) || null; }
  // Online-Protokoll (Protokolle-Ordner). Gäste schicken ihre Zeilen zusätzlich an den Host, damit dort alles in einer Datei steht.
  var QUIET = { ping: 1, state: 1, glog: 1, chat: 1 };
  function LG(t) { try { api.olog("Raum", t); } catch (e) {} if (R && R.role === "guest") { R.glog = R.glog || []; if (R.glog.length < 200) R.glog.push(String(t).slice(0, 400)); } }
  function flushGlog() { if (!R || R.role !== "guest" || !R.glog || !R.glog.length || !R.hostId) return; var L = R.glog.splice(0, 40); send({ t: "glog", lines: L }); }
  api.onOlogGba(function (t) { if (R && R.role === "guest") { R.glog = R.glog || []; if (R.glog.length < 200) R.glog.push("[Four-Swords-Fenster] " + t); } });
  setInterval(flushGlog, 2000);
  function send(msg) { if (R && R.ch) { if (!QUIET[msg.t]) LG("sende " + msg.t + (msg.to ? " an " + String(msg.to).slice(0, 6) : "")); R.ch.send(msg); } }
  function sync() { if (R && R.role === "host") send({ t: "state", state: pub() }); redraw(); }
  function addChat(from, text, sys) { if (!R) return; LG((sys ? "Hinweis: " : "Chat " + from + ": ") + text); R.chat.push({ from: from, text: text, sys: !!sys }); if (R.chat.length > 100) R.chat.shift(); redraw(); }
  function redraw() { if (view === "on") drawOnline(); }
  function leave(silent) {
    if (!R) return; var r = R; R = null;
    clearInterval(r.timer); clearTimeout(r.to); clearInterval(r.clipT);
    if (r.tunP) { api.tunStop(); TUNDRAW = ""; }
    var ch = r.ch; if (ch) { try { ch.send(r.role === "host" ? { t: "closed" } : { t: "bye" }); } catch (e) {} setTimeout(function () { ch.close(); }, 600); }
    LG("Raum verlassen" + (silent ? " (automatisch)" : "")); if (!silent) toast("Raum verlassen."); redraw();
  }
  function status(n) { if (!R) return; if (n !== R.servers) LG("Raum-Server verbunden: " + n + " von 3"); var was = R.servers; R.servers = n; if (R.role === "host" && n && R.connecting && !R.probing) probe(); if (R.role === "guest" && n && !was) hello(); redraw(); }

  /* ----- Host ----- */
  function create(game, players, assist) {
    if (R) leave(true);
    var code = newCode(); api.ologNew(); LG("Raum erstellt: " + GAMES[game] + ", " + players + " Spieler, Launcher " + api.version + ", meine Daten " + JSON.stringify(myInfo()));
    R = { role: "host", code: code, game: game, players: players, assist: assist, members: [{ name: myName(), seat: 0, ready: true, host: true, info: myInfo() }], chat: [], connecting: true, servers: 0 };
    var me = R; redraw();
    ZLRelay.open(code, function (m) { if (R === me) hostMsg(m); }, function (n) { if (R === me) status(n); }).then(function (ch) {
      if (R !== me) return ch.close(); R.ch = ch; R.members[0].id = ch.id;
      R.to = setTimeout(function () { if (R === me && R.connecting) { toast("Online nicht erreichbar. Prüfe die Internetverbindung."); leave(true); } }, 20000);
    }, function (e) { toast("Raum konnte nicht erstellt werden: " + errText(e)); leave(true); });
  }
  function probe() { // gibt es den Code schon? (sehr unwahrscheinlich, aber sicher ist sicher)
    var me = R; R.probing = true; send({ t: "probe" });
    setTimeout(function () {
      if (R !== me) return;
      if (R.taken) { var g = R.game, p = R.players, a = R.assist; leave(true); return create(g, p, a); }
      R.connecting = false; clearTimeout(R.to);
      R.timer = setInterval(hostTick, HEART);
      addChat("", "Raum " + fmtCode(R.code) + " ist offen. Schick den Code an deine Freunde.", true);
    }, 1500);
  }
  function hostTick() {
    if (!R || R.role !== "host") return; var now = Date.now(), gone = [];
    R.members.forEach(function (m) { if (!m.host && now - m.seen > LOST) gone.push(m); });
    gone.forEach(function (m) { R.members.splice(R.members.indexOf(m), 1); if (R.started) { R.lostSeats = R.lostSeats || {}; R.lostSeats[m.name] = m.seat; } addChat("", m.name + " hat die Verbindung verloren." + (R.started ? " Tritt er mit demselben Namen wieder bei, bekommt er seinen Platz zurück." : ""), true); });
    sync();
  }
  function freeSeat() { for (var s = 1; s < R.players; s++) if (!R.members.some(function (m) { return m.seat === s; })) return s; return -1; }
  function hostMsg(m) {
    if (!R || !m || typeof m.t !== "string") return;
    if (R.connecting) { if (m.t === "exists" || m.t === "state") R.taken = true; return; }
    if (m.t === "probe") return send({ t: "exists" });
    if (!QUIET[m.t]) LG("empfange " + m.t + " von " + clean(m.name || (R.members.find(function (x) { return x.id === m._f; }) || {}).name || String(m._f).slice(0, 6), 24));
    var mem = R.members.find(function (x) { return x.id === m._f; });
    if (m.t === "hello") {
      if (mem) { mem.seen = Date.now(); return send({ t: "welcome", to: m._f, seat: mem.seat, state: pub() }); }
      var seat = freeSeat(), nm = clean(m.name, 24) || "Spieler", back = R.started && R.lostSeats && R.lostSeats[nm] != null && !R.members.some(function (x) { return x.seat === R.lostSeats[nm]; });
      if (back) seat = R.lostSeats[nm];
      if (seat < 0 || (R.started && !back)) return send({ t: "full", to: m._f, why: R.started ? "Das Spiel läuft schon." : "Der Raum ist voll." });
      if (back) { delete R.lostSeats[nm]; mem = { id: m._f, name: nm, seat: seat, ready: true, seen: Date.now(), info: cleanInfo(m.info) }; R.members.push(mem); send({ t: "welcome", to: m._f, seat: seat, state: pub() }); if (TUNGAME[R.game]) send({ t: "tun", to: m._f, turn: myTurn() }); addChat("", nm + " ist zurück (Spieler " + (seat + 1) + ").", true); sync(); return; }
      mem = { id: m._f, name: clean(m.name, 24) || "Spieler", seat: seat, ready: false, seen: Date.now(), info: cleanInfo(m.info) };
      R.members.push(mem);
      send({ t: "welcome", to: m._f, seat: seat, state: pub() });
      addChat("", mem.name + " ist beigetreten (Spieler " + (seat + 1) + ").", true); sync(); return;
    }
    if (!mem) return;
    mem.seen = Date.now();
    if (m.t === "ready") { mem.ready = !!m.on; if (m.info) mem.info = cleanInfo(m.info); sync(); }
    else if (m.t === "chat") { var tx = clean(m.text, 300); if (tx) { send({ t: "chat", from: mem.name, text: tx }); addChat(mem.name, tx); } }
    else if (m.t === "bye") { R.members.splice(R.members.indexOf(mem), 1); addChat("", mem.name + " hat den Raum verlassen.", true); sync(); }
    else if (m.t === "glog" && Array.isArray(m.lines)) { m.lines.slice(0, 60).forEach(function (l) { try { api.olog(mem.name, clean(l, 500)); } catch (e) {} }); }
    else if (m.t === "gst" && typeof m.text === "string") { var gt = clean(m.text, 200); if (gt) addChat("", mem.name + ": " + gt, true); }
    else if (m.t === "need-invite" && mem.url) send({ t: "invite", to: mem.id, url: mem.url, turn: myTurn() });
    else if (m.t === "need-tun" && R.started && TUNGAME[R.game]) { send({ t: "tun", to: mem.id, turn: myTurn() }); if (R.tun && R.tun.emu != null) send({ t: "emu", to: mem.id, on: !!R.tun.emu }); }
  }

  /* ----- Gast ----- */
  function join(raw) {
    var code = normCode(raw);
    if (code.length !== 6) return toast("Der Raum-Code hat 6 Zeichen (z. B. ABC-234).");
    if (R) leave(true); api.ologNew(); LG("Trete Raum bei, Launcher " + api.version + ", meine Daten " + JSON.stringify(myInfo()));
    R = { role: "guest", code: code, members: [], chat: [], connecting: true, game: "", players: 0, servers: 0 };
    var me = R; redraw();
    R.to = setTimeout(function () { if (R === me && R.connecting) { toast(R.servers ? "Raum " + fmtCode(code) + " nicht gefunden. Stimmt der Code und ist der Raum noch offen?" : "Online nicht erreichbar. Prüfe die Internetverbindung."); leave(true); } }, 20000);
    ZLRelay.open(code, function (m) { if (R === me) guestMsg(m); }, function (n) { if (R === me) status(n); }).then(function (ch) {
      if (R !== me) return ch.close(); R.ch = ch; if (ch.servers()) hello();
    }, function (e) { toast("Verbindung fehlgeschlagen: " + errText(e)); leave(true); });
  }
  function hello() {
    if (!R || !R.ch || !R.connecting) return; var me = R;
    send({ t: "hello", name: myName(), v: 3, info: myInfo() });
    clearTimeout(R.helloT); R.helloT = setTimeout(function () { if (R === me && R.connecting) hello(); }, 2500);
  }
  function apply(s) { if (!R || !s) return; R.game = GAMES[s.game] ? s.game : "dolphin"; R.players = Number(s.players) || 2; R.assist = !!s.assist; R.started = !!s.started; R.dolphinCode = clean(s.dolphinCode, 40);
    R.members = (s.members || []).slice(0, 4).map(function (m) { return { name: clean(m.name, 24), seat: Number(m.seat) || 0, ready: !!m.ready, host: !!m.host, info: cleanInfo(m.info) }; }); }
  function guestMsg(m) {
    if (!R || !m || typeof m.t !== "string") return; if (!QUIET[m.t] && (!m.to || m.to === R.ch.id)) LG("empfange " + m.t + (m.t === "invite" ? " (Einladung" + (m.turn ? ", mit eigenem Relais des Hosts" : "") + ")" : ""));
    if (m.to && m.to !== R.ch.id) return;
    if (m.t === "welcome" && R.connecting) {
      R.hostId = m._f; R.connecting = false; clearTimeout(R.to); clearTimeout(R.helloT); R.seat = Number(m.seat); R.last = Date.now(); apply(m.state);
      R.timer = setInterval(guestTick, HEART);
      addChat("", "Du bist im Raum " + fmtCode(R.code) + " als Spieler " + (R.seat + 1) + ".", true);
      if (R.started) { if (TUNGAME[R.game]) R.rejoined = true; onStartGuest(); }
      return;
    }
    if (m.t === "full" && R.connecting) { clearTimeout(R.to); toast(clean(m.why, 80) || "Der Raum ist voll."); return leave(true); }
    if (!R.hostId || m._f !== R.hostId) return; // nur der Host bestimmt, was im Raum passiert
    R.last = Date.now();
    if (m.t === "state") { var was = R.started; apply(m.state); if (was && R.game === "dolphin" && R.dolphinCode && R.oldWay) guestDolphin(); if (!R.members.some(function (x) { return x.seat === R.seat; })) { toast("Du wurdest aus dem Raum entfernt."); return leave(true); } if (!was && R.started) onStartGuest(); redraw(); }
    else if (m.t === "chat") addChat(clean(m.from, 24), clean(m.text, 300));
    else if (m.t === "closed") { toast("Der Host hat den Raum geschlossen."); leave(true); }
    else if (m.t === "invite" && typeof m.url === "string") { if (R.invite === m.url) return; R.invite = m.url; R.turn = m.turn && typeof m.turn === "object" ? m.turn : null; api.gbaOpen(gbaOpts({ url: m.url, turn: R.turn })).then(function () { addChat("", "Four Swords wird geöffnet …", true); }, function (e) { toast(errText(e)); }); }
    else if (m.t === "tun") { var first = !R.tunInfo; R.tunInfo = true; R.turn = m.turn && typeof m.turn === "object" ? m.turn : null; if (first && R.started) onStartGuest(); }
    else if (m.t === "emu") { var on = !!m.on; if (on !== !!R.hostEmu) { var was1 = R.hostEmu; R.hostEmu = on; if (R.started && (on || was1)) addChat("", on ? (R.game === "tfh" ? "Der Host hat seinen Azahar-Raum erstellt. Jetzt in Azahar: Multiplayer → Direktverbindung zum Raum → Verbinden." : "Der Host hostet in Dolphin. Jetzt in Dolphin: Werkzeuge → NetPlay starten → Reiter „Verbinden“ → Verbinden.") : (R.game === "tfh" ? "Der Azahar-Raum des Hosts ist zu." : "Der Host hostet in Dolphin nicht mehr."), true); redraw(); } }
    else if (m.t === "dolphin") { var nc = clean(m.code, 40); if (nc && nc !== R.dolphinCode) { R.dolphinCode = nc; R.oldWay = true; addChat("", "Der Host nutzt die alte Methode (Traversal-Server). Host-Code: " + nc + " (schon in Dolphin eingetragen und kopiert)", true); } if (R.started && R.dolphinCode) guestDolphin(); }
  }
  function guestTick() {
    if (!R || R.role !== "guest") return;
    if (Date.now() - R.last > LOST) { toast("Verbindung zum Host verloren."); return leave(true); }
    send({ t: "ping" });
    if (R.started && R.game === "gba" && !R.invite) send({ t: "need-invite" });
    if (R.started && TUNGAME[R.game] && !R.tunInfo) send({ t: "need-tun" });
  }
  function toHost(msg) { send(msg); }
  function onStartGuest() {
    if (TUNGAME[R.game] && R.rejoined && R.tunInfo) { R.launched = true; tunOn(); addChat("", "Du bist wieder im Raum, die Verbindung zum Host wird neu aufgebaut. Läuft dein " + (R.game === "tfh" ? "Azahar" : "Dolphin") + " noch, spielst du einfach weiter. Sonst unten „nochmal öffnen“.", true); return; }
    if (TUNGAME[R.game]) { if (R.tunInfo) { launchTun(); addChat("", R.game === "tfh" ? "Azahar startet Tri Force Heroes. Sobald der Host seinen Raum erstellt hat: Multiplayer → Direktverbindung zum Raum → Verbinden (Adresse und Port sind schon eingetragen)." : "Dolphin öffnet sich. Sobald der Host hostet: Werkzeuge → NetPlay starten → Reiter „Verbinden“ → Verbinden (Adresse und Port sind schon eingetragen).", true); } else { send({ t: "need-tun" }); addChat("", "Das Spiel startet, die Verbindung zum Host wird vorbereitet …", true); } }
    else addChat("", "Das Spiel startet. Das Four-Swords-Fenster öffnet sich von selbst, sobald der Host bereit ist.", true);
  }
  function openDolphin(code) { var g = fsa(); return (emuReady(g) ? Promise.resolve() : install("dolphin")).then(function () { return api.launch(g.t, 0, "netplay", { name: myName(), code: typeof code === "string" ? code : "" }); }).catch(function (e) { toast(errText(e)); }); }
  function guestDolphin() {
    if (!R || R.openedFor === R.dolphinCode) return; R.openedFor = R.dolphinCode;
    api.clip(R.dolphinCode); openDolphin(R.dolphinCode);
    addChat("", "Dolphin öffnet sich. Dort: Werkzeuge → NetPlay beitreten → Verbindungsart „Traversal-Server“ → Verbinden. Der Host-Code steht schon drin.", true);
  }
  // Host: Dolphin-Host-Code aus der Zwischenablage erkennen (im Dolphin-NetPlay-Fenster auf „Kopieren“ klicken)
  function watchClip() {
    if (!R || R.role !== "host" || R.game !== "dolphin") return; var me = R;
    api.clipRead().then(function (t0) {
      me.clip0 = String(t0 || "").trim();
      clearInterval(me.clipT); me.clipT = setInterval(function () {
        if (R !== me || !R.started) return clearInterval(me.clipT);
        api.clipRead().then(function (t) { t = String(t || "").trim(); if (t && t !== me.clip0 && /^[0-9a-fA-F]{8}$/.test(t) && t !== R.dolphinCode) { R.dolphinCode = t; send({ t: "dolphin", code: t }); sync(); addChat("", "Host-Code " + t + " erkannt und an alle geschickt.", true); } });
      }, 1000);
    });
  }

  /* ---------- Verbindungs-Tunnel (Four Swords Adventures über Dolphin, Tri Force Heroes über Azahar) ---------- */
  // Eindeutiger 3DS-Benutzername für Azahar (4–10 Zeichen, nur A–Z 0–9 . _ - Leerzeichen): im Azahar-Raum darf kein Name doppelt sein
  function name3ds(seat) {
    function base(n) { return String(n || "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss").normalize("NFD").replace(/[^A-Za-z0-9._ -]/g, "").replace(/\s+/g, " ").trim().slice(0, 10).trim(); }
    var mem = R.members.find(function (m) { return m.seat === seat; }), b = base(mem ? mem.name : myName());
    var dup = R.members.some(function (m) { return m.seat !== seat && base(m.name).toLowerCase() === b.toLowerCase(); });
    if (b.length < 4 || dup) b = (b.slice(0, 7).trim() + " P" + (seat + 1)).trim();
    if (b.length < 4) b = "Spieler" + (seat + 1);
    return b;
  }
  function tunOn() {
    if (!R || !TUNGAME[R.game]) return Promise.reject(new Error("Kein Tunnel-Spiel"));
    if (R.tunP) return R.tunP; var me = R;
    R.tun = R.tun || { up: false, peers: [], emu: null };
    R.tunP = api.tunStart({ role: R.role, game: R.game, code: R.code, seat: R.role === "host" ? 0 : R.seat, name: myName(), turn: R.role === "host" ? null : R.turn });
    R.tunP.then(function (t) { if (R === me) { R.tun.port = t.port; LG("Tunnel läuft" + (t.port ? ", Emulator verbindet sich mit 127.0.0.1:" + t.port : "")); } }, function (e) { if (R === me) { R.tunP = null; toast(errText(e)); LG("Tunnel-Fehler: " + errText(e)); } });
    return R.tunP;
  }
  function launchTun(again) {
    if (!R || !TUNGAME[R.game]) return; var me = R, g = gameOf(R.game);
    if (!g) return toast("Spiel nicht gefunden.");
    if (R.launched && !again) return; R.launched = true;
    return (emuReady(g) ? Promise.resolve() : install(g.emu)).then(function () { return tunOn(); }).then(function (t) {
      if (R !== me) return;
      return api.launch(g.t, 0, "netplay", { name: myName(), tun: R.role, tunPort: t.port, room: R.code, name3ds: R.game === "tfh" ? name3ds(R.role === "host" ? 0 : R.seat) : "" });
    }).catch(function (e) { if (R === me) R.launched = false; toast(errText(e)); });
  }
  var TUNDRAW = "";
  api.onTunStatus(function (d) {
    if (!R || !d || !TUNGAME[R.game]) return; var T = R.tun = R.tun || { up: false, peers: [], emu: null }, host = R.role === "host";
    if (d.ev === "peer-on") { addChat("", clean(d.name, 24) + " ist im Spiel-Tunnel (" + clean(d.route, 30) + ").", true); }
    else if (d.ev === "peer-off") addChat("", clean(d.name, 24) + ": Tunnel-Verbindung weg. Sein Launcher verbindet sich automatisch neu.", true);
    else if (d.ev === "up") { T.up = true; addChat("", "Verbindung zum Host steht (" + clean(d.route, 30) + ").", true); toHost({ t: "gst", text: "Tunnel zum Host steht (" + clean(d.route, 30) + ")" }); }
    else if (d.ev === "lost") { T.up = false; addChat("", "Verbindung zum Host unterbrochen, wird automatisch neu aufgebaut …", true); }
    else if (d.ev === "back") { T.up = true; addChat("", "Verbindung zum Host ist wieder da (" + clean(d.route, 30) + ").", true); toHost({ t: "gst", text: "Tunnel wieder verbunden (" + clean(d.route, 30) + ")" }); }
    else if (d.ev === "emu" && host) { var was0 = T.emu; T.emu = !!d.on; send({ t: "emu", on: !!d.on }); if (d.on || was0) addChat("", d.on ? (R.game === "tfh" ? "Dein Azahar-Raum ist offen. Deine Mitspieler können jetzt verbinden." : "Dolphin hostet. Deine Mitspieler können jetzt verbinden.") : (R.game === "tfh" ? "Dein Azahar-Raum ist zu." : "Dolphin hostet nicht mehr."), true); }
    else if (d.ev === "error") toast("Tunnel: " + clean(d.text, 120));
    else if (d.ev === "stat") {
      if (host) T.peers = (d.peers || []).map(function (p) { return { seat: Number(p.seat) || 0, name: clean(p.name, 24), rtt: p.rtt == null ? null : Number(p.rtt), route: clean(p.route, 30) }; });
      else { T.up = !!d.up; T.rtt = d.rtt == null ? null : Number(d.rtt); T.route = clean(d.route, 30); }
    }
    // nur neu zeichnen, wenn sich etwas Sichtbares geändert hat (Ping in Stufen von 10 ms)
    var key = JSON.stringify([T.up, T.emu, T.route, Math.round((T.rtt || 0) / 10), (T.peers || []).map(function (p) { return [p.seat, p.route, Math.round((p.rtt || 0) / 10)]; })]);
    if (key !== TUNDRAW) { TUNDRAW = key; redraw(); }
  });
  function pingText(ms) { return ms == null ? "Ping wird gemessen" : "Ping " + ms + " ms" + (ms < 60 ? " (sehr gut)" : ms < 120 ? " (gut)" : ms < 200 ? " (geht)" : " (hoch, Puffer erhöhen)"); }
  function tunCard(c) {
    var T = R.tun || {}, host = R.role === "host";
    var box = el("div", "plist");
    if (host) {
      var others = R.members.filter(function (m) { return !m.host; });
      if (!others.length) box.appendChild(el("p", "emsg", "Noch keine Mitspieler."));
      others.forEach(function (m) {
        var p = (T.peers || []).find(function (x) { return x.seat === m.seat; }), li = el("div", "pl");
        li.appendChild(el("span", "pseat p" + (m.seat + 1), "P" + (m.seat + 1)));
        var pn = el("span", "pname", m.name); pn.appendChild(el("small", p ? "" : "pwarn", p ? pingText(p.rtt) + " · " + p.route : "noch nicht im Tunnel")); li.appendChild(pn);
        var rd = el("span", "pready" + (p ? " ok" : "")); rd.innerHTML = p ? ic("check", "s14") : ""; rd.appendChild(document.createTextNode(p ? "Verbunden" : "Wartet")); li.appendChild(rd);
        box.appendChild(li);
      });
    } else {
      var li2 = el("div", "pl"); li2.appendChild(el("span", "pseat p1", "Host"));
      var pn2 = el("span", "pname", T.up ? "Verbunden" : "Verbinde …"); if (T.up) pn2.appendChild(el("small", "", pingText(T.rtt) + " · " + (T.route || "direkt"))); li2.appendChild(pn2); box.appendChild(li2);
    }
    c.appendChild(box);
  }

  function start() {
    if (!R || R.role !== "host") return;
    var mi = myInfo(); R.members[0].info = mi;
    if (R.game === "gba" && !mi.gba) return toast("Du brauchst als Host die Four-Swords-Datei (.gba). Leg sie in den Einsortier-Ordner.");
    if (R.game === "dolphin" && !mi.fsa) return toast("Du brauchst die Spieldatei von Four Swords Adventures. Leg sie in den Einsortier-Ordner.");
    if (R.game === "tfh" && !mi.tfh) return toast("Du brauchst die Spieldatei von Tri Force Heroes. Leg sie in den Einsortier-Ordner.");
    if (R.game === "gba") { var mx = 1; R.members.forEach(function (m) { mx = Math.max(mx, m.seat + 1); }); R.players = Math.max(2, Math.min(4, mx)); } // nur so viele Spieler wie wirklich da sind (sonst laufen leere Game Boys mit und alles ruckelt)
    if (lvMismatch()) addChat("", "Achtung: Nicht alle haben dieselbe Launcher-Version (neueste: " + showVer(newestLv()) + "). Wenn etwas nicht klappt, bitte zuerst alle updaten.", true);
    if (TUNGAME[R.game]) send({ t: "tun", turn: myTurn() });
    R.started = true; sync();
    if (R.game === "dolphin") { launchTun(); addChat("", "Dolphin öffnet sich. Dort: Werkzeuge → NetPlay starten → Reiter „Hosten“ → Four Swords Adventures → Hosten. Alles andere (Verbindungsart, Port) ist schon eingestellt.", true); }
    else if (R.game === "tfh") { launchTun(); addChat("", "Azahar startet Tri Force Heroes. Dort: Multiplayer → Raum erstellen → Raum erstellen (Name, Port und „Nicht gelistet“ sind schon eingetragen). Danach verbinden sich deine Mitspieler.", true); }
    else { api.gbaOpen(gbaOpts({ players: R.players, assist: R.assist, host: true })).then(function () { addChat("", "Four Swords wird geladen. Die Online-Sitzung startet automatisch, die Einladungen gehen von selbst an deine Mitspieler.", true); }, function (e) { R.started = false; sync(); toast(errText(e)); }); }
  }
  api.onGbaStatus(function (d) {
    if (!R || !d) return;
    var T = { rom: "Spieldatei geladen.", hosting: "Online-Sitzung läuft. Einladungen gehen raus …", "host-failed": "Die Online-Sitzung im Four-Swords-Fenster konnte nicht starten" + (d.text ? ": " + d.text : ".") + " Klick „Fenster wieder öffnen“.", timeout: "Das Four-Swords-Fenster hat zu lange gebraucht. Klick „Fenster wieder öffnen“." };
    T["p2p-ok"] = R.role === "host" ? "Ein Mitspieler ist verbunden (" + (d.text || "direkt") + ")." : "Mit dem Host verbunden (" + (d.text || "direkt") + "). Bild und Ton kommen gleich.";
    T["p2p-fail"] = d.text || "Verbindung gescheitert.";
    T["p2p-norelay"] = "Hinweis: Kein Relais-Server erreichbar. Es wird nur eine direkte Verbindung versucht. Klappt die nicht, muss der Host unter „Relais-Server“ einen eintragen.";
    T["p2p-wait"] = "Der Host hat geantwortet, Verbindung wird aufgebaut …";
    T["seat-lost"] = (d.text || "Ein Mitspieler") + " hat die Verbindung verloren. Sein Platz bleibt frei, er kommt automatisch zurück ins Spiel.";
    T["seat-back"] = (d.text || "Ein Mitspieler") + " ist wieder im Spiel.";
    T["guest-lost"] = "Verbindung zum Host verloren. Ich verbinde automatisch neu, dein Platz bleibt frei.";
    T["guest-back"] = "Wieder verbunden, du bist zurück im Spiel.";
    if (R.role === "guest" && d.step && /^(p2p-|guest-)/.test(d.step)) send({ t: "gst", step: d.step, text: T[d.step] });
    if (d.step && T[d.step]) addChat("", T[d.step], true);
    else if (d.text && /unavailable|failed|expired|invalid|closed|disconnect/i.test(d.text)) addChat("", "Four Swords: " + d.text, true);
  });
  api.onGbaInvites(function (list) {
    if (!R || R.role !== "host" || R.game !== "gba") return; var n = 0;
    R.members.forEach(function (m) { if (m.host) return; var inv = list.find(function (x) { return x.player === m.seat; }); if (inv && inv.url && m.url !== inv.url) { m.url = inv.url; send({ t: "invite", to: m.id, url: inv.url, turn: myTurn() }); n++; } });
    if (n) addChat("", n + " Einladung" + (n > 1 ? "en" : "") + " an deine Mitspieler geschickt.", true);
  });

  /* ---------- Oberfläche ---------- */
  function row() { return el("div", "row"); }
  function input(ph, val, max) { var i = el("input", "zin"); i.placeholder = ph; i.value = val || ""; if (max) i.maxLength = max; return i; }
  window.drawOnline = drawOnline = function () {
    var V = $("onsec"), keep = V.querySelector(".chatin"), draft = keep ? keep.value : "", focused = keep && document.activeElement === keep;
    var chatScroll = V.querySelector(".chatlog"), atBottom = !chatScroll || chatScroll.scrollTop + chatScroll.clientHeight >= chatScroll.scrollHeight - 8;
    V.innerHTML = "";
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Online-Räume")); tl.appendChild(el("p", null, "Erstelle einen Raum, schick den 6-stelligen Raum-Code an deine Freunde und spielt Four Swords, Four Swords Adventures oder Tri Force Heroes zusammen über das Internet.")); top.appendChild(tl); V.appendChild(top);
    var grid = el("div", "lgrid"); V.appendChild(grid);
    if (!R) return lobby(grid);
    if (R.connecting) { var c0 = card("sword", R.role === "host" ? "Raum wird erstellt …" : "Verbinde mit Raum " + fmtCode(R.code) + " …"); c0.appendChild(el("p", "emsg", R.servers ? "Mit " + R.servers + " Server" + (R.servers > 1 ? "n" : "") + " verbunden" + (R.role === "guest" ? ", suche den Raum …" : " …") : "Verbinde mit den Online-Servern …")); var r0 = row(); r0.appendChild(btn("x", "Abbrechen", "sm", function () { leave(); })); c0.appendChild(r0); grid.appendChild(c0); return; }

    // Raum
    var cr = card("sword", "Raum"); var big = el("div", "roomcode", fmtCode(R.code)); cr.appendChild(big);
    cr.appendChild(el("p", null, GAMES[R.game] + " · " + R.players + " Spieler"));
    cr.appendChild(el("p", "emsg", R.servers ? "Verbunden über " + R.servers + " Server" + (R.servers > 1 ? "" : " (die anderen werden weiter versucht)") + "." : "Verbindung unterbrochen, wird neu aufgebaut …"));
    var rr = row(); rr.appendChild(btn("checks", "Code kopieren", "sm", function () { api.clip(fmtCode(R.code)); toast("Raum-Code kopiert."); }));
    rr.appendChild(btn("folder", "Protokoll öffnen", "sm", function () { api.ologOpen(); }));
    rr.appendChild(btn("x", R.role === "host" ? "Raum schließen" : "Raum verlassen", "sm", function () { leave(); })); cr.appendChild(rr); grid.appendChild(cr);

    // Spieler
    var cp = card("crown", "Spieler (" + R.members.length + " / " + R.players + ")"); var ul = el("div", "plist");
    for (var s = 0; s < R.players; s++) {
      var m = R.members.find(function (x) { return x.seat === s; }), li = el("div", "pl" + (m ? "" : " empty"));
      li.appendChild(el("span", "pseat p" + (s + 1), "P" + (s + 1)));
      var pn = el("span", "pname", m ? m.name + (m.host ? " (Host)" : "") + (R.role === "guest" && s === R.seat ? " · du" : "") : "Freier Platz"); var it = m ? infoText(m) : ""; if (it) { pn.appendChild(el("small", "pwarn", it)); } li.appendChild(pn);
      if (m) { var rd = el("span", "pready" + (m.ready ? " ok" : "")); rd.innerHTML = m.ready ? ic("check", "s14") : ""; rd.appendChild(document.createTextNode(m.ready ? "Bereit" : "Wartet")); li.appendChild(rd); }
      ul.appendChild(li);
    }
    cp.appendChild(ul);
    if (R.game === "gba" && R.role === "host" && !myTurn()) cp.appendChild(el("p", "emsg warn", "Du hast keinen Relais-Server eingetragen. Bei euch klappt die direkte Verbindung nicht, dann bleibt das Bild beim Mitspieler schwarz. Raum verlassen und unter „Relais-Server“ einen eintragen."));
    if (lvMismatch()) { var me0 = R.role === "host" ? R.members[0] : R.members.find(function (x) { return x.seat === R.seat; }), mine = me0 && lvText(me0);
      cp.appendChild(el("p", "emsg warn", mine ? "Dein Launcher ist nicht auf dem neuesten Stand (du: " + showVer(api.version || "?") + ", neueste im Raum: " + showVer(newestLv()) + "). Bitte update, sonst kann das Online-Spiel Fehler machen." : "Nicht alle haben dieselbe Launcher-Version. Alle sollten auf der neuesten Version (" + showVer(newestLv()) + ") sein, sonst kann das Online-Spiel Fehler machen.")); }
    if (R.role === "guest") { var me = R.members.find(function (x) { return x.seat === R.seat; }); var r2 = row(); r2.appendChild(btn("check", me && me.ready ? "Nicht mehr bereit" : "Bereit", me && me.ready ? "sm" : "sm go", function () { toHost({ t: "ready", on: !(me && me.ready), info: myInfo() }); })); cp.appendChild(r2); }
    grid.appendChild(cp);

    // Spiel
    var cg = card("play", "Spiel"); gameCard(cg); grid.appendChild(cg);

    // Chat
    var cc = card("note", "Chat"), log = el("div", "chatlog");
    R.chat.forEach(function (x) { var p = el("div", "cmsg" + (x.sys ? " sys" : "")); if (!x.sys) p.appendChild(el("b", null, x.from + ": ")); p.appendChild(document.createTextNode(x.text)); log.appendChild(p); });
    cc.appendChild(log); var ci = input("Nachricht …", draft, 300); ci.className = "zin chatin";
    var send = function () { var t = clean(ci.value, 300); if (!t || !R) return; ci.value = ""; if (R.role === "host") { send({ t: "chat", from: myName(), text: t }); addChat(myName(), t); } else toHost({ t: "chat", text: t }); };
    ci.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); send(); } });
    var r3 = row(); r3.className = "row chatrow"; r3.appendChild(ci); r3.appendChild(btn("right", "Senden", "sm", send)); cc.appendChild(r3); grid.appendChild(cc);
    if (atBottom) log.scrollTop = log.scrollHeight; else log.scrollTop = chatScroll.scrollTop;
    if (focused) { ci.focus(); }
  };
  function gameCard(c) {
    var host = R.role === "host";
    if (!R.started) {
      if (host) {
        var allReady = R.members.every(function (m) { return m.ready; }), others = R.members.length > 1, mi = myInfo();
        c.appendChild(el("p", null, !others ? "Warte auf Mitspieler …" : allReady ? "Alle sind bereit. Du kannst starten." : "Warte, bis alle auf „Bereit“ gedrückt haben."));
        if (R.game === "gba") {
          c.appendChild(el("p", "emsg", "Nur du brauchst die Four-Swords-Datei (.gba). Beim Start lädt der Launcher sie selbst, startet die Online-Sitzung und schickt jedem Mitspieler seine Einladung. Deine Freunde sehen ihr Bild und steuern ihren Link."));
          if (!mi.gba) c.appendChild(el("p", "emsg warn", "Keine Four-Swords-Datei (.gba) gefunden. Leg sie in den Einsortier-Ordner."));
        } else if (R.game === "tfh") {
          c.appendChild(el("p", "emsg", "Alle brauchen ihre eigene Spieldatei von Tri Force Heroes (dieselbe Version) und Azahar (installiert der Launcher bei Bedarf). Beim Start öffnet sich Azahar bei allen, die Verbindung läuft über den Launcher. Keine Portfreigabe nötig."));
          if (R.players === 3 && R.members.length < 3) c.appendChild(el("p", "emsg", "Tri Force Heroes braucht für die Abenteuer genau 3 Spieler. Zu zweit geht nur das Kolosseum."));
          if (!mi.tfh) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Tri Force Heroes gefunden."));
          if (!myTurn()) c.appendChild(el("p", "emsg warn", "Du hast keinen Relais-Server eingetragen. Klappt die direkte Verbindung nicht (bei euch bisher so), braucht der Host einen. Raum verlassen und unter „Relais-Server“ eintragen."));
        } else {
          c.appendChild(el("p", "emsg", "Alle brauchen dieselbe Version von Four Swords Adventures. Dolphin installiert der Launcher bei Bedarf. Beim Start öffnet sich Dolphin bei allen, die Verbindung läuft über den Launcher. Keine Portfreigabe und kein Host-Code nötig."));
          if (!mi.fsa) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Four Swords Adventures gefunden."));
          if (!myTurn()) c.appendChild(el("p", "emsg warn", "Du hast keinen Relais-Server eingetragen. Klappt die direkte Verbindung nicht (bei euch bisher so), braucht der Host einen. Raum verlassen und unter „Relais-Server“ eintragen."));
        }
        var r = row(); var b = btn("play", "Spiel starten", "sm go", start); b.disabled = !others || !allReady; r.appendChild(b); c.appendChild(r);
      } else {
        c.appendChild(el("p", null, "Warte, bis der Host das Spiel startet."));
        c.appendChild(el("p", "emsg", R.game === "gba" ? "Du brauchst keine Spieldatei. Das Four-Swords-Fenster öffnet sich beim Start von selbst, du bekommst Bild und Ton und steuerst deinen Link." : R.game === "tfh" ? "Du brauchst deine eigene Spieldatei von Tri Force Heroes (dieselbe Version wie der Host). Azahar öffnet sich beim Start von selbst, Adresse und Port sind dann schon eingetragen." : "Du brauchst dieselbe Version von Four Swords Adventures wie der Host. Dolphin öffnet sich beim Start von selbst, Adresse und Port sind dann schon eingetragen."));
        if (R.game === "dolphin" && !myInfo().fsa) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Four Swords Adventures gefunden."));
        if (R.game === "tfh" && !myInfo().tfh) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Tri Force Heroes gefunden."));
      }
      return;
    }
    if (R.game === "gba") {
      if (host) {
        c.appendChild(el("p", null, "Four Swords läuft in einem eigenen Fenster. Die Spieldatei und die Online-Sitzung startet der Launcher automatisch, die Einladungen gehen von selbst raus."));
        c.appendChild(el("p", "emsg", "Wenn ein Mitspieler kein Bild bekommt: „Fenster wieder öffnen“ startet die Sitzung neu und verschickt neue Einladungen."));
        var r4 = row();
        r4.appendChild(btn("window", "Fenster wieder öffnen", "sm", function () { R.members.forEach(function (m) { m.url = null; }); api.gbaOpen(gbaOpts({ players: R.players, assist: R.assist, host: true })).catch(function (e) { toast(errText(e)); }); }));
        c.appendChild(r4);
      } else {
        c.appendChild(el("p", null, R.invite ? "Du bist verbunden. Das Four-Swords-Fenster ist offen." : "Warte auf die Einladung vom Host …"));
        if (R.invite) { var r5 = row(); r5.appendChild(btn("window", "Fenster wieder öffnen", "sm", function () { api.gbaOpen(gbaOpts({ url: R.invite, turn: R.turn })); })); c.appendChild(r5); }
      }
    } else {
      // Four Swords Adventures (Dolphin) und Tri Force Heroes (Azahar) über den Tunnel
      var tf = R.game === "tfh", hostEmu = host ? R.tun && R.tun.emu : R.hostEmu, steps = el("ol");
      if (host) (tf ? ["Azahar hat Tri Force Heroes gestartet. Oben im Menü: Multiplayer → Raum erstellen.", "Im Fenster nichts ändern (Name, Port und „Nicht gelistet“ sind eingetragen), Spiel wählen → „Raum erstellen“.", "Im Spiel: alle gehen bis zur Plaza in die Burg, dann Mehrspieler → Lokales Spiel.", "Jeder braucht in Azahar einen eigenen Namen. Der Launcher setzt ihn automatisch auf deinen Raum-Namen."]
        : ["In Dolphin: Werkzeuge → NetPlay starten → Reiter „Hosten“ → Four Swords Adventures auswählen → Hosten. (Direkte Verbindung und Port sind schon eingestellt.)", "Warte, bis alle im NetPlay-Fenster sind. Dann „Controller zuweisen“ → für jeden Spieler einen GBA-Port wählen → Start.", "Ruckelt es? Im NetPlay-Fenster den Puffer (Buffer) etwas erhöhen. Faustregel: Ping geteilt durch 8, mindestens 4."]).forEach(function (t) { steps.appendChild(el("li", null, t)); });
      else (tf ? ["Azahar hat Tri Force Heroes gestartet.", hostEmu ? "Der Host-Raum ist offen: Multiplayer → Direktverbindung zum Raum → Verbinden. (Adresse 127.0.0.1 und Port sind dein Tunnel, nicht ändern.)" : "Warte, bis der Host seinen Raum erstellt hat. Dann: Multiplayer → Direktverbindung zum Raum → Verbinden.", "Im Spiel: zur Plaza in die Burg, dann Mehrspieler → Lokales Spiel."]
        : [hostEmu ? "Der Host hostet: In Dolphin Werkzeuge → NetPlay starten → Reiter „Verbinden“ → Verbinden. (Adresse 127.0.0.1 und Port sind dein Tunnel, nicht ändern.)" : "Warte, bis der Host in Dolphin hostet. Dann: Werkzeuge → NetPlay starten → Reiter „Verbinden“ → Verbinden.", "Der Host weist die Controller zu und startet das Spiel."]).forEach(function (t) { steps.appendChild(el("li", null, t)); });
      c.appendChild(el("p", null, host ? (hostEmu ? (tf ? "Dein Azahar-Raum ist offen." : "Dolphin hostet.") : (tf ? "Warte auf deinen Azahar-Raum …" : "Warte, bis Dolphin hostet …")) : (hostEmu ? "Der Host ist bereit." : "Warte auf den Host …")));
      tunCard(c); c.appendChild(steps);
      var r9 = row(); r9.appendChild(btn("play", tf ? "Azahar nochmal öffnen" : "Dolphin nochmal öffnen", "sm", function () { launchTun(true); })); c.appendChild(r9);
      if (!tf) { // alte Methode als Notlösung (Traversal-Server von Dolphin, Host-Code)
        var det = el("details", "oldway"); det.appendChild(el("summary", null, "Notlösung: alte Methode mit Host-Code (Traversal-Server)"));
        det.appendChild(el("p", "emsg", "Nur falls der Tunnel bei euch gar nicht klappt. Dann braucht Dolphin selbst eine direkte Verbindung, das ging bei euch bisher nicht."));
        if (host) {
          var di = input("Host-Code von Hand eintragen", "", 40), r6 = row(); r6.className = "row chatrow"; r6.appendChild(di);
          r6.appendChild(btn("right", "An alle senden", "sm", function () { var code = clean(di.value, 40); if (!code) return; R.dolphinCode = code; send({ t: "dolphin", code: code }); sync(); toast("Host-Code verschickt."); }));
          det.appendChild(r6); var r7 = row(); r7.appendChild(btn("play", "Dolphin mit Traversal-Server öffnen", "sm", function () { openDolphin(""); watchClip(); })); det.appendChild(r7);
        } else if (R.dolphinCode) { det.appendChild(el("p", null, "Host-Code: " + R.dolphinCode)); var r8 = row(); r8.appendChild(btn("play", "Dolphin mit Host-Code öffnen", "sm", function () { R.openedFor = null; guestDolphin(); })); det.appendChild(r8); }
        c.appendChild(det);
      }
    }
  }
  function lobby(grid) {
    var cn = card("pen", "Dein Name"), ni = input("Wie sollen dich die anderen sehen?", st.name, 24);
    ni.addEventListener("input", function () { st.name = clean(ni.value, 24); save(); }); cn.appendChild(ni); cn.appendChild(el("p", "emsg", "Wird im Raum und im Chat angezeigt.")); grid.appendChild(cn);
    var ct = card("route", "Relais-Server (für alle Online-Spiele)"), tt = (D && D.cfg && D.cfg.turn) || {};
    ct.appendChild(el("p", "emsg", "Wenn eure Router keine direkte Verbindung erlauben (bei euch so), laufen die Online-Spiele über einen Relais-Server. Die öffentlichen Gratis-Server funktionieren nicht mehr, darum braucht der Host einen eigenen: kostenlos bei expressturn.com (Konto anlegen, im Dashboard stehen Adresse, Benutzername und Passwort). Nur der Host trägt ihn ein, der Launcher gibt ihn an die Mitspieler weiter."));
    var tu = input("Adresse, z. B. free.expressturn.com:3478", (tt.urls || []).join(" "), 300), tn = input("Benutzername", tt.username || "", 200), tp = input("Passwort", tt.credential || "", 200); tp.type = "password";
    [tu, tn, tp].forEach(function (x) { ct.appendChild(x); });
    var rt = row(); rt.appendChild(btn("check", "Speichern", "sm go", function () { api.turnSet(tu.value.trim() ? { urls: tu.value, username: tn.value, credential: tp.value } : null).then(function (t) { if (D && D.cfg) D.cfg.turn = t; toast(t ? "Relais-Server gespeichert." : (tu.value.trim() ? "Diese Adresse versteht der Launcher nicht. Beispiel: free.expressturn.com:3478" : "Eigener Relais-Server entfernt.")); redraw(); }); }));
    rt.appendChild(btn("refresh", "Testen", "sm", function () { var t = tu.value.trim() ? { urls: tu.value, username: tn.value, credential: tp.value } : null; if (!t) return toast("Erst Adresse, Benutzername und Passwort eintragen.");
      api.turnSet(t).then(function (sv) { if (D && D.cfg) D.cfg.turn = sv; if (!sv) { st.turnTest = "Diese Adresse versteht der Launcher nicht. Beispiel: free.expressturn.com:3478"; return redraw(); } st.turnTest = "Teste …"; redraw();
        testTurn(sv).then(function (r) { st.turnTest = r; LG("Relais-Test: " + r); redraw(); }); }); }));
    ct.appendChild(rt);
    if (st.turnTest) ct.appendChild(el("p", /^Funktioniert/.test(st.turnTest) ? "emsg" : "emsg warn", st.turnTest));
    ct.appendChild(el("p", tt.urls && tt.urls.length ? "emsg" : "emsg warn", tt.urls && tt.urls.length ? "Aktiv: " + tt.urls.join(", ") : "Noch kein eigener Relais-Server gespeichert."));
    var cc = card("plus", "Raum erstellen"); var sel = st.roomGame || "gba", pl = st.roomPlayers || 4, as = !!st.roomAssist;
    var gr = el("div", "seg"); ["gba", "dolphin", "tfh"].forEach(function (k) { var b = el("button", "segb" + (k === sel ? " on" : ""), GAMES[k]); b.type = "button"; b.onclick = function () { st.roomGame = k; save(); redraw(); }; gr.appendChild(b); }); cc.appendChild(gr);
    if (sel === "tfh" && pl > 3) pl = 3;
    var pr = el("div", "seg"); (sel === "tfh" ? [2, 3] : [2, 3, 4]).forEach(function (n) { var b = el("button", "segb" + (n === pl ? " on" : ""), n + " Spieler"); b.type = "button"; b.onclick = function () { st.roomPlayers = n; save(); redraw(); }; pr.appendChild(b); }); cc.appendChild(pr);
    if (sel === "gba") { var lab = el("label", "chk"), cb = el("input"); cb.type = "checkbox"; cb.checked = as; cb.onchange = function () { st.roomAssist = cb.checked; save(); }; lab.appendChild(cb); lab.appendChild(document.createTextNode(" Four-Swords-Verbindungshilfe (nur wenn das Spiel beim Verbinden hängt)")); cc.appendChild(lab); }
    var r = row(); r.appendChild(btn("plus", "Raum erstellen", "sm go", function () { create(sel, pl, sel === "gba" && !!st.roomAssist); })); cc.appendChild(r); grid.appendChild(cc); grid.appendChild(ct);
    var cj = card("right", "Raum beitreten"), ji = input("Raum-Code, z. B. ABC-234", "", 9); ji.style.textTransform = "uppercase";
    ji.addEventListener("keydown", function (e) { if (e.key === "Enter") join(ji.value); }); cj.appendChild(ji);
    var r2 = row(); r2.appendChild(btn("right", "Beitreten", "sm go", function () { join(ji.value); })); cj.appendChild(r2); grid.appendChild(cj);
    var ci = card("info", "So funktioniert’s"); var ol = el("ol");
    ["Four Swords (GBA): Nur der Host braucht die Spieldatei. Das Spiel läuft über die mgba-splitscreen-Web-Version in einem eigenen Fenster.", "Four Swords Adventures: Läuft über Dolphin-Netplay. Alle brauchen Dolphin und dieselbe Spieldatei.", "Tri Force Heroes: Läuft über Azahar-Räume, für die Abenteuer zu dritt. Alle brauchen ihre eigene Spieldatei (dieselbe Version).", "Four Swords Adventures und Tri Force Heroes verbinden sich über den Launcher (direkt oder über den Relais-Server des Hosts). Niemand muss im Router Ports freigeben.", "Der Raum läuft verschlüsselt über mehrere Online-Server. Ihr braucht keine Portfreigabe, das klappt auch hinter strengen Routern."].forEach(function (t) { ol.appendChild(el("li", null, t)); });
    ci.appendChild(ol); grid.appendChild(ci);
  }
  window.__room = { create: create, join: join, leave: leave, now: function () { return R; }, chat: function (t) { if (!R) return; if (R.role === "host") { send({ t: "chat", from: myName(), text: t }); addChat(myName(), t); } else toHost({ t: "chat", text: t }); }, ready: function (on) { toHost({ t: "ready", on: on, info: myInfo() }); }, dolphin: function (c) { R.dolphinCode = c; send({ t: "dolphin", code: c }); sync(); } };
  api.onGbaClosed(function () { if (R) addChat("", "Four-Swords-Fenster geschlossen.", true); });
  window.addEventListener("beforeunload", function () { leave(true); });
})();
