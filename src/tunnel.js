// UDP-Tunnel für Dolphin-Netplay (Four Swords Adventures) und Azahar-Räume (Tri Force Heroes).
// Läuft in einem unsichtbaren Fenster mit Node-Zugriff (dgram). Beide Emulatoren sprechen untereinander UDP (ENet).
// Ohne Tunnel müsste der Host einen Port im Router freigeben, und bei Kai und seinen Freunden klappt der direkte Weg
// nicht (strenge Router). Mit Tunnel:
//   Gast-Emulator -> 127.0.0.1:<Port beim Gast> -> WebRTC -> Launcher des Hosts -> 127.0.0.1:<Port des Host-Emulators>
// und genauso zurück.
// Seit 1.04 endet ENet in jedem Launcher (enetproxy.js): der Launcher bestätigt seinem Emulator alles sofort selbst, und die
// Pakete laufen zwischen den Launchern über einen eigenen zuverlässigen Datenstrom. Bricht die Leitung weg, merkt kein Emulator
// etwas, niemand fliegt raus; die Pakete warten und kommen nach dem Wiederverbinden in der richtigen Reihenfolge an.
// Erst wenn die Leitung länger als 3 Minuten weg ist, wird die Spiel-Verbindung sauber getrennt.
//
// Gegen Aussetzer:
//  - Zwei Wege gleichzeitig: der beste Weg (meist direkt) und, wenn der Host einen Relais-Server hat, ein zweiter Weg nur
//    über den Relais-Server. Jedes Paket geht über beide, das zuerst ankommende zählt. Hakt ein Weg, läuft der andere weiter.
//  - Paketnummern: doppelt angekommene Pakete fallen weg, jede Seite misst ihren Verlust. Ab 2 % Verlust wird zusätzlich
//    jedes Paket kurz versetzt ein zweites Mal geschickt (ENet muss dann kaum noch neu senden).
//  - Ein Weg, auf dem 2 s lang nichts ankommt, wird neu aufgebaut; der alte bleibt offen, bis der neue steht.
"use strict";
const { ipcRenderer } = require("electron");
const dgram = require("dgram");
const EP = require("./enetproxy.js");
let GIVE_UP = 180000; const MAX_WAIT_B = 32 * 1024 * 1024; // so lange / so viel wird bei einem Ausfall höchstens gewartet
const C = ipcRenderer.sendSync("tun-conf") || {};
if (Number(C.giveUpMs) > 0) GIVE_UP = Number(C.giveUpMs); // nur eigene Tests
const LOG = t => { try { ipcRenderer.send("olog", "Tunnel", String(t)); } catch (e) {} };
const STATUS = o => { try { ipcRenderer.send("tun-status", o); } catch (e) {} };
const isHost = C.role === "host";
const ICE = Array.isArray(C.ice) ? C.ice : [];
const HAS_TURN = ICE.some(x => [].concat(x.urls || []).some(u => /^turns?:/i.test(String(u))));
const TEST = { drop: 0, delay: 0, freeze: false, freezePath: null }; // nur eigene Tests
const STATS = { up: 0, down: 0, upB: 0, downB: 0, dropFull: 0, dups: 0, saved: 0 };
window.__tun = { TEST, stats: () => STATS, conns: () => isHost ? Array.from(SEATS.values()).reduce((n, S) => n + S.conns.size, 0) : G.peers.size };

window.__zlRelays = C.relays || null;
const RELAY = window.ZLRelay || null; // relay.js wird von tunnel.html vorher geladen
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => ("0" + b.toString(16)).slice(-2)).join("");
const ME = rid(), SESS = rid();
const sid = x => parseInt(String(x || "").slice(0, 8), 16) >>> 0; // Kennung des Datenstroms aus der Sitzung
const canSendOn = ways => () => ways().some(w => w.udp && w.udp.readyState === "open" && !frozen(w.path) && w.udp.bufferedAmount < 128 * 1024);
const secs = ms => Math.round(ms / 100) / 10;
const PATHNAME = { main: "Hauptweg", relay: "Reserveweg über Relais" };
const SILENT = 2000; // so lange darf ein Weg still sein, dann wird er neu aufgebaut
function waitIce(pc, ms) {
  return new Promise(res => { if (pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, ms);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); });
}
// Welchen Weg nimmt die Verbindung wirklich? r = direct/relay, srv = Adresse des Relais-Servers. Auch wenn nur die Gegenseite über
// ihren Relais-Platz geht (far), läuft alles über einen Relais-Server; dessen Adresse kennt dann nur sie.
async function wayOf(pc) {
  try {
    const st = await pc.getStats(), by = {}; let pair = null, sel = null;
    st.forEach(r => { by[r.id] = r; if (r.type === "transport" && r.selectedCandidatePairId) sel = r.selectedCandidatePairId; if (r.type === "candidate-pair" && r.state === "succeeded" && (r.nominated || r.selected)) pair = pair || r; });
    pair = by[sel] || pair; const l = pair && by[pair.localCandidateId], f = pair && by[pair.remoteCandidateId]; if (!l) return null;
    if (l.candidateType === "relay") return { r: "relay", srv: String(l.url || "").replace(/^turns?:/i, "").replace(/\?.*$/, ""), far: false };
    return f && f.candidateType === "relay" ? { r: "relay", srv: "", far: true } : { r: "direct" };
  } catch (e) { return null; }
}
const ROUTE = r => r === "relay" ? "über Relais-Server" : "direkt";
const newPc = path => new RTCPeerConnection(Object.assign({ iceServers: ICE }, C.policy || path === "relay" ? { iceTransportPolicy: "relay" } : {}));
const frozen = path => TEST.freeze || (!!TEST.freezePath && TEST.freezePath === path);

// ----- Verbindung mit Paketnummern (eine pro Mitspieler, gilt für alle Wege) -----
function mkLink() { return { tx: 0, dup: false, clean: 0, seen: new Float64Array(8192).fill(-1), win: { got: 0, lo: -1, hi: -1 }, myLoss: 0, peerLoss: 0 }; }
// an alle offenen Wege schicken; gibt zurück, ob es mindestens einer genommen hat
function linkSend(L, ways, buf) {
  L.tx = (L.tx + 1) >>> 0; const b = Buffer.allocUnsafe(buf.length + 4); b.writeUInt32LE(L.tx, 0); buf.copy(b, 4);
  let ok = false;
  for (const w of ways) {
    const dc = w.udp; if (!dc || dc.readyState !== "open" || frozen(w.path)) continue;
    if (dc.bufferedAmount > 256 * 1024) { STATS.dropFull++; continue; } // verstopft: lieber wegwerfen (ENet schickt neu) als Verzögerung aufstauen
    try { dc.send(b); ok = true; } catch (e) { continue; }
    if (L.dup) setTimeout(() => { if (dc.readyState === "open" && !frozen(w.path) && dc.bufferedAmount < 128 * 1024) { try { dc.send(b); STATS.dups++; } catch (e) {} } }, 4);
  }
  return ok;
}
function linkRecv(L, w, data, cb) {
  if (frozen(w.path)) return; if (TEST.drop && Math.random() < TEST.drop) return;
  const b = Buffer.from(data); if (b.length < 4) return;
  w.lastRx = Date.now();
  const seq = b.readUInt32LE(0), slot = seq & 8191;
  if (L.seen[slot] === seq) { STATS.saved++; return; } L.seen[slot] = seq;
  const win = L.win; win.got++; if (win.lo < 0 || seq < win.lo) win.lo = seq; if (seq > win.hi) win.hi = seq;
  const p = b.subarray(4); if (TEST.delay) setTimeout(() => cb(p), TEST.delay); else cb(p);
}
function linkTick(L, ctl) { // jede Sekunde: eigenen Eingangsverlust (nach dem Zusammenführen der Wege) messen und melden
  const w = L.win, exp = w.hi >= 0 ? w.hi - w.lo + 1 : 0;
  if (exp >= 20) L.myLoss = Math.max(0, Math.min(1, 1 - w.got / exp)); else L.myLoss *= 0.7;
  L.win = { got: 0, lo: -1, hi: -1 };
  if (ctl && ctl.readyState === "open") try { ctl.send(JSON.stringify({ t: "loss", v: Math.round(L.myLoss * 1000) / 1000 })); } catch (e) {}
}
function linkPeerLoss(L, v, who) {
  L.peerLoss = v = Math.max(0, Math.min(1, Number(v) || 0));
  if (v >= 0.02) { L.clean = 0; if (!L.dup) { L.dup = true; LOG(who + ": " + Math.round(v * 100) + " % Paketverlust, Pakete werden ab jetzt zusätzlich doppelt geschickt"); } }
  else if (L.dup && v < 0.005) { L.clean = L.clean || Date.now(); if (Date.now() - L.clean > 15000) { L.dup = false; L.clean = 0; LOG(who + ": Leitung wieder sauber, kein zusätzliches Doppeltschicken mehr"); } }
  else L.clean = 0;
}
function ctlMsg(o, L, w, who) {
  if (o.t === "ping") { try { w.ctl.send(JSON.stringify({ t: "pong", ts: o.ts })); } catch (e) {} }
  else if (o.t === "pong") w.rtt = Date.now() - o.ts;
  else if (o.t === "loss") linkPeerLoss(L, o.v, who);
}
const openWays = list => list.filter(w => w.open && !w.closed);
const best = list => { const o = openWays(list).filter(w => w.rtt != null && Date.now() - w.lastRx < SILENT); o.sort((a, b) => a.rtt - b.rtt); return o[0] || openWays(list)[0] || null; };
// Der benutzte Weg für die Anzeige; spare = daneben steht noch der Reserveweg über den Relais-Server bereit
const viaOf = list => { const m = openWays(list).find(w => w.path === "main") || best(list); return m && m.via ? Object.assign({}, m.via, { spare: m.via.r === "direct" && openWays(list).some(w => w.path === "relay") }) : null; };
const routeText = list => { const o = openWays(list); if (!o.length) return ""; const r = Array.from(new Set(o.map(w => ROUTE(w.route)))); return r.join(" + ") + (o.length > 1 ? ", 2 Wege" : ""); };

let ch = null;
async function openRelay(onMsg) {
  if (!RELAY) throw new Error("Verbindungsdienst nicht verfügbar");
  ch = await RELAY.open("zl-tun-" + C.code, onMsg, n => { if (n) LOG("Raum-Server für den Tunnel: " + n + " verbunden"); });
}
const sendSig = m => { if (ch) ch.send(Object.assign({ from: ME }, m)).catch(() => {}); };

// =====================================================================================================
// Host: pro Spielplatz ein UDP-Anschluss Richtung Host-Emulator (bleibt über Neuaufbauten gleich, damit die laufende
// Netplay-Sitzung nicht abreißt) und ein oder zwei WebRTC-Verbindungen („Wege“) zum Mitspieler
// =====================================================================================================
const SEATS = new Map();
function seatOf(seat, name) {
  let S = SEATS.get(seat);
  if (S) { clearTimeout(S.kill); S.name = name || S.name; return S; }
  S = { seat, name, ways: [], link: mkLink(), sess: null, kill: null, wasOpen: false, conns: new Map(), gaveUp: false, lostAt: 0 };
  S.stream = new EP.Stream({ myId: sid(SESS), send: b => linkSend(S.link, openWays(S.ways), b), canSend: canSendOn(() => openWays(S.ways)), onMessage: m => hostMsg(S, m) });
  SEATS.set(seat, S); return S;
}
// Nachricht vom Launcher des Mitspielers: sein Emulator hat sich verbunden (OPEN), schickt etwas (PKT) oder trennt (CLOSE)
function hostMsg(S, m) {
  const x = EP.parse(m); if (!x) return;
  if (x.t === EP.MSG.OPEN) {
    const old = S.conns.get(x.cid); if (old) return;
    const sock = dgram.createSocket("udp4"), peer = new EP.Peer(sock, "127.0.0.1", C.hostPort, "client"), cn = { sock, peer, up: false };
    S.conns.set(x.cid, cn);
    sock.on("message", b => peer.input(b)); sock.on("error", e => LOG("UDP-Fehler (Spieler " + (S.seat + 1) + "): " + e.message));
    sock.bind(0, "127.0.0.1");
    peer.onConnect = () => { cn.up = true; LOG(S.name + ": Spiel-Verbindung zum Host-Emulator steht"); };
    peer.onPacket = (ch, fl, d) => { STATS.down++; STATS.downB += d.length; S.stream.write(EP.mPkt(x.cid, ch, fl, d), x.cid); };
    peer.onClose = (why, data) => {
      if (S.conns.get(x.cid) === cn) S.conns.delete(x.cid); setTimeout(() => { try { sock.close(); } catch (e) {} }, 200);
      if (why) LOG(S.name + ": " + (cn.up ? "Spiel-Verbindung beendet (" + why + ")" : "Host-Emulator nimmt die Verbindung nicht an (läuft „Hosten“ bzw. der Raum?)"));
      S.stream.write(EP.mClose(x.cid, data));
    };
    LOG(S.name + ": Emulator verbindet sich"); peer.connect(x.channels || 1, x.data);
  } else if (x.t === EP.MSG.PKT) { const cn = S.conns.get(x.cid); if (cn) { STATS.up++; STATS.upB += x.data.length; cn.peer.send(x.ch, Buffer.from(x.data)); } }
  else if (x.t === EP.MSG.CLOSE) { const cn = S.conns.get(x.cid); if (cn) { S.conns.delete(x.cid); cn.peer.onClose = () => { try { cn.sock.close(); } catch (e) {} }; cn.peer.disconnect(x.data); LOG(S.name + ": Emulator hat die Verbindung beendet"); } }
}
function hostCloseAll(S, why) {
  S.conns.forEach((cn, cid) => { S.stream.write(EP.mClose(cid, 0)); cn.peer.onPacket = null; cn.peer.onClose = () => setTimeout(() => { try { cn.sock.close(); } catch (e) {} }, 200); cn.peer.disconnect(0); });
  if (S.conns.size && why) LOG(S.name + ": " + why); S.conns.clear();
}
function seatCheck(S) {
  if (S.dropped) return; // hat den Raum verlassen
  const open = openWays(S.ways).length > 0;
  if (open && !S.wasOpen) { S.wasOpen = true; S.stream.kick(); if (S.lostAt) { if (S.conns.size && !S.gaveUp) LOG(S.name + ": Ausfall von " + secs(Date.now() - S.lostAt) + " s überbrückt, das Spiel läuft weiter"); S.lostAt = 0; } S.gaveUp = false; LOG(S.name + " (Spieler " + (S.seat + 1) + ") ist im Tunnel, " + routeText(S.ways)); STATUS({ ev: "peer-on", seat: S.seat, name: S.name, route: routeText(S.ways) }); }
  if (!open && S.wasOpen) { S.wasOpen = false; S.lostAt = Date.now(); LOG(S.name + ": keine Verbindung mehr"); STATUS({ ev: "peer-off", seat: S.seat, name: S.name }); }
  if (!S.ways.length) { clearTimeout(S.kill); S.kill = setTimeout(() => { if (!S.ways.length) { hostCloseAll(S, "seit 3 Minuten weg, Spiel-Verbindung getrennt"); if (SEATS.get(S.seat) === S) SEATS.delete(S.seat); } }, GIVE_UP + 5000); }
  report();
}
// Der Mitspieler hat den Raum verlassen: gleich beim Host-Emulator abmelden, sonst wartet das Spiel des Hosts 3 Minuten auf ihn
function hostDrop(seat) {
  const S = SEATS.get(seat); if (!S) return; SEATS.delete(seat); S.dropped = true;
  hostCloseAll(S, "hat den Raum verlassen, Spiel-Verbindung beendet"); S.ways.slice().forEach(w => w.close()); clearTimeout(S.kill); report();
}
function hostOffer(m) {
  const seat = Math.max(1, Math.min(7, Number(m.seat) | 0)), name = String(m.name || "Spieler " + (seat + 1)).slice(0, 24), path = m.path === "relay" ? "relay" : "main";
  const S = seatOf(seat, name);
  // neue Sitzung (Launcher des Mitspielers neu gestartet): Paketnummern neu, alte Wege werden ersetzt
  if (m.sess && S.sess !== m.sess) { if (S.sess) { LOG(name + " kommt mit neuem Launcher-Fenster zurück"); hostCloseAll(S, "alte Spiel-Verbindung beendet (Launcher neu gestartet)"); } S.sess = m.sess; S.link = mkLink(); S.stream.reset(sid(m.sess)); }
  const dupOffer = S.ways.find(w => w.offer === m.sdp); if (dupOffer) { if (dupOffer.answer) sendSig({ k: "answer", to: m.from, path, sess: SESS, sdp: dupOffer.answer }); return; }
  const olds = S.ways.filter(w => (w.path === path && w.from === m.from) || w.sess !== S.sess);
  if (olds.some(w => w.open)) LOG(name + ": " + PATHNAME[path] + " wird neu aufgebaut");
  const pc = newPc(path), W = { path, from: m.from, sess: S.sess, pc, offer: m.sdp, answer: null, udp: null, ctl: null, rtt: null, lastRx: Date.now(), open: false, closed: false, route: null };
  W.close = () => { if (W.closed) return; W.closed = true; try { pc.close(); } catch (e) {} const i = S.ways.indexOf(W); if (i >= 0) S.ways.splice(i, 1); seatCheck(S); };
  S.ways.push(W);
  pc.ondatachannel = e => {
    const dc = e.channel; dc.binaryType = "arraybuffer";
    if (dc.label === "udp") { W.udp = dc; dc.onmessage = ev => linkRecv(S.link, W, ev.data, b => S.stream.input(b)); }
    else if (dc.label === "ctl") { W.ctl = dc; dc.onopen = onOpen; dc.onmessage = ev => { if (frozen(path)) return; W.lastRx = Date.now(); let o; try { o = JSON.parse(ev.data); } catch (x) { return; } ctlMsg(o, S.link, W, name); }; if (dc.readyState === "open") onOpen(); }
  };
  async function onOpen() { if (W.open || W.closed || W.opening) return; W.opening = true; W.via = await wayOf(pc); W.route = W.via ? W.via.r : "direct"; if (W.closed) return; W.open = true; W.lastRx = Date.now(); olds.forEach(o => { if (o !== W) o.close(); }); LOG(name + ": " + PATHNAME[path] + " steht (" + ROUTE(W.route) + ")"); seatCheck(S); }
  pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") W.close(); });
  (async () => {
    try {
      await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc, 6000);
      if (W.closed) return;
      W.answer = pc.localDescription.sdp; sendSig({ k: "answer", to: m.from, path, sess: SESS, sdp: W.answer });
    } catch (e) { LOG("Tunnel-Aufbau mit " + name + " gescheitert: " + e.message); W.close(); }
  })();
}

// Läuft beim Host der Emulator-Server schon (Dolphin „Hosten“ bzw. Azahar „Raum erstellen“)? Nur nachschauen,
// nicht selbst den Port belegen, sonst könnte genau in dem Moment der Emulator ihn nicht bekommen.
const { execFile } = require("child_process");
function portListening(port) {
  if (process.platform !== "win32") { // Linux (nur für eigene Tests): /proc/net/udp
    try { const fs = require("fs"), hex = ":" + port.toString(16).toUpperCase().padStart(4, "0");
      return Promise.resolve(["/proc/net/udp", "/proc/net/udp6"].some(f => { try { return fs.readFileSync(f, "utf8").split("\n").some(l => { const a = l.trim().split(/\s+/); return a[1] && a[1].endsWith(hex) && a[2] && /^0+:0+$/.test(a[2]); }); } catch (e) { return false; } }));
    } catch (e) { return Promise.resolve(null); }
  }
  return new Promise(res => {
    execFile("netstat", ["-an", "-p", "UDP"], { windowsHide: true, timeout: 5000 }, (err, out) => {
      if (err) return res(null);
      res(String(out).split(/\r?\n/).some(l => { const a = l.trim().split(/\s+/); return /^UDP/i.test(a[0] || "") && new RegExp("[:.]" + port + "$").test(a[1] || ""); }));
    });
  });
}
let EMU_UP = null;
async function emuWatch() {
  const on = await portListening(C.hostPort);
  if (on !== null && on !== EMU_UP) { const was = EMU_UP; EMU_UP = on; if (on || was !== null) LOG(on ? "Emulator-Server beim Host läuft (Port " + C.hostPort + ")" : "Emulator-Server beim Host ist aus"); STATUS({ ev: "emu", on }); }
  setTimeout(emuWatch, on ? 4000 : 2000);
}

// =====================================================================================================
// Gast: lokaler UDP-Anschluss für den eigenen Emulator, ein oder zwei Wege zum Host (mit automatischem Neuaufbau)
// =====================================================================================================
const G = { sock: null, port: 0, srv: null, cid: 0, peers: new Map(), link: mkLink(), ways: [], up: false, ever: false, since: 0, stopped: false, hostSess: null, relayOff: false, next: { main: 0, relay: 0 }, gaveUp: false };
G.stream = new EP.Stream({ myId: sid(SESS), send: b => linkSend(G.link, openWays(G.ways), b), canSend: canSendOn(() => openWays(G.ways)), onMessage: m => guestMsg(m) });
function guestMsg(m) {
  const x = EP.parse(m); if (!x) return; const p = G.peers.get(x.cid); if (!p) return;
  if (x.t === EP.MSG.PKT) { STATS.down++; STATS.downB += x.data.length; p.send(x.ch, Buffer.from(x.data)); }
  else if (x.t === EP.MSG.CLOSE) { G.peers.delete(x.cid); p.onClose = null; p.disconnect(x.data); LOG("Der Host hat die Spiel-Verbindung beendet"); }
}
function guestPeer(p) {
  const cid = ++G.cid; G.peers.set(cid, p);
  LOG("Eigener Emulator verbindet sich (Verbindung " + cid + ")");
  G.stream.write(EP.mOpen(cid, p.channelCount, p.connectData));
  p.onPacket = (ch, fl, d) => { STATS.up++; STATS.upB += d.length; G.stream.write(EP.mPkt(cid, ch, fl, d), cid); };
  p.onClose = (why, data) => { if (G.peers.get(cid) !== p) return; G.peers.delete(cid); G.stream.drop(t => t === cid); G.stream.write(EP.mClose(cid, data)); LOG("Eigener Emulator: Verbindung beendet" + (why ? " (" + why + ")" : "")); };
}
function guestCloseAll(why) { G.peers.forEach((p, cid) => { G.stream.write(EP.mClose(cid, 0)); p.onClose = null; p.disconnect(0); }); if (G.peers.size && why) LOG(why); G.peers.clear(); }
function guestBind() {
  return new Promise(res => {
    const s = dgram.createSocket("udp4"); let tried = false;
    s.on("error", e => { if (!tried && e.code === "EADDRINUSE") { tried = true; s.bind(0, "127.0.0.1"); } else LOG("UDP-Fehler: " + e.message); });
    s.on("listening", () => { G.sock = s; G.port = s.address().port; res(G.port); });
    G.srv = new EP.Server(s); G.srv.onPeer = guestPeer;
    s.on("message", (msg, rinfo) => G.srv.input(msg, rinfo));
    s.bind(Number(C.localPort) || 0, "127.0.0.1");
  });
}
const alive = () => { const now = Date.now(); return openWays(G.ways).some(w => now - w.lastRx < SILENT); };
function guestState() {
  const a = alive();
  if (a && !G.up) { G.up = true; const back = G.ever; G.ever = true; const r = routeText(G.ways);
    G.stream.kick();
    LOG((back ? "Tunnel wieder verbunden nach " + secs(Date.now() - G.since) + " s, " : "Tunnel zum Host steht, ") + r + (back && G.peers.size && !G.gaveUp ? " · Ausfall überbrückt, das Spiel läuft weiter" : ""));
    G.gaveUp = false;
    STATUS({ ev: back ? "back" : "up", route: r, via: viaOf(G.ways), port: G.port }); report(); }
  else if (!a && G.up) { G.up = false; G.since = Date.now(); LOG("Tunnel zum Host unterbrochen, baue neu auf …"); STATUS({ ev: "lost" }); report(); }
}
// Reserveweg nur, wenn es einen Relais-Server gibt, nicht sowieso alles über den Relais läuft und der Hauptweg nicht schon Relais ist
const wayNeeded = path => !G.stopped && (path === "main" || (HAS_TURN && !C.policy && !G.relayOff));
function guestWay(path) {
  if (G.stopped) return;
  G.ways.filter(w => w.path === path && !w.open).forEach(w => w.close()); // noch nie geöffnete Versuche gleich weg, offene erst, wenn der neue steht
  const pc = newPc(path), W = { path, pc, udp: null, ctl: null, rtt: null, lastRx: Date.now(), open: false, closed: false, route: null, answered: false };
  W.close = () => { if (W.closed) return; W.closed = true; clearTimeout(W.retry); clearTimeout(W.giveUp); try { pc.close(); } catch (e) {} const i = G.ways.indexOf(W); if (i >= 0) G.ways.splice(i, 1); };
  G.ways.push(W);
  const udp = pc.createDataChannel("udp", { ordered: false, maxRetransmits: 0 }), ctl = pc.createDataChannel("ctl", { ordered: true });
  udp.binaryType = "arraybuffer";
  udp.onmessage = ev => linkRecv(G.link, W, ev.data, b => G.stream.input(b));
  ctl.onopen = async () => {
    if (W.closed || W.opening) return; W.opening = true; W.via = await wayOf(pc); W.route = W.via ? W.via.r : "direct"; if (W.closed) return;
    W.udp = udp; W.ctl = ctl; W.open = true; W.lastRx = Date.now(); clearTimeout(W.giveUp);
    G.ways.filter(w => w.path === path && w !== W).forEach(w => w.close());
    LOG(PATHNAME[path] + " steht (" + ROUTE(W.route) + ")");
    // läuft der Hauptweg schon über den Relais-Server, bringt der Reserveweg nichts (gleicher Weg) -> weglassen
    if (path === "main") { G.relayOff = W.route === "relay"; if (G.relayOff) G.ways.filter(w => w.path === "relay").forEach(w => w.close()); }
    guestState(); report();
  };
  ctl.onmessage = ev => { if (frozen(path)) return; W.lastRx = Date.now(); let o; try { o = JSON.parse(ev.data); } catch (x) { return; } ctlMsg(o, G.link, W, "Verbindung zum Host"); };
  pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") { if (W.open && !W.closed) LOG(PATHNAME[path] + ": Verbindung abgebrochen"); W.close(); guestState(); } });
  (async () => {
    try {
      await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc, 6000);
      if (W.closed) return;
      const sdp = pc.localDescription.sdp; let n = 0;
      const go = () => { if (W.closed || W.open || W.answered) return; n++; sendSig({ k: "offer", to: "host", path, sess: SESS, seat: C.seat, name: C.name, sdp }); if (n < 12) W.retry = setTimeout(go, 2500); };
      go();
      W.giveUp = setTimeout(() => { if (!W.closed && !W.open) { LOG(PATHNAME[path] + ": keine Antwort vom Host, neuer Versuch"); W.close(); } }, 20000);
    } catch (e) { LOG("Tunnel-Aufbau gescheitert: " + e.message); W.close(); G.next[path] = Date.now() + 3000; }
  })();
}
async function guestAnswer(m) {
  const path = m.path === "relay" ? "relay" : "main";
  const W = G.ways.find(w => w.path === path && !w.open && !w.answered && !w.closed && w.pc.signalingState === "have-local-offer");
  if (!W || typeof m.sdp !== "string") return;
  if (m.sess && G.hostSess && m.sess !== G.hostSess) { LOG("Der Host hat seinen Launcher neu gestartet"); G.link = mkLink(); guestCloseAll("Alte Spiel-Verbindung beendet, bitte im Emulator neu verbinden"); G.stream.reset(sid(m.sess)); }
  if (m.sess && !G.hostSess) G.stream.reset(sid(m.sess));
  if (m.sess) G.hostSess = m.sess;
  W.answered = true; try { await W.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); } catch (e) { W.answered = false; LOG("Antwort des Hosts ungültig: " + e.message); }
}
function guestMaintain() {
  const now = Date.now();
  ["main", "relay"].forEach(path => {
    if (!wayNeeded(path) || now < G.next[path]) return;
    const L = G.ways.filter(w => w.path === path), open = L.filter(w => w.open), building = L.filter(w => !w.open);
    if (!L.length) { G.next[path] = now + 1000; guestWay(path); return; }
    // still seit 2 s und kein neuer Versuch unterwegs -> neu aufbauen (der alte bleibt offen, bis der neue steht)
    if (open.length && !building.length && open.every(w => now - w.lastRx > SILENT)) { LOG(PATHNAME[path] + ": seit 2 s nichts vom Host, baue neu auf"); G.next[path] = now + 1000; guestWay(path); }
  });
}

// =====================================================================================================
// Messwerte und Lebenszeichen
// =====================================================================================================
// Der Browser kann den Weg später noch wechseln (z. B. erst Relais, dann direkt), darum alle 5 s nachsehen
if (!isHost) setInterval(async () => { const alt = JSON.stringify(viaOf(G.ways)); for (const w of openWays(G.ways)) { const v = await wayOf(w.pc); if (v) w.via = v; } if (JSON.stringify(viaOf(G.ways)) !== alt) report(); }, 5000);
function report() {
  if (isHost) { const L = []; SEATS.forEach(S => { const b = best(S.ways); if (b) L.push({ seat: S.seat, name: S.name, rtt: b.rtt, route: routeText(S.ways), loss: Math.max(S.link.myLoss, S.link.peerLoss), dup: S.link.dup }); }); STATUS({ ev: "stat", peers: L }); }
  else { const b = best(G.ways); STATUS({ ev: "stat", up: G.up, rtt: b ? b.rtt : null, route: routeText(G.ways), via: viaOf(G.ways), port: G.port, loss: Math.max(G.link.myLoss, G.link.peerLoss), dup: G.link.dup }); }
}
let TICK = 0;
setInterval(() => {
  const now = Date.now(), ping = JSON.stringify({ t: "ping", ts: now }), sec = TICK % 2 === 0;
  const pingAll = ways => ways.forEach(w => { if (w.open && w.ctl && w.ctl.readyState === "open" && !frozen(w.path)) try { w.ctl.send(ping); } catch (e) {} });
  if (isHost) SEATS.forEach(S => {
    S.stream.pump();
    if (!S.gaveUp && S.conns.size && (S.stream.stalledFor(now) > GIVE_UP || S.stream.waitingBytes > MAX_WAIT_B)) { S.gaveUp = true; S.stream.drop(() => true); hostCloseAll(S, "Leitung seit über " + Math.round(GIVE_UP / 60000) + " Minuten weg, Spiel-Verbindung getrennt"); }
    pingAll(S.ways); if (sec) { const b = best(S.ways); if (b && !frozen(b.path)) linkTick(S.link, b.ctl); }
    S.ways.slice().forEach(w => { if (w.open && now - w.lastRx > 15000) { LOG(S.name + ": " + PATHNAME[w.path] + " seit 15 s still, wird geschlossen"); w.close(); } });
  });
  else {
    G.stream.pump();
    if (!G.gaveUp && G.peers.size && (G.stream.stalledFor(now) > GIVE_UP || G.stream.waitingBytes > MAX_WAIT_B)) { G.gaveUp = true; G.stream.drop(() => true); guestCloseAll("Leitung seit über " + Math.round(GIVE_UP / 60000) + " Minuten weg, Spiel-Verbindung getrennt"); }
    pingAll(G.ways); if (sec) { const b = best(G.ways); if (b && !frozen(b.path)) linkTick(G.link, b.ctl); } guestMaintain(); }
  if (++TICK % 4 === 0) report();
}, 500);
if (!isHost) setInterval(guestState, 250);
setInterval(() => { // alle 10 s ins Protokoll
  const lz = L => " · Verlust " + Math.round(L.myLoss * 100) + "/" + Math.round(L.peerLoss * 100) + " %" + (L.dup ? ", doppelt" : "");
  const wt = ways => openWays(ways).map(w => PATHNAME[w.path] + " " + (w.rtt != null ? w.rtt + " ms" : "?") + " " + ROUTE(w.route)).join(", ");
  const t = isHost ? Array.from(SEATS.values()).filter(S => openWays(S.ways).length).map(S => S.name + ": " + wt(S.ways) + lz(S.link)).join(" | ") : (G.up ? wt(G.ways) + lz(G.link) : "nicht verbunden");
  const wq = isHost ? Array.from(SEATS.values()).reduce((n, S) => n + S.stream.waiting, 0) : G.stream.waiting;
  LOG("Tunnel: " + (t || "noch niemand verbunden") + " · Pakete hin " + STATS.up + " / zurück " + STATS.down + (wq > 50 ? " · warten auf die Leitung " + wq : "") + (STATS.saved ? " · doppelt angekommen (2. Weg) " + STATS.saved : "") + (STATS.dropFull ? " · wegen Stau verworfen " + STATS.dropFull : ""));
}, 10000);

(async () => {
  try {
    if (isHost) {
      await openRelay(m => { if (m && m.k === "offer" && m.to === "host" && typeof m.sdp === "string" && typeof m.from === "string") hostOffer(m); });
      LOG("Tunnel bereit (Host). Emulator-Anschluss: 127.0.0.1:" + C.hostPort + " · Relais-Server: " + (HAS_TURN ? "ja" : "KEINER eingetragen"));
      STATUS({ ev: "ready" }); emuWatch();
    } else {
      const port = await guestBind();
      LOG("Tunnel (Gast) hört auf 127.0.0.1:" + port + " · Relais-Server: " + (HAS_TURN ? "ja, mit Reserveweg" : "KEINER"));
      STATUS({ ev: "ready", port });
      await openRelay(m => { if (m && m.k === "answer" && m.to === ME) guestAnswer(m); });
      G.since = Date.now(); guestWay("main"); G.next.main = Date.now() + 1000; G.next.relay = Date.now() + 1500; // Reserveweg kurz danach (über guestMaintain)
    }
  } catch (e) { LOG("Tunnel konnte nicht starten: " + e.message); STATUS({ ev: "error", text: e.message }); }
})();
ipcRenderer.on("tun-drop", (_, seat) => { if (isHost) hostDrop(seat); });
// Der Launcher beendet den Tunnel gleich: vorher den eigenen Emulator abmelden
ipcRenderer.on("tun-end", () => { G.stopped = true; if (isHost) SEATS.forEach(S => hostCloseAll(S)); else guestCloseAll(); });
window.addEventListener("beforeunload", () => { G.stopped = true; try { ch && ch.close(); } catch (e) {} SEATS.forEach(S => { S.conns.forEach(cn => cn.peer.destroy()); S.ways.slice().forEach(w => w.close()); }); G.peers.forEach(p => p.destroy()); G.ways.slice().forEach(w => w.close()); try { G.sock && G.sock.close(); } catch (e) {} });
