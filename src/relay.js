/* Raum-Verbindung über öffentliche MQTT-Server (WebSocket über HTTPS-Port).
   Kein direkter PC-zu-PC-Aufbau nötig: Beide Seiten verbinden sich nur nach draußen, daher klappt es auch
   hinter strengen Routern, Mobilfunk und Firewalls. Alle Nachrichten sind mit dem Raum-Code verschlüsselt
   (AES-GCM, Schlüssel per PBKDF2 aus dem Code), die Server sehen nur Datensalat.
   Es wird gleichzeitig über mehrere Server gesendet, damit ein ausgefallener Server nichts kaputt macht. */
(function () {
  var DEFAULT = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
    "wss://test.mosquitto.org:8081/mqtt"
  ];
  var enc = new TextEncoder(), dec = new TextDecoder();
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function str(s) { var b = enc.encode(s), o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
  function cat(parts) { var n = 0; parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), i = 0; parts.forEach(function (p) { o.set(p, i); i += p.length; }); return o; }
  function pkt(type, body) {
    var len = body.length, lb = [];
    do { var d = len % 128; len = Math.floor(len / 128); if (len > 0) d |= 128; lb.push(d); } while (len > 0);
    return cat([new Uint8Array([type]), new Uint8Array(lb), body]);
  }

  /* Minimaler MQTT-3.1.1-Client (nur QoS 0). topics: Liste, die sich mit sub() erweitern lässt. keep: Nachricht bleibt auf dem Server hängen */
  function Mqtt(url, topics, onData, onState) {
    var self = this; this.url = url; this.up = false; this.closed = false; this.tries = 0;
    this.connect = function () {
      if (self.closed) return;
      var ws; try { ws = new WebSocket(url, ["mqtt"]); } catch (e) { return retry(); }
      ws.binaryType = "arraybuffer"; self.ws = ws; var buf = new Uint8Array(0), ping = null, lastRx = Date.now();
      var guard = setTimeout(function () { if (!self.up) try { ws.close(); } catch (e) {} }, 10000);
      ws.onopen = function () {
        var cid = "zl" + rnd(8);
        ws.send(pkt(0x10, cat([str("MQTT"), new Uint8Array([4, 2, 0, 45]), str(cid)])));
      };
      ws.onmessage = function (ev) {
        lastRx = Date.now(); if (self.ws !== ws) return;
        var d = new Uint8Array(ev.data), n = new Uint8Array(buf.length + d.length); n.set(buf); n.set(d, buf.length); buf = n;
        for (;;) {
          if (buf.length < 2) break;
          var mul = 1, len = 0, i = 1, b;
          do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
          if (buf.length < i + len) break;
          var type = buf[0] >> 4, flags = buf[0] & 15, body = buf.slice(i, i + len); buf = buf.slice(i + len);
          if (type === 2) { // CONNACK
            if (body[1] !== 0) { try { ws.close(); } catch (e) {} return; }
            topics.forEach(function (t) { self.sub(t); });
          } else if (type === 9 && !self.up) { // SUBACK
            clearTimeout(guard); self.up = true; self.tries = 0; onState();
            // Alle 10 s nachfragen. Kommt 25 s lang gar nichts zurück, ist die Leitung tot, auch wenn der Browser das noch
            // nicht gemerkt hat (z. B. Router neu verbunden): dann sofort neu verbinden statt minutenlang zu warten.
            ping = setInterval(function () { if (Date.now() - lastRx > 25000) return down(); try { ws.send(new Uint8Array([0xC0, 0])); } catch (e) {} }, 10000);
          } else if (type === 3) { // PUBLISH
            var tl = (body[0] << 8) | body[1], off = 2 + tl + (((flags >> 1) & 3) ? 2 : 0);
            onData(body.slice(off), dec.decode(body.slice(2, 2 + tl)));
          }
        }
      };
      function down() {
        clearTimeout(guard); if (ping) clearInterval(ping); ping = null;
        if (self.ws !== ws) return; self.ws = null;
        var was = self.up; self.up = false; if (was) onState(); retry(); try { ws.close(); } catch (e) {}
      }
      ws.onclose = ws.onerror = down;
    };
    function retry() { if (self.closed) return; self.tries++; setTimeout(self.connect, Math.min(10000, 1500 * Math.pow(2, Math.min(self.tries, 5)))); }
    this.sub = function (t) { try { self.ws.send(pkt(0x82, cat([new Uint8Array([0, 1]), str(t), new Uint8Array([0])]))); } catch (e) {} };
    this.unsub = function (t) { try { self.ws.send(pkt(0xA2, cat([new Uint8Array([0, 2]), str(t)]))); } catch (e) {} };
    this.send = function (bytes, t, keep) { if (!self.up || !self.ws) return false; try { self.ws.send(pkt(keep ? 0x31 : 0x30, cat([str(t || topics[0]), bytes]))); return true; } catch (e) { return false; } };
    this.close = function () { self.closed = true; var ws = self.ws; self.ws = null; self.up = false; if (ws) { try { ws.send(new Uint8Array([0xE0, 0])); } catch (e) {} try { ws.close(); } catch (e) {} } };
    this.connect();
  }

  async function keys(code) {
    var h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("zelda-launcher-raum:" + code)));
    var topic = "zelda-launcher/v2/" + Array.from(h.slice(0, 16), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    var base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"]);
    var key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode("zelda-launcher-raum-v2"), iterations: 60000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return { topic: topic, key: key };
  }

  /* Aushang: Jeder hat unter seiner Kennung genau eine Nachricht hängen, die auf den Servern liegen bleibt (MQTT „retain“). So sehen
     Freunde ein Ergebnis auch dann, wenn man nicht gleichzeitig online ist. Verschlüsselt wie ein Raum, Schlüssel ist die Kennung.
     ZLRelay.brett(kennungen, onMessage(kennung, daten), onStatus(anzahl)) -> Promise<{ put(kennung, daten), close() }> */
  var BK = {}; // Schlüssel je Kennung (das Ausrechnen dauert)
  function brettKey(id) { return BK[id] = BK[id] || keys("aushang:" + id); }
  async function brett(ids, onMsg, onStatus) {
    ids = ids.filter(function (x, i) { return x && ids.indexOf(x) === i; }).slice(0, 60);
    var K = await Promise.all(ids.map(brettKey)), by = {}, closed = false, conns; K.forEach(function (k, i) { by[k.topic] = { id: ids[i], key: k.key }; });
    function onData(bytes, topic) {
      var b = by[topic]; if (closed || !b || bytes.length < 13) return;
      crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, b.key, bytes.slice(12)).then(function (p) { var m = JSON.parse(dec.decode(p)); if (!closed && m && typeof m === "object") onMsg(b.id, m); }).catch(function () {});
    }
    conns = !ids.length ? [] : window.ZLRelay.servers().map(function (u) { return new Mqtt(u, Object.keys(by), onData, function () { if (!closed && onStatus) onStatus(conns.filter(function (c) { return c.up; }).length); }); });
    return {
      put: async function (id, data) { var k = await brettKey(id), iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k.key, enc.encode(JSON.stringify(data)))), n = 0; if (!closed) conns.forEach(function (c) { if (c.send(cat([iv, ct]), k.topic, true)) n++; }); return n; },
      close: function () { closed = true; conns.forEach(function (c) { c.close(); }); }
    };
  }

  /* ZLRelay.open(code, onMessage(msg), onStatus(anzahlVerbundeneServer)) -> Promise<{ id, send(msg), close(), servers() }> */
  window.ZLRelay = {
    brett: brett,
    servers: function () { return (window.__zlRelays && window.__zlRelays.length) ? window.__zlRelays : (window.api && api.relays && api.relays.length) ? api.relays : DEFAULT; },
    open: async function (code, onMsg, onStatus) {
      var k = await keys(code), me = rnd(8), seen = new Map(), newest = new Map(), conns = [], closed = false, inQ = Promise.resolve(), outQ = Promise.resolve(), bye = null;
      var urls = window.ZLRelay.servers();
      function count() { return conns.filter(function (c) { return c.up; }).length; }
      // Nacheinander ent- und verschlüsseln, damit die Reihenfolge der Nachrichten erhalten bleibt
      function onData(bytes) { inQ = inQ.then(function () { return take(bytes); }).catch(function () {}); }
      async function take(bytes) {
        if (closed || bytes.length < 13) return;
        var msg;
        try { msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, k.key, bytes.slice(12)))); } catch (e) { return; }
        if (!msg || typeof msg !== "object" || typeof msg._i !== "string" || msg._f === me) return;
        if (seen.has(msg._i)) return; seen.set(msg._i, 1); if (seen.size > 2000) seen.delete(seen.keys().next().value);
        // Uralte Wiederholungen ignorieren. Verglichen wird mit der neuesten Nachricht desselben Absenders, nicht mit der eigenen
        // Uhr: Geht die Uhr an einem der PCs falsch, käme sonst gar keine Nachricht an.
        if (typeof msg._t === "number" && typeof msg._f === "string") { var nw = newest.get(msg._f); if (nw !== undefined && nw - msg._t > 10 * 60000) return; if (nw === undefined || msg._t > nw) newest.set(msg._f, msg._t); if (newest.size > 200) newest.delete(newest.keys().next().value); }
        try { onMsg(msg); } catch (e) { console.error(e); }
      }
      conns = urls.map(function (u) { return new Mqtt(u, [k.topic], onData, function () { if (!closed) onStatus(count()); }); });
      return {
        id: me,
        servers: count,
        send: function (msg) { var p = outQ.then(function () { return seal(msg); }).then(function (b) { return push(b); }); outQ = p.catch(function () {}); return p; },
        // Abschied vorbereiten: Beim Schließen des Fensters ist keine Zeit mehr zum Verschlüsseln, darum liegt die Nachricht schon fertig da
        prepareBye: function (msg) { return seal(msg).then(function (b) { bye = b; }, function () {}); },
        sendBye: function () { if (closed || !bye) return false; var b = bye; bye = null; return push(b); },
        close: function () { closed = true; conns.forEach(function (c) { c.close(); }); }
      };
      function push(b) { if (closed) return false; var ok = false; conns.forEach(function (c) { if (c.send(b)) ok = true; }); return ok; }
      async function seal(msg) {
          var o = Object.assign({}, msg, { _i: rnd(8), _f: me, _t: Date.now() }), iv = crypto.getRandomValues(new Uint8Array(12));
          var ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k.key, enc.encode(JSON.stringify(o))));
          return cat([iv, ct]);
      }
    },
    /* Viele verschlüsselte Kanäle über eine Verbindung je Server (Freundesliste).
       hub(onMessage(kanal, msg), onStatus(anzahl)) -> { id, servers(), add(geheimnis, nurSenden) -> Promise<kanal>, remove(kanal), send(kanal, msg), prepareBye([[kanal, msg]]), sendBye(), close() } */
    hub: function (onMsg, onStatus) {
      var me = rnd(8), K = {}, topics = [], seen = new Map(), closed = false, inQ = Promise.resolve(), byes = [], conns;
      function count() { return conns ? conns.filter(function (c) { return c.up; }).length : 0; }
      function push(b, t) { if (closed) return false; var ok = false; conns.forEach(function (c) { if (c.send(b, t)) ok = true; }); return ok; }
      async function seal(t, msg) {
        var o = Object.assign({}, msg, { _i: rnd(8), _f: me, _t: Date.now() }), iv = crypto.getRandomValues(new Uint8Array(12));
        return cat([iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, K[t], enc.encode(JSON.stringify(o))))]);
      }
      async function take(bytes, t) {
        if (closed || !K[t] || bytes.length < 13) return; var msg;
        try { msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, K[t], bytes.slice(12)))); } catch (e) { return; }
        if (!msg || typeof msg !== "object" || typeof msg._i !== "string" || typeof msg._f !== "string" || msg._f === me || seen.has(msg._i)) return;
        seen.set(msg._i, 1); if (seen.size > 2000) seen.delete(seen.keys().next().value);
        await onMsg(t, msg);
      }
      conns = window.ZLRelay.servers().map(function (u) { return new Mqtt(u, topics, function (b, t) { inQ = inQ.then(function () { return take(b, t); }).catch(function (e) { console.error(e); }); }, function () { if (!closed) onStatus(count()); }); });
      return {
        id: me, servers: count,
        add: async function (secret, sendOnly) { var k = await keys(secret); K[k.topic] = k.key; if (!sendOnly && topics.indexOf(k.topic) < 0) { topics.push(k.topic); conns.forEach(function (c) { if (c.ws && c.ws.readyState === 1) c.sub(k.topic); }); } return k.topic; },
        remove: function (t) { var i = topics.indexOf(t); if (i >= 0) { topics.splice(i, 1); conns.forEach(function (c) { if (c.up) c.unsub(t); }); } delete K[t]; },
        send: async function (t, msg) { return !!K[t] && push(await seal(t, msg), t); },
        prepareBye: async function (L) { byes = await Promise.all(L.map(async function (x) { return [await seal(x[0], x[1]), x[0]]; })); },
        sendBye: function () { byes.forEach(function (x) { push(x[0], x[1]); }); byes = []; },
        close: function () { closed = true; conns.forEach(function (c) { c.close(); }); }
      };
    }
  };
})();
