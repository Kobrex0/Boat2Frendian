// Preload für das Four-Swords-Fenster (mgba-splitscreen, offizielle Web-Version).
//  1. Einladungs-Links abfangen, die die Seite für jeden Mitspieler erzeugt, und an den Launcher geben.
//  2. Als Host: die Spieldatei automatisch laden (die Seite holt sie über ?rom=, wir liefern sie aus dem Launcher)
//     und die Online-Sitzung automatisch starten, sobald das Spiel läuft.
//  3. Verbindungen über ein Relais (TURN) erlauben, damit es auch hinter strengen Routern klappt.
const { ipcRenderer } = require("electron");
(function () {
  const ROM_MARK = "/__zelda_launcher_rom__/";
  const q = new URLSearchParams(location.search), isHost = q.get("zlhost") === "1";
  const LOG = t => { try { ipcRenderer.send("olog", "", String(t)); } catch (e) {} };
  LOG((isHost ? "Host" : "Gast") + "-Fenster geöffnet, Spieler: " + (q.get("players") || q.get("player") || "?") + ", Seite: " + location.host + location.pathname);
  window.addEventListener("error", e => LOG("Fehler auf der Seite: " + (e.message || e.error)));
  window.addEventListener("unhandledrejection", e => LOG("Fehler (Promise): " + (e.reason && e.reason.message || e.reason)));
  let pcN = 0;
  function watchPc(pc, what) {
    const n = ++pcN, tag = "Verbindung " + n + " (" + what + ")";
    pc.addEventListener("iceconnectionstatechange", () => LOG(tag + ": ICE " + pc.iceConnectionState));
    pc.addEventListener("connectionstatechange", () => LOG(tag + ": Status " + pc.connectionState));
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { const t = {}; String(pc.localDescription && pc.localDescription.sdp || "").split(/\r?\n/).forEach(l => { const m = / typ (\w+)/.exec(l); if (/^a=candidate/.test(l) && m) t[m[1]] = (t[m[1]] || 0) + 1; }); LOG(tag + ": eigene Kandidaten " + JSON.stringify(t) + (t.relay ? "" : "  <- KEIN Relais-Kandidat")); } });
    pc.addEventListener("icecandidateerror", e => LOG(tag + ": Server-Fehler " + (e.url || "?") + " Code " + e.errorCode + " " + (e.errorText || "")));
    pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "connected") route(pc).then(r => LOG(tag + ": verbunden " + r)); });
  }

  // ---- 3. TURN-Relais zusätzlich zu STUN (dieselben öffentlichen Server, die PeerJS selbst mitbringt) ----
  let ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const Orig = window.RTCPeerConnection;
  if (Orig) {
    const P = function (cfg, ...rest) {
      cfg = Object.assign({}, cfg || {}); const list = (cfg.iceServers || []).slice();
      ICE.forEach(x => { if (!list.some(y => JSON.stringify(y.urls) === JSON.stringify(x.urls))) list.push(x); });
      cfg.iceServers = list; const pc = new Orig(cfg, ...rest); try { watchPc(pc, "Spiel/Bild"); } catch (e) {} return pc;
    };
    P.prototype = Orig.prototype; Object.setPrototypeOf(P, Orig);
    try { window.RTCPeerConnection = P; window.webkitRTCPeerConnection = P; } catch (e) {}
  }

  // ---- 4. Verbindungsaufbau ohne den öffentlichen PeerJS-Server ----
  // Die Seite nutzt PeerJS (Server 0.peerjs.com) nur, um zwei PCs einander vorzustellen. Dieser Server war bei Kai
  // nicht zuverlässig. Wir ersetzen "Peer" durch eine kleine Nachbildung: Vorstellung über dieselben verschlüsselten
  // Raum-Server wie die Online-Räume, danach eine normale WebRTC-Verbindung (direkt oder über TURN-Relais).
  let RELAY = null, PADMAP = null;
  try { const r = ipcRenderer.sendSync("gba-relay"); if (r && r.src) { window.__zlRelays = r.relays; if (Array.isArray(r.ice) && r.ice.length) ICE = r.ice; if (r.pad && typeof r.pad === "object") PADMAP = r.pad; (0, eval)(r.src); RELAY = window.ZLRelay || null; } } catch (e) { RELAY = null; }
  LOG("Verbindungsdienst: " + (RELAY ? "eigene Raum-Server" : "FEHLT, nutze PeerJS") + " · Relais-Server: " + (ICE.filter(x => /turn/.test(JSON.stringify(x.urls))).map(x => [].concat(x.urls).join(" ")).join(" | ") || "KEINER eingetragen"));
  const say = (step, text) => { try { ipcRenderer.send("gba-status", { step, text: text ? String(text).slice(0, 200) : null }); } catch (e) {} };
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
  async function route(pc) { // "direkt" oder "über Relais"
    try { const st = await pc.getStats(); let pair = null, loc = {};
      st.forEach(r => { if (r.type === "candidate-pair" && r.state === "succeeded" && (r.nominated || r.selected)) pair = pair || r; if (r.type === "local-candidate") loc[r.id] = r; });
      const c = pair && loc[pair.localCandidateId]; return c && c.candidateType === "relay" ? "über Relais-Server" : "direkt"; } catch (e) { return "direkt"; }
  }
  const candTypes = sdp => { const t = new Set(); String(sdp || "").split(/\r?\n/).forEach(l => { const m = /^a=candidate:.* typ (\w+)/.exec(l); if (m) t.add(m[1]); }); return t; };
  class Conn extends Em {
    constructor(remote, pc) { super(); this.peer = remote; this.pc = pc; this.open = false; this.dataChannel = null; this.reliable = true; this.label = "zl"; this.serialization = "binary"; }
    _bind(dc) {
      this.dataChannel = dc; dc.binaryType = "arraybuffer";
      dc.onopen = () => { if (this.open || this._closed) return; this.open = true; clearTimeout(this._to); this.emit("open"); route(this.pc).then(r => say("p2p-ok", r)); };
      dc.onmessage = ev => { let m; try { m = unpack(ev.data); } catch (e) { return; } this.emit("data", m); };
      dc.onclose = () => { LOG("Datenkanal geschlossen"); this.close(); };
      if (dc.readyState === "open") dc.onopen();
    }
    send(m) { if (!this.open || !this.dataChannel || this.dataChannel.readyState !== "open") return; try { this.dataChannel.send(pack(m)); } catch (e) { console.warn(e); } }
    _fail(why) { if (this._closed) return; LOG("FEHLER: " + why); say("p2p-fail", why); this.emit("error", new Error(why)); this.close(); }
    close() { if (this._closed) return; this._closed = true; this.open = false; clearTimeout(this._to); clearInterval(this._re); try { this.dataChannel && this.dataChannel.close(); } catch (e) {} try { this.pc.close(); } catch (e) {} this.emit("close"); }
  }
  class ZLPeer extends Em {
    constructor() {
      super(); this.id = rid(); this.open = false; this.destroyed = false; this.disconnected = false; this.connections = {}; this._ch = new Map(); this._in = new Map(); this._out = new Map();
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
        const old = this._in.get(m.from); if (!old) LOG("Anfrage von Mitspieler erhalten, Kandidaten des Gasts: " + JSON.stringify(Array.from(candTypes(m.sdp))));
        if (old) { if (old._answer) this._send(this.id, { k: "answer", to: m.from, sdp: old._answer }); return; }
        const pc = new RTCPeerConnection({ iceServers: ICE }), conn = new Conn(m.from, pc); this._in.set(m.from, conn);
        conn.on("close", () => { if (this._in.get(m.from) === conn) this._in.delete(m.from); });
        pc.ondatachannel = e => conn._bind(e.channel);
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc, 7000);
          conn._answer = pc.localDescription.sdp; this.emit("connection", conn); this._send(this.id, { k: "answer", to: m.from, sdp: conn._answer });
          conn._to = setTimeout(() => conn._fail("Keine Verbindung zum Mitspieler möglich (direkt und über Relais gescheitert)."), 45000);
        } catch (e) { conn._fail("Verbindungsaufbau fehlgeschlagen: " + (e && e.message || e)); }
      } else if (m.k === "answer" && typeof m.sdp === "string") { // Gast-Seite
        const conn = this._out.get(m.from); if (!conn || conn._answered) return; conn._answered = true; clearInterval(conn._re); LOG("Antwort vom Host erhalten, Kandidaten des Hosts: " + JSON.stringify(Array.from(candTypes(m.sdp))));
        try { await conn.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); say("p2p-wait", null); } catch (e) { conn._fail("Antwort vom Host ungültig: " + (e && e.message || e)); }
      }
    }
    connect(hostId) {
      const pc = new RTCPeerConnection({ iceServers: ICE }), conn = new Conn(hostId, pc); this._out.set(hostId, conn);
      conn._bind(pc.createDataChannel("zl", { ordered: true }));
      (async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc, 7000);
          const sdp = pc.localDescription.sdp, types = candTypes(sdp);
          if (!types.has("relay")) say("p2p-norelay", null);
          LOG("Verbinde mit Host, eigene Kandidaten: " + JSON.stringify(Array.from(types))); let tries = 0;
          const go = () => { tries++; if (tries === 1 || tries % 4 === 0) LOG("Anfrage an Host gesendet (Versuch " + tries + ")"); this._send(hostId, { k: "offer", to: hostId, sdp }); }; go(); conn._re = setInterval(go, 2500);
          conn._to = setTimeout(() => conn._fail(conn._answered ? "Keine Verbindung zum Host möglich (direkt und über Relais gescheitert)." : "Der Host antwortet nicht. Ist sein Four-Swords-Fenster noch offen?"), 45000);
        } catch (e) { conn._fail("Verbindungsaufbau fehlgeschlagen: " + (e && e.message || e)); }
      })();
      return conn;
    }
    disconnect() { this.disconnected = true; }
    reconnect() { this.disconnected = false; }
    destroy() { if (this.destroyed) return; this.destroyed = true; this._in.forEach(c => c.close()); this._out.forEach(c => c.close()); this._ch.forEach(p => p.then(ch => ch.close(), () => {})); this.emit("close"); }
  }
  if (RELAY) { try { Object.defineProperty(window, "Peer", { configurable: false, get() { return ZLPeer; }, set() {} }); } catch (e) {} }

  // ---- 5. Eigener Ton (AudioWorklet mit Puffer) ----
  // Die Seite spielt den Ton über einen ScriptProcessor auf dem Haupt-Thread ab. Der stockt, sobald Bild-Kodierung,
  // Emulation oder Netzwerk den Thread kurz blockieren, und hat beim Gast keinen echten Jitter-Puffer -> Knacken/Rauschen.
  // Wir schalten den Ton der Seite stumm und spielen dieselben Ton-Pakete selbst in einem eigenen Audio-Thread ab.
  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) {
    class MutedAC extends OrigAC { constructor(...a) { super(...a); try { super.suspend(); } catch (e) {} } resume() { return Promise.resolve(); } }
    try { window.AudioContext = MutedAC; window.webkitAudioContext = MutedAC; } catch (e) {}
  }
  const WORKLET = `class P extends AudioWorkletProcessor{
    constructor(){super();this.C=131072;this.L=new Float32Array(this.C);this.R=new Float32Array(this.C);this.r=0;this.w=0;this.n=0;this.pos=0;this.src=32768;this.tgtMs=80;this.maxMs=300;this.play=false;this.lastL=0;this.lastR=0;this.under=0;this.drop=0;this.cfg();
      this.port.onmessage=e=>{const d=e.data;if(d.tgt){this.tgtMs=d.tgt;this.cfg();return;}if(d.rate&&d.rate!==this.src){this.src=d.rate;this.cfg();}const f=d.f,m=f.length>>1;for(let i=0;i<m;i++){this.L[this.w]=f[2*i];this.R[this.w]=f[2*i+1];this.w=(this.w+1)%this.C;if(this.n<this.C)this.n++;else this.r=(this.r+1)%this.C;}
        if(this.n>this.max){const k=this.n-this.tgt;this.r=(this.r+k)%this.C;this.n-=k;this.drop++;}if(d.stats)this.port.postMessage({n:this.n,under:this.under,drop:this.drop});};}
    cfg(){this.ratio=this.src/sampleRate;this.tgt=Math.round(this.src*this.tgtMs/1000);this.max=Math.round(this.src*this.maxMs/1000);}
    process(i,o){const oL=o[0][0],oR=o[0][1]||o[0][0],N=oL.length;
      if(!this.play&&this.n>=this.tgt)this.play=true;
      const adj=Math.max(-0.015,Math.min(0.015,(this.n-this.tgt)/this.src*0.3)),rr=this.ratio*(1+adj);
      for(let j=0;j<N;j++){
        if(!this.play||this.n<2){if(this.play){this.play=false;this.under++;}this.lastL*=0.95;this.lastR*=0.95;oL[j]=this.lastL;oR[j]=this.lastR;continue;}
        const a=this.r,b=(this.r+1)%this.C,t=this.pos;const l=this.L[a]+(this.L[b]-this.L[a])*t,r=this.R[a]+(this.R[b]-this.R[a])*t;oL[j]=l;oR[j]=r;this.lastL=l;this.lastR=r;
        this.pos+=rr;while(this.pos>=1&&this.n>1){this.pos-=1;this.r=(this.r+1)%this.C;this.n--;}}
      return true;}}
  registerProcessor('zl-audio',P);`;
  let actx = null, anode = null, aqueue = [], aChunks = 0;
  function audioInit() {
    if (actx || !OrigAC) return;
    try { actx = new OrigAC({ latencyHint: "interactive" }); } catch (e) { LOG("Ton: kein Audio-Gerät (" + e.message + ")"); return; }
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    actx.audioWorklet.addModule(url).then(() => {
      anode = new AudioWorkletNode(actx, "zl-audio", { numberOfInputs: 0, outputChannelCount: [2] });
      anode.port.onmessage = e => { const d = e.data; LOG("Ton: Puffer " + Math.round(d.n / 32.768) + " ms, Aussetzer " + d.under + ", gekürzt " + d.drop); };
      anode.port.postMessage({ tgt: isHost ? 60 : 120 });
      anode.connect(actx.destination); aqueue.forEach(m => anode.port.postMessage(m, [m.f.buffer])); aqueue = [];
      LOG("Ton: eigener Audio-Thread läuft (" + actx.sampleRate + " Hz, Ziel-Puffer " + (isHost ? 60 : 120) + " ms)");
    }).catch(e => LOG("Ton: Audio-Thread nicht möglich (" + e.message + ")"));
    actx.resume().catch(() => {});
    const kick = () => { if (actx && actx.state !== "running") actx.resume().catch(() => {}); };
    ["pointerdown", "keydown"].forEach(t => window.addEventListener(t, kick, true)); setInterval(kick, 2000);
  }
  function audioFeed(data) {
    try {
      const u = data instanceof Uint8Array ? data : new Uint8Array(data.buffer ? data.buffer : data, data.byteOffset || 0, data.byteLength);
      if (u.byteLength < 8) return; audioInit();
      const rate = new DataView(u.buffer, u.byteOffset, 4).getUint32(0, true), cnt = (u.byteLength - 4) >> 1;
      const sb = u.slice(4, 4 + cnt * 2), i16 = new Int16Array(sb.buffer, 0, cnt), f = new Float32Array(cnt);
      for (let i = 0; i < cnt; i++) f[i] = i16[i] / 32768;
      const m = { rate, f, stats: (++aChunks % 300) === 0 };
      if (anode) anode.port.postMessage(m, [f.buffer]); else if (aqueue.length < 40) aqueue.push(m);
    } catch (e) {}
  }

  // ---- 6. Controller für Mitspieler (Gast) ----
  // Der Gast steuert seinen Link mit seinem Controller, unabhängig davon, was die Seite gerade anzeigt.
  // Belegung = GBA-Belegung aus den Launcher-Einstellungen. Nur wenn das Fenster im Vordergrund ist.
  const GBA = { A: 1, B: 2, Select: 4, Start: 8, Rechts: 16, Links: 32, Hoch: 64, Runter: 128, R: 256, L: 512 };
  const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15, guide: 16 };
  function padMask() {
    if (!document.hasFocus() || !navigator.getGamepads) return 0;
    const map = PADMAP || { A: "b", B: "a", L: "lb", R: "rb", Start: "start", Select: "back", Hoch: "up", Runter: "down", Links: "left", Rechts: "right" };
    let mask = 0; const pads = navigator.getGamepads();
    for (const gp of pads) { if (!gp || !gp.connected) continue;
      const on = n => { if (n in BTN) { const b = gp.buttons[BTN[n]]; return !!(b && (b.pressed || b.value > 0.5)); } const m = /^([lr])([xy])([+-])$/.exec(n || ""); if (m) { const v = gp.axes[(m[1] === "r" ? 2 : 0) + (m[2] === "y" ? 1 : 0)] || 0; return m[3] === "+" ? v > 0.5 : v < -0.5; } return false; };
      for (const k in GBA) if (map[k] && on(map[k])) mask |= GBA[k];
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0; // linker Stick immer zusätzlich für die Richtungen
      if (ax < -0.5) mask |= GBA.Links; if (ax > 0.5) mask |= GBA.Rechts; if (ay < -0.5) mask |= GBA.Hoch; if (ay > 0.5) mask |= GBA.Runter;
      if (on("lt")) mask |= GBA.L; if (on("rt")) mask |= GBA.R;
      break; // erster verbundener Controller
    }
    return mask;
  }
  let pageMask = 0, padM = 0, padLogged = false, origSend = null;
  function padLoop() {
    try { if (real && origSend && real.isGuest && real.isGuest()) { const m = padMask(); if (m !== padM) { padM = m; if (!padLogged && m) { padLogged = true; LOG("Controller erkannt, steuert Spieler (Gast)"); } origSend.call(real, 0, (pageMask | padM) >>> 0); } } } catch (e) {}
  }
  setInterval(padLoop, 8);

  // ---- 2a. Spieldatei aus dem Launcher liefern ----
  let romLoadedAt = 0;
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const u = typeof input === "string" ? input : (input && input.url) || "";
    if (isHost && u.indexOf(ROM_MARK) >= 0) {
      return ipcRenderer.invoke("gba-rom").then(b => {
        if (!b) return new Response("", { status: 404, statusText: "Keine Spieldatei" });
        romLoadedAt = Date.now(); LOG("Spieldatei an die Seite geliefert (" + b.length + " Bytes)"); ipcRenderer.send("gba-status", { step: "rom" });
        return new Response(b, { status: 200, headers: { "Content-Type": "application/octet-stream" } });
      });
    }
    return origFetch.apply(this, arguments);
  };

  // ---- 1. + 2b. Einladungen abfangen, Online-Sitzung automatisch starten ----
  let real, inited = false;
  Object.defineProperty(window, "mgbaOnline", {
    configurable: true,
    get() { return real; },
    set(v) {
      real = v;
      if (v && typeof v.init === "function" && !v.__zl) {
        const init = v.init; v.__zl = true;
        if (typeof v.sendInput === "function") { origSend = v.sendInput; v.sendInput = function (player, keys) { pageMask = keys >>> 0; return origSend.call(this, player, (pageMask | padM) >>> 0); }; }
        if (typeof v.broadcastAudio === "function") { const ba = v.broadcastAudio; v.broadcastAudio = function (tagged) { audioFeed(tagged); return ba.apply(this, arguments); }; }
        v.init = function (cb) {
          cb = cb || {}; cb.audio = audioFeed; // Gast: Ton vom Host über unseren Audio-Thread
          const orig = cb.invites, st = cb.status;
          cb.invites = function (d) {
            LOG("Seite hat " + (d || []).filter(x => x && x.url).length + " Einladung(en) erzeugt"); try { ipcRenderer.send("gba-invites", (d || []).map(x => ({ player: Number(x.player), url: typeof x.url === "string" ? x.url : null }))); } catch (e) {}
            return orig ? orig.apply(this, arguments) : undefined;
          };
          cb.status = function (t) { LOG("Seite meldet: " + t); try { ipcRenderer.send("gba-status", { text: String(t || "").slice(0, 200) }); } catch (e) {} return st ? st.apply(this, arguments) : undefined; };
          inited = true;
          return init.call(this, cb);
        };
      }
    }
  });
  if (isHost) {
    const t0 = Date.now();
    const iv = setInterval(async () => {
      if (Date.now() - t0 > 120000) { clearInterval(iv); LOG("Zeitüberschreitung: Spiel/Seite nicht rechtzeitig bereit (init " + inited + ", Spieldatei " + !!romLoadedAt + ")"); ipcRenderer.send("gba-status", { step: "timeout" }); return; }
      if (!inited || !real || !romLoadedAt || Date.now() - romLoadedAt < 2500) return;
      clearInterval(iv);
      try { if (!real.isHost()) { LOG("Starte Online-Sitzung als Host …"); const inv = await real.startHost(false); LOG("Online-Sitzung: " + (inv ? "läuft" : "fehlgeschlagen")); ipcRenderer.send("gba-status", { step: inv ? "hosting" : "host-failed" }); } } catch (e) { ipcRenderer.send("gba-status", { step: "host-failed", text: String(e && e.message || e) }); }
    }, 500);
  }
})();
