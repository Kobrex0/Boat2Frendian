/* Spielstände zwischen Geräten abgleichen: Einstellungen (Speicherorte) und die Frage, welcher von zwei Ständen gilt (Logik: abgleich.js). */
(function () {
  var S = null, busy = false, told = {};
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  async function load() { try { S = await api.syncState(); } catch (e) { console.error(e); } draw(); return S; }
  function asks() { return S && S.last && S.last.ask || []; }
  async function act(fn) { if (busy) return; busy = true; draw(); try { S = await fn() || S; } catch (e) { toast(msg(e)); try { S = await api.syncState(); } catch (x) {} } busy = false; draw(); }
  function draw() {
    var L = $("storeList"); if (!L || !S) return; var r = $("syncRow"), neu = el("div", "storerow"); neu.id = "syncRow";
    var h = el("div", "sh"); h.appendChild(el("b", null, "Spielstände zwischen Geräten abgleichen")); h.appendChild(el("span", "badge", S.on ? "An" : "Aus")); neu.appendChild(h);
    if (S.on) neu.appendChild(el("p", "path", S.sub));
    neu.appendChild(el("p", "note", "Wähle auf jedem Gerät denselben Ordner, zum Beispiel in OneDrive. Der Launcher gleicht dann beim Öffnen, vor jedem Spielstart und nach dem Spiel ab. Jede Startart behält ihren eigenen Spielstand, und vor jedem Austausch wird der alte gesichert. Nicht dabei sind Savestates, Rennen und Randomizer-Seeds, die es nur auf einem Gerät gibt. Bei Spielen für NES, SNES, Game Boy, GBA und DS muss die Spieldatei auf allen Geräten gleich heißen."));
    if (S.on && S.second) neu.appendChild(el("p", "note", "Der Abgleich läuft im ersten Launcher-Fenster."));
    if (S.on && S.last) { neu.appendChild(el("p", "note", S.last.err || "Zuletzt abgeglichen: " + fmtDate(S.last.t))); S.last.wait.slice(0, 5).forEach(function (w) { neu.appendChild(el("p", "note", w)); }); }
    var row = el("div", "row"); function add(i, t, f, c) { var b = btn(i, t, "sm" + (c || ""), f); b.disabled = busy || !!S.second; row.appendChild(b); }
    if (S.on) {
      asks().forEach(function (a) { add("alert", "Zwei Stände: " + a.title + " (" + a.way + ", " + a.name + ")", function () { syncAsk(a.key); }, " go"); });
      add("refresh", busy ? "Gleicht ab …" : "Jetzt abgleichen", function () { act(async function () { var x = await api.syncNow(); toast(x.last && x.last.err ? x.last.err : "Abgeglichen: " + x.took + " übernommen, " + x.sent + " abgelegt."); return x; }); }); add("folder", "Öffnen", function () { api.syncOpen(); });
    }
    add("pen", S.on ? "Ordner ändern" : "Ordner wählen", function () { act(async function () { var x = await api.syncPick(); if (x) toast("Der Abgleich ist an."); return x; }); }); if (S.on) add("x", "Ausschalten", function () { act(async function () { var x = await api.syncOff(); toast("Der Abgleich ist aus. Alle Spielstände bleiben, wo sie sind."); return x; }); });
    neu.appendChild(row); if (r) r.replaceWith(neu); else { var o = [].find.call(L.children, function (c, i) { return D.dirs[i] && D.dirs[i].k === "saves"; }); if (o) o.insertAdjacentElement("afterend", neu); else L.appendChild(neu); }
  }
  // key: dieser Spielstand zuerst, ohne Angabe der erste offene
  window.syncAsk = async function (key) {
    if (document.querySelector(".zlvdlg")) return; await load(); var a = asks().find(function (x) { return x.key === key; }) || asks()[0]; if (!a || document.querySelector(".zlvdlg")) return;
    var bg = el("div", "zlvdlg"), box = el("div", "zlvbox"), wait = false; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Zwei Spielstände");
    function close() { if (wait) return; document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
    function skip() { if (wait) return; api.syncLater(a.key); close(); } function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); skip(); } }
    box.appendChild(el("h2", null, "Welcher Spielstand gilt?")); box.appendChild(el("p", "note", a.title + " (" + a.way + ", " + a.name + ") wurde auf mehreren Geräten getrennt gespielt. Der andere Stand wird gesichert und ist jederzeit über „Notfall-Spielstand“ wieder da."));
    a.options.forEach(function (o) {
      var b = el("button", "zlvopt"); b.type = "button"; b.appendChild(el("b", null, o.who)); b.appendChild(el("small", null, "Zuletzt gespeichert: " + fmtDate(o.t)));
      b.onclick = async function () { if (wait) return; wait = true; var n = null; try { S = await api.syncChoose(a.key, o.hash); toast("Es gilt der Stand von: " + o.who + ". Der andere ist gesichert."); n = asks()[0]; } catch (e) { toast(msg(e)); } wait = false; close(); await load(); if (n) syncAsk(n.key); };
      box.appendChild(b); });
    var r = el("div", "row"); r.style.marginTop = "10px"; r.appendChild(btn("timer", "Später entscheiden", "sm", skip)); box.appendChild(r);
    bg.addEventListener("click", function (e) { if (e.target === bg) skip(); }); document.addEventListener("keydown", onKey, true); bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: skip };
    var f = box.querySelector("button"); if (document.documentElement.classList.contains("padnav") && window.padMark) padMark(f); else f.focus();
  };
  var orig = drawStore; drawStore = function () { orig(); draw(); load(); };
  api.onSync(async function (d) {
    if (d.open) return syncAsk(d.open);
    if (d.took && d.took.length) toast(d.took.length === 1 ? "Spielstand übernommen: " + d.took[0].title + " (" + d.took[0].way + ") von " + d.took[0].who + "." : d.took.length + " Spielstände von anderen Geräten übernommen.");
    await load(); var a = asks().find(function (x) { return !told[x.key]; }); asks().forEach(function (x) { told[x.key] = 1; }); if (a && !Object.keys(RUN).some(function (k) { return RUN[k]; })) syncAsk(a.key);
  });
})();
