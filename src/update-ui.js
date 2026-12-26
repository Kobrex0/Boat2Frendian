// Update-Knopf oben rechts: erscheint nur, wenn es bei GitHub eine neuere Version gibt. Logik: update.js
"use strict";
(function () {
  var b = $("updBtn"), lab = b.querySelector("span"), U = null, load = false, ready = false, dlg = null;
  var fail = function (e) { toast(String(e.message || e).replace(/^.*?Error: /, "")); };
  function draw(t) { lab.textContent = t || (ready ? "Neu starten" : "Update " + U.rel.show); b.title = ready ? "Update auf Version " + U.rel.show + " abschließen" : "Version " + U.rel.show + " ist da"; b.classList.remove("hide"); }
  function notes(box, txt) {
    var ul = null;
    txt.split(/\r?\n/).forEach(function (z) {
      z = z.trim(); if (!z || /^#\s/.test(z) || /^Inoffizielles Fanprojekt/.test(z)) return;
      var p = z.replace(/\*\*|`/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
      if (/^[-*]\s/.test(z)) { if (!ul) { ul = el("ul"); box.appendChild(ul); } ul.appendChild(el("li", null, p.slice(2))); }
      else { ul = null; box.appendChild(el("p", /^(\*\*|#)/.test(z) ? "updh" : null, p.replace(/^#+\s*/, ""))); }
    });
  }
  function close() { if (!dlg) return; document.removeEventListener("keydown", onKey, true); dlg.remove(); dlg = null; window.__vdlg = null; b.focus(); }
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
  function open() {
    if (dlg || load) return;
    var box = el("div", "zlvbox"), n = el("div", "updnotes"), r = el("div", "row"), go = el("button", "btn go", ready ? "Neu starten" : "Jetzt updaten"), no = el("button", "btn", "Später");
    dlg = el("div", "zlvdlg"); dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", "Update"); go.type = no.type = "button";
    box.appendChild(el("h2", null, "Version " + U.rel.show + " ist da"));
    box.appendChild(el("p", "note", (ready ? "Alles ist geladen." : "Der Download ist " + Math.round(U.rel.size / 1e6) + " MB groß.") + " Der Launcher startet danach neu. Spielstände, Spiele und Einstellungen bleiben, wie sie sind."));
    notes(n, U.rel.notes); if (n.firstChild) box.appendChild(n);
    go.onclick = function () { close(); if (ready) restart(); else get(); }; no.onclick = close;
    r.appendChild(go); r.appendChild(no); box.appendChild(r); dlg.appendChild(box);
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); }); document.addEventListener("keydown", onKey, true);
    document.body.appendChild(dlg); window.__vdlg = { close: close }; if (document.documentElement.classList.contains("padnav") && window.padMark) padMark(go); else go.focus();
  }
  async function get() {
    load = true; draw("Lädt …");
    try { await api.updateGet(); ready = true; } catch (e) { fail(e); }
    load = false; draw(); if (ready) restart();
  }
  async function restart() {
    if (window.__room && window.__room.now()) return toast("Das Update ist geladen. Verlass zuerst den Online-Raum und klick dann oben auf „Neu starten“.");
    load = true; draw("Startet neu …");
    try { await api.updateGo(); } catch (e) { load = false; draw(); fail(e); }
  }
  b.onclick = open;
  api.onUpdate(function (d) { if (load && U) draw(d.pct < 100 ? "Lädt " + d.pct + " %" : "Entpackt …"); });
  api.updateInfo().then(function (o) {
    if (o.done) toast(o.done.ok ? "Boat2Frendian ist jetzt auf Version " + (api.showVersion || api.version) + "." : "Das Update hat nicht geklappt, die alte Version ist noch da. " + (o.done.text || ""));
    if (!o.on || !o.rel) return; U = o; ready = o.phase === "bereit"; draw();
  }).catch(function (e) { console.error(e); });
})();
