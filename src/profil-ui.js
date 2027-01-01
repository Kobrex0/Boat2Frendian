/* Profil: eigener Name und Profilbild (Einstellungen → Profil). Online-Räume, Freunde und Seed des Tages nehmen beides von hier.
   Gespeichert in profil.json, die sich alle Fenster teilen: { name, h: Kennung des Bildes, d: Bild als Daten-Adresse }. Im Fenster steht es in st.name und st.bild.
   Andere bekommen zuerst nur die Kennung (16 Zeichen) und fragen das Bild einmal an, wenn sie es noch nicht haben.
   Name und Bild sind nur Anzeige: Spielstände hängen nie daran (siehe mySid in room.js). Muss vor room.js geladen werden. */
(function () {
  var PX = 128, MAX = 24000, DA = {}, FRAGE = {}, SENDE = {}, tippT = null;
  var ZEICHEN = [["tri", "Triforce", "#2F5D3A", "#F2C94C"], ["sword", "Schwert", "#27406B", "#DCE7F7"], ["shield", "Schild", "#7A2E2E", "#F4D9A8"], ["heart", "Herz", "#3A2230", "#F0566B"], ["crown", "Krone", "#4B2E6B", "#F2C94C"], ["flame", "Flamme", "#5A2A14", "#FF9F43"],
    ["star", "Stern", "#1E4E5F", "#FFE08A"], ["moon", "Mond", "#22264F", "#CFD6FF"], ["key", "Schlüssel", "#4A4320", "#F5E6A8"], ["music", "Okarina-Lied", "#1F5A5A", "#BFF3EA"], ["map", "Karte", "#5B4526", "#F3E3C0"], ["sparkle", "Fee", "#6B2E5A", "#FFD3F1"]];
  function gut(d) { return typeof d === "string" && d.length <= MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d); }
  function kennung(h) { return typeof h === "string" && /^[0-9a-f]{16}$/.test(h) ? h : ""; }
  async function hash(d) { var b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d))); return Array.from(b.slice(0, 8), function (v) { return ("0" + v.toString(16)).slice(-2); }).join(""); }
  function mein() { var b = st.bild; return b && kennung(b.h) && gut(b.d) ? b : null; }

  /* ---------- Speichern ---------- */
  function sichern() { save(); var b = mein(); return api.profilSet({ name: st.name || "", h: b ? b.h : "", d: b ? b.d : "" }).catch(function (e) { console.error(e); toast("Profil konnte nicht gespeichert werden."); }); }
  function gemeldet() { // alles, was Name oder Bild gerade zeigt, neu zeichnen
    if (window.__room) __room.profil(); if (view === "fr" && window.__fchat && window.__freunde && __freunde.an()) __fchat.seite();
  }
  function setName(n) { st.name = String(n || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 24); kopf(); clearTimeout(tippT); tippT = setTimeout(fertig, 400); }
  function fertig() { if (!tippT) return; clearTimeout(tippT); tippT = null; sichern(); gemeldet(); }
  async function setBild(d) { if (d) { if (!gut(d)) throw new Error("Bild zu groß"); var h = await hash(d); st.bild = { h: h, d: d }; } else delete st.bild; await sichern(); zeichne(); gemeldet(); }

  /* ---------- Bilder anderer Spieler ---------- */
  function bekannt(h) { var b = mein(); return b && b.h === h ? b.d : DA[h] || ""; }
  async function merke(h, d) { if (!kennung(h) || !gut(d) || await hash(d) !== h) return false; var k = Object.keys(DA); if (k.length > 60) delete DA[k[0]]; DA[h] = d; return true; } // passt das Bild nicht zur Kennung, zählt es nicht
  function fehlt(h) { if (!kennung(h) || bekannt(h) || Date.now() - (FRAGE[h] || 0) < 6000) return false; FRAGE[h] = Date.now(); return true; } // jedes Bild höchstens alle 6 Sekunden anfragen
  // Antwort auf eine Anfrage. ziel: Raum oder Freund. Mehrere fragen oft gleichzeitig, eine Antwort reicht allen
  function antwort(h, ziel) { var b = mein(), k = ziel + h; if (!b || b.h !== h || Date.now() - (SENDE[k] || 0) < 1500) return null; SENDE[k] = Date.now(); return { t: "pb", h: h, d: b.d }; }
  function avatar(name, h, cls) { // rundes Bild, ohne Bild der erste Buchstabe
    var d = h && bekannt(h), a = el("span", "fav" + (cls ? " " + cls : "")); a.setAttribute("aria-hidden", "true");
    if (d) { var i = el("img"); i.src = d; i.alt = ""; a.appendChild(i); } else a.textContent = (Array.from(String(name || ""))[0] || "?").toUpperCase(); return a;
  }

  /* ---------- Bild herstellen ---------- */
  function leinwand() { var c = document.createElement("canvas"); c.width = c.height = PX; return c; }
  function klein(c) { for (var q = 0.86; q > 0.2; q -= 0.12) { var d = c.toDataURL("image/jpeg", q); if (gut(d)) return d; } throw new Error("Bild zu groß"); }
  async function ausDatei(f) { // quadratisch zuschneiden: Mitte, bei Hochformat etwas weiter oben (Gesichter)
    var b = await createImageBitmap(f), s = Math.min(b.width, b.height), c = leinwand(), x = c.getContext("2d"); x.fillStyle = "#222"; x.fillRect(0, 0, PX, PX); x.imageSmoothingQuality = "high";
    x.drawImage(b, (b.width - s) / 2, (b.height - s) * (b.height > b.width ? 0.3 : 0.5), s, s, 0, 0, PX, PX); b.close(); return klein(c);
  }
  function ausZeichen(z) {
    return new Promise(function (ok, no) {
      var s = document.getElementById("i-" + z[0]), i = new Image(), svg = '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="' + s.getAttribute("viewBox") + '" fill="none" color="' + z[3] + '" stroke="' + z[3] + '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + s.innerHTML + "</svg>";
      i.onload = function () { var c = leinwand(), x = c.getContext("2d"); x.fillStyle = z[2]; x.fillRect(0, 0, PX, PX); x.drawImage(i, 26, 26, 76, 76); try { ok(klein(c)); } catch (e) { no(e); } }; i.onerror = function () { no(new Error("Zeichen")); };
      i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }

  /* ---------- Einstellungen → Profil ---------- */
  function kopf() { var o = $("profBild"), b = mein(); if (!o) return; o.innerHTML = ""; o.appendChild(avatar(st.name || "?", b && b.h, "gross")); }
  function zeichne() {
    var b = mein(); kopf(); if ($("profName") !== document.activeElement) $("profName").value = st.name || ""; $("profWeg").classList.toggle("hide", !b);
    $("profHinweis").classList.toggle("hide", !(window.__room && __room.now())); var Z = $("profZeichen"); if (Z.children.length) return;
    ZEICHEN.forEach(function (z) { var k = el("button", "profz"); k.type = "button"; k.title = z[1]; k.setAttribute("aria-label", z[1]); k.style.background = z[2]; k.style.color = z[3]; k.innerHTML = ic(z[0], "s24"); k.onclick = function () { ausZeichen(z).then(setBild).catch(fehler); }; Z.appendChild(k); });
  }
  function fehler(e) { console.warn(e); toast("Dieses Bild lässt sich nicht öffnen. Nimm am besten JPG oder PNG."); }
  function oeffnen() { st.setCat = "profil"; $("settings").click(); $("profName").focus(); }
  $("profName").addEventListener("input", function () { setName(this.value); }); $("profName").addEventListener("change", fertig);
  $("profWahl").onclick = function () { $("profDatei").click(); }; $("profWeg").onclick = function () { setBild("").then(function () { $("profWahl").focus(); }); };
  $("profDatei").onchange = function () { var f = this.files[0]; this.value = ""; if (f) ausDatei(f).then(setBild).catch(fehler); };
  window.addEventListener("beforeunload", function () { if (tippT) sichern(); });

  // Beim Start gilt profil.json. Gibt es sie noch nicht, kommt der bisherige Name aus dem ersten Fenster hinein
  var P = api.profil; if (P && typeof P === "object") { st.name = String(P.name || "").slice(0, 24); if (kennung(P.h) && gut(P.d)) st.bild = { h: P.h, d: P.d }; else delete st.bild; save(); } else if (st.name && (api.instance || 1) === 1) sichern();

  window.__profil = { bild: function () { var b = mein(); return b ? b.h : ""; }, kennung: kennung, bekannt: bekannt, merke: merke, fehlt: fehlt, antwort: antwort, avatar: avatar, zeichne: zeichne, oeffnen: oeffnen, setBild: setBild };
})();
