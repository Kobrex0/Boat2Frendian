/* Boat2Frendian (früher "The Legend of Zelda Launcher") – Oberfläche im Design der Zelda-Checkliste 3.1 */
// Versionsnummer so anzeigen, wie Kai sie haben will (1.0.0 -> 1.0, 1.0.1 -> 1.01); ältere bleiben, wie sie sind
function showVer(v) { var m = String(v || "").match(/^(\d+)\.(\d+)\.(\d+)/); if (!m || +m[1] < 1) return String(v || ""); return +m[2] === 0 ? m[1] + "." + (+m[3] === 0 ? "0" : String(+m[3]).padStart(2, "0")) : m[1] + "." + m[2] + "." + m[3]; }
var KEY = "zeldaLauncher1", st = {};
try { st = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { st = null; }
if (!st || typeof st !== "object") { st = {}; try { if (api.uiInit && typeof api.uiInit === "object") st = JSON.parse(JSON.stringify(api.uiInit)); } catch (e) {} }
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} try { api.uiSave(JSON.parse(JSON.stringify(st))); } catch (e) {} }
if (!st.scheme || !(st.scheme in SM)) st.scheme = "auto";
if (!st.nf) st.nf = {};
function applyTheme() {
  var r = document.documentElement, m = SM[st.scheme];
  if (m) r.setAttribute("data-theme", m); else r.removeAttribute("data-theme");
  if (m && st.scheme !== "zonai" && st.scheme !== "zonai-hell") r.setAttribute("data-scheme", st.scheme); else r.removeAttribute("data-scheme");
  ["head", "nav", "ov", "game", "splash"].forEach(function (k) { r.setAttribute("data-d-" + k, "neu"); });
  setTimeout(setHH, 0); drawSchemes();
}
function setScheme(id) { if (!(id in SM)) return; st.scheme = id; save(); applyTheme(); }
function setHH() { document.documentElement.style.setProperty("--hh", document.querySelector("header").offsetHeight + "px"); }
window.addEventListener("resize", setHH);

var D = null, COV = {}, RUN = {}, view = "lib", curGame = null, query = "";
var SYS = { mesen: "Mesen 2", mgba: "mGBA", dolphin: "Dolphin", melonds: "melonDS", azahar: "Azahar", cemu: "Cemu", soh: "Ship of Harkinian", "2s2h": "2 Ship 2 Harkinian" };
var ALL = []; ZELDA.forEach(function (s, si) { s.g.forEach(function (g, gi) { g.si = si; g.ti = ALL.length; ALL.push(g); }); });
/* ---------- Sortierung der Bibliothek (und der Liste rechts) ----------
   Erstveröffentlichung (frühestes Datum weltweit) und Sicht: 2D = von oben oder von der Seite gespielt, auch wenn die Grafik
   3D ist (Phantom Hourglass, Spirit Tracks, A Link Between Worlds, Tri Force Heroes); 3D = frei bewegliche Kamera. */
var META = {
  "Skyward Sword": ["2011-11-18", 3], "The Minish Cap": ["2004-11-04", 2], "Four Swords": ["2002-12-02", 2], "Ocarina of Time": ["1998-11-21", 3],
  "Ocarina of Time 3D": ["2011-06-16", 3], "Majora’s Mask": ["2000-04-27", 3], "Majora’s Mask 3D": ["2015-02-13", 3], "Twilight Princess": ["2006-11-19", 3],
  "Twilight Princess HD": ["2016-03-04", 3], "Four Swords Adventures": ["2004-03-18", 2], "The Wind Waker": ["2002-12-13", 3], "The Wind Waker HD": ["2013-09-20", 3],
  "Phantom Hourglass": ["2007-06-23", 2], "Spirit Tracks": ["2009-12-07", 2], "A Link to the Past": ["1991-11-21", 2], "Link’s Awakening": ["1993-06-06", 2],
  "Oracle of Seasons & Oracle of Ages": ["2001-02-27", 2], "A Link Between Worlds": ["2013-11-22", 2], "Tri Force Heroes": ["2015-10-22", 2],
  "The Legend of Zelda": ["1986-02-21", 2], "Zelda II: The Adventure of Link": ["1987-01-14", 2], "Breath of the Wild": ["2017-03-03", 3],
  "Freshly-Picked Tingle’s Rosy Rupeeland": ["2006-09-02", 2], "Tingle’s Balloon Trip of Love": ["2009-08-12", 2],
  "Doshin the Giant": ["2002-03-14", 3]
};
function gDate(g) { return (META[g.t] || ["9999"])[0]; }
function gDim(g) { return (META[g.t] || [0, 3])[1]; }
var SORTS = [["tl", "Zeitlinie"], ["date", "Erscheinungsdatum"], ["dim", "2D und 3D"]];
function sortMode() { return SORTS.some(function (x) { return x[0] === st.sort; }) ? st.sort : "tl"; }
var byDate = function (a, b) { return gDate(a) < gDate(b) ? -1 : gDate(a) > gDate(b) ? 1 : a.ti - b.ti; };
// Gruppen für die gewählte Sortierung: [{k, h, n, g:[Spiele]}]
function groups() {
  var m = sortMode();
  if (m === "date") {
    var dec = {}; ALL.slice().sort(byDate).forEach(function (g) { var d = gDate(g).slice(0, 3) + "0"; (dec[d] = dec[d] || []).push(g); });
    return Object.keys(dec).sort().map(function (d) { return { k: "date:" + d, h: d + "er", n: "", g: dec[d] }; });
  }
  if (m === "dim") return [[2, "2D-Spiele", "Von oben oder von der Seite gespielt, auch wenn die Grafik teils 3D ist."], [3, "3D-Spiele", "Frei bewegliche Kamera in 3D-Welten."]].map(function (x) {
    return { k: "dim:" + x[0], h: x[1], n: x[2], g: ALL.filter(function (g) { return gDim(g) === x[0]; }).sort(byDate) }; });
  return ZELDA.map(function (sec, si) { return { k: si, h: sec.h, n: sec.n, g: sec.g }; });
}
function setSort(m) { st.sort = m; save(); buildTabs(); refreshTabs(); if (view === "lib") drawLib(); }
var $ = function (id) { return document.getElementById(id); };
function toast(m) { var t = $("toast"); t.textContent = m; t.classList.remove("hide"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add("hide"); }, Math.max(3400, Math.min(20000, String(m).length * 70))); }
var LANGN = { de: "Deutsch", en: "English", fr: "Français", es: "Español", it: "Italiano", nl: "Nederlands", ja: "日本語", ko: "한국어", pt: "Português", sv: "Svenska", da: "Dansk", ru: "Русский" };
var LANGHINT = { mgba: "Diese Version fragt beim ersten Start im Spiel nach der Sprache.", melonds: "Das Spiel nutzt die Sprache des DS. Stell sie in melonDS unter Config → Emu settings → Firmware ein (Override firmware settings).", azahar: "Das Spiel nutzt die Systemsprache. Stell sie in Azahar unter Emulation → Konfigurieren → System ein.", cemu: "Das Spiel nutzt die Konsolensprache. Stell sie in Cemu unter Optionen → Konsolensprache ein." };
// Anzeigename einer Spieldatei. Entpackte Wii-U-Spiele (Ordner mit code, content, meta) zeigen den Ordnernamen.
function fileLabel(p) { var a = String(p || "").split(/[\\/]/); var n = a.pop(); if (/\.rpx$/i.test(n) && a.length >= 2 && /^code$/i.test(a[a.length - 1])) return a[a.length - 2] + " (Ordner)"; return n; }
function emuReady(g) { return !!(D.cfg.custom[g.t] || D.cfg.emuPaths[g.emu]); }
function verName(c) { // Region und Sprachen einer Spieldatei
  if (c.trans) return "Fan-Übersetzung · " + (LANGN[c.trans] || c.trans);
  return (c.region || "Unbekannte Region") + (c.langs && c.langs.length ? " · " + c.langs.map(function (l) { return LANGN[l] || l; }).join(", ") : "");
}
function noRom(g) { return !D.cfg.custom[g.t] && D.emus[g.emu] && D.emus[g.emu].noRom; }
function gone(key) { return !!D.cfg.files[key] && (D.missing || []).indexOf(key) >= 0; }
function hasFile(g) { return noRom(g) || g.slots.some(function (_, i) { var k = g.t + "#" + i; return D.cfg.files[k] && !gone(k); }); }
function status(g) {
  if (RUN[g.t]) return ["Läuft gerade", "ok"];
  if (!emuReady(g)) return g.emu === "custom" ? ["Programm wählen", ""] : [SYS[g.emu] + " fehlt", ""];
  if (!hasFile(g)) return ["Spieldatei fehlt", ""];
  return ["Bereit", "ok"];
}
function fmtMin(m) { m = Math.max(0, Math.round(m || 0)); var h = Math.floor(m / 60), r = m % 60; return h ? (h + " h" + (r ? " " + r + " min" : "")) : (r + " min"); }
function fmtDate(s) { if (!s) return "—"; var d = new Date(s); return d.toLocaleDateString("de-DE") + ", " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }
function cover(g) { var c = COV[g.t]; return c && c[0]; }

/* ---------- Startbildschirm ---------- */
(function () {
  var sp = $("splash"), b = $("start"), done = false;
  document.documentElement.classList.add("splash-on");
  function go() {
    if (done) return; done = true;
    try { var a = new Audio("Klick.wav"); a.volume = .6; a.play().catch(function () {}); } catch (e) {}
    document.removeEventListener("keydown", onKey, true);
    document.documentElement.classList.remove("splash-on");
    sp.classList.add("out"); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 700);
    setTimeout(function () { var c = document.querySelector(".gcard"); if (c) c.focus(); }, 300);
  }
  function onKey(e) { if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); go(); } e.stopPropagation(); }
  document.addEventListener("keydown", onKey, true); b.onclick = go; window.splashGo = go;
  try { b.focus(); } catch (e) {}
})();

/* ---------- Navigation rechts ---------- */
var tabs = $("tabs"), tabEls = {}, secs = [];
var NAVMENU = [
  ["", [["home", "play", "Start", "Weiterspielen"], ["lib", "grid", "Bibliothek", "Alle Spiele"]]],
  ["Zusammen", [["fr", "users", "Freunde", "Chat, wer online ist, Seeds teilen"], ["on", "sword", "Online-Räume", "Zusammen spielen, Rennen, Seed des Tages"]]],
  ["Mehr", [["mw", "layers", "Multiworld", "Allein, mehrere Spiele verbunden"], ["ch", "book", "Hyrule-Chronik", "Zeitleiste, Erfolge, Bilder"], ["emu", "hdd", "Emulatoren", "Installieren und Updates"]]]];
// Oben das feste Menü, darunter die Spiele mit eigenem Scrollbereich
function buildTabs() {
  tabs.innerHTML = ""; tabEls = {};
  var top = el("div", "navtop"), list = el("div", "navgames");
  NAVMENU.forEach(function (m) {
    if (m[0]) top.appendChild(el("div", "navh", m[0]));
    m[1].forEach(function (x) {
      var b = el("button", "tab"); b.type = "button"; b.title = x[3]; b.innerHTML = ic(x[1], "s18") + '<span class="tlab">' + x[2] + "</span>";
      b.onclick = function () { show(x[0]); }; top.appendChild(b); tabEls[x[0]] = b;
      if (x[0] === "fr") { b.appendChild(el("i", "nb hide")); var f = el("div"); f.id = "navFr"; top.appendChild(f); } // wer gerade online ist (freunde-seite.js)
    });
  });
  var gh = el("div", "navh navgh", "Spiele"), all = el("button", "navall"); all.type = "button"; gh.appendChild(all); list.appendChild(gh);
  secs = [];
  var auf = function () { return secs.some(function (x) { return !st.nf[x.k]; }); }, zeig = function () { all.textContent = auf() ? "Alle zuklappen" : "Alle aufklappen"; };
  all.onclick = function () { var zu = auf(); secs.forEach(function (x, i) { if (zu) st.nf[x.k] = 1; else delete st.nf[x.k]; fold(i); }); save(); zeig(); };
  groups().forEach(function (sec, si) {
    var fk = sec.k;
    var nh = el("button", "nh"); nh.type = "button"; nh.innerHTML = '<span class="chev">' + ic("chev", "s14") + "</span>";
    nh.appendChild(el("span", null, sec.h)); nh.appendChild(el("span", "nc", String(sec.g.length))); list.appendChild(nh);
    secs[si] = { btn: nh, tabs: [], k: fk };
    nh.onclick = function () { if (st.nf[fk]) delete st.nf[fk]; else st.nf[fk] = 1; save(); fold(si); zeig(); };
    sec.g.forEach(function (g) {
      var tb = el("button", "tab sub"); tb.type = "button"; tb.appendChild(el("span", "tlab", g.s)); var sm = el("small"); tb.appendChild(sm); g._ts = sm;
      tb.onclick = function () { show("game", g); }; list.appendChild(tb); tabEls[g.t] = tb; secs[si].tabs.push(tb);
    });
    fold(si);
  });
  zeig(); tabs.appendChild(top); tabs.appendChild(list); if (window.__fchat) __fchat.leiste(true);
}
function fold(si) { var x = secs[si], f = !!st.nf[x.k]; x.btn.classList.toggle("folded", f); x.btn.setAttribute("aria-expanded", f ? "false" : "true"); x.tabs.forEach(function (t) { t.classList.toggle("fh", f); }); }
function refreshTabs() {
  ALL.forEach(function (g) { var s = status(g), r = !!RUN[g.t], b = tabEls[g.t]; g._ts.textContent = r ? "läuft" : ""; b.classList.toggle("bereit", s[1] === "ok"); b.classList.toggle("laeuft", r); b.title = g.t + ": " + s[0]; });
  Object.keys(tabEls).forEach(function (k) {
    var b = tabEls[k], on = (view === "game" && curGame && curGame.t === k) || (view !== "game" && view === k); b.classList.toggle("act", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}
// Geöffnetes Spiel in der Liste zeigen, ohne die Seite selbst zu bewegen
function navSicht() { var b = curGame && tabEls[curGame.t], l = b && b.closest(".navgames"); if (!b || !b.offsetParent) return; var q = b.getBoundingClientRect(), z = l.getBoundingClientRect(); if (q.top < z.top + 30) l.scrollTop -= z.top + 30 - q.top; else if (q.bottom > z.bottom) l.scrollTop += q.bottom - z.bottom + 8; }

/* ---------- Verlauf: Zurück / Vor wie im Browser oder im Windows Explorer ---------- */
var NAV = { back: [], fwd: [], max: 50 };
function navKey(v, g) { return v + (v === "game" && g ? ":" + g.t : ""); }
function navCur() { return view ? { v: view, t: view === "game" && curGame ? curGame.t : null } : null; }
function navGo(e) { var g = e.t ? ALL.find(function (z) { return z.t === e.t; }) : null; if (e.v === "game" && !g) return false; show(e.v, g, { nav: true }); return true; }
function navBack() { while (NAV.back.length) { var e = NAV.back.pop(), c = navCur(); if (c) NAV.fwd.push(c); if (navGo(e)) return true; NAV.fwd.pop(); } navBtns(); return false; }
function navFwd() { while (NAV.fwd.length) { var e = NAV.fwd.pop(), c = navCur(); if (c) NAV.back.push(c); if (navGo(e)) return true; NAV.back.pop(); } navBtns(); return false; }
function navName(e) { return e ? (e.v === "game" ? e.t : { home: "Start", lib: "Bibliothek", emu: "Emulatoren", fr: "Freunde", on: "Online-Räume", mw: "Multiworld", ch: "Hyrule-Chronik" }[e.v]) : ""; }
function navBtns() {
  var b = $("navBack"), f = $("navFwd"); if (!b || !f) return;
  var lb = NAV.back[NAV.back.length - 1], lf = NAV.fwd[NAV.fwd.length - 1];
  b.disabled = !lb; f.disabled = !lf;
  b.title = lb ? "Zurück zu „" + navName(lb) + "“ (Alt+←)" : "Zurück (Alt+←)"; f.title = lf ? "Vor zu „" + navName(lf) + "“ (Alt+→)" : "Vor (Alt+→)";
}
function topView() { return view === "lib" || view === "home"; }
/* Zurück: im Verlauf, sonst zur Bibliothek */
function goBack() { if (!navBack() && !topView()) show("lib"); }
(function () {
  var last = 0; function once() { var n = Date.now(); if (n - last < 250) return false; last = n; return true; }
  window.__navBack = function () { if (once()) goBack(); }; window.__navFwd = function () { if (once()) navFwd(); };
  // Maustasten "Zurück"/"Vor" (seitliche Daumentasten)
  window.addEventListener("mouseup", function (e) { if (e.button === 3) { e.preventDefault(); window.__navBack(); } else if (e.button === 4) { e.preventDefault(); window.__navFwd(); } });
  window.addEventListener("mousedown", function (e) { if (e.button === 3 || e.button === 4) e.preventDefault(); });
})();

function show(v, g, o) {
  o = o || {};
  if (!o.nav && view && navKey(view, curGame) !== navKey(v, g)) { NAV.back.push(navCur()); if (NAV.back.length > NAV.max) NAV.back.shift(); NAV.fwd = []; }
  view = v; curGame = g || null; gtab = "play"; navBtns();
  ["homesec", "libsec", "gvsec", "emusec", "frsec", "onsec", "mwsec", "chsec"].forEach(function (id) { $(id).classList.add("hide"); });
  var sec = { home: "homesec", lib: "libsec", game: "gvsec", emu: "emusec", fr: "frsec", on: "onsec", mw: "mwsec", ch: "chsec" }[v]; $(sec).classList.remove("hide");
  if (v === "home") drawHome(true); else if (v === "lib") drawLib(); else if (v === "game") drawGame(g); else if (v === "emu") drawEmu(); else if (v === "fr") { if (window.__fchat) __fchat.seite(); } else if (v === "mw") { if (window.drawMulti) drawMulti(); } else if (v === "ch") { if (window.drawChronik) drawChronik(); } else drawOnline();
  refreshTabs(); navSicht(); window.scrollTo(0, 0);
}

/* Doppelklick auf eine Karte startet das Spiel. Der erste Klick öffnet schon die Spielseite, der zweite landet darum nicht mehr
   auf der Karte, sondern auf irgendeinem Knopf der Spielseite. Er wird hier abgefangen und zählt als Doppelklick. */
var DBL = null;
document.addEventListener("click", function (e) {
  var d = DBL; if (!d || e.detail < 2) return; DBL = null;
  if (Date.now() - d.t > 600 || view !== "game" || curGame !== d.g) return;
  e.preventDefault(); e.stopPropagation(); play(d.g);
}, true);

/* ---------- Bibliothek ---------- */
function drawLib() {
  var L = $("libsec"); L.innerHTML = "";
  var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Bibliothek")); tl.appendChild(el("p", null, "Wähle ein Spiel. Enter öffnet es, ein Doppelklick startet es sofort."));
  var sr = el("label", "srch"); sr.innerHTML = ic("search", "s14"); var inp = el("input"); inp.placeholder = "Spiel suchen …"; inp.value = query; sr.appendChild(inp);
  inp.oninput = function () { query = inp.value; drawGrid(); };
  var tr = el("div", "ptools"), sw = el("span", "selw sortsel"), se = el("select"); sw.innerHTML = ic("grid", "s14"); se.setAttribute("aria-label", "Bibliothek sortieren"); se.title = "Bibliothek sortieren";
  SORTS.forEach(function (x) { var op = el("option", null, "Sortieren: " + x[1]); op.value = x[0]; se.appendChild(op); }); se.value = sortMode();
  se.onchange = function () { setSort(se.value); }; sw.appendChild(se); tr.appendChild(sw); tr.appendChild(sr);
  top.appendChild(tl); top.appendChild(tr); L.appendChild(top);
  var box = el("div"); box.id = "libbox"; L.appendChild(box); drawGrid();
}
function drawOver() { if (view === "home") drawHome(); else drawGrid(); } // Startseite oder Bibliothek neu zeichnen
function drawGrid() {
  var box = $("libbox"); if (!box) return; box.innerHTML = ""; var q = query.trim().toLowerCase();
  var mode = sortMode();
  groups().forEach(function (sec) {
    var list = sec.g.filter(function (g) { return !q || (g.t + " " + g.s + " " + g.p).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) return;
    var hh = el("h2", "lib-h", sec.h); if (mode !== "tl" && sec.n) hh.appendChild(el("small", "lib-hn", sec.n)); box.appendChild(hh);
    var grid = el("div", "libgrid"); box.appendChild(grid);
    list.forEach(function (g) { grid.appendChild(gameCard(g, mode === "tl" ? g.p : g.p + " · " + ZELDA[g.si].h.replace(/^\d+ · /, ""))); });
  });
  if (!box.children.length) box.appendChild(el("p", "lib-n", "Kein Spiel gefunden."));
}
function gameCard(g, meta) {
      var cd = el("button", "gcard"), gi = el("span", "gimg"), im = el("img"); im.alt = ""; im.draggable = false; gi.appendChild(im); cd.appendChild(gi);
      var c = cover(g); if (c) { im.src = c; cd.classList.add("has-img"); } im.onerror = function () { cd.classList.remove("has-img"); };
      var tp = el("span", "gtop"); tp.appendChild(el("b", null, g.t)); var s = status(g), ss = el("span", "lst" + (s[1] ? " " + s[1] : "")); ss.innerHTML = s[1] === "ok" ? ic("check", "s12") : ""; ss.appendChild(document.createTextNode(s[0]));
      cd.appendChild(tp); cd.appendChild(el("span", "meta", meta)); ss.classList.add("lrow"); cd.appendChild(ss);
      if (RUN[g.t]) cd.classList.add("run");
      cd.onclick = function () { DBL = { g: g, t: Date.now() }; show("game", g); };
      cd.dataset.t = g.t; return cd;
}

/* ---------- Spielansicht ---------- */
function btn(icn, txt, cls, fn) { var b = el("button", "btn" + (cls ? " " + cls : "")); b.type = "button"; b.innerHTML = ic(icn, "s14") + "<span></span>"; b.lastChild.textContent = txt; b.onclick = fn; return b; }
function card(icn, title) { var c = el("div", "lcard"), h = el("h3"); h.innerHTML = ic(icn, "s18"); h.appendChild(document.createTextNode(title)); c.appendChild(h); return c; }
/* Drei Reiter: Jede Karte sagt mit dataset.tab, wohin sie gehört ("help" oder "set"). Ohne Angabe steht sie unter „Spielen“. */
var gtab = "play", GTABS = [["play", "play", "Spielen"], ["help", "bulb", "Hilfe"], ["set", "settings", "Einstellungen"]];
function gameTabs(V) {
  var tb = el("div", "seg ontabs gtabs"); tb.setAttribute("role", "tablist");
  function mark() { V.dataset.tab = gtab; [].forEach.call(tb.children, function (b) { var on = b.dataset.k === "gtab-" + gtab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }); }
  GTABS.forEach(function (x) { var b = btn(x[1], x[2], "", function () { gtab = x[0]; mark(); }); b.setAttribute("role", "tab"); b.dataset.k = "gtab-" + x[0]; tb.appendChild(b); });
  mark(); return tb;
}
function isFav(g) { return Array.isArray(st.fav) && st.fav.indexOf(g.t) >= 0; }
function favBtn(g) {
  var b = el("button", "favb"); b.type = "button"; b.dataset.k = "fav"; b.innerHTML = ic("star", "s18");
  function mark() { var on = isFav(g); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.title = on ? "Aus den Favoriten nehmen" : "Zu den Favoriten"; b.setAttribute("aria-label", b.title); }
  b.onclick = function () { st.fav = isFav(g) ? st.fav.filter(function (t) { return t !== g.t; }) : (Array.isArray(st.fav) ? st.fav : []).concat(g.t); save(); mark(); toast(isFav(g) ? "Steht jetzt bei den Favoriten auf der Startseite." : "Aus den Favoriten genommen."); };
  mark(); return b;
}
// Großes Bild mit Titel, Zeile darunter und Platz für die Knöpfe (Spielseite und Startseite)
function heroBox(g, line) {
  var hero = el("div", "hero"), c = cover(g);
  if (c) { var im = el("img"); im.src = c; im.alt = ""; im.onerror = function () { im.remove(); }; hero.appendChild(im); }
  else { var nc = el("div", "nocov"); nc.innerHTML = '<svg viewBox="0 0 100 87"><g fill="#D9AF58"><polygon points="50,2 74,43.5 26,43.5"/><polygon points="26,43.5 50,85 2,85"/><polygon points="74,43.5 98,85 50,85"/></g></svg>'; hero.appendChild(nc); }
  hero.appendChild(el("div", "shade"));
  var htx = el("div", "htx"), ht = el("div"), act = el("div", "hact"); ht.appendChild(el("h2", null, g.t)); ht.appendChild(el("div", "hm", line)); htx.appendChild(ht); htx.appendChild(act); hero.appendChild(htx);
  return { hero: hero, act: act };
}
function drawGame(g) {
  var V = $("gvsec"); V.innerHTML = "";
  var bk = btn("left", "Zurück zur Bibliothek", "sm gback", function () { show("lib"); }); V.appendChild(bk);
  var hb = heroBox(g, g.p + " · " + ZELDA[g.si].h), act = hb.act, c = cover(g); hb.hero.appendChild(favBtn(g));
  var pb = btn("play", RUN[g.t] ? "Läuft …" : "Spielen", "go", function () { play(g); }); pb.id = "playBtn"; pb.disabled = !!RUN[g.t]; act.appendChild(pb);
  if (g.online) act.appendChild(btn("sword", "Online", "", function () { st.roomGame = g.online; save(); show("on"); }));
  if ((g.emu === "soh" || g.emu === "2s2h") && !D.cfg.custom[g.t]) act.appendChild(btn("sword", "Koop", "", function () { st.roomGame = g.emu === "soh" ? "coop" : "coopmm"; save(); show("on"); }));
  V.appendChild(hb.hero);
  // Mehrere Spieldateien gefunden (z. B. verschiedene Sprachen): Knopf, der alle untereinander zeigt
  var vbox = el("div", "verbox");
  g.slots.forEach(function (s, i) {
    var key = g.t + "#" + i, C = (D.cfg.cands || {})[key] || [], cur = C.find(function (c) { return c.p === D.cfg.files[key]; }); if (C.length < 2) return;
    var vb = btn("folder", "", "verbtn", async function () {
      var p = await chooseVersion(g, key, C, noRom(g) ? "Welche Version für die Spieldaten?" : "Welche Version spielen?"); if (!p) return;
      try { await api.setFile(key, p); D = await api.state(); if (view === "game" && curGame === g) drawGame(g); refreshTabs(); } catch (x) { toast(String(x.message || x).replace(/^.*Error: /, "")); }
    });
    vb.lastChild.textContent = (s.l ? s.l + ": " : "Version: ") + (cur ? verName(cur) : "wählen"); vb.appendChild(el("small", null, C.length + " gefunden")); vb.insertAdjacentHTML("beforeend", ic("chev", "s14")); vbox.appendChild(vb);
  });
  if (vbox.children.length) V.appendChild(vbox);
  V.appendChild(gameTabs(V));
  if (g.i) V.appendChild(el("p", "ginfo", g.i));
  var grid = el("div", "lgrid"); V.appendChild(grid);

  // Spieldatei
  var cf = card("folder", g.slots.length > 1 ? "Spieldateien" : "Spieldatei"); cf.dataset.tab = hasFile(g) ? "set" : "play"; // was zum Spielen noch fehlt, steht gleich vorn
  g.slots.forEach(function (s, i) {
    var key = g.t + "#" + i, f = D.cfg.files[key];
    if (s.l) cf.appendChild(el("p", null, s.l));
    var C = (D.cfg.cands || {})[key] || [], cur = C.find(function (c) { return c.p === f; });
    cf.appendChild(el("div", "path", f || (noRom(g) ? "Nicht nötig: Der PC-Port fragt beim ersten Start einmal nach deiner Spieldatei." : "Noch keine Datei zugeordnet.")));
    if (gone(key) && !noRom(g)) cf.appendChild(el("p", "note", "Diese Datei gibt es nicht mehr. Ist das Laufwerk angeschlossen? Sonst wähle die Datei neu aus."));
    if (g.emu === "cemu" && !D.cfg.custom[g.t]) cf.appendChild(el("p", "note", "Cemu spielt .wua-Dateien, entpackte Spielordner (mit code, content und meta, darin wählst du code → .rpx) und .wud/.wux-Abbilder. Für .wud/.wux braucht Cemu die keys.txt von deiner eigenen Konsole. Updates und DLC (z. B. Erweiterungspässe) installierst du einmal in Cemu unter Datei → „Installiere Spiel, Update oder DLC“."));
    if (cur && cur.trans) cf.appendChild(el("p", "note", "Fan-Übersetzung · " + (LANGN[cur.trans] || cur.trans)));
    else if (cur && (cur.region || (cur.langs && cur.langs.length > 1))) cf.appendChild(el("p", "note", [cur.region, cur.langs && cur.langs.length > 1 ? cur.langs.map(function (l) { return LANGN[l] || l; }).join(", ") : ""].filter(Boolean).join(" · ")));
    var r = el("div", "row");
    r.appendChild(btn("folderplus", "Datei wählen", "sm", async function () { var x = await api.pickFile(key); if (x) { D = await api.state(); drawGame(g); refreshTabs(); } }));
    if (f) r.appendChild(btn("external", "Im Ordner zeigen", "sm", function () { api.openDir(f); }));
    cf.appendChild(r);
  });
  grid.appendChild(cf);
  if (g.patch) grid.appendChild(patchCard(g));

  // Sprache (bei Versionen mit mehreren Sprachen, z. B. aus Europa)
  var langs = []; g.slots.forEach(function (s, i) { var k = g.t + "#" + i, c = ((D.cfg.cands || {})[k] || []).find(function (x) { return x.p === D.cfg.files[k]; }); if (c && c.langs) c.langs.forEach(function (l) { if (langs.indexOf(l) < 0) langs.push(l); }); });
  if (langs.length > 1) {
    var cl = card("info", "Sprache"); cl.dataset.tab = "set"; var lv = (D.cfg.lang || {})[g.t] || "";
    var seg = el("div", "seg catseg"); [""].concat(langs).forEach(function (l) {
      var b = el("button", "segb" + (l === lv ? " on" : ""), l ? (LANGN[l] || l) : "Automatisch"); b.type = "button";
      b.onclick = async function () { await api.setLang(g.t, l); D.cfg.lang = D.cfg.lang || {}; if (l) D.cfg.lang[g.t] = l; else delete D.cfg.lang[g.t]; drawGame(g); };
      seg.appendChild(b); });
    cl.appendChild(seg);
    var auto = g.emu === "dolphin" && !D.cfg.custom[g.t];
    cl.appendChild(el("p", "note", auto ? "Der Launcher startet das Spiel in Dolphin direkt in dieser Sprache." : (LANGHINT[g.emu] || "Die Sprache stellst du im Spiel oder im Emulator ein.")));
    grid.appendChild(cl);
  }

  // Programm
  var cp = card("hdd", "Programm"), e = D.emus[g.emu], inst = D.cfg.emuPaths[g.emu];
  cp.dataset.tab = emuReady(g) ? "set" : "play";
  if (D.cfg.custom[g.t]) { cp.appendChild(el("p", null, "Eigenes Programm")); cp.appendChild(el("div", "path", D.cfg.custom[g.t])); }
  else if (e) { cp.appendChild(el("p", null, e.name + " · " + e.systems)); cp.appendChild(el("div", "path", inst ? "Installiert: " + inst.version : "Noch nicht installiert. Der Launcher lädt es von der offiziellen Seite.")); }
  else { cp.appendChild(el("p", null, "Für dieses Spiel wählst du selbst ein Programm, zum Beispiel einen anderen Emulator.")); }
  var pr = el("div", "eprog"), pi = el("i"); pr.appendChild(pi); var pm = el("div", "emsg"); if (e && !D.cfg.custom[g.t]) { cp.appendChild(pr); cp.appendChild(pm); pr.style.display = "none"; }
  var r2 = el("div", "row");
  if (e && !D.cfg.custom[g.t]) r2.appendChild(btn(inst ? "refresh" : "download", inst ? "Aktualisieren" : "Installieren", inst ? "sm" : "sm go", async function () { pr.style.display = ""; try { await install(g.emu, pi, pm); if (view === "game" && curGame === g) drawGame(g); } catch (x) {} }));
  r2.appendChild(btn("folder", "Eigenes Programm wählen", "sm", async function () { var x = await api.pickCustom(g.t); if (x) { D.cfg.custom[g.t] = x; drawGame(g); refreshTabs(); } }));
  if (D.cfg.custom[g.t] && g.emu !== "custom") r2.appendChild(btn("undo", "Standard nutzen", "sm", async function () { await api.clearCustom(g.t); delete D.cfg.custom[g.t]; drawGame(g); refreshTabs(); }));
  cp.appendChild(r2); grid.appendChild(cp);

  // Spielzeit
  var ct = card("timer", "Spielzeit"), p = D.cfg.play[g.t] || {};
  ct.appendChild(el("div", "big", fmtMin(p.min))); ct.appendChild(el("p", null, "Zuletzt gespielt: " + fmtDate(p.last)));
  ct.appendChild(el("p", "emsg", "Wird automatisch gemessen, solange das Spiel über den Launcher läuft."));
  grid.appendChild(ct);

  // Cover
  var cc = card("image", "Cover und Spielstände"); cc.dataset.tab = "set";
  cc.appendChild(el("p", null, c ? "Das Bild kommt aus deinem Cover-Ordner." : "Kein Bild gefunden. Leg eins in den Cover-Ordner dieses Spiels."));
  var r3 = el("div", "row"); r3.appendChild(btn("folder", "Cover-Ordner öffnen", "sm", function () { api.openCovers(g.t); })); r3.appendChild(btn("folder", "Spielstände öffnen", "sm", function () { api.dirOpen("saves", g.t); })); r3.appendChild(btn("folder", "Sicherungen öffnen", "sm", function () { api.dirOpen("backup", g.t); })); r3.appendChild(btn("refresh", "Notfall-Spielstand", "sm", function () { rescueSave(g); })); cc.appendChild(r3);
  grid.appendChild(cc);
}

/* ---------- Notfall-Spielstand: ältere Sicherung zurückholen ---------- */
async function rescueSave(g) {
  if (document.querySelector(".zlvdlg")) return;
  var err = function (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); }, L;
  try { L = await api.saveList(g.t); } catch (e) { return err(e); }
  if (!L.length) return toast("Für " + g.t + " gibt es noch keine Sicherung.");
  var bg = el("div", "zlvdlg"), box = el("div", "zlvbox"), busy = false; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); box.style.maxHeight = "88vh"; box.style.overflowY = "auto";
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
  function close() { if (busy) return; document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
  function foot(txt, fn) { var r = el("div", "row"), b = el("button", "btn sm", txt); b.type = "button"; b.onclick = fn; r.style.marginTop = "10px"; r.appendChild(b); box.appendChild(r); return r; }
  function focus() { var f = box.querySelector("button:not(:disabled)"); if (!f) return; if (document.documentElement.classList.contains("padnav") && window.padMark) padMark(f); else f.focus(); }
  function pick() {
    box.innerHTML = ""; box.appendChild(el("h2", null, "Notfall-Spielstand")); box.appendChild(el("p", "note", "Wähle den Stand, mit dem du weiterspielen willst."));
    L.forEach(function (x) {
      var way = x.rel.split(/[\\/]/).slice(1).join(" · ") || "Normal"; box.appendChild(el("p", "note", way + " – " + x.name + (x.exists ? "" : " (gelöscht)"))).style.marginTop = "14px";
      x.versions.forEach(function (v) { var b = el("button", "zlvopt" + (v.live ? " cur" : "")); b.type = "button"; b.appendChild(el("b", null, fmtDate(v.t))); if (v.live) { b.disabled = true; b.appendChild(el("small", null, "Jetziger Stand")); } b.onclick = function () { ask(x, v, way); }; box.appendChild(b); });
    });
    foot("Abbrechen", close); box.scrollTop = 0; focus();
  }
  function ask(x, v, way) {
    box.innerHTML = ""; box.appendChild(el("h2", null, "Stand vom " + fmtDate(v.t) + " laden?")); box.appendChild(el("p", "note", way + " – " + x.name + (x.exists ? ". Dein jetziger Stand wird vorher gesichert und steht danach auch in dieser Liste." : ". Der gelöschte Spielstand kommt zurück.")));
    var r = foot("Laden", async function () {
      if (busy) return; busy = true;
      try { await api.saveRestore(g.t, x.rel, x.name, v.s); busy = false; close(); toast("Spielstand vom " + fmtDate(v.t) + " ist wieder da."); } catch (e) { busy = false; close(); err(e); }
    }), z = el("button", "btn sm", "Zurück"); z.type = "button"; z.onclick = function () { if (!busy) pick(); }; r.appendChild(z); focus();
  }
  bg.addEventListener("click", function (e) { if (e.target === bg) close(); }); document.addEventListener("keydown", onKey, true);
  bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: close }; pick();
}

/* ---------- Fan-Übersetzung (Patch-Datei auf die eigene Spieldatei anwenden) ---------- */
var PATCHP = {};
function patchCard(g) {
  var c = card("info", "Übersetzung"), again = async function () { D = await api.state(); refreshTabs(); if (view === "game" && curGame === g) drawGame(g); };
  var fail = function (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); };
  api.patchInfo(g.t).then(function (s) {
    if (s.translated) c.dataset.tab = "set";
    c.appendChild(el("p", null, s.translated ? "Übersetzte Spieldatei gefunden (" + s.lang + ")." : s.busy ? "Die Übersetzung wird erstellt …"
      : s.original && s.patch ? "Spieldatei und Patch sind da. Der Launcher erstellt daraus eine übersetzte Kopie, dein Original bleibt unverändert."
      : s.original ? "Es fehlt noch die Patch-Datei der Fan-Übersetzung. Lade sie von der Projektseite und leg sie in den Patches-Ordner oder wähle sie hier aus, auch als .zip."
      : "Es fehlt noch deine Spieldatei: die japanische Version oder eine schon übersetzte Datei."));
    if (s.patch) c.appendChild(el("div", "path", "Patch: " + s.patch));
    var pr = el("div", "eprog"), pi = el("i"); pr.appendChild(pi); c.appendChild(pr); pr.style.display = s.busy ? "" : "none"; PATCHP[g.t] = { pr: pr, pi: pi };
    var r = el("div", "row");
    if (s.original && s.patch && !s.translated) { var b = btn("sparkle", "Übersetzen", "sm go", async function () { b.disabled = true; try { await api.patchRun(g.t); toast("Die Übersetzung ist fertig."); } catch (e) { fail(e); } again(); }); b.disabled = s.busy; r.appendChild(b); }
    if (!s.translated) r.appendChild(btn("folderplus", "Patch-Datei wählen", "sm", async function () { try { if (await api.patchAdd(g.t)) again(); } catch (e) { fail(e); } }));
    r.appendChild(btn("folder", "Patches-Ordner öffnen", "sm", function () { api.dirOpen("patches", g.t); }));
    r.appendChild(btn("external", "Projektseite", "sm", function () { api.open(s.page); }));
    c.appendChild(r);
  }).catch(fail);
  return c;
}
api.onPatch(async function (d) {
  var x = PATCHP[d.title]; if (x) { x.pr.style.display = ""; x.pi.style.width = d.pct + "%"; }
  if (d.done) { D = await api.state(); refreshTabs(); if (view === "lib" || view === "home") drawOver(); if (view === "game" && curGame && curGame.t === d.title) drawGame(curGame); }
});

async function play(g, slot) {
  if (RUN[g.t]) return toast(g.t + " läuft bereits.");
  if (!emuReady(g)) { if (g.emu === "custom") { show("game", g); return toast("Wähle zuerst unter „Programm“ deinen Emulator."); } toast(SYS[g.emu] + " wird installiert …"); try { await install(g.emu); } catch (e) { return; } }
  if (slot === undefined && g.slots.length > 1) { show("game", g); return toast("Wähle oben, welches Oracle-Spiel du starten willst."); }
  if (!hasFile(g)) { show("game", g); return toast("Ordne zuerst deine Spieldatei zu."); }
  try { await api.launch(g.t, slot || 0); toast(g.t + " startet …"); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); }
}
async function install(id, pi, pm) {
  window._inst = window._inst || {}; var was = window._inst[id] || {}, me = window._inst[id] = { pi: pi || was.pi, pm: pm || was.pm, busy: (was.busy || 0) + 1 };
  try { D.cfg.emuPaths[id] = await api.install(id); toast(D.emus[id].name + " ist installiert."); refreshTabs(); return D.cfg.emuPaths[id]; }
  catch (e) { var m = String(e.message || e).replace(/^.*Error: /, ""); if (me.pm) me.pm.textContent = "Fehler: " + m; toast(D.emus[id].name + ": " + m); throw e; }
  finally { window._inst[id].busy = 0; }
}
api.onProgress(function (d) { var x = window._inst && window._inst[d.id]; if (x && x.pi) { x.pi.style.width = d.pct + "%"; x.pi.parentNode.style.display = ""; } if (x && x.pm) x.pm.textContent = d.msg;
  if (!x || !x.busy) toast(D.emus[d.id].name + (d.pct < 100 ? " wird eingerichtet, bitte den Launcher offen lassen. " : ": ") + d.msg); }); // beim Spielstart eingerichtet: Dort gibt es sonst keine Anzeige
api.onRun(function (d) {
  if (d.on) { RUN[d.title] = 1; (D.cfg.play[d.title] = D.cfg.play[d.title] || { min: 0 }).last = new Date().toISOString(); } else { delete RUN[d.title]; if (d.play) D.cfg.play[d.title] = d.play; }
  refreshTabs(); if (view === "lib" || view === "home") drawOver(); if (view === "game" && curGame && curGame.t === d.title) drawGame(curGame);
});
api.onError(function (d) { if (d.info) return toast(d.title + ": " + d.msg); delete RUN[d.title]; toast(d.title + ": " + d.msg); refreshTabs(); });

/* ---------- Emulatoren ---------- */
function drawEmu() {
  var V = $("emusec"); V.innerHTML = "";
  var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Emulatoren")); tl.appendChild(el("p", null, "Der Launcher lädt jedes Programm direkt von der offiziellen Seite des Projekts. Spiele und BIOS-Dateien sicherst du selbst von deinen Konsolen."));
  top.appendChild(tl);
  var all = btn("download", "Alle installieren", "go", async function () { all.disabled = true; for (var id in D.emus) if (!D.cfg.emuPaths[id] && !D.emus[id].opt) { try { await install(id, rows[id].pi, rows[id].pm); } catch (e) {} } all.disabled = false; drawEmu(); });
  top.appendChild(all); V.appendChild(top);
  var grid = el("div", "lgrid"), rows = {}; V.appendChild(grid);
  Object.keys(D.emus).forEach(function (id) {
    var e = D.emus[id], inst = D.cfg.emuPaths[id], c = card("hdd", e.name);
    c.appendChild(el("p", null, e.systems));
    var used = ALL.filter(function (g) { return g.emu === id; }).map(function (g) { return g.s; }); if (used.length || e.opt) c.appendChild(el("p", "emsg", e.opt ? e.note || "Wird beim Einrichten von Archipelago mit installiert." : "Für: " + used.join(", ")));
    var pr = el("div", "eprog"), pi = el("i"); pr.appendChild(pi); var pm = el("div", "emsg", inst ? "Installiert: " + inst.version : "Nicht installiert"); c.appendChild(pr); c.appendChild(pm);
    if (inst) pi.style.width = "100%";
    var run = window._inst && window._inst[id]; if (run && run.busy) { if (run.pi) pi.style.width = run.pi.style.width; if (run.pm) pm.textContent = run.pm.textContent; run.pi = pi; run.pm = pm; } // läuft noch: Anzeige weiterführen
    var r = el("div", "row");
    r.appendChild(btn(inst ? "refresh" : "download", inst ? "Aktualisieren" : "Installieren", inst ? "sm" : "sm go", async function () { try { await install(id, pi, pm); drawEmu(); } catch (x) {} }));
    if (inst) r.appendChild(btn("external", "Im Ordner zeigen", "sm", function () { api.openDir(inst.exe); }));
    r.appendChild(btn("external", "Projektseite", "sm", function () { api.open(e.page); }));
    c.appendChild(r); grid.appendChild(c); rows[id] = { pi: pi, pm: pm };
  });
}

/* ---------- Online-Räume ---------- */
function drawOnline() {
  var V = $("onsec"); V.innerHTML = "";
  var top = el("div", "ptop"), tl = el("div"); tl.appendChild(el("h2", null, "Online-Räume")); tl.appendChild(el("p", null, "Four Swords mit Freunden über das Internet spielen.")); top.appendChild(tl); V.appendChild(top);
  var grid = el("div", "lgrid"); V.appendChild(grid);
  var fsa = ALL.find(function (g) { return g.online === "dolphin"; }), fs = ALL.find(function (g) { return g.online === "gba"; });
  var c1 = card("sword", "Four Swords Adventures (GameCube)");
  c1.appendChild(el("p", null, "Bis zu 4 Spieler über Dolphin-Netplay, jeder mit eigenem GBA als Controller."));
  var ol = el("ol"); ["Alle Spieler installieren Dolphin über diesen Launcher und haben dieselbe Spieldatei.", "Host: In Dolphin unter Controller bei Port 1 bis 4 „GBA (Integriert)“ einstellen und das GBA-BIOS hinterlegen.", "Host: Extras → NetPlay starten → Reiter „Host“ → Spiel wählen → Host. Den Host-Code an die Freunde schicken.", "Freunde: Extras → NetPlay starten → Reiter „Verbinden“ → Host-Code eingeben.", "Host: Spieler den Ports zuweisen und Start drücken."].forEach(function (t) { ol.appendChild(el("li", null, t)); });
  c1.appendChild(ol);
  var r = el("div", "row"); r.appendChild(btn("play", "Dolphin für Netplay öffnen", "sm go", async function () { try { if (!emuReady(fsa)) await install("dolphin"); await api.launch(fsa.t, 0, "netplay"); } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } }));
  r.appendChild(btn("external", "Netplay-Anleitung", "sm", function () { api.open("https://dolphin-emu.org/docs/guides/netplay-guide/"); })); c1.appendChild(r); grid.appendChild(c1);
  var c2 = card("sword", "Four Swords (GBA)");
  c2.appendChild(el("p", null, "Online-Räume für die GBA-Version kommen im nächsten Update. mGBA verbindet mehrere Spieler bisher nur auf demselben PC."));
  c2.appendChild(el("p", "emsg", "Eigene Räume mit Raum-Code direkt im Launcher sind in Arbeit.")); grid.appendChild(c2);
}

/* ---------- Einstellungen ---------- */
(function () {
  var dlg = $("setDlg");
  function setCat(c) { st.setCat = c; save(); [].forEach.call(dlg.querySelectorAll(".set-tab"), function (t) { t.classList.toggle("act", t.dataset.cat === c); }); [].forEach.call(dlg.querySelectorAll(".set-sec"), function (p) { p.classList.toggle("cat-off", p.dataset.cat !== c); }); }
  [].forEach.call(dlg.querySelectorAll(".set-tab"), function (t) { t.onclick = function () { setCat(t.dataset.cat); }; });
  function open() { __profil.zeichne(); drawSchemes(); drawDirs(); drawStore(); $("covDir").textContent = (window._covDir || ""); dlg.classList.remove("hide"); setCat(st.setCat === "spiele" ? "ordner" : (st.setCat || "farbe")); }
  function close() { dlg.classList.add("hide"); }
  $("settings").onclick = open; $("setClose").onclick = close;
  dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !dlg.classList.contains("hide")) { e.preventDefault(); close(); } });
  $("covDirBtn").onclick = function () { api.openCovers(); };
  ZLSprache.auswahl($("sprWahl"), api.spracheSet);
  $("addDir").onclick = async function () { var n = await api.addDir(); if (n === null) return; D = await api.state(); drawDirs(); toast(n + (n === 1 ? " neues Spiel gefunden" : " neue Spiele gefunden")); refreshTabs(); if (view === "lib" || view === "home") drawOver(); };
  $("rescan").onclick = async function () { var n = await api.scan(); D = await api.state(); toast(n + (n === 1 ? " neues Spiel gefunden" : " neue Spiele gefunden")); refreshTabs(); if (view === "lib" || view === "home") drawOver(); };
})();
// Nach einem Ordnerwechsel gleich neu suchen, damit Spiele aus dem neuen Ordner sofort da sind
async function afterDir(k) {
  if (k === "covers") return loadCovers();
  if (k === "roms" || k === "inbox") { try { await api.scan(); D = await api.state(); } catch (e) {} }
  refreshTabs(); if (view === "lib" || view === "home") drawOver(); else if (view === "game" && curGame) drawGame(curGame); else if (view === "emu") drawEmu();
}
function drawStore() {
  var b = $("storeList"); if (!b || !D || !D.dirs) return; b.innerHTML = "";
  D.dirs.forEach(function (d) {
    var r = el("div", "storerow"), h = el("div", "sh"); h.appendChild(el("b", null, d.name)); if (!d.custom) h.appendChild(el("span", "badge", "Standard")); r.appendChild(h);
    r.appendChild(el("p", "path", d.path)); r.appendChild(el("p", "note", d.desc));
    var row = el("div", "row");
    row.appendChild(btn("folder", "Öffnen", "sm", function () { api.dirOpen(d.k); }));
    if (d.k === "saves") row.appendChild(btn("folder", "Sicherungen öffnen", "sm", function () { api.dirOpen("backup"); }));
    row.appendChild(btn("pen", "Ändern", "sm", async function () { try { var x = await api.dirChange(d.k); if (x.changed) { D = await api.state(); drawStore(); drawDirs(); afterDir(d.k); toast(d.name + ": " + (x.moved ? "Ordner gewechselt, Dateien verschoben." : "Ordner gewechselt.") + (x.skipped && x.skipped.length ? " " + x.skipped.length + " Einträge gab es im neuen Ordner schon, sie blieben im alten." : "") + (x.failed && x.failed.length ? " Nicht verschoben (gesperrt oder in Benutzung): " + x.failed.join(", ") + "." : "") + dirAside(x)); } } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } }));
    if (d.custom) row.appendChild(btn("refresh", "Zurück auf Standard", "sm", async function () { try { var x = await api.dirReset(d.k); if (x.changed) { D = await api.state(); drawStore(); drawDirs(); afterDir(d.k); toast(d.name + ": wieder Standard-Ordner." + dirAside(x)); } } catch (e) { toast(String(e.message || e).replace(/^.*Error: /, "")); } }));
    r.appendChild(row); b.appendChild(r);
  });
  var v = $("verNote"); if (v) v.textContent = "Boat2Frendian, Version " + (api.showVersion || D.version || api.version || "") + " · Inoffizielles Fanprojekt, nicht von Nintendo. „Zelda“ ist eine Marke von Nintendo.";
}
function dirAside(x) { return x.aside && x.aside.length ? " Im neuen Ordner lagen schon Spielstände (" + x.aside.join(", ") + "). Sie sind jetzt dort in „Alte Spielstände“." : ""; }
function drawDirs() {
  var b = $("dirList"); b.innerHTML = "";
  if (!D.cfg.romDirs.length) b.appendChild(el("p", "note", "Noch kein Ordner. Füge den Ordner hinzu, in dem deine Spieldateien liegen."));
  D.cfg.romDirs.forEach(function (d) { var r = el("div", "dirrow"); r.appendChild(el("span", "path", d)); if (d === D.cfg.romDefault) { r.appendChild(el("span", "badge", "Standard")); b.appendChild(r); return; } var x = el("button", "ib sm"); x.innerHTML = ic("trash", "s14"); x.title = "Entfernen"; x.onclick = async function () { await api.rmDir(d); D = await api.state(); drawDirs(); refreshTabs(); }; r.appendChild(x); b.appendChild(r); });
}
$("quitBtn").onclick = function () { api.quit(); };
$("fullBtn").onclick = function () { api.full(); };
/* Rechte Leiste ein- und ausfahren (bleibt gespeichert) */
function applyNavOff() {
  var off = !!st.navOff, b = $("navTgl"); document.documentElement.classList.toggle("navoff", off);
  b.setAttribute("aria-expanded", off ? "false" : "true"); b.title = (off ? "Rechte Leiste ausfahren" : "Rechte Leiste einfahren") + " (Strg+B)";
}
function toggleNav() { st.navOff = !st.navOff; save(); if (st.navOff && tabs.contains(document.activeElement)) $("navTgl").focus(); applyNavOff(); }
$("navTgl").onclick = toggleNav; applyNavOff();
$("navBack").onclick = function () { goBack(); }; $("navFwd").onclick = function () { navFwd(); };

/* ---------- Tastatur und Controller ---------- */
var PAD_DEF = { a: 0, b: 1, x: 2, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };
function padMap() { return Object.assign({}, PAD_DEF, st.padMap || {}); }
function cards() { return [].slice.call(document.querySelectorAll("#libsec .gcard")); }
/* Steuerung mit Controller: überall in der App, das aktuell gewählte Element wird deutlich markiert */
var NAVSEL = "button, a[href], input:not([type=hidden]), select, textarea, summary, .gcard, [tabindex]:not([tabindex='-1'])";
function navScope() { var v = document.querySelector(".zlvdlg"); if (v) return v; var d = $("setDlg"); return d && !d.classList.contains("hide") ? d : document; }
function navEls() {
  return [].slice.call(navScope().querySelectorAll(NAVSEL)).filter(function (e) {
    if (e.disabled || e.closest(".hide, .cat-off, [hidden], #splash")) return false;
    var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(e); return cs.visibility !== "hidden" && cs.display !== "none";
  });
}
/* Gemerkt wird nicht nur das Element, sondern auch, woran man es wiedererkennt: Seiten werden oft neu gezeichnet (Spiel startet, Cover geladen …).
   padMem merkt sich die Markierung jeder Seite, damit man beim Zurückgehen dort weitermacht. */
var padCur = null, padKey = null, padMem = {}, padWas = "", padBack = false, padWait = 0, padQuiet = 0, padEd = null;
function padOn() { return document.documentElement.classList.contains("padnav"); }
function padSeen() { return padOn() || [].some.call(navigator.getGamepads ? navigator.getGamepads() : [], Boolean); }
function padHold() { padQuiet = Date.now() + 600; } // Fensterwechsel melden Mausbewegungen, die keine sind
function padCtx() { return window.__vdlg ? "dlg:v" : !$("setDlg").classList.contains("hide") ? "dlg:set" : navKey(view, curGame); }
function padZone(e) { return e.closest("header, #konsbar, #tabs, main") || document.body; }
function padText(e) { return e.dataset.t || e.getAttribute("aria-label") || e.textContent.trim().slice(0, 80) || e.title || e.placeholder || ""; }
function keyOf(e) { var r = e.getBoundingClientRect(); return { id: e.id, tag: e.tagName, txt: padText(e), act: !!e.closest(".hact"), zone: padZone(e).id || padZone(e).tagName, x: r.left + r.width / 2, y: r.top + r.height / 2 + window.scrollY }; }
function padFind(k) {
  if (!k) return null; var L = navEls(), best = null, bd = 1e9;
  if (k.id) { var i = L.find(function (e) { return e.id === k.id; }); if (i) return i; }
  L.forEach(function (e) { var q = keyOf(e); if (q.zone !== k.zone) return; var d = Math.abs(q.x - k.x) + Math.abs(q.y - k.y); if (q.tag !== k.tag || q.txt !== k.txt) d += 1e5; if (d < bd) { bd = d; best = e; } });
  if (bd >= 1e5 && k.act) return null; // Startknöpfe haben gewechselt (Spiel gestartet oder geschlossen): wieder beim Startknopf anfangen
  return bd < 1e5 + 400 ? best : null; // sonst das, was jetzt an der Stelle steht
}
window.padMark = padMark;
window.padKeep = function (o, n) { if (padCur !== o) return; padCur = n; n.classList.add("padfocus"); }; // Element wurde beim Neuzeichnen ersetzt: Markierung behalten
function padMark(e, quick) {
  if (padEd && padEd.e !== e) padEdit(false);
  if (padCur && padCur !== e) padCur.classList.remove("padfocus");
  padCur = e; document.documentElement.classList.add("padnav");
  if (!e) return; e.classList.add("padfocus"); padWas = padCtx(); padKey = keyOf(e); padMem[padWas] = padKey; if (padWas.slice(0, 4) !== "dlg:") padMem[padWas + "|" + padKey.zone] = padKey;
  try { e.focus({ preventScroll: true }); } catch (x) {}
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: quick ? "auto" : "smooth" });
}
/* Womit eine Seite beginnt: auf der Spielseite mit „Spielen“ bzw. „Weiterspielen“, damit A dort sofort startet */
function padStart() {
  var L = navEls(), S = view === "game" && navScope() === document ? [".konsgo", "#playBtn", ".slotbtns .btn", ".hact .btn"] : window.__vdlg ? [".zlvopt.cur", ".zlvopt"] : navScope() !== document ? [".set-tab.act"] : view === "lib" ? [".gcard"] : view === "home" ? ["#homesec .konsgo", "#homesec .hact .go", "#homesec .gcard"] : [];
  for (var i = 0; i < S.length; i++) { var h = L.find(function (e) { return e.matches(S[i]) && !e.closest("#konsbar"); }); if (h) return h; }
  return L.find(function (e) { return e.closest("main, .dlg-body, .zlvdlg") && !e.closest("#konsbar") && !e.classList.contains("gback"); }) || null;
}
/* Läuft in jedem Bild mit: Nach Seitenwechsel oder Neuzeichnen steht die Markierung sofort wieder auf etwas Sinnvollem */
function padSync() {
  if (!padOn() || $("splash")) return;
  var c = padCtx();
  if (c !== padWas) {
    var back = padBack || padWas.slice(0, 4) === "dlg:" || c === "lib" || c === "home"; padBack = false; padWas = c; padEdit(false); if (padCur) padCur.classList.remove("padfocus"); padCur = null;
    padKey = back ? padMem[c] : null; padWait = Date.now() + 1500;
  }
  if (padCur && padCur.isConnected && !padCur.disabled && padCur.offsetParent !== null) { if (!padCur.classList.contains("padfocus")) padCur.classList.add("padfocus"); return; }
  var e = padFind(padKey) || padStart() || (Date.now() > padWait ? navEls()[0] : null); if (e) padMark(e, true);
}
/* Was optisch zusammengehört (Karte, Startleiste, Kachelreihe): Die Markierung geht erst darin weiter und dann zum nächsten Block, statt einen zu überspringen */
function padBox(e) { return e.closest(".lcard, .hero, .verbox, .ontiles, .ontabs") || e; }
function moveFocus(dir, quick) {
  var L = navEls(); if (!L.length) return;
  var a = padCur && L.indexOf(padCur) >= 0 ? padCur : (padOn() && L.indexOf(document.activeElement) >= 0 ? document.activeElement : null);
  if (!a) { padMark(padStart() || L[0]); return; }
  var r = a.getBoundingClientRect(), hor = dir === "left" || dir === "right", za = padZone(a), one = navScope() !== document;
  function seen(e) { var q = e.getBoundingClientRect(); return q.bottom > 60 && q.top < innerHeight; }
  if (!seen(a) && !one && za.tagName === "MAIN") { var v = L.find(function (e) { return padZone(e) === za && e.getBoundingClientRect().top > 70; }); if (v && seen(v)) { padMark(v, quick); return; } } // mit dem rechten Stick weggescrollt: im sichtbaren Teil weitermachen
  // Abstand in Laufrichtung (gap) und quer dazu (off, 0 bei Überdeckung)
  var C = []; L.forEach(function (c) {
    if (c === a || c.contains(a) || a.contains(c)) return; var q = c.getBoundingClientRect();
    var mid = hor ? (q.left + q.right - r.left - r.right) / 2 : (q.top + q.bottom - r.top - r.bottom) / 2; if (dir === "left" || dir === "up" ? mid > -5 : mid < 5) return;
    var gap = dir === "left" ? r.left - q.right : dir === "right" ? q.left - r.right : dir === "up" ? r.top - q.bottom : q.top - r.bottom;
    var off = hor ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
    var cen = Math.abs(hor ? (q.top + q.bottom - r.top - r.bottom) / 2 : (q.left + q.right - r.left - r.right) / 2);
    C.push({ e: c, z: one ? za : padZone(c), gap: Math.max(0, gap), over: gap < -8, off: off, cen: cen });
  });
  function best(M, f) { var b = null, bd = 1e9; M.forEach(function (c) { var d = f(c); if (d < bd) { bd = d; b = c; } }); return b && b.e; }
  function near(c) { return c.gap + c.off * 2 + c.cen * .3; }
  var same = C.filter(function (c) { return c.z === za && !c.over; }), n = null, blocks = !one && za.tagName === "MAIN" && !a.matches(".gcard"), ab = padBox(a);
  function row(M) { var g0 = Math.min.apply(null, M.map(function (c) { return c.gap; })); return M.filter(function (c) { return c.gap < g0 + 16; }); } // nur die nächste Reihe
  function inRow(M) { var R = row(M), on = R.find(function (c) { return c.e.matches(".seg > .on") && padBox(c.e) !== ab; }); return on ? on.e : best(R, function (c) { return c.off * 2 + c.cen; }); } // bei Umschaltern auf die aktive Auswahl
  function nextBox() { // nächster Block in Laufrichtung, links/rechts nur auf gleicher Höhe
    var A = ab.getBoundingClientRect(), B = [], b = null, bd = 1e9;
    C.forEach(function (c) { if (c.z !== za) return; var x = padBox(c.e); if (x === ab) return; var i = B.find(function (y) { return y.x === x; }); if (i) i.m.push(c); else B.push({ x: x, m: [c] }); });
    B.forEach(function (y) {
      var q = y.x.getBoundingClientRect(), gap = dir === "left" ? A.left - q.right : dir === "right" ? q.left - A.right : dir === "up" ? A.top - q.bottom : q.top - A.bottom;
      var off = hor ? Math.max(0, q.top - A.bottom, A.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
      if (y.x.matches(".gtabs")) { if (hor) return; off = 0; } // die Reiter stehen links, gehören aber zur ganzen Breite
      if (gap < -8 || (hor && off > 0)) return; var d = gap + off * 2; if (d < bd) { bd = d; b = y; }
    });
    if (!b) return null;
    if (!hor && b.x.matches(".hero")) return padStart(); // in die Startleiste immer auf „Spielen“
    return hor ? best(b.m, near) : inRow(b.m);
  }
  if (blocks) {
    var own = same.filter(function (c) { return padBox(c.e) === ab && (!hor || c.off === 0); });
    n = (own.length ? hor ? best(own, near) : inRow(own) : null) || nextBox();
    if (!n && hor && quick) return; // gehalten nicht über den Rand hinaus laufen
    if (!n && dir === "right" && view === "game" && !a.closest(".hact")) { n = padStart(); if (n) { padMark(n); return; } } // rechts neben den Optionen liegt „Spielen“, nicht die Leiste
  }
  if (!n && hor) {
    if (!blocks) n = best(same.filter(function (c) { return c.off === 0; }), near);
    if (!n && !one) { // Rand erreicht: zwischen Seite und rechter Leiste wechseln, möglichst dorthin, wo man zuletzt war
      var side = C.filter(function (c) { return c.z !== za && (za.id === "tabs" ? c.z.tagName === "MAIN" : c.z.id === "tabs" && za.tagName !== "HEADER"); });
      if (side.length) { var m = padFind(padMem[padCtx() + "|" + (side[0].z.id || side[0].z.tagName)]); if (za.id !== "tabs") m = side.map(function (c) { return c.e; }).find(function (e) { return e.matches(".tab.act"); }) || m; // in der Leiste steht man auf der aktuellen Seite
        n = m && padZone(m) !== za && (za.id !== "tabs" || seen(m)) ? m : best(side.filter(function (c) { return seen(c.e); }), near) || best(side, near); }
    }
    if (one && dir === "left" && (!n || n.matches(".set-tab"))) n = L.find(function (e) { return e !== a && e.matches(".set-tab.act"); });
    if (!n && one && dir === "right" && a.matches(".set-tab")) n = L.find(function (e) { return e.closest("#setBody") && e.offsetParent; }); // kurzer Inhalt: neben dem Reiter liegt nichts, dann oben hinein
    if (!n && !blocks) n = best(same.filter(function (c) { return c.off < 60 && !a.matches(".gcard"); }), near);
  } else if (!n) {
    if (one) same = same.filter(function (c) { return a.matches(".set-tab") ? c.e.matches(".set-tab") || dir === "up" : !c.e.matches(".set-tab"); }); // Einstellungen: Reiter und Inhalt nur links/rechts wechseln
    if (blocks) {} else if (a.matches(".gcard") && same.length) { var g0 = Math.min.apply(null, same.map(function (c) { return c.gap; })); same = same.filter(function (c) { return c.gap < g0 + 40; }); n = best(same, function (c) { return c.off * 2 + c.cen; }); } // Karten: immer genau eine Reihe weiter
    else n = best(same, near);
    if (!n) n = best(C.filter(function (c) { return c.z !== za && !(za.tagName === "MAIN" && c.z.id === "tabs") && !(za.id === "tabs" && c.z.tagName === "MAIN"); }), near);
  }
  if (n) padMark(n, quick);
}
function padClear() { padEdit(false); if (padCur) padCur.classList.remove("padfocus"); padCur = null; document.documentElement.classList.remove("padnav"); }
document.addEventListener("mousemove", function (e) { if (padOn() && Date.now() > padQuiet && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) padClear(); });
document.addEventListener("mousedown", padClear);
document.addEventListener("keydown", function (e) {
  if (!$("setDlg").classList.contains("hide") || window.__vdlg || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  var m = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[e.key];
  if (m && topView() && !e.altKey) { e.preventDefault(); moveFocus(m); }
  else if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); if (e.key === "ArrowLeft") window.__navBack(); else window.__navFwd(); }
  else if (e.key === "BrowserBack") { e.preventDefault(); window.__navBack(); }
  else if (e.key === "BrowserForward") { e.preventDefault(); window.__navFwd(); }
  else if (e.key === "Backspace" && (!topView() || NAV.back.length)) { e.preventDefault(); goBack(); } // wie im Explorer: Rücktaste = zurück
  else if (e.key === "Escape" && !topView()) { e.preventDefault(); show("lib"); }
  else if (e.key === "F11") { e.preventDefault(); api.full(); }
  else if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") { e.preventDefault(); if (!e.repeat) toggleNav(); }
});
/* Auswahllisten, Regler und Zahlen: A öffnet, hoch/runter bzw. links/rechts ändert, A übernimmt, B verwirft */
function padEdit(e, keep) {
  if (e) { padEd = { e: e, v: e.value }; e.classList.add("padedit"); if (!st.padEdTip) { st.padEdTip = 1; save(); toast("Mit dem Steuerkreuz ändern, A übernimmt, B bricht ab."); } return; }
  var x = padEd; if (!x) return; padEd = null; x.e.classList.remove("padedit"); if (!x.e.isConnected || x.e.value === x.v) return;
  if (keep) { x.e.dispatchEvent(new Event("input", { bubbles: true })); x.e.dispatchEvent(new Event("change", { bubbles: true })); } else { x.e.value = x.v; if (x.e.type === "range") x.e.dispatchEvent(new Event("input", { bubbles: true })); }
}
function padStep(a) {
  var e = padEd.e, up = a === "up" || a === "right";
  if (e.tagName === "SELECT") { var d = a === "up" || a === "left" ? -1 : 1, i = e.selectedIndex + d; while (e.options[i] && (e.options[i].disabled || e.options[i].hidden)) i += d; if (e.options[i]) e.selectedIndex = i; return; }
  try { if (up) e.stepUp(); else e.stepDown(); } catch (x) {} if (e.type === "range") e.dispatchEvent(new Event("input", { bubbles: true }));
}
var padDir = /^(up|down|left|right)$/;
function pad(a, rep) {
  var sp = $("splash"); if (sp && window.splashGo && !sp.classList.contains("out")) { if (a === "a" || a === "start") { window.splashGo(); document.documentElement.classList.add("padnav"); padWas = ""; } return; }
  if (padEd && padEd.e.isConnected) { if (padDir.test(a)) padStep(a); else if (a === "a" || a === "b") padEdit(false, a === "a"); return; }
  if (window.__vdlg) { if (window.__vdlg.pad && window.__vdlg.pad(a, rep)) return; if (a === "b") window.__vdlg.close(null); else if (a !== "lb" && a !== "rb") padAct(a, rep); return; }
  if (!$("setDlg").classList.contains("hide")) {
    // Im Controller-Test lösen die Tasten nichts aus (nur anzeigen), damit man alles gefahrlos prüfen kann
    var ct = document.querySelector('.set-sec[data-cat="controller"]'); if (ct && !ct.classList.contains("cat-off")) return;
    if (a === "b") $("setClose").click();
    else if (a === "lb" || a === "rb") { // Reiter wechseln, am Controller-Test vorbei: Dort käme man mit dem Controller nicht mehr weg
      var T = [].filter.call(document.querySelectorAll("#setDlg .set-tab"), function (t) { return t.dataset.cat !== "controller" && t.offsetParent; }), i = T.findIndex(function (t) { return t.classList.contains("act"); }), t = T[(i + (a === "rb" ? 1 : T.length - 1)) % T.length]; if (t) { t.click(); padMark(t); }
    } else padAct(a, rep);
    return;
  }
  if (a === "b" || a === "lb") { if (!topView() || NAV.back.length) { padBack = true; goBack(); } return; }
  if (a === "rb") { if (NAV.fwd.length) { padBack = true; navFwd(); } return; }
  padAct(a, rep);
}
function padAct(a, rep) {
  if (padDir.test(a)) { moveFocus(a, rep); return; }
  if (!padOn() || !padCur) { document.documentElement.classList.add("padnav"); padSync(); if (a === "a") return; } // erster Druck zeigt nur, wo man ist
  var e = padCur; if (!e || !e.isConnected) return;
  if ((a === "x" || a === "start") && navScope() === document) { // sofort starten oder weiterspielen, von der Karte und von überall auf der Spielseite
    if (e.dataset.t && e.matches(".gcard")) { play(ALL.find(function (z) { return z.t === e.dataset.t; })); return; }
    if (view === "home") { var hp = document.querySelector("#homesec .hact .go"); if (hp && e.closest(".hero")) hp.click(); return; }
    if (view === "game") { var s = e.matches(".konsgo, #playBtn, .slotbtns .btn") ? e : padStart(); if (s && s.matches(".konsgo, #playBtn, .slotbtns .btn")) { if (s !== e) padMark(s); if (!s.matches(".slotbtns .btn") || s === e) s.click(); } return; } // zwei Spiele auf einer Seite: erst zeigen, welches
  }
  if (a === "x") return;
  if (e.tagName === "SELECT" || (e.tagName === "INPUT" && /^(range|number)$/.test(e.type))) padEdit(e);
  else if (e.tagName === "TEXTAREA" || (e.tagName === "INPUT" && !/^(checkbox|radio|button|submit|color|file)$/.test(e.type))) e.focus();
  else e.click();
}
/* Alle Controller zusammen ergeben einen Zustand: Manche melden sich doppelt an (z. B. über Steam oder DS4Windows), ein Druck darf dann nur einmal zählen. */
var padHeld = {}, padUp = {}, padLive = false, padT = 0, dirNow = "", dirNext = 0;
(function poll(t) {
  requestAnimationFrame(poll);
  var M = padMap(), DZ = (st.dz == null ? 50 : st.dz) / 100, now = {}, x = 0, y = 0, ry = 0, use = [];
  var gs = navigator.getGamepads ? navigator.getGamepads() : [];
  for (var k = 0; k < gs.length; k++) { var gp = gs[k]; if (!gp || !gp.connected || (st.padOnly && gp.id !== st.padOnly)) continue; use.push(gp);
    for (var b in M) if (gp.buttons[M[b]] && gp.buttons[M[b]].pressed) now[b] = 1;
    if (Math.abs(gp.axes[0] || 0) > Math.abs(x)) x = gp.axes[0]; if (Math.abs(gp.axes[1] || 0) > Math.abs(y)) y = gp.axes[1];
    if (gp.mapping === "standard" && Math.abs(gp.axes[3] || 0) > Math.abs(ry)) ry = gp.axes[3];
  }
  var dir = ["up", "down", "left", "right"].find(function (d) { return now[d]; }) || "";
  if (!dir) { // Stick: etwas Spiel beim Loslassen und in den Diagonalen, damit die Auswahl nicht zappelt
    var ax = Math.abs(x), ay = Math.abs(y), h = dirNow === "left" || dirNow === "right", lim = dirNow ? DZ * .75 : DZ;
    if (Math.max(ax, ay) > lim) dir = (dirNow ? (h ? ax * 1.4 > ay : ax > ay * 1.4) : ax > ay) ? (x > 0 ? "right" : "left") : (y > 0 ? "down" : "up");
  }
  // Nur reagieren, wenn der Launcher im Vordergrund ist (sonst steuert man z. B. beim Spielen im Emulator den Launcher mit)
  var fg = document.hasFocus() && !document.hidden && !window.__padRec, late = t - padT > 700; padT = t;
  if (!fg || window.__kons) { if (fg && window.konsBack && now.b && !padHeld.b) window.konsBack(); padHeld = now; padLive = false; dirNow = dir; dirNext = Infinity; return; }
  if (window.padUse) window.padUse(use);
  padSync();
  // Gerade erst zurück: Was noch vom Spiel her gedrückt ist, zählt erst nach dem Loslassen
  if (!padLive || late) { padLive = true; padHeld = now; dirNow = dir; dirNext = Infinity; return; }
  var was = padHeld; padHeld = now;
  ["a", "b", "x", "lb", "rb", "start"].forEach(function (b) { if (now[b]) { if (!was[b] && t - (padUp[b] || -1e3) > 60) pad(b); } else if (was[b]) padUp[b] = t; });
  if (dir !== dirNow) { dirNow = dir; dirNext = t + 380; if (dir) pad(dir); } else if (dir && t >= dirNext) { dirNext = t + 110; pad(dir, true); } // gedrückt halten läuft weiter
  if (Math.abs(ry) > .25) { var s = padCur && padCur.isConnected ? padCur.parentElement : null; while (s && s !== document.body && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; (window.__vdlg && window.__vdlg.scroller || (s && s !== document.body ? s : document.scrollingElement)).scrollTop += ry * 22; }
})(0);

/* ---------- Start ---------- */
// Neu zeichnen erst, wenn keine Maustaste gedrückt ist: Holt ein Klick auf einen Knopf das Fenster nach vorn, würde der Knopf sonst mitten im Klick ausgetauscht und der Klick ginge verloren.
var mDown = false;
window.addEventListener("mousedown", function () { mDown = true; }, true); window.addEventListener("mouseup", function () { mDown = false; }, true); window.addEventListener("blur", function () { mDown = false; });
function mouseUp() { return new Promise(function (ok) { (function w() { if (mDown) setTimeout(w, 50); else ok(); })(); }); }
async function loadCovers() { try { var r = await api.covers(); await mouseUp(); COV = r.games || {}; window._covDir = r.dir; if (view === "lib" || view === "home") drawOver(); else if (view === "game" && curGame) drawGame(curGame); else if (view === "on") drawOnline(); else if (view === "mw") drawMulti(); } catch (e) {} }
(function () { var lt = 0; window.addEventListener("focus", function () { if (window.__kons) return; var n = Date.now(); if (n - lt > 2000) { lt = n; setTimeout(loadCovers, 150); } }); })();
(async function () { applyTheme(); if (document.readyState === "loading") await new Promise(function (ok) { document.addEventListener("DOMContentLoaded", ok); }); D = await api.state(); D.cfg.play = D.cfg.play || {}; buildTabs(); show(homeGame() || homeFavs().length ? "home" : "lib"); await loadCovers(); setHH(); autoScan(); })();
// Spiele-Ordner beim Start und beim Zurückkehren ins Fenster (höchstens alle 2 Minuten) neu durchsuchen
var lastScan = 0;
async function autoScan() {
  if (window.__kons || !D || !D.cfg.romDirs.length || Date.now() - lastScan < 120000) return; lastScan = Date.now();
  try { var n = await api.scan(), d = await api.state(); await mouseUp(); var play = D.cfg.play; D = d; D.cfg.play = D.cfg.play || play || {}; refreshTabs(); if (view === "lib" || view === "home") drawOver(); else if (view === "game" && curGame) drawGame(curGame); if (n) toast(n + (n === 1 ? " Spiel" : " Spiele") + " automatisch erkannt"); } catch (e) {}
}
window.addEventListener("focus", autoScan);

// Mehrere Fenster: Titel kennzeichnen und Änderungen aus anderen Fenstern übernehmen
if (api.instance > 1) document.title = "Boat2Frendian (Fenster " + api.instance + ")";
api.onCfgChanged(async function () { try { var sp = await api.spracheNeu(); if (sp.code !== ZLSprache.code) { ZLSprache.setze(sp); ZLSprache.auswahl($("sprWahl"), api.spracheSet); } var d = await api.state(); await mouseUp(); D = d; refreshTabs(); if (view === "lib" || view === "home") drawOver(); else if (view === "game" && curGame) drawGame(curGame); } catch (e) {} });

// Version beim Start zeigen
(function () { var v = $("splashVer"); if (v && api.version) v.textContent = "Version " + (api.showVersion || api.version); })();
api.onSavesMoved(function (list) { if (list && list.length) toast(list.length + (list.length === 1 ? " Spielstand" : " Spielstände") + " in den Saves-Ordner verschoben."); });
