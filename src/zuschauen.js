/* Beim Rennen live zuschauen. Zuschauer sind im Raum, aber keine Spieler: Sie brauchen keine Spieldatei und sehen Rangliste und Spielbilder.
   Das Bild geht direkt vom Spieler zum Zuschauer (WebRTC, sonst über den Relais-Server vom Host). Klappt beides nicht, kommt alle paar
   Sekunden ein Einzelbild über die Raum-Verbindung. Gezeigt wird nur das Spielfenster, ohne Ton, und nur, wenn der Spieler es erlaubt.
   Gegner, die noch laufen, bekommen nie ein Bild: Das prüft der Launcher des Spielers selbst.
   Nachrichten im Raum: { t: "zs", to, k }, k = want (Zuschauer will ein Bild, alle 8 s neu), offer, answer, bild, aus, stop */
(function () {
  var STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  var WANT = 8000, WEG = 25000, GEDULD = 12000, BILD = 4000, MAXZ = 6, MAXB = 4;
  var H = null;                                   // Verbindung zu room.js: { send, room, turn, darf, log, redraw }
  var Z = {}, SRC = null, shotT = null;           // Spieler: Kennung des Zuschauers -> { pc, seen, bild }, Aufnahme des Spielfensters
  var S = {}, BOX = null, wantT = null, WAHL = null; // Zuschauer: Kennung des Spielers -> { pc, el, … }, WAHL = angeklickte Spieler
  function ice() { var L = STUN.slice(), t = H.turn(), h = H.room() && H.room().zturn; [t, h].forEach(function (x) { if (x && x.urls && x.urls.length) L.push({ urls: x.urls, username: x.username, credential: x.credential }); }); return L; }
  function gathered(pc) { return new Promise(function (res) { if (pc.iceGatheringState === "complete") return res(); var t = setTimeout(res, 3000); pc.addEventListener("icegatheringstatechange", function () { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); }); }
  function shut(pc) { if (pc) try { pc.onconnectionstatechange = null; pc.ontrack = null; pc.close(); } catch (e) {} }

  /* ---------- Spieler: das eigene Spielbild schicken ---------- */
  function drop(id) { var z = Z[id]; if (!z) return; delete Z[id]; shut(z.pc); if (!Object.keys(Z).length) srcOff(); H.redraw(); }
  function srcOff() { var s = SRC; SRC = null; clearInterval(shotT); shotT = null; if (s && s.stream) s.stream.getTracks().forEach(function (t) { t.onended = null; t.stop(); }); }
  function stopAll() { Object.keys(Z).forEach(function (id) { H.send({ t: "zs", to: id, k: "aus" }); drop(id); }); srcOff(); }
  // Eine Aufnahme für alle Zuschauer. Endet sie (Spiel zu), melden sich die Zuschauer von selbst wieder.
  function source() {
    if (SRC) return SRC.p; var me = SRC = {};
    me.p = window.api.raceCap().then(function (id) {
      if (!id) throw new Error("Spielfenster nicht gefunden");
      return navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: id, maxWidth: 854, maxHeight: 480, maxFrameRate: 20 } } });
    }).then(function (s) { if (SRC !== me) { s.getTracks().forEach(function (t) { t.stop(); }); throw new Error("abgebrochen"); } me.stream = s; s.getVideoTracks()[0].onended = function () { if (SRC === me) stopAll(); }; return s; });
    me.p.catch(function () { if (SRC === me) SRC = null; }); return me.p;
  }
  async function serve(id) {
    var z = Z[id], pc; shut(z.pc); z.pc = null; z.busy = true;
    try {
      var s = await source(); if (Z[id] !== z) return; pc = z.pc = new RTCPeerConnection({ iceServers: ice() });
      s.getTracks().forEach(function (t) { t.contentHint = "motion"; pc.addTrack(t, s); });
      pc.onconnectionstatechange = function () { if (z.pc === pc && pc.connectionState === "failed") { shut(pc); z.pc = null; } };
      await pc.setLocalDescription(await pc.createOffer()); await gathered(pc); if (Z[id] !== z || z.pc !== pc) return shut(pc);
      var p = pc.getSenders()[0], q = p.getParameters(); if (q.encodings && q.encodings[0]) { q.encodings[0].maxBitrate = 900000; p.setParameters(q).catch(function () {}); }
      H.send({ t: "zs", to: id, k: "offer", sdp: pc.localDescription.sdp });
    } catch (e) { H.log("Zuschauen: kein Bild, " + (e && e.message || e)); if (pc) shut(pc); if (Z[id] === z) { drop(id); H.send({ t: "zs", to: id, k: "aus" }); } }
    finally { z.busy = false; }
  }
  function shots() { // Einzelbilder für alle, zu denen keine Verbindung klappt. Ein Bild geht an alle zusammen.
    if (shotT) return; var laeuft = false;
    async function one() { if (laeuft) return; if (!Object.keys(Z).some(function (k) { return Z[k].bild; })) { clearInterval(shotT); shotT = null; return; } laeuft = true; try { var b = await window.api.raceShot(); if (b && b.length < 90000 && shotT) H.send({ t: "zs", k: "bild", an: Object.keys(Z).filter(function (k) { return Z[k].bild; }), d: b }); } catch (e) {} laeuft = false; }
    shotT = setInterval(one, BILD); one();
  }
  function wanted(m) {
    var id = String(m._f), z = Z[id];
    if (!H.zeigt() || !H.darf(id)) { if (z) drop(id); return H.send({ t: "zs", to: id, k: "aus", nein: !H.zeigt() }); }
    if (!z) { if (Object.keys(Z).length >= MAXZ) return H.send({ t: "zs", to: id, k: "aus", voll: true }); z = Z[id] = {}; H.redraw(); }
    z.seen = Date.now(); var b = !!m.bild; if (b) { z.bild = true; shut(z.pc); z.pc = null; return shots(); }
    z.bild = false; if (m.neu && !z.busy) serve(id);
  }

  /* ---------- Zuschauer ---------- */
  function end(id, weg) { var v = S[id]; if (!v) return; if (weg) H.send({ t: "zs", to: id, k: "stop" }); shut(v.pc); v.el.remove(); delete S[id]; }
  function say(v, t) { v.txt.textContent = t; v.el.classList.toggle("an", !t); }
  function open(p) {
    var v = S[p.id] = { id: p.id, name: p.name, t0: Date.now(), n: 0, el: el("div", "zsb"), txt: el("p", "zstx"), vid: el("video"), img: el("img", "hide") };
    v.vid.muted = true; v.vid.autoplay = true; v.vid.playsInline = true; v.img.alt = "Spielbild von " + p.name; v.el.appendChild(v.vid); v.el.appendChild(v.img); v.el.appendChild(v.txt);
    var f = el("div", "zsf"), n = el("b", null, p.name), g = btn("max", "Groß", "sm", function () { if (document.fullscreenElement) document.exitFullscreen(); else v.el.requestFullscreen().catch(function () {}); }); f.appendChild(n); f.appendChild(el("small", "zsw")); f.appendChild(g); v.el.appendChild(f);
    v.el.ondblclick = function (e) { if (!e.target.closest(".btn")) g.click(); }; say(v, "Bild wird geholt …"); BOX.grid.appendChild(v.el); ask(v);
  }
  function way(v, t) { v.el.querySelector(".zsw").textContent = t; }
  // Alle 8 s melden: So weiß der Spieler, dass noch jemand zuschaut, und nach einer Unterbrechung geht es von selbst weiter
  function ask(v) {
    var live = v.pc && v.pc.connectionState === "connected"; if (live) v.t0 = Date.now();
    if (!v.bild && !live && v.offered && Date.now() - v.offered > GEDULD) { v.bild = Date.now(); shut(v.pc); v.pc = null; H.log("Zuschauen: keine direkte Verbindung zu " + v.name + ", nehme Einzelbilder"); }
    if (v.bild && Date.now() - v.bild > 120000) { v.bild = 0; v.offered = 0; } // ab und zu nochmal den direkten Weg versuchen
    H.send({ t: "zs", to: v.id, k: "want", neu: !live && !v.bild && !(v.offered && Date.now() - v.offered < GEDULD), bild: !!v.bild });
  }
  async function offered(m) {
    var v = S[m._f]; if (!v || typeof m.sdp !== "string") return; shut(v.pc); v.offered = Date.now(); v.bild = 0;
    var pc = v.pc = new RTCPeerConnection({ iceServers: ice() });
    pc.ontrack = function (e) { v.vid.srcObject = e.streams[0]; v.vid.play().catch(function () {}); };
    pc.onconnectionstatechange = function () { if (v.pc !== pc) return; if (pc.connectionState === "connected") { v.offered = 0; v.vid.classList.remove("hide"); v.img.classList.add("hide"); say(v, ""); way(v, "live"); } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") { way(v, ""); say(v, "Verbindung unterbrochen …"); if (pc.connectionState === "failed" && v.offered) v.offered = 1; } };
    try { await pc.setRemoteDescription({ type: "offer", sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); if (v.pc === pc && S[v.id] === v) H.send({ t: "zs", to: v.id, k: "answer", sdp: pc.localDescription.sdp }); } catch (e) { H.log("Zuschauen: " + (e && e.message || e)); }
  }
  function picture(m) {
    var v = S[m._f]; if (!v || !v.bild || typeof m.d !== "string" || !/^[A-Za-z0-9+/=]{100,90000}$/.test(m.d)) return;
    v.img.src = "data:image/jpeg;base64," + m.d; v.img.classList.remove("hide"); v.vid.classList.add("hide"); say(v, ""); way(v, "Einzelbilder, keine direkte Verbindung");
  }
  function off(m) { var v = S[m._f]; if (!v) return; shut(v.pc); v.pc = null; v.offered = 0; v.bild = 0; way(v, ""); say(v, m.nein ? v.name + " zeigt das Spielbild nicht." : m.voll ? "Hier schauen schon zu viele zu." : "Gerade kein Bild. Das Spiel ist zu oder startet noch."); }

  function tick() {
    if (!H) return; var t = Date.now(); Object.keys(Z).forEach(function (id) { if (t - Z[id].seen > WEG || !H.darf(id)) drop(id); });
    if (Object.keys(Z).length && !H.zeigt()) stopAll(); Object.keys(S).forEach(function (id) { ask(S[id]); });
  }
  window.ZLLive = {
    init: function (h) { H = h; clearInterval(wantT); wantT = setInterval(tick, WANT); },
    msg: function (m) {
      if (!H || !m) return; if (m.k === "bild") { if (Array.isArray(m.an) && m.an.indexOf(H.id()) >= 0) picture(m); return; } if (m.to !== H.id()) return;
      if (m.k === "want") wanted(m); else if (m.k === "offer") offered(m); else if (m.k === "aus") off(m); else if (m.k === "stop") drop(m._f);
      else if (m.k === "answer") { var z = Z[m._f]; if (z && z.pc && z.pc.signalingState === "have-local-offer" && typeof m.sdp === "string") z.pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).catch(function () {}); }
    },
    zahl: function () { return Object.keys(Z).length; },
    aus: stopAll,
    ende: function () { Object.keys(S).forEach(function (id) { end(id, true); }); if (H) stopAll(); BOX = null; WAHL = null; },
    /* Bilder-Kasten. Er bleibt beim Neuzeichnen der Seite derselbe, sonst würde jedes Bild kurz stehen bleiben.
       L = [{ id, name, z: zeigt das Bild }] oder null (darf nicht zuschauen) */
    box: function (L) {
      if (!L) { if (BOX) { Object.keys(S).forEach(function (id) { end(id, true); }); BOX = null; } return null; }
      if (!BOX) { var c = card("play", "Live zuschauen"); c.classList.add("zsbox"); BOX = { el: c, pick: el("div", "seg"), note: el("p", "emsg"), grid: el("div", "zsg"), key: "" }; c.appendChild(BOX.pick); c.appendChild(BOX.note); c.appendChild(BOX.grid); }
      var da = L.filter(function (p) { return p.z; }), an = WAHL ? da.filter(function (p) { return WAHL.indexOf(p.id) >= 0; }) : da.slice(0, 2);
      Object.keys(S).forEach(function (id) { if (!an.some(function (p) { return p.id === id; })) end(id, true); }); an.forEach(function (p) { if (!S[p.id]) open(p); });
      BOX.grid.classList.toggle("eins", an.length === 1);
      var key = JSON.stringify([L, an.map(function (p) { return p.id; })]); if (key === BOX.key) return BOX.el; BOX.key = key; BOX.pick.innerHTML = "";
      da.forEach(function (p) { var on = an.indexOf(p) >= 0, b = el("button", "segb" + (on ? " on" : ""), p.name); b.type = "button"; b.dataset.k = "zs-" + p.id; b.setAttribute("aria-pressed", String(on));
        b.onclick = function () { var W = an.map(function (x) { return x.id; }); if (on) W.splice(W.indexOf(p.id), 1); else { W.push(p.id); if (W.length > MAXB) W.shift(); } WAHL = W; H.redraw(); }; BOX.pick.appendChild(b); });
      var nein = L.filter(function (p) { return !p.z; }).map(function (p) { return p.name; });
      BOX.note.textContent = (da.length ? "Wähle, wem du zuschaust (bis zu " + MAXB + "). Doppelklick auf ein Bild macht es groß. Ohne Ton." : "Noch zeigt niemand sein Spielbild. Die Spieler schalten es im Raum selbst ein.") + (da.length && nein.length ? " Kein Bild von: " + nein.join(", ") + "." : "");
      return BOX.el;
    }
  };
})();
