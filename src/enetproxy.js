// Eigener kleiner ENet-Endpunkt + zuverlässiger Datenstrom für den Tunnel (tunnel.js).
//
// Warum: Dolphin (Four Swords Adventures) und Azahar (Tri Force Heroes) sprechen ENet über UDP. ENet wirft einen Mitspieler
// raus, wenn seine Pakete einige Sekunden lang nicht bestätigt werden (Azahar ca. 5 s, Dolphin 30 s). Früher hat der Tunnel
// die UDP-Pakete einfach durchgereicht; bei einem WLAN-Aussetzer liefen damit die ENet-Uhren der Emulatoren ab.
// Jetzt endet ENet auf jeder Seite im Launcher selbst:
//   Gast-Emulator  <-ENet (127.0.0.1)->  Launcher des Gasts  ==Datenstrom über WebRTC==  Launcher des Hosts  <-ENet->  Host-Emulator
// Jeder Launcher bestätigt seinem Emulator sofort alles. Fällt die Leitung aus, merkt kein Emulator etwas davon: die Pakete
// warten im Launcher und kommen in der richtigen Reihenfolge an, sobald die Leitung wieder steht.
//
// Umgesetzt ist das ENet-Protokoll 1.3 (lsalzman/enet, MIT) so weit, wie die beiden Emulatoren es nutzen: Verbinden (als Server
// und als Client), Bestätigungen, zuverlässige Pakete mit Reihenfolge pro Kanal, Fragmente, Ping, Trennen. Unzuverlässige
// Pakete werden angenommen und weitergereicht; zum Emulator hin wird alles zuverlässig geschickt (beide Emulatoren schicken
// ohnehin alles zuverlässig). Keine Kompression, keine Prüfsumme (nutzen Dolphin und Azahar nicht).
"use strict";

// ---------------------------------------------------------------------------------------------------------------------
// ENet
// ---------------------------------------------------------------------------------------------------------------------
const CMD = { ACK: 1, CONNECT: 2, VERIFY: 3, DISCONNECT: 4, PING: 5, RELIABLE: 6, UNRELIABLE: 7, FRAGMENT: 8, UNSEQUENCED: 9, BANDWIDTH: 10, THROTTLE: 11, UFRAGMENT: 12 };
const SIZE = [0, 8, 48, 44, 8, 4, 6, 8, 24, 8, 12, 16, 24];
const F_ACK = 0x80, F_UNSEQ = 0x40, H_SENT = 0x8000, H_COMP = 0x4000, MAXPID = 0xFFF;
const MTU = 1392, HDR = 4, MAX_PACKET = 32 * 1024 * 1024;
const INFLIGHT_CMDS = 256, INFLIGHT_BYTES = 64 * 1024;
const PING_MS = 1000, DEAD_MS = 10000, SILENT_DEAD_MS = 15000, CONNECT_MS = 8000, DISC_MS = 3000;
const now16 = () => Date.now() & 0xFFFF;

let PEERS = new Set(), TIMER = null;
function track(p) { PEERS.add(p); if (!TIMER) { TIMER = setInterval(() => { const t = Date.now(); PEERS.forEach(x => x.tick(t)); }, 20); if (TIMER.unref) TIMER.unref(); } }
function untrack(p) { PEERS.delete(p); if (!PEERS.size && TIMER) { clearInterval(TIMER); TIMER = null; } }

class Peer {
  // role "server": der Emulator hat sich mit uns verbunden; role "client": wir verbinden uns mit dem Emulator
  constructor(sock, address, port, role, inPeerID) {
    Object.assign(this, { sock, address, port, role, inPeerID: inPeerID || 0, outPeerID: MAXPID, inSess: 0xFF, outSess: 0xFF, mtu: MTU, channelCount: 1,
      state: "new", sysSeq: 0, outSeq: [], inCh: [], sent: new Map(), queue: [], acks: [], inflightB: 0, rtt: 5,
      lastRecv: Date.now(), lastSendRel: Date.now(), closeAt: 0, discData: 0, flushSet: false, preQueue: [] });
    this.onConnect = null; this.onPacket = null; this.onClose = null;
    track(this);
  }
  setChannels(n) { this.channelCount = Math.max(1, Math.min(255, n | 0)); this.outSeq = new Array(this.channelCount).fill(0); this.inCh = Array.from({ length: this.channelCount }, () => ({ last: 0, buf: new Map(), asm: null })); }
  // ---- Senden ----
  _rel(cmd, ch, body) { // zuverlässiges Kommando bauen und einreihen
    let seq; if (ch === 0xFF) seq = this.sysSeq = (this.sysSeq + 1) & 0xFFFF; else seq = this.outSeq[ch] = (this.outSeq[ch] + 1) & 0xFFFF;
    const b = Buffer.allocUnsafe(4 + body.length); b[0] = cmd | F_ACK; b[1] = ch; b.writeUInt16BE(seq, 2); body.copy(b, 4);
    this.queue.push({ key: (ch << 16) | seq, b, sentAt: 0, tries: 0, firstAt: 0, cmd }); this._flushSoon();
  }
  send(ch, data) { // Paket an den Emulator (immer zuverlässig)
    if (this.state === "connecting" || this.state === "new") { this.preQueue.push([ch, data]); return true; }
    if (this.state !== "connected" || ch >= this.channelCount || data.length > MAX_PACKET) return false;
    const fl = this.mtu - HDR - 24;
    if (data.length <= fl) { const body = Buffer.allocUnsafe(2 + data.length); body.writeUInt16BE(data.length, 0); data.copy(body, 2); this._rel(CMD.RELIABLE, ch, body); return true; }
    const count = Math.ceil(data.length / fl), start = (this.outSeq[ch] + 1) & 0xFFFF;
    for (let i = 0, off = 0; off < data.length; i++, off += fl) {
      const len = Math.min(fl, data.length - off), body = Buffer.allocUnsafe(20 + len);
      body.writeUInt16BE(start, 0); body.writeUInt16BE(len, 2); body.writeUInt32BE(count, 4); body.writeUInt32BE(i, 8); body.writeUInt32BE(data.length, 12); body.writeUInt32BE(off, 16);
      data.copy(body, 20, off, off + len); this._rel(CMD.FRAGMENT, ch, body);
    }
    return true;
  }
  _flushSoon() { if (this.flushSet) return; this.flushSet = true; setImmediate(() => { this.flushSet = false; this.flush(); }); }
  _header() {
    const h = Buffer.allocUnsafe(HDR);
    h.writeUInt16BE((this.outPeerID & 0xFFF) | (this.outPeerID < MAXPID ? (this.outSess & 3) << 12 : 0) | H_SENT, 0); h.writeUInt16BE(now16(), 2); return h;
  }
  _dgram(parts) { if (!parts.length || this.state === "gone") return; try { this.sock.send(Buffer.concat([this._header()].concat(parts)), this.port, this.address); } catch (e) {} }
  flush(force) {
    if (this.state === "gone") return;
    const t = Date.now(), room = this.mtu - HDR; let parts = [], size = 0, n = 0;
    const put = b => { if (size + b.length > room || n >= 32) { this._dgram(parts); parts = []; size = 0; n = 0; } parts.push(b); size += b.length; n++; };
    for (const a of this.acks) put(a); this.acks = [];
    const rto = Math.max(40, this.rtt * 4 + 20);
    for (const c of this.sent.values()) if (force || t - c.sentAt >= Math.min(1000, rto * (1 << Math.min(5, c.tries - 1)))) { c.sentAt = t; c.tries++; put(c.b); }
    while (this.queue.length && this.sent.size < INFLIGHT_CMDS && this.inflightB + this.queue[0].b.length <= INFLIGHT_BYTES) {
      const c = this.queue.shift(); c.sentAt = c.firstAt = t; c.tries = 1; this.sent.set(c.key, c); this.inflightB += c.b.length; this.lastSendRel = t; put(c.b);
    }
    this._dgram(parts);
  }
  tick(t) {
    if (this.state === "gone") return;
    if (this.state === "connecting" && t - this.createdAt > CONNECT_MS) return this._gone("Emulator antwortet nicht", 0);
    if (this.state === "disconnecting" && t > this.closeAt) return this._gone(null, this.discData);
    if (this.state === "disc-later" && !this.sent.size && !this.queue.length) this._sendDisconnect(this.discData);
    if (this.state === "disc-later" && t > this.closeAt) this._sendDisconnect(this.discData);
    let oldest = Infinity; for (const c of this.sent.values()) if (c.firstAt < oldest) oldest = c.firstAt;
    if (oldest !== Infinity && t - oldest > DEAD_MS) return this._gone("Emulator antwortet nicht mehr", 0);
    if (this.state === "connected" && t - this.lastRecv > SILENT_DEAD_MS) return this._gone("Emulator ist still", 0);
    if (this.state === "connected" && !this.sent.size && !this.queue.length && t - this.lastSendRel > PING_MS) this._rel(CMD.PING, 0xFF, Buffer.alloc(0));
    if (this.sent.size) this.flush();
  }
  connect(channelCount, data) { // als Client
    this.setChannels(channelCount); this.state = "connecting"; this.createdAt = Date.now();
    this.connectID = Buffer.from(require("crypto").randomBytes(4));
    const b = Buffer.alloc(44); b.writeUInt16BE(this.inPeerID, 0); b[2] = 0xFF; b[3] = 0xFF; b.writeUInt32BE(MTU, 4); b.writeUInt32BE(65536, 8);
    b.writeUInt32BE(this.channelCount, 12); b.writeUInt32BE(0, 16); b.writeUInt32BE(0, 20); b.writeUInt32BE(5000, 24); b.writeUInt32BE(2, 28); b.writeUInt32BE(2, 32);
    this.connectID.copy(b, 36); b.writeUInt32BE(data >>> 0, 40);
    this.throttle = [5000, 2, 2]; this._rel(CMD.CONNECT, 0xFF, b);
  }
  accept(cmdBuf, off) { // als Server: CONNECT des Emulators annehmen (wie enet_protocol_handle_connect)
    const r = (o, n) => n === 2 ? cmdBuf.readUInt16BE(off + o) : n === 1 ? cmdBuf[off + o] : cmdBuf.readUInt32BE(off + o);
    const channelCount = r(16, 4); if (channelCount < 1 || channelCount > 255) return false;
    this.setChannels(channelCount); this.outPeerID = r(4, 2);
    this.connectID = Buffer.from(cmdBuf.subarray(off + 40, off + 44)); this.connectData = r(44, 4);
    let inc = r(6, 1) === 0xFF ? this.outSess : r(6, 1); inc = (inc + 1) & 3; if (inc === this.outSess) inc = (inc + 1) & 3; this.outSess = inc;
    let out = r(7, 1) === 0xFF ? this.inSess : r(7, 1); out = (out + 1) & 3; if (out === this.inSess) out = (out + 1) & 3; this.inSess = out;
    this.mtu = Math.max(576, Math.min(MTU, Math.min(4096, r(8, 4)))); const win = Math.max(4096, Math.min(65536, r(12, 4)));
    const b = Buffer.alloc(40); b.writeUInt16BE(this.inPeerID, 0); b[2] = inc; b[3] = out; b.writeUInt32BE(this.mtu, 4); b.writeUInt32BE(win, 8); b.writeUInt32BE(this.channelCount, 12);
    b.writeUInt32BE(0, 16); b.writeUInt32BE(0, 20); b.writeUInt32BE(r(28, 4), 24); b.writeUInt32BE(r(32, 4), 28); b.writeUInt32BE(r(36, 4), 32); this.connectID.copy(b, 36);
    this.state = "ack-connect"; this.createdAt = Date.now(); this._rel(CMD.VERIFY, 0xFF, b); return true;
  }
  disconnect(data) { // erst alles Offene abliefern, dann trennen (wie enet_peer_disconnect_later)
    if (this.state === "gone" || this.state === "disconnecting" || this.state === "disc-later") return;
    if (this.state !== "connected") return this._gone(null, data);
    this.state = "disc-later"; this.discData = data >>> 0; this.closeAt = Date.now() + DISC_MS; this.preQueue = [];
  }
  _sendDisconnect(data) {
    this.queue = []; this.sent.clear(); this.inflightB = 0; this.state = "disconnecting"; this.closeAt = Date.now() + 1000;
    const b = Buffer.alloc(4); b.writeUInt32BE(data >>> 0, 0); this._rel(CMD.DISCONNECT, 0xFF, b);
  }
  destroy() { if (this._srvGone) this._srvGone(); if (this.state === "connected") { this.state = "x"; const b = Buffer.alloc(8); b[0] = CMD.DISCONNECT | F_UNSEQ; b[1] = 0xFF; b.writeUInt32BE(0, 4); this._dgram([b]); } this.state = "gone"; untrack(this); }
  _gone(why, data) { if (this.state === "gone") return; const was = this.state; this.flush(); this.state = "gone"; untrack(this); if (this._srvGone) this._srvGone(); if (this.onClose) this.onClose(why, data >>> 0, was); }
  _connected() { this.state = "connected"; this.lastRecv = Date.now(); const q = this.preQueue; this.preQueue = []; if (this.onConnect) this.onConnect(); q.forEach(([c, d]) => this.send(c, d)); }
  // ---- Empfangen ----
  input(b) {
    if (this.state === "gone" || b.length < 2) return;
    const h = b.readUInt16BE(0); if (h & H_COMP) return; let off = 2, sentTime = null;
    if (h & H_SENT) { if (b.length < 4) return; sentTime = b.readUInt16BE(2); off = 4; }
    this.lastRecv = Date.now();
    while (off + 4 <= b.length) {
      const c = b[off], num = c & 0x0F, ch = b[off + 1], seq = b.readUInt16BE(off + 2), size = SIZE[num];
      if (!size || off + size > b.length) break;
      const at = off; off += size; let data = null;
      if (num === CMD.RELIABLE) { const n = b.readUInt16BE(at + 4); if (off + n > b.length) break; data = b.subarray(off, off + n); off += n; }
      else if (num === CMD.UNRELIABLE || num === CMD.UNSEQUENCED) { const n = b.readUInt16BE(at + 6); if (off + n > b.length) break; data = b.subarray(off, off + n); off += n; }
      else if (num === CMD.FRAGMENT || num === CMD.UFRAGMENT) { const n = b.readUInt16BE(at + 6); if (off + n > b.length) break; data = b.subarray(off, off + n); off += n; }
      if (!this._cmd(num, c, ch, seq, b, at, data)) break;
      if (this.state === "gone") return;
      if (c & F_ACK) { if (sentTime === null) break; const a = Buffer.allocUnsafe(8); a[0] = CMD.ACK; a[1] = ch; a.writeUInt16BE(seq, 2); a.writeUInt16BE(seq, 4); a.writeUInt16BE(sentTime, 6); this.acks.push(a); }
    }
    if (this.acks.length) this._flushSoon();
  }
  _cmd(num, c, ch, seq, b, at, data) {
    const st = this.state;
    switch (num) {
      case CMD.ACK: {
        const rs = b.readUInt16BE(at + 4), rt = b.readUInt16BE(at + 6), key = (ch << 16) | rs, cmd = this.sent.get(key);
        if (!cmd) return true;
        this.sent.delete(key); this.inflightB -= cmd.b.length;
        if (cmd.tries === 1) { const r = (now16() - rt) & 0xFFFF; if (r < 10000) this.rtt = this.rtt * 0.875 + r * 0.125; }
        if (cmd.cmd === CMD.VERIFY && st === "ack-connect") this._connected();
        else if (cmd.cmd === CMD.DISCONNECT && st === "disconnecting") this._gone(null, this.discData);
        else if (this.queue.length) this._flushSoon();
        return true;
      }
      case CMD.VERIFY: {
        if (st !== "connecting") return true;
        const g = o => b.readUInt32BE(at + o);
        if (!b.subarray(at + 40, at + 44).equals(this.connectID) || g(28) !== this.throttle[0] || g(32) !== this.throttle[1] || g(36) !== this.throttle[2]) { this._gone("Verbindung abgelehnt", 0); return false; }
        const ck = (0xFF << 16) | 1; const cc = this.sent.get(ck); if (cc) { this.sent.delete(ck); this.inflightB -= cc.b.length; }
        this.queue = this.queue.filter(q => q.cmd !== CMD.CONNECT);
        const n = g(16); if (n >= 1 && n < this.channelCount) this.channelCount = n;
        this.outPeerID = b.readUInt16BE(at + 4) & 0xFFF; this.inSess = b[at + 6]; this.outSess = b[at + 7];
        const m = Math.max(576, Math.min(4096, g(8))); if (m < this.mtu) this.mtu = m;
        this._connected(); return true;
      }
      case CMD.DISCONNECT: { const d = b.readUInt32BE(at + 4); if (c & F_ACK) { const a = Buffer.allocUnsafe(8); a[0] = CMD.ACK; a[1] = ch; a.writeUInt16BE(seq, 2); a.writeUInt16BE(seq, 4); a.writeUInt16BE(b.length >= 4 && (b.readUInt16BE(0) & H_SENT) ? b.readUInt16BE(2) : 0, 6); this.acks.push(a); }
        this._gone(st === "connected" || st === "disc-later" ? "Emulator hat getrennt" : null, d); return false; }
      case CMD.PING: case CMD.BANDWIDTH: case CMD.THROTTLE: case CMD.CONNECT: return true;
      case CMD.RELIABLE: case CMD.FRAGMENT: {
        if (st !== "connected" && st !== "disc-later") return st === "ack-connect" ? false : true;
        if (ch >= this.channelCount) return false;
        const C = this.inCh[ch], d = (seq - C.last) & 0xFFFF;
        if (d === 0 || d >= 0x8000 || C.buf.has(seq)) return true; // schon gehabt
        if (d > 7 * 4096) return true;
        C.buf.set(seq, num === CMD.RELIABLE ? { data: Buffer.from(data) } : { data: Buffer.from(data), start: b.readUInt16BE(at + 4), count: b.readUInt32BE(at + 8), num: b.readUInt32BE(at + 12), total: b.readUInt32BE(at + 16), off: b.readUInt32BE(at + 20) });
        for (let nx = (C.last + 1) & 0xFFFF; C.buf.has(nx); nx = (C.last + 1) & 0xFFFF) { const it = C.buf.get(nx); C.buf.delete(nx); C.last = nx; this._deliver(ch, C, it); if (this.state === "gone") return false; }
        return true;
      }
      case CMD.UNRELIABLE: case CMD.UNSEQUENCED: if (st === "connected" && ch < this.channelCount && this.onPacket) this.onPacket(ch, 0, Buffer.from(data)); return true;
      case CMD.UFRAGMENT: return true; // nutzt keiner der Emulatoren
    }
    return true;
  }
  _deliver(ch, C, it) {
    if (it.start === undefined) { if (this.onPacket) this.onPacket(ch, 1, it.data); return; }
    if (!C.asm || C.asm.start !== it.start) {
      if (it.total > MAX_PACKET || it.count < 1 || it.count > 1024 * 1024) { C.asm = null; return; }
      C.asm = { start: it.start, count: it.count, got: 0, buf: Buffer.alloc(it.total) };
    }
    const A = C.asm; if (it.off + it.data.length > A.buf.length) { C.asm = null; return; }
    it.data.copy(A.buf, it.off); A.got++;
    if (A.got >= A.count) { C.asm = null; if (this.onPacket) this.onPacket(ch, 1, A.buf); }
  }
}

// Server auf einem vorhandenen UDP-Anschluss (Gast-Seite): nimmt Emulator-Verbindungen an.
class Server {
  constructor(sock) { this.sock = sock; this.peers = new Map(); this.nextId = 0; this.onPeer = null; }
  input(msg, rinfo) {
    const key = rinfo.address + ":" + rinfo.port; let p = this.peers.get(key);
    if (msg.length >= 4 && (msg.readUInt16BE(0) & 0xFFF) === MAXPID) { // CONNECT (nur ohne Peer-Nummer erlaubt)
      const off = (msg.readUInt16BE(0) & H_SENT) ? 4 : 2; if (msg.length < off + 48 || (msg[off] & 0x0F) !== CMD.CONNECT) return;
      if (p && p.connectID && p.connectID.equals(msg.subarray(off + 40, off + 44))) return; // Wiederholung
      if (p) { p._gone("Emulator verbindet sich neu", 0); }
      const ids = new Set(Array.from(this.peers.values()).map(x => x.inPeerID)); let id = 0; while (ids.has(id)) id++;
      p = new Peer(this.sock, rinfo.address, rinfo.port, "server", id);
      if (!p.accept(msg, off)) { p.destroy(); return; }
      this.peers.set(key, p);
      p._srvGone = () => { if (this.peers.get(key) === p) this.peers.delete(key); };
      if (this.onPeer) this.onPeer(p);
      p.input(msg); // CONNECT bestätigen
      return;
    }
    if (p) p.input(msg);
  }
  closeAll(data) { Array.from(this.peers.values()).forEach(p => p.disconnect(data || 0)); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Zuverlässiger, geordneter Datenstrom über den unzuverlässigen Tunnel-Kanal (eigene Paketnummern, Bestätigungen,
// Wiederholung). Nachrichten werden in Stücke zu höchstens 1150 Byte geteilt.
//   DATA: [0xB1][u32 Kennung][u32 Nr][u8 Ende][Inhalt]
//   ACK:  [0xB2][u32 Kennung][u32 alles bis][u32 auslösende Nr][2×u32 Bits für die 64 danach][u32 n][u8 0][n × u32 weitere erhaltene Nr]
// Kennung = Sitzung des Absenders; Pakete einer alten Sitzung werden ignoriert.
// ---------------------------------------------------------------------------------------------------------------------
const SEG = 1150, WIN = 1024, RWIN = 4096;
class Stream {
  constructor(opts) {
    this.sendFrame = opts.send; this.canSend = opts.canSend || (() => true); this.onMessage = opts.onMessage || (() => {});
    this.myId = opts.myId >>> 0; this.peerId = null;
    this.reset();
  }
  reset(peerId) {
    this.peerId = peerId === undefined ? this.peerId : peerId;
    this.pending = []; this.pendingB = 0; this.segs = new Map(); this.nextSeq = 1; this.base = 1;
    this.recvNext = 1; this.rbuf = new Map(); this.asm = []; this.recent = []; this.lastTrig = 0; this.srtt = null; this.ackDue = false; this.since = 0; this.lastProgress = Date.now();
    this.stats = { resent: 0, msgs: 0 };
  }
  get waiting() { return this.pending.length + this.segs.size; }
  get waitingBytes() { let n = this.pendingB; for (const s of this.segs.values()) n += s.b.length; return n; }
  // tag: beliebige Markierung, damit sich noch nicht gesendete Nachrichten später verwerfen lassen (drop)
  write(msg, tag) { if (!this.pending.length && !this.segs.size) this.lastProgress = Date.now(); this.pending.push({ msg, tag, off: 0 }); this.pendingB += msg.length; this.pump(); }
  drop(fn) { const keep = []; for (const p of this.pending) { if (p.off === 0 && fn(p.tag)) this.pendingB -= p.msg.length; else keep.push(p); } this.pending = keep; }
  _frame(seq, end, chunk) { const b = Buffer.allocUnsafe(10 + chunk.length); b[0] = 0xB1; b.writeUInt32LE(this.myId, 1); b.writeUInt32LE(seq, 5); b[9] = end ? 1 : 0; chunk.copy(b, 10); return b; }
  pump(force) {
    const t = Date.now(), rto = this.srtt == null ? 300 : Math.max(120, Math.min(1500, this.srtt * 2 + 40));
    let budget = 512;
    for (let s = this.base; s < this.nextSeq && budget > 0; s++) {
      const g = this.segs.get(s); if (!g) continue;
      const wait = g.tries ? Math.min(3000, rto * (1 << Math.min(4, g.tries - 1))) : 0;
      if (force || !g.sentAt || t - g.sentAt >= wait) {
        if (!this.canSend()) return; if (!this.sendFrame(g.b)) return;
        if (g.sentAt) this.stats.resent++; g.sentAt = t; g.tries++; budget--;
      }
    }
    while (this.pending.length && this.nextSeq - this.base < WIN && budget > 0) {
      if (!this.canSend()) return;
      const p = this.pending[0], chunk = p.msg.subarray(p.off, p.off + SEG), end = p.off + chunk.length >= p.msg.length;
      const seq = this.nextSeq++, g = { b: this._frame(seq, end, chunk), sentAt: 0, tries: 0 }; this.segs.set(seq, g);
      p.off += chunk.length; this.pendingB -= chunk.length; if (end) this.pending.shift();
      if (this.sendFrame(g.b)) { g.sentAt = t; g.tries = 1; budget--; } else return;
    }
  }
  kick() { for (const g of this.segs.values()) g.sentAt = 0; this.pump(); }
  _ack(seq) {
    if (this.recent.length < 64) this.recent.push(seq);
    if (this.ackDue) return; this.ackDue = true;
    setImmediate(() => {
      this.ackDue = false; const cum = (this.recvNext - 1) >>> 0;
      const list = this.recent.filter(x => x - cum > 65); this.recent = [];
      const trig = this.lastTrig >>> 0, b = Buffer.allocUnsafe(26 + list.length * 4);
      b[0] = 0xB2; b.writeUInt32LE(this.myId, 1); b.writeUInt32LE(cum, 5); b.writeUInt32LE(trig, 9);
      let lo = 0, hi = 0; for (let i = 0; i < 64; i++) if (this.rbuf.has(cum + 2 + i)) { if (i < 32) lo |= (1 << i); else hi |= (1 << (i - 32)); }
      b.writeUInt32LE(lo >>> 0, 13); b.writeUInt32LE(hi >>> 0, 17); b.writeUInt32LE(list.length, 21); b[25] = 0;
      list.forEach((x, i) => b.writeUInt32LE(x >>> 0, 26 + i * 4)); this.sendFrame(b);
    });
  }
  input(b) { // ein Rahmen vom Tunnel
    if (b.length < 9) return false;
    const id = b.readUInt32LE(1); if (this.peerId != null && id !== this.peerId) return true;
    if (b[0] === 0xB1 && b.length >= 10) {
      const seq = b.readUInt32LE(5), d = seq - this.recvNext;
      this.lastTrig = seq; this._ack(seq);
      if (d < 0 || d >= RWIN || this.rbuf.has(seq)) return true;
      this.rbuf.set(seq, { end: b[9] === 1, data: Buffer.from(b.subarray(10)) });
      while (this.rbuf.has(this.recvNext)) {
        const it = this.rbuf.get(this.recvNext); this.rbuf.delete(this.recvNext); this.recvNext++;
        this.asm.push(it.data); if (it.end) { const m = this.asm.length === 1 ? this.asm[0] : Buffer.concat(this.asm); this.asm = []; this.stats.msgs++; this.onMessage(m); }
      }
      return true;
    }
    if (b[0] === 0xB2 && b.length >= 26) {
      const cum = b.readUInt32LE(5), trig = b.readUInt32LE(9), lo = b.readUInt32LE(13), hi = b.readUInt32LE(17), n = Math.min(64, b.readUInt32LE(21)), t = Date.now();
      let prog = false;
      const tg = this.segs.get(trig); const trigSent = tg ? tg.sentAt : 0;
      if (tg && tg.tries === 1 && tg.sentAt) this._rtt(t - tg.sentAt);
      const done = s => { if (this.segs.delete(s)) prog = true; };
      for (; this.base <= cum && this.base < this.nextSeq; this.base++) done(this.base);
      for (let i = 0; i < 64; i++) if (i < 32 ? (lo & (1 << i)) : (hi & (1 << (i - 32)))) done(cum + 2 + i);
      for (let i = 0; i < n && 26 + i * 4 + 4 <= b.length; i++) done(b.readUInt32LE(26 + i * 4));
      done(trig);
      while (this.base < this.nextSeq && !this.segs.has(this.base)) this.base++;
      if (prog) this.lastProgress = t;
      // schnelle Wiederholung: was vor dem gerade bestätigten Stück geschickt wurde und noch fehlt, ist sehr wahrscheinlich verloren
      if (trigSent && trig > this.base) {
        const gap = Math.max(30, (this.srtt || 100) * 0.5); let n2 = 0;
        for (let s = this.base; s < trig && n2 < 64; s++) { const g = this.segs.get(s); if (!g || !g.sentAt || g.sentAt > trigSent || t - (g.fastAt || 0) < gap + (this.srtt || 100)) continue;
          if (!this.canSend() || !this.sendFrame(g.b)) break; g.sentAt = t; g.fastAt = t; g.tries++; this.stats.resent++; n2++; }
      }
      this.pump(); return true;
    }
    return false;
  }
  _rtt(r) { this.srtt = this.srtt == null ? r : this.srtt * 0.875 + r * 0.125; }
  stalledFor(t) { return this.waiting ? t - this.lastProgress : 0; }
}

// Nachrichten zwischen den Launchern (im Datenstrom)
const MSG = { OPEN: 1, PKT: 2, CLOSE: 3 };
function mOpen(cid, channels, data) { const b = Buffer.allocUnsafe(10); b[0] = MSG.OPEN; b.writeUInt32LE(cid, 1); b[5] = channels; b.writeUInt32LE(data >>> 0, 6); return b; }
function mPkt(cid, ch, flags, data) { const b = Buffer.allocUnsafe(7 + data.length); b[0] = MSG.PKT; b.writeUInt32LE(cid, 1); b[5] = ch; b[6] = flags; data.copy(b, 7); return b; }
function mClose(cid, data) { const b = Buffer.allocUnsafe(9); b[0] = MSG.CLOSE; b.writeUInt32LE(cid, 1); b.writeUInt32LE(data >>> 0, 5); return b; }
function parse(m) {
  if (m.length < 5) return null; const t = m[0], cid = m.readUInt32LE(1);
  if (t === MSG.OPEN && m.length >= 10) return { t, cid, channels: m[5], data: m.readUInt32LE(6) };
  if (t === MSG.PKT && m.length >= 7) return { t, cid, ch: m[5], flags: m[6], data: m.subarray(7) };
  if (t === MSG.CLOSE && m.length >= 9) return { t, cid, data: m.readUInt32LE(5) };
  return null;
}

module.exports = { Peer, Server, Stream, MSG, mOpen, mPkt, mClose, parse, _peers: () => PEERS.size };
