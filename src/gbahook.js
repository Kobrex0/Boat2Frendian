// Preload für das Four-Swords-Fenster (mgba-splitscreen, offizielle Web-Version).
//  1. Einladungs-Links abfangen, die die Seite für jeden Mitspieler erzeugt, und an den Launcher geben.
//  2. Als Host: die Spieldatei automatisch laden (die Seite holt sie über ?rom=, wir liefern sie aus dem Launcher)
//     und die Online-Sitzung automatisch starten, sobald das Spiel läuft.
//  3. Verbindungen über ein Relais (TURN) erlauben, damit es auch hinter strengen Routern klappt.
const { ipcRenderer } = require("electron");
(function () {
  const ROM_MARK = "/__zelda_launcher_rom__/";
  const q = new URLSearchParams(location.search), isHost = q.get("zlhost") === "1";

  // ---- 3. TURN-Relais zusätzlich zu STUN (dieselben öffentlichen Server, die PeerJS selbst mitbringt) ----
  const ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" }];
  const Orig = window.RTCPeerConnection;
  if (Orig) {
    const P = function (cfg, ...rest) {
      cfg = Object.assign({}, cfg || {}); const list = (cfg.iceServers || []).slice();
      ICE.forEach(x => { if (!list.some(y => JSON.stringify(y.urls) === JSON.stringify(x.urls))) list.push(x); });
      cfg.iceServers = list; return new Orig(cfg, ...rest);
    };
    P.prototype = Orig.prototype; Object.setPrototypeOf(P, Orig);
    try { window.RTCPeerConnection = P; window.webkitRTCPeerConnection = P; } catch (e) {}
  }

  // ---- 2a. Spieldatei aus dem Launcher liefern ----
  let romLoadedAt = 0;
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const u = typeof input === "string" ? input : (input && input.url) || "";
    if (isHost && u.indexOf(ROM_MARK) >= 0) {
      return ipcRenderer.invoke("gba-rom").then(b => {
        if (!b) return new Response("", { status: 404, statusText: "Keine Spieldatei" });
        romLoadedAt = Date.now(); ipcRenderer.send("gba-status", { step: "rom" });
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
        v.init = function (cb) {
          cb = cb || {};
          const orig = cb.invites, st = cb.status;
          cb.invites = function (d) {
            try { ipcRenderer.send("gba-invites", (d || []).map(x => ({ player: Number(x.player), url: typeof x.url === "string" ? x.url : null }))); } catch (e) {}
            return orig ? orig.apply(this, arguments) : undefined;
          };
          cb.status = function (t) { try { ipcRenderer.send("gba-status", { text: String(t || "").slice(0, 200) }); } catch (e) {} return st ? st.apply(this, arguments) : undefined; };
          inited = true;
          return init.call(this, cb);
        };
      }
    }
  });
  if (isHost) {
    const t0 = Date.now();
    const iv = setInterval(async () => {
      if (Date.now() - t0 > 120000) { clearInterval(iv); ipcRenderer.send("gba-status", { step: "timeout" }); return; }
      if (!inited || !real || !romLoadedAt || Date.now() - romLoadedAt < 2500) return;
      clearInterval(iv);
      try { if (!real.isHost()) { const inv = await real.startHost(false); ipcRenderer.send("gba-status", { step: inv ? "hosting" : "host-failed" }); } } catch (e) { ipcRenderer.send("gba-status", { step: "host-failed", text: String(e && e.message || e) }); }
    }, 500);
  }
})();
