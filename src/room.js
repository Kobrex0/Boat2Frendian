/* Online-Räume: Raum-Code (6 Zeichen) -> verschlüsselter Kanal über mehrere öffentliche MQTT-Server (relay.js).
   Kein PC-zu-PC-Aufbau nötig, daher klappt der Beitritt auch hinter strengen Routern.
   Spiel läuft über Dolphin-Netplay (Four Swords Adventures) bzw. die mgba-splitscreen-Web-Version (Four Swords GBA). */
(function () {
  var R = null; // aktueller Raum
  var ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var GAMES = { gba: "Four Swords (GBA)", dolphin: "Four Swords Adventures (GameCube)", tfh: "Tri Force Heroes (3DS)", coop: "Ocarina of Time Koop", coopmm: "Majora’s Mask Koop", race: "Randomizer-Rennen" };
  var TUNGAME = { dolphin: 1, tfh: 1 }; // laufen über den eigenen Verbindungs-Tunnel
  var HEART = 4000, LOST = 25000, LOSTGAME = 200000; // Im laufenden Spiel wartet ein Gast länger auf den Host: Tunnel und Spiel überbrücken Ausfälle bis 3 Minuten
  function myName() { return (st.name || "").trim() || "Spieler"; }
  function clean(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n); }
  function fmtCode(c) { return c.slice(0, 3) + "-" + c.slice(3); }
  function normCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function newCode() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.from(a, function (b) { return ABC[b % ABC.length]; }).join(""); }
  function fsa() { return ALL.find(function (g) { return g.online === "dolphin"; }); }
  function fsg() { return ALL.find(function (g) { return g.online === "gba"; }); }
  function tfhG() { return ALL.find(function (g) { return g.online === "tfh"; }); }
  // Koop über Anchor: Ocarina of Time im normalen Ship of Harkinian, Majora’s Mask in einem eigenen Programm (liegt im Launcher)
  var COOPS = { coop: { emu: "soh", inst: "sohkoop", name: "Ship of Harkinian Koop", menu: "F1", rom: "Ocarina of Time", extra: "Auch Krüge, Kisten, Steine, Büsche, Bomben, Hühner und Schiebeblöcke sind in beiden Welten gleich." },
    coopmm: { emu: "2s2h", inst: "2s2hkoop", name: "2 Ship 2 Harkinian Koop", menu: "Esc", rom: "Majora’s Mask (USA)", extra: "Der Koop für Majora’s Mask ist noch eine Beta." } };
  function coopG(k) { return ALL.find(function (g) { return g.emu === COOPS[k].emu; }); }
  function gameOf(k) { return COOPS[k] ? coopG(k) : k === "tfh" ? tfhG() : k === "gba" ? fsg() : fsa(); }
  function errText(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }

  function pub() { return { rev: R.rev || 0, code: R.code, game: R.game, players: R.players, assist: !!R.assist, started: !!R.started, dolphinCode: R.dolphinCode || "", race: R.race ? raceP() : null, coopOpt: R.coopOpt || null, resets: R.resets || "",
    zu: R.game === "race" ? (R.zu || []).map(function (w) { return { id: w.id, name: w.name }; }) : undefined,
    members: R.members.map(function (m) { return { id: R.game === "race" ? m.id : undefined, name: m.name, seat: m.seat, ready: !!m.ready, host: !!m.host, info: m.info || {} }; }) }; }
  // Was hat dieser Launcher für das Online-Spiel? (Spieldatei, Region, Dolphin)
  function myInfo() {
    var o = { dol: !!(D && D.cfg.emuPaths && D.cfg.emuPaths.dolphin), lv: String(api.version || ""), pb: __profil.bild() }, g = fsa(), k = g && g.t + "#0", f = k && D.cfg.files[k];
    if (f) { var c = ((D.cfg.cands || {})[k] || []).find(function (x) { return x.p === f; }); o.fsa = (c && c.reg) || "?"; }
    var gk = fsg() && fsg().t + "#0", gl = gk ? [D.cfg.files[gk]].concat(((D.cfg.cands || {})[gk] || []).map(function (x) { return x.p; })) : [];
    o.gba = gl.some(function (p) { return p && /\.gba$/i.test(p); });
    var tg = tfhG(), tk = tg && tg.t + "#0", tf = tk && D.cfg.files[tk]; o.az = !!(D && D.cfg.emuPaths && D.cfg.emuPaths.azahar);
    if (tf) { var tc = ((D.cfg.cands || {})[tk] || []).find(function (x) { return x.p === tf; }); o.tfh = (tc && tc.reg) || "?"; }
    o.mm = MMC.ok === null ? 0 : MMC.ok ? 1 : 2;
    if (R) o.rn = R.rdone || 0;
    if (R && R.game === "race") o.z = zeigt();
    if (R && R.myRc) o.rc = R.myRc;
    if (R && R.myRom) o.rr = R.myRom;
    if (R && R.shipSeed && R.race && R.shipSeed.run === R.race.run) o.sh = R.shipSeed;
    if (R && R.coopSeed && coopRando() && R.coopSeed.run === Number(coopRando().seed)) o.sh = R.coopSeed;
    return o;
  }
  function cleanInfo(i) { i = i && typeof i === "object" ? i : {}; return { dol: !!i.dol, gba: !!i.gba, az: !!i.az, fsa: typeof i.fsa === "string" ? i.fsa.slice(0, 2) : null, tfh: typeof i.tfh === "string" ? i.tfh.slice(0, 2) : null, lv: typeof i.lv === "string" && /^\d+(\.\d+){0,3}$/.test(i.lv) ? i.lv : "", rc: cleanRc(i.rc), rr: cleanRr(i.rr), sh: cleanSh(i.sh), rn: Number(i.rn) | 0, mm: i.mm === 1 || i.mm === 2 ? i.mm : 0, z: !!i.z, pb: __profil.kennung(i.pb) }; }
  // Seed, den Ship of Harkinian / 2 Ship 2 Harkinian im Spiel erstellt hat (Prüfsumme über alle Orte)
  function cleanSh(x) { if (!x || typeof x !== "object" || !/^[0-9a-f]{16}$/.test(x.h)) return null; return { h: x.h, i: /^[0-9-]{2,20}$/.test(x.i || "") ? x.i : "", run: Number(x.run) | 0 }; }
  function cleanRr(x) { if (!x || typeof x !== "object") return null; return { k: clean(x.k, 120), has: !!x.has, ok: !!x.ok, reg: clean(x.reg, 4), fp: /^[0-9a-f]{12}$/.test(x.fp) ? x.fp : "" }; }
  // Launcher-Versionen vergleichen: Im Online-Raum sollen alle die neueste haben
  function vcmp(a, b) { a = String(a || "0").split(".").map(Number); b = String(b || "0").split(".").map(Number); for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; }
  var MAXP = 10; // höchstens 10 Spieler (nur Rennen; Four Swords und FSA bis 4, Tri Force Heroes bis 3)
  function maxPlayers(game) { return game === "race" || COOPS[game] ? MAXP : game === "tfh" ? 3 : 4; }
  function seatNames() { var a = ["", "", "", ""]; (R ? R.members : []).forEach(function (m) { if (m.seat >= 0 && m.seat < 4) a[m.seat] = m.name || ""; }); return a; }
  function themeVars() { try { var cs = getComputedStyle(document.documentElement), g = function (k) { return (cs.getPropertyValue(k) || "").trim(); }; return { bg: g("--bg"), surf: g("--surf"), elev: g("--elev"), acc: g("--acc"), onAcc: g("--on-acc"), tx: g("--tx"), tx2: g("--tx2"), bd: g("--bd") }; } catch (e) { return null; } }
  function saveNames() { var a = ["", "", "", ""]; (R ? R.members : []).forEach(function (m) { if (m.seat >= 0 && m.seat < 4) a[m.seat] = m.sname || m.name || ""; }); return a; } // Name der Spielstand-Datei, siehe hostMsg "hello"
  function seatIds() { var a = ["", "", "", ""]; (R ? R.members : []).forEach(function (m) { if (m.seat >= 0 && m.seat < 4) a[m.seat] = m.sid || ""; }); return a; } // Kennung des Spielers: danach richtet sich seine Spielstand-Datei, nicht nach dem Namen
  function gbaOpts(o) { o.rr = rref(); o.names = seatNames(); o.saves = saveNames(); o.ids = seatIds(); o.theme = themeVars(); return o; }
  function newestLv() { var n = ""; (R ? R.members : []).forEach(function (m) { var v = m.info && m.info.lv; if (v && (!n || vcmp(v, n) > 0)) n = v; }); return n; }
  function lvText(m) { var n = newestLv(), v = m.info && m.info.lv; if (!n) return ""; if (!v) return "alte Launcher-Version (vor 0.9.6), bitte auf " + showVer(n) + " updaten"; return vcmp(v, n) < 0 ? "Launcher " + showVer(v) + ", bitte auf " + showVer(n) + " updaten" : ""; }
  function lvMismatch() { var n = newestLv(); return !!n && R.members.some(function (m) { return lvText(m); }); }
  function infoText(m) { if (!R || !m.info) return ""; var a = lvText(m), b = resetOpen(m) ? "Spiel wird noch geschlossen …" : infoText0(m); return a && b ? a + " · " + b : a || b; }
  function infoText0(m) {
    if (R.game === "race") return raceInfoText(m);
    if (R.coopOpt && R.coopOpt.masks && m.info.mm === 2) { var ct = coopSeedText(m); return "keine passende Spieldatei von Majora’s Mask, spielt ohne die Masken" + (ct ? " · " + ct : ""); }
    if (coopRando()) return coopSeedText(m);
    if (COOPS[R.game]) return ""; // das Koop-Programm steckt im Launcher, seine Version hängt also an der Launcher-Version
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

  /* ----- Welchen Weg nimmt die Spielverbindung? Der Mitspieler sieht es an seiner Verbindung und meldet es dem Host.
     r = direct/relay, who = wessen Relais-Server (host/guest, sonst unbekannt), srv = dessen Adresse, spare = Reserveweg steht bereit ----- */
  function turnHosts(t) { return ((t && t.urls) || []).map(function (u) { return String(u).replace(/^turns?:/i, "").replace(/\?.*$/, "").toLowerCase(); }); }
  function wayClean(w) { return w && typeof w === "object" && (w.r === "direct" || w.r === "relay") ? { r: w.r, who: w.r === "relay" && (w.who === "host" || w.who === "guest") ? w.who : "", srv: w.r === "relay" ? clean(w.srv, 60) : "", spare: w.r === "direct" && !!w.spare } : null; }
  function setWay(v) { // nur beim Mitspieler
    if (!R || R.role !== "guest") return; var w = null;
    if (v) {
      var hs = turnHosts(R.turn), own = turnHosts(myTurn()), srv = String(v.srv || "").toLowerCase(), who = "";
      if (v.r === "relay") { who = v.far ? (hs.length ? "host" : "") : hs.indexOf(srv) >= 0 ? "host" : own.indexOf(srv) >= 0 ? "guest" : hs.length && !own.length ? "host" : own.length && !hs.length ? "guest" : ""; if (!srv) srv = (who === "host" ? hs : who === "guest" ? own : [])[0] || ""; }
      w = wayClean({ r: v.r, who: who, srv: srv, spare: v.spare });
    }
    var neu = JSON.stringify(w) !== JSON.stringify(R.way || null); R.way = w;
    if (neu || Date.now() - (R.waySent || 0) > 15000) { R.waySent = Date.now(); toHost({ t: "gst", way: w }); }
    if (neu) redraw();
  }
  function wayText(w, name) { // name: beim Host der Mitspieler, um dessen Verbindung es geht
    if (w.r === "direct") return "direkt" + (w.spare ? " (Relais-Server steht als Reserve bereit)" : ", ohne Server dazwischen");
    var mine = w.who && w.who === R.role; // wer seinen eigenen eingetragenen Server benutzt
    return "über " + (!w.who ? "einen Relais-Server" : mine ? "deinen eigenen Relais-Server" : w.who === "host" ? "den Relais-Server vom Host" : "den Relais-Server von " + name) + (w.srv ? " (" + w.srv + ")" : "");
  }
  // Zeilen für den Kopf des Raums: [Art, Text], Art = direct/relay/srv (mitgebracht)/wait
  function wayLines() {
    if (COOPS[R.game]) return [["srv", "Spiel: über den Koop-Server, den das Spiel mitbringt (anchor.hm64.org)"]];
    if (R.game === "race") return [["srv", "Rennen: über die Server, die der Launcher mitbringt. Jeder spielt für sich, es gibt keine Spielverbindung."]];
    if (R.role === "guest") return [R.way ? [R.way.r, "Spiel: " + wayText(R.way)] : ["wait", R.started ? "Spiel: Verbindung wird aufgebaut …" : "Spiel: noch nicht verbunden, das passiert beim Start"]];
    var t = turnHosts(myTurn())[0], G = R.members.filter(function (m) { return !m.host; }), P = (R.tun && R.tun.peers) || [];
    if (!R.started || !G.length) return [["wait", "Spiel: beim Start zuerst direkt, " + (t ? "sonst über deinen eigenen Relais-Server (" + t + ")" : "du hast keinen Relais-Server als Ersatz eingetragen")]];
    var L = G.map(function (m) {
      var p = P.find(function (x) { return x.seat === m.seat; });
      if (m.way && (p || !TUNGAME[R.game])) return [m.way.r, wayText(m.way, m.name), m.name];
      return p ? [/Relais/.test(p.route) && !/direkt/.test(p.route) ? "relay" : "direct", p.route, m.name] : ["wait", "Verbindung wird aufgebaut …", m.name]; // ältere Launcher-Version beim Mitspieler
    });
    return L.every(function (x) { return x[1] === L[0][1]; }) ? [[L[0][0], "Spiel: " + L[0][1]]] : L.map(function (x) { return [x[0], x[2] + ": " + x[1]]; });
  }
  /* ----- Zuschauer (nur beim Rennen, siehe zuschauen.js). Sie stehen in R.zu, nicht bei den Spielern: kein Platz, kein Seed, kein Ergebnis. ----- */
  var MAXZ = 12;
  function zeigt() { return st.raceZeigen === true; } // mein Spielbild für Zuschauer freigegeben? Aus, bis man es selbst einschaltet
  function idOk(x) { return typeof x === "string" && /^[0-9a-f]{16}$/.test(x) ? x : ""; }
  // Wer darf mein Bild sehen: Zuschauer und wer schon fertig ist, nie ein Gegner, der noch läuft
  function darfSehen(id) { if (!R || !R.race || R.watch || R.race.phase === "setup") return false; if ((R.zu || []).some(function (w) { return w.id === id; })) return true; var m = R.members.find(function (x) { return x.id === id; }); return !!m && (R.race.phase === "done" || !!resOf(m)); }
  function liveListe() { if (!R || !R.race || R.connecting || R.race.phase === "setup" || !(R.watch || R.race.phase === "done" || myRes())) return null; var me = meMember(); return R.members.filter(function (m) { return m !== me && m.id; }).map(function (m) { return { id: m.id, name: m.name, z: !!(m.info && m.info.z) }; }); }
  ZLLive.init({ send: function (m) { send(m); }, id: function () { return R && R.ch ? R.ch.id : ""; }, room: function () { return R; }, turn: myTurn, zeigt: zeigt, darf: darfSehen, log: LG, redraw: function () { redraw(); } });
  function zeigenSetzen(on) {
    st.raceZeigen = !!on; save(); if (!on) ZLLive.aus(); if (!R || !R.race || R.watch) return redraw();
    if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rzs", on: zeigt() }); redraw(); }
  }
  function watchMsg(m) { // Host: jemand will zuschauen (oder fragt nochmal, weil die Antwort nicht ankam)
    if (R.game !== "race") return send({ t: "full", to: m._f, why: "Zuschauen geht nur bei Rennen." });
    R.zu = R.zu || []; var w = R.zu.find(function (x) { return x.id === m._f; }), neu = !w;
    if (neu) { if (R.zu.length >= MAXZ) return send({ t: "full", to: m._f, why: "Es schauen schon " + MAXZ + " zu." });
      w = { id: m._f, name: uniq(clean(m.name, 24) || "Zuschauer", R.members.concat(R.zu).map(function (x) { return x.name; })) }; R.zu.push(w); }
    w.seen = Date.now(); send({ t: "welcome", to: m._f, watch: true, turn: myTurn(), state: pub() }); if (neu) { addChat("", w.name + " schaut zu.", true); sync(); }
  }
  function watchWeg(w, t) { R.zu.splice(R.zu.indexOf(w), 1); addChat("", w.name + t, true); }

  // Meldungen für die Entwickler-Konsole. Gespeichert wird nichts.
  var QUIET = { pb: 1, pbq: 1, zs: 1, ping: 1, state: 1, glog: 1, chat: 1, prg: 1 }; // glog kommt noch von Launchern bis 1.15
  function LG(t) { try { api.olog("Raum", t); } catch (e) {} }
  function send(msg) { if (R && R.ch) { if (!QUIET[msg.t]) LG("sende " + msg.t + (msg.to ? " an " + String(msg.to).slice(0, 6) : "")); R.ch.send(msg); } }
  function sendState() { R.rev = (R.rev || 0) + 1; send({ t: "state", state: pub() }); }
  // Profilbilder: In der Spielerliste steht nur die Kennung (info.pb). Wer das Bild nicht hat, fragt im Raum danach, der Besitzer antwortet.
  function bilder() { if (R && R.ch && !R.connecting) R.members.forEach(function (m) { var h = m.info && m.info.pb; if (h && __profil.fehlt(h)) send({ t: "pbq", h: h }); }); }
  function bildMsg(m) {
    if (m.t === "pbq") { var a = __profil.antwort(m.h, R.code); if (a) send(a); return true; }
    if (m.t === "pb") { if (R.members.some(function (x) { return x.info && x.info.pb === m.h; }) && !__profil.bekannt(m.h)) __profil.merke(m.h, m.d).then(function (ok) { if (ok) redraw(); }); return true; }
    return false;
  }
  function profil() { // Name oder Bild geändert: Das neue Bild gilt sofort, der Name ab dem nächsten Raum
    if (R && R.ch && !R.connecting && !R.watch) { if (R.role === "host") { R.members[0].info = R.members[0].info || {}; R.members[0].info.pb = __profil.bild(); return sync(); } send({ t: "rpb", pb: __profil.bild() }); } redraw();
  }
  function sync() { if (R && R.role === "host") sendState(); redraw(); }
  function byeMsg(r) { return r.role === "host" ? { t: "closed" } : { t: "bye" }; }
  function inGame() { return !!(R.started || (R.race && R.race.phase === "done")); }
  function roomName() { var s = R ? (R.role === "host" ? 0 : R.seat) : -1, m = R && R.members.find(function (x) { return x.seat === s; }); return (m && m.name) || (R && R.watch && (R.zu || []).filter(function (x) { return R.ch && x.id === R.ch.id; }).map(function (x) { return x.name; })[0]) || myName(); }
  function addChat(from, text, sys) { if (!R) return; LG((sys ? "Hinweis: " : "Chat " + from + ": ") + text); R.chat.push({ from: from, text: text, sys: !!sys }); if (R.chat.length > 100) R.chat.shift(); redraw(); }
  function redraw() { rankPush(); if (view === "on") drawOnline(); else if (view === "home" && window.homeRooms) homeRooms(); }
  function leave(silent) {
    if (!R) return; var r = R; R = null;
    clearInterval(r.timer); clearTimeout(r.to); clearTimeout(r.helloT); clearInterval(r.clipT);
    if (r.tunP) { api.tunStop(); TUNDRAW = ""; }
    clearInterval(r.tick); if (r.race) api.rankClose(); if (r.race && !silent && !r.watch && !(window.ZLTages && ZLTages.laeuft())) api.raceStop();
    R = r; ZLLive.ende(); R = null;
    var ch = r.ch; if (ch) { try { if (!ch.sendBye()) ch.send(byeMsg(r)); } catch (e) {} setTimeout(function () { ch.close(); }, 600); }
    SAVL = null; SAVASK = null; LG("Raum verlassen" + (silent ? " (automatisch)" : "")); if (!silent) toast("Raum verlassen."); redraw();
  }
  function status(n) { if (!R) return; if (n !== R.servers) LG("Raum-Server verbunden: " + n + " von 3"); var was = R.servers; R.servers = n; if (R.role === "host" && n && R.connecting && !R.probing) probe(); if (R.role === "guest" && n && !was) { if (R.connecting || R.rejoin) hello(); else send({ t: "ping" }); } redraw(); }

  /* ----- Host ----- */
  function create(game, players, assist, race) {
    players = Math.max(2, Math.min(maxPlayers(game), Number(players) | 0));
    if (R) leave(true);
    var code = newCode(); LG("Raum erstellt: " + GAMES[game] + ", " + players + " Spieler, Launcher " + api.version + ", meine Daten " + JSON.stringify(myInfo()));
    R = { role: "host", code: code, game: game, players: players, assist: assist, members: [{ name: myName(), seat: 0, ready: true, host: true, info: myInfo() }], chat: [], connecting: true, servers: 0 };
    if (game === "race") raceInit(race); if (game === "coop") coopInit();
    var me = R; redraw();
    ZLRelay.open(code, function (m) { if (R !== me) return; if (m.t === "zs") ZLLive.msg(m); else if (!bildMsg(m)) hostMsg(m); }, function (n) { if (R === me) status(n); }).then(function (ch) {
      if (R !== me) return ch.close(); R.ch = ch; R.members[0].id = ch.id; ch.prepareBye(byeMsg(R));
      R.to = setTimeout(function () { if (R === me && R.connecting) { toast("Online nicht erreichbar. Prüfe die Internetverbindung."); leave(true); } }, 20000);
    }, function (e) { toast("Raum konnte nicht erstellt werden: " + errText(e)); leave(true); });
  }
  function probe() { // gibt es den Code schon? (sehr unwahrscheinlich, aber sicher ist sicher)
    var me = R; R.probing = true; send({ t: "probe" });
    setTimeout(function () {
      if (R !== me) return;
      if (R.taken) { var g = R.game, p = R.players, a = R.assist, rc0 = R.race && { t: R.race.t, slot: R.race.slot, cup: R.race.cup }; leave(true); return create(g, p, a, rc0); }
      R.connecting = false; clearTimeout(R.to);
      R.timer = setInterval(hostTick, HEART);
      addChat("", "Raum " + fmtCode(R.code) + " ist offen. Schick den Code an deine Freunde.", true);
      if (R.game === "race") raceAfterState();
    }, 1500);
  }
  function hostTick() {
    bilder();
    if (!R || R.role !== "host") return; var now = Date.now(), gone = [];
    // Ist der Host selbst gerade offline, kann er niemanden hören. Das ist kein Grund, alle aus dem Raum zu nehmen.
    if (!R.servers) { R.members.concat(R.zu || []).forEach(function (m) { m.seen = now; }); return; }
    (R.zu || []).filter(function (w) { return now - w.seen > LOST; }).forEach(function (w) { watchWeg(w, " schaut nicht mehr zu."); });
    R.members.forEach(function (m) { if (!m.host && now - m.seen > LOST) gone.push(m); });
    gone.forEach(function (m) { dropMember(m); addChat("", m.name + " hat die Verbindung verloren." + (inGame() ? " Der Platz bleibt frei. Wer zurückkommt, bekommt ihn wieder." : ""), true); });
    R.ch.prepareBye(byeMsg(R));
    if (gone.length) { raceCheckDone(); sync(); } else sendState(); // nichts geändert: nur Lebenszeichen, nicht neu zeichnen
  }
  // Mitspieler aus dem Raum nehmen. Im laufenden Spiel merkt sich der Host den Platz, egal ob die Verbindung weg war oder der Launcher zu ging.
  function dropMember(m) { R.members.splice(R.members.indexOf(m), 1); if (inGame()) { R.lost = R.lost || {}; R.lost[m.seat] = { id: m.id, pid: m.pid, sid: m.sid, raw: m.raw, name: m.name, sname: m.sname }; } }
  function lostSeat(id, pid, raw, sid) {
    if (!inGame() || !R.lost) return -1; var L = R.lost, k = Object.keys(L).filter(function (s) { return !R.members.some(function (x) { return x.seat === Number(s); }); });
    function hit(f) { var s = k.find(function (x) { return f(L[x]); }); return s === undefined ? -1 : Number(s); }
    var s = hit(function (l) { return l.id === id; }); if (s < 0 && pid) s = hit(function (l) { return l.pid === pid; });
    if (s < 0 && sid) s = hit(function (l) { return l.sid === sid; });
    // Nur nach dem Namen geht es nur bei alten Launchern ohne Kennung: Sonst bekäme ein anderer Spieler mit demselben Namen Platz und Spielstand
    return s < 0 ? hit(function (l) { return !(sid && l.sid) && l.raw.toLowerCase() === raw.toLowerCase(); }) : s;
  }
  function uniq(raw, used) { var n = raw, i = 2; used = used.map(function (x) { return String(x || "").toLowerCase(); }); while (used.indexOf(n.toLowerCase()) >= 0) { var t = " " + i++; n = raw.slice(0, 24 - t.length).trim() + t; } return n; }
  function freeSeat() { var last = -1; for (var s = 1; s < R.players; s++) if (!R.members.some(function (m) { return m.seat === s; })) { if (!(inGame() && R.lost && R.lost[s])) return s; if (last < 0) last = s; } return last; } // freigehaltene Plätze zuletzt vergeben
  function hostMsg(m) {
    if (!R || !m || typeof m.t !== "string") return;
    if (R.connecting) { if (m.t === "exists" || m.t === "state") R.taken = true; return; }
    if (m.t === "probe") return send({ t: "exists" });
    if (!QUIET[m.t]) LG("empfange " + m.t + " von " + clean(m.name || (R.members.find(function (x) { return x.id === m._f; }) || {}).name || String(m._f).slice(0, 6), 24));
    var mem = R.members.find(function (x) { return x.id === m._f; }), zus = !mem && (R.zu || []).find(function (x) { return x.id === m._f; });
    if (m.t === "watch") { if (!mem) watchMsg(m); return; }
    if (zus) { zus.seen = Date.now(); if (m.t === "bye") { watchWeg(zus, " schaut nicht mehr zu."); sync(); } else if (m.t === "chat") { var zt = clean(m.text, 300), zn = zus.name + " (schaut zu)"; if (zt) { send({ t: "chat", from: zn, text: zt }); addChat(zn, zt); } } return; }
    if (m.t === "hello") {
      if (mem) { mem.seen = Date.now(); return send({ t: "welcome", to: m._f, seat: mem.seat, state: pub() }); }
      var raw = clean(m.name, 24) || "Spieler", pid = /^[0-9a-f]{16}$/.test(m.pid) ? m.pid : "", sid = /^[0-9a-f]{16}$/.test(m.sid) ? m.sid : "", old = pid && R.members.find(function (x) { return !x.host && x.pid === pid; });
      // Derselbe Spieler mit neu gestartetem Launcher, der alte Eintrag ist nur noch nicht abgelaufen: kurz warten (der Gast fragt von selbst wieder), dann ersetzen
      if (old && Date.now() - old.seen > 7000) { dropMember(old); old = null; }
      if (old && inGame()) return;
      var back = lostSeat(m._f, pid, raw, sid), seat = back >= 0 ? back : freeSeat(); back = back >= 0;
      if (seat < 0 || (R.started && !back && !COOPS[R.game])) return send({ t: "full", to: m._f, why: R.started ? "Das Spiel läuft schon." : "Der Raum ist voll." });
      if (back) {
        var l = R.lost[seat]; delete R.lost[seat]; mem = { id: m._f, pid: pid, sid: sid || l.sid || "", raw: raw, name: l.name, sname: l.sname, seat: seat, ready: true, seen: Date.now(), info: cleanInfo(m.info) }; R.members.push(mem);
        send({ t: "welcome", to: m._f, seat: seat, back: true, state: pub() }); if (TUNGAME[R.game]) { send({ t: "tun", to: m._f, turn: myTurn() }); if (R.tun && R.tun.emu != null) send({ t: "emu", to: m._f, on: !!R.tun.emu }); }
        addChat("", l.name + " ist zurück (Spieler " + (seat + 1) + ").", true); sync(); return;
      }
      // Jeder Name nur einmal im Raum, sonst weiß im Chat und in der Rangliste niemand, wer gemeint ist. Der Spielstand (Four Swords GBA)
      // hängt an der Kennung sid. Nur bei alten Launchern ohne Kennung zählt der Name (sname), da bekommt der zweite Gleichnamige eine eigene Datei.
      if (R.lost) delete R.lost[seat];
      mem = { id: m._f, pid: pid, sid: sid, raw: raw, name: uniq(raw, R.members.map(function (x) { return x.name; })), seat: seat, ready: false, seen: Date.now(), info: cleanInfo(m.info) };
      mem.sname = uniq(raw, R.members.filter(function (x) { return !x.host; }).map(function (x) { return x.sname; }));
      R.members.push(mem);
      send({ t: "welcome", to: m._f, seat: seat, state: pub() });
      addChat("", mem.name + " ist beigetreten (Spieler " + (seat + 1) + ").", true); sync(); return;
    }
    if (!mem) return;
    mem.seen = Date.now();
    if (m.t === "ready") { mem.ready = !!m.on; if (m.info) mem.info = cleanInfo(m.info); if (R.game === "race" && mem.ready && !raceRcOk(mem.info.rc)) mem.ready = false; sync(); }
    else if (m.t === "rrom") { mem.info = mem.info || {}; mem.info.rr = cleanRr(m.rr); sync(); }
    else if (m.t === "rzs") { mem.info = mem.info || {}; mem.info.z = !!m.on; sync(); }
    else if (m.t === "rpb") { mem.info = mem.info || {}; mem.info.pb = __profil.kennung(m.pb); sync(); }
    else if (m.t === "rsh") { mem.info = mem.info || {}; mem.info.sh = cleanSh(m.sh); sync(); }
    else if (m.t === "rmm") { mem.info = mem.info || {}; mem.info.mm = cleanInfo(m).mm; sync(); }
    else if (m.t === "rsd") { mem.info = mem.info || {}; mem.info.rn = Number(m.n) | 0; if (R.resets && m.err) addChat("", mem.name + ": Zurücksetzen hat noch nicht geklappt. " + clean(m.err, 200), true); sync(); }
    else if (m.t === "rst") { mem.info = mem.info || {}; mem.info.rc = cleanRc(m.rc); if (!raceRcOk(mem.info.rc)) mem.ready = false; sync(); }
    else if ((m.t === "fin" || m.t === "ff") && R.race) raceResult(mem, m);
    else if (m.t === "prg" && R.race) { var pg = cleanPrg(m.p); if (pg && (Number(m.run) | 0) === R.race.run && R.race.phase !== "setup") { R.race.prg = R.race.prg || {}; if (JSON.stringify(R.race.prg[mem.seat]) !== JSON.stringify(pg)) { R.race.prg[mem.seat] = pg; sync(); } } }
    else if (m.t === "chat") { var tx = clean(m.text, 300); if (tx) { send({ t: "chat", from: mem.name, text: tx }); addChat(mem.name, tx); } }
    else if (m.t === "bye") { dropMember(mem); if (TUNGAME[R.game]) api.tunDrop(mem.seat); addChat("", mem.name + " hat den Raum verlassen." + (inGame() ? " Der Platz bleibt frei." : ""), true); raceCheckDone(); sync(); }
    else if (m.t === "gst" && "way" in m) { mem.way = wayClean(m.way); redraw(); }
    else if (m.t === "gst" && typeof m.text === "string") { var gt = clean(m.text, 200); if (gt) addChat("", mem.name + ": " + gt, true); }
    else if (m.t === "need-invite" && R.inv && R.inv[mem.seat]) send({ t: "invite", to: mem.id, url: R.inv[mem.seat], turn: myTurn() });
    else if (m.t === "need-tun" && R.started && TUNGAME[R.game]) { send({ t: "tun", to: mem.id, turn: myTurn() }); if (R.tun && R.tun.emu != null) send({ t: "emu", to: mem.id, on: !!R.tun.emu }); }
  }

  /* ----- Gast ----- */
  function join(raw, watch) {
    var code = normCode(raw);
    if (code.length !== 6) return toast("Der Raum-Code hat 6 Zeichen (z. B. ABC-234).");
    if (R) leave(true); LG("Trete Raum bei, Launcher " + api.version + ", meine Daten " + JSON.stringify(myInfo()));
    R = { role: "guest", code: code, members: [], chat: [], connecting: true, game: "", players: 0, servers: 0, watch: !!watch };
    var me = R; redraw();
    R.to = setTimeout(function () { if (R === me && R.connecting) { toast(R.servers ? "Raum " + fmtCode(code) + " nicht gefunden. Stimmt der Code und ist der Raum noch offen?" + (watch ? " Zum Zuschauen braucht der Host außerdem einen aktuellen Launcher." : "") : "Online nicht erreichbar. Prüfe die Internetverbindung."); leave(true); } }, 20000);
    ZLRelay.open(code, function (m) { if (R !== me) return; if (m.t === "zs") ZLLive.msg(m); else if (!bildMsg(m)) guestMsg(m); }, function (n) { if (R === me) status(n); }).then(function (ch) {
      if (R !== me) return ch.close(); R.ch = ch; ch.prepareBye(byeMsg(R)); if (ch.servers()) hello();
    }, function (e) { toast("Verbindung fehlgeschlagen: " + errText(e)); leave(true); });
  }
  function hello() {
    if (!R || !R.ch || !(R.connecting || R.rejoin)) return; var me = R;
    if (R.watch) send({ t: "watch", name: myName() }); else send({ t: "hello", name: myName(), v: 3, pid: myPid(), sid: mySid(), info: myInfo() });
    clearTimeout(R.helloT); R.helloT = setTimeout(function () { if (R === me && (R.connecting || R.rejoin)) hello(); }, 2500);
  }
  // Kennung für den eigenen Spielstand beim Host (Four Swords GBA): bleibt in allen Räumen gleich, ein zweites Launcher-Fenster ist ein eigener Spieler
  function mySid() {
    var k = String(api.instance || 1), S = st.saveIds && typeof st.saveIds === "object" ? st.saveIds : {};
    if (!/^[0-9a-f]{16}$/.test(S[k] || "")) { var a = new Uint8Array(8); crypto.getRandomValues(a); S[k] = Array.from(a, function (b) { return b.toString(16).padStart(2, "0"); }).join(""); st.saveIds = S; save(); }
    return S[k];
  }
  // Zufällige Kennung pro Raum und Fenster: Daran erkennt der Host einen Spieler nach einem Neustart des Launchers wieder
  function myPid() {
    var k = R.code + "/" + (api.instance || 1), P = st.roomPids && typeof st.roomPids === "object" ? st.roomPids : {};
    if (!/^[0-9a-f]{16}$/.test(P[k] || "")) { var a = new Uint8Array(8); crypto.getRandomValues(a); P[k] = Array.from(a, function (b) { return b.toString(16).padStart(2, "0"); }).join(""); var ks = Object.keys(P); while (ks.length > 12) delete P[ks.shift()]; st.roomPids = P; save(); }
    return P[k];
  }
  function apply(s) { if (!R || !s) return; R.game = GAMES[s.game] ? s.game : "dolphin"; var pr = R.race; R.race = R.game === "race" ? cleanRace(s.race, pr) : null; R.coopOpt = R.game === "coop" ? cleanCoop(s.coopOpt) : null; if (R.race) raceNews(pr, R.race, s.members); R.players = Math.max(2, Math.min(MAXP, Number(s.players) || 2)); R.assist = !!s.assist; R.started = !!s.started; R.resets = /^[kd]{0,500}$/.test(s.resets) ? s.resets : ""; R.dolphinCode = clean(s.dolphinCode, 40);
    R.members = (s.members || []).slice(0, MAXP).map(function (m) { return { name: clean(m.name, 24), seat: Number(m.seat) || 0, id: idOk(m.id), ready: !!m.ready, host: !!m.host, info: cleanInfo(m.info) }; });
    R.zu = (Array.isArray(s.zu) ? s.zu : []).slice(0, MAXZ).map(function (w) { return { id: idOk(w && w.id), name: clean(w && w.name, 24) }; }).filter(function (w) { return w.id && w.name; }); }
  function guestMsg(m) {
    if (!R || !m || typeof m.t !== "string") return; if (!QUIET[m.t] && (!m.to || m.to === R.ch.id)) LG("empfange " + m.t + (m.t === "invite" ? " (Einladung" + (m.turn ? ", mit eigenem Relais des Hosts" : "") + ")" : ""));
    if (m.to && m.to !== R.ch.id) return;
    if (m.t === "welcome" && !!m.watch !== !!R.watch) return;
    if (m.t === "welcome" && R.watch && (R.connecting || (R.rejoin && m._f === R.hostId))) {
      var erst = R.connecting; R.hostId = m._f; R.connecting = R.rejoin = false; R.seat = -1; clearTimeout(R.to); clearTimeout(R.helloT); R.last = Date.now(); R.zturn = m.turn && typeof m.turn === "object" ? m.turn : null; apply(m.state); R.rev = Number(m.state && m.state.rev) || 0; R.stKey = ""; resetCheck();
      if (erst) { R.timer = setInterval(guestTick, HEART); addChat("", "Du schaust im Raum " + fmtCode(R.code) + " zu.", true); } raceTimer(); return redraw();
    }
    if (m.t === "welcome" && R.rejoin && m._f === R.hostId) { // war kurz weg, der Host hat uns wieder aufgenommen. Das laufende Spiel bleibt offen.
      R.rejoin = false; clearTimeout(R.helloT); R.seat = Number(m.seat); hostBack(); var wasR = R.started; apply(m.state); if (resetCheck()) wasR = false; R.rev = Number(m.state && m.state.rev) || 0; R.stKey = "";
      addChat("", "Du bist wieder im Raum als Spieler " + (R.seat + 1) + ".", true);
      if (R.game === "race") raceAfterState(); else if (!wasR && R.started) onStartGuest();
      return;
    }
    if (m.t === "welcome" && R.connecting) {
      R.hostId = m._f; R.connecting = false; clearTimeout(R.to); clearTimeout(R.helloT); R.seat = Number(m.seat); R.last = Date.now(); apply(m.state); R.rev = Number(m.state && m.state.rev) || 0; resetCheck(); merken(R.code);
      R.timer = setInterval(guestTick, HEART);
      addChat("", "Du bist im Raum " + fmtCode(R.code) + " als Spieler " + (R.seat + 1) + ".", true);
      if (R.game === "race") { raceAfterState(); return; }
      if (R.started) { if (TUNGAME[R.game] || m.back) R.rejoined = true; onStartGuest(); }
      return;
    }
    if (m.t === "full" && (R.connecting || (R.rejoin && m._f === R.hostId))) { clearTimeout(R.to); toast(clean(m.why, 80) || "Der Raum ist voll."); return leave(true); }
    if (!R.hostId || m._f !== R.hostId) return; // nur der Host bestimmt, was im Raum passiert
    hostBack();
    if (m.t === "state") {
      // Die Nachricht kommt über mehrere Server. Eine ältere, die später eintrifft, darf den neuen Stand nicht zurückdrehen (sonst startet z. B. das Spiel doppelt).
      var rev = Number(m.state && m.state.rev) || 0; if (rev && R.rev && rev < R.rev) return; R.rev = rev;
      var sk = JSON.stringify(m.state, function (k, v) { return k === "rev" || k === "left" ? undefined : v; }); if (sk === R.stKey && !R.rejoin) return; R.stKey = sk;
      var was = R.started; apply(m.state); if (resetCheck()) was = false; if (was && R.game === "dolphin" && R.dolphinCode && R.oldWay) guestDolphin(); if (R.watch ? !R.zu.some(function (x) { return x.id === R.ch.id; }) : !R.members.some(function (x) { return x.seat === R.seat; })) { if (!R.rejoin) { R.rejoin = true; LG("Nicht mehr in der Spielerliste, melde mich wieder an"); hello(); } return redraw(); } if (R.game === "race") raceAfterState(); else if (!was && R.started) onStartGuest(); redraw(); }
    else if (m.t === "chat") addChat(clean(m.from, 40), clean(m.text, 300));
    else if (m.t === "closed") { toast("Der Host hat den Raum geschlossen."); leave(true); }
    else if (m.t === "invite" && typeof m.url === "string") { if (R.invite === m.url) return; R.invite = m.url; R.turn = m.turn && typeof m.turn === "object" ? m.turn : null; api.gbaOpen(gbaOpts({ url: m.url, turn: R.turn })).then(function () { addChat("", "Four Swords wird geöffnet …", true); }, function (e) { toast(errText(e)); }); }
    else if (m.t === "tun") { var first = !R.tunInfo; R.tunInfo = true; R.turn = m.turn && typeof m.turn === "object" ? m.turn : null; if (first && R.started) onStartGuest(); }
    else if (m.t === "emu") { var on = !!m.on; if (on !== !!R.hostEmu) { var was1 = R.hostEmu; R.hostEmu = on; if (R.started && (on || was1)) addChat("", on ? (R.game === "tfh" ? "Der Host hat seinen Azahar-Raum erstellt. Jetzt in Azahar: Mehrspieler → Direkt verbinden → Verbinden." : "Der Host hostet in Dolphin. Jetzt in Dolphin: Extras → NetPlay starten → Reiter „Verbinden“ → Verbinden.") : (R.game === "tfh" ? "Der Azahar-Raum des Hosts ist zu." : "Der Host hostet in Dolphin nicht mehr."), true); redraw(); } }
    else if (m.t === "dolphin") { var nc = clean(m.code, 40); if (nc && nc !== R.dolphinCode) { R.dolphinCode = nc; R.oldWay = true; addChat("", "Der Host nutzt die alte Methode (Traversal-Server). Host-Code: " + nc + " (schon in Dolphin eingetragen und kopiert)", true); } if (R.started && R.dolphinCode) guestDolphin(); }
  }
  function guestTick() {
    if (!R || R.role !== "guest") return;
    var away = Date.now() - R.last;
    if (away > (R.started ? LOSTGAME : LOST)) { toast("Verbindung zum Host verloren."); return leave(true); }
    if (away > LOST && !R.away) { R.away = true; addChat("", "Vom Host kommt gerade nichts an. Ich warte weiter und bin automatisch wieder dabei, sobald er erreichbar ist (bis zu 3 Minuten).", true); }
    R.ch.prepareBye(byeMsg(R));
    send({ t: "ping" }); bilder();
    if (R.started && R.game === "gba" && !R.invite) send({ t: "need-invite" });
    if (R.started && TUNGAME[R.game] && !R.tunInfo) send({ t: "need-tun" });
    if (R.race && R.myPrg && R.myPrg.run === R.race.run && R.race.phase !== "setup" && JSON.stringify(R.race.prg[R.seat]) !== JSON.stringify(R.myPrg.p)) send({ t: "prg", run: R.myPrg.run, p: R.myPrg.p });
    if (R.race && R.myFin && R.myFin.run === R.race.run && !R.race.res[R.seat] && R.race.phase !== "setup") send(R.myFin);
  }
  function hostBack() { R.last = Date.now(); if (R.away) { R.away = false; addChat("", "Der Host ist wieder da.", true); } }
  function toHost(msg) { send(msg); }
  // Koop: Das Spiel verbindet sich selbst mit dem Anchor-Server, alle mit derselben Raum-ID
  function launchCoop() {
    if (!R || !COOPS[R.game]) return; var me = R, g = coopG(R.game), seat = R.role === "host" ? 0 : R.seat;
    if (coopRando()) coopRemember();
    return api.launch(g.t, 0, "coop", { room: me.code, name: roomName(), seat: seat, opt: R.coopOpt || null, rr: rref() }).catch(function (e) { toast(errText(e)); LG("Koop-Start: " + errText(e)); });
  }
  /* ----- Raum zurücksetzen: Der Host schließt das Spiel bei allen, der Raum bleibt und alles lässt sich neu einstellen.
     R.resets steht im Raum-Zustand, ein Buchstabe pro Mal: „k“ Spielstände behalten, „d“ löschen. So holt auch ein Gast, der gerade
     weg war, alles nach. Welches Spiel und welche Spielstände dazugehören, weiß jeder Launcher selbst (roomsaves.js). ----- */
  function rref() { return { code: R.code, n: (R.resets || "").length }; }
  function resetOpen(m) { var n = (R.resets || "").length; return n > 0 && (m.host && R.role === "host" ? R.rdone || 0 : m.info && m.info.rn || 0) < n; }
  function resetFresh() {
    if (R.tunP) api.tunStop(); clearInterval(R.clipT); TUNDRAW = "";
    R.way = null; R.members.forEach(function (m) { m.way = null; }); R.tunP = null; R.tun = null; R.tunInfo = false; R.hostEmu = false; R.launched = false; R.openedFor = null; R.oldWay = false; R.dolphinCode = ""; R.rejoined = false;
    R.invite = null; R.coopSeed = null; R.goal = null; R.myPrg = null; R.setPanel = null; R.ask = null;
  }
  function resetAll(del) {
    if (!R || R.role !== "host" || !canReset()) return;
    LG("Raum wird zurückgesetzt, Spielstände " + (del ? "löschen" : "behalten"));
    R.resets = (R.resets || "") + (del ? "d" : "k"); resetFresh(); R.started = false; R.players = R.players0 || R.players; R.lost = {}; R.inv = {};
    R.members.forEach(function (m) { m.url = null; if (!m.host) m.ready = false; });
    if (del && coopRando()) R.coopOpt.rando = coopNewRando(); // der alte Seed ist weg. Ohne Löschen bleibt er als „Weiterspielen“ ausgewählt.
    addChat("", "Raum zurückgesetzt. Das Spiel wird bei allen geschlossen, " + (del ? "die Spielstände aus diesem Raum werden gelöscht." : "die Spielstände bleiben."), true);
    resetRun(); if (R.race) raceNew(); else sync();
  }
  // Gast: Hat der Host seit dem letzten Stand zurückgesetzt? Beim Beitreten wird immer nachgesehen, vielleicht lief hier noch ein Spiel aus diesem Raum.
  function resetCheck() {
    var n = R.resets.length, first = R.rseen === undefined; if (R.rseen === n) return false; R.rseen = n; if (!n || R.watch) return false;
    if (!first) { resetFresh(); addChat("", "Der Host hat den Raum zurückgesetzt. Dein Spiel wird geschlossen.", true); } resetRun(); return !first;
  }
  function resetRun() {
    var me = R, n = R.resets.length, want = R.resets; R.resetErr = null; R.resetBusy = true;
    R.resetP = api.roomReset({ code: R.code, resets: want }).catch(function (e) { return { errors: [errText(e)] }; }).then(function (x) {
      (x.seeds || []).forEach(forgetSeed); SAVL = null; if (R !== me || R.resets.length !== n) return x;
      R.resetBusy = false; R.resetErr = x.errors && x.errors.length ? x.errors.join(" ") : null;
      if (!R.resetErr) R.rdone = n;
      if (x.closed) addChat("", "Dein Spiel ist geschlossen.", true);
      if (x.wanted && !R.resetErr) addChat("", x.own ? "Du benutzt ein eigenes Programm für dieses Spiel, dort löscht der Launcher keine Spielstände." : x.files ? "Dein Spielstand aus diesem Raum ist gelöscht (liegt im Papierkorb)." : "Bei dir gab es keinen neuen Spielstand aus diesem Raum. Ältere löschst du außerhalb des Raums unter „Online-Spielstände“.", true);
      if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rsd", n: R.rdone || 0, err: R.resetErr || "" }); redraw(); }
      return x;
    });
  }
  function resetRetry() { var me = R; resetRun(); redraw(); R.resetP.then(function () { if (R === me && !R.resetErr && R.role === "guest" && R.started && R.game !== "race") onStartGuest(); }); }
  function forgetSeed(s) { var L = coopRuns(), K = L.filter(function (x) { return x.seed !== s; }); if (K.length !== L.length) { st.coopRuns = K; save(); } }
  function canReset() { return R.race ? R.race.phase !== "setup" : !!R.started; }
  function resetWhat() {
    if (coopRando()) return "den Randomizer-Spielstand (Seed " + coopRando().seed + ") bei jedem Mitspieler";
    return R.race ? "die Spielstände dieses Rennens bei jedem Mitspieler" : R.game === "gba" ? "die Online-Spielstände aller Spieler (sie liegen bei dir)" : R.game === "dolphin" ? "euren Online-Spielstand (er liegt bei dir)" : R.game === "tfh" ? "den Online-Spielstand bei jedem Mitspieler" : "die Koop-Dateien, die in diesem Raum gespielt wurden, bei jedem Mitspieler";
  }
  // Rückfrage mit Ja und Abbrechen. Bei der zweiten Frage ist die Reihenfolge vertauscht, damit ein Doppelklick nicht beide bestätigt.
  function askBox(c, text, yes, swap, onYes, onNo) {
    c.appendChild(el("p", "emsg warn", text)); var r = row(), a = btn("check", yes, "sm", onYes), b = btn("undo", "Abbrechen", "sm", onNo);
    (swap ? [b, a] : [a, b]).forEach(function (x) { r.appendChild(x); }); c.appendChild(r);
  }
  function resetBox(c) {
    if (R.resetErr) { c.appendChild(el("p", "emsg warn", "Zurücksetzen hat nicht geklappt: " + R.resetErr)); var r0 = row(); r0.appendChild(btn("refresh", "Nochmal versuchen", "sm", resetRetry)); c.appendChild(r0); }
    if (R.role !== "host") return;
    if (!canReset()) { var w = R.members.filter(resetOpen); if (w.length) c.appendChild(el("p", "emsg", "Zurücksetzen läuft noch bei: " + w.map(function (m) { return m.name; }).join(", "))); return; }
    c.appendChild(el("h4", "coopset", "Für alle zurücksetzen"));
    var no = function () { R.ask = null; redraw(); }, step = function (s) { return function () { R.ask = s; redraw(); }; };
    if (R.ask === "keep") return askBox(c, "Das Spiel wird bei allen geschlossen. Was noch nicht gespeichert ist, geht verloren.", "Ja, zurücksetzen", false, function () { resetAll(false); }, no);
    if (R.ask === "del1") return askBox(c, "Das löscht " + resetWhat() + ". Normale Spielstände und andere Räume bleiben.", "Ja, Spielstände löschen", false, step("del2"), no);
    if (R.ask === "del2") return askBox(c, "Letzte Frage: Wirklich für alle " + R.members.length + " Spieler löschen?", "Wirklich löschen und zurücksetzen", true, function () { resetAll(true); }, no);
    c.appendChild(el("p", "emsg", "Schließt das Spiel bei allen. Der Raum bleibt offen und du stellst alles neu ein."));
    var r = row(); r.appendChild(btn("refresh", "Zurücksetzen, Spielstände behalten", "sm", step("keep"))); r.appendChild(btn("x", "Zurücksetzen und Spielstände löschen", "sm", step("del1"))); c.appendChild(r);
  }
  // Seite Online-Räume: Online-Spielstände bleiben, bis man sie hier (oder beim Zurücksetzen im Raum) löscht
  var SAVL = null, SAVASK = null;
  function savesCard(grid) {
    var c = card("hdd", "Online-Spielstände"); c.appendChild(el("p", "emsg", "Spielstände aus Online-Räumen bleiben gespeichert, bis du sie löschst. Gelöschte liegen im Papierkorb. Normale Spielstände stehen hier nicht.")); grid.appendChild(c);
    if (!SAVL) { SAVL = []; api.roomSaves().then(function (L) { SAVL = L; if (!R) redraw(); }, function (e) { toast(errText(e)); }); }
    if (!SAVL.length) return c.appendChild(el("p", "emsg", "Noch keine Online-Spielstände."));
    var box = el("div", "plist savelist"); c.appendChild(box);
    SAVL.forEach(function (x) {
      var li = el("div", "pl"), run = x.seed && coopRuns().find(function (y) { return y.seed === x.seed; }), n = el("span", "pname", x.title);
      n.appendChild(el("small", "pwarn pinfo", x.name + (run && run.who && run.who.length ? " (mit " + clean(run.who.join(", "), 60) + ")" : "") + " · zuletzt " + new Date(x.at).toLocaleDateString("de-DE"))); li.appendChild(n);
      var no = function () { SAVASK = null; redraw(); }, ask = SAVASK && SAVASK.id === x.id ? SAVASK.step : 0, b = btn("x", "Löschen", "sm", function () { SAVASK = { id: x.id, step: 1 }; redraw(); }); b.dataset.k = "del-" + x.id;
      if (!ask) li.appendChild(b); box.appendChild(li); if (!ask) return;
      askBox(box, ask === 1 ? "Diesen Spielstand löschen?" : "Letzte Frage: Wirklich löschen?", ask === 1 ? "Ja, löschen" : "Wirklich löschen", ask === 2, ask === 1 ? function () { SAVASK = { id: x.id, step: 2 }; redraw(); } : function () {
        SAVASK = null; api.roomSavesDel(x.id).then(function (d) { if (d.seed) forgetSeed(d.seed); toast("Spielstand gelöscht."); }, function (e) { toast(errText(e)); }).then(function () { SAVL = null; redraw(); }); }, no);
    });
  }
  /* Koop-Einstellungen (nur Ocarina of Time): Der Host stellt sie vor dem Start im Raum ein, alle bekommen dieselben.
     ff = Friendly Fire, deathLink = stirbt einer, sterben alle, masks = Majora-Masken beim Maskenhändler,
     rando = { seed, settings } oder null (normales Spiel) */
  var OOTKEY = null, MMC = { key: "", ok: null, why: "" };
  function ootKey() { return OOTKEY || (OOTKEY = coopG("coop").t + "#0"); }
  function coopRando() { return R && R.game === "coop" && R.coopOpt && R.coopOpt.rando || null; }
  function cleanCoopRando(x) {
    if (!x || typeof x !== "object" || !/^\d{1,9}$/.test(String(x.seed))) return null;
    var S = x.settings && typeof x.settings === "object" && !Array.isArray(x.settings) ? x.settings : {}, o = {};
    Object.keys(S).slice(0, 300).forEach(function (k) { var v = S[k]; if (/^\w{1,60}$/.test(k) && k !== "seed" && (typeof v === "boolean" || typeof v === "number" || typeof v === "string")) o[k] = typeof v === "string" ? v.slice(0, 40) : v; });
    return { seed: String(x.seed), settings: o };
  }
  function cleanCoop(o) { o = o && typeof o === "object" ? o : {}; return { ff: !!o.ff, deathLink: !!o.deathLink, masks: !!o.masks, rando: cleanCoopRando(o.rando) }; }
  // Schon gespielte Randomizer, zum Weiterspielen in einem neuen Raum. Die Spielstände liegen bei jedem in einem Ordner pro Seed.
  function coopRuns() { return (Array.isArray(st.coopRuns) ? st.coopRuns : []).filter(function (x) { return !!cleanCoopRando(x); }); }
  function coopRemember() {
    var r = coopRando(), seat = R.role === "host" ? 0 : R.seat, w = R.members.filter(function (m) { return m.seat !== seat; }).map(function (m) { return m.name; });
    var L = coopRuns(), old = L.find(function (x) { return x.seed === r.seed; });
    st.coopRuns = [{ seed: r.seed, settings: r.settings, at: Date.now(), who: w.length || !old ? w : old.who }].concat(L.filter(function (x) { return x !== old; })).slice(0, 10); save();
  }
  function coopNewRando() { return { seed: newSeed(), settings: coopLive() }; }
  function coopLive() { return cleanCoopRando({ seed: "1", settings: window.randoCurSettings ? window.randoCurSettings(ootKey()) : {} }).settings; }
  // Der Randomizer ist in jedem neuen Raum erst einmal aus. Sonst startet er vom letzten Mal mit, obwohl man nur etwas anderes angehakt hat.
  function coopInit() { var o = st.coopOpt || {}; R.coopOpt = { ff: !!o.ff, deathLink: !!o.deathLink, masks: !!o.masks, rando: null }; }
  function coopSet(k, v) { if (!R || R.role !== "host" || R.started || !R.coopOpt) return; R.coopOpt[k] = v; st.coopOpt = { ff: R.coopOpt.ff, deathLink: R.coopOpt.deathLink, masks: R.coopOpt.masks }; save(); sync(); }
  // Majora-Masken: Hat dieser Spieler eine passende Majora’s-Mask-Datei? Geprüft wird nur, wenn der Schalter an ist, und neu, sobald sich die Dateien ändern.
  function mmCheck() {
    if (!R || !R.coopOpt || !R.coopOpt.masks || !api.mmMasks) return;
    var k = coopG("coopmm").t + "#0", key = JSON.stringify([D.cfg.files[k], ((D.cfg.cands || {})[k] || []).map(function (c) { return c.p; })]); if (MMC.key === key) return;
    MMC = { key: key, ok: null, why: "" };
    api.mmMasks().then(function (x) {
      if (MMC.key !== key) return; MMC.ok = !!(x && x.ok); MMC.why = x && x.why || ""; if (!R) return;
      if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rmm", mm: MMC.ok ? 1 : 2 }); redraw(); }
    }).catch(function (e) { LG("Majora-Masken: " + errText(e)); });
  }
  function coopIsOld() { var r = coopRando(); return !!r && coopRuns().some(function (x) { return x.seed === r.seed; }); }
  // Geänderte Einstellungen lesbar: „Kokiri-Wald: Offen“
  function coopChanged(S) {
    var defs = RGI && RGI.defs && RGI.defs.soh || [], out = [];
    defs.forEach(function (d) { var v = S[d.key]; if (v === undefined || String(v) === String(d.def)) return; var o = d.opts && d.opts.find(function (x) { return String(x[0]) === String(v); }); out.push(d.label + ": " + (typeof d.def === "boolean" ? (v === true || v === "true" ? "an" : "aus") : o ? o[1] : v)); });
    return out;
  }
  function coopSeedOf(m) { var r = coopRando(), x = m && (m.host && R.role === "host" ? R.coopSeed : m.info && m.info.sh); return r && x && x.run === Number(r.seed) ? x : null; }
  function coopSeedText(m) {
    var x = coopSeedOf(m), h = coopSeedOf(R.members.find(function (y) { return y.host; })); if (!R.started || !x) return "";
    return "Seed im Spiel erstellt" + (x.i ? " (Symbole " + x.i + ")" : "") + (m.host || !h ? "" : x.h === h.h ? ", passt zusammen mit dem Host" : ", ANDERS als beim Host, passt nicht zusammen");
  }
  function coopSettings(c) {
    var O = R.coopOpt, host = R.role === "host" && !R.started, r = O && O.rando; if (!O) return;
    if (r && !RGI) loadRaceMeta();
    [["ff", "Friendly Fire", "Mitspieler verletzen sich. Herzen pro Treffer: Kokiri-Schwert 1, Master-Schwert, Stock und Hammer 2, Biggoron-Schwert 3, Bogen 1, Lichtpfeil 3, Schleuder, Krüge und Steine ½. Jump Slash doppelt."],
     ["deathLink", "Stirbt einer, sterben alle", "Wenn ein Spieler stirbt, sterben auch alle anderen."],
     ["masks", "Majora-Masken", "Der Maskenhändler verkauft zusätzlich alle 24 Masken aus Majora’s Mask, viele mit ihrer Wirkung, auch die vier zum Verwandeln (Deku, Gorone, Zora, grimmige Gottheit). Gekaufte Masken bekommt jeder. Geht im normalen Spiel, der Randomizer ist dafür nicht nötig. Dafür braucht jeder Majora’s Mask als eigene Spieldatei (Nintendo 64, amerikanische Fassung)."],
     ["rando", "Randomizer", "Alle spielen zusammen denselben Randomizer. Gefundene Gegenstände bekommt jeder. Eigene Spielstände, der normale Koop bleibt unverändert."]].forEach(function (x) {
      if (!host) { var p = el("div", "swrow"), pt = el("span", null, x[1]); pt.appendChild(el("small", "pwarn pinfo", x[2])); p.appendChild(el("i", "tagx" + (O[x[0]] ? " me" : ""), O[x[0]] ? "an" : "aus")); p.appendChild(pt); c.appendChild(p); return; }
      var lab = el("label", "chk swrow"), cb = el("input"), t = el("span", null, x[1]); cb.type = "checkbox"; cb.checked = !!O[x[0]]; cb.dataset.k = "coop-" + x[0]; t.appendChild(el("small", "pwarn pinfo", x[2]));
      cb.onchange = function () {
        if (x[0] !== "rando") return coopSet(x[0], cb.checked);
        if (!cb.checked) return coopSet("rando", null);
        var me = R; loadRaceMeta(true).then(function () { if (R === me) { var L = coopRuns(); coopSet("rando", L.length ? cleanCoopRando(L[0]) : coopNewRando()); } });
      };
      lab.appendChild(cb); lab.appendChild(t); c.appendChild(lab);
    });
    if (!r) return;
    var ch = coopChanged(r.settings), old = coopIsOld();
    if (host) {
      var L = coopRuns(), sw = el("span", "selw sm racesel"), se = el("select"); sw.innerHTML = ic("sparkle"); se.setAttribute("aria-label", "Randomizer für den Koop");
      var o0 = el("option", null, "Neuer Randomizer"); o0.value = ""; se.appendChild(o0);
      L.forEach(function (x) { var o = el("option", null, "Weiterspielen: Seed " + x.seed + " (" + new Date(Number(x.at) || 0).toLocaleDateString("de-DE") + (x.who && x.who.length ? ", mit " + clean(x.who.join(", "), 60) : "") + ")"); o.value = x.seed; se.appendChild(o); });
      se.value = old ? r.seed : ""; se.onchange = function () { var x = L.find(function (y) { return y.seed === se.value; }); coopSet("rando", x ? cleanCoopRando(x) : coopNewRando()); }; sw.appendChild(se); var r1 = row(); r1.appendChild(sw); c.appendChild(r1);
    }
    c.appendChild(el("p", "emsg", "Seed " + r.seed + " · " + (ch.length ? ch.length + (ch.length > 1 ? " Einstellungen" : " Einstellung") + " geändert" : "Standard-Einstellungen") + (old && !R.started ? " · schon gespielt, jeder lädt im Spiel seine Datei weiter" : "")));
    if (host && !old) { // dieselben Einstellungen wie auf der Spielseite und im Rennen. Jede Änderung geht sofort an alle, mit neuem Seed.
      if (!R.setPanel) {
        var det = el("details", "rfold racefold"); det.open = st.coopSetOpen !== false; det.appendChild(el("summary", null, "Randomizer-Einstellungen"));
        det.addEventListener("toggle", function (e) { if (e.target === det) { st.coopSetOpen = det.open; save(); } });
        var inner = window.randoPanel ? window.randoPanel(coopG("coop").t, 0, { note: "Gilt für alle im Raum, sobald du etwas änderst. Der Seed wechselt dabei, damit alle denselben Randomizer bekommen.", onChange: coopPanelChange, redraw: function () { R.setPanel = null; redraw(); } }) : null;
        if (inner) det.appendChild(inner); R.setPanel = { el: det };
      }
      c.appendChild(R.setPanel.el);
      var r2 = row(); r2.appendChild(btn("refresh", "Neuer Seed", "sm", function () { coopSet("rando", { seed: newSeed(), settings: r.settings }); })); c.appendChild(r2);
    } else if (ch.length) { var d2 = el("details", "oldway"); d2.appendChild(el("summary", null, "Geänderte Einstellungen ansehen")); var ul = el("ul"); ch.forEach(function (t) { ul.appendChild(el("li", null, t)); }); d2.appendChild(ul); c.appendChild(d2); }
  }
  function coopPanelChange() {
    var r = coopRando(); if (!r || R.role !== "host" || R.started || coopIsOld()) return;
    var S = coopLive(); if (canon(S) !== canon(r.settings)) coopSet("rando", { seed: newSeed(), settings: S });
  }
  // Eine Änderung in den letzten 0,3 s ist noch nicht gespeichert. Vor dem Start nachholen, sonst startet der alte Stand.
  function startClick() { if (!coopRando() || !window.randoFlush) return start(); var me = R; window.randoFlush(ootKey()).catch(function () {}).then(function () { if (R === me && !R.started) { coopPanelChange(); start(); } }); }
  function onStartGuest() {
    if (!R.resetP) return guestStart(); var me = R;
    R.resetP.then(function (x) { if (R !== me || !R.started || R.resetErr) return; if (x && x.missed) R.rejoined = false; guestStart(); }); // altes Spiel wurde gerade geschlossen, also neu starten
  }
  function guestStart() {
    if (COOPS[R.game] && R.rejoined) { R.rejoined = false; addChat("", "Du bist wieder im Raum. Läuft dein Spiel noch, spielst du einfach weiter. Sonst oben auf „Spiel nochmal öffnen“ klicken.", true); return; }
    if (COOPS[R.game]) { launchCoop(); addChat("", COOPS[R.game].name + " startet und verbindet sich von selbst mit dem Koop-Raum.", true); return; }
    if (TUNGAME[R.game] && R.rejoined && R.tunInfo) { R.launched = true; tunOn(); addChat("", "Du bist wieder im Raum, die Verbindung zum Host wird neu aufgebaut. " + (R.game === "tfh" ? "Verbinde dich danach in Azahar neu: Mehrspieler → Direkt verbinden → Verbinden. Ist Azahar zu, klick oben auf „Azahar nochmal öffnen“." : "Verbinde dich danach in Dolphin neu: Extras → NetPlay starten → Reiter „Verbinden“ → Verbinden. Dann startet der Host das Spiel neu. Ist Dolphin zu, klick oben auf „Dolphin nochmal öffnen“."), true); return; }
    if (TUNGAME[R.game]) { if (R.tunInfo) { launchTun(); addChat("", R.game === "tfh" ? "Azahar startet Tri Force Heroes. Sobald der Host seinen Raum erstellt hat: Mehrspieler → Direkt verbinden → Verbinden (Adresse und Port sind schon eingetragen)." : "Dolphin öffnet sich. Sobald der Host hostet: Extras → NetPlay starten → Reiter „Verbinden“ → Verbinden (Adresse und Port sind schon eingetragen).", true); } else { send({ t: "need-tun" }); addChat("", "Das Spiel startet, die Verbindung zum Host wird vorbereitet …", true); } }
    else addChat("", "Das Spiel startet. Das Four-Swords-Fenster öffnet sich von selbst, sobald der Host bereit ist.", true);
  }
  function openDolphin(code) { var g = fsa(); return (emuReady(g) ? Promise.resolve() : install("dolphin")).then(function () { return api.launch(g.t, 0, "netplay", { rr: R ? rref() : null, name: myName(), code: typeof code === "string" ? code : "" }); }).catch(function (e) { toast(errText(e)); }); }
  function guestDolphin() {
    if (!R || R.openedFor === R.dolphinCode) return; R.openedFor = R.dolphinCode;
    api.clip(R.dolphinCode); openDolphin(R.dolphinCode);
    addChat("", "Dolphin öffnet sich. Dort: Extras → NetPlay starten → Reiter „Verbinden“ → Verbindungsart „Traversal-Server“ → Verbinden. Der Host-Code steht schon drin.", true);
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
    R.tunP = api.tunStart({ role: R.role, game: R.game, code: R.code, seat: R.role === "host" ? 0 : R.seat, name: roomName(), turn: R.role === "host" ? null : R.turn });
    R.tunP.then(function (t) { if (R === me) { R.tun.port = t.port; LG("Tunnel läuft" + (t.port ? ", Emulator verbindet sich mit 127.0.0.1:" + t.port : "")); } }, function (e) { if (R === me) { R.tunP = null; toast(errText(e)); LG("Tunnel-Fehler: " + errText(e)); } });
    return R.tunP;
  }
  function launchTun(again) {
    if (!R || !TUNGAME[R.game]) return; var me = R, g = gameOf(R.game);
    if (!g) return toast("Spiel nicht gefunden.");
    if (R.launched && !again) return; R.launched = true;
    return (emuReady(g) ? Promise.resolve() : install(g.emu)).then(function () { return tunOn(); }).then(function (t) {
      if (R !== me) return;
      return api.launch(g.t, 0, "netplay", { rr: rref(), name: roomName(), tun: R.role, tunPort: t.port, room: R.code, name3ds: R.game === "tfh" ? name3ds(R.role === "host" ? 0 : R.seat) : "" });
    }).catch(function (e) { if (R === me) R.launched = false; toast(errText(e)); });
  }
  var TUNDRAW = "";
  api.onTunStatus(function (d) {
    if (!R || !d || !TUNGAME[R.game]) return; var T = R.tun = R.tun || { up: false, peers: [], emu: null }, host = R.role === "host";
    if (d.ev === "peer-on") { addChat("", clean(d.name, 24) + " ist im Spiel-Tunnel (" + clean(d.route, 30) + ").", true); }
    else if (d.ev === "peer-off") addChat("", clean(d.name, 24) + ": Tunnel-Verbindung weg. Der Launcher verbindet sich automatisch neu, das Spiel wartet so lange (bis zu 3 Minuten).", true);
    else if (d.ev === "up") { T.up = true; setWay(d.via); addChat("", "Verbindung zum Host steht: " + (R.way ? wayText(R.way) : clean(d.route, 30)) + ".", true); toHost({ t: "gst", text: "Tunnel zum Host steht (" + clean(d.route, 30) + ")" }); }
    else if (d.ev === "lost") { T.up = false; setWay(null); addChat("", "Verbindung zum Host unterbrochen, wird automatisch neu aufgebaut … Das Spiel wartet so lange, du fliegst nicht raus.", true); }
    else if (d.ev === "back") { T.up = true; setWay(d.via); addChat("", "Verbindung zum Host ist wieder da (" + clean(d.route, 30) + "). Das Spiel läuft weiter.", true); toHost({ t: "gst", text: "Tunnel wieder verbunden (" + clean(d.route, 30) + ")" }); }
    else if (d.ev === "emu" && host) { var was0 = T.emu; T.emu = !!d.on; send({ t: "emu", on: !!d.on }); if (d.on || was0) addChat("", d.on ? (R.game === "tfh" ? "Dein Azahar-Raum ist offen. Deine Mitspieler können jetzt verbinden." : "Dolphin hostet. Deine Mitspieler können jetzt verbinden.") : (R.game === "tfh" ? "Dein Azahar-Raum ist zu." : "Dolphin hostet nicht mehr."), true); }
    else if (d.ev === "gone") { R.tunP = null; T.up = false; T.peers = []; setWay(null); LG("Tunnel-Fenster abgestürzt, wird neu gestartet"); if (R.started) tunOn(); }
    else if (d.ev === "error") toast("Tunnel: " + clean(d.text, 120));
    else if (d.ev === "stat") {
      if (host) T.peers = (d.peers || []).map(function (p) { return { seat: Number(p.seat) || 0, name: clean(p.name, 24), rtt: p.rtt == null ? null : Number(p.rtt), route: clean(p.route, 30) }; });
      else { T.up = !!d.up; T.rtt = d.rtt == null ? null : Number(d.rtt); T.route = clean(d.route, 30); setWay(T.up ? d.via : null); }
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
        var pn = el("span", "pname", m.name + " · "); pn.appendChild(el("small", p ? "" : "pwarn", p ? pingText(p.rtt) + " · " + p.route : "noch nicht im Tunnel")); li.appendChild(pn);
        var rd = el("span", "pready" + (p ? " ok" : "")); rd.innerHTML = p ? ic("check", "s14") : ""; rd.appendChild(document.createTextNode(p ? "Verbunden" : "Wartet")); li.appendChild(rd);
        box.appendChild(li);
      });
    } else {
      var li2 = el("div", "pl"); li2.appendChild(el("span", "pseat p1", "Host"));
      var pn2 = el("span", "pname", T.up ? "Verbunden · " : "Verbinde …"); if (T.up) pn2.appendChild(el("small", "", pingText(T.rtt) + " · " + (T.route || "direkt"))); li2.appendChild(pn2); box.appendChild(li2);
    }
    c.appendChild(box);
  }

  function start() {
    if (!R || R.role !== "host") return;
    var mi = myInfo(); R.members[0].info = mi;
    if (R.game === "gba" && !mi.gba) return toast("Du brauchst als Host die Four-Swords-Datei (.gba). Leg sie in den Einsortier-Ordner.");
    if (R.game === "dolphin" && !mi.fsa) return toast("Du brauchst die Spieldatei von Four Swords Adventures. Leg sie in den Einsortier-Ordner.");
    if (R.game === "tfh" && !mi.tfh) return toast("Du brauchst die Spieldatei von Tri Force Heroes. Leg sie in den Einsortier-Ordner.");
    if (R.members.some(resetOpen)) return toast("Warte, bis das Spiel bei allen geschlossen ist.");
    var pl0 = R.players0 = R.players; R.lost = {}; R.inv = {};
    if (R.game === "gba") { var mx = 1; R.members.forEach(function (m) { mx = Math.max(mx, m.seat + 1); }); R.players = Math.max(2, Math.min(4, mx)); } // nur so viele Spieler wie wirklich da sind (sonst laufen leere Game Boys mit und alles ruckelt)
    if (lvMismatch()) addChat("", "Achtung: Nicht alle haben dieselbe Launcher-Version (neueste: " + showVer(newestLv()) + "). Wenn etwas nicht klappt, bitte zuerst alle updaten.", true);
    if (TUNGAME[R.game]) send({ t: "tun", turn: myTurn() });
    R.started = true; sync();
    if (COOPS[R.game]) { launchCoop(); addChat("", COOPS[R.game].name + " startet bei allen und verbindet sich von selbst mit dem Koop-Raum.", true); }
    else if (R.game === "dolphin") { launchTun(); addChat("", "Dolphin öffnet sich. Dort: Extras → NetPlay starten → Reiter „Host“ → Four Swords Adventures → Host. Alles andere (Verbindungsart, Port) ist schon eingestellt.", true); }
    else if (R.game === "tfh") { launchTun(); addChat("", "Azahar startet Tri Force Heroes. Dort: Mehrspieler → Raum erstellen → Raum hosten (Name, Port und „Nicht-gelistet“ sind schon eingetragen). Danach verbinden sich deine Mitspieler.", true); }
    else { api.gbaOpen(gbaOpts({ players: R.players, assist: R.assist, host: true })).then(function () { addChat("", "Four Swords wird geladen. Die Online-Sitzung startet automatisch, die Einladungen gehen von selbst an deine Mitspieler.", true); }, function (e) { R.started = false; R.players = pl0; sync(); toast(errText(e)); }); }
  }
  api.onGbaStatus(function (d) {
    if (!R || !d) return;
    if (R.role === "guest") { if (d.step === "p2p-ok" || d.step === "p2p-way") setWay(d.via); else if (d.step === "guest-lost" || d.step === "p2p-fail") setWay(null); }
    if (d.step === "p2p-way") return;
    var T = { rom: "Spieldatei geladen.", hosting: "Online-Sitzung läuft. Einladungen gehen raus …", "host-failed": "Die Online-Sitzung im Four-Swords-Fenster konnte nicht starten" + (d.text ? ": " + d.text : ".") + " Klick „Fenster wieder öffnen“.", timeout: "Das Four-Swords-Fenster hat zu lange gebraucht. Klick „Fenster wieder öffnen“." };
    T["p2p-ok"] = R.role === "host" ? "Ein Mitspieler ist verbunden (" + (d.text || "direkt") + ")." : "Mit dem Host verbunden, " + (R.way ? wayText(R.way) : d.text || "direkt") + ". Bild und Ton kommen gleich.";
    T["p2p-fail"] = d.text || "Verbindung gescheitert.";
    T["p2p-norelay"] = "Hinweis: Kein Relais-Server erreichbar. Es wird nur eine direkte Verbindung versucht. Klappt die nicht, muss der Host unter „Relais-Server“ einen eintragen.";
    T["p2p-wait"] = "Der Host hat geantwortet, Verbindung wird aufgebaut …";
    T["seat-lost"] = (d.text || "Ein Mitspieler") + " hat die Verbindung verloren. Der Platz bleibt frei. Wer zurückkommt, ist automatisch wieder im Spiel.";
    T["seat-back"] = (d.text || "Ein Mitspieler") + " ist wieder im Spiel.";
    T["guest-lost"] = "Verbindung zum Host verloren. Ich verbinde automatisch neu, dein Platz bleibt frei.";
    T["guest-back"] = "Wieder verbunden, du bist zurück im Spiel.";
    if (R.role === "guest" && d.step && /^(p2p-|guest-)/.test(d.step)) send({ t: "gst", step: d.step, text: T[d.step] });
    if (d.step && T[d.step]) addChat("", T[d.step], true);
    else if (d.text && /unavailable|failed|expired|invalid|closed|disconnect/i.test(d.text)) addChat("", "Four Swords: " + d.text, true);
  });
  api.onGbaInvites(function (list) {
    if (!R || R.role !== "host" || R.game !== "gba" || !R.started) return; var n = 0; R.inv = R.inv || {}; list.forEach(function (x) { if (x.url) R.inv[x.player] = x.url; }); // auch für Plätze, deren Spieler gerade weg ist
    R.members.forEach(function (m) { if (m.host) return; var inv = list.find(function (x) { return x.player === m.seat; }); if (inv && inv.url && m.url !== inv.url) { m.url = inv.url; send({ t: "invite", to: m.id, url: inv.url, turn: myTurn() }); n++; } });
    if (n) addChat("", n + " Einladung" + (n > 1 ? "en" : "") + " an deine Mitspieler geschickt.", true);
  });

  /* ----- Randomizer-Rennen: alle bekommen denselben Seed, jeder erstellt ihn mit seiner eigenen Spieldatei.
     Der Launcher erkennt das Ziel selbst (racewatch.js), die Zeit misst jeder bei sich ab dem gemeinsamen Start. ----- */
  var RG = null, RGI = null, RCOUNT = 10000;
  var RC_ST = { idle: 1, build: 1, ok: 1, err: 1, wait: 1, man: 1, ship: 1 }, PHASES = { setup: 1, count: 1, run: 1, done: 1 };
  function loadRaceMeta(force) {
    if (!RG || force) api.raceGoals().then(function (o) { RG = o || {}; redraw(); }, function () { RG = RG || {}; });
    if (!RGI || force) return (window.randoFlush ? window.randoFlush().catch(function () {}) : Promise.resolve()).then(function () { return api.randoInfo(); }).then(function (o) { RGI = o; redraw(); return o; }, function () { return RGI; });
    return Promise.resolve(RGI);
  }
  function gByT(t) { return ALL.find(function (g) { return g.t === t; }); }
  function raceGames() { return ALL.filter(function (g) { var i = RGI && RGI.games[g.t]; return i && i.type !== "none"; }); }
  function slotName(g, slot) { return g && g.slots && g.slots.length > 1 && g.slots[slot] ? g.slots[slot].l : ""; }
  function raceTitle() { var r = R && R.race; if (!r) return ""; var sl = slotName(gByT(r.t), r.slot); return r.t + (sl ? " (" + sl + ")" : ""); }
  function newSeed() { var a = new Uint32Array(1); crypto.getRandomValues(a); return String(10000000 + a[0] % 89999999); }
  function raceKey() { return R.race.t + "#" + R.race.slot; }
  function hostSettings(t, slot) { var key = t + "#" + slot, s = (RGI && RGI.state && RGI.state[key] && RGI.state[key].settings) || {}; s = JSON.parse(JSON.stringify(s)); delete s.seed; return s; }
  function raceInit(o) { o = o || {}; R.race = { t: o.t, slot: o.slot | 0, seed: newSeed(), cfg: 1, run: 0, phase: "setup", settings: hostSettings(o.t, o.slot | 0), res: {}, cup: o.cup || null }; R.myRc = null; R.members[0].ready = false; }
  function raceP() { var r = R.race; return { t: r.t, slot: r.slot, seed: r.seed, cfg: r.cfg, run: r.run, phase: r.phase, settings: r.settings, res: r.res, cup: ZLTurnier.pub(r.cup), wi: r.wi || null, who: r.who || null, prg: r.prg || {}, left: r.goAt && (r.phase === "count" || r.phase === "run") ? r.goAt - Date.now() : null }; }
  function cleanRc(rc) { if (!rc || typeof rc !== "object" || !RC_ST[rc.st]) return null; return { st: rc.st, h: /^[0-9a-f]{16}$/.test(rc.h) ? rc.h : "", v: clean(rc.v, 40), c: Number(rc.c) | 0, why: clean(rc.why, 160), src: rc.src !== false }; }
  // Fortschritt eines Spielers: h von n geschafft (u = was, l = letzter Schritt, o = Hinweis, x = Prozent geht nicht, weil …) oder w = nicht messbar, weil …
  function cleanPrg(p) {
    if (!p || typeof p !== "object") return null; if (p.w) return { w: clean(p.w, 200) };
    var h = Number(p.h), n = Number(p.n), o = { u: clean(p.u, 50), l: clean(p.l, 30) };
    if (Number.isInteger(h) && Number.isInteger(n) && n >= 1 && n <= 50 && h >= 0 && h <= n) { o.h = h; o.n = n; if (p.o) o.o = clean(p.o, 80); if (p.x) o.x = clean(p.x, 200); }
    return o;
  }
  function raceRcOk(rc) { return !!(rc && R && R.race && rc.c === R.race.cfg && (rc.st === "ok" || rc.st === "man" || rc.st === "ship")); }
  function cleanRace(s, prev) {
    if (!s || typeof s !== "object" || !gByT(s.t)) return null;
    var set = s.settings && typeof s.settings === "object" ? s.settings : {}; try { if (JSON.stringify(set).length > 60000) set = {}; } catch (e) { set = {}; }
    var res = {}; if (s.res && typeof s.res === "object") Object.keys(s.res).slice(0, MAXP).forEach(function (k) { var x = s.res[k], n = Number(k); if (n >= 0 && n < MAXP && x && typeof x === "object") res[n] = x.ff ? { ff: true } : { ms: Math.max(0, Number(x.ms) || 0), man: !!x.man }; });
    var r = { t: s.t, slot: Math.max(0, Math.min(3, Number(s.slot) | 0)), seed: String(s.seed || "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 32), cfg: Number(s.cfg) | 0, run: Number(s.run) | 0, phase: PHASES[s.phase] ? s.phase : "setup", settings: set, res: res, prg: {} };
    if (s.who && typeof s.who === "object") { r.who = {}; Object.keys(s.who).slice(0, MAXP).forEach(function (k) { var n = Number(k); if (n >= 0 && n < MAXP) r.who[n] = clean(s.who[k], 24); }); }
    r.cup = ZLTurnier.clean(s.cup); if (r.cup && s.wi && typeof s.wi === "object") { r.wi = {}; Object.keys(s.wi).slice(0, MAXP).forEach(function (k) { var n = Number(k), i = s.wi[k] | 0; if (n >= 0 && n < MAXP && i >= 0 && i < r.cup.names.length) r.wi[n] = i; }); }
    if (s.prg && typeof s.prg === "object") Object.keys(s.prg).slice(0, MAXP).forEach(function (k) { var n = Number(k), p = n >= 0 && n < MAXP ? cleanPrg(s.prg[k]) : null; if (p) r.prg[n] = p; });
    if (r.phase === "count" || r.phase === "run" || r.phase === "done") {
      if (prev && prev.run === r.run && prev.goLocal) r.goLocal = prev.goLocal;
      else { var sv = st.raceRun; if (sv && sv.code === R.code && sv.run === r.run && sv.go) r.goLocal = sv.go; else if (typeof s.left === "number" && isFinite(s.left)) r.goLocal = Date.now() + Math.max(-864e5, Math.min(RCOUNT + 2000, s.left)); }
    }
    return r;
  }
  function fmtMs(ms) { ms = Math.max(0, ms | 0); var h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sx = Math.floor(ms / 1000) % 60, t = Math.floor(ms / 100) % 10; return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(sx).padStart(2, "0") + "." + t; }
  // Ergebnis eines Spielers. who = wer beim Start dabei war: Kommt nach dem Rennen jemand Neues auf den Platz, gehört ihm das alte Ergebnis nicht
  function resOf(m) { var w = R.race.who; return m && w && w[m.seat] !== m.name ? undefined : R.race.res[m ? m.seat : -1]; }
  function myRes() { if (R.watch) return undefined; var s = R.role === "host" ? 0 : R.seat, x = R.race && resOf(R.members.find(function (m) { return m.seat === s; })), f = R.myFin; if (!x && f && R.race && f.run === R.race.run) x = f.t === "ff" ? { ff: true } : { ms: f.ms, man: !!f.man }; return x; }
  /* Sieger-Ansage bei allen: Fanfare (selbst erzeugt) und die Windows-Stimme liest den Namen vor. Läuft auch, wenn der Launcher
     hinter dem Spiel liegt. Kurze Wartezeit, weil nach Zeit gewertet wird und Meldungen vertauscht ankommen können. */
  var WINWAIT = 2500, SAYING = null, ACTX = null;
  try { speechSynthesis.getVoices(); } catch (e) {} // Stimmen werden erst nach der ersten Abfrage geladen
  function winMode() { return st.raceSay === "off" || st.raceSay === "tone" ? st.raceSay : "voice"; }
  function fanfare() {
    ACTX = ACTX || new AudioContext(); if (ACTX.state === "suspended") ACTX.resume();
    var t0 = ACTX.currentTime + .05, out = ACTX.createGain(); out.gain.value = .22; out.connect(ACTX.destination);
    [[392, 0, .14], [392, .16, .14], [494, .32, .14], [587, .48, .3], [494, .8, .14], [784, .96, .7], [587, .96, .7]].forEach(function (n) {
      var o = ACTX.createOscillator(), g = ACTX.createGain(), a = t0 + n[1], z = a + n[2]; o.type = "triangle"; o.frequency.value = n[0];
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(1, a + .015); g.gain.setValueAtTime(1, z - .05); g.gain.linearRampToValueAtTime(0, z + .12);
      o.connect(g); g.connect(out); o.start(a); o.stop(z + .15);
    });
  }
  function speak(text) {
    var u = SAYING = new SpeechSynthesisUtterance(ZLSprache.t(text)), v = speechSynthesis.getVoices(), de = v.filter(function (x) { return x.lang.slice(0, 2).toLowerCase() === ZLSprache.code; });
    u.lang = ZLSprache.ort; if (de.length) u.voice = de.find(function (x) { return x.localService; }) || de[0];
    u.onerror = function (e) { LG("Ansage: Stimme geht nicht (" + (e.error || "?") + ")"); };
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  function announce(text) {
    var m = winMode(); if (m === "off") return;
    try { fanfare(); } catch (e) { LG("Ansage: Ton geht nicht (" + errText(e) + ")"); }
    if (m === "voice") setTimeout(function () { try { speak(text); } catch (e) { LG("Ansage: Stimme geht nicht (" + errText(e) + ")"); } }, 1900);
  }
  function winSeat(r) { var k = Object.keys(r.res).filter(function (x) { return !r.res[x].ff; }).sort(function (a, b) { return r.res[a].ms - r.res[b].ms || a - b; }); return k.length ? k[0] : null; }
  function winState(run) { if (!R.win || R.win.run !== run) R.win = { run: run, names: {}, said: null }; return R.win; }
  function winCheck(seat, name) {
    var me = R, w = winState(R.race.run); w.names[seat] = name;
    setTimeout(function () {
      if (R !== me || R.win !== w || !R.race || R.race.run !== w.run) return;
      var k = winSeat(R.race); if (k === null || k === w.said) return;
      var text = (w.said === null ? "" : "Korrektur: ") + (w.names[k] || "Spieler " + (Number(k) + 1)) + " hat das Rennen gewonnen!"; w.said = k;
      addChat("", text, true); announce(text);
    }, WINWAIT);
  }
  /* ----- Turnier (Rechnen in turnier.js): Nach jedem Rennen trägt der Host die Punkte ein, der Stand geht mit dem Raum-Zustand an alle.
     Der Host merkt es sich auch auf seinem PC, damit es an einem anderen Tag in einem neuen Raum weitergehen kann. ----- */
  function cupSave() { var r = R.race, c = r.cup; if (c && c.rounds.length && !ZLTurnier.fertig(c)) st.turnier = { cup: JSON.parse(JSON.stringify(c)), t: r.t, slot: r.slot, at: Date.now() }; else if (c && c.rounds.length) st.turnier = null; else return; save(); }
  function cupAlt() { var x = st.turnier, c = x && Date.now() - x.at < 30 * 864e5 && ZLTurnier.clean(x.cup); return c && c.ids.length && c.rounds.length && !ZLTurnier.fertig(c) ? { cup: c, t: x.t, slot: x.slot } : null; }
  function cupStart() { // beim Start: Wer ist welcher Spieler im Turnier?
    var r = R.race; r.wi = null; if (!r.cup) return; r.wi = {}; R.members.forEach(function (m) { r.wi[m.seat] = ZLTurnier.spieler(r.cup, m.host ? mySid() : m.sid || "name:" + (m.raw || m.name).toLowerCase(), m.name); });
  }
  function cupScore() {
    var r = R.race, vor = ZLTurnier.fertig(r.cup); if (!r.cup || !r.wi || r.phase !== "done") return;
    ZLTurnier.werten(r.cup, R.code + "-" + r.run, raceTitle(), Object.keys(r.wi).map(function (k) { return { i: r.wi[k], x: r.res[k] }; })); cupSave(); if (!vor) cupSay();
  }
  function cupSay() { // Turniersieger ansagen, nach der Ansage für das letzte Rennen
    var me = R, c = R.race.cup; if (!ZLTurnier.fertig(c)) return;
    setTimeout(function () { if (R !== me || !R.race || !R.race.cup || !ZLTurnier.fertig(R.race.cup)) return; var W = ZLTurnier.sieger(R.race.cup); if (!W.length) return;
      var t = W.length > 1 ? "Gleichstand! " + W.join(" und ") + " gewinnen das Turnier." : W[0] + " gewinnt das Turnier!"; addChat("", t, true); announce(t); }, WINWAIT + 6500);
  }
  function cupMine(i) { var r = R.race, k = String(R.role === "host" ? 0 : R.seat); return !R.watch && !!r.wi && r.wi[k] === i; }
  function cupTitel(c) { var n = c.rounds.length; return ZLTurnier.fertig(c) ? "Turnier beendet" : !n ? "Turnier über " + c.n + " Rennen" : "Turnierstand nach Rennen " + n + " von " + c.n; }
  function cupTable(c) {
    var T = ZLTurnier.tabelle(c), t = el("table", "cuptab"), h = el("tr"); ["", "Spieler"].concat(c.rounds.map(function (x, i) { return "R" + (i + 1); }), "Punkte").forEach(function (x, i) { var e = el("th", null, x); if (i > 1 && c.rounds[i - 2]) e.title = c.rounds[i - 2].t; h.appendChild(e); }); t.appendChild(h);
    T.forEach(function (x) { var z = el("tr", cupMine(x.i) ? "me" : x.place === 1 && x.sum ? "erst" : ""); z.appendChild(el("td", null, x.place + ".")); z.appendChild(el("td", "cupn", x.name));
      x.per.forEach(function (q) { var d = el("td", null, !q ? "–" : String(q[2])); d.title = !q ? "nicht dabei" : q[1] ? "Platz " + q[1] + ", " + fmtMs(q[3]) : q[3] === -1 ? "aufgegeben" : "nicht im Ziel"; z.appendChild(d); }); z.appendChild(el("td", "cups", String(x.sum))); t.appendChild(z); });
    return t;
  }
  function cupWahl(value, min, onPick) { // „Ein Rennen“ oder Turnier über n Rennen
    var sw = el("span", "selw sm racesel"), se = el("select"); sw.innerHTML = ic("trophy"); se.setAttribute("aria-label", "Ein Rennen oder ein Turnier");
    for (var n = min < 2 ? 1 : min; n <= ZLTurnier.MAX; n++) { var o = el("option", null, n === 1 ? min < 2 ? "Ein einzelnes Rennen" : "1 Rennen" : "Turnier mit " + n + " Rennen"); o.value = n; se.appendChild(o); }
    se.value = String(value); se.onchange = function () { onPick(Number(se.value) | 0); }; sw.appendChild(se); return sw;
  }
  function cupCard(L) {
    var r = R.race, host = R.role === "host", c = r.cup, setup = r.phase === "setup"; if (!c && !(host && setup)) return;
    var k = card("trophy", c ? cupTitel(c) : "Turnier"), done = c ? c.rounds.length : 0; L.appendChild(k);
    if (c && done) { var w = el("div", "cupwrap"); w.appendChild(cupTable(c)); k.appendChild(w); }
    else if (c) k.appendChild(el("p", null, "Für jeden Platz gibt es Punkte. Wer nach " + c.n + " Rennen die meisten hat, gewinnt."));
    else k.appendChild(el("p", null, "Spielt mehrere Rennen und sammelt Punkte. Das Spiel darf in jedem Rennen ein anderes sein."));
    if (c && !setup && !done) k.appendChild(el("p", "emsg", "Die Punkte kommen, sobald alle im Ziel sind."));
    if (!host || (!setup && r.phase !== "done")) return;
    if (setup) {
      k.appendChild(cupWahl(c ? c.n : 1, done ? done + 1 : 1, function (n) { if (n < 2 && !done) r.cup = null; else if (c) c.n = n; else r.cup = ZLTurnier.neu(n, st.cupPts); st.cupN = n; save(); cupSave(); sync(); }));
      if (c && !done) { var sw = el("span", "selw sm racesel cuppts"), se = el("select"); sw.innerHTML = ic("star"); se.setAttribute("aria-label", "Punkte pro Platz"); ZLTurnier.ARTEN.forEach(function (x) { var o = el("option", null, x[1]); o.value = x[0]; se.appendChild(o); }); se.value = c.pts; se.onchange = function () { c.pts = st.cupPts = se.value; save(); sync(); }; sw.appendChild(se); k.appendChild(sw); }
    }
    if (done && !ZLTurnier.fertig(c)) { var b = row(), sure = R.cupSure > Date.now(), e = btn("check", sure ? "Wirklich beenden?" : "Turnier jetzt beenden", "sm", function () { if (!(R.cupSure > Date.now())) { R.cupSure = Date.now() + 4000; redraw(); setTimeout(redraw, 4050); return; } R.cupSure = 0; c.n = c.rounds.length; cupSave(); cupSay(); sync(); }); e.dataset.k = "cupend"; b.appendChild(e); k.appendChild(b); }
  }
  function raceNews(a, b, mem) { // Gast: Zieleinläufe der anderen im Chat zeigen
    if (a && b.cup && ZLTurnier.fertig(b.cup) && !ZLTurnier.fertig(a.cup)) cupSay();
    if (!a) winState(b.run).said = winSeat(b); // gerade erst beigetreten: alte Ergebnisse nicht ansagen
    if (!a || a.run !== b.run) { var sv = st.raceRun; R.myFin = sv && sv.code === R.code && sv.run === b.run && sv.fin ? sv.fin : (R.myFin && R.myFin.run === b.run ? R.myFin : null); return; }
    Object.keys(b.res).forEach(function (k) { if (a.res[k]) return; var m = b.who && b.who[k] ? { name: b.who[k] } : (mem || []).find(function (x) { return Number(x.seat) === Number(k); }), n = m ? clean(m.name, 24) : "Spieler " + (Number(k) + 1), x = b.res[k];
      if (!x.ff) winCheck(k, n);
      setTimeout(function () { addChat("", x.ff ? n + " hat aufgegeben." : n + " ist im Ziel: " + fmtMs(x.ms) + (x.man ? " (von Hand gemeldet)" : "") + ".", true); }, 0); });
    if (a.phase !== "done" && b.phase === "done") setTimeout(function () { addChat("", "Rennen beendet.", true); }, 0);
    if (a.phase === "count" && b.phase === "run") setTimeout(function () { addChat("", "Los!", true); }, 0);
  }
  // Spieldatei des Spielers für das Rennen: da? passende Version? dieselbe wie beim Host?
  function romText(m) {
    var r = R.race, rr = m.info && m.info.rr; if (!rr || rr.k !== raceKey()) return "prüft die Spieldatei …";
    if (!rr.has) return "keine Spieldatei für " + r.t;
    if (!rr.ok) return "falsche Version der Spieldatei" + (rr.reg ? " (" + regName(rr.reg) + ")" : "") + ", der Randomizer braucht eine andere";
    var reg = rr.reg ? " (" + regName(rr.reg) + ")" : "", h = R.members.find(function (y) { return y.host; }), hr = h && h.info && h.info.rr;
    if (m.host || !hr || hr.k !== rr.k || !hr.has) return "Spieldatei da" + reg;
    if (rr.fp && hr.fp && rr.fp === hr.fp) return "gleiche Spieldatei wie der Host" + reg;
    return "andere Spieldatei als der Host" + (rr.reg && hr.reg && rr.reg !== hr.reg ? " (" + regName(rr.reg) + ", Host " + regName(hr.reg) + ")" : reg);
  }
  // passt der Seed dieses Spielers zu dem des Hosts? true / false / null (noch offen)
  function seedMatch(m) {
    var rc = m.host ? (R.role === "host" ? R.myRc : m.info && m.info.rc) : m.info && m.info.rc; if (!raceRcOk(rc)) return null;
    if (rc.st === "man") return true;
    var h = R.members.find(function (y) { return y.host; }), hr = h && (R.role === "host" ? R.myRc : h.info && h.info.rc); if (m.host) return true;
    if (!raceRcOk(hr)) return null; if (hr.st === "man") return true;
    if (rc.st === "ship" || hr.st === "ship") { // Seed entsteht erst im Spiel: vorher zählt die Programmversion, danach die Prüfsumme
      var ms = shipOf(m), hs = shipOf(h); if (ms && hs) return ms.h === hs.h;
      return rc.st === "ship" && hr.st === "ship" && rc.v && hr.v ? rc.v === hr.v : null; }
    if (hr.h && rc.h) return hr.h === rc.h; return null;
  }
  function shipOf(m) { var x = m && (m.host && R.role === "host" ? (R.shipSeed || null) : m.info && m.info.sh); return x && R.race && x.run === R.race.run ? x : null; }
  function raceInfoText(m) {
    var r = R.race, rc = m.info && m.info.rc, x = []; if (!r) return "";
    var res = resOf(m); if (res) return res.ff ? "hat aufgegeben" : "im Ziel: " + fmtMs(res.ms) + (res.man ? " (von Hand gemeldet)" : "");
    if (r.phase !== "setup") { var ms0 = shipOf(m); if (!ms0) return ""; var sm0 = seedMatch(m);
      return "Seed im Spiel erstellt" + (ms0.i ? " (Symbole " + ms0.i + ")" : "") + (m.host ? "" : sm0 === true ? ", gleich wie beim Host" : sm0 === false ? ", ANDERS als beim Host, passt nicht zusammen" : ""); }
    var rt = romText(m), I = RGI && RGI.games[r.t]; if (!(I && I.type === "builtin")) x.push(rt);
    if (/^keine|^falsche/.test(rt)) return x.join(" · ");
    if (!rc || rc.c !== r.cfg) x.push("Seed wird vorbereitet …");
    else if (rc.st === "build") x.push("erstellt den Seed …");
    else if (rc.st === "wait") x.push("erstellt den Seed im Randomizer-Programm …");
    else if (rc.st === "err") x.push("Fehler: " + (rc.why || "Seed konnte nicht erstellt werden"));
    else if (rc.st === "man") x.push("Seed von Hand im Spiel");
    else if (rc.st === "ship") {
      var hS = R.members.find(function (y) { return y.host; }), hrS = hS && (R.role === "host" ? R.myRc : hS.info && hS.info.rc), smS = seedMatch(m), pn = I && I.tool === "2s2h" ? "2 Ship 2 Harkinian" : "Ship of Harkinian";
      x.push(m.host ? "Seed und Einstellungen gibt der Launcher an " + pn + (rc.v ? " (" + rc.v + ")" : "") : smS === true ? "gleiche " + pn + "-Version wie der Host, passt zusammen" : smS === false ? "andere " + pn + "-Version (" + (rc.v || "?") + ", Host " + (hrS && hrS.v || "?") + "), passt nicht zusammen" : pn + (rc.v ? " " + rc.v : "") + ", Seed entsteht im Spiel");
    }
    else {
      var h = R.members.find(function (y) { return y.host; }), hr = h && h.info && h.info.rc, sm = seedMatch(m);
      if (!m.host && hr && raceRcOk(hr) && hr.v && rc.v && hr.v !== rc.v) x.push("andere Randomizer-Version (" + rc.v + ", Host " + hr.v + ")");
      x.push(m.host ? "Seed fertig" + (rc.h ? " · Prüfsumme " + rc.h.slice(0, 6) : "") : sm === true ? "Seed gleich wie beim Host, passt zusammen" : sm === false ? "anderer Seed als der Host, passt nicht zusammen" : "Seed fertig");
    }
    return x.join(" · ");
  }
  // eigene Spieldatei für das Rennen prüfen und den anderen mitteilen
  function raceRomCheck(force) {
    if (!R || !R.race || !api.raceRom) return; var key = raceKey(), me = R; if (!force && R.romKey === key) return; R.romKey = key;
    api.raceRom(key).then(function (x) {
      if (R !== me || !R.race || raceKey() !== key) return; R.myRom = Object.assign({ k: key }, x || { has: false });
      if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rrom", rr: R.myRom }); redraw(); }
    }).catch(function () {});
  }
  function setRc(x) {
    if (!R || !R.race) return; R.myRc = x;
    if (R.role === "host") { R.members[0].info = myInfo(); R.members[0].ready = raceRcOk(x); sync(); } else { send({ t: "rst", rc: x }); redraw(); }
  }
  function raceBuild() {
    var r = R.race, cfg = r.cfg, key = raceKey(), me = R; R.building = cfg; setRc({ st: "build", c: cfg }); raceRomCheck(true);
    LG("Rennen: erstelle Seed " + r.seed + " für " + raceTitle());
    loadRaceMeta(true).then(function () { return api.raceInfo(r.t); }).then(function (I) {
      if (!I) throw new Error("Unbekanntes Spiel.");
      if (I.type === "builtin") {
        if (!I.ship || I.custom) return { man: true };
        if (!I.installed) throw new Error((I.tool === "2s2h" ? "2 Ship 2 Harkinian" : "Ship of Harkinian") + " ist noch nicht installiert (Seite „Emulatoren“).");
        return { ship: true, version: I.version || "" };
      }
      if (!I.sourceOk) throw new Error("Keine passende Spieldatei für den Randomizer (siehe Spielseite).");
      return raceEmu(r.t).then(function () { return api.raceMake(key, Object.assign({}, r.settings, { seed: r.seed })); });
    }).then(function (res) {
      if (R !== me || !R.race || R.race.cfg !== cfg) return;
      if (res.man) return setRc({ st: "man", c: cfg });
      if (res.ship) { LG("Rennen: Seed " + r.seed + " wird im Spiel erstellt (" + (res.version || "?") + ")"); return setRc({ st: "ship", c: cfg, v: res.version }); }
      if (res.external) { setRc({ st: "wait", c: cfg }); return racePoll(cfg, res.since); }
      setRc({ st: "ok", c: cfg, h: res.hash || "", v: res.version || "" }); LG("Rennen: Seed fertig, Prüfsumme " + (res.hash || "?"));
    }).catch(function (e) { if (R === me && R.race && R.race.cfg === cfg) { setRc({ st: "err", c: cfg, why: errText(e) }); LG("Rennen: Seed-Fehler " + errText(e)); } })
      .then(function () { if (R === me) { R.building = 0; if (R.race && R.race.cfg !== cfg && R.race.phase === "setup") raceBuild(); } });
  }
  // Der Emulator muss schon vor dem Start da sein, sonst öffnet sich nach dem Countdown nichts
  function raceEmu(t) {
    var g = gByT(t), id = (RG && RG._emu && RG._emu[t]) || g.emu; if (D.cfg.custom[t]) return Promise.resolve();
    return Promise.resolve(D.cfg.emuPaths[id] ? null : api.install(id).then(function () { return api.state(); }).then(function (s) { D = s; })).then(function () { return api.raceEmuReady(id); }).then(function (why) { if (why) throw new Error(why); });
  }
  function racePoll(cfg, since) {
    var me = R, key = raceKey();
    var t = setInterval(function () {
      if (R !== me || !R.race || R.race.cfg !== cfg || !R.myRc || R.myRc.st !== "wait") return clearInterval(t);
      api.raceCheck(key, since).then(function (f) { if (!f || R !== me || R.race.cfg !== cfg) return; clearInterval(t); return api.raceHash(key).then(function (h) { var I = RGI && RGI.games[R.race.t]; setRc({ st: "ok", c: cfg, h: h || "", v: "" }); }); }).catch(function () {});
    }, 2000);
  }
  function raceAfterState() {
    var r = R && R.race; if (!r) return; if (R.watch) return raceTimer();
    raceRomCheck();
    if (r.phase === "setup" && (!R.myRc || R.myRc.c !== r.cfg) && !R.building) raceBuild();
    if ((r.phase === "count" || r.phase === "run") && r.goLocal && R.launchedRun !== r.run && !myRes()) {
      R.launchedRun = r.run; var sv = st.raceRun, me = R; R.myPrg = null; api.rankOpen(rankState(), false);
      if (sv && sv.code === R.code && sv.run === r.run && sv.launched) { // wieder im Raum: Spiel läuft vermutlich noch, war das Ziel schon erreicht?
        api.raceLast().then(function (d) { if (R !== me || !d || d.title !== r.t || d.tag !== raceTag()) return; R.goal = d; if (d.state === "done" && d.at >= r.goLocal) raceFinish(false, d.at); redraw(); });
        api.raceProgressLast().then(function (d) { if (R === me && d) myProgress(d); });
      } else { R.goal = null; st.raceRun = { code: R.code, run: r.run, go: r.goLocal, launched: true }; save(); raceLaunch(); }
    }
    raceTimer();
  }
  function raceTag() { var r = R.race; return new Date(r.goLocal || Date.now()).toISOString().slice(0, 16).replace(/[T:]/g, "-") + " Seed " + r.seed; }
  function raceLaunch() {
    var r = R.race, g = gByT(r.t); if (!g) return;
    var tag = raceTag();
    var emu = (RG && RG._emu && RG._emu[r.t]) || g.emu;
    LG("Rennen: starte " + raceTitle() + " (" + emu + ")");
    var me = R; (R.resetP || Promise.resolve()).then(function () { if (R !== me || R.race.run !== r.run) return Promise.reject(new Error("Das Rennen wurde neu aufgesetzt.")); return api.launch(g.t, r.slot, "race", { tag: tag, seed: r.seed, settings: r.settings || {}, rr: rref() }); }).then(function () { addChat("", raceTitle() + " startet" + (emu !== g.emu ? " (im Rennen mit Mesen 2, wegen der Ziel-Erkennung)" : "") + ". Die Zeit läuft ab „Los!“.", true); }, function (e) { toast(errText(e)); addChat("", "Spiel konnte nicht starten: " + errText(e), true); });
  }
  function raceTimer() {
    var r = R && R.race, on = r && (r.phase === "count" || r.phase === "run") && r.goLocal;
    if (on && !R.tick) R.tick = setInterval(function () {
      if (!R || !R.race || !R.race.goLocal) return; var d = Date.now() - R.race.goLocal, mr = myRes();
      if (R.role === "host" && R.race.phase === "count" && d >= 0) { R.race.phase = "run"; sync(); addChat("", "Los!", true); }
      var x = document.getElementById("racetime"); if (!x) return;
      if (mr) x.textContent = mr.ff ? "Aufgegeben" : fmtMs(mr.ms);
      else x.textContent = d < 0 ? "Start in " + Math.ceil(-d / 1000) : fmtMs(d);
      x.classList.toggle("count", d < 0 && !mr);
    }, 100);
    if (!on && R && R.tick) { clearInterval(R.tick); R.tick = null; }
  }
  function raceGo() {
    var r = R.race; if (!r || R.role !== "host" || r.phase !== "setup") return;
    r.run++; r.phase = "count"; r.res = {}; r.prg = {}; r.who = {}; R.lost = {}; R.members.forEach(function (m) { r.who[m.seat] = m.name; }); if (ZLTurnier.fertig(r.cup)) r.cup = ZLTurnier.neu(r.cup.n, r.cup.pts); cupStart(); r.goAt = Date.now() + RCOUNT; r.goLocal = r.goAt; R.started = true;
    addChat("", "Das Rennen startet in " + RCOUNT / 1000 + " Sekunden. Das Spiel öffnet sich bei allen von selbst.", true);
    sync(); raceAfterState();
  }
  function raceNew(changeTo) {
    var r = R.race; if (!r || R.role !== "host") return;
    if (changeTo) { r.t = changeTo.t; r.slot = changeTo.slot | 0; }
    if (changeTo || changeTo === null) { r.settings = hostSettings(r.t, r.slot); R.touched = false; }
    if (ZLTurnier.fertig(r.cup)) r.cup = ZLTurnier.neu(st.cupN > 1 ? st.cupN : r.cup.n, r.cup.pts); r.wi = null; // Turnier vorbei: Das nächste Rennen beginnt ein neues
    r.seed = newSeed(); r.cfg++; r.phase = "setup"; r.res = {}; r.prg = {}; r.who = null; r.goAt = null; r.goLocal = null; R.started = false; R.launchedRun = null;
    R.members.forEach(function (m) { if (!m.host) m.ready = false; });
    sync(); raceAfterState();
  }
  function raceFinish(manual, at) {
    var r = R.race; if (!r || myRes() || !r.goLocal || r.phase === "setup") return;
    var ms = Math.max(0, (at && !manual ? Math.min(at, Date.now()) : Date.now()) - r.goLocal); LG("Rennen: Ziel erreicht nach " + fmtMs(ms) + (manual ? " (von Hand)" : ""));
    R.myFin = { t: "fin", run: r.run, ms: ms, man: !!manual }; if (st.raceRun && st.raceRun.code === R.code) { st.raceRun.fin = R.myFin; save(); }
    if (R.role === "host") raceResult(R.members[0], R.myFin); else { send(R.myFin); redraw(); }
    toast("Im Ziel: " + fmtMs(ms));
  }
  function raceForfeit() {
    var r = R.race; if (!r || myRes()) return;
    R.myFin = { t: "ff", run: r.run }; if (st.raceRun && st.raceRun.code === R.code) { st.raceRun.fin = R.myFin; save(); }
    if (R.role === "host") raceResult(R.members[0], R.myFin); else { send(R.myFin); redraw(); }
  }
  function raceResult(mem, m) {
    var r = R.race; if (!r || (Number(m.run) | 0) !== r.run || r.phase === "setup" || r.res[mem.seat]) return;
    r.res[mem.seat] = m.t === "ff" ? { ff: true } : { ms: Math.max(0, Math.min(864e5 * 7, Number(m.ms) || 0)), man: !!m.man };
    // Platz nach der Zeit, nicht nach der Reihenfolge, in der die Meldungen ankommen
    var mine = r.res[mem.seat], place = 1 + Object.keys(r.res).filter(function (k) { var x = r.res[k]; return x !== mine && !x.ff && x.ms < mine.ms; }).length;
    addChat("", m.t === "ff" ? mem.name + " hat aufgegeben." : mem.name + " ist im Ziel: " + fmtMs(r.res[mem.seat].ms) + " (Platz " + place + ")" + (m.man ? ", von Hand gemeldet" : "") + ".", true);
    if (m.t !== "ff") winCheck(String(mem.seat), mem.name);
    if (r.phase === "done") cupScore(); else raceCheckDone(); // ein spätes Ergebnis zählt noch
    sync();
  }
  // Alle, die noch im Raum sind, sind im Ziel oder haben aufgegeben: Rennen beendet
  function raceCheckDone() {
    var r = R && R.race; if (!r || (r.phase !== "run" && r.phase !== "count") || !R.members.length) return;
    if (R.members.every(function (x) { return r.res[x.seat]; })) { r.phase = "done"; R.started = false; addChat("", "Rennen beendet.", true); } else return; cupScore();
  }
  function ranking() {
    // Alle, die beim Start dabei waren. Wer im Ziel ist (oder aufgegeben hat) und den Raum verlässt, bleibt in der Liste, sonst rücken falsche Plätze nach
    var r = R.race, a = !r.who ? R.members.map(function (m) { return { m: m, x: r.res[m.seat] }; }) : Object.keys(r.who).map(function (k) {
      var m = R.members.find(function (y) { return y.seat === Number(k) && y.name === r.who[k]; }); return { m: m || { seat: Number(k), name: r.who[k], gone: true }, x: r.res[k] }; }).filter(function (q) { return !q.m.gone || q.x; });
    a.sort(function (p, q) { var pv = !p.x ? 1 : p.x.ff ? 2 : 0, qv = !q.x ? 1 : q.x.ff ? 2 : 0; if (pv !== qv) return pv - qv; if (pv === 0) return p.x.ms - q.x.ms;
      var g = r.prg || {}, pp = pctOf(g[p.m.seat], p.x), qp = pctOf(g[q.m.seat], q.x); return (qp == null ? -1 : qp) - (pp == null ? -1 : pp) || p.m.seat - q.m.seat; });
    return a;
  }
  // eigener Fortschritt (gemessen in main.js) geht an alle
  function myProgress(d) {
    if (!R || !R.race || R.watch || !d || d.title !== R.race.t || R.race.phase === "setup" || d.tag !== raceTag()) return;
    var p = cleanPrg(d.why ? { w: d.why } : { h: d.have, n: d.need, u: d.unit, l: d.last, o: d.note, x: d.nopct }); if (!p) return;
    R.myPrg = { run: R.race.run, p: p }; if (R.race.phase === "done" || myRes()) return;
    if (R.role === "host") { R.race.prg = R.race.prg || {}; R.race.prg[0] = p; sync(); } else { send({ t: "prg", run: R.myPrg.run, p: p }); redraw(); }
  }
  api.onRaceProgress(myProgress);
  /* Rangliste: eigenes großes Fenster. Der Endkampf zählt als letzter Schritt, deshalb sind 100 % erst im Ziel erreicht. */
  function pctOf(p, x) { return x && !x.ff ? 100 : p && p.h != null && !p.x ? Math.floor(100 * p.h / (p.n + 1)) : null; }
  function prgText(p, x) {
    if (x && !x.ff) return ""; if (!p) return "Es kommt noch keine Messung an. Ein älterer Launcher kann keine schicken.";
    if (p.w) return p.w; if (p.h == null) return "Wird gemessen, sobald im Spiel ein Spielstand läuft.";
    return p.u + ": " + p.h + " von " + p.n + (p.h === p.n && !p.x ? ", es fehlt nur noch " + p.l : "") + (p.o ? " · " + p.o : "") + (p.x ? " · " + p.x : "");
  }
  function rankState() {
    var r = R.race, seat = R.role === "host" ? 0 : R.seat, prg = r.prg || {}, n = 0, cs = getComputedStyle(document.documentElement), vars = {}, unit = null;
    ["--bg", "--surf", "--elev", "--acc", "--gold", "--tx", "--tx2", "--tx3", "--bd", "--track", "--fill"].forEach(function (k) { vars[k] = (cs.getPropertyValue(k) || "").trim(); });
    var rows = ranking().map(function (q) {
      var me = q.m.seat === seat && !q.m.gone, p = prg[q.m.seat] || (me && R.myPrg && R.myPrg.run === r.run ? R.myPrg.p : null), x = q.x, fin = x && !x.ff; if (fin) n++; if (p && p.h != null && !p.x) unit = p;
      return { name: q.m.name, me: me, place: fin ? n : 0, end: !x ? "" : x.ff ? "ff" : "in", ms: fin ? x.ms : 0, man: !!(x && x.man), pct: pctOf(p, x), wait: !p || (!p.w && p.h == null), text: prgText(p, x) };
    });
    return { title: raceTitle(), code: fmtCode(R.code), phase: r.phase, cup: r.cup && r.cup.rounds.length ? { t: cupTitel(r.cup), rows: ZLTurnier.tabelle(r.cup).map(function (x) { var q = x.per[x.per.length - 1]; return { place: x.place, name: x.name, sum: x.sum, plus: q ? q[2] : 0, me: cupMine(x.i) }; }) } : null, go: r.goLocal || null, rows: rows, vars: vars,
      foot: unit ? "So wird gezählt: " + unit.u + " (" + unit.n + ") und als letzter Schritt " + unit.l + ". 100 % gibt es erst im Ziel." : "Plätze gibt es im Ziel, nach Zeit." };
  }
  function rankPush() {
    if (!R || !R.race || R.connecting || !gByT(R.race.t)) return;
    if (R.race.phase === "setup") { if (R.rankLive) { R.rankLive = false; api.rankClose(); } return; } // Rennen abgebrochen. Ein fertiges Ergebnis bleibt bis zum nächsten Start stehen.
    R.rankLive = R.race.phase !== "done"; api.rankData(rankState());
  }
  if (api.onRaceSeed) api.onRaceSeed(function (d) {
    if (d && d.coop) {
      var cr = coopRando(); if (!cr || d.seed !== cr.seed || !/^[0-9a-f]{16}$/.test(d.hash || "")) return;
      R.coopSeed = { h: d.hash, i: d.icons || "", run: Number(cr.seed) }; LG("Koop: Seed im Spiel erstellt, Prüfsumme " + d.hash);
      addChat("", "Dein Randomizer ist im Spiel fertig" + (d.icons ? " (Symbole " + d.icons + ")" : "") + ".", true);
      if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rsh", sh: R.coopSeed }); redraw(); } return;
    }
    if (!R || !R.race || R.watch || !d || d.title !== R.race.t || R.race.phase === "setup" || !/^[0-9a-f]{16}$/.test(d.hash || "")) return;
    R.shipSeed = { h: d.hash, i: d.icons || "", run: R.race.run }; LG("Rennen: Seed im Spiel erstellt, Prüfsumme " + d.hash + (d.icons ? ", Symbole " + d.icons : ""));
    addChat("", "Dein Seed ist im Spiel fertig" + (d.icons ? " (Symbole " + d.icons + ")" : "") + ".", true);
    if (R.role === "host") { R.members[0].info = myInfo(); sync(); } else { send({ t: "rsh", sh: R.shipSeed }); redraw(); }
  });
  api.onRaceGoal(function (d) {
    if (!R || !R.race || R.watch || !d || d.title !== R.race.t || d.tag !== raceTag()) return;
    R.goal = d; LG("Rennen: Ziel-Erkennung " + d.state + (d.why ? " (" + d.why + ")" : ""));
    if (d.state === "done") {
      if (R.race.goLocal && d.at < R.race.goLocal) { R.goal = { title: d.title, state: "fail", why: "Ziel schon vor dem Start erkannt, alter Spielstand? Bitte am Ende von Hand melden" }; LG("Rennen: Ziel vor dem Start erkannt, wird ignoriert"); }
      else raceFinish(false, d.at);
    }
    redraw();
  });
  // Hat der Host seine Einstellungen seit dem letzten Schicken geändert?
  function canon(o) { o = o || {}; var k = Object.keys(o).filter(function (x) { return x !== "seed"; }).sort(), r = {}; k.forEach(function (x) { r[x] = o[x]; }); return JSON.stringify(r); }
  function applyState() {
    var u = R && R.applyUI, r = R && R.race; if (!u || !r || !u.b.isConnected) return;
    var cur = window.randoCurSettings ? window.randoCurSettings(raceKey()) : null, ch = !!R.touched && !!cur && canon(cur) !== canon(r.settings); // touched: nur was hier im Raum geändert wurde zählt
    u.b.disabled = !ch; u.b.classList.toggle("go", ch);
    u.p.textContent = ch ? "Du hast Einstellungen geändert. „Einstellungen an alle schicken“ gibt allen einen neuen Seed mit diesen Einstellungen." : "Alle haben deine aktuellen Einstellungen. Änderungen oben gelten erst, wenn du sie an alle schickst.";
    u.p.classList.toggle("warn", ch); u.start.disabled = ch || !u.others || !u.allOk;
    if (u.allOk && u.others) { var bar = u.start.closest(".onbar"); bar.classList.toggle("ok", !ch); bar.querySelector(".onbt p").textContent = ch ? "Du hast Einstellungen geändert. Schick sie erst an alle (unten)." : "Du kannst das Rennen starten."; }
  }
  // Passen alle zusammen? (gleicher Seed wie beim Host)
  function raceMatchText() {
    var ms = R.members.map(seedMatch); if (R.members.length < 2) return null;
    if (ms.some(function (x) { return x === false; })) { var bad = R.members.filter(function (m, i) { return ms[i] === false; }).map(function (m) { return m.name; }); return { warn: true, t: "Passt nicht zusammen: " + bad.join(", ") + (bad.length > 1 ? " haben" : " hat") + " einen anderen Seed als der Host. " + (R.myRc && R.myRc.st === "ship" ? "Das liegt an einer anderen Version von Ship of Harkinian bzw. 2 Ship 2 Harkinian. Alle brauchen dieselbe (Seite „Emulatoren“ → Aktualisieren)." : "Meist liegt das an einer anderen Version der Spieldatei.") }; }
    if (ms.every(function (x) { return x === true; })) return { warn: false, t: R.myRc && R.myRc.st === "ship" && !R.members.every(shipOf) ? "Passt zusammen: alle haben dieselbe Programmversion. Der Seed entsteht beim Start im Spiel und wird dann nochmal verglichen." : "Passt zusammen: alle haben denselben Seed." };
    return null;
  }
  // Rennen: alle da, alle Seeds fertig, alle bereit?
  function raceSeedOk(m) { return raceRcOk(m.host && R.role === "host" ? R.myRc : m.info && m.info.rc); }
  function raceAllOk() { return R.members.every(function (m) { return m.ready && !resetOpen(m) && raceSeedOk(m); }); }
  function raceSay(c) { // Sieger-Ansage: stellt jeder für sich ein
    var sr = row(), sw0 = el("span", "selw sm"), sa = el("select"); sw0.innerHTML = ic("crown"); sa.setAttribute("aria-label", "Ansage, wenn jemand gewinnt");
    [["voice", "Sieger-Ansage: Ton und Stimme"], ["tone", "Sieger-Ansage: nur Ton"], ["off", "Sieger-Ansage: aus"]].forEach(function (x) { var o = el("option", null, x[1]); o.value = x[0]; sa.appendChild(o); });
    sa.value = winMode(); sa.onchange = function () { st.raceSay = sa.value; save(); redraw(); }; sw0.appendChild(sa); sr.appendChild(sw0);
    if (winMode() !== "off") sr.appendChild(btn("play", "Probehören", "sm", function () { announce(myName() + " hat das Rennen gewonnen!"); }));
    c.appendChild(sr);
  }
  function raceSelect(value, onPick) {
    var sw = el("span", "selw sm racesel"), se = el("select"); sw.innerHTML = ic("timer"); se.setAttribute("aria-label", "Spiel für das Rennen");
    raceGames().forEach(function (x) { (x.slots && x.slots.length > 1 ? x.slots.map(function (s0, i) { return i; }) : [0]).forEach(function (i) { var o = el("option", null, x.t + (slotName(x, i) ? " (" + slotName(x, i) + ")" : "")); o.value = x.t + "#" + i; se.appendChild(o); }); });
    se.value = value; se.onchange = function () { var p = se.value.split("#"); st.raceGame = p[0]; st.raceSlot = Number(p[1]) | 0; save(); onPick(p[0], Number(p[1]) | 0); }; sw.appendChild(se); return sw;
  }
  // Karten für das Rennen: vor dem Start Seed und Einstellungen, danach Zeit und Ziel. startB = Startknopf aus der Leiste oben
  function raceCards(L, startB) {
    var r = R.race, host = R.role === "host", g = r && gByT(r.t); if (!RG || !RGI) loadRaceMeta();
    if (!r || !g) { var c0 = card("timer", "Rennen"); c0.appendChild(el("p", null, "Warte auf die Rennen-Daten vom Host …")); L.appendChild(c0); return; }
    if (R.watch) return watchCards(L);
    var G = RG && RG[r.t], emu = RG && RG._emu && RG._emu[r.t], I = RGI && RGI.games[r.t], nset = Object.keys(r.settings || {}).length;
    var goal = G && G.auto ? "Der Launcher erkennt das Ziel selbst: " + G.text + "." + (emu ? " Läuft im Rennen in Mesen 2 statt " + (g.emu === "mgba" ? "mGBA" : g.emu) + ", weil nur dort die Ziel-Erkennung geht." : "") : "Für dieses Spiel gibt es noch keine automatische Ziel-Erkennung. Wer fertig ist, drückt „Ziel erreicht“.";
    if (r.phase === "setup") {
      var rc = R.myRc, mineErr = rc && rc.c === r.cfg && rc.st === "err", c = card("sparkle", "Randomizer"); L.appendChild(c);
      if (mineErr) { c.appendChild(el("p", "emsg warn", "Dein Seed: " + (rc.why || "Fehler"))); var re = row(); re.appendChild(btn("refresh", "Nochmal versuchen", "sm", function () { R.myRc = null; raceAfterState(); })); c.appendChild(re); }
      if (rc && rc.c === r.cfg && rc.st === "wait") c.appendChild(el("p", "emsg warn", I && I.tool === "ctr" ? "Azahar hat den Randomizer geöffnet. Stellt dort alle dieselben Einstellungen ein (und den Seed " + r.seed + ", falls das Programm das anbietet), erstellt den Seed und schließt Azahar. Ob alle denselben Seed haben, zeigt der Launcher danach." : "Der Randomizer ist offen, Einstellungen und Seed sind schon eingetragen. Klick dort auf „Randomize“ und schließ ihn danach."));
      if (I && I.type === "builtin" && !(I.ship && !I.custom)) c.appendChild(el("p", "emsg warn", "Dieses Spiel erstellt den Seed selbst: Im Spiel unter Randomizer den Seed „" + r.seed + "“ und dieselben Einstellungen wie der Host eintragen, dann neue Randomizer-Datei anlegen."));
      if (host) c.appendChild(raceSelect(r.t + "#" + r.slot, function (t, slot) { var me = R; loadRaceMeta(true).then(function () { if (R === me) raceNew({ t: t, slot: slot }); }); }));
      c.appendChild(facts([["Seed", r.seed], ["Einstellungen", nset ? nset + " geändert" : "Standard"]]));
      var mt = raceMatchText(); if (mt) c.appendChild(el("p", "emsg" + (mt.warn ? " warn" : " okmsg"), mt.t));
      if (host) {
        // Randomizer-Einstellungen direkt im Raum (dieselben wie auf der Spielseite). Das Feld bleibt beim Neuzeichnen dasselbe,
        // damit beim Tippen nichts verloren geht, wenn gerade ein Mitspieler etwas meldet.
        var key = raceKey();
        if (!R.setPanel || R.setPanel.key !== key) {
          var det = el("details", "rfold racefold"); det.open = !!st.raceSetOpen; det.appendChild(el("summary", null, "Randomizer-Einstellungen für " + raceTitle()));
          det.addEventListener("toggle", function (e) { if (e.target === det) { st.raceSetOpen = det.open; save(); } });
          var inner = window.randoPanel ? window.randoPanel(r.t, r.slot, { onChange: function () { R.touched = true; applyState(); }, redraw: function () { R.setPanel = null; redraw(); } }) : null;
          if (inner) det.appendChild(inner); else det.appendChild(el("p", "emsg", "Für dieses Spiel gibt es keine Einstellungen im Launcher."));
          R.setPanel = { key: key, el: det };
        }
        c.appendChild(R.setPanel.el);
        var an = el("p", "emsg"); c.appendChild(an);
        var r2 = row(), ab = btn("undo", "Einstellungen an alle schicken", "sm", function () { loadRaceMeta(true).then(function () { raceNew(null); toast("Neue Einstellungen an alle geschickt, alle bekommen einen neuen Seed."); }); });
        r2.appendChild(ab); r2.appendChild(btn("refresh", "Neuer Seed", "sm", function () { raceNew(); })); c.appendChild(r2);
        R.applyUI = { b: ab, p: an, start: startB, others: R.members.length > 1, allOk: raceAllOk() };
        R.applyNow = applyState; // erst prüfen, wenn alles auf der Seite steht
      }
      cupCard(L);
      var ci = card("info", "So läuft das Rennen"); L.appendChild(ci);
      ci.appendChild(el("p", null, "Alle spielen denselben Seed mit den Einstellungen vom Host. Jeder erstellt ihn mit seiner eigenen Spieldatei, Spieldateien werden nie verschickt."));
      if (I && I.type === "builtin" && I.ship && !I.custom) ci.appendChild(el("p", null, I.tool === "2s2h" ? "2 Ship 2 Harkinian: Der Launcher stellt den Seed und die Einstellungen im Spiel ein. Nach dem Start einfach eine neue Datei anlegen, sie wird automatisch zum Randomizer." : "Ship of Harkinian: Das Spiel erstellt den Seed beim Start selbst. Danach: neue Datei → „Randomizer“ wählen. Die Symbole über der Datei sind bei allen gleich."));
      ci.appendChild(el("p", null, goal)); zeigenZeile(ci); raceSay(ci);
      return;
    }
    var cr = card("timer", "Rennen: " + raceTitle()); L.appendChild(cr);
    var tm = el("div", "roomcode racetime", ""); tm.id = "racetime"; cr.appendChild(tm);
    var mr = myRes(), gs = R.goal && R.goal.state;
    if (r.phase !== "done" && !mr) {
      var auto = G && G.auto && gs !== "manual" && gs !== "fail";
      cr.appendChild(el("p", null, !auto ? "Wenn du fertig bist: „Ziel erreicht“ drücken." + (R.goal && R.goal.why ? " (" + R.goal.why + ")" : "") : gs === "ready" ? "Ziel-Erkennung läuft. Du musst nichts drücken, die Zeit stoppt von selbst." : gs === "closed" ? "Dein Spiel ist zu. Öffne es wieder, die Zeit läuft weiter." : "Ziel-Erkennung wartet, bis das Spiel läuft …"));
      var r3 = row();
      if (!auto) r3.appendChild(btn("trophy", "Ziel erreicht", "sm go", function () { raceFinish(true); }));
      r3.appendChild(btn("play", "Spiel nochmal öffnen", "sm", function () { raceLaunch(); }));
      r3.appendChild(btn("trophy", "Rangliste öffnen", "sm", function () { api.rankOpen(rankState(), true); }));
      var ff = btn("x", R.sure > Date.now() ? "Wirklich aufgeben?" : "Aufgeben", "sm", function () { if (R.sure > Date.now()) return raceForfeit(); R.sure = Date.now() + 4000; redraw(); setTimeout(redraw, 4050); });
      ff.dataset.k = "ff"; r3.appendChild(ff); cr.appendChild(r3);
      if (auto) { var dz = el("details", "oldway"); dz.appendChild(el("summary", null, "Ziel wird nicht erkannt?")); dz.appendChild(el("p", "emsg", "Nur wenn du wirklich im Ziel bist und die Zeit nicht stoppt.")); var r4 = row(); r4.appendChild(btn("trophy", "Ziel von Hand melden", "sm", function () { raceFinish(true); })); dz.appendChild(r4); cr.appendChild(dz); }
    } else {
      cr.appendChild(el("p", null, r.phase !== "done" ? "Du bist fertig. Die anderen laufen noch." : host ? "Das Rennen ist beendet." : "Das Rennen ist beendet. Ein neues startet der Host."));
      var rk = row(); if (r.phase === "done" && host) rk.appendChild(btn("refresh", r.cup && !ZLTurnier.fertig(r.cup) ? "Nächstes Rennen (" + (r.cup.rounds.length + 1) + " von " + r.cup.n + ")" : r.cup ? "Neues Turnier" : "Neues Rennen (neuer Seed)", "sm go", function () { raceNew(); }));
      rk.appendChild(btn("trophy", r.phase === "done" ? "Ergebnis anzeigen" : "Rangliste öffnen", "sm", function () { api.rankOpen(rankState(), true); })); cr.appendChild(rk);
    }
    var nx = nset ? nset + " Einstellungen geändert" : "Standard-Einstellungen"; cr.appendChild(el("p", "emsg", "Seed " + r.seed + " · " + nx)); if (r.phase !== "done") zeigenZeile(cr); raceSay(cr); cupCard(L);
    setTimeout(function () { var x = document.getElementById("racetime"); if (x && R && R.race && R.race.goLocal) { var d = Date.now() - R.race.goLocal, m2 = myRes(); x.textContent = m2 ? (m2.ff ? "Aufgegeben" : fmtMs(m2.ms)) : d < 0 ? "Start in " + Math.ceil(-d / 1000) : fmtMs(d); x.classList.toggle("count", d < 0 && !m2); } }, 0);
  }

  // Schalter: Dürfen Zuschauer mein Spiel sehen?
  function zeigenZeile(c) {
    var l = el("label", "chk swrow"), i = el("input"), s = el("span"), n = ZLLive.zahl(); i.type = "checkbox"; i.checked = zeigt(); i.dataset.k = "zeigen"; i.onchange = function () { zeigenSetzen(i.checked); };
    s.appendChild(document.createTextNode("Mein Spielbild für Zuschauer zeigen")); s.appendChild(el("small", "pwarn pinfo", n ? n + (n === 1 ? " Person schaut dir gerade zu." : " Leute schauen dir gerade zu.") : "Nur das Spielfenster, ohne Ton. Gegner sehen es erst, wenn sie selbst fertig sind.")); l.appendChild(i); l.appendChild(s); c.appendChild(l);
  }
  // Seite für Zuschauer: Zeit, Rangliste und Turnierstand
  function watchCards(L) {
    var r = R.race, c = card("timer", "Rennen: " + raceTitle()); L.appendChild(c);
    if (r.phase === "setup") c.appendChild(el("p", null, "Das Rennen hat noch nicht begonnen. Sobald der Host startet, geht es hier los."));
    else {
      var tm = el("div", "roomcode racetime", r.phase === "done" ? "Beendet" : ""); if (r.phase !== "done") tm.id = "racetime"; c.appendChild(tm); if (r.phase !== "done" && r.goLocal) { var d = Date.now() - r.goLocal; tm.textContent = d < 0 ? "Start in " + Math.ceil(-d / 1000) : fmtMs(d); }
      var s = rankState(), ul = el("div", "plist zsr"); s.rows.forEach(function (p) {
        var li = el("div", "pl"), n = el("span", "pname", p.name), b = el("span", "zsbar"), f = el("i"); li.appendChild(el("span", "zsp", p.place ? p.place + "." : "–")); f.style.width = (p.pct || 0) + "%"; b.appendChild(f); if (p.pct != null) n.appendChild(b); if (p.text) n.appendChild(el("small", "pwarn pinfo", p.text)); li.appendChild(n);
        li.appendChild(el("b", null, p.end === "in" ? fmtMs(p.ms) : p.end === "ff" ? "Aufgegeben" : p.pct != null ? p.pct + " %" : "läuft")); ul.appendChild(li); }); c.appendChild(ul);
      var w = row(); w.appendChild(btn("window", "Rangliste als Fenster", "sm", function () { api.rankOpen(rankState(), true); })); c.appendChild(w);
    }
    raceSay(c); cupCard(L);
  }

  /* ---------- Oberfläche ---------- */
  function row() { return el("div", "row"); }
  function input(ph, val, max) { var i = el("input", "zin"); i.placeholder = ph; i.value = i.dataset.v0 = val || ""; if (max) i.maxLength = max; return i; }
  // Beim Neuzeichnen bleibt, was der Spieler gerade tut: angefangene Eingaben, aufgeklappte Bereiche und der Fokus (Maus/Tastatur und Controller)
  function uiKey(e) { return e.tagName + "|" + (e.dataset.k || e.placeholder || e.getAttribute("aria-label") || e.textContent || "").trim(); }
  function uiFind(V, k) { return Array.from(V.querySelectorAll(k.sel)).filter(function (e) { return uiKey(e) === k.key; })[k.n] || null; }
  function uiKeep(V) {
    var a = document.activeElement, p = V.querySelector(".padfocus"), F = "button, input, select, textarea, summary, details";
    function ref(e) { if (!e || !V.contains(e)) return null; var k = uiKey(e); return { el: e, sel: F, key: k, n: Array.from(V.querySelectorAll(F)).filter(function (x) { return uiKey(x) === k; }).indexOf(e) }; }
    var fa = ref(a), fp = ref(p), pos = null; if (fa && a.tagName === "INPUT") try { pos = [a.selectionStart, a.selectionEnd]; } catch (e) {}
    var vals = Array.from(V.querySelectorAll("input.zin")).filter(function (i) { return i.dataset.v0 !== undefined && i.value !== i.dataset.v0; }).map(function (i) { return { r: ref(i), v: i.value }; });
    var open = Array.from(V.querySelectorAll("details.oldway[open] > summary")).map(ref);
    return function () {
      function now(r) { return r.el.isConnected ? r.el : r.n < 0 ? null : uiFind(V, r); }
      vals.forEach(function (x) { var i = now(x.r); if (i && !i.classList.contains("chatin")) i.value = x.v; });
      open.forEach(function (r) { var s = now(r); if (s) s.parentNode.open = true; });
      var f = fa && now(fa); if (f && document.activeElement !== f) { f.focus({ preventScroll: true }); if (pos && pos[0] != null) try { f.setSelectionRange(pos[0], pos[1]); } catch (e) {} }
      var q = fp && now(fp); if (q && q !== p && window.padKeep) window.padKeep(p, q);
    };
  }
  window.drawOnline = drawOnline = function () {
    var V = $("onsec"), keep = V.querySelector(".chatin"), draft = keep ? keep.value : "", restore = uiKeep(V), y = window.scrollY;
    drawOnline0(V, draft); restore(); if (V.classList.contains("zslive") && window.scrollY !== y) window.scrollTo(0, y);
  };
  function drawOnline0(V, draft) {
    var chatScroll = V.querySelector(".chatlog"), atBottom = !chatScroll || chatScroll.scrollTop + chatScroll.clientHeight >= chatScroll.scrollHeight - 8;
    var live = ZLLive.box(liveListe()); // Spielbilder beim Zuschauen: bleiben beim Neuzeichnen stehen, der Platz kommt per CSS
    if (!live || live.parentNode !== V) V.innerHTML = ""; else Array.from(V.childNodes).forEach(function (n) { if (n !== live) n.remove(); }); // einzeln entfernt springt die Seite, siehe drawOnline
    if (live && live.parentNode !== V) V.appendChild(live); V.classList.toggle("zslive", !!live);
    if (!R) return lobby(V);
    if (R.connecting) {
      var c0 = card("sword", R.role === "host" ? "Raum wird erstellt …" : "Verbinde mit Raum " + fmtCode(R.code) + " …"); c0.classList.add("onwait");
      c0.appendChild(el("p", "emsg", R.servers ? "Mit " + R.servers + " Server" + (R.servers > 1 ? "n" : "") + " verbunden" + (R.role === "guest" ? ", suche den Raum …" : " …") : "Verbinde mit den Online-Servern …"));
      var r0 = row(); r0.appendChild(btn("x", "Abbrechen", "sm", function () { leave(); })); c0.appendChild(r0); V.appendChild(c0); return;
    }
    mmCheck(); roomHead(V); var startB = roomBar(V); roomWarn(V);
    var grid = el("div", "onroom"), L = el("div", "oncol"), S = el("div", "oncol onside"); grid.appendChild(L); grid.appendChild(S); V.appendChild(grid);
    var cz = el("div", "lcard onreset"); resetBox(cz); if (R.resetErr) L.appendChild(cz);
    if (R.game === "race") raceCards(L, startB); else gameCards(L);
    if (!R.resetErr && cz.children.length) L.appendChild(cz);
    S.appendChild(playersCard());

    // Chat
    var cc = card("note", "Chat"), log = el("div", "chatlog"); cc.classList.add("onchat");
    R.chat.forEach(function (x) { var p = el("div", "cmsg" + (x.sys ? " sys" : "")); if (!x.sys) { p.setAttribute("translate", "no"); p.appendChild(el("b", null, x.from + ": ")); } p.appendChild(document.createTextNode(x.text)); log.appendChild(p); });
    cc.appendChild(log); var ci = input("Nachricht …", draft, 300); ci.className = "zin chatin";
    var say = function () { var t = clean(ci.value, 300); if (!t || !R) return; ci.value = ""; if (R.role === "host") { send({ t: "chat", from: roomName(), text: t }); addChat(roomName(), t); } else toHost({ t: "chat", text: t }); };
    ci.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); say(); } });
    var r3 = row(); r3.className = "row chatrow"; r3.appendChild(ci); r3.appendChild(btn("right", "Senden", "sm", say)); cc.appendChild(r3); S.appendChild(cc);
    if (atBottom) log.scrollTop = log.scrollHeight; else log.scrollTop = chatScroll.scrollTop;
    if (R.applyNow) { R.applyNow(); R.applyNow = null; }
  }
  function meMember() { return R.members.find(function (x) { return R.role === "host" ? x.host : x.seat === R.seat; }); }
  function names(L) { return L.map(function (m) { return m.name; }).join(", "); }
  // Kleine Übersicht „Name: Wert“ nebeneinander
  function facts(L) { var d = el("div", "onfacts"); L.forEach(function (x) { var f = el("span"); f.appendChild(el("small", null, x[0])); f.appendChild(el("b", null, String(x[1]))); d.appendChild(f); }); return d; }
  // Hinweiszeile mit Symbol: ok = da, warn = fehlt, sonst neutral
  function needLine(ok, text) { var p = el("div", "need" + (ok === true ? " ok" : ok === false ? " bad" : "")); p.innerHTML = ic(ok === true ? "check" : ok === false ? "alert" : "info", "s14"); p.appendChild(el("span", null, text)); return p; }
  function thumb(k, t) { var g = k === "race" ? gByT(t) : gameOf(k), src = g && cover(g), d = el("span", "onthumb"); d.innerHTML = ic(k === "race" ? "timer" : "sword", "s18"); if (src) { var im = el("img"); im.alt = ""; im.draggable = false; im.onerror = function () { im.remove(); }; im.src = src; d.appendChild(im); } return d; }

  /* Kopf des Raums: Spiel, Verbindung, Code, Verlassen */
  function roomHead(V) {
    var h = el("div", "lcard onhead"), t = el("div", "onht"); h.appendChild(thumb(R.game, R.race && R.race.t));
    t.appendChild(el("h2", null, R.race ? "Rennen: " + raceTitle() : GAMES[R.game]));
    var s = el("p", "onnet" + (R.servers ? " ok" : ""), R.servers ? "Verbunden · " + (R.watch ? "du schaust zu" : R.role === "host" ? "du bist der Host" : "du bist Spieler " + (R.seat + 1)) : "Verbindung unterbrochen, wird neu aufgebaut …"); s.title = "Online-Server: " + R.servers + " von 3"; t.appendChild(s);
    wayLines().forEach(function (x) { var w = el("p", "onway " + x[0]); w.innerHTML = ic(x[0] === "direct" ? "check" : x[0] === "wait" ? "timer" : "route", "s14"); w.appendChild(el("span", null, x[1])); t.appendChild(w); });
    t.appendChild(el("p", "onway srv2", "Raum und Chat: über Server, die der Launcher mitbringt (" + R.servers + " von 3 verbunden)")); h.appendChild(t);
    var c = el("div", "oncode"); c.appendChild(el("small", null, "Raum-Code")); c.appendChild(el("div", "roomcode", fmtCode(R.code))); h.appendChild(c);
    var b = el("div", "onhb"); b.appendChild(btn("checks", "Code kopieren", "sm", function () { api.clip(fmtCode(R.code)); toast("Raum-Code kopiert."); }));
    b.appendChild(btn("x", R.role === "host" ? "Raum schließen" : R.watch ? "Nicht mehr zuschauen" : "Raum verlassen", "sm", function () { leave(); })); h.appendChild(b); V.appendChild(h);
  }

  /* Leiste „Was ist jetzt dran?“: ein Satz und der eine Knopf dazu. Gibt beim Host den Startknopf zurück. */
  function roomBar(V) {
    if (R.watch) return null;
    if (R.race && R.race.phase !== "setup") return null; // im Rennen zeigt die Karte Zeit und Knöpfe
    var host = R.role === "host", others = R.members.length > 1, me = meMember(), race = R.game === "race", closing = R.members.filter(resetOpen), t, s = "", ok = false, B = [], startB = null;
    if (R.started) {
      var x = runText(); t = x.t; s = x.s; ok = x.ok; if (x.b) B.push(x.b);
    } else if (host) {
      var wait = R.members.filter(function (m) { return !m.host && !m.ready; }), noSeed = race ? R.members.filter(function (m) { return !raceSeedOk(m); }) : [];
      ok = others && !closing.length && !wait.length && (race ? raceAllOk() : true);
      if (!others) { t = "Warte auf Mitspieler …"; s = "Schick den Code " + fmtCode(R.code) + " an deine Freunde. Sie geben ihn unter „Online-Räume“ ein."; }
      else if (closing.length) { t = "Das alte Spiel wird geschlossen …"; s = "Noch offen bei: " + names(closing); }
      else if (ok) { t = "Alle sind bereit"; s = race ? "Du kannst das Rennen starten." : "Du kannst starten."; }
      else if (wait.length) { t = "Warte auf: " + names(wait); s = race ? "Alle brauchen ihren Seed und müssen auf „Bereit“ drücken." : "Es fehlt noch „Bereit“."; }
      else { t = "Seed wird vorbereitet …"; s = "Noch nicht fertig bei: " + names(noSeed); }
      startB = race ? btn("timer", "Rennen starten", "go", raceGo) : btn("play", "Spiel starten", "go", startClick); startB.disabled = !ok; B.push(startB);
    } else {
      var rdy = !!(me && me.ready), rc = R.myRc, cur = race && rc && R.race && rc.c === R.race.cfg, rb = btn("check", rdy ? "Nicht mehr bereit" : "Bereit", rdy ? "" : "go", function () { toHost({ t: "ready", on: !rdy, info: myInfo() }); }); rb.dataset.k = "ready"; B.push(rb);
      if (R.resetBusy || R.resetErr) { rb.disabled = true; rb.title = "Erst wenn das alte Spiel geschlossen ist"; t = R.resetErr ? "Zurücksetzen hat nicht geklappt" : "Dein altes Spiel wird geschlossen …"; s = R.resetErr ? "Unten kannst du es nochmal versuchen." : ""; }
      else if (rdy) { ok = true; t = "Du bist bereit"; s = "Warte, bis der Host " + (race ? "das Rennen" : "das Spiel") + " startet."; }
      else if (race && !raceRcOk(rc)) { rb.disabled = true; rb.title = "Erst wenn dein Seed fertig ist"; t = cur && rc.st === "err" ? "Dein Seed konnte nicht erstellt werden" : cur && rc.st === "wait" ? "Warte auf deinen Seed …" : "Dein Seed wird erstellt …"; s = cur && rc.st === "err" ? "Den Grund siehst du unten." : "Danach kannst du auf „Bereit“ drücken."; }
      else { t = race && rc.st !== "ship" ? "Dein Seed ist fertig" : "Bist du bereit?"; s = "Drück „Bereit“, dann kann der Host starten."; }
    }
    var b = el("div", "onbar" + (ok ? " ok" : "")), d = el("div", "onbt"), ico = el("span", "onbi"); ico.innerHTML = ic(ok ? "check" : "timer", "s18"); b.appendChild(ico);
    d.appendChild(el("b", null, t)); if (s) d.appendChild(el("p", null, s)); b.appendChild(d); B.forEach(function (x) { b.appendChild(x); }); V.appendChild(b); return startB;
  }
  // Das Spiel läuft: Satz und Knopf für die Leiste
  function runText() {
    var host = R.role === "host";
    if (COOPS[R.game]) return { ok: true, t: "Der Koop läuft", s: COOPS[R.game].name + " verbindet sich von selbst.", b: btn("play", "Spiel nochmal öffnen", "", launchCoop) };
    if (R.game === "gba") {
      if (host) return { ok: true, t: "Four Swords läuft in einem eigenen Fenster", s: "Die Einladungen gehen von selbst an deine Mitspieler.", b: btn("window", "Fenster wieder öffnen", "", function () { R.members.forEach(function (m) { m.url = null; }); R.inv = {}; api.gbaOpen(gbaOpts({ players: R.players, assist: R.assist, host: true })).catch(function (e) { toast(errText(e)); }); }) };
      return R.invite ? { ok: true, t: "Du bist verbunden", s: "Das Four-Swords-Fenster ist offen.", b: btn("window", "Fenster wieder öffnen", "", function () { api.gbaOpen(gbaOpts({ url: R.invite, turn: R.turn })); }) } : { t: "Warte auf die Einladung vom Host …", s: "Das Four-Swords-Fenster öffnet sich dann von selbst." };
    }
    var tf = R.game === "tfh", on = host ? R.tun && R.tun.emu : R.hostEmu;
    return { ok: !!on, t: host ? (on ? (tf ? "Dein Azahar-Raum ist offen" : "Dolphin hostet") : (tf ? "Erstelle jetzt deinen Raum in Azahar" : "Starte jetzt NetPlay in Dolphin")) : (on ? "Der Host ist bereit" : "Warte auf den Host …"), s: on ? (host ? "Deine Mitspieler können jetzt verbinden." : "Verbinde dich jetzt in " + (tf ? "Azahar" : "Dolphin") + ".") : host ? "Die Schritte stehen unten." : "", b: btn("play", tf ? "Azahar nochmal öffnen" : "Dolphin nochmal öffnen", "", function () { launchTun(true); }) };
  }

  /* Alles, was stören kann, an einer Stelle: fehlende Spieldatei, kein Relais-Server, alte Launcher-Version */
  function roomWarn(V) {
    var W = [], host = R.role === "host", mi = myInfo(), C = COOPS[R.game], relay = false;
    if (R.game === "gba" && host && !mi.gba) W.push("Keine Four-Swords-Datei (.gba) gefunden. Leg sie in den Einsortier-Ordner.");
    if (R.game === "dolphin" && !mi.fsa) W.push("Keine Spieldatei von Four Swords Adventures gefunden. Leg sie in den Einsortier-Ordner.");
    if (R.game === "tfh" && !mi.tfh) W.push("Keine Spieldatei von Tri Force Heroes gefunden. Leg sie in den Einsortier-Ordner.");
    if (R.game === "tfh" && host && !R.started && R.players === 3 && R.members.length === 2) W.push("Tri Force Heroes braucht für die Abenteuer genau 3 Spieler. Zu zweit geht nur das Kolosseum.");
    if (C && D.cfg.custom[coopG(R.game).t]) W.push("Für " + coopG(R.game).t + " ist ein eigenes Programm eingestellt. Koop geht nur mit " + C.name + ".");
    if (R.coopOpt && R.coopOpt.masks && MMC.ok === false) W.push("Majora-Masken: " + MMC.why + " Leg die amerikanische Fassung für das Nintendo 64 in den Einsortier-Ordner. Ohne sie spielst du normal mit, aber ohne die Masken.");
    if (lvMismatch()) { var me0 = meMember(), mine = me0 && lvText(me0);
      W.push(mine ? "Dein Launcher ist nicht auf dem neuesten Stand (du: " + showVer(api.version || "?") + ", neueste im Raum: " + showVer(newestLv()) + "). Bitte update, sonst kann das Online-Spiel Fehler machen." : "Nicht alle haben dieselbe Launcher-Version. Alle sollten auf der neuesten Version (" + showVer(newestLv()) + ") sein, sonst kann das Online-Spiel Fehler machen."); }
    if (host && ABOUT[R.game].relay && !myTurn()) { relay = true; W.push("Kein Relais-Server eingetragen. Klappt die direkte Verbindung zwischen euch nicht (bisher so), kommt ohne ihn kein Spiel zustande."); }
    if (!W.length) return;
    var b = el("div", "onwarn"); W.forEach(function (t) { b.appendChild(needLine(false, t)); });
    if (relay) { var d = el("details", "oldway"); d.appendChild(el("summary", null, "Relais-Server jetzt eintragen")); relayForm(d); b.appendChild(d); }
    V.appendChild(b);
  }

  function playersCard() {
    bilder();
    var cp = card("crown", "Spieler"), n = el("span", "oncnt", R.members.length + " / " + R.players), ul = el("div", "plist"), free = 0; cp.querySelector("h3").appendChild(n);
    function empty(tx, s) { var li = el("div", "pl empty"); if (s !== undefined) li.appendChild(el("span", "pseat p" + (s + 1), "P" + (s + 1))); li.appendChild(el("span", "pname", tx)); ul.appendChild(li); }
    for (var s = 0; s < R.players; s++) {
      var m = R.members.find(function (x) { return x.seat === s; });
      if (!m) { if (R.players > 4) free++; else empty("Freier Platz", s); continue; }
      var li = el("div", "pl"); li.appendChild(el("span", "pseat p" + (s + 1), "P" + (s + 1))); li.appendChild(__profil.avatar(m.name, m.info && m.info.pb, "kl"));
      var pn = el("span", "pname", m.name); if (m.host) pn.appendChild(el("i", "tagx", "Host")); if (m === meMember()) pn.appendChild(el("i", "tagx me", "du"));
      var it = infoText(m); if (it) pn.appendChild(el("small", (R.game === "race" || R.game === "coop") && !/Fehler|passt nicht|^keine|falsche|bitte|andere Randomizer/.test(it) ? "pwarn pinfo" + (/passt zusammen/.test(it) ? " pgood" : "") : "pwarn", it));
      li.appendChild(pn);
      if (!R.started && !(R.race && R.race.phase === "done")) { var rd = el("span", "pready" + (m.ready ? " ok" : "")); rd.innerHTML = m.ready ? ic("check", "s14") : ""; rd.appendChild(document.createTextNode(m.ready ? "Bereit" : "Wartet")); li.appendChild(rd); }
      ul.appendChild(li);
    }
    if (free) empty(free === 1 ? "Noch 1 freier Platz" : "Noch " + free + " freie Plätze");
    cp.appendChild(ul); if (R.zu && R.zu.length) cp.appendChild(el("p", "emsg", "Zuschauer: " + names(R.zu))); return cp;
  }

  /* Karten in der linken Spalte: vor dem Start Einstellungen und was man wissen muss, danach die nächsten Schritte */
  function list(L, tag) { var ol = el(tag || "ol"); L.forEach(function (t) { ol.appendChild(el("li", null, t)); }); return ol; }
  function gameCards(L) {
    var host = R.role === "host", co = COOPS[R.game];
    function setCard() { if (!R.coopOpt) return; var c = card("settings", "Einstellungen für alle"); coopSettings(c); L.appendChild(c); }
    if (!R.started) {
      setCard();
      var c1 = card("info", "Gut zu wissen"); c1.appendChild(list(ABOUT[R.game].room(host), "ul")); L.appendChild(c1);
      if (R.game === "gba" && host) c1.appendChild(assistBox(R.assist, function (on) { R.assist = st.roomAssist = on; save(); sync(); }));
      return;
    }
    var c = card("route", "So geht’s weiter"); L.appendChild(c);
    if (co) {
      c.appendChild(list((coopRando() ? ["Warte im Spiel, bis der Seed fertig ist (Musik und Fanfare, meist wenige Sekunden).", "Beim ersten Mal: leere Datei wählen, dann „Start Randomizer“ und einen Namen eingeben. Die Einstellungen dort nicht ändern."] : ["Beim ersten Mal legt jeder im Spielmenü eine neue Datei an."]).concat(["Beim Weiterspielen lädt zuerst der Spieler mit dem meisten Fortschritt seine Datei, danach die anderen.", "Fehlt dir etwas? Im Spiel " + co.menu + " → Network → Anchor → „Request Team State“. Dort steht auch, ob die Verbindung steht."]).concat(R.coopOpt && R.coopOpt.masks ? ["Majora-Masken kaufst du als Kind beim Maskenhändler auf dem Marktplatz. Er macht auf, sobald du der Wache in Kakariko Zeldas Brief gezeigt hast. Geh im Regal über die letzte Maske hinaus.", "Deine Masken findest du im Pausenmenü bei den Gegenständen mit L. Leg sie dort auf einen C-Knopf."] : [])));
      return setCard();
    }
    if (R.game === "gba") { c.appendChild(el("p", null, host ? "Bekommt ein Mitspieler kein Bild? „Fenster wieder öffnen“ startet die Sitzung neu und verschickt neue Einladungen." : "Du siehst dein Bild im Four-Swords-Fenster und steuerst dort deinen Link. Fenster zu? Oben öffnest du es wieder.")); return; }
    // Four Swords Adventures (Dolphin) und Tri Force Heroes (Azahar) über den Tunnel
    var tf = R.game === "tfh", hostEmu = R.hostEmu;
    c.appendChild(list(host ? (tf ? ["Azahar hat Tri Force Heroes gestartet. Oben im Menü: Mehrspieler → Raum erstellen.", "Im Fenster nichts ändern (Name, Port und „Nicht-gelistet“ sind eingetragen), dann „Raum hosten“.", "Im Spiel: alle gehen bis zur Plaza in die Burg, dann Mehrspieler → Lokales Spiel.", "Jeder braucht in Azahar einen eigenen Namen. Der Launcher setzt ihn automatisch auf deinen Raum-Namen."]
      : ["In Dolphin: Extras → NetPlay starten → Reiter „Host“ → Four Swords Adventures auswählen → Host. (Direkte Verbindung und Port sind schon eingestellt.)", "Warte, bis alle im NetPlay-Fenster sind. Dann „Controller-Ports zuweisen“ → für jeden Spieler einen GBA-Port wählen → Start.", "Ruckelt es? Im NetPlay-Fenster den Puffer (Buffer) etwas erhöhen. Faustregel: Ping geteilt durch 8, mindestens 4."])
      : (tf ? ["Azahar hat Tri Force Heroes gestartet.", hostEmu ? "Der Host-Raum ist offen: Mehrspieler → Direkt verbinden → Verbinden. (Adresse 127.0.0.1 und Port sind dein Tunnel, nicht ändern.)" : "Warte, bis der Host seinen Raum erstellt hat. Dann: Mehrspieler → Direkt verbinden → Verbinden.", "Im Spiel: zur Plaza in die Burg, dann Mehrspieler → Lokales Spiel."]
      : [hostEmu ? "Der Host hostet: In Dolphin Extras → NetPlay starten → Reiter „Verbinden“ → Verbinden. (Adresse 127.0.0.1 und Port sind dein Tunnel, nicht ändern.)" : "Warte, bis der Host in Dolphin hostet. Dann: Extras → NetPlay starten → Reiter „Verbinden“ → Verbinden.", "Der Host weist die Controller zu und startet das Spiel."])));
    var ct = card("chart", "Verbindung"); tunCard(ct); L.appendChild(ct);
    if (!tf) { // alte Methode als Notlösung (Traversal-Server von Dolphin, Host-Code)
      var det = el("details", "oldway"); det.appendChild(el("summary", null, "Notlösung: alte Methode mit Host-Code (Traversal-Server)"));
      det.appendChild(el("p", "emsg", "Nur falls der Tunnel bei euch gar nicht klappt. Dann braucht Dolphin selbst eine direkte Verbindung, das ging bei euch bisher nicht."));
      if (host) {
        var di = input("Host-Code von Hand eintragen", "", 40), r6 = row(); r6.className = "row chatrow"; r6.appendChild(di);
        r6.appendChild(btn("right", "An alle senden", "sm", function () { var code = clean(di.value, 40); if (!code) return; di.value = ""; R.dolphinCode = code; send({ t: "dolphin", code: code }); sync(); toast("Host-Code verschickt."); }));
        det.appendChild(r6); var r7 = row(); r7.appendChild(btn("play", "Dolphin mit Traversal-Server öffnen", "sm", function () { openDolphin(""); watchClip(); })); det.appendChild(r7);
      } else if (R.dolphinCode) { det.appendChild(el("p", null, "Host-Code: " + R.dolphinCode)); var r8 = row(); r8.appendChild(btn("play", "Dolphin mit Host-Code öffnen", "sm", function () { R.openedFor = null; guestDolphin(); })); det.appendChild(r8); }
      ct.appendChild(det);
    }
  }
  function assistBox(on, fn) { var lab = el("label", "chk"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!on; cb.dataset.k = "assist"; cb.onchange = function () { fn(cb.checked); }; lab.appendChild(cb); lab.appendChild(document.createTextNode(" Four-Swords-Verbindungshilfe (nur wenn das Spiel beim Verbinden hängt)")); return lab; }

  /* ---------- Startseite der Online-Räume ----------
     Ein neues Online-Spiel braucht einen Eintrag in GAMES, MENU und ABOUT.
     ABOUT: t/s = Kachel, d = Beschreibung, relay = braucht vielleicht den Relais-Server, file = eigene Spieldatei da?, need = wer braucht was, room = Hinweise im Raum */
  var MENU = [
    { h: "Koop-Abenteuer", n: "Ein ganzes Zelda zusammen durchspielen, jeder auf seinem PC", k: ["coop", "coopmm"] },
    { h: "Mehrspieler-Zeldas", n: "Die Spiele, die von Anfang an für mehrere Links gemacht sind", k: ["gba", "dolphin", "tfh"] },
    { h: "Gegeneinander", n: "Gleicher Seed, gleicher Start: Wer ist zuerst im Ziel?", k: ["race"] }];
  function n64File(k) { var key = coopG(k).t + "#0"; return !!D.cfg.files[key] && !gone(key); }
  function coopNotes(k) { var C = COOPS[k]; return ["Jeder spielt auf seinem PC in derselben Welt: Ihr seht euch gegenseitig, Gegenstände und Fortschritt werden geteilt. " + C.extra, "Alle brauchen dieselbe Launcher-Version und eine eigene N64-Spieldatei von " + C.rom + ".", "Der Koop ist ein eigenes Programm im Launcher mit eigenen Spielständen (Ordner „Koop“). Dein normales Spiel bleibt unverändert.", "Die Verbindung läuft über den Anchor-Server der Entwickler (anchor.hm64.org). Dein Raum-Name ist dort für die Mitspieler sichtbar."]; }
  var ABOUT = {
    coop: { t: "Ocarina of Time", s: "Ganz Hyrule gemeinsam erkunden", d: "Ihr spielt in derselben Welt und teilt Gegenstände und Fortschritt. Friendly Fire, gemeinsamer Tod, Majora-Masken und Randomizer schaltest du danach im Raum ein.", need: "Jeder braucht eine eigene N64-Spieldatei", file: function () { return n64File("coop"); }, room: function () { return coopNotes("coop"); } },
    coopmm: { t: "Majora’s Mask", s: "Termina gemeinsam retten", tag: "Beta", d: "Ihr spielt in derselben Welt und teilt Gegenstände und Fortschritt. Dieser Koop ist noch eine Beta.", need: "Jeder braucht eine eigene N64-Spieldatei (USA)", file: function () { return n64File("coopmm"); }, room: function () { return coopNotes("coopmm"); } },
    gba: { t: "Four Swords", sys: "GBA", s: "Der Klassiker mit bis zu 4 Links", d: "Läuft bei dir in einem eigenen Fenster, deine Freunde bekommen ihr Bild geschickt und steuern ihren Link.", relay: true, need: "Nur du als Host brauchst die Spieldatei (.gba)", file: function () { return myInfo().gba; },
      room: function (host) { return host ? ["Nur du brauchst die Four-Swords-Datei (.gba). Deine Freunde sehen ihr Bild und steuern ihren Link.", "Beim Start lädt der Launcher das Spiel selbst und schickt jedem Mitspieler seine Einladung.", "Du hast online einen eigenen Spielstand, getrennt von deinem normalen. Beim ersten Mal ist er eine Kopie davon."] : ["Du brauchst keine Spieldatei.", "Das Four-Swords-Fenster öffnet sich beim Start von selbst. Du bekommst Bild und Ton und steuerst deinen Link."]; } },
    dolphin: { t: "Four Swords Adventures", sys: "GameCube", s: "Das große Abenteuer für 2 bis 4 Links", d: "Läuft bei jedem in Dolphin. Die Verbindung baut der Launcher auf, niemand muss im Router etwas freigeben.", relay: true, need: "Jeder braucht die Spieldatei in derselben Version", file: function () { return !!myInfo().fsa; },
      room: function () { return ["Alle brauchen dieselbe Version von Four Swords Adventures.", "Dolphin öffnet sich beim Start bei allen von selbst. Fehlt es, installiert es der Launcher.", "Die Verbindung läuft über den Launcher. Keine Portfreigabe und kein Host-Code nötig."]; } },
    tfh: { t: "Tri Force Heroes", sys: "3DS", s: "Drei Helden, ein Totem", d: "Läuft bei jedem in Azahar. Für die Abenteuer braucht ihr genau 3 Spieler, zu zweit geht nur das Kolosseum.", relay: true, need: "Jeder braucht die Spieldatei in derselben Version", file: function () { return !!myInfo().tfh; },
      room: function () { return ["Alle brauchen ihre eigene Spieldatei von Tri Force Heroes in derselben Version.", "Azahar öffnet sich beim Start bei allen von selbst. Fehlt es, installiert es der Launcher.", "Online hat jeder einen eigenen Spielstand, getrennt vom normalen. Beim ersten Mal ist er eine Kopie davon.", "Die Verbindung läuft über den Launcher. Keine Portfreigabe nötig."]; } },
    race: { t: "Randomizer-Rennen", s: "Jeder für sich, alle mit demselben Seed", d: "Alle bekommen denselben Seed mit deinen Randomizer-Einstellungen. Gemeinsamer Countdown, Rangliste und Zeitmessung macht der Launcher.", need: "Jeder braucht die passende Spieldatei" }
  };
  var TAB = "play", TABS = [["play", "play", "Spielen"], ["tag", "cal", "Seed des Tages"], ["saves", "hdd", "Online-Spielstände"], ["relay", "route", "Relais-Server"], ["help", "info", "Hilfe"]];
  function lobby(V) {
    var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Online-Räume")); tl.appendChild(el("p", null, "Mit Freunden über das Internet spielen.")); top.appendChild(tl);
    var tb = el("div", "seg ontabs"); tb.setAttribute("role", "tablist");
    TABS.forEach(function (x) { var b = btn(x[1], x[2], "sm" + (TAB === x[0] ? " on" : ""), function () { TAB = x[0]; redraw(); }); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(TAB === x[0])); b.dataset.k = "tab-" + x[0]; tb.appendChild(b); });
    top.appendChild(tb); V.appendChild(top);
    if (TAB === "saves") { var g1 = el("div", "onone"); savesCard(g1); V.appendChild(g1); return; }
    if (TAB === "relay") { var g2 = el("div", "onone"), cr = card("route", "Relais-Server"); relayForm(cr); g2.appendChild(cr); V.appendChild(g2); return; }
    if (TAB === "help") return lobbyHelp(V);
    if (TAB === "tag") return ZLTages.zeichnen(V);

    // Profil (Name und Bild aus den Einstellungen) und Beitreten: das Häufigste zuerst
    var q = el("div", "onquick"), cn = card("crown", "Du spielst als"), ich = el("div", "onich"), pk = btn("pen", st.name ? "Ändern" : "Name einstellen", "sm" + (st.name ? "" : " go"), __profil.oeffnen);
    pk.dataset.k = "profil"; ich.appendChild(__profil.avatar(myName(), __profil.bild())); ich.appendChild(el("b", null, myName())); ich.appendChild(pk); cn.appendChild(ich); q.appendChild(cn);
    var cj = card("right", "Raum beitreten"), ji = input("Raum-Code, z. B. ABC-234", "", 9), jr = row(); jr.className = "row chatrow"; ji.classList.add("codein");
    ji.addEventListener("keydown", function (e) { if (e.key === "Enter") join(ji.value); }); jr.appendChild(ji); jr.appendChild(btn("right", "Beitreten", "go", function () { join(ji.value); })); var zb = btn("play", "Zuschauen", "", function () { join(ji.value, true); }); zb.title = "Bei einem Rennen nur zuschauen, ohne Spieldatei"; jr.appendChild(zb); cj.appendChild(jr); q.appendChild(cj); V.appendChild(q);

    // Neuer Raum: links das Spiel wählen, rechts einstellen und erstellen
    var sel = ABOUT[st.roomGame] ? st.roomGame : "gba"; V.appendChild(el("h2", "onh", "Neuen Raum erstellen"));
    var two = el("div", "onmake"), left = el("div", "ongames"); left.setAttribute("role", "radiogroup"); left.setAttribute("aria-label", "Was wollt ihr spielen?");
    if (sel === "race" && (!RGI || !RG)) loadRaceMeta();
    MENU.forEach(function (S) {
      var h = el("h3", "lib-h", S.h); h.appendChild(el("small", null, S.n)); left.appendChild(h); var g = el("div", "ontiles"); left.appendChild(g);
      S.k.forEach(function (k) {
        var A = ABOUT[k], b = el("button", "ontile" + (k === sel ? " on" : "")), tx = el("span", "ontx"), ft = el("span", "onft"), max = maxPlayers(k); b.type = "button"; b.dataset.k = "game-" + k; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(k === sel));
        b.appendChild(thumb(k, (racePick() || {}).t || st.raceGame || "Ocarina of Time")); var tt = el("b", null, A.t); if (A.tag) tt.appendChild(el("i", "tagx", A.tag)); tx.appendChild(tt); tx.appendChild(el("span", null, A.s));
        ft.appendChild(el("span", null, (A.sys ? A.sys + " · " : "") + "2–" + max + " Spieler")); if (A.file) { var has = A.file(), f = el("span", has ? "ok" : "bad"); f.innerHTML = has ? ic("check", "s12") : ""; f.appendChild(document.createTextNode(has ? "Spieldatei da" : "Spieldatei fehlt")); ft.appendChild(f); }
        tx.appendChild(ft); b.appendChild(tx); b.onclick = function () { st.roomGame = k; save(); redraw(); var p = document.querySelector(".onpick"); if (p) p.scrollIntoView({ block: "nearest" }); }; g.appendChild(b); // im schmalen Fenster steht die Karte unter den Spielen
      });
    });
    two.appendChild(left); two.appendChild(makeCard(sel)); V.appendChild(two);
  }
  function racePick() { var L = raceGames(), f = function (t) { return L.find(function (g) { return g.t === t; }); }; return f(st.raceGame) || f("Ocarina of Time") || L[0]; } // vorausgewähltes Spiel für ein Rennen
  // Rechte Seite: das gewählte Spiel, was man dafür braucht, Spielerzahl und der Knopf
  function makeCard(sel) {
    var A = ABOUT[sel], c = card(sel === "race" ? "timer" : "sword", GAMES[sel]), pl = Math.max(2, Math.min(maxPlayers(sel), (st.roomPlayers || 4) | 0)), rsel = null; c.classList.add("onpick");
    c.appendChild(el("p", null, A.d));
    if (sel === "race") {
      var g0 = racePick();
      if (!g0) c.appendChild(el("p", "emsg", "Lade die Randomizer …"));
      else { var n = g0.slots ? g0.slots.length : 1, sl = g0.t === st.raceGame ? st.raceSlot | 0 : 0; rsel = { t: g0.t, slot: sl < n ? sl : 0 };
        c.appendChild(el("div", "onlbl", "Spiel")); c.appendChild(raceSelect(rsel.t + "#" + rsel.slot, redraw));
        c.appendChild(el("div", "onlbl", "Wie viele Rennen?")); c.appendChild(cupWahl(st.cupN > 1 ? st.cupN : 1, 1, function (n) { st.cupN = n; save(); redraw(); })); if (st.cupN > 1) rsel.cup = ZLTurnier.neu(st.cupN, st.cupPts); }
    }
    c.appendChild(el("div", "onlbl", "Wie viele Spieler?"));
    if (maxPlayers(sel) > 4) { // 2 bis 10 Spieler als Auswahlliste (so viele Knöpfe passen nicht in eine Reihe)
      var pw = el("span", "selw sm racesel"), ps = el("select"); pw.innerHTML = ic("crown"); ps.setAttribute("aria-label", "Anzahl Spieler");
      for (var n0 = 2; n0 <= MAXP; n0++) { var op0 = el("option", null, "Bis zu " + n0 + " Spieler"); op0.value = n0; ps.appendChild(op0); }
      ps.value = String(pl); ps.onchange = function () { st.roomPlayers = Number(ps.value) || 2; save(); redraw(); }; pw.appendChild(ps); c.appendChild(pw);
    } else { var pr = el("div", "seg onnum"); for (var n1 = 2; n1 <= maxPlayers(sel); n1++) (function (n) { var b = el("button", "segb" + (n === pl ? " on" : ""), String(n)); b.type = "button"; b.setAttribute("aria-label", n + " Spieler"); b.setAttribute("aria-pressed", String(n === pl)); b.onclick = function () { st.roomPlayers = n; save(); redraw(); }; pr.appendChild(b); })(n1); c.appendChild(pr); }
    c.appendChild(el("div", "onlbl", "Das braucht ihr"));
    var has = A.file ? A.file() : null; c.appendChild(needLine(has === null ? undefined : has, A.need + (has === true ? ". Deine ist da." : has === false ? ". Deine fehlt noch, leg sie in den Einsortier-Ordner." : ".")));
    if (sel === "race" && rsel) { var G0 = RG && RG[rsel.t]; if (G0) c.appendChild(needLine(undefined, G0.auto ? "Das Ziel erkennt der Launcher selbst." : "Hier gibt es noch keine automatische Ziel-Erkennung, jeder drückt am Ende „Ziel erreicht“.")); }
    if (A.relay) { c.appendChild(needLine(!!myTurn(), myTurn() ? "Relais-Server ist eingetragen." : "Du hast noch keinen Relais-Server. Ohne ihn klappt die Verbindung bei manchen Routern nicht."));
      if (!myTurn()) { var rr = row(); rr.appendChild(btn("route", "Relais-Server eintragen", "sm", function () { TAB = "relay"; redraw(); })); c.appendChild(rr); } }
    c.appendChild(needLine(undefined, "Alle brauchen dieselbe Launcher-Version (du hast " + showVer(api.version || "?") + ")."));
    if (sel === "gba") c.appendChild(assistBox(st.roomAssist, function (on) { st.roomAssist = on; save(); }));
    var go = btn("plus", "Raum erstellen", "go onbig", function () { if (sel === "race" && !rsel) return toast("Erst ein Spiel wählen."); if (sel !== "race") return create(sel, pl, sel === "gba" && !!st.roomAssist, rsel); loadRaceMeta(true).then(function () { if (!R) create(sel, pl, false, rsel); }); }); go.disabled = sel === "race" && !rsel; c.appendChild(go);
    var alt = sel === "race" && rsel && cupAlt(); if (alt) { c.appendChild(needLine(undefined, "Angefangenes Turnier: " + alt.cup.rounds.length + " von " + alt.cup.n + " Rennen, mit " + alt.cup.names.join(", ") + ".")); c.appendChild(btn("trophy", "Turnier fortsetzen", "onbig", function () { loadRaceMeta(true).then(function () { var ok = raceGames().some(function (g) { return g.t === alt.t; }); if (!R) create("race", pl, false, { t: ok ? alt.t : rsel.t, slot: ok ? alt.slot | 0 : rsel.slot, cup: alt.cup }); }); })); }
    return c;
  }
  // Relais-Server eintragen und testen (eigene Seite und im Raum, wenn noch keiner da ist)
  function relayForm(ct) {
    var tt = (D && D.cfg && D.cfg.turn) || {}, on = !!(tt.urls && tt.urls.length); ct.appendChild(needLine(on, on ? "Aktiv: " + tt.urls.join(", ") : "Noch kein eigener Relais-Server gespeichert."));
    ct.appendChild(el("p", null, "Manche Router erlauben keine direkte Verbindung. Dann laufen Four Swords, Four Swords Adventures und Tri Force Heroes über einen Relais-Server. Nur der Host trägt ihn ein, der Launcher gibt ihn an die Mitspieler weiter. Koop und Rennen brauchen keinen."));
    ct.appendChild(el("p", "emsg", "Kostenlos bei expressturn.com: Konto anlegen, im Dashboard stehen Adresse, Benutzername und Passwort."));
    var tu = input("Adresse, z. B. free.expressturn.com:3478", (tt.urls || []).join(" "), 300), tn = input("Benutzername", tt.username || "", 200), tp = input("Passwort", tt.credential || "", 200), f = el("div", "onform"); tp.type = "password";
    [tu, tn, tp].forEach(function (x) { f.appendChild(x); }); ct.appendChild(f);
    var rt = row(); rt.appendChild(btn("check", "Speichern", "sm go", function () { api.turnSet(tu.value.trim() ? { urls: tu.value, username: tn.value, credential: tp.value } : null).then(function (t) { if (D && D.cfg) D.cfg.turn = t; if (t || !tu.value.trim()) [tu, tn, tp].forEach(function (x) { x.dataset.v0 = x.value; }); toast(t ? "Relais-Server gespeichert." : (tu.value.trim() ? "Diese Adresse versteht der Launcher nicht. Beispiel: free.expressturn.com:3478" : "Eigener Relais-Server entfernt.")); redraw(); }); }));
    rt.appendChild(btn("refresh", "Testen", "sm", function () { var t = tu.value.trim() ? { urls: tu.value, username: tn.value, credential: tp.value } : null; if (!t) return toast("Erst Adresse, Benutzername und Passwort eintragen.");
      api.turnSet(t).then(function (sv) { if (D && D.cfg) D.cfg.turn = sv; if (!sv) { st.turnTest = "Diese Adresse versteht der Launcher nicht. Beispiel: free.expressturn.com:3478"; return redraw(); } st.turnTest = "Teste …"; redraw();
        testTurn(sv).then(function (r) { st.turnTest = r; LG("Relais-Test: " + r); redraw(); }); }); }));
    ct.appendChild(rt);
    if (st.turnTest) ct.appendChild(el("p", /^Funktioniert/.test(st.turnTest) ? "emsg okmsg" : "emsg warn", st.turnTest));
  }
  function lobbyHelp(V) {
    var g = el("div", "lgrid"); V.appendChild(g);
    var c0 = card("info", "So funktioniert’s"); c0.appendChild(list(["Einer erstellt den Raum und ist der Host. Er wählt das Spiel und die Einstellungen.", "Er schickt den Raum-Code an die anderen, die geben ihn unter „Raum beitreten“ ein.", "Alle drücken auf „Bereit“, dann startet der Host. Das Spiel öffnet sich bei allen von selbst.", "Der Raum läuft verschlüsselt über mehrere Online-Server, eine Portfreigabe ist nicht nötig.", "Unter „Freunde“ siehst du, wer online ist und was er spielt. In offene Räume deiner Freunde kommst du dort ohne Code."])); g.appendChild(c0);
    MENU.forEach(function (S) { S.k.forEach(function (k) { var A = ABOUT[k], c = card(k === "race" ? "timer" : "sword", GAMES[k]); c.appendChild(el("p", null, A.d)); c.appendChild(el("p", "emsg", "2 bis " + maxPlayers(k) + " Spieler. " + A.need + ".")); g.appendChild(c); }); });
  }
  /* ----- Startseite: Räume, in denen man im letzten Tag war. Ein Verzeichnis aller Räume gibt es nicht, der Code bleibt unter den Mitspielern. ----- */
  var TAG = 864e5;
  function gemerkt() { return (Array.isArray(st.rooms) ? st.rooms : []).filter(function (x) { return x && /^[A-Z0-9]{6}$/.test(x.c) && Date.now() - x.at < TAG; }); }
  function merken(code) { st.rooms = [{ c: code, at: Date.now() }].concat(gemerkt().filter(function (x) { return x.c !== code; })).slice(0, 4); save(); }
  function kurz(s) { return { game: GAMES[s.game] ? s.game : "", players: Number(s.players) || 0, n: (s.members || []).length, started: !!s.started, host: clean(((s.members || []).find(function (m) { return m && m.host; }) || {}).name, 24) }; }
  // Nur zuhören: Ein offener Raum meldet sich alle paar Sekunden von selbst
  function lausche(code) {
    return new Promise(function (ok) {
      var ch = null, done = false, to = setTimeout(function () { fin(null); }, 11000);
      function fin(v) { if (done) return; done = true; clearTimeout(to); if (ch) ch.close(); ok(v); }
      ZLRelay.open(code, function (m) { if (m && m.t === "closed") fin(null); else if (m && m.t === "state" && m.state && GAMES[m.state.game]) fin(Object.assign({ code: code }, kurz(m.state))); }, function () {}).then(function (c) { if (done) c.close(); else ch = c; }, function () { fin(null); });
    });
  }
  function offene() { return Promise.all(gemerkt().filter(function (x) { return !R || x.c !== R.code; }).map(function (x) { return lausche(x.c); })).then(function (L) { return L.filter(Boolean); }); }
  function meiner() { return R && !R.connecting ? Object.assign({ code: R.code, mine: true }, kurz(R)) : null; }
  window.__room = { profil: profil, tab: function (k) { TAB = k; }, istTab: function (k) { return !R && TAB === k; }, name: myName, offene: offene, meiner: meiner, spiel: function (k) { return GAMES[k] || ""; }, fmt: fmtCode, create: create, resetAll: resetAll, coopSet: coopSet, join: join, watch: function (c) { join(c, true); }, raceEmu: raceEmu, imRennen: function () { return !!(R && R.race && !R.watch && (R.race.phase === "count" || R.race.phase === "run") && !myRes()); }, zeit: fmtMs, leave: leave, now: function () { return R; }, raceMeta: function () { return loadRaceMeta(true); }, chat: function (t) { if (!R) return; if (R.role === "host") { send({ t: "chat", from: roomName(), text: t }); addChat(roomName(), t); } else toHost({ t: "chat", text: t }); }, ready: function (on) { toHost({ t: "ready", on: on, info: myInfo() }); }, dolphin: function (c) { R.dolphinCode = c; send({ t: "dolphin", code: c }); sync(); } };
  api.onGbaClosed(function () { if (R) addChat("", "Four-Swords-Fenster geschlossen.", true); });
  window.addEventListener("beforeunload", function () { leave(true); });
})();
