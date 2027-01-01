/* Savestates auf der Spielseite: Bilder zum Anklicken, das Spiel startet genau dort (Logik: zustand.js) */
(function () {
  var KEYS = { mesen: "Umschalt+F1", mgba: "Umschalt+F1", melonds: "Umschalt+F1", dolphin: "Umschalt+F1", azahar: "Strg+C" }, INFO = {}, seq = 0, orig = drawGame;
  function msg(e) { return String(e && e.message || e).replace(/^.*Error: /, ""); }
  function name(x) { return [x.spiel, x.auto ? "Automatisch" : "Platz " + x.platz].filter(Boolean).join(" · "); }
  function bild(x) { var p = el("span", "zstimg"); if (x.img) { var i = el("img"); i.src = x.img; i.alt = ""; p.appendChild(i); } else p.innerHTML = ic("image"); return p; }
  function ask(g, x) {
    if (window.__vdlg) return;
    var bg = el("div", "zlvdlg"), box = el("div", "zlvbox"), r = el("div", "row"); bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Savestate laden");
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
    function close() { document.removeEventListener("keydown", onKey, true); bg.remove(); window.__vdlg = null; }
    box.appendChild(el("h2", null, "Hier weiterspielen?")); box.appendChild(el("p", "note", x.way + " · " + name(x) + " · " + fmtDate(x.t))); var b = bild(x); b.classList.add("big"); box.appendChild(b);
    box.appendChild(el("p", "note", x.why || "Das Spiel springt zu diesem Moment zurück. Dein jetziger Spielstand wird vorher gesichert."));
    var go = btn("play", "Laden", "sm go", async function () { close(); if (RUN[g.t]) return toast(g.t + " läuft bereits."); try { await api.stateStart(g.t, x.id); toast(g.t + " startet mit dem Savestate …"); } catch (e) { toast(msg(e)); } }), no = btn("x", "Abbrechen", "sm", close);
    go.disabled = !!x.why || !!RUN[g.t]; r.style.cssText = "margin-top:14px;display:flex;gap:8px"; r.appendChild(go); r.appendChild(no); box.appendChild(r);
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); }); document.addEventListener("keydown", onKey, true);
    bg.appendChild(box); document.body.appendChild(bg); window.__vdlg = { close: close }; var f = go.disabled ? no : go; if (padOn()) padMark(f); else f.focus();
  }
  function fill(g) {
    var c = $("stateCard"); if (!c || curGame !== g) return; var L = INFO[g.t] || [], b = c.querySelector(".zstg"); b.innerHTML = "";
    c.querySelector(".zstn").textContent = L.length ? "Wähle ein Bild, dann geht es genau dort weiter." : "Noch keiner. Im Spiel legst du mit " + KEYS[g.emu] + " einen an, dann steht er hier mit Bild.";
    L.forEach(function (x) { var k = el("button", "zst" + (x.why ? " off" : "")), t = el("span", "zsttx"); k.type = "button"; k.dataset.t = "zst-" + x.id; k.title = x.why; k.appendChild(bild(x)); t.appendChild(el("b", null, name(x))); t.appendChild(el("small", null, (x.way === "Normal" ? "" : x.way + " · ") + fmtDate(x.t))); k.appendChild(t); k.onclick = function () { ask(g, x); }; b.appendChild(k); });
  }
  async function load(g) { var n = ++seq, L = []; try { L = await api.stateList(g.t); } catch (e) { console.error(e); } if (n !== seq) return; INFO[g.t] = L; if (view === "game") fill(g); }
  drawGame = function (g) {
    orig(g); var gr = document.querySelector("#gvsec .lgrid"); if (!gr || !KEYS[g.emu] || D.cfg.custom[g.t]) return;
    var c = card("hist", "Savestates"); c.id = "stateCard"; c.classList.add("wide"); c.appendChild(el("p", "zstn")); c.appendChild(el("div", "zstg")); gr.appendChild(c); fill(g); load(g);
  };
  api.onStates(function (d) { if (view === "game" && curGame && curGame.t === d.title) load(curGame); });
})();
