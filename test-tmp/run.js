const { spawn } = require("child_process"), net = require("net"), http = require("http"), WS = require("ws");
const { Aedes } = require("aedes"), { createWebSocketStream } = WS, fs = require("fs"), path = require("path");
const out = process.argv[2] || "."; const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await Aedes.createBroker(), srv = http.createServer(), wss = new WS.Server({ server: srv, handleProtocols: () => "mqtt" });
  wss.on("connection", (c, q) => br.handle(createWebSocketStream(c), q)); await new Promise(r => srv.listen(18883, r));
  const logs = {}, el = require("electron");
  const start = n => new Promise((ok, no) => { const c = spawn(el, ["--no-sandbox", path.join(__dirname, "h.js")], { stdio: ["ignore", "ignore", "ignore", "ipc"], env: { ...process.env, T_NAME: n, ZL_FORCE_INSTANCE: "", ZL_RELAYS: "ws://127.0.0.1:18883" } });
    let id = 0; const p = {}; logs[n] = [];
    c.on("message", m => { if (m.up) ok(o); if (m.err) console.log(n, m.err); if (m.log) { logs[n].push(m.log); console.log(n, m.log); } if (m.id) p[m.id](m.r); });
    const call = x => new Promise(r => { p[++id] = r; c.send({ ...x, id }); }); const o = { n, call, js: s => call({ js: s }), kill: () => c.kill() }; setTimeout(() => no(new Error(n + " startet nicht")), 40000); });
  const A = await Promise.all(["Kai", "Rurei", "Zoë"].map(start));
  const hook = n => `st.name=${JSON.stringify(n)};save();view="on";document.getElementById("onsec").hidden=false;
   (()=>{const o=speechSynthesis.speak.bind(speechSynthesis);SpeechSynthesis.prototype.speak=function(u){console.log("T:sagt "+u.text+" | Stimme "+(u.voice?u.voice.name+" "+u.voice.lang:"Standard"));for(const k of["start","end","error"])u.addEventListener(k,e=>console.log("T:"+k+(e.error?" "+e.error:"")));o(u)};
   const c=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){const x=c.call(this);window.__o=(window.__o||0)+1;if(window.__o%7==1){const k=this;setTimeout(()=>console.log("T:Ton "+k.state+" t="+(k.currentTime>0.3)),600)}return x}})();
   drawOnline();speechSynthesis.getVoices().map(v=>v.name+" "+v.lang).join("; ")`;
  for (const a of A) console.log(a.n, "Stimmen:", await a.js(hook(a.n)));
  const click = (a, t) => a.js(`(()=>{const b=[...document.querySelectorAll("#onsec button")].filter(b=>b.textContent.trim().includes(${JSON.stringify(t)}));if(!b.length)return "kein Knopf ${t}";b[b.length-1].click();return "ok"})()`);
  console.log(await click(A[0], "Randomizer-Rennen"));
  await A[0].js(`(()=>{const s=[...document.querySelectorAll("#onsec select")];return s.length})()`);
  console.log(await click(A[0], "Raum erstellen")); await wait(5000);
  const code = await A[0].js(`document.querySelector(".roomcode")?.textContent`); console.log("Code", code);
  for (const a of A.slice(1)) console.log(await a.js(`(()=>{const i=[...document.querySelectorAll("#onsec input")].find(x=>/ABC|Code/i.test(x.placeholder+x.getAttribute("aria-label")));if(!i)return "kein Feld";i.value="${code}";i.dispatchEvent(new Event("input"));const b=[...document.querySelectorAll("#onsec button")].find(b=>/Beitreten/i.test(b.textContent));b.click();return "beigetreten"})()`));
  await wait(6000);
  const race = async () => { for (const a of A.slice(1)) console.log(await click(a, "Bereit")); await wait(1500); console.log(await click(A[0], "Rennen starten")); await wait(13500); };
  const title = () => A[0].js(`document.querySelector("#onsec")&&[...document.querySelectorAll("#onsec .emsg, #onsec p")].map(x=>x.textContent).find(x=>/· Seed/.test(x)).split(" · ")[0].replace(/ \\(.*/,"")`);
  await race(); const t = await title(); console.log("Spiel", t);
  for (const a of A) console.log(a.n, "minimiert", await a.call({ min: 1 }));
  await A[2].call({ goal: t }); await wait(700); await A[1].call({ goal: t, ago: 1500 }); // Rurei war schneller, meldet aber später
  await wait(7500); await A[0].call({ goal: t }); await wait(4500);
  for (const a of A) { const s = logs[a.n].filter(x => /^T:sagt/.test(x)); console.log("ERGEBNIS", a.n, s.length === 1 && s[0].startsWith("T:sagt Rurei hat das Rennen gewonnen!"), JSON.stringify(logs[a.n])); }
  console.log(await A[1].js(`[...document.querySelectorAll(".chatlog > *, .ranking li")].map(x=>x.textContent).join("\\n")`));
  if (process.platform !== "win32") await A[0].call({ shot: path.join(out, "raum.png") });
  // Runde 2: Stimme aus bei Kai
  await A[0].js(`st.raceSay="tone"`); await A[1].js(`st.raceSay="off"`); for (const n in logs) logs[n].length = 0;
  await click(A[0], "Neues Rennen"); await wait(2500); await race(); await A[0].call({ goal: t }); await wait(6500);
  for (const a of A) console.log("RUNDE2", a.n, JSON.stringify(logs[a.n]));
  A.forEach(a => a.kill()); process.exit(0);
})().catch(e => { console.log("ABBRUCH", e); process.exit(1); });
