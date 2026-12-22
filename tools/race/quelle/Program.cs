// Boat2Frendian memwatch: liest für die Ziel-Erkennung im Randomizer-Rennen ein paar Bytes aus dem
// Spielspeicher von Dolphin (GameCube/Wii) und gibt sie regelmäßig aus. Nur lesen, nie schreiben.
// Aufruf: memwatch dolphin <pid> <spiel-id-anfang> <adresse:länge>[,<adresse:länge>...]
// Ausgabe je Zeile: "WAIT <grund>", "ID <spiel-id>", "V <hex>|<hex>|..." oder "EXIT".
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class P
{
    const uint PROCESS_QUERY_INFORMATION = 0x0400, PROCESS_VM_READ = 0x0010, SYNCHRONIZE = 0x00100000;
    const uint MEM_COMMIT = 0x1000, MEM_MAPPED = 0x40000;

    [StructLayout(LayoutKind.Sequential)]
    struct MBI { public IntPtr BaseAddress, AllocationBase; public uint AllocationProtect; public uint __a; public IntPtr RegionSize; public uint State, Protect, Type, __b; }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, int pid);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr VirtualQueryEx(IntPtr h, IntPtr a, out MBI m, IntPtr len);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadProcessMemory(IntPtr h, IntPtr a, byte[] buf, IntPtr n, out IntPtr read);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr h, uint ms);

    static void Out(string s) { Console.Out.WriteLine(s); Console.Out.Flush(); }

    static bool Read(IntPtr h, long addr, byte[] buf)
    {
        IntPtr n;
        return ReadProcessMemory(h, new IntPtr(addr), buf, new IntPtr(buf.Length), out n) && n.ToInt64() == buf.Length;
    }

    static uint BE(byte[] b, int o) { return (uint)(b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]); }

    // MEM1 der GameCube/Wii suchen: eine eingeblendete (MEM_MAPPED) Speicherseite, an deren Anfang
    // die Spiel-ID und die Disc-Kennung stehen (so macht es auch der Dolphin Memory Engine).
    static long FindMem1(IntPtr h, string idPrefix, out string id)
    {
        id = null;
        var hdr = new byte[0x20];
        long p = 0;
        MBI m;
        int sz = Marshal.SizeOf(typeof(MBI));
        while (VirtualQueryEx(h, new IntPtr(p), out m, new IntPtr(sz)) != IntPtr.Zero)
        {
            long rs = m.RegionSize.ToInt64(), b = m.BaseAddress.ToInt64();
            if (rs <= 0) break;
            if (m.State == MEM_COMMIT && m.Type == MEM_MAPPED && rs >= 0x1800000 && rs <= 0x4000000 && Read(h, b, hdr))
            {
                uint gc = BE(hdr, 0x1C), wii = BE(hdr, 0x18);
                if (gc == 0xC2339F3D || wii == 0x5D1C9EA3)
                {
                    string g = Encoding.ASCII.GetString(hdr, 0, 6);
                    if (g.StartsWith(idPrefix, StringComparison.Ordinal)) { id = g; return b; }
                    if (id == null) id = g;
                }
            }
            p = b + rs;
        }
        return 0;
    }

    static int Main(string[] a)
    {
        try
        {
            if (a.Length < 4 || a[0] != "dolphin") { Out("ERR Aufruf: memwatch dolphin <pid> <id> <adresse:länge,...>"); return 2; }
            int pid = int.Parse(a[1], CultureInfo.InvariantCulture);
            string pre = a[2];
            var reqs = new List<KeyValuePair<long, int>>();
            foreach (var part in a[3].Split(','))
            {
                var x = part.Split(':');
                long ad = long.Parse(x[0].Replace("0x", ""), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                int ln = Math.Max(1, Math.Min(64, int.Parse(x[1], CultureInfo.InvariantCulture)));
                reqs.Add(new KeyValuePair<long, int>(ad, ln));
            }
            int every = a.Length > 4 ? Math.Max(50, int.Parse(a[4], CultureInfo.InvariantCulture)) : 250;
            IntPtr h = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ | SYNCHRONIZE, false, pid);
            if (h == IntPtr.Zero) { Out("ERR Kein Zugriff auf Dolphin (" + new Win32Exception(Marshal.GetLastWin32Error()).Message + ")"); return 3; }
            long mem1 = 0; string lastWait = "", seen = "";
            var buf = new byte[0x20];
            while (WaitForSingleObject(h, 0) != 0)
            {
                if (mem1 == 0 || !Read(h, mem1, buf) || BE(buf, 0x1C) != 0xC2339F3D && BE(buf, 0x18) != 0x5D1C9EA3)
                {
                    string id;
                    mem1 = FindMem1(h, pre, out id);
                    if (mem1 == 0)
                    {
                        string w = id == null ? "kein Spiel" : "anderes Spiel " + id;
                        if (w != lastWait) { Out("WAIT " + w); lastWait = w; }
                        Thread.Sleep(1000); continue;
                    }
                    lastWait = "";
                    if (id != seen) { Out("ID " + id); seen = id; }
                }
                var sb = new StringBuilder("V ");
                bool ok = true;
                for (int i = 0; i < reqs.Count; i++)
                {
                    var r = new byte[reqs[i].Value];
                    long off = reqs[i].Key & 0x01FFFFFF;
                    if (!Read(h, mem1 + off, r)) { ok = false; break; }
                    if (i > 0) sb.Append('|');
                    foreach (var c in r) sb.Append(c.ToString("x2"));
                }
                if (ok) Out(sb.ToString()); else mem1 = 0;
                Thread.Sleep(every);
            }
            CloseHandle(h);
            Out("EXIT");
            return 0;
        }
        catch (Exception e) { Out("ERR " + e.Message); return 1; }
    }
}
