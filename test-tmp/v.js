const { app, BrowserWindow } = require("electron");
app.whenReady().then(async () => { const w = new BrowserWindow({}); await w.loadURL("data:text/html,<p>x");
 const r = await w.webContents.executeJavaScript(`(async()=>{speechSynthesis.getVoices();await new Promise(r=>setTimeout(r,1500));const v=speechSynthesis.getVoices(),out=[];
 for(const [n,l,x] of [["de ohne Stimme","de-DE",null],["ohne lang","",null],["en ohne Stimme","en-US",null],["David","en-US",v[0]],["de+David","de-DE",v[0]]]){const u=new SpeechSynthesisUtterance("Kai hat gewonnen");u.lang=l;if(x)u.voice=x;
 out.push(n+": "+await new Promise(r=>{let s="";u.onstart=()=>s+="start ";u.onend=()=>r(s+"end");u.onerror=e=>r(s+e.error);speechSynthesis.speak(u);setTimeout(()=>r(s+"timeout"),6000)}))}
 return out.join("\\n")+"\\nAudio-Ausgaenge: "+(await navigator.mediaDevices?.enumerateDevices()||[]).filter(d=>d.kind=="audiooutput").length})()`, true);
 require("fs").writeFileSync("v.txt", r); app.quit(); });
