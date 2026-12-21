// UDP-Tunnel für Dolphin-Netplay (Four Swords Adventures) und Azahar-Räume (Tri Force Heroes).
// Läuft in einem unsichtbaren Fenster mit Node-Zugriff (dgram). Beide Emulatoren sprechen untereinander UDP (ENet).
// Ohne Tunnel müsste der Host einen Port im Router freigeben, und bei Kai und seinen Freunden klappt der direkte Weg
// nicht (strenge Router). Mit Tunnel:
//   Gast-Emulator -> 127.0.0.1:<Port beim Gast> -> WebRTC -> Launcher des Hosts -> 127.0.0.1:<Port des Host-Emulators>
// und genauso zurück. Pakete gehen über einen unzuverlässigen, ungeordneten Kanal: ENet wiederholt selbst, was wichtig ist.
// So hält ein verlorenes Paket nichts auf (kein Stau wie bei TCP).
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
const C = ipcRenderer.sendSync("tun-conf") || {};
const LOG = t => { try { ipcRenderer.send("olog", "Tunnel", String(t)); } catch (e) {} };
const STATUS = o => { try { ipcRenderer.send("tun-status", o); } catch (e) {} };
const isHost = C.role === "host";
const ICE = Array.isArray(C.ice) ? C.ice : [];
const HAS_TURN = ICE.some(x => [].concat(x.urls || []).some(u => /^turns?:/i.test(String(u))));
const TEST = { drop: 0, delay: 0, freeze: false, freezePath: null }; // nur eigene Tests
const STATS = { up: 0, down: 0, upB: 0, downB: 0, dropFull: 0, dups: 0, saved: 0 };
window.__tun = { TEST, stats: () => STATS };

window.__zlRelays = C.relays || null;
const RELAY = window.ZLRelay || null; // relay.js wird von tunnel.html vorher geladen
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => ("0" + b.toString(16)).slice(-2)).join("");
const ME = rid(), SESS = rid();
const PATHNAME = { main: "Hauptweg", relay: "Reserveweg über Relais" };
const SILENT = 2000; // so lange darf ein Weg still sein, dann wird er neu aufgebaut
function waitIce(pc, ms) {
  return new Promise(res => { if (pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, ms);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); });
}
async function route(pc) {
  try { const st = await pc.getStats(); let pair = null; const loc = {};
    st.forEach(r => { if (r.type === "candidate-pair" && r.state === "succeeded" && (r.nominated || r.selected)) pair = pair || r; if (r.type === "local-candidate") loc[r.id] = r; });
    const c = pair && loc[pair.localCandidateId]; return c && c.candidateType === "relay" ? "relay" : "direct"; } catch (e) { return "direct"; }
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
  S = { seat, name, sock: dgram.createSocket("udp4"), ways: [], link: mkLink(), sess: null, kill: null, wasOpen: false };
  S.sock.on("message", msg => { if (linkSend(S.link, openWays(S.ways), msg)) { STATS.down++; STATS.downB += msg.length; } });
  S.sock.on("error", e => LOG("UDP-Fehler (Spieler " + (seat + 1) + "): " + e.message));
  S.sock.bind(0, "127.0.0.1"); SEATS.set(seat, S); return S;
}
function seatCheck(S) {
  const open = openWays(S.ways).length > 0;
  if (open && !S.wasOpen) { S.wasOpen = true; LOG(S.name + " (Spieler " + (S.seat + 1) + ") ist im Tunnel, " + routeText(S.ways)); STATUS({ ev: "peer-on", seat: S.seat, name: S.name, route: routeText(S.ways) }); }
  if (!open && S.wasOpen) { S.wasOpen = false; LOG(S.name + ": keine Verbindung mehr"); STATUS({ ev: "peer-off", seat: S.seat, name: S.name }); }
  if (!S.ways.length) { clearTimeout(S.kill); S.kill = setTimeout(() => { if (!S.ways.length) { try { S.sock.close(); } catch (e) {} SEATS.delete(S.seat); } }, 180000); }
  report();
}
function hostOffer(m) {
  const seat = Math.max(1, Math.min(7, Number(m.seat) | 0)), name = String(m.name || "Spieler " + (seat + 1)).slice(0, 24), path = m.path === "relay" ? "relay" : "main";
  const S = seatOf(seat, name);
  // neue Sitzung (Launcher des Mitspielers neu gestartet): Paketnummern neu, alte Wege werden ersetzt
  if (m.sess && S.sess !== m.sess) { if (S.sess) LOG(name + " kommt mit neuem Launcher-Fenster zurück"); S.sess = m.sess; S.link = mkLink(); }
  const dupOffer = S.ways.find(w => w.offer === m.sdp); if (dupOffer) { if (dupOffer.answer) sendSig({ k: "answer", to: m.from, path, sess: SESS, sdp: dupOffer.answer }); return; }
  const olds = S.ways.filter(w => (w.path === path && w.from === m.from) || w.sess !== S.sess);
  if (olds.some(w => w.open)) LOG(name + ": " + PATHNAME[path] + " wird neu aufgebaut");
  const pc = newPc(path), W = { path, from: m.from, sess: S.sess, pc, offer: m.sdp, answer: null, udp: null, ctl: null, rtt: null, lastRx: Date.now(), open: false, closed: false, route: null };
  W.close = () => { if (W.closed) return; W.closed = true; try { pc.close(); } catch (e) {} const i = S.ways.indexOf(W); if (i >= 0) S.ways.splice(i, 1); seatCheck(S); };
  S.ways.push(W);
  pc.ondatachannel = e => {
    const dc = e.channel; dc.binaryType = "arraybuffer";
    if (dc.label === "udp") { W.udp = dc; dc.onmessage = ev => linkRecv(S.link, W, ev.data, b => { STATS.up++; STATS.upB += b.length; S.sock.send(b, C.hostPort, "127.0.0.1"); }); }
    else if (dc.label === "ctl") { W.ctl = dc; dc.onopen = onOpen; dc.onmessage = ev => { if (frozen(path)) return; W.lastRx = Date.now(); let o; try { o = JSON.parse(ev.data); } catch (x) { return; } ctlMsg(o, S.link, W, name); }; if (dc.readyState === "open") onOpen(); }
  };
  async function onOpen() { if (W.open || W.closed || W.opening) return; W.opening = true; W.route = await route(pc); if (W.closed) return; W.open = true; W.lastRx = Date.now(); olds.forEach(o => { if (o !== W) o.close(); }); LOG(name + ": " + PATHNAME[path] + " steht (" + ROUTE(W.route) + ")"); seatCheck(S); }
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
const G = { sock: null, port: 0, emu: null, link: mkLink(), ways: [], up: false, ever: false, since: 0, stopped: false, hostSess: null, relayOff: false, next: { main: 0, relay: 0 } };
function guestBind() {
  return new Promise(res => {
    const s = dgram.createSocket("udp4"); let tried = false;
    s.on("error", e => { if (!tried && e.code === "EADDRINUSE") { tried = true; s.bind(0, "127.0.0.1"); } else LOG("UDP-Fehler: " + e.message); });
    s.on("listening", () => { G.sock = s; G.port = s.address().port; res(G.port); });
    s.on("message", (msg, rinfo) => { G.emu = rinfo; if (linkSend(G.link, openWays(G.ways), msg)) { STATS.up++; STATS.upB += msg.length; } });
    s.bind(Number(C.localPort) || 0, "127.0.0.1");
  });
}
const alive = () => { const now = Date.now(); return openWays(G.ways).some(w => now - w.lastRx < SILENT); };
function guestState() {
  const a = alive();
  if (a && !G.up) { G.up = true; const back = G.ever; G.ever = true; const r = routeText(G.ways);
    LOG((back ? "Tunnel wieder verbunden nach " + Math.round((Date.now() - G.since) / 100) / 10 + " s, " : "Tunnel zum Host steht, ") + r);
    STATUS({ ev: back ? "back" : "up", route: r, port: G.port }); report(); }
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
  udp.onmessage = ev => linkRecv(G.link, W, ev.data, b => { STATS.down++; STATS.downB += b.length; if (G.emu) G.sock.send(b, G.emu.port, G.emu.address); });
  ctl.onopen = async () => {
    if (W.closed || W.opening) return; W.opening = true; W.route = await route(pc); if (W.closed) return;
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
  if (m.sess && G.hostSess && m.sess !== G.hostSess) { LOG("Der Host hat seinen Launcher neu gestartet"); G.link = mkLink(); }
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
function report() {
  if (isHost) { const L = []; SEATS.forEach(S => { const b = best(S.ways); if (b) L.push({ seat: S.seat, name: S.name, rtt: b.rtt, route: routeText(S.ways), loss: Math.max(S.link.myLoss, S.link.peerLoss), dup: S.link.dup }); }); STATUS({ ev: "stat", peers: L }); }
  else { const b = best(G.ways); STATUS({ ev: "stat", up: G.up, rtt: b ? b.rtt : null, route: routeText(G.ways), port: G.port, loss: Math.max(G.link.myLoss, G.link.peerLoss), dup: G.link.dup }); }
}
let TICK = 0;
setInterval(() => {
  const now = Date.now(), ping = JSON.stringify({ t: "ping", ts: now }), sec = TICK % 2 === 0;
  const pingAll = ways => ways.forEach(w => { if (w.open && w.ctl && w.ctl.readyState === "open" && !frozen(w.path)) try { w.ctl.send(ping); } catch (e) {} });
  if (isHost) SEATS.forEach(S => {
    pingAll(S.ways); if (sec) { const b = best(S.ways); if (b && !frozen(b.path)) linkTick(S.link, b.ctl); }
    S.ways.slice().forEach(w => { if (w.open && now - w.lastRx > 15000) { LOG(S.name + ": " + PATHNAME[w.path] + " seit 15 s still, wird geschlossen"); w.close(); } });
  });
  else { pingAll(G.ways); if (sec) { const b = best(G.ways); if (b && !frozen(b.path)) linkTick(G.link, b.ctl); } guestMaintain(); }
  if (++TICK % 4 === 0) report();
}, 500);
if (!isHost) setInterval(guestState, 250);
setInterval(() => { // alle 10 s ins Protokoll
  const lz = L => " · Verlust " + Math.round(L.myLoss * 100) + "/" + Math.round(L.peerLoss * 100) + " %" + (L.dup ? ", doppelt" : "");
  const wt = ways => openWays(ways).map(w => PATHNAME[w.path] + " " + (w.rtt != null ? w.rtt + " ms" : "?") + " " + ROUTE(w.route)).join(", ");
  const t = isHost ? Array.from(SEATS.values()).filter(S => openWays(S.ways).length).map(S => S.name + ": " + wt(S.ways) + lz(S.link)).join(" | ") : (G.up ? wt(G.ways) + lz(G.link) : "nicht verbunden");
  LOG("Tunnel: " + (t || "noch niemand verbunden") + " · Pakete hin " + STATS.up + " / zurück " + STATS.down + (STATS.saved ? " · doppelt angekommen (2. Weg) " + STATS.saved : "") + (STATS.dropFull ? " · wegen Stau verworfen " + STATS.dropFull : ""));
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
window.addEventListener("beforeunload", () => { G.stopped = true; try { ch && ch.close(); } catch (e) {} SEATS.forEach(S => S.ways.slice().forEach(w => w.close())); G.ways.slice().forEach(w => w.close()); try { G.sock && G.sock.close(); } catch (e) {} });
