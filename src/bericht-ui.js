/* Fehlerbericht: zeigen, kopieren oder speichern (Inhalt: bericht.js). Knopf in den Einstellungen und unter „Alles prüfen“. */
(function () {
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  // auch die Mitspieler und der Code des offenen Raums
  function namen() { var R = window.__room && __room.now(); return [st.name].concat(R ? R.members.map(function (m) { return m.name; }).concat(R.code) : []); }
  window.reportShow = async function (g, checks) {
    if (document.querySelector(".zlvdlg")) return; var t;
    var pads = [].filter.call(navigator.getGamepads ? navigator.getGamepads() : [], Boolean).map(function (p) { return p.id; });
    g = g || (view === "game" ? curGame : null); try { t = await api.report({ title: g ? g.t : "", checks: checks || [], names: namen(), pads: pads }); } catch (e) { return toast(msg(e)); }
    var bg = el("div", "zlvdlg"), box = el("div", "zlvbox repbox"), a = el("textarea"), r = el("div", "row"); bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Fehlerbericht");
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
    function close() { document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
    box.appendChild(el("h2", null, "Fehlerbericht")); box.appendChild(el("p", "note", "Namen, Ordner, Raum-Codes und Zugangsdaten sind entfernt. Es wird nichts gesendet, du gibst den Text selbst weiter. Lies ihn vorher kurz durch."));
    a.readOnly = true; a.value = t; a.spellcheck = false; a.setAttribute("aria-label", "Inhalt des Fehlerberichts"); box.appendChild(a);
    var c = btn("note", "Kopieren", "sm go", async function () { try { await api.clip(t); toast("Der Fehlerbericht ist kopiert."); } catch (e) { toast(msg(e)); } }); r.appendChild(c);
    r.appendChild(btn("download", "Speichern", "sm", async function () { try { if (await api.reportSave(t)) toast("Der Fehlerbericht ist gespeichert."); } catch (e) { toast(msg(e)); } })); r.appendChild(btn("x", "Schließen", "sm", close));
    r.style.cssText = "margin-top:12px;display:flex;flex-wrap:wrap;gap:8px"; box.appendChild(r); bg.addEventListener("click", function (e) { if (e.target === bg) close(); }); document.addEventListener("keydown", onKey, true);
    bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: close }; if (padOn()) padMark(c); else c.focus();
  };
  $("reportBtn").onclick = function () { reportShow(); };
})();
