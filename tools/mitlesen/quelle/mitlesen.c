// Boat2Frendian mitlesen: liest für den Item-Tracker aus dem Speicher eines Spiels, das der Launcher selbst gestartet hat
// (Ship of Harkinian, 2 Ship 2 Harkinian, mGBA, melonDS, Dolphin). Nur lesen, nie schreiben. Was wo steht, weiß src/trackerlive.js.
// Aufruf: mitlesen <pid>. Je Zeile ein Befehl, je Befehl genau eine Zeile Antwort (Zahlen hexadezimal):
//   R <adresse>:<länge> …          gelesene Bytes, getrennt durch |, ein - wo nichts zu lesen war
//   S <bytes> <img|alle>           Fundstellen im beschreibbaren Speicher der exe bzw. des ganzen Programms (höchstens 64)
//   G <größe>                      eigene Speicherblöcke mit genau dieser Größe
//   D                              eingeblendete Speicherseiten in der Größe des Hauptspeichers von GameCube/Wii (Dolphin)
//   P <abstand>                    Zeiger in der exe auf einen Spielzustand: Am Abstand steht darin ein Zeiger auf die Spielfigur (Nummer 0, Art 2)
// Endet das Spiel oder die Eingabe, endet auch dieses Programm.
// Bauen: x86_64-w64-mingw32-gcc -O2 -s -o ../mitlesen.exe mitlesen.c
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <tlhelp32.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef unsigned long long u64;
#define BLOCK (1 << 20)
#define MAXHITS 64
static HANDLE H; static u64 modLo, modHi; static unsigned char buf[BLOCK + 64]; static char line[1 << 16];

static int rd(u64 a, void *b, size_t n) { SIZE_T g = 0; return ReadProcessMemory(H, (void *)a, b, n, &g) && g == n; }
static int writable(const MEMORY_BASIC_INFORMATION *m) {
    return m->State == MEM_COMMIT && !(m->Protect & (PAGE_GUARD | PAGE_NOACCESS)) && (m->Protect & 0xFF & (PAGE_READWRITE | PAGE_WRITECOPY | PAGE_EXECUTE_READWRITE | PAGE_EXECUTE_WRITECOPY));
}
static void module(DWORD pid) { // Lage der exe selbst: der erste Eintrag der Liste
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid); MODULEENTRY32 e; e.dwSize = sizeof e;
    if (s == INVALID_HANDLE_VALUE) return;
    if (Module32First(s, &e)) { modLo = (u64)e.modBaseAddr; modHi = modLo + e.modBaseSize; }
    CloseHandle(s);
}
// nächster beschreibbarer Bereich ab *p; in lo/hi die Grenzen
static int next(u64 *p, u64 end, u64 *lo, u64 *hi, MEMORY_BASIC_INFORMATION *m) {
    while (*p < end && VirtualQueryEx(H, (void *)*p, m, sizeof *m)) {
        u64 b = (u64)m->BaseAddress, e = b + m->RegionSize; if (e <= *p) return 0;
        *lo = *p > b ? *p : b; *hi = e < end ? e : end; *p = e; if (writable(m)) return 1;
    }
    return 0;
}
static void search(char *a) {
    unsigned char pat[64]; int n = 0, hits = 0; char *q = strchr(a, ' '); int img = q && !strncmp(q + 1, "img", 3);
    for (; n < 64 && a[0] && a[1] && a[0] != ' '; a += 2) { unsigned x; if (sscanf(a, "%2x", &x) != 1) break; pat[n++] = x; }
    MEMORY_BASIC_INFORMATION m; u64 p = img ? modLo : 0x10000, end = img ? modHi : 0x7FFFFFFF0000ULL, lo, hi; printf("S");
    while (n > 3 && hits < MAXHITS && next(&p, end, &lo, &hi, &m)) for (; lo < hi && hits < MAXHITS; lo += BLOCK) {
        size_t len = hi - lo < BLOCK + (u64)n - 1 ? (size_t)(hi - lo) : (size_t)(BLOCK + n - 1); if (!rd(lo, buf, len)) continue;
        unsigned char *c = buf, *z = buf + len - n + 1;
        while (len >= (size_t)n && c < z && hits < MAXHITS && (c = memchr(c, pat[0], z - c))) { if (!memcmp(c, pat, n)) { printf(" %llx", lo + (c - buf)); hits++; } c++; }
    }
    printf("\n");
}
static void blocks(u64 size) {
    MEMORY_BASIC_INFORMATION m; u64 p = 0x10000, lo, hi; int n = 0; printf("G");
    while (n < MAXHITS && next(&p, 0x7FFFFFFF0000ULL, &lo, &hi, &m)) if (m.Type == MEM_PRIVATE && m.RegionSize == size && m.BaseAddress == m.AllocationBase) { printf(" %llx", lo); n++; }
    printf("\n");
}
static void mapped(void) {
    MEMORY_BASIC_INFORMATION m; u64 p = 0x10000, lo, hi; int n = 0; printf("D");
    while (n < MAXHITS && next(&p, 0x7FFFFFFF0000ULL, &lo, &hi, &m)) if (m.Type == MEM_MAPPED && m.RegionSize >= 0x1800000 && m.RegionSize <= 0x4000000) { printf(" %llx", lo); n++; }
    printf("\n");
}
static int heap(u64 v) { return v >= 0x10000 && v < 0x7FFFFFFF0000ULL && !(v & 7) && (v < modLo || v >= modHi); }
static int state(u64 v, u64 off) { // sieht v wie der Spielzustand aus?
    u64 f; unsigned char a[4]; return heap(v) && rd(v + off, &f, 8) && heap(f) && rd(f, a, 4) && !a[0] && !a[1] && a[2] == 2;
}
static void pointers(u64 off) {
    static u64 b[BLOCK / 8]; MEMORY_BASIC_INFORMATION m; u64 p = modLo, lo, hi, last = 0; int n = 0; printf("P");
    while (n < MAXHITS && next(&p, modHi, &lo, &hi, &m)) for (; lo < hi && n < MAXHITS; lo += BLOCK) {
        size_t len = hi - lo < BLOCK ? (size_t)(hi - lo) : BLOCK; if (!rd(lo, b, len)) continue;
        for (size_t i = 0; i < len / 8 && n < MAXHITS; i++) if (b[i] != last && heap(b[i])) { if (state(b[i], off)) { printf(" %llx", lo + i * 8); n++; } else last = b[i]; }
    }
    printf("\n");
}
static void reads(char *a) {
    int first = 1; printf("R ");
    for (char *t = strtok(a, " \r\n"); t; t = strtok(NULL, " \r\n")) {
        char *c; u64 ad = strtoull(t, &c, 16), n = *c == ':' ? strtoull(c + 1, NULL, 16) : 0; if (!first) putchar('|'); first = 0;
        if (n < 1 || n > BLOCK || !rd(ad, buf, (size_t)n)) { putchar('-'); continue; }
        for (u64 i = 0; i < n; i++) { putchar("0123456789abcdef"[buf[i] >> 4]); putchar("0123456789abcdef"[buf[i] & 15]); }
    }
    printf("\n");
}
int main(int c, char **v) {
    static char out[1 << 16]; setvbuf(stdout, out, _IOFBF, sizeof out);
    DWORD pid = c > 1 ? strtoul(v[1], NULL, 10) : 0;
    H = pid ? OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ | SYNCHRONIZE, FALSE, pid) : NULL;
    if (!H) { printf("ERR kein Zugriff (%lu)\n", GetLastError()); return 3; }
    while (fgets(line, sizeof line, stdin)) {
        if (WaitForSingleObject(H, 0) == WAIT_OBJECT_0) break;
        if (!modLo) module(pid);
        char *a = line + 2; if (strlen(line) < 3) a = "";
        if (line[0] == 'R') reads(a); else if (line[0] == 'S') search(a); else if (line[0] == 'G') blocks(strtoull(a, NULL, 16)); else if (line[0] == 'D') mapped(); else if (line[0] == 'P') pointers(strtoull(a, NULL, 16)); else printf("?\n");
        fflush(stdout);
    }
    return 0;
}
