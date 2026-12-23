param([string]$cmd, [string]$a, [int]$x, [int]$y)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public class U { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,int x,int y,uint d,UIntPtr e);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out R r); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); public struct R { public int L,T,Ri,B; } }
"@
function Pop { (Get-Process poptracker -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).MainWindowHandle }
if ($cmd -eq "shot") { $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save($a) }
if ($cmd -eq "fg") { $s = New-Object System.Text.StringBuilder 200; [void][U]::GetWindowText([U]::GetForegroundWindow(), $s, 200); $s.ToString() }
if ($cmd -eq "rect") { $h = Pop; if ($h) { $r = New-Object U+R; [void][U]::GetWindowRect($h, [ref]$r); "$($r.L) $($r.T) $($r.Ri) $($r.B)" } else { "keins" } }
if ($cmd -eq "front") { $h = Pop; if ($h) { [void][U]::SetForegroundWindow($h) } }
if ($cmd -eq "move" -or $cmd -eq "click" -or $cmd -eq "mid") { $r = New-Object U+R; [void][U]::GetWindowRect((Pop), [ref]$r); [void][U]::SetCursorPos($r.L + $x - 3, $r.T + $y); Start-Sleep -Milliseconds 80; [void][U]::SetCursorPos($r.L + $x, $r.T + $y); Start-Sleep -Milliseconds 150
  if ($cmd -eq "click") { [U]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [U]::mouse_event(4,0,0,0,[UIntPtr]::Zero) } }
