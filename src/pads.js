/* Einstellungen → Controller: erkennen, testen, Launcher-Tasten belegen, Emulatoren einrichten */
(function () {
  var LBL = {
    xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "LS", "RS", "↑", "↓", "←", "→", "Guide"],
    ps: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Share", "Options", "L3", "R3", "↑", "↓", "←", "→", "PS", "Touch"],
    nx: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "LS", "RS", "↑", "↓", "←", "→", "Home", "Capture"],
    gen: null
  };
  var NAMES = { xbox: "Xbox-Controller", ps: "PlayStation-Controller", nx: "Switch-Pro-Controller", gen: "Controller" };
  function kind(id) { id = (id || "").toLowerCase();
    if (/045e|xbox|xinput/.test(id)) return "xbox"; // zuerst: „Xbox Wireless Controller“ enthält auch den Namen des PlayStation-Controllers
    if (/054c|dualsense|dualshock|playstation|wireless controller/.test(id)) return "ps";
    if (/057e|pro controller|nintendo|joy-con/.test(id)) return "nx";
    return "gen"; }
  function lbl(k, i) { var L = LBL[k]; return L && L[i] != null ? L[i] : "B" + i; }
  var ACTS = [["a", "Auswählen / Öffnen"], ["b", "Zurück"], ["x", "Spiel sofort starten"], ["lb", "Seite zurück (Verlauf)"], ["rb", "Seite vor (Verlauf)"], ["start", "Spiel starten / Weiterspielen"], ["up", "Hoch"], ["down", "Runter"], ["left", "Links"], ["right", "Rechts"]];
  var EMUHINT = {
    mesen: "In Mesen: Einstellungen → Eingabe", mgba: "In mGBA: Werkzeuge → Einstellungen → Controller",
    dolphin: "In Dolphin: Controller-Knopf oben → Standard-Controller bzw. GBA", melonds: "In melonDS: Config → Input and hotkeys",
    azahar: "In Azahar: Emulation → Konfigurieren → Steuerung", cemu: "In Cemu: Optionen → Eingabeeinstellungen (Wii U GamePad)", soh: "Im Spiel: F1 drücken → Settings → Controller",
    "2s2h": "Im Spiel: Esc drücken → Settings → Input"
  };
  var raf = 0, live = [];
  function pads() { var g = navigator.getGamepads ? navigator.getGamepads() : []; var o = []; for (var i = 0; i < g.length; i++) if (g[i]) o.push(g[i]); return o; }
  /* Controller-Overlay: gezeichneter Controller, Tasten leuchten, Sticks bewegen sich, Trigger füllen sich */
  var SVGNS = "http://www.w3.org/2000/svg";
  function sv(tag, a, parent) { var e = document.createElementNS(SVGNS, tag); Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); }); if (parent) parent.appendChild(e); return e; }
  function overlay(k) {
    var L = function (i) { return lbl(k, i); };
    var svg = sv("svg", { viewBox: "0 0 440 260", class: "padov", role: "img", "aria-label": "Controller-Overlay" }), B = {};
    // Trigger (6, 7) mit Füllstand
    [[6, 70], [7, 290]].forEach(function (t) { var g = sv("g", {}, svg); sv("rect", { x: t[1], y: 6, width: 80, height: 22, rx: 7, class: "ovt" }, g);
      var fill = sv("rect", { x: t[1], y: 6, width: 0, height: 22, rx: 7, class: "ovtf" }, g); sv("text", { x: t[1] + 40, y: 22, class: "ovl" }, g).textContent = L(t[0]); B[t[0]] = { fill: fill, x: t[1] }; });
    // Schultertasten (4, 5)
    [[4, 66], [5, 286]].forEach(function (t) { var g = sv("g", { class: "ovb" }, svg); sv("rect", { x: t[1], y: 34, width: 88, height: 18, rx: 8 }, g); sv("text", { x: t[1] + 44, y: 47, class: "ovl" }, g).textContent = L(t[0]); B[t[0]] = g; });
    // Gehäuse
    sv("path", { class: "ovbody", d: "M110 56 H330 C380 56 410 80 422 130 C436 190 430 238 398 246 C370 252 350 230 330 205 C318 190 300 184 280 184 H160 C140 184 122 190 110 205 C90 230 70 252 42 246 C10 238 4 190 18 130 C30 80 60 56 110 56 Z" }, svg);
    // Sticks: links oben (0/1, Druck 10), rechts unten (2/3, Druck 11)
    function stick(cx, cy, press) { var g = sv("g", {}, svg); sv("circle", { cx: cx, cy: cy, r: 30, class: "ovsb" }, g); sv("circle", { cx: cx, cy: cy, r: 9, class: "ovdz" }, g);
      var dot = sv("circle", { cx: cx, cy: cy, r: 15, class: "ovsd" }, g); sv("text", { x: cx, y: cy + 47, class: "ovl sm" }, g).textContent = L(press); B[press] = dot; return { dot: dot, cx: cx, cy: cy }; }
    var S1 = stick(110, 110, 10), S2 = stick(280, 160, 11);
    // Steuerkreuz (12–15)
    var dp = [[12, 160, 132, 0, -1], [13, 160, 188, 0, 1], [14, 132, 160, -1, 0], [15, 188, 160, 1, 0]];
    sv("rect", { x: 148, y: 132, width: 24, height: 80 - 24, class: "ovpad" }, svg); sv("rect", { x: 132, y: 148, width: 56, height: 24, class: "ovpad" }, svg);
    dp.forEach(function (d) { var g = sv("g", { class: "ovb" }, svg); sv("rect", { x: d[1] - 11 + d[3] * 3, y: d[2] - 11 + d[4] * 3, width: 22, height: 22, rx: 4 }, g); sv("text", { x: d[1] + d[3] * 3, y: d[2] + 5 + d[4] * 3, class: "ovl sm" }, g).textContent = L(d[0]); B[d[0]] = g; });
    // Aktionstasten (0 unten, 1 rechts, 2 links, 3 oben)
    [[0, 330, 136], [1, 358, 108], [2, 302, 108], [3, 330, 80]].forEach(function (f) { var g = sv("g", { class: "ovb face" }, svg); sv("circle", { cx: f[1], cy: f[2], r: 16 }, g); sv("text", { x: f[1], y: f[2] + 5, class: "ovl" }, g).textContent = L(f[0]); B[f[0]] = g; });
    // Mitte: 8, 9, 16
    [[8, 186, 92, 34], [9, 254, 92, 34], [16, 220, 122, 30]].forEach(function (m) { var g = sv("g", { class: "ovb mid" }, svg); sv("rect", { x: m[1] - m[3] / 2, y: m[2] - 9, width: m[3], height: 18, rx: 9 }, g); sv("text", { x: m[1], y: m[2] + 4, class: "ovl sm" }, g).textContent = L(m[0]); B[m[0]] = g; });
    function update(gp) {
      var b = gp.buttons;
      Object.keys(B).forEach(function (i) { i = +i; var x = b[i]; if (!x) return; var on = x.pressed || x.value > .5;
        if (i === 6 || i === 7) { B[i].fill.setAttribute("width", Math.round(80 * Math.max(0, Math.min(1, x.value || (x.pressed ? 1 : 0))))); return; }
        B[i].classList.toggle("on", on); });
      [[S1, 0], [S2, 2]].forEach(function (p) { var x = gp.axes[p[1]] || 0, y = gp.axes[p[1] + 1] || 0; p[0].dot.setAttribute("cx", p[0].cx + x * 20); p[0].dot.setAttribute("cy", p[0].cy + y * 20); });
    }
    return { svg: svg, update: update };
  }
  function draw() {
    var box = $("padBox"); if (!box) return; box.innerHTML = ""; live = [];
    var ps = pads();
    box.appendChild(el("h3", "set-h", "Verbundene Controller"));
    box.appendChild(el("p", "note", "Testmodus: Solange dieser Reiter offen ist, lösen die Controller-Tasten im Launcher nichts aus. Schließen geht mit Esc oder der Maus."));
    if (!ps.length) box.appendChild(el("p", "note", "Kein Controller erkannt. Schließ einen an und drück eine Taste."));
    if (!ps.length) { var c0 = el("div", "padc off"); var o0 = overlay("gen"); c0.appendChild(o0.svg); c0.appendChild(el("p", "padstat", "Nicht verbunden")); box.appendChild(c0); }
    ps.forEach(function (gp) {
      var k = kind(gp.id), c = el("div", "padc"), h = el("h4"); h.innerHTML = ic("keyboard", "s14"); h.appendChild(document.createTextNode(NAMES[k] + " · Spieler " + (gp.index + 1))); h.appendChild(el("span", "padok", "Verbunden")); c.appendChild(h);
      c.appendChild(el("div", "pid", gp.id));
      var ov = overlay(k); c.appendChild(ov.svg);
      var vals = el("div", "padvals"); c.appendChild(vals);
      var det = el("details", "padraw"), sum = el("summary", null, "Alle Tasten einzeln (" + gp.buttons.length + ")"); det.appendChild(sum);
      var bt = el("div", "pbtns"), spans = []; for (var i = 0; i < gp.buttons.length; i++) { var sp = el("span", null, lbl(k, i)); bt.appendChild(sp); spans.push(sp); } det.appendChild(bt); c.appendChild(det);
      var r = el("div", "row"); r.style.marginTop = "10px";
      if (gp.vibrationActuator) r.appendChild(btn("bell", "Vibration testen", "sm", function () { try { gp.vibrationActuator.playEffect("dual-rumble", { duration: 400, strongMagnitude: .8, weakMagnitude: .5 }); } catch (e) {} }));
      c.appendChild(r); box.appendChild(c); live.push({ idx: gp.index, spans: spans, ov: ov, vals: vals });
    });

    box.appendChild(el("h3", "set-h", "Launcher-Steuerung"));
    var r1 = el("div", "set-row"), l1 = el("label", "lbl"); l1.innerHTML = "<b>Controller für den Launcher</b><span>Welcher Controller durch den Launcher steuert</span>"; r1.appendChild(l1);
    var sw = el("span", "selw"), se = el("select"); var o0 = el("option", null, "Alle Controller"); o0.value = ""; se.appendChild(o0);
    ps.forEach(function (gp) { var o = el("option", null, NAMES[kind(gp.id)] + " (Spieler " + (gp.index + 1) + ")"); o.value = gp.id; se.appendChild(o); });
    if (st.padOnly && !ps.some(function (g) { return g.id === st.padOnly; })) { var ox = el("option", null, "Gespeicherter Controller (nicht verbunden)"); ox.value = st.padOnly; se.appendChild(ox); }
    se.value = st.padOnly || ""; se.onchange = function () { st.padOnly = se.value; save(); }; sw.innerHTML = ic("keyboard"); sw.appendChild(se); r1.appendChild(sw); box.appendChild(r1);
    var M = padMap(), k0 = ps[0] ? kind(ps[0].id) : "xbox";
    ACTS.forEach(function (a) {
      var row = el("div", "maprow"); row.appendChild(el("span", "lbl2", a[1]));
      var b = el("button", "kbtn2", lbl(k0, M[a[0]])); b.type = "button"; b.onclick = function () { record(a[0], b); }; row.appendChild(b); box.appendChild(row);
    });
    var r2 = el("div", "set-row"), l2 = el("label", "lbl"); l2.innerHTML = "<b>Stick-Totzone</b><span>Wie weit du den Stick drücken musst, damit sich die Auswahl bewegt</span>"; r2.appendChild(l2);
    var dz = el("input"); dz.type = "range"; dz.min = 20; dz.max = 90; dz.value = st.dz == null ? 50 : st.dz; var dzt = el("span", "emsg", dz.value + " %");
    dz.oninput = function () { st.dz = +dz.value; dzt.textContent = dz.value + " %"; save(); }; r2.appendChild(dz); r2.appendChild(dzt); box.appendChild(r2);
    var r3 = el("div", "row"); r3.appendChild(btn("undo", "Tasten zurücksetzen", "sm", function () { delete st.padMap; save(); draw(); })); box.appendChild(r3);

    drawCats(box, k0);
  }
  // ---------- Kategorien pro emuliertem Controller ----------
  var PIDX = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15, guide: 16 };
  var PAXIS = { "lx-": "Linker Stick ←", "lx+": "Linker Stick →", "ly-": "Linker Stick ↑", "ly+": "Linker Stick ↓", "rx-": "Rechter Stick ←", "rx+": "Rechter Stick →", "ry-": "Rechter Stick ↑", "ry+": "Rechter Stick ↓" };
  var CATICON = { nes: "gamepad", snes: "gamepad", gb: "gamepad", gba: "gamepad", n64: "gamepad", gc: "gamepad", wii: "gamepad", ds: "gamepad", "3ds": "gamepad" };
  function plbl(k, p) { if (!p) return "—"; if (PAXIS[p]) return PAXIS[p]; return PIDX[p] != null ? lbl(k, PIDX[p]) : p; }
  function catGames(c) {
    return window.ZELDA.flatMap(function (s) { return s.g; }).filter(function (g) {
      var p = g.p || "";
      if (c.id === "gc") return g.emu === "dolphin" && /GameCube/.test(p);
      if (c.id === "wii") return g.emu === "dolphin" && /^(GameCube\/)?Wii/.test(p);
      if (c.id === "nes") return g.emu === "mesen" && /^NES/.test(p);
      if (c.id === "snes") return g.emu === "mesen" && /^SNES/.test(p);
      if (c.id === "gb") return g.emu === "mesen" && /^Game Boy/.test(p);
      return c.emus.indexOf(g.emu) >= 0;
    }).map(function (g) { return g.s || g.t; });
  }
  function catMap(c) { var o = {}; c.inputs.forEach(function (x) { o[x[0]] = x[1]; }); var u = (st.pads || {})[c.id] || {}; Object.keys(u).forEach(function (k) { o[k] = u[k]; }); return o; }
  function known(x) { var i = D && D.cfg.padInfo; return !!i && x.id.slice(0, 200) === i.id && kind(x.id) === i.kind; }
  function curInfo() { var ps = pads(), g = ps.find(function (x) { return st.padOnly && x.id === st.padOnly; }) || ps.find(known) || ps[0]; return g ? { kind: kind(g.id), id: g.id } : (st.padInfo || null); }
  window.padNow = function () { return pads().length ? curInfo() : null; }; // für „Alles prüfen“: nur, was gerade wirklich verbunden ist
  /* Läuft bei jedem Bild mit (renderer.js): merkt sich, welcher Controller benutzt wird, damit die Emulatoren beim Start den richtigen bekommen.
     Gewechselt wird erst, wenn der neue ein paar Bilder lang allein gedrückt ist: Manche Controller melden sich doppelt an. */
  var useId = "", useN = 0;
  window.padUse = function (list) {
    if (!D || !D.cfg || !list.length) return; var down = function (g) { return g.buttons.some(function (b) { return b.pressed; }); };
    var now = list.find(known), g = list.find(down); if (!g || (now && down(now))) { useN = 0; return; }
    if (now) { useN = useId === g.id ? useN + 1 : 1; useId = g.id; if (useN < 3) return; }
    useN = 0; var info = { kind: kind(g.id), id: g.id.slice(0, 200) }; D.cfg.padInfo = st.padInfo = info; save(); api.padInfo(info).catch(function () {});
  };
  function push(silent, cat) {
    var info = curInfo(); if (info) st.padInfo = info; save();
    return api.padsSave(st.pads || {}, info).then(function (n) { D.cfg.pads = st.pads; if (info) D.cfg.padInfo = { kind: info.kind, id: info.id.slice(0, 200) }; if (!silent) toast(cat === "wiiu" && info && (info.kind === "ps" || info.kind === "nx") ? "Gespeichert. Cemu übernimmt sie nur mit Xbox-Controllern, deinen Controller stellst du einmal in Cemu ein (Optionen → Eingabeeinstellungen)." : n.length ? "Belegung in " + n.join(" und ") + " gespeichert." : "Gespeichert. Sie wird beim nächsten Start übernommen, sobald der Emulator installiert ist."); });
  }
  function drawCats(box, k0) {
    box.appendChild(el("h3", "set-h", "Controller in den Spielen"));
    box.appendChild(el("p", "note", "Jede Konsole hat ihren eigenen Controller. Stell hier ein, welche Taste deines Controllers welche Konsolen-Taste ist. Der Launcher trägt das bei jedem Spielstart in den passenden Emulator ein."));
    var cats = D.cats || [], cur = st.padCat && cats.some(function (c) { return c.id === st.padCat; }) ? st.padCat : "gc";
    var seg = el("div", "seg catseg"); cats.forEach(function (c) {
      var b = el("button", "segb" + (c.id === cur ? " on" : ""), c.name); b.type = "button"; b.onclick = function () { st.padCat = c.id; save(); draw(); }; seg.appendChild(b); });
    box.appendChild(seg);
    var c = cats.find(function (x) { return x.id === cur; }); if (!c) return;
    var card = el("div", "padc catc"), h = el("h4"); h.innerHTML = ic("keyboard", "s16"); h.appendChild(document.createTextNode(c.name));
    h.appendChild(el("span", "badge " + (c.auto ? "ok" : "man"), c.auto ? "Automatisch" : "Im Emulator")); card.appendChild(h);
    var emuNames = c.emus.map(function (id) { return D.emus[id] ? D.emus[id].name : id; }).join(", ");
    card.appendChild(el("div", "pid", (emuNames ? "Emulator: " + emuNames + " · " : "") + "Spiele: " + (catGames(c).join(", ") || "—")));
    if (MANUAL[c.id]) card.appendChild(el("p", "note", MANUAL[c.id]));
    var M = catMap(c);
    c.inputs.forEach(function (x) {
      var row = el("div", "maprow"); row.appendChild(el("span", "lbl2", x[0]));
      var b = el("button", "kbtn2" + (((st.pads || {})[c.id] || {})[x[0]] ? " chg" : ""), plbl(k0, M[x[0]])); b.type = "button";
      b.onclick = function () { recordIn(c, x[0], b); }; row.appendChild(b); card.appendChild(row);
    });
    var r = el("div", "row");
    if (c.auto) r.appendChild(btn("check", "In " + emuNames + " übernehmen", "sm acc", function () { push(false, c.id); }));
    r.appendChild(btn("undo", "Standard", "sm", function () { if (st.pads) delete st.pads[c.id]; push(true); draw(); }));
    c.emus.forEach(function (id) { if (D.cfg.emuPaths[id]) r.appendChild(btn("external", D.emus[id].name + " öffnen", "sm", function () { api.emuOpen(id).catch(function (x) { toast(String(x.message || x).replace(/^.*Error: /, "")); }); })); });
    card.appendChild(r); box.appendChild(card);
    var row2 = el("div", "emrow"), t2 = el("span", "lbl2"); t2.appendChild(document.createTextNode("Four Swords online")); t2.appendChild(el("small", null, "Im Four-Swords-Fenster: Controls → Remap")); row2.appendChild(t2); box.appendChild(row2);
  }
  var MANUAL = {
    nes: "Mesen speichert die Tasten in einem eigenen Format. Die Belegung hier ist deine Vorlage: Öffne Mesen → Einstellungen → Eingabe und stell sie einmal so ein.",
    snes: "Mesen speichert die Tasten in einem eigenen Format. Öffne Mesen → Einstellungen → Eingabe → SNES und stell sie einmal so ein.",
    gb: "Mesen speichert die Tasten in einem eigenen Format. Öffne Mesen → Einstellungen → Eingabe → Game Boy und stell sie einmal so ein.",
    n64: "Ship of Harkinian und 2Ship erkennen deinen Controller selbst. Ändern kannst du die Tasten im Spiel: F1 (SoH) bzw. Esc (2Ship) → Settings → Controller. Mit „Neue Steuerung“ (auf der Spielseite) liegen die C-Tasten auf dem Steuerkreuz und der rechte Stick bewegt die Kamera.",
    ds: "Was du in melonDS selbst belegt hast, bleibt so (Config → Input and hotkeys). Ohne Controller: Pfeiltasten, X = A, Y = B, S = X, A = Y, Q = L, W = R, Enter = Start, Rücktaste = Select.",
    "3ds": "Was du in Azahar selbst belegt hast, bleibt so (Emulation → Konfigurieren → Steuerung). Der Launcher trägt nur Tasten ein, die dort noch auf der Standard-Tastatur liegen."
  };
  function recordIn(c, name, b) {
    if (window.__padRec) return; window.__padRec = true; b.classList.add("rec"); b.textContent = "Taste oder Stick …";
    var base = {}, t0 = Date.now(), REV = {}; Object.keys(PIDX).forEach(function (k) { REV[PIDX[k]] = k; });
    pads().forEach(function (g) { g.buttons.forEach(function (x, i) { base[g.index + ":" + i] = x.pressed; }); });
    (function wait() {
      var hit = null;
      pads().forEach(function (g) { if (hit || (st.padOnly && g.id !== st.padOnly)) return;
        g.buttons.forEach(function (x, i) { if (!hit && x.pressed && !base[g.index + ":" + i] && REV[i]) hit = REV[i]; });
        if (!hit) [["lx", 0], ["ly", 1], ["rx", 2], ["ry", 3]].forEach(function (a) { var v = g.axes[a[1]] || 0; if (!hit && Math.abs(v) > .7) hit = a[0] + (v < 0 ? "-" : "+"); }); });
      if (hit) { st.pads = st.pads || {}; st.pads[c.id] = st.pads[c.id] || {}; st.pads[c.id][name] = hit; push(true); done(); return; }
      if (Date.now() - t0 > 6000) { done(); return; }
      requestAnimationFrame(wait);
    })();
    function done() { setTimeout(function () { window.__padRec = false; }, 300); draw(); }
  }
  function record(act, b) {
    if (window.__padRec) return; window.__padRec = true; b.classList.add("rec"); b.textContent = "Taste drücken …";
    var t0 = performance.now(), base = {};
    pads().forEach(function (g) { g.buttons.forEach(function (x, i) { base[g.index + ":" + i] = x.pressed; }); });
    (function wait() {
      var hit = null; pads().forEach(function (g) { if (st.padOnly && g.id !== st.padOnly) return; g.buttons.forEach(function (x, i) { if (x.pressed && !base[g.index + ":" + i] && hit == null) hit = i; }); });
      if (hit != null) { st.padMap = st.padMap || {}; st.padMap[act] = hit; save(); done(); return; }
      if (performance.now() - t0 > 6000) { toast("Keine Taste erkannt."); done(); return; }
      requestAnimationFrame(wait);
    })();
    function done() { setTimeout(function () { window.__padRec = false; }, 250); draw(); }
  }
  function tick() {
    var dlg = $("setDlg"), sec = document.querySelector('.set-sec[data-cat="controller"]');
    if (dlg.classList.contains("hide") || !sec || sec.classList.contains("cat-off")) { raf = 0; return; }
    var ps = pads(); if (ps.length !== live.length) draw();
    ps.forEach(function (gp) { var L = live.find(function (x) { return x.idx === gp.index; }); if (!L) return;
      gp.buttons.forEach(function (b, i) { if (L.spans[i]) L.spans[i].classList.toggle("on", b.pressed || b.value > .5); });
      L.ov.update(gp);
      var f = function (v) { return (v >= 0 ? "+" : "") + v.toFixed(2); }, ax = gp.axes;
      L.vals.textContent = "Linker Stick " + f(ax[0] || 0) + " / " + f(ax[1] || 0) + "   ·   Rechter Stick " + f(ax[2] || 0) + " / " + f(ax[3] || 0) + "   ·   " + lbl(kind(gp.id), 6) + " " + Math.round(((gp.buttons[6] || {}).value || 0) * 100) + " %   ·   " + lbl(kind(gp.id), 7) + " " + Math.round(((gp.buttons[7] || {}).value || 0) * 100) + " %"; });
    raf = requestAnimationFrame(tick);
  }
  function maybeStart() { setTimeout(function () { var sec = document.querySelector('.set-sec[data-cat="controller"]'); if (sec && !sec.classList.contains("cat-off") && !$("setDlg").classList.contains("hide")) { draw(); if (!raf) raf = requestAnimationFrame(tick); } }, 0); }
  document.addEventListener("click", function (e) { if (e.target.closest && (e.target.closest(".set-tab") || e.target.closest("#settings"))) maybeStart(); });
  window.addEventListener("gamepadconnected", function () { maybeStart(); });
  window.addEventListener("gamepaddisconnected", function () { maybeStart(); });
})();
