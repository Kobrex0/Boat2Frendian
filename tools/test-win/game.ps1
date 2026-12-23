# kleines Ersatz-„Spiel“: ein Fenster, das zugeht, sobald daneben die Datei stop liegt
param([string]$out)
Add-Type -OutputType WindowsApplication -OutputAssembly $out -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @"
using System; using System.IO; using System.Windows.Forms;
public class P { [STAThread] public static void Main() { var d = AppDomain.CurrentDomain.BaseDirectory; var f = new Form { Text = "TESTSPIEL", Width = 300, Height = 160, StartPosition = FormStartPosition.Manual, Left = 1150, Top = 60 };
 var t = new Timer { Interval = 200 }; t.Tick += (a, b) => { if (File.Exists(d + "stop")) { File.Delete(d + "stop"); f.Close(); } }; t.Start(); Application.Run(f); } }
"@
