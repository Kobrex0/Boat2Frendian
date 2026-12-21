/* Online-Räume: Raum-Code (6 Zeichen) -> verschlüsselter Kanal über mehrere öffentliche MQTT-Server (relay.js).
   Kein PC-zu-PC-Aufbau nötig, daher klappt der Beitritt auch hinter strengen Routern.
   Spiel läuft über Dolphin-Netplay (Four Swords Adventures) bzw. die mgba-splitscreen-Web-Version (Four Swords GBA). */
(function () {
  var R = null; // aktueller Raum
  var ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var GAMES = { gba: "Four Swords (GBA)", dolphin: "Four Swords Adventures (GameCube)" };
  var HEART = 4000, LOST = 25000;
  function myName() { return (st.name || "").trim() || "Spieler"; }
  function clean(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n); }
  function fmtCode(c) { return c.slice(0, 3) + "-" + c.slice(3); }
  function normCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function newCode() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.from(a, function (b) { return ABC[b % ABC.length]; }).join(""); }
  function fsa() { return ALL.find(function (g) { return g.online === "dolphin"; }); }
  function fsg() { return ALL.find(function (g) { return g.online === "gba"; }); }
  function errText(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }

  function pub() { return { code: R.code, game: R.game, players: R.players, assist: !!R.assist, started: !!R.started, dolphinCode: R.dolphinCode || "",
    members: R.members.map(function (m) { return { name: m.name, seat: m.seat, ready: !!m.ready, host: !!m.host, info: m.info || {} }; }) }; }
  // Was hat dieser Launcher für das Online-Spiel? (Spieldatei, Region, Dolphin)
  function myInfo() {
    var o = { dol: !!(D && D.cfg.emuPaths && D.cfg.emuPaths.dolphin), lv: String(api.version || "") }, g = fsa(), k = g && g.t + "#0", f = k && D.cfg.files[k];
    if (f) { var c = ((D.cfg.cands || {})[k] || []).find(function (x) { return x.p === f; }); o.fsa = (c && c.reg) || "?"; }
    var gk = fsg() && fsg().t + "#0", gl = gk ? [D.cfg.files[gk]].concat(((D.cfg.cands || {})[gk] || []).map(function (x) { return x.p; })) : [];
    o.gba = gl.some(function (p) { return p && /\.gba$/i.test(p); });
    return o;
  }
  function cleanInfo(i) { i = i && typeof i === "object" ? i : {}; return { dol: !!i.dol, gba: !!i.gba, fsa: typeof i.fsa === "string" ? i.fsa.slice(0, 2) : null, lv: typeof i.lv === "string" && /^\d+(\.\d+){0,3}$/.test(i.lv) ? i.lv : "" }; }
  // Launcher-Versionen vergleichen: Im Online-Raum sollen alle die neueste haben
  function vcmp(a, b) { a = String(a || "0").split(".").map(Number); b = String(b || "0").split(".").map(Number); for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; }
  function seatNames() { var a = ["", "", "", ""]; (R ? R.members : []).forEach(function (m) { if (m.seat >= 0 && m.seat < 4) a[m.seat] = m.name || ""; }); return a; }
  function themeVars() { try { var cs = getComputedStyle(document.documentElement), g = function (k) { return (cs.getPropertyValue(k) || "").trim(); }; return { bg: g("--bg"), surf: g("--surf"), elev: g("--elev"), acc: g("--acc"), onAcc: g("--on-acc"), tx: g("--tx"), tx2: g("--tx2"), bd: g("--bd") }; } catch (e) { return null; } }
  function gbaOpts(o) { o.names = seatNames(); o.theme = themeVars(); return o; }
  function newestLv() { var n = ""; (R ? R.members : []).forEach(function (m) { var v = m.info && m.info.lv; if (v && (!n || vcmp(v, n) > 0)) n = v; }); return n; }
  function lvText(m) { var n = newestLv(), v = m.info && m.info.lv; if (!n) return ""; if (!v) return "alte Launcher-Version (vor 0.9.6), bitte auf " + n + " updaten"; return vcmp(v, n) < 0 ? "Launcher " + v + ", bitte auf " + n + " updaten" : ""; }
  function lvMismatch() { var n = newestLv(); return !!n && R.members.some(function (m) { return lvText(m); }); }
  function infoText(m) { if (!R || !m.info) return ""; var a = lvText(m), b = infoText0(m); return a && b ? a + " · " + b : a || b; }
  function infoText0(m) {
    if (R.game === "dolphin") { var x = []; if (!m.info.fsa) x.push("keine Spieldatei"); if (!m.info.dol && !m.host) x.push("Dolphin wird beim Start installiert");
      var h = R.members.find(function (y) { return y.host; }); if (m.info.fsa && h && h.info && h.info.fsa && m.info.fsa !== "?" && h.info.fsa !== "?" && m.info.fsa !== h.info.fsa) x.push("andere Version als der Host (" + regName(m.info.fsa) + ")");
      return x.join(" · "); }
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
    clearInterval(r.timer); clearTimeout(r.to);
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
    gone.forEach(function (m) { R.members.splice(R.members.indexOf(m), 1); addChat("", m.name + " hat die Verbindung verloren.", true); });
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
      var seat = freeSeat();
      if (seat < 0 || R.started) return send({ t: "full", to: m._f, why: R.started ? "Das Spiel läuft schon." : "Der Raum ist voll." });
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
  function apply(s) { if (!R || !s) return; R.game = s.game === "gba" ? "gba" : "dolphin"; R.players = Number(s.players) || 2; R.assist = !!s.assist; R.started = !!s.started; R.dolphinCode = clean(s.dolphinCode, 40);
    R.members = (s.members || []).slice(0, 4).map(function (m) { return { name: clean(m.name, 24), seat: Number(m.seat) || 0, ready: !!m.ready, host: !!m.host, info: cleanInfo(m.info) }; }); }
  function guestMsg(m) {
    if (!R || !m || typeof m.t !== "string") return; if (!QUIET[m.t] && (!m.to || m.to === R.ch.id)) LG("empfange " + m.t + (m.t === "invite" ? " (Einladung" + (m.turn ? ", mit eigenem Relais des Hosts" : "") + ")" : ""));
    if (m.to && m.to !== R.ch.id) return;
    if (m.t === "welcome" && R.connecting) {
      R.hostId = m._f; R.connecting = false; clearTimeout(R.to); clearTimeout(R.helloT); R.seat = Number(m.seat); R.last = Date.now(); apply(m.state);
      R.timer = setInterval(guestTick, HEART);
      addChat("", "Du bist im Raum " + fmtCode(R.code) + " als Spieler " + (R.seat + 1) + ".", true);
      if (R.started) onStartGuest();
      return;
    }
    if (m.t === "full" && R.connecting) { clearTimeout(R.to); toast(clean(m.why, 80) || "Der Raum ist voll."); return leave(true); }
    if (!R.hostId || m._f !== R.hostId) return; // nur der Host bestimmt, was im Raum passiert
    R.last = Date.now();
    if (m.t === "state") { var was = R.started; apply(m.state); if (was && R.game === "dolphin" && R.dolphinCode) guestDolphin(); if (!R.members.some(function (x) { return x.seat === R.seat; })) { toast("Du wurdest aus dem Raum entfernt."); return leave(true); } if (!was && R.started) onStartGuest(); redraw(); }
    else if (m.t === "chat") addChat(clean(m.from, 24), clean(m.text, 300));
    else if (m.t === "closed") { toast("Der Host hat den Raum geschlossen."); leave(true); }
    else if (m.t === "invite" && typeof m.url === "string") { if (R.invite === m.url) return; R.invite = m.url; R.turn = m.turn && typeof m.turn === "object" ? m.turn : null; api.gbaOpen(gbaOpts({ url: m.url, turn: R.turn })).then(function () { addChat("", "Four Swords wird geöffnet …", true); }, function (e) { toast(errText(e)); }); }
    else if (m.t === "dolphin") { var nc = clean(m.code, 40); if (nc && nc !== R.dolphinCode) { R.dolphinCode = nc; addChat("", "Dolphin Host-Code: " + nc + " (schon in Dolphin eingetragen und kopiert)", true); } if (R.started && R.dolphinCode) guestDolphin(); }
  }
  function guestTick() {
    if (!R || R.role !== "guest") return;
    if (Date.now() - R.last > LOST) { toast("Verbindung zum Host verloren."); return leave(true); }
    send({ t: "ping" });
    if (R.started && R.game === "gba" && !R.invite) send({ t: "need-invite" });
  }
  function toHost(msg) { send(msg); }
  function onStartGuest() {
    if (R.game === "dolphin") { if (R.dolphinCode) guestDolphin(); else addChat("", "Das Spiel startet. Sobald der Host seinen Dolphin-Host-Code hat, öffnet sich Dolphin bei dir mit dem Code schon eingetragen.", true); }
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

  function start() {
    if (!R || R.role !== "host") return;
    var mi = myInfo(); R.members[0].info = mi;
    if (R.game === "gba" && !mi.gba) return toast("Du brauchst als Host die Four-Swords-Datei (.gba). Leg sie in den Einsortier-Ordner.");
    if (R.game === "dolphin" && !mi.fsa) return toast("Du brauchst die Spieldatei von Four Swords Adventures. Leg sie in den Einsortier-Ordner.");
    if (R.game === "gba") { var mx = 1; R.members.forEach(function (m) { mx = Math.max(mx, m.seat + 1); }); R.players = Math.max(2, Math.min(4, mx)); } // nur so viele Spieler wie wirklich da sind (sonst laufen leere Game Boys mit und alles ruckelt)
    if (lvMismatch()) addChat("", "Achtung: Nicht alle haben dieselbe Launcher-Version (neueste: " + newestLv() + "). Wenn etwas nicht klappt, bitte zuerst alle updaten.", true);
    R.started = true; sync();
    if (R.game === "dolphin") { openDolphin(""); watchClip(); addChat("", "Dolphin öffnet sich. Dort: Werkzeuge → NetPlay starten → Hosten → Four Swords Adventures → Hosten. Dann beim Host-Code auf „Kopieren“ klicken, der Launcher schickt ihn automatisch an alle.", true); }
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
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Online-Räume")); tl.appendChild(el("p", null, "Erstelle einen Raum, schick den 6-stelligen Raum-Code an deine Freunde und spielt Four Swords zusammen über das Internet.")); top.appendChild(tl); V.appendChild(top);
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
      cp.appendChild(el("p", "emsg warn", mine ? "Dein Launcher ist nicht auf dem neuesten Stand (du: " + (api.version || "?") + ", neueste im Raum: " + newestLv() + "). Bitte update, sonst kann das Online-Spiel Fehler machen." : "Nicht alle haben dieselbe Launcher-Version. Alle sollten auf der neuesten Version (" + newestLv() + ") sein, sonst kann das Online-Spiel Fehler machen.")); }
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
        } else {
          c.appendChild(el("p", "emsg", "Alle brauchen dieselbe Version von Four Swords Adventures. Dolphin installiert der Launcher bei Bedarf. Beim Start öffnet sich Dolphin bei dir, bei den anderen sobald dein Host-Code da ist (schon eingetragen)."));
          if (!mi.fsa) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Four Swords Adventures gefunden."));
        }
        var r = row(); var b = btn("play", "Spiel starten", "sm go", start); b.disabled = !others || !allReady; r.appendChild(b); c.appendChild(r);
      } else {
        c.appendChild(el("p", null, "Warte, bis der Host das Spiel startet."));
        c.appendChild(el("p", "emsg", R.game === "gba" ? "Du brauchst keine Spieldatei. Das Four-Swords-Fenster öffnet sich beim Start von selbst, du bekommst Bild und Ton und steuerst deinen Link." : "Du brauchst dieselbe Version von Four Swords Adventures wie der Host. Dolphin öffnet sich beim Start von selbst, der Host-Code ist dann schon eingetragen."));
        if (R.game === "dolphin" && !myInfo().fsa) c.appendChild(el("p", "emsg warn", "Keine Spieldatei von Four Swords Adventures gefunden."));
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
      if (host) {
        var ol2 = el("ol"); ["In Dolphin: Werkzeuge → NetPlay starten → Reiter „Hosten“ → Four Swords Adventures auswählen → Hosten. (Verbindungsart „Traversal-Server“ ist schon eingestellt.)", "Im NetPlay-Fenster neben dem Host-Code auf „Kopieren“ klicken. Der Launcher erkennt ihn und schickt ihn automatisch an alle.", "Wenn alle drin sind: „Controller zuweisen“ → für jeden Spieler einen GBA-Port wählen → Start.", "Ruckelt es? Im NetPlay-Fenster den Puffer (Buffer) etwas erhöhen, z. B. auf 8–10."].forEach(function (t) { ol2.appendChild(el("li", null, t)); }); c.appendChild(ol2);
        if (R.dolphinCode) c.appendChild(el("p", "emsg", "Verschickter Host-Code: " + R.dolphinCode));
        var di = input("Host-Code von Hand eintragen", "", 40); var r6 = row(); r6.className = "row chatrow"; r6.appendChild(di);
        r6.appendChild(btn("right", "An alle senden", "sm go", function () { var code = clean(di.value, 40); if (!code) return; R.dolphinCode = code; send({ t: "dolphin", code: code }); sync(); toast("Host-Code verschickt."); }));
        c.appendChild(r6); var r7 = row(); r7.appendChild(btn("play", "Dolphin öffnen", "sm", function () { openDolphin(""); })); c.appendChild(r7);
      } else {
        if (R.dolphinCode) { c.appendChild(el("p", null, "Host-Code:")); c.appendChild(el("div", "roomcode small", R.dolphinCode));
          var ol3 = el("ol"); ["Dolphin hat sich geöffnet, der Code ist schon eingetragen und kopiert.", "In Dolphin: Werkzeuge → NetPlay beitreten → Verbinden.", "Ruckelt es? Der Host kann im NetPlay-Fenster den Puffer erhöhen."].forEach(function (t) { ol3.appendChild(el("li", null, t)); }); c.appendChild(ol3);
          var r8 = row(); r8.appendChild(btn("checks", "Code kopieren", "sm go", function () { api.clip(R.dolphinCode); toast("Host-Code kopiert."); })); r8.appendChild(btn("play", "Dolphin nochmal öffnen", "sm", function () { R.openedFor = null; guestDolphin(); })); c.appendChild(r8); }
        else c.appendChild(el("p", null, "Warte auf den Host-Code aus Dolphin …"));
      }
    }
  }
  function lobby(grid) {
    var cn = card("pen", "Dein Name"), ni = input("Wie sollen dich die anderen sehen?", st.name, 24);
    ni.addEventListener("input", function () { st.name = clean(ni.value, 24); save(); }); cn.appendChild(ni); cn.appendChild(el("p", "emsg", "Wird im Raum und im Chat angezeigt.")); grid.appendChild(cn);
    var ct = card("route", "Relais-Server (für Four Swords GBA)"), tt = (D && D.cfg && D.cfg.turn) || {};
    ct.appendChild(el("p", "emsg", "Wenn eure Router keine direkte Verbindung erlauben (bei euch so), läuft Four Swords (GBA) über einen Relais-Server. Die öffentlichen Gratis-Server funktionieren nicht mehr, darum braucht der Host einen eigenen: kostenlos bei expressturn.com (Konto anlegen, im Dashboard stehen Adresse, Benutzername und Passwort). Nur der Host trägt ihn ein, der Launcher gibt ihn an die Mitspieler weiter."));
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
    var gr = el("div", "seg"); ["gba", "dolphin"].forEach(function (k) { var b = el("button", "segb" + (k === sel ? " on" : ""), GAMES[k]); b.type = "button"; b.onclick = function () { st.roomGame = k; save(); redraw(); }; gr.appendChild(b); }); cc.appendChild(gr);
    var pr = el("div", "seg"); [2, 3, 4].forEach(function (n) { var b = el("button", "segb" + (n === pl ? " on" : ""), n + " Spieler"); b.type = "button"; b.onclick = function () { st.roomPlayers = n; save(); redraw(); }; pr.appendChild(b); }); cc.appendChild(pr);
    if (sel === "gba") { var lab = el("label", "chk"), cb = el("input"); cb.type = "checkbox"; cb.checked = as; cb.onchange = function () { st.roomAssist = cb.checked; save(); }; lab.appendChild(cb); lab.appendChild(document.createTextNode(" Four-Swords-Verbindungshilfe (nur wenn das Spiel beim Verbinden hängt)")); cc.appendChild(lab); }
    var r = row(); r.appendChild(btn("plus", "Raum erstellen", "sm go", function () { create(sel, pl, sel === "gba" && !!st.roomAssist); })); cc.appendChild(r); grid.appendChild(cc); grid.appendChild(ct);
    var cj = card("right", "Raum beitreten"), ji = input("Raum-Code, z. B. ABC-234", "", 9); ji.style.textTransform = "uppercase";
    ji.addEventListener("keydown", function (e) { if (e.key === "Enter") join(ji.value); }); cj.appendChild(ji);
    var r2 = row(); r2.appendChild(btn("right", "Beitreten", "sm go", function () { join(ji.value); })); cj.appendChild(r2); grid.appendChild(cj);
    var ci = card("info", "So funktioniert’s"); var ol = el("ol");
    ["Four Swords (GBA): Nur der Host braucht die Spieldatei. Das Spiel läuft über die mgba-splitscreen-Web-Version in einem eigenen Fenster.", "Four Swords Adventures: Läuft über Dolphin-Netplay. Alle brauchen Dolphin und dieselbe Spieldatei.", "Der Raum läuft verschlüsselt über mehrere Online-Server. Ihr braucht keine Portfreigabe, das klappt auch hinter strengen Routern."].forEach(function (t) { ol.appendChild(el("li", null, t)); });
    ci.appendChild(ol); grid.appendChild(ci);
  }
  window.__room = { create: create, join: join, leave: leave, now: function () { return R; }, chat: function (t) { if (!R) return; if (R.role === "host") { send({ t: "chat", from: myName(), text: t }); addChat(myName(), t); } else toHost({ t: "chat", text: t }); }, ready: function (on) { toHost({ t: "ready", on: on, info: myInfo() }); }, dolphin: function (c) { R.dolphinCode = c; send({ t: "dolphin", code: c }); sync(); } };
  api.onGbaClosed(function () { if (R) addChat("", "Four-Swords-Fenster geschlossen.", true); });
  window.addEventListener("beforeunload", function () { leave(true); });
})();
