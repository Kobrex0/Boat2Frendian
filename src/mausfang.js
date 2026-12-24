// Ship of Harkinian fängt die Maus nach dem Start erst, wenn im Spiel das Menü auf und zu ging oder F2 gedrückt wurde (MouseStateManager::UpdateMouseCapture
// läuft nur beim Menü). Der Launcher schickt dem Spielfenster deshalb einmal F2, sobald es da ist. 2 Ship 2 Harkinian macht das mit unserem Patch selbst.
"use strict";
const { execFile } = require("child_process");
// Fenster des Spiels: Klasse „N64GAME“ (DirectX) oder „SDL_app“ (OpenGL). F2 = Scancode 0x3C, das Spiel reagiert auf das Loslassen.
const PS = pid => `
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class B2F {
  delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static IntPtr Find(uint pid) {
    IntPtr r = IntPtr.Zero;
    EnumWindows((h, l) => { uint q; GetWindowThreadProcessId(h, out q); if (q != pid || !IsWindowVisible(h)) return true; var s = new StringBuilder(64); GetClassName(h, s, 64);
      if (s.ToString() == "N64GAME" || s.ToString() == "SDL_app") { r = h; return false; } return true; }, IntPtr.Zero);
    return r;
  }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  public static bool Front(IntPtr h) { return GetForegroundWindow() == h; }
  public static bool F2(IntPtr h) { return PostMessage(h, 0x100, (IntPtr)0x71, (IntPtr)0x003C0001) && PostMessage(h, 0x101, (IntPtr)0x71, (IntPtr)unchecked((int)0xC03C0001)); }
}
'@
$end = (Get-Date).AddMinutes(5)
while ((Get-Date) -lt $end -and (Get-Process -Id ${pid} -ErrorAction SilentlyContinue)) {
  $h = [B2F]::Find(${pid})
  if ($h -ne [IntPtr]::Zero) { Start-Sleep -Milliseconds 2500; if ([B2F]::Front($h)) { if ([B2F]::F2($h)) { 'ok' }; exit } } # nur wenn das Spiel vorne ist, sonst säße der Zeiger fest
  Start-Sleep -Milliseconds 400
}`;
function fang(pid, done) {
  if (process.platform !== "win32" || !Number.isInteger(pid)) return;
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(PS(pid), "utf16le").toString("base64")], { windowsHide: true, timeout: 6 * 60000 },
    (e, out) => { const ok = !e && /ok/.test(out); if (!ok) console.warn("Maus nicht gefangen:", e ? e.message.slice(0, 200) : "kein Fenster"); if (done) done(ok); });
}
module.exports = { fang };
