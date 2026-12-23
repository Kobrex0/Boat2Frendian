// Preload für das Four-Swords-Fenster (mgba-splitscreen, offizielle Web-Version).
// Die Webseite emuliert beim Host alle Game Boys. Der Launcher übernimmt drumherum alles, was online wichtig ist:
//  1. Verbindungsaufbau über unsere eigenen Raum-Server (statt PeerJS) + TURN-Relais.
//  2. Bild und Ton pro Mitspieler als echter WebRTC-Stream (Video 60 fps + Opus-Ton mit Jitter-Puffer).
//     Vorher: Einzelbilder (JPEG, 30 fps) + roher Ton, bei dem alle Game Boys gemischt und mit falscher Abtastrate
//     verschickt wurden -> verzerrter, knackender Ton.
//  3. Steuerung: Controller + Tastatur liest nur noch der Launcher (Belegung aus den Launcher-Einstellungen),
//     die Seite sieht keine Controller mehr (vorher doppelt und mit anderer Belegung gelesen).
//  4. Eigene Oberfläche statt der Menüs der Webseite.
//  5. Spielstände der Game Boys werden beim Host automatisch im Saves-Ordner gesichert.
//  6. Als Host: Spieldatei automatisch laden und die Online-Sitzung automatisch starten.
const { ipcRenderer } = require("electron");
(function () {
  "use strict";
  const ROM_MARK = "/__zelda_launcher_rom__/";
  const q = new URLSearchParams(location.search), hq = new URLSearchParams(location.hash.slice(1));
  const isHost = q.get("zlhost") === "1";
  const PLAYERS = Math.max(1, Math.min(4, Number(q.get("players")) || 2));
  const MY_SEAT = isHost ? 0 : Math.max(1, Math.min(3, Number(hq.get("player") || q.get("player")) || 1));
  const LOG = t => { try { ipcRenderer.send("olog", "", String(t)); } catch (e) {} };
  let CONF = {}; try { CONF = ipcRenderer.sendSync("gba-relay") || {}; } catch (e) { CONF = {}; }
  const NAMES = [0, 1, 2, 3].map(s => (CONF.names && CONF.names[s]) || ("Spieler " + (s + 1)));
  LOG((isHost ? "Host" : "Gast") + "-Fenster geöffnet (Launcher " + (CONF.version || "?") + "), Spieler: " + (isHost ? PLAYERS : MY_SEAT + 1) + ", Seite: " + location.host + location.pathname);
  window.addEventListener("error", e => LOG("Fehler auf der Seite: " + (e.message || e.error)));
  window.addEventListener("unhandledrejection", e => LOG("Fehler (Promise): " + (e.reason && e.reason.message || e.reason)));
  const say = (step, text, via) => { try { ipcRenderer.send("gba-status", { step, text: text ? String(text).slice(0, 200) : null, via: via || null }); } catch (e) {} };

  // Fehler der Seite abfangen: sie zeichnet manchmal ein schon geschlossenes Bild ("image source is detached")
  try {
    const dI = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (img) { try { if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap && (!img.width || !img.height)) return; } catch (e) {} return dI.apply(this, arguments); };
  } catch (e) {}

  // =====================================================================================================
  // 1. Verbindungen: STUN + eigener TURN-Relais-Server
  // =====================================================================================================
  let ICE = Array.isArray(CONF.ice) && CONF.ice.length ? CONF.ice : [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const POLICY = CONF.policy === "relay" ? "relay" : null;
  let pcN = 0, QUIET_PC = false;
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
  const routeText = v => v && v.r === "relay" ? "über Relais-Server" : "direkt";
  const route = pc => wayOf(pc).then(routeText);
  function watchPc(pc) {
    const tag = "Verbindung " + (++pcN);
    pc.addEventListener("iceconnectionstatechange", () => LOG(tag + ": ICE " + pc.iceConnectionState));
    pc.addEventListener("connectionstatechange", () => { LOG(tag + ": Status " + pc.connectionState); if (pc.connectionState === "connected") route(pc).then(r => LOG(tag + ": verbunden " + r)); });
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { const t = {}; String(pc.localDescription && pc.localDescription.sdp || "").split(/\r?\n/).forEach(l => { const m = / typ (\w+)/.exec(l); if (/^a=candidate/.test(l) && m) t[m[1]] = (t[m[1]] || 0) + 1; }); LOG(tag + ": eigene Kandidaten " + JSON.stringify(t) + (t.relay ? "" : "  <- KEIN Relais-Kandidat")); } });
    const seenErr = new Set(); // jeder Server-Fehler nur einmal pro Verbindung (sonst steht er pro Netzwerkkarte mehrfach im Protokoll)
    pc.addEventListener("icecandidateerror", e => { const k = (e.url || "?") + "|" + e.errorCode; if (seenErr.has(k)) return; seenErr.add(k); LOG(tag + ": Server-Fehler " + (e.url || "?") + " Code " + e.errorCode + " " + (e.errorText || "")); });
  }
  const OrigPC = window.RTCPeerConnection;
  if (OrigPC) {
    const P = function (cfg, ...rest) {
      cfg = Object.assign({}, cfg || {});
      // Die Seite baut nach dem Beitritt eine zweite Verbindung nur für ihre Einzelbilder auf. Die brauchen wir nicht
      // (Bild kommt als Stream), also ohne Server: kostet keinen Relais-Platz.
      if (QUIET_PC) { cfg.iceServers = []; return new OrigPC(cfg, ...rest); }
      const list = (cfg.iceServers || []).slice();
      ICE.forEach(x => { if (!list.some(y => JSON.stringify(y.urls) === JSON.stringify(x.urls))) list.push(x); });
      cfg.iceServers = list; if (POLICY) cfg.iceTransportPolicy = POLICY;
      const pc = new OrigPC(cfg, ...rest); try { watchPc(pc); } catch (e) {} return pc;
    };
    P.prototype = OrigPC.prototype; Object.setPrototypeOf(P, OrigPC);
    try { window.RTCPeerConnection = P; window.webkitRTCPeerConnection = P; } catch (e) {}
  }

  // =====================================================================================================
  // 2. Verbindungsaufbau ohne den öffentlichen PeerJS-Server (Nachbildung von "Peer" für die Seite)
  // =====================================================================================================
  let RELAY = null;
  try { if (CONF.src) { window.__zlRelays = CONF.relays; (0, eval)(CONF.src); RELAY = window.ZLRelay || null; } } catch (e) { RELAY = null; }
  LOG("Verbindungsdienst: " + (RELAY ? "eigene Raum-Server" : "FEHLT, nutze PeerJS") + " · Relais-Server: " + (ICE.filter(x => /turn/.test(JSON.stringify(x.urls))).map(x => [].concat(x.urls).join(" ")).join(" | ") || "KEINER eingetragen") + (POLICY ? " · nur über Relais (Test)" : ""));
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ("0" + b.toString(16)).slice(-2)).join("");
  const isBin = v => v instanceof ArrayBuffer || ArrayBuffer.isView(v);
  const TE = new TextEncoder(), TD = new TextDecoder();
  function pack(m) {
    if (!m || typeof m !== "object") return JSON.stringify({ $v: m });
    const keys = Object.keys(m).filter(k => isBin(m[k]));
    if (!keys.length) return JSON.stringify(m);
    const o = {}; Object.keys(m).forEach(k => { if (keys.indexOf(k) < 0) o[k] = m[k]; }); o.$b = keys;
    const j = TE.encode(JSON.stringify(o)), bufs = keys.map(k => { const v = m[k]; return v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength); });
    let n = 4 + j.length; bufs.forEach(b => { n += 4 + b.length; });
    const out = new Uint8Array(n), dv = new DataView(out.buffer); dv.setUint32(0, j.length); out.set(j, 4);
    let i = 4 + j.length; bufs.forEach(b => { dv.setUint32(i, b.length); out.set(b, i + 4); i += 4 + b.length; });
    return out.buffer;
  }
  function unpack(d) {
    if (typeof d === "string") { const o = JSON.parse(d); return o && typeof o === "object" && "$v" in o ? o.$v : o; }
    const u = new Uint8Array(d), dv = new DataView(d), jl = dv.getUint32(0), o = JSON.parse(TD.decode(u.subarray(4, 4 + jl)));
    let i = 4 + jl; (o.$b || []).forEach(k => { const l = dv.getUint32(i); o[k] = d.slice(i + 4, i + 4 + l); i += 4 + l; }); delete o.$b; return o;
  }
  // Ton in Stereo mit guter Bitrate, Bild mit sinnvoller Start-Bitrate (sonst startet WebRTC sehr unscharf)
  function munge(sdp) {
    let s = String(sdp || "");
    const op = /a=rtpmap:(\d+) opus\/48000\/2/i.exec(s);
    if (op) s = s.replace(new RegExp("a=fmtp:" + op[1] + " ([^\\r\\n]*)"), (all, p) => /stereo=1/.test(p) ? all : "a=fmtp:" + op[1] + " " + p + ";stereo=1;sprop-stereo=1;maxaveragebitrate=128000");
    const vp = /a=rtpmap:(\d+) VP8\/90000/i.exec(s), xg = "x-google-start-bitrate=1500;x-google-min-bitrate=500;x-google-max-bitrate=4000";
    if (vp && !/x-google-start-bitrate/.test(s)) {
      const re = new RegExp("a=fmtp:" + vp[1] + " ([^\\r\\n]*)");
      s = re.test(s) ? s.replace(re, "a=fmtp:" + vp[1] + " $1;" + xg) : s.replace(vp[0], vp[0] + "\r\na=fmtp:" + vp[1] + " " + xg);
    }
    return s;
  }
  class Em {
    constructor() { this._h = {}; }
    on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
    once(e, f) { const g = (...a) => { this.off(e, g); f(...a); }; return this.on(e, g); }
    off(e, f) { if (this._h[e]) this._h[e] = f ? this._h[e].filter(x => x !== f) : []; return this; }
    removeAllListeners(e) { if (e) delete this._h[e]; else this._h = {}; return this; }
    emit(e, ...a) { (this._h[e] || []).slice().forEach(f => { try { f(...a); } catch (x) { console.error(x); } }); }
  }
  function waitIce(pc, ms) {
    return new Promise(res => { if (pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, ms);
      pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); });
  }
  const candTypes = sdp => { const t = new Set(); String(sdp || "").split(/\r?\n/).forEach(l => { const m = /^a=candidate:.* typ (\w+)/.exec(l); if (m) t.add(m[1]); }); return t; };
  // Nachrichten der Seite, die bei Stream-Verbindungen wegfallen (Bild/Ton kommen über den Stream)
  const MEDIA_DROP = { frame: 1, audio: 1, "video-offer": 1, "video-ice": 1 };
  const HOSTCONNS = new Set();
  class Conn extends Em {
    constructor(remote, pc, hostSide) { super(); try { pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed" && this.open) { LOG("Verbindung abgebrochen (ICE gescheitert)"); this.close(); } }); } catch (e) {} this.peer = remote; this.pc = pc; this.open = false; this.dataChannel = null; this.reliable = true; this.label = "zl"; this.serialization = "binary"; this.hostSide = !!hostSide; this.rtt = null; }
    _bind(dc) {
      this.dataChannel = dc; dc.binaryType = "arraybuffer";
      dc.onopen = () => { if (this.open || this._closed) return; this.open = true; clearTimeout(this._to); this.emit("open"); wayOf(this.pc).then(v => { this.route = routeText(v); say("p2p-ok", this.route, v); UI.update(); });
        // Der Browser kann den Weg später noch wechseln, darum meldet der Mitspieler ihn regelmäßig
        if (!this.hostSide) { const t = setInterval(() => { if (this._closed) return clearInterval(t); wayOf(this.pc).then(v => { if (!v || this._closed) return; this.route = routeText(v); say("p2p-way", null, v); }); }, 5000); } };
      dc.onmessage = ev => {
        if (TEST.freeze) return; // nur Tests: tote Leitung nachstellen
        this.lastRx = performance.now();
        let m; try { m = unpack(ev.data); } catch (e) { return; }
        if (m && typeof m.type === "string" && m.type.slice(0, 3) === "zl-") return ZLMSG(this, m);
        if (this.hostSide && m && m.type === "hello") { QUIET_PC = true; try { this.emit("data", m); } finally { QUIET_PC = false; } HOSTMEDIA.attach(this); REJOIN.issue(this); return; }
        if (!this.hostSide && m && m.type === "welcome") GUEST.joined = true;
        this.emit("data", m);
      };
      dc.onclose = () => { LOG("Datenkanal geschlossen"); this.close(); };
      if (dc.readyState === "open") dc.onopen();
    }
    // Zweiter Kanal nur für Tasten: unzuverlässig und ungeordnet (wie bei Spielen üblich). Ein verlorenes Paket hält
    // nichts auf, das nächste (alle 8 ms bei Änderung, sonst alle 100 ms) bringt den aktuellen Stand.
    _bindIn(dc) {
      this.inDc = dc; dc.binaryType = "arraybuffer";
      dc.onmessage = ev => { if (TEST.freeze || TEST.dropIn && Math.random() < TEST.dropIn) return; this.lastRx = performance.now(); try { const v = new DataView(ev.data); if (v.byteLength >= 6) remoteKeys(this, v.getUint32(0), v.getUint16(4)); } catch (e) {} };
    }
    sendIn(seq, k) {
      const dc = this.inDc; if (!dc || dc.readyState !== "open" || TEST.freeze) return false;
      if (dc.bufferedAmount > 2048) return false; // Leitung verstopft: lieber das nächste, aktuelle Paket schicken
      const b = new ArrayBuffer(8), v = new DataView(b); v.setUint32(0, seq); v.setUint16(4, k & 0xFFFF); try { dc.send(b); return true; } catch (e) { return false; }
    }
    send(m) {
      if (!this.open || !this.dataChannel || this.dataChannel.readyState !== "open" || TEST.freeze) return;
      if (!this.hostSide && m && m.type === "hello") { const rj = GUEST.storedRejoin(this.peer); if (rj) { LOG("Dieses Fenster war schon einmal verbunden: melde mich als Spieler " + (rj.seat + 1) + " zurück"); this.rejoinHello = true; this._origHello = m; m = { type: "zl-rejoin", seat: rj.seat, key: rj.key }; } }
      if (this.__zlMedia && m && MEDIA_DROP[m.type]) return;
      try { this.dataChannel.send(pack(m)); } catch (e) { console.warn(e); }
    }
    _fail(why) { if (this._closed) return; LOG("FEHLER: " + why); say("p2p-fail", why); if (!this.hostSide) UI.problem(why); this.emit("error", new Error(why)); this.close(); }
    close() { if (this._closed) return; this._closed = true; this.open = false; clearTimeout(this._to); clearInterval(this._re); try { this.dataChannel && this.dataChannel.close(); } catch (e) {} try { this.inDc && this.inDc.close(); } catch (e) {} try { this.pc.close(); } catch (e) {} HOSTCONNS.delete(this); this.emit("close"); UI.update(); }
  }
  class ZLPeer extends Em {
    constructor() {
      super(); LASTPEER = this; this.id = rid(); this.open = false; this.destroyed = false; this.disconnected = false; this.connections = {}; this._ch = new Map(); this._in = new Map(); this._out = new Map();
      if (!RELAY) { setTimeout(() => this.emit("error", new Error("Verbindungsdienst nicht verfügbar")), 0); return; }
      this._chan(this.id);
    }
    _chan(code) {
      if (!this._ch.has(code)) this._ch.set(code, RELAY.open("zl-fs-" + code, m => this._msg(m), n => { LOG("Raum-Server für Verbindungsaufbau (" + (code === this.id ? "eigener Kanal" : "Kanal des Hosts") + "): " + n + " verbunden"); if (code === this.id && n && !this.open && !this.destroyed) { this.open = true; this.emit("open", this.id); } }));
      return this._ch.get(code);
    }
    async _send(code, m) { try { const ch = await this._chan(code); await ch.send(Object.assign({ from: this.id }, m)); } catch (e) {} }
    async _msg(m) {
      if (this.destroyed || !m || m.to !== this.id || typeof m.from !== "string") return;
      if (m.k === "offer" && typeof m.sdp === "string") { // Host-Seite
        let old = this._in.get(m.from);
        if (old && old._offer !== m.sdp) { LOG("Neue Anfrage vom selben Mitspieler: alte Verbindung wird ersetzt"); old.close(); this._in.delete(m.from); old = null; }
        if (!old) LOG("Anfrage von Mitspieler erhalten" + (m.rj ? " (Wiederbeitritt)" : "") + ", Kandidaten des Gasts: " + JSON.stringify(Array.from(candTypes(m.sdp))));
        if (old) { if (old._answer) this._send(this.id, { k: "answer", to: m.from, sdp: old._answer }); return; }
        const pc = new RTCPeerConnection({ iceServers: ICE }), conn = new Conn(m.from, pc, true); conn._offer = m.sdp; this._in.set(m.from, conn); HOSTCONNS.add(conn);
        conn.on("close", () => { if (this._in.get(m.from) === conn) this._in.delete(m.from); });
        conn.rejoin = !!m.rj; // Wiederbeitritt: läuft nur über den Launcher, die Seite bekommt die Verbindung gar nicht zu sehen
        pc.ondatachannel = e => { if (e.channel.label === "zl-in") conn._bindIn(e.channel); else conn._bind(e.channel); };
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
          pc.getTransceivers().forEach(t => { try { t.direction = "sendonly"; } catch (e) {} }); // Bild + Ton gehen nur vom Host zum Gast
          await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc, 7000);
          conn._answer = munge(pc.localDescription.sdp); if (!conn.rejoin) this.emit("connection", conn); this._send(this.id, { k: "answer", to: m.from, sdp: conn._answer });
          conn._to = setTimeout(() => conn._fail("Keine Verbindung zum Mitspieler möglich (direkt und über Relais gescheitert)."), 45000);
        } catch (e) { conn._fail("Verbindungsaufbau fehlgeschlagen: " + (e && e.message || e)); }
      } else if (m.k === "answer" && typeof m.sdp === "string") { // Gast-Seite
        const conn = this._out.get(m.from); if (!conn || conn._answered) return; conn._answered = true; clearInterval(conn._re); LOG("Antwort vom Host erhalten, Kandidaten des Hosts: " + JSON.stringify(Array.from(candTypes(m.sdp))));
        UI.stage("Host gefunden, verbinde …");
        try { await conn.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); say("p2p-wait", null); } catch (e) { conn._fail("Antwort vom Host ungültig: " + (e && e.message || e)); }
      }
    }
    connect(hostId, opt) {
      const rj = !!(opt && opt.zlRejoin);
      const old = this._out.get(hostId); if (old && rj) { old._replaced = true; old.close(); }
      const pc = new RTCPeerConnection({ iceServers: ICE }), conn = new Conn(hostId, pc, false); this._out.set(hostId, conn); GUEST.conn = conn; GUEST.hostId = hostId; conn.rejoin = rj;
      GUEST.bindConn(conn);
      try { pc.addTransceiver("video", { direction: "recvonly" }); pc.addTransceiver("audio", { direction: "recvonly" }); } catch (e) { LOG("Stream-Empfang nicht möglich: " + e.message); }
      pc.ontrack = e => GUEST.track(e);
      conn._bind(pc.createDataChannel("zl", { ordered: true }));
      conn._bindIn(pc.createDataChannel("zl-in", { ordered: false, maxRetransmits: 0 }));
      if (!rj) UI.stage("Suche den Host …");
      (async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc, 7000);
          const sdp = munge(pc.localDescription.sdp), types = candTypes(sdp);
          if (!types.has("relay")) say("p2p-norelay", null);
          LOG("Verbinde mit Host, eigene Kandidaten: " + JSON.stringify(Array.from(types))); let tries = 0;
          const go = () => { tries++; if (tries === 1 || tries % 4 === 0) LOG("Anfrage an Host gesendet (Versuch " + tries + ")"); this._send(hostId, { k: "offer", to: hostId, sdp, rj: rj ? 1 : 0 }); }; go(); conn._re = setInterval(go, 2500);
          conn._to = setTimeout(() => conn._fail(conn._answered ? "Keine Verbindung zum Host möglich (direkt und über Relais gescheitert)." : "Der Host antwortet nicht. Ist sein Four-Swords-Fenster noch offen?"), rj ? 20000 : 45000);
        } catch (e) { conn._fail("Verbindungsaufbau fehlgeschlagen: " + (e && e.message || e)); }
      })();
      return conn;
    }
    disconnect() { this.disconnected = true; }
    reconnect() { this.disconnected = false; }
    destroy() { if (this.destroyed) return; this.destroyed = true; this._in.forEach(c => c.close()); this._out.forEach(c => c.close()); this._ch.forEach(p => p.then(ch => ch.close(), () => {})); this.emit("close"); }
  }
  let LASTPEER = null;
  if (RELAY) { try { Object.defineProperty(window, "Peer", { configurable: false, get() { return ZLPeer; }, set() {} }); } catch (e) {} }

  // Eigene Nachrichten (zl-...) zwischen den Launchern, die Seite sieht sie nicht
  function ZLMSG(conn, m) {
    if (m.type === "zl-ping") conn.send({ type: "zl-pong", t: m.t });
    else if (m.type === "zl-pong" && typeof m.t === "number") { const r = performance.now() - m.t; if (r >= 0 && r < 10000) conn.rtt = conn.rtt == null ? r : conn.rtt * 0.7 + r * 0.3; }
    else if (m.type === "zl-in" && isHost && typeof m.seq === "number") remoteKeys(conn, m.seq >>> 0, m.k >>> 0);
    else if (m.type === "zl-seat" && !isHost && Number.isInteger(m.seat) && typeof m.key === "string") GUEST.setRejoin(m.seat, m.key);
    else if (m.type === "zl-rejoin" && isHost) REJOIN.accept(conn, m);
    else if (m.type === "zl-welcome" && !isHost) GUEST.rejoined(m);
    else if (m.type === "zl-deny" && !isHost) GUEST.denied(String(m.why || ""));
    else if (m.type === "zl-bye" && !isHost) { GUEST.ended = true; GUEST.reconnecting = false; clearTimeout(GUEST._rt); LOG("Der Host hat das Spiel beendet"); UI.stage("Der Host hat das Spiel beendet.", "Du kannst dieses Fenster schließen."); }
    else if (m.type === "zl-st" && !isHost && Array.isArray(m.seats)) { GUEST.roster = m.seats.slice(0, 4).map(x => ({ seat: Number(x.seat) | 0, name: String(x.name || "").slice(0, 24), on: !!x.on, ping: typeof x.ping === "number" ? x.ping : null })); UI.update(); }
  }

  // Tasten der Mitspieler beim Host: nur das neueste Paket zählt (Nummer), egal über welchen Kanal es kam
  const TEST = { freeze: false, dropIn: 0 }; // nur für eigene Tests
  const SEATCONN = {}; let PAGE_INPUT = null;
  function setRemote(s, k) {
    k = (k >>> 0) & 0x3FF; if (REMOTE[s] === k) return; REMOTE[s] = k;
    if (TLOG) TLOG.push(["in", performance.timeOrigin + performance.now(), s, k]);
    try { if (MO) MO._mgs_set_keys(s, k); else if (PAGE_INPUT) PAGE_INPUT(s, k); } catch (e) {}

  }
  function remoteKeys(conn, seq, k) {
    const s = conn.__player; if (!isHost || !Number.isInteger(s) || s < 1 || s >= PLAYERS) return;
    conn._inLast = performance.now();
    if (SEATCONN[s] && SEATCONN[s] !== conn) return; // alte Verbindung dieses Platzes
    if (seq <= (conn._inSeq || 0)) return; conn._inSeq = seq;
    setRemote(s, k);
  }
  function seatGone(conn) {
    const s = conn.__player; if (!Number.isInteger(s) || SEATCONN[s] !== conn) return;
    delete SEATCONN[s]; setRemote(s, 0); // gedrückte Tasten loslassen, sonst läuft Link z. B. einfach weiter
    LOG("Spieler " + (s + 1) + " (" + NAMES[s] + ") ist weg. Der Platz bleibt frei, er kann jederzeit wieder beitreten."); say("seat-lost", NAMES[s]); UI.update();
  }
  const REJOIN = {
    keys: {},
    own(conn) { const s = conn.__player; SEATCONN[s] = conn; conn._inLast = performance.now(); conn.on("close", () => seatGone(conn)); },
    issue(conn) { const s = conn.__player; if (!Number.isInteger(s) || s < 1) return; this.keys[s] = this.keys[s] || rid(); this.own(conn); conn.send({ type: "zl-seat", seat: s, key: this.keys[s] }); },
    accept(conn, m) {
      const s = Number(m.seat);
      if (!Number.isInteger(s) || s < 1 || s >= PLAYERS || !this.keys[s] || m.key !== this.keys[s]) { LOG("Wiederbeitritt abgelehnt (unbekannter Schlüssel für Platz " + (s + 1) + ")"); conn.send({ type: "zl-deny", why: "unbekannter Platz" }); return; }
      const old = SEATCONN[s]; if (old && old !== conn) { LOG("Spieler " + (s + 1) + ": alte Verbindung wird durch die neue ersetzt"); seatGone(old); old.close(); }
      conn.__player = s; this.own(conn); HOSTMEDIA.attach(conn);
      conn.send({ type: "zl-welcome", seat: s, players: PLAYERS }); conn.send({ type: "zl-seat", seat: s, key: this.keys[s] });
      LOG("Spieler " + (s + 1) + " (" + NAMES[s] + ") ist wieder verbunden"); say("seat-back", NAMES[s]); UI.update();
    }
  };
  if (isHost) setInterval(() => {
    const now = performance.now();
    for (const k in SEATCONN) { const c = SEATCONN[k], s = Number(k);
      if (c.lastRx && now - c.lastRx > 8000) { LOG("Spieler " + (s + 1) + ": seit 8 s keine Daten mehr, Verbindung wird getrennt"); c.close(); continue; }
      if (REMOTE[s] && now - (c._inLast || 0) > 1200) { LOG("Spieler " + (s + 1) + ": keine Tasten-Daten mehr, Tasten losgelassen"); setRemote(s, 0); } }
  }, 100);

  // =====================================================================================================
  // 3. Ton: eigener Audio-Thread (AudioWorklet) mit Ring-Puffer und sauberer Umrechnung der Abtastrate
  // =====================================================================================================
  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) { // die Seite bleibt stumm, wir spielen den Ton selbst
    class MutedAC extends OrigAC { constructor(...a) { super(...a); try { super.suspend(); } catch (e) {} } resume() { return Promise.resolve(); } }
    try { window.AudioContext = MutedAC; window.webkitAudioContext = MutedAC; } catch (e) {}
  }
  // Game Boy liefert 32768 Hz (bzw. ein Vielfaches). Die Emulation läuft mit genau 60 Bildern/s, der echte GBA mit 59,7275,
  // also kommen pro Sekunde 0,46 % mehr Samples an. Das gleicht der Puffer über eine winzige Tempo-Korrektur aus.
  const GBA_SPEED = 60 / (16777216 / 280896);
  // Ring-Puffer mit Ziel-Füllstand. Kleine Abweichungen gleicht ein unhörbares Tempo (max. ±0,6 %) aus. Ist nach einem
  // Ruckler deutlich zu viel im Puffer, wird ein Stück übersprungen, mit kurzer Überblendung (kein Knacksen).
  // Läuft der Puffer leer, wird sanft aus- und wieder eingeblendet. Umrechnung der Abtastrate mit kubischer Interpolation.
  const WORKLET = `class P extends AudioWorkletProcessor{
    constructor(o){super();const p=(o&&o.processorOptions)||{};this.C=1<<17;this.L=new Float32Array(this.C);this.R=new Float32Array(this.C);this.r=0;this.n=0;this.w=0;this.pos=0;
      this.src=32768*${GBA_SPEED};this.tgtMs=p.tgt||50;this.play=false;this.under=0;this.drop=0;this.skip=0;this.avg=0;this.adj=0;this.fade=0;this.lastL=0;this.lastR=0;this.xf=0;this.xr=0;this.xp=0;this.cfg();
      this.port.onmessage=e=>{const d=e.data;if(d.stats){this.port.postMessage({n:this.n,ms:this.n/this.src*1000,under:this.under,drop:this.drop,skip:this.skip,adj:this.adj});return;}
        if(d.rate){const s=d.rate*${GBA_SPEED};if(Math.abs(s-this.src)>1){this.src=s;this.cfg();}}const f=d.f,m=f.length>>1,M=this.C-1;
        for(let i=0;i<m;i++){this.L[this.w]=f[2*i];this.R[this.w]=f[2*i+1];this.w=(this.w+1)&M;if(this.n<this.C)this.n++;else this.r=(this.r+1)&M;}
        if(this.n>this.max){const k=this.n-this.tgt;this.r=(this.r+k)&M;this.n-=k;this.drop++;this.avg=this.tgt;}};}
    cfg(){this.ratio=this.src/sampleRate;this.tgt=Math.round(this.src*this.tgtMs/1000);this.hi=this.tgt+Math.round(this.src*Math.max(0.03,this.tgtMs*0.0006));this.max=Math.round(this.src*(this.tgtMs*3+150)/1000);this.avg=this.tgt;this.XN=Math.round(sampleRate*0.006);}
    at(B,r,t){const M=this.C-1;return this.h(B[(r-1)&M],B[r],B[(r+1)&M],B[(r+2)&M],t);}
    process(i,o){const oL=o[0][0],oR=o[0][1]||o[0][0],N=oL.length,M=this.C-1,L=this.L,R=this.R;
      if(!this.play&&this.n>=this.tgt){this.play=true;}
      this.avg+=(this.n-this.avg)*0.02;
      if(this.play&&!this.xf&&this.avg>this.hi&&this.n>this.tgt+this.XN*2){const k=this.n-this.tgt;this.xr=(this.r+k)&M;this.xp=this.pos;this.xf=this.XN;this.xk=k;}
      this.adj=Math.max(-0.006,Math.min(0.006,(this.avg-this.tgt)/this.src*0.5));const rr=this.ratio*(1+this.adj);
      for(let j=0;j<N;j++){
        if(!this.play||this.n<4){if(this.play){this.play=false;this.under++;this.xf=0;}this.fade*=0.9;oL[j]=this.lastL*this.fade;oR[j]=this.lastR*this.fade;continue;}
        let l=this.at(L,this.r,this.pos),r=this.at(R,this.r,this.pos);
        if(this.xf){const g=this.xf/this.XN,l2=this.at(L,this.xr,this.xp),r2=this.at(R,this.xr,this.xp);l=l*g+l2*(1-g);r=r*g+r2*(1-g);
          this.xp+=rr;while(this.xp>=1){this.xp-=1;this.xr=(this.xr+1)&M;}
          if(--this.xf===0){const k=(this.xr-this.r)&M;this.r=this.xr;this.pos=this.xp;this.n=Math.max(4,this.n-k);this.skip++;this.avg=this.n;}}
        if(this.fade<1)this.fade=Math.min(1,this.fade+0.02);
        oL[j]=l*this.fade;oR[j]=r*this.fade;this.lastL=l;this.lastR=r;
        if(!this.xf||this.xf>0){this.pos+=rr;while(this.pos>=1&&this.n>3){this.pos-=1;this.r=(this.r+1)&M;this.n--;}}}
      return true;}
    h(y0,y1,y2,y3,t){const c1=0.5*(y2-y0),c2=y0-2.5*y1+2*y2-0.5*y3,c3=0.5*(y3-y0)+1.5*(y1-y2);return((c3*t+c2)*t+c1)*t+y1;}}
  registerProcessor('zl-audio',P);`;
  const AUD = { ctx: null, ready: null, nodes: {}, gain: null, vol: 1 };
  function audioReady() {
    if (AUD.ready) return AUD.ready;
    if (!OrigAC) return (AUD.ready = Promise.resolve(false));
    try { AUD.ctx = new OrigAC({ latencyHint: "interactive", sampleRate: 48000 }); } catch (e) { try { AUD.ctx = new OrigAC({ latencyHint: "interactive" }); } catch (x) { LOG("Ton: kein Audio-Gerät (" + x.message + ")"); return (AUD.ready = Promise.resolve(false)); } }
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    AUD.ready = AUD.ctx.audioWorklet.addModule(url).then(() => true, e => { LOG("Ton: Audio-Thread nicht möglich (" + e.message + ")"); return false; });
    const kick = () => { if (AUD.ctx && AUD.ctx.state !== "running") AUD.ctx.resume().catch(() => {}); };
    kick(); ["pointerdown", "keydown"].forEach(t => window.addEventListener(t, kick, true)); setInterval(kick, 2000);
    return AUD.ready;
  }
  // key: "local" = eigener Lautsprecher, Zahl = Ton-Stream für diesen Mitspieler
  function audioNode(key, tgtMs, connect) {
    if (AUD.nodes[key]) return AUD.nodes[key];
    const ent = AUD.nodes[key] = { node: null, q: [], stats: null };
    audioReady().then(ok => {
      if (!ok) return;
      const n = new AudioWorkletNode(AUD.ctx, "zl-audio", { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { tgt: tgtMs } });
      n.port.onmessage = e => { ent.stats = e.data; };
      connect(n); ent.node = n; ent.q.forEach(m => n.port.postMessage(m, [m.f.buffer])); ent.q = [];
    });
    return ent;
  }
  function audioPush(key, f32, rate) {
    const ent = AUD.nodes[key]; if (!ent || !f32.length) return;
    const m = { rate, f: f32 };
    if (ent.node) ent.node.port.postMessage(m, [f32.buffer]); else if (ent.q.length < 30) ent.q.push(m);
  }
  function localAudio(tgt) {
    return audioNode("local", tgt, n => { AUD.gain = AUD.ctx.createGain(); AUD.gain.gain.value = AUD.vol; n.connect(AUD.gain); AUD.gain.connect(AUD.ctx.destination); LOG("Ton: eigener Audio-Thread läuft (" + AUD.ctx.sampleRate + " Hz, Puffer " + tgt + " ms)"); });
  }
  function setVolume(v) { AUD.vol = Math.max(0, Math.min(1, v)); if (AUD.gain) AUD.gain.gain.value = AUD.vol; if (GUEST.audio) GUEST.audio.volume = AUD.vol; }
  // Ein Vielfaches von 32768 Hz (hohe SOUNDBIAS-Auflösung) wird sauber auf 32768 Hz gemittelt.
  const factor = rate => (rate > 32768 && rate % 32768 === 0 && rate <= 32768 * 16) ? rate / 32768 : 1;
  const outRate = rate => factor(rate) > 1 ? 32768 : rate;
  function toF32(st, i16, rate) {
    const f = factor(rate), nIn = i16.length >> 1;
    if (f === 1) { const out = new Float32Array(nIn * 2); for (let i = 0; i < nIn * 2; i++) out[i] = i16[i] / 32768; return out; }
    st = st || { l: 0, r: 0, c: 0 }; st.l = st.l || 0; st.r = st.r || 0; st.c = st.c || 0;
    const out = new Float32Array(Math.ceil((nIn + f) / f) * 2), k = 1 / (f * 32768); let o = 0;
    for (let i = 0; i < nIn; i++) { st.l += i16[2 * i]; st.r += i16[2 * i + 1]; if (++st.c === f) { out[o++] = st.l * k; out[o++] = st.r * k; st.l = st.r = st.c = 0; } }
    return out.slice(0, o);
  }
  // Reserve: Ton-Pakete der Seite (u32 Rate + s16 Stereo), falls der Host keine Streams kann
  function audioFeedTagged(data, tgt) {
    try {
      const u = data instanceof Uint8Array ? data : new Uint8Array(data.buffer ? data.buffer : data, data.byteOffset || 0, data.byteLength);
      if (u.byteLength < 8) return; localAudio(tgt);
      const rate = new DataView(u.buffer, u.byteOffset, 4).getUint32(0, true), cnt = (u.byteLength - 4) >> 1;
      const i16 = new Int16Array(u.slice(4, 4 + cnt * 2).buffer); audioPush("local", toF32(null, i16, rate), outRate(rate));
    } catch (e) {}
  }

  // =====================================================================================================
  // 4. Emulator-Kern der Seite (nur Host): Ton pro Spieler, Tasten, Bilder, Spielstände
  // =====================================================================================================
  const TLOG = CONF.test ? [] : null; // Zeitmessung nur in eigenen Tests
  let M = null, MO = null, FRAMES = 0, VID_DIRTY = false, VID_SCHED = false, ROM_OK = false;
  const DS = {}, RATES = {}, AIN = [0, 0, 0, 0], REMOTE = [0, 0, 0, 0], KEYS = { pad: 0, kb: 0, page: 0 };
  let wasmFactory;
  try {
    Object.defineProperty(window, "MgbaSplitScreenWasm", { configurable: true, get() { return wasmFactory; },
      set(f) { wasmFactory = typeof f === "function" && !f.__zl ? wrapFactory(f) : f; } });
  } catch (e) {}
  function wrapFactory(f) {
    const w = async function () { const mod = await f.apply(this, arguments); try { if (isHost) patchModule(mod); } catch (e) { LOG("Spiel-Kern: Anpassung fehlgeschlagen (" + e.message + "), nutze die Seite wie sie ist"); M = MO = null; } return mod; };
    w.__zl = true; return w;
  }
  const NEED = ["_mgs_get_audio", "_mgs_audio_frames", "_mgs_get_audio_rate", "_mgs_set_audio_source", "_mgs_run_frame", "_mgs_set_keys", "_mgs_get_video", "_mgs_load_rom"];
  const OPT = ["_mgs_get_video_width", "_mgs_get_video_height", "_mgs_export_save", "_mgs_save_ptr", "_mgs_import_save", "_mgs_save_state", "_mgs_state_ptr", "_mgs_load_state", "_mgs_reset_sio", "_mgs_get_platform", "_malloc", "_free"];
  function patchModule(mod) {
    if (!mod || !mod.HEAPU8 || NEED.some(k => typeof mod[k] !== "function")) { LOG("Spiel-Kern: unbekannte Version der Webseite, Bild/Ton laufen über die Seite (Reserve)"); return; }
    const o = {}; NEED.concat(OPT).forEach(k => { if (typeof mod[k] === "function") o[k] = mod[k]; });
    mod._mgs_set_audio_source = function () {}; // jeder hört seinen eigenen Game Boy, die Seite darf das nicht umstellen
    mod._mgs_get_audio = function () { drainAudio(); return 0; };
    mod._mgs_audio_frames = function () { return 0; };
    // Bild sofort nach dem Emulieren verschicken (Microtask = direkt nach dem Bild-Durchlauf der Seite), nicht erst beim
    // nächsten Neuzeichnen des Fensters: spart bis zu ein ganzes Bild (16 ms) Verzögerung.
    mod._mgs_run_frame = function () { const r = o._mgs_run_frame.apply(this, arguments); FRAMES++; VID_DIRTY = true; drainAudio(); if (!VID_SCHED) { VID_SCHED = true; queueMicrotask(() => { VID_SCHED = false; renderVideo(); }); } return r; };
    mod._mgs_set_keys = function (p, k) { if (p === 0) { KEYS.page = k >>> 0; hostKeys(); } }; // andere Plätze steuern nur die Mitspieler selbst
    mod._mgs_load_rom = function () { const rc = o._mgs_load_rom.apply(this, arguments); if (rc === 0) { ROM_OK = true; SAVE.load(); UI.update(); } return rc; };
    M = mod; MO = o;
    LOG("Spiel-Kern angepasst: Ton pro Spieler, eigene Steuerung, Bild als Stream");
  }
  // Die Webseite (Stand Dezember 2026) hat einen Fehler in ihren Ton-Puffern pro Spieler: "Lesen" und "Schreiben"
  // zählen unterschiedlich (head/used), dadurch liefert sie pro Bild ~4000 statt ~550 Samples, teils doppelt und teils
  // Datenmüll. Genau das war der "grässliche" Ton. Abhilfe: Wir suchen beim Start die beiden Zähler im Speicher des
  // Emulators und setzen sie nach jedem Auslesen auf 0. Dann liefert die Seite pro Bild genau die neuen Samples.
  const AS = { ok: false, api: false, tries: 0, h: 0, u: 0, probe: null };
  function detectStreams() {
    AS.tries++;
    const u32 = () => new Uint32Array(M.HEAPU8.buffer);
    try {
      MO._mgs_set_audio_source(0); const P = MO._mgs_get_audio() >>> 0; if (!P) return false;
      let W = u32(); const lo = Math.max(0, (P >> 2) - 262144), hi = Math.min(W.length, (P >> 2) + 262144);
      MO._mgs_set_audio_source(1);
      let cands = null; const hist = [];
      for (let k = 0; k < 8 && (!cands || cands.length > 1 || hist.length < 4); k++) {
        MO._mgs_run_frame(); // ein Bild weiter, damit neue Samples da sind
        W = u32(); const before = W.slice(lo, hi); MO._mgs_get_audio(); const n = MO._mgs_audio_frames(); W = u32(); const after = W.slice(lo, hi);
        if (n <= 0) continue;
        const next = []; if (!cands) { for (let i = 0; i < after.length; i++) if (((after[i] - before[i]) >>> 0) === n) next.push(i); } else for (const i of cands) if (((after[i] - before[i]) >>> 0) === n) next.push(i);
        cands = next; hist.push({ n, before });
      }
      if (!cands || cands.length !== 1) { LOG("Ton-Reparatur: Zähler nicht eindeutig gefunden (" + (cands ? cands.length : 0) + " Kandidaten)"); return false; }
      const hIdx = cands[0];
      let uIdx = -1;
      for (const d of [-4, 4, -8, 8, -2, 2, -1, 1, -16, 16]) { const j = hIdx + d; if (j < 0 || j >= hi - lo) continue;
        if (hist.every(x => x.before[j] <= 65536 && Math.min((x.before[j] - x.before[hIdx]) >>> 0, 2048) === x.n)) { uIdx = j; break; } }
      if (uIdx < 0) { LOG("Ton-Reparatur: Gegen-Zähler nicht gefunden"); return false; }
      // Probe: beide auf 0, ein Bild laufen lassen, dann muss genau ein Bild Ton drin sein
      W = u32(); const H = lo + hIdx, U = lo + uIdx, keep = [W[H], W[U]]; W[H] = 0; W[U] = 0;
      MO._mgs_run_frame(); W = u32(); const got = W[U], rate = MO._mgs_get_audio_rate() || 32768, want = rate / (16777216 / 280896);
      if (W[H] !== 0 || Math.abs(got - want) > want * 0.25 + 4) { W[H] = keep[0]; W[U] = keep[1]; LOG("Ton-Reparatur: Probe passt nicht (" + got + " statt ~" + Math.round(want) + ")"); return false; }
      AS.h = H * 4; AS.u = U * 4; AS.ok = true;
      for (let s = 0; s < 4; s++) { W[(AS.h >> 2) + s] = 0; W[(AS.u >> 2) + s] = 0; }
      LOG("Ton-Reparatur aktiv (Zähler gefunden, Probe " + got + " Samples pro Bild bei " + rate + " Hz)");
      return true;
    } catch (e) { LOG("Ton-Reparatur fehlgeschlagen: " + e.message); return false; }
  }
  let apiCheck = { n: 0, f: 0 };
  function drainAudio() {
    if (!M) return;
    if (!AS.ok && !AS.api) {
      if (FRAMES >= 30 && FRAMES % 60 === 30 && AS.tries < 5) detectStreams();
      if (!AS.ok && AS.tries >= 5) { // Suche gescheitert: prüfen, ob die Seite inzwischen selbst richtig zählt
        MO._mgs_set_audio_source(1); let n = 0; for (let k = 0; k < 8; k++) { MO._mgs_get_audio(); const x = MO._mgs_audio_frames(); n += x; if (x < 2048) break; }
        apiCheck.n += n; apiCheck.f++;
        if (apiCheck.f === 120) { const per = apiCheck.n / apiCheck.f, want = (MO._mgs_get_audio_rate() || 32768) / 59.7275; if (Math.abs(per - want) < want * 0.1) { AS.api = true; LOG("Ton: Die Seite zählt richtig, nutze sie direkt"); } else { AS.tries = -1000; LOG("Ton: nicht verfügbar (Seite liefert " + Math.round(per) + " statt " + Math.round(want) + " Samples pro Bild)"); } }
      }
      if (!AS.ok && !AS.api) return;
    }
    const W = AS.ok ? new Uint32Array(M.HEAPU8.buffer) : null;
    for (let s = 0; s < PLAYERS; s++) {
      MO._mgs_set_audio_source(s + 1);
      const rate = MO._mgs_get_audio_rate() || 32768;
      const key = s === 0 ? "local" : (SEND[s] && SEND[s].active ? s : null);
      for (let k = 0; k < 8; k++) {
        const ptr = MO._mgs_get_audio(), n = MO._mgs_audio_frames(); if (!ptr || n <= 0) break;
        AIN[s] += n;
        if (key !== null) {
          if (key === "local") localAudio(50);
          if (RATES[s] !== rate) { RATES[s] = rate; LOG("Ton Spieler " + (s + 1) + ": Game Boy liefert " + rate + " Hz"); }
          audioPush(key, toF32(DS[s] || (DS[s] = {}), new Int16Array(M.HEAPU8.buffer, ptr, n * 2), rate), outRate(rate));
        }
        if (n < 2048) break;
      }
      if (W) { W[(AS.h >> 2) + s] = 0; W[(AS.u >> 2) + s] = 0; }
    }
  }
  function hostKeys() { if (MO) try { MO._mgs_set_keys(0, (KEYS.pad | KEYS.kb | KEYS.page) >>> 0); } catch (e) {} }

  // ---- Spielstände (Host) ----
  const SAVE = {
    last: {}, timer: null,
    load() {
      const sv = CONF.saves || {};
      if (MO && MO._mgs_import_save && MO._malloc) for (let s = 0; s < PLAYERS; s++) {
        const b = sv[s]; if (!b || !b.length) continue;
        try { const u = b instanceof Uint8Array ? b : new Uint8Array(b);
          const ft = this.forceType(s, u.length); // mGBA lädt Spielstände sonst nicht, solange der Speichertyp noch unbekannt ist
          const p = MO._malloc(u.length); M.HEAPU8.set(u, p); const rc = MO._mgs_import_save(s, p, u.length); MO._free(p);
          const ok = rc === 0 && this.check(s, u);
          LOG("Spielstand für Spieler " + (s + 1) + " (" + NAMES[s] + ", " + u.length + " Bytes, Typ " + ft + ") " + (ok ? "geladen" : "nicht ladbar (" + rc + ")")); if (ok) this.last[s] = this.hash(u); } catch (e) { LOG("Spielstand Spieler " + (s + 1) + ": " + e.message); }
      }
      if (!this.timer) this.timer = setInterval(() => this.flush(false), 20000);
    },
    // Speichertyp anhand der Dateigröße festlegen: Zustand des frisch geladenen Kerns holen, Typ-Byte (0x2E0) setzen, wieder laden
    TYPES: { 512: 5, 8192: 4, 32768: 1, 65536: 2, 131072: 3 },
    TYPENAME: { 1: "SRAM", 2: "Flash 64K", 3: "Flash 128K", 4: "EEPROM 8K", 5: "EEPROM 512", 6: "SRAM 512" },
    forceType(s, n) {
      try {
        if (!MO._mgs_save_state || !MO._mgs_state_ptr || !MO._mgs_load_state) return "?";
        if (MO._mgs_get_platform && MO._mgs_get_platform(s) !== 0) return "kein GBA"; // 0 = mPLATFORM_GBA
        const sz = MO._mgs_save_state(s); if (!sz || sz < 0x300) return "?";
        const p = MO._mgs_state_ptr(), cur = M.HEAPU8[p + 0x2E0];
        if (cur !== 0xFF) return this.TYPENAME[cur] || String(cur);
        const t = this.TYPES[n]; if (!t) return "unbekannt";
        M.HEAPU8[p + 0x2E0] = t;
        const rc = MO._mgs_load_state(s);
        if (MO._mgs_reset_sio) MO._mgs_reset_sio();
        return rc === 0 ? this.TYPENAME[t] : "Fehler " + rc;
      } catch (e) { return "Fehler " + e.message; }
    },
    check(s, u) { try { const n = MO._mgs_export_save(s); if (!n) return false; const p = MO._mgs_save_ptr(); return this.hash(M.HEAPU8.subarray(p, p + n)) === this.hash(u); } catch (e) { return false; } },
    hash(u) { let h = 2166136261; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return (h >>> 0) + ":" + u.length; },
    grab() {
      const out = []; if (!MO || !MO._mgs_export_save || !MO._mgs_save_ptr || !ROM_OK) return out;
      for (let s = 0; s < PLAYERS; s++) {
        if (s > 0 && !(CONF.names && CONF.names[s])) continue; // Plätze ohne Namen (niemand im Raum) nicht sichern
        try { const n = MO._mgs_export_save(s); if (!n) continue; const p = MO._mgs_save_ptr(), u = M.HEAPU8.slice(p, p + n), h = this.hash(u);
          if (this.last[s] !== h) out.push({ seat: s, data: u, h }); } catch (e) {}
      }
      return out;
    },
    flush(sync) {
      const L = this.grab(); if (!L.length) return;
      if (sync) { try { ipcRenderer.sendSync("gba-save-sync", L.map(x => ({ seat: x.seat, data: x.data }))); } catch (e) {} }
      else L.forEach(x => ipcRenderer.send("gba-save", x.seat, x.data));
      L.forEach(x => { this.last[x.seat] = x.h; });
    }
  };
  if (isHost) window.addEventListener("beforeunload", () => { SAVE.flush(true); for (const c of HOSTCONNS) { try { c.send({ type: "zl-bye" }); } catch (e) {} } });

  // =====================================================================================================
  // 5. Steuerung: Controller + Tastatur liest nur noch der Launcher
  // =====================================================================================================
  const GBA = { A: 1, B: 2, Select: 4, Start: 8, Rechts: 16, Links: 32, Hoch: 64, Runter: 128, R: 256, L: 512 };
  const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15, guide: 16 };
  const PADMAP = CONF.pad && typeof CONF.pad === "object" ? CONF.pad : { A: "b", B: "a", L: "lb", R: "rb", Start: "start", Select: "back", Hoch: "up", Runter: "down", Links: "left", Rechts: "right" };
  const realPads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  try { Object.defineProperty(Navigator.prototype, "getGamepads", { configurable: true, writable: true, value: function () { return []; } }); } catch (e) {}
  let TESTPADS = null; // nur für eigene Tests (simulierter Controller)
  const focused = () => !!TESTPADS || (document.hasFocus() && !document.hidden);
  let padName = "";
  function padMask() {
    if (!focused()) return 0;
    let pads = []; try { pads = Array.from((TESTPADS || realPads()) || []).filter(g => g && g.connected); } catch (e) {}
    if (!pads.length) { padName = ""; return 0; }
    const std = pads.filter(g => g.mapping === "standard"); if (std.length) pads = std; // virtuelle Doppel-Controller stören nicht: alle Tasten werden zusammengefasst
    padName = pads[0].id || "Controller";
    let mask = 0;
    for (const gp of pads) {
      const on = n => { if (n in BTN) { const b = gp.buttons[BTN[n]]; return !!(b && (b.pressed || b.value > 0.5)); } const m = /^([lr])([xy])([+-])$/.exec(n || ""); if (m) { const v = gp.axes[(m[1] === "r" ? 2 : 0) + (m[2] === "y" ? 1 : 0)] || 0; return m[3] === "+" ? v > 0.5 : v < -0.5; } return false; };
      for (const k in GBA) if (PADMAP[k] && on(PADMAP[k])) mask |= GBA[k];
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0; // linker Stick immer zusätzlich für die Richtungen
      if (ax < -0.5) mask |= GBA.Links; if (ax > 0.5) mask |= GBA.Rechts; if (ay < -0.5) mask |= GBA.Hoch; if (ay > 0.5) mask |= GBA.Runter;
    }
    return mask;
  }
  // Tastatur (e.code = Position der Taste, unabhängig von QWERTZ/QWERTY): Y auf deutscher Tastatur = KeyZ
  const KB = { ArrowUp: 64, KeyW: 64, ArrowDown: 128, KeyS: 128, ArrowLeft: 32, KeyA: 32, ArrowRight: 16, KeyD: 16, KeyX: 1, KeyK: 1, KeyZ: 2, KeyY: 2, KeyJ: 2, KeyQ: 512, KeyE: 256, Enter: 8, NumpadEnter: 8, Backspace: 4, ShiftRight: 4 };
  const pressed = new Set();
  function kbMask() { let m = 0; pressed.forEach(c => { m |= KB[c] || 0; }); return m; }
  function inputChanged() { if (isHost) hostKeys(); else guestKeys(false); UI.keys(); }
  function kbEvent(e, down) {
    const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (down && !e.repeat) { if (e.code === "F11") UI.full(); else if (e.code === "F1") UI.help(); else if (e.code === "Escape") { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); UI.help(false); } }
    if (KB[e.code]) { if (down) pressed.add(e.code); else pressed.delete(e.code); const k = kbMask(); if (k !== KEYS.kb) { KEYS.kb = k; inputChanged(); } e.preventDefault(); }
    else if (/^(Tab|F\d+|Escape|Space)$/.test(e.code)) e.preventDefault();
    e.stopImmediatePropagation(); // die Seite bekommt keine Tasten: kein Turbo/Pause/Laden von Spielständen aus Versehen
  }
  window.addEventListener("keydown", e => kbEvent(e, true), true);
  window.addEventListener("keyup", e => kbEvent(e, false), true);
  window.addEventListener("blur", () => { pressed.clear(); KEYS.kb = 0; KEYS.pad = 0; inputChanged(); });
  let padLogged = false;
  setInterval(() => {
    const m = padMask();
    if (m !== KEYS.pad) { KEYS.pad = m; if (m && !padLogged) { padLogged = true; LOG("Controller erkannt (" + padName.slice(0, 60) + "), steuert Spieler " + (MY_SEAT + 1)); } inputChanged(); }
  }, 8);
  // Gast: Tasten an den Host. Bei jeder Änderung sofort über beide Kanäle (schnell + sicher), dann noch 3x im 8-ms-Takt
  // über den schnellen Kanal (falls ein Paket verloren geht), danach alle 100 ms der aktuelle Stand als Lebenszeichen.
  let real = null, origSend = null;
  const INP = { seq: 0, k: -1, burst: 0, last: 0 };
  function guestKeys(force) {
    if (isHost) return; const c = GUEST.conn; if (!c || !c.open) return;
    const k = (KEYS.pad | KEYS.kb) & 0x3FF, now = performance.now();
    if (k !== INP.k) { INP.k = k; INP.seq++; INP.burst = 3; c.sendIn(INP.seq, k); c.send({ type: "zl-in", seq: INP.seq, k }); INP.last = now; return; }
    if (INP.burst > 0) { INP.burst--; c.sendIn(INP.seq, k); INP.last = now; return; }
    if (force === "rel") { c.send({ type: "zl-in", seq: INP.seq, k }); return; }
    if (force || now - INP.last >= 100) { c.sendIn(INP.seq, k); INP.last = now; }
  }
  if (!isHost) { setInterval(() => guestKeys(false), 8); setInterval(() => guestKeys("rel"), 1000); }

  // =====================================================================================================
  // 6. Host: Bild + Ton pro Mitspieler als Stream
  // =====================================================================================================
  const SEND = {}, DISP = {};
  function seatCanvas(s) { // 240x160-Bild eines Spielers (eigene Anzeige + Quelle für den Stream)
    let d = DISP[s]; if (d) return d;
    const c = document.createElement("canvas"); c.width = 240; c.height = 160; c.className = "zl-cv";
    d = DISP[s] = { canvas: c, ctx: c.getContext("2d", { alpha: false }), img: null }; d.img = d.ctx.createImageData(240, 160); return d;
  }
  function seatOut(s) {
    let o = SEND[s]; if (o) return o;
    o = SEND[s] = { active: false, conn: null, frames: 0 };
    o.big = document.createElement("canvas"); o.big.width = 480; o.big.height = 320; // doppelte Größe: Pixelkanten bleiben im Video scharf
    o.bctx = o.big.getContext("2d", { alpha: false }); o.bctx.imageSmoothingEnabled = false;
    // Bild direkt in den Stream schreiben (kein Warten auf das nächste Neuzeichnen des Fensters), sonst über captureStream
    if (typeof MediaStreamTrackGenerator === "function" && typeof VideoFrame === "function" && !CONF.noGen) { try { o.vtrack = new MediaStreamTrackGenerator({ kind: "video" }); o.writer = o.vtrack.writable.getWriter(); } catch (e) { o.writer = null; } }
    if (!o.writer) o.vtrack = o.big.captureStream(0).getVideoTracks()[0];
    audioReady(); if (AUD.ctx) { o.dest = AUD.ctx.createMediaStreamDestination(); o.atrack = o.dest.stream.getAudioTracks()[0]; audioNode(s, 40, n => n.connect(o.dest)); }
    return o;
  }
  function frameLoop() { requestAnimationFrame(frameLoop); renderVideo(); }
  function renderVideo() {
    if (!M || !VID_DIRTY) return; VID_DIRTY = false;
    for (let s = 0; s < PLAYERS; s++) {
      const out = SEND[s] && SEND[s].active, show = s === 0 || UI.thumbs;
      if (!out && !show) continue;
      try {
        const ptr = MO._mgs_get_video(s); if (!ptr) continue;
        const w = (MO._mgs_get_video_width && MO._mgs_get_video_width(s)) || 240, h = (MO._mgs_get_video_height && MO._mgs_get_video_height(s)) || 160;
        const d = seatCanvas(s);
        if (d.canvas.width !== w || d.canvas.height !== h) { d.canvas.width = w; d.canvas.height = h; d.img = d.ctx.createImageData(w, h); }
        d.img.data.set(M.HEAPU8.subarray(ptr, ptr + w * h * 4)); d.ctx.putImageData(d.img, 0, 0);
        if (TLOG) { const px = d.img.data, o2 = (80 * w + 12) * 4; let sig = 0; for (let i = 0; i < 10; i++) sig = sig * 2 + (px[o2 + i * 96] > 128 ? 1 : 0); if (sig !== d.sig) { d.sig = sig; TLOG.push(["px", performance.timeOrigin + performance.now(), s, sig]); } }
        if (out) { const o = SEND[s]; o.bctx.drawImage(d.canvas, 0, 0, o.big.width, o.big.height);
          if (o.writer) { if (o.writer.desiredSize === null || o.writer.desiredSize > 0) { const vf = new VideoFrame(o.big, { timestamp: Math.round(performance.now() * 1000) }); o.writer.write(vf).catch(() => { try { vf.close(); } catch (x) {} }); } else o.skipped = (o.skipped || 0) + 1; }
          else if (o.vtrack.requestFrame) o.vtrack.requestFrame();
          o.frames++; }
      } catch (e) {}
    }
  }
  if (isHost) requestAnimationFrame(frameLoop);
  async function tune(sender, enc, pref) {
    try { const p = sender.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      Object.assign(p.encodings[0], enc, { networkPriority: "high", priority: "high" }); if (pref) p.degradationPreference = pref; await sender.setParameters(p); } catch (e) { LOG("Stream-Einstellung: " + e.message); }
  }
  const HOSTMEDIA = {
    attach(conn) {
      const s = conn.__player; if (!Number.isInteger(s) || s < 1 || !conn.pc) return;
      const tr = conn.pc.getTransceivers(), kind = k => tr.find(t => t.receiver && t.receiver.track && t.receiver.track.kind === k);
      const vt = kind("video"), at = kind("audio");
      if (!vt || !at || !M) { LOG("Spieler " + (s + 1) + ": Bild/Ton laufen über die Seite (Reserve" + (M ? ", Mitspieler ohne Stream" : ", Spiel-Kern unbekannt") + ")"); return; }
      const o = seatOut(s);
      conn.__zlMedia = true; o.conn = conn; o.active = true; o.frames = 0;
      Promise.all([vt.sender.replaceTrack(o.vtrack), o.atrack ? at.sender.replaceTrack(o.atrack) : null]).then(() => {
        try { o.vtrack.contentHint = "motion"; } catch (e) {}
        tune(vt.sender, { maxBitrate: 3000000, maxFramerate: 60, scaleResolutionDownBy: 1 }, "maintain-framerate"); // flüssig vor scharf, wenn die Leitung eng wird
        tune(at.sender, { maxBitrate: 128000 });
        LOG("Spieler " + (s + 1) + " (" + NAMES[s] + "): Bild und Ton laufen als Stream");
      }).catch(e => LOG("Stream für Spieler " + (s + 1) + " fehlgeschlagen: " + e.message));
      conn.on("close", () => { if (o.conn === conn) { o.active = false; o.conn = null; LOG("Spieler " + (s + 1) + " getrennt"); } });
      UI.update();
    }
  };

  // =====================================================================================================
  // 7. Gast: Stream empfangen und anzeigen
  // =====================================================================================================
  const GUEST = {
    conn: null, video: null, audio: null, frames: 0, lastFrame: 0, roster: null, fps: 0,
    hostId: null, rj: null, joined: false, reconnecting: false, retry: 0, lostAt: 0, _rt: null,
    rjKey(h) { return "zl-rj:" + h + ":" + MY_SEAT; }, // pro Host-Sitzung und Platz (mehrere Gast-Fenster auf einem PC stören sich nicht)
    setRejoin(seat, key) { const first = !this.rj; this.rj = { seat, key }; try { localStorage.setItem(this.rjKey(this.hostId), JSON.stringify({ seat, key, t: Date.now() })); } catch (e) {} if (first) LOG("Platz " + (seat + 1) + " gesichert: bei einem Abbruch verbinde ich automatisch neu"); },
    storedRejoin(h) { try { const o = JSON.parse(localStorage.getItem(this.rjKey(h)) || "null"); if (o && o.seat === MY_SEAT && typeof o.key === "string" && Date.now() - o.t < 12 * 3600e3) return o; } catch (e) {} return null; },
    bindConn(conn) {
      conn.on("open", () => { if (conn.rejoin && this.rj) conn.send({ type: "zl-rejoin", seat: this.rj.seat, key: this.rj.key }); });
      conn.on("close", () => { if (conn._replaced || this.conn !== conn) return; this.lost("Verbindung getrennt"); });
    },
    lost(why) {
      if (this.reconnecting || this.ended || !this.rj || !this.hostId) return; // vor dem ersten Beitritt gilt die normale Fehlermeldung
      this.reconnecting = true; this.retry = 0; this.lostAt = Date.now(); INP.k = -1;
      LOG("Verbindung zum Host verloren (" + why + "), verbinde automatisch neu …"); say("guest-lost", why);
      this.again();
    },
    again() {
      if (!this.reconnecting) return;
      if (Date.now() - this.lostAt > 180000) { this.reconnecting = false; LOG("Wiederverbinden nach 3 Minuten aufgegeben"); UI.problem("Die Verbindung zum Host ist weg und kam nicht wieder. Ist das Four-Swords-Fenster beim Host noch offen? Du kannst das Spiel im Launcher-Raum mit „Fenster wieder öffnen“ neu betreten."); return; }
      this.retry++; if (this.retry === 1 || this.retry % 5 === 0) LOG("Wiederverbinden, Versuch " + this.retry);
      UI.stage("Verbindung verloren. Verbinde neu … (Versuch " + this.retry + ")", "Dein Platz als Spieler " + (MY_SEAT + 1) + " bleibt frei. Sobald die Leitung wieder steht, bist du automatisch zurück im Spiel."); UI.update();
      if (!LASTPEER) return;
      const c = LASTPEER.connect(this.hostId, { zlRejoin: true });
      clearTimeout(this._rt); this._rt = setTimeout(() => { if (this.reconnecting && this.conn === c && !c._welcomed) { c._replaced = true; c.close(); this.again(); } }, Math.min(15000, 5000 + this.retry * 1500));
    },
    rejoined(m) {
      const c = this.conn; if (c) c._welcomed = true; clearTimeout(this._rt);
      const was = this.reconnecting; this.reconnecting = false; this.retry = 0; UI.prob = null; this.joined = true;
      LOG(was ? "Wieder mit dem Host verbunden, nach " + Math.round((Date.now() - this.lostAt) / 100) / 10 + " s" : "Beim Host als Spieler " + (Number(m.seat) + 1) + " zurückgemeldet");
      say("guest-back", null); UI.stage(this.frames ? null : "Verbunden. Warte auf das Bild vom Host …");
      if (c && c.rejoinHello) c.emit("data", { type: "welcome", player: Number(m.seat), players: Number(m.players) || PLAYERS, session: "" });
      INP.k = -1; guestKeys(true); UI.update();
    },
    denied(why) {
      const c = this.conn; LOG("Wiederbeitritt abgelehnt: " + why);
      try { localStorage.removeItem(this.rjKey(this.hostId)); } catch (e) {} this.rj = null;
      if (c && c.rejoinHello && c._origHello) { c.rejoinHello = false; c.send(c._origHello); return; }
      this.reconnecting = false; UI.problem("Der Host kennt diesen Platz nicht mehr (" + why + "). Er hat das Spiel vermutlich neu gestartet. Tritt im Launcher-Raum neu bei.");
    },
    track(e) {
      const t = e.track;
      try { e.receiver.jitterBufferTarget = t.kind === "video" ? 0 : null; } catch (x) {}
      try { if (t.kind === "video") e.receiver.playoutDelayHint = 0; } catch (x) {}
      UI.build();
      if (t.kind === "video") { const v = this.video = UI.video(); v.srcObject = new MediaStream([t]); v.play().catch(() => {}); this.watch(v); }
      else { const a = this.audio = UI.audio(); a.srcObject = new MediaStream([t]); a.volume = AUD.vol; a.play().catch(() => {}); }
    },
    watch(v) {
      if (!v.requestVideoFrameCallback) return;
      let n = 0, t0 = performance.now();
      const cb = () => { this.frames++; n++; this.lastFrame = performance.now(); if (this.frames === 1) { LOG("Erstes Bild vom Host angekommen"); UI.stage(null); } const now = performance.now(); if (now - t0 >= 1000) { this.fps = Math.round(n * 1000 / (now - t0)); n = 0; t0 = now; } v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb);
    }
  };

  // =====================================================================================================
  // 8. Oberfläche
  // =====================================================================================================
  const TH = Object.assign({ bg: "#0B1110", surf: "#131F1D", elev: "#18302B", acc: "#56E3B4", onAcc: "#0B211B", tx: "#F2F5EF", tx2: "#B0C7BD" }, CONF.theme || {});
  const COL = ["#D9443C", "#3C78D9", "#2E9E5B", "#E08A1E"];
  const PADNAME = { a: "A (unten)", b: "B (rechts)", x: "X (links)", y: "Y (oben)", lb: "LB", rb: "RB", lt: "LT", rt: "RT", back: "Back/Select", start: "Start", ls: "linker Stick (drücken)", rs: "rechter Stick (drücken)", up: "Steuerkreuz hoch", down: "Steuerkreuz runter", left: "Steuerkreuz links", right: "Steuerkreuz rechts", guide: "Home" };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CSS = `
  html.zl-on body > *:not(#zl-root){position:fixed!important;left:-10000px!important;top:0!important;opacity:0!important;pointer-events:none!important}
  html.zl-on, html.zl-on body{background:${TH.bg}!important;overflow:hidden!important}
  #zl-root{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:${TH.bg};color:${TH.tx};font:14px/1.4 "Segoe UI",system-ui,sans-serif;user-select:none}
  #zl-top{display:flex;align-items:center;gap:12px;padding:8px 14px;background:${TH.surf};border-bottom:1px solid ${TH.elev};flex:0 0 auto}
  #zl-top .br{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;white-space:nowrap}#zl-top .br small{font-weight:600;color:${TH.tx2};font-size:12px;letter-spacing:.08em;text-transform:uppercase}
  #zl-top .sp{flex:1}
  .zl-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:${TH.elev};color:${TH.tx};font-size:12.5px;white-space:nowrap}
  .zl-chip.ok{box-shadow:inset 0 0 0 1px #2E9E5B}.zl-chip.warn{box-shadow:inset 0 0 0 1px #E08A1E}.zl-chip.bad{box-shadow:inset 0 0 0 1px #D9443C}
  .zl-dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex:0 0 auto}
  .zl-tag{font-size:11px;font-weight:700;color:#fff;border-radius:6px;padding:1px 7px}
  #zl-top button{background:${TH.elev};color:${TH.tx};border:0;border-radius:8px;padding:6px 11px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
  #zl-top button:hover{background:${TH.acc};color:${TH.onAcc}}
  #zl-top button.on{background:${TH.acc};color:${TH.onAcc}}
  #zl-vol{display:flex;align-items:center;gap:6px;color:${TH.tx2};font-size:12px}#zl-vol input{width:90px;accent-color:${TH.acc}}
  #zl-main{flex:1;display:flex;min-height:0}
  #zl-stage{flex:1;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;overflow:hidden}
  #zl-screen{position:relative;background:#000;border-radius:6px;box-shadow:0 0 0 3px var(--pc),0 10px 40px rgba(0,0,0,.6)}
  #zl-screen canvas,#zl-screen video{display:block;width:100%;height:100%;image-rendering:pixelated;background:#000;border-radius:6px}
  #zl-screen .zl-tag{position:absolute;right:8px;bottom:8px;opacity:.9}
  #zl-msg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(560px,80%);background:rgba(10,14,13,.9);border:1px solid ${TH.elev};border-radius:12px;padding:16px 20px;text-align:center;font-size:15px;line-height:1.5}
  #zl-msg[hidden]{display:none}#zl-msg small{display:block;color:${TH.tx2};font-size:12.5px;margin-top:6px}
  #zl-banner{position:absolute;left:50%;top:12px;transform:translateX(-50%);background:rgba(10,14,13,.85);border:1px solid ${TH.elev};border-radius:999px;padding:5px 14px;font-size:12.5px;color:${TH.tx2};white-space:nowrap}
  #zl-banner[hidden]{display:none}
  #zl-side{flex:0 0 232px;background:${TH.surf};border-left:1px solid ${TH.elev};padding:12px;overflow:auto;display:flex;flex-direction:column;gap:8px}
  #zl-side h3{margin:0 0 2px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${TH.tx2}}
  #zl-plist{display:flex;flex-direction:column;gap:8px}
  .zl-pl{background:${TH.elev};border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
  .zl-pl .r{display:flex;align-items:center;gap:8px}.zl-pl .n{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .zl-pl .s{font-size:12px;color:${TH.tx2}}.zl-pl.off{opacity:.55}
  .zl-pl canvas{width:100%;aspect-ratio:3/2;image-rendering:pixelated;border-radius:4px;background:#000}
  #zl-keys{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto;padding-top:8px}
  #zl-keys span{font-size:11px;padding:2px 6px;border-radius:5px;background:${TH.bg};color:${TH.tx2}}#zl-keys span.on{background:${TH.acc};color:${TH.onAcc}}
  #zl-help{position:absolute;right:16px;top:12px;width:min(420px,70%);background:${TH.surf};border:1px solid ${TH.elev};border-radius:12px;padding:14px 16px;box-shadow:0 12px 40px rgba(0,0,0,.5);z-index:3}
  #zl-help[hidden]{display:none}#zl-help h4{margin:8px 0 4px;font-size:13px;color:${TH.acc}}#zl-help h4:first-child{margin-top:0}#zl-help table{width:100%;border-collapse:collapse;font-size:12.5px}#zl-help td{padding:2px 4px;border-bottom:1px solid ${TH.elev}}#zl-help td:first-child{font-weight:700;width:80px}
  #zl-help p{margin:6px 0 0;font-size:12px;color:${TH.tx2}}
  #zl-root.idle #zl-stage{cursor:none}
  #zl-root.full #zl-side,#zl-root.full #zl-top{display:none}
  `;
  const TRI = '<svg width="20" height="18" viewBox="0 0 20 18"><path fill="#FFD16B" d="M10 0l5 9H5zM5 9l5 9H0zm10 0l5 9H10z"/></svg>';
  const UI = {
    root: null, el: {}, thumbs: false, msg: undefined, sub: null, prob: null,
    build() {
      if (this.root || !document.body || !document.head) return;
      const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
      document.documentElement.classList.add("zl-on");
      const r = this.root = document.createElement("div"); r.id = "zl-root";
      r.innerHTML = `<header id="zl-top"><div class="br">${TRI}<span>Four Swords</span><small>Online</small></div>
        <span class="zl-chip" id="zl-me"></span><span class="zl-chip" id="zl-net"></span><div class="sp"></div>
        <label id="zl-vol" title="Lautstärke">Ton <input type="range" min="0" max="100" value="100"></label>
        ${isHost ? '<button id="zl-bthumb" title="Bildschirme der Mitspieler rechts klein anzeigen">Mitspieler-Bilder</button>' : ""}
        <button id="zl-bhelp" title="F1">Steuerung</button><button id="zl-bfull" title="F11">Vollbild</button></header>
        <div id="zl-main"><section id="zl-stage"><div id="zl-screen"><span class="zl-tag"></span></div><div id="zl-banner" hidden></div><div id="zl-msg" hidden></div><div id="zl-help" hidden></div></section>
        <aside id="zl-side"><h3>Spieler</h3><div id="zl-plist"></div><div id="zl-keys"></div></aside></div>`;
      document.body.appendChild(r);
      ["me", "net", "screen", "msg", "banner", "help", "plist", "keys", "stage"].forEach(k => { this.el[k] = r.querySelector("#zl-" + k); });
      const scr = this.el.screen; scr.style.setProperty("--pc", COL[MY_SEAT]); const tg = scr.querySelector(".zl-tag"); tg.textContent = "P" + (MY_SEAT + 1); tg.style.background = COL[MY_SEAT];
      if (isHost) scr.insertBefore(seatCanvas(0).canvas, tg);
      r.querySelector("#zl-vol input").addEventListener("input", e => setVolume(Number(e.target.value) / 100));
      r.querySelector("#zl-bfull").addEventListener("click", () => this.full());
      r.querySelector("#zl-bhelp").addEventListener("click", () => this.help());
      const bt = r.querySelector("#zl-bthumb"); if (bt) bt.addEventListener("click", () => { this.thumbs = !this.thumbs; bt.classList.toggle("on", this.thumbs); this.update(); });
      this.el.help.innerHTML = this.helpHtml();
      let idle; const wake = () => { r.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => r.classList.add("idle"), 2500); };
      r.addEventListener("mousemove", wake); wake();
      document.addEventListener("fullscreenchange", () => { r.classList.toggle("full", !!document.fullscreenElement); setTimeout(() => this.layout(), 50); });
      window.addEventListener("resize", () => this.layout());
      this.stage(this.msg === undefined ? (isHost ? "Spiel wird geladen …" : "Verbinde …") : this.msg, this.sub);
      this.layout(); this.update(); this.keys();
    },
    video() { this.build(); let v = this.el.screen.querySelector("video"); if (!v) { v = document.createElement("video"); v.autoplay = true; v.muted = true; v.playsInline = true; this.el.screen.insertBefore(v, this.el.screen.firstChild); } return v; },
    audio() { let a = document.getElementById("zl-audio"); if (!a) { a = document.createElement("audio"); a.id = "zl-audio"; a.autoplay = true; (this.root || document.documentElement).appendChild(a); } return a; },
    layout() {
      if (!this.root) return; const s = this.el.stage.getBoundingClientRect(), pad = 24;
      let k = Math.min((s.width - pad * 2) / 240, (s.height - pad * 2) / 160); if (k >= 3) k = Math.floor(k); k = Math.max(1, k);
      this.el.screen.style.width = Math.round(240 * k) + "px"; this.el.screen.style.height = Math.round(160 * k) + "px";
    },
    stage(text, sub) { this.msg = text; this.sub = sub || null; if (!this.root) return; const m = this.el.msg; if (!text) { m.hidden = true; return; } m.hidden = false; m.innerHTML = esc(text) + (sub ? "<small>" + esc(sub) + "</small>" : ""); },
    problem(why) { this.prob = why; this.stage(why, "Tipp: Prüfe im Launcher unter Online → Relais-Server mit „Testen“, ob der Relais-Server klappt."); this.update(); },
    full() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {}); },
    help(show) { if (!this.root) return; const h = this.el.help; h.hidden = show === undefined ? !h.hidden : !show; },
    helpHtml() {
      const rows = [["A", "A"], ["B", "B"], ["L", "L"], ["R", "R"], ["Start", "Start"], ["Select", "Select"], ["Hoch", "↑"], ["Runter", "↓"], ["Links", "←"], ["Rechts", "→"]];
      return "<h4>Controller</h4><table>" + rows.map(([k, l]) => "<tr><td>" + l + "</td><td>" + esc(PADNAME[PADMAP[k]] || PADMAP[k] || "–") + "</td></tr>").join("") + "</table>" +
        "<p>Belegung wie im Launcher unter Einstellungen → Controller → GBA. Der linke Stick steuert immer mit.</p>" +
        "<h4>Tastatur</h4><table><tr><td>Bewegen</td><td>Pfeiltasten oder W A S D</td></tr><tr><td>A / B</td><td>X / Y (oder K / J)</td></tr><tr><td>L / R</td><td>Q / E</td></tr><tr><td>Start</td><td>Enter</td></tr><tr><td>Select</td><td>Rücktaste</td></tr><tr><td>Fenster</td><td>F11 Vollbild · F1 diese Hilfe</td></tr></table>" +
        "<p>Eingaben zählen nur, solange dieses Fenster im Vordergrund ist.</p>";
    },
    keys() { if (!this.root) return; const k = (KEYS.pad | KEYS.kb) >>> 0, L = [["A", 1], ["B", 2], ["L", 512], ["R", 256], ["Start", 8], ["Select", 4], ["↑", 64], ["↓", 128], ["←", 32], ["→", 16]];
      this.el.keys.innerHTML = L.map(([n, b]) => '<span class="' + (k & b ? "on" : "") + '">' + n + "</span>").join(""); },
    update() {
      if (!this.root) return;
      this.el.me.innerHTML = '<span class="zl-dot" style="background:' + COL[MY_SEAT] + '"></span>Du: Spieler ' + (MY_SEAT + 1) + (isHost ? " (Host)" : "");
      const live = Array.from(HOSTCONNS).filter(c => c.open && Number.isInteger(c.__player));
      let net = "", cls = "";
      if (isHost) { net = live.length ? live.length + " von " + (PLAYERS - 1) + " Mitspieler" + (PLAYERS - 1 === 1 ? "" : "n") + " verbunden" : "Warte auf Mitspieler"; cls = live.length >= PLAYERS - 1 ? "ok" : "warn"; }
      else { const c = GUEST.conn; if (this.prob) { net = "Keine Verbindung"; cls = "bad"; } else if (c && c.open) { net = "Verbunden" + (c.rtt != null ? " · " + Math.round(c.rtt) + " ms" : "") + (c.route ? " · " + c.route : ""); cls = c.rtt != null && c.rtt > 150 ? "warn" : "ok"; } else { net = "Verbinde …"; cls = "warn"; } }
      this.el.net.className = "zl-chip " + cls; this.el.net.textContent = net;
      const rows = [];
      for (let s = 0; s < PLAYERS; s++) {
        let state = "", on = true;
        const r = !isHost && GUEST.roster ? GUEST.roster.find(x => x.seat === s) : null;
        if (isHost) {
          if (s === 0) state = "Host · du";
          else { const c = live.find(x => x.__player === s); on = !!c; state = c ? "verbunden" + (c.rtt != null ? " · " + Math.round(c.rtt) + " ms" : "") + (c.route === "über Relais-Server" ? " · Relais" : "") : (CONF.names && CONF.names[s] ? "verbindet …" : "frei"); }
        } else if (s === 0) state = "Host";
        else if (s === MY_SEAT) state = "du" + (GUEST.conn && GUEST.conn.rtt != null ? " · " + Math.round(GUEST.conn.rtt) + " ms" : "");
        else if (r) { on = r.on; state = r.on ? "verbunden" + (r.ping != null ? " · " + r.ping + " ms" : "") : "verbindet …"; }
        const name = (r && r.name) || NAMES[s];
        rows.push('<div class="zl-pl' + (on ? "" : " off") + '" data-s="' + s + '"><div class="r"><span class="zl-tag" style="background:' + COL[s] + '">P' + (s + 1) + '</span><span class="n">' + esc(name) + '</span></div><div class="s">' + esc(state) + "</div></div>");
      }
      this.el.plist.innerHTML = rows.join("");
      if (isHost && this.thumbs) for (let s = 1; s < PLAYERS; s++) { const box = this.el.plist.querySelector('[data-s="' + s + '"]'); if (box) box.appendChild(seatCanvas(s).canvas); }
      const b = this.el.banner;
      if (isHost && ROM_OK && live.length < PLAYERS - 1) { b.hidden = false; b.textContent = "Die Einladungen gehen automatisch über den Raum an deine Mitspieler (" + live.length + " / " + (PLAYERS - 1) + " da)."; } else b.hidden = true;
    }
  };
  if (!isHost) setInterval(() => { // tote Leitung erkennen: vom Host kommt sonst alle 2 s etwas
    const c = GUEST.conn; if (!c || !c.open || GUEST.reconnecting || !c.lastRx) return;
    if (performance.now() - c.lastRx > 6000) { LOG("Seit 6 s nichts mehr vom Host angekommen"); c.close(); }
  }, 1000);
  const domReady = () => UI.build();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", domReady); else domReady();
  setInterval(() => UI.update(), 1000);

  // =====================================================================================================
  // 9. Messwerte: Ping, Bildrate, Ton (alle 2 s für die Anzeige, alle 10 s ins Protokoll)
  // =====================================================================================================
  let tick = 0; const PREV = new WeakMap();
  async function rtpStats(pc) {
    const out = { v: null, a: null, rtt: null };
    try { const st = await pc.getStats(); const p = PREV.get(pc) || {}, now = {};
      st.forEach(r => {
        if (r.type === "candidate-pair" && r.state === "succeeded" && (r.nominated || r.selected) && r.currentRoundTripTime != null) out.rtt = r.currentRoundTripTime * 1000;
        if ((r.type === "outbound-rtp" || r.type === "inbound-rtp") && (r.kind === "video" || r.kind === "audio")) {
          const b = r.type === "outbound-rtp" ? r.bytesSent : r.bytesReceived; now[r.id] = { b, t: r.timestamp };
          const pr = p[r.id], kbit = pr && r.timestamp > pr.t ? Math.round((b - pr.b) * 8 / (r.timestamp - pr.t)) : null;
          out[r.kind === "video" ? "v" : "a"] = { kbit, fps: r.framesPerSecond != null ? Math.round(r.framesPerSecond) : null, w: r.frameWidth, h: r.frameHeight, lost: r.packetsLost,
            jb: r.jitterBufferEmittedCount ? Math.round(r.jitterBufferDelay / r.jitterBufferEmittedCount * 1000) : null,
            conceal: r.totalSamplesReceived ? Math.round(1000 * (r.concealedSamples || 0) / r.totalSamplesReceived) / 10 : null, limit: r.qualityLimitationReason };
        }
      }); PREV.set(pc, now);
    } catch (e) {}
    return out;
  }
  const STATS = { last: null };
  setInterval(async () => {
    tick++;
    const conns = isHost ? Array.from(HOSTCONNS).filter(c => c.open) : (GUEST.conn && GUEST.conn.open ? [GUEST.conn] : []);
    conns.forEach(c => c.send({ type: "zl-ping", t: performance.now() }));
    if (isHost) {
      const seats = [{ seat: 0, name: NAMES[0], on: true }];
      for (let s = 1; s < PLAYERS; s++) { const c = conns.find(x => x.__player === s); seats.push({ seat: s, name: NAMES[s], on: !!c, ping: c && c.rtt != null ? Math.round(c.rtt) : null }); }
      conns.forEach(c => c.send({ type: "zl-st", seats }));
    }
    if (tick % 5 !== 0) return;
    const parts = [], data = [];
    for (const c of conns) {
      const r = await rtpStats(c.pc), who = isHost ? "Spieler " + ((c.__player | 0) + 1) : "Empfang vom Host"; data.push({ seat: c.__player, rtt: c.rtt, r });
      let t = who + ": Ping " + (c.rtt != null ? Math.round(c.rtt) : r.rtt != null ? Math.round(r.rtt) : "?") + " ms" + (c.route ? " (" + c.route + ")" : "");
      if (r.v) t += " · Bild " + (r.v.fps != null ? r.v.fps + " fps" : "?") + (r.v.w ? " " + r.v.w + "x" + r.v.h : "") + (r.v.kbit != null ? " " + r.v.kbit + " kbit/s" : "") + (r.v.jb != null ? " Puffer " + r.v.jb + " ms" : "") + (r.v.limit && r.v.limit !== "none" ? " gebremst durch " + r.v.limit : "") + (r.v.lost ? " verloren " + r.v.lost : "");
      if (r.a) t += " · Ton" + (r.a.kbit != null ? " " + r.a.kbit + " kbit/s" : "") + (r.a.jb != null ? " Puffer " + r.a.jb + " ms" : "") + (r.a.conceal != null ? " Lücken " + r.a.conceal + " %" : "");
      if (!isHost) t += " · angezeigt " + GUEST.fps + " fps";
      parts.push(t);
    }
    Object.keys(AUD.nodes).forEach(k => { const e = AUD.nodes[k]; if (e.node) e.node.port.postMessage({ stats: 1 }); if (e.stats) parts.push("Ton " + (k === "local" ? "eigener Lautsprecher" : "für Spieler " + (Number(k) + 1)) + ": Puffer " + Math.round(e.stats.ms) + " ms, Aussetzer " + e.stats.under + ", gekürzt " + e.stats.drop + ", Tempo " + (e.stats.adj * 100).toFixed(2) + " %"); });
    if (isHost && M) parts.push("Emulation: " + FRAMES + " Bilder bisher");
    STATS.last = { t: Date.now(), conns: data, audio: Object.fromEntries(Object.keys(AUD.nodes).map(k => [k, AUD.nodes[k].stats])), frames: FRAMES, guestFps: GUEST.fps };
    if (parts.length) LOG(parts.join("\n"));
  }, 2000);
  window.__zlStats = () => STATS.last;
  if (CONF.test) window.__zlTest = { TEST, SEATCONN, INP, GUEST, AUD, KEYS, DISP, SEND, HOSTCONNS, REMOTE, UI, M: () => M, MO: () => MO, setPads: p => { TESTPADS = p; }, frames: () => FRAMES, ain: () => AIN.slice(), tlog: () => TLOG.splice(0) };

  // =====================================================================================================
  // 10. Spieldatei aus dem Launcher liefern, Einladungen abfangen, Online-Sitzung automatisch starten
  // =====================================================================================================
  let romLoadedAt = 0;
  const origFetch = window.fetch;
  window.fetch = function (input) {
    const u = typeof input === "string" ? input : (input && input.url) || "";
    if (isHost && u.indexOf(ROM_MARK) >= 0) {
      return ipcRenderer.invoke("gba-rom").then(b => {
        if (!b) return new Response("", { status: 404, statusText: "Keine Spieldatei" });
        romLoadedAt = Date.now(); LOG("Spieldatei an die Seite geliefert (" + b.length + " Bytes)"); say("rom");
        return new Response(b, { status: 200, headers: { "Content-Type": "application/octet-stream" } });
      });
    }
    return origFetch.apply(this, arguments);
  };
  let inited = false;
  Object.defineProperty(window, "mgbaOnline", {
    configurable: true,
    get() { return real; },
    set(v) {
      real = v;
      if (!v || typeof v.init !== "function" || v.__zl) return;
      const init = v.init; v.__zl = true;
      if (typeof v.sendInput === "function") { origSend = v.sendInput; v.sendInput = function () { return true; }; } // Gast: Tasten schickt nur noch der Launcher
      if (typeof v.broadcastFrame === "function") { const bf = v.broadcastFrame; v.broadcastFrame = function () { for (const c of HOSTCONNS) if (c.open && !c.__zlMedia) return bf.apply(this, arguments); }; }
      if (typeof v.broadcastAudio === "function") { const ba = v.broadcastAudio; v.broadcastAudio = function (tagged) { if (!M) audioFeedTagged(tagged, 60); return ba.apply(this, arguments); }; }
      v.init = function (cb) {
        cb = cb || {};
        cb.audio = function (d) { if (!GUEST.audio) audioFeedTagged(d, 120); }; // Reserve, falls der Host keinen Stream schickt
        const oInput = cb.input; PAGE_INPUT = oInput ? (p, k) => oInput(p, k) : null; cb.input = function (player, keys) { if (MO && player >= 1 && player < PLAYERS) { setRemote(player, keys); return; } return oInput ? oInput.apply(this, arguments) : undefined; };
        const orig = cb.invites, st = cb.status;
        cb.invites = function (d) {
          LOG("Seite hat " + (d || []).filter(x => x && x.url).length + " Einladung(en) erzeugt"); try { ipcRenderer.send("gba-invites", (d || []).map(x => ({ player: Number(x.player), url: typeof x.url === "string" ? x.url : null }))); } catch (e) {}
          return orig ? orig.apply(this, arguments) : undefined;
        };
        cb.status = function (t) {
          LOG("Seite meldet: " + t); try { ipcRenderer.send("gba-status", { text: String(t || "").slice(0, 200) }); } catch (e) {}
          if (!isHost) { if (/connected as Player/i.test(t)) UI.stage("Verbunden. Warte auf das Bild vom Host …"); else if (/host disconnected/i.test(t)) { if (!GUEST.rj && !GUEST.reconnecting) UI.stage("Die Verbindung zum Host ist weg.", "Der Host hat das Fenster geschlossen oder die Verbindung ist abgebrochen."); } else if (/expired|invalid|rejected|already connected/i.test(t)) UI.problem("Der Host hat die Einladung abgelehnt: " + t); }
          UI.update(); return st ? st.apply(this, arguments) : undefined;
        };
        inited = true;
        return init.call(this, cb);
      };
    }
  });
  if (isHost) {
    const t0 = Date.now();
    const iv = setInterval(async () => {
      if (ROM_OK && UI.msg === "Spiel wird geladen …") UI.stage(null);
      if (Date.now() - t0 > 120000) { clearInterval(iv); LOG("Zeitüberschreitung: Spiel/Seite nicht rechtzeitig bereit (init " + inited + ", Spieldatei " + !!romLoadedAt + ")"); say("timeout"); UI.problem("Das Spiel ist nicht rechtzeitig gestartet."); return; }
      if (!inited || !real || !romLoadedAt || Date.now() - romLoadedAt < 2500) return;
      clearInterval(iv); UI.stage(null); UI.update();
      try { if (!real.isHost()) { LOG("Starte Online-Sitzung als Host …"); const inv = await real.startHost(false); LOG("Online-Sitzung: " + (inv ? "läuft" : "fehlgeschlagen")); say(inv ? "hosting" : "host-failed"); if (!inv) UI.problem("Die Online-Sitzung konnte nicht starten."); } } catch (e) { say("host-failed", String(e && e.message || e)); UI.problem("Die Online-Sitzung konnte nicht starten: " + (e && e.message || e)); }
      UI.update();
    }, 500);
  }
})();
