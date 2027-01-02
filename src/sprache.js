// Sprache der Oberfläche. Im Code stehen überall die deutschen Texte; diese Datei übersetzt sie beim Anzeigen.
// Wörterbuch: sprachen/texte.txt (Deutsch|English|Français|Español|Italiano). Neue Texte dort eintragen, sonst bleiben sie deutsch.
// Hauptprozess: init() meldet das Wörterbuch an die Fenster und übersetzt Windows-Dialoge. Fenster: start() beobachtet die Seite.
(function (glob) {
  "use strict";
  var SPRACHEN = [["de", "Deutsch"], ["en", "English"], ["fr", "Français"], ["es", "Español"], ["it", "Italiano"]];
  var ORT = { de: "de-DE", en: "en-GB", fr: "fr-FR", es: "es-ES", it: "it-IT" };
  var BUCHSTABE = /[A-Za-zÄÖÜäöüß]{2}/;

  // paare: [deutsch, übersetzt, deutsch, übersetzt …]
  function uebersetzer(paare) {
    var GENAU = new Map(), MUSTER = [], MERK = new Map(), i;
    for (i = 0; i < paare.length; i += 2) {
      var de = paare[i], x = paare[i + 1];
      if (de.indexOf("{}") < 0) { GENAU.set(de, x); continue; }
      var t = de.split("{}"), lang = t.reduce(function (a, b) { return b.length > a.length ? b : a; }, "");
      if (!BUCHSTABE.test(lang) && !/[A-Za-zÄÖÜäöüß]/.test(lang)) continue;
      MUSTER.push({ lang: lang, n: de.length - 2 * (t.length - 1), ziel: x.split("{}"), t: t, re: null });
    }
    MUSTER.sort(function (a, b) { return b.n - a.n; }); // das genaueste Muster zuerst
    function regex(m) { return m.re || (m.re = new RegExp("^" + m.t.map(function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("([\\s\\S]*?)") + "$")); }
    function muster(s, tief) {
      for (var k = 0; k < MUSTER.length; k++) {
        var m = MUSTER[k]; if (s.length < m.n || s.indexOf(m.lang) < 0) continue;
        var r = regex(m).exec(s); if (!r) continue;
        // Muster aus nur einem kurzen Wort („{} bis {}“) gelten nicht für ganze Sätze
        if (m.n < 9 && r.some(function (x, j) { return j && x && (/[.!?]\s/.test(x) || (!m.t[0] && !m.t[m.t.length - 1] && x.length > 30)); })) continue;
        var o = m.ziel[0]; for (var j = 1; j < m.ziel.length; j++) o += (r[j] === undefined ? "" : kern(r[j], tief + 1)) + m.ziel[j];
        return o;
      }
      return null;
    }
    // Zusammengesetzte Texte: in Sätze und Teile zerlegen, immer das längste bekannte Stück nehmen
    var TRENNER = [/([.!?…:]\s+)/, /(\s+[·–]\s+|\n+)/, /(,\s+|\s+\(|\)\s*)/];
    function teile(s, tief) {
      for (var k = 0; k < TRENNER.length; k++) {
        var p = s.split(TRENNER[k]); if (p.length < 3) continue;
        if (!k) for (var z = 1; z < p.length; z += 2) { p[z - 1] += p[z].trim(); p[z] = p[z].slice(p[z].trim().length); } // Satzzeichen gehört zum Satz
        var aus = "", neu = false, a = 0;
        while (a < p.length) {
          var treffer = null, e;
          for (e = Math.min(p.length, a + 9); e > a && treffer === null; e -= 2) { if (!a && e >= p.length) continue; var st = p.slice(a, e).join(""); treffer = ganz(st, tief + 1); if (treffer !== null) break; }
          if (treffer === null) { e = a + 1; treffer = k + 1 < TRENNER.length ? teile(p[a], tief + 1) : null; if (treffer === null) treffer = p[a]; else neu = true; } else neu = true;
          aus += treffer + (e < p.length ? p[e] : ""); a = e + 1;
        }
        if (neu) return aus;
      }
      return null;
    }
    function ganz(s, tief) { if (!BUCHSTABE.test(s)) return null; var g = GENAU.get(s); return g !== undefined ? g : muster(s, tief); }
    function kern(s, tief) {
      if (tief > 5 || !BUCHSTABE.test(s)) return s;
      var v = s.match(/^\s*/)[0], h = s.length > v.length ? s.match(/\s*$/)[0] : "", m = s.slice(v.length, s.length - h.length);
      var r = ganz(m, tief); if (r === null && /\s/.test(m)) { var n = m.replace(/[ \t\r\n]+/g, " "); if (n !== m) r = ganz(n, tief); }
      if (r === null) r = teile(m, tief);
      return r === null ? s : v + r + h;
    }
    return function (s) {
      if (typeof s !== "string" || s.length < 2) return s;
      var g = MERK.get(s); if (g !== undefined) return g;
      g = kern(s, 0); if (MERK.size > 6000) MERK.clear(); MERK.set(s, g); return g;
    };
  }

  // ---------- Hauptprozess ----------
  function lade(code) {
    var fs = require("fs"), path = require("path"), n = SPRACHEN.findIndex(function (x) { return x[0] === code; }), aus = [];
    if (n < 1) return aus;
    fs.readFileSync(path.join(__dirname, "sprachen", "texte.txt"), "utf8").split(/\r?\n/).forEach(function (z) {
      if (!z || z[0] === "#") return; var t = z.split("|"); if (t[n]) aus.push(t[0].replace(/\\n/g, "\n"), t[n].replace(/\\n/g, "\n"));
    });
    return aus;
  }
  var HOL = null, STAND = { code: "de", paare: [], t: function (s) { return s; } };
  function wahl() { var c = (HOL && HOL().sprache) || ""; return ORT[c] ? c : ""; }
  // Ohne eigene Wahl gilt die Sprache von Windows, bei allen anderen Sprachen Englisch
  function auto() {
    if (ORT[process.env.ZL_SPRACHE]) return process.env.ZL_SPRACHE;
    var l = ""; try { var app = require("electron").app; l = (app.getPreferredSystemLanguages()[0] || app.getLocale() || "").slice(0, 2).toLowerCase(); } catch (e) {}
    return ORT[l] ? l : "en";
  }
  function stand() {
    var c = wahl() || auto();
    if (STAND.code !== c) { var p = []; try { p = lade(c); } catch (e) { console.error("Sprache:", e.message); } STAND = { code: p.length ? c : "de", paare: p, t: p.length ? uebersetzer(p) : function (s) { return s; } }; }
    return STAND;
  }
  function t(s) { return stand().t(s); }
  function daten() { var s = stand(); return { code: s.code, wahl: wahl(), auto: auto(), liste: SPRACHEN, paare: s.paare }; }
  function init(cfgHolen) {
    HOL = cfgHolen; var E = require("electron");
    E.ipcMain.on("sprache-get", function (e) { e.returnValue = daten(); });
    ["showMessageBox", "showOpenDialog", "showSaveDialog"].forEach(function (k) {
      var alt = E.dialog[k].bind(E.dialog);
      E.dialog[k] = function () {
        var a = [].slice.call(arguments), o = a[a.length - 1];
        if (o && typeof o === "object" && stand().code !== "de") {
          o = a[a.length - 1] = Object.assign({}, o); ["title", "message", "detail", "buttonLabel", "checkboxLabel"].forEach(function (f) { if (o[f]) o[f] = t(o[f]); });
          if (o.buttons) o.buttons = o.buttons.map(t); if (o.filters) o.filters = o.filters.map(function (f) { return Object.assign({}, f, { name: t(f.name) }); });
        }
        return alt.apply(null, a);
      };
    });
  }

  // ---------- Fenster ----------
  // Übersetzt alles Sichtbare und beobachtet Änderungen (läuft vor dem Zeichnen, darum kein Flackern). Die deutschen Originale
  // bleiben gemerkt, so lässt sich die Sprache jederzeit umschalten. Ausgenommen: translate="no" (Chat), Textfelder, Skripte.
  function start(d, nur) {
    var ATTR = ["title", "placeholder", "aria-label", "alt"], TEXT = new WeakMap(), ATT = new WeakMap(), tr = null, code = "de", OBS = null, wurzel = nur || document;
    var gesperrt = function (e) { return !e || !!e.closest('script,style,textarea,[translate="no"]'); };
    function text(n) {
      var m = TEXT.get(n); if (m && m.aus === n.data) { if (m.code === code) return; } else m = null;
      if (!m && !BUCHSTABE.test(n.data)) return;
      var p = n.parentElement; if (gesperrt(p)) return;
      var q = m ? m.src : n.data, a = tr && !(q.trim() === "Start" && p.closest("#padBox,#zl-root")) ? tr(q) : q; // dort ist die Taste „Start“ gemeint
      if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", p.textContent); // der Wert bleibt deutsch, nur die Anzeige ändert sich
      TEXT.set(n, { src: q, aus: a, code: code }); if (a !== n.data) n.data = a;
      if (glob.__fehlt && tr && a === q) glob.__fehlt(q);
    }
    function attr(e, k) {
      var w = e.getAttribute(k); if (!w) return; var M = ATT.get(e), m = M && M[k];
      if (m && m.aus === w) { if (m.code === code) return; } else m = null;
      if (!m && !BUCHSTABE.test(w)) return; if (gesperrt(e.tagName === "TEXTAREA" ? e.parentElement : e)) return;
      var q = m ? m.src : w, a = tr ? tr(q) : q; if (!M) ATT.set(e, M = {});
      M[k] = { src: q, aus: a, code: code }; if (a !== w) e.setAttribute(k, a);
      if (glob.__fehlt && tr && a === q) glob.__fehlt(q);
    }
    function baum(n) {
      if (n.nodeType === 3) return text(n);
      if (n.nodeType === 1) ATTR.forEach(function (k) { if (n.hasAttribute(k)) attr(n, k); }); else if (n.nodeType !== 9 && n.nodeType !== 11) return;
      var w = document.createTreeWalker(n, 5), x, L = []; while ((x = w.nextNode())) L.push(x);
      L.forEach(function (y) { if (y.nodeType === 3) text(y); else ATTR.forEach(function (k) { if (y.hasAttribute(k)) attr(y, k); }); });
    }
    function setze(x) {
      var vorher = code; code = x.code; tr = code === "de" ? null : uebersetzer(x.paare); S.t = tr || function (s) { return s; };
      S.code = code; S.wahl = x.wahl; S.auto = x.auto; S.liste = x.liste; S.ort = ORT[code]; if (!nur) document.documentElement.lang = code;
      if (OBS) { OBS.disconnect(); OBS = null; }
      if (code !== vorher) baum(wurzel);
      if (tr) {
        OBS = new MutationObserver(function (L) { L.forEach(function (m) { if (m.type === "characterData") text(m.target); else if (m.type === "attributes") attr(m.target, m.attributeName); else m.addedNodes.forEach(baum); }); });
        OBS.observe(wurzel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
      }
    }
    // Datum und Uhrzeit stehen im Code fest auf "de-DE"
    if (!nur) ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"].forEach(function (k) {
      var alt = Date.prototype[k]; Date.prototype[k] = function (l, o) { return alt.call(this, l === "de-DE" ? S.ort : l, o); };
    });
    S.setze = setze; setze(d); return S;
  }
  // Erst wenn die Seite ganz eingelesen ist (am Ende von <body>); bis dahin bleibt sie unsichtbar, damit kein Deutsch aufblitzt
  function los() { try { if (glob.zlSprache) start(glob.zlSprache); } finally { document.documentElement.style.visibility = ""; } }
  // Auswahlfeld füllen; set(code) speichert und gibt die neuen Daten zurück
  function auswahl(s, set) {
    function zeichne() {
      s.textContent = ""; [["", "Windows (" + (S.liste || SPRACHEN).find(function (x) { return x[0] === (S.auto || "de"); })[1] + ")"]].concat(S.liste || SPRACHEN).forEach(function (x) { var o = document.createElement("option"); o.value = x[0]; o.textContent = x[1]; s.appendChild(o); });
      s.value = S.wahl || "";
    }
    s.setAttribute("translate", "no"); zeichne(); s.onchange = async function () { var d = await set(s.value); if (d && d.code) { S.setze(d); zeichne(); } };
  }
  var S = { uebersetzer: uebersetzer, start: start, los: los, auswahl: auswahl, code: "de", ort: "de-DE", t: function (s) { return s; } };
  if (typeof module === "object" && module.exports) module.exports = { uebersetzer: uebersetzer, lade: lade, init: init, daten: daten, t: t, code: function () { return stand().code; }, SPRACHEN: SPRACHEN };
  else { glob.ZLSprache = S; if (glob.zlSprache && glob.zlSprache.code !== "de" && document.documentElement) document.documentElement.style.visibility = "hidden"; }
})(typeof window === "object" ? window : globalThis);
