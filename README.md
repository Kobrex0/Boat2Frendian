# Boat2Frendian

> Inoffizielles Fanprojekt, nicht von Nintendo und nicht mit Nintendo verbunden. „The Legend of Zelda“ und „Zelda“ sind Marken von Nintendo. Es sind keine Spiele, Cover oder BIOS-Dateien enthalten.

Boat2Frendian hieß bis Version 0.9.12 „The Legend of Zelda Launcher“.

Privater Windows-Launcher (Electron) für die Zelda-Spiele: Bibliothek, Emulatoren, Spielstände, Randomizer und Online-Räume.

**Dieses Repository enthält keine Spiele (ROMs), keine Cover und keine BIOS-Dateien.** Jeder benutzt seine eigenen Spieldateien.

## Herunterladen

Die fertige Version hängt unter **Releases** als ZIP. GitHub baut sie automatisch, sobald sich die Versionsnummer in `package.json` ändert (`.github/workflows/release.yml`). Entpacken und `Boat2Frendian.exe` starten.

## Selbst bauen

```
npm install
npx electron-builder --win zip --x64
```

Das Ergebnis liegt danach in `dist/`.

## Aufbau

- `src/` – der Launcher (main.js, renderer.js, room.js für Online-Räume, tunnel.js für die Online-Verbindung von Dolphin und Azahar, rando*.js für die Randomizer, saves.js, sorter.js …)
- `tools/` – mitgelieferte, fertig gebaute Randomizer-Kommandozeilen (Four Swords Adventures, Twilight Princess), beide MIT-Lizenz
- `randomizer-cli/` – Quellcode bzw. Commit-Stand dieser Kommandozeilen

## Mods

Neben „Normal“ gibt es auf jeder Spielseite „Mit Mods“. Jedes Spiel benutzt dabei seinen eigenen Weg:

| Spiele | So werden Mods geladen |
| --- | --- |
| Ocarina of Time, Majora’s Mask | eingebauter Mod-Loader von Ship of Harkinian und 2 Ship 2 Harkinian (.o2r, .otr) |
| Twilight Princess | PC-Port Dusklight mit eingebautem Mod-Loader (.dusk, Textur-Pakete), wird beim ersten Start mit Mods installiert |
| Skyward Sword, The Wind Waker, Four Swords Adventures | Dolphin: Riivolution-Mods, Textur-Pakete, .xdelta auf eine Kopie der ISO |
| Ocarina of Time 3D, Majora’s Mask 3D, A Link Between Worlds, Tri Force Heroes | Azahar: Mod-Ordner (romfs, exefs, code.ips) und Textur-Pakete |
| The Wind Waker HD, Twilight Princess HD, Breath of the Wild | Cemu: Graphic Packs. Für Breath-of-the-Wild-Mods im Format .bnp lässt sich UKMM installieren |
| alle übrigen (NES, SNES, Game Boy, GBA, DS) | kein Mod-Loader vorhanden: ROM-Hacks (.ips, .ups, .bps, .xdelta) werden auf eine Kopie der Spieldatei angewendet. Bei den NES-Spielen gehen auch HD-Pakete |

Die Mods liegen in `Resourcen\Mods\<Spiel>`. „Normal“, Randomizer, Rennen und Koop starten immer ohne Mods.

## Archipelago

Auf den Spielseiten gibt es neben „Normal“ und „Randomizer“ die Auswahl „Archipelago“. Der Launcher holt Archipelago, die Spielwelt, den Emulator, PopTracker und das passende Tracker-Paket aus den offiziellen Quellen. Er zeigt an, welche ROM-Version gebraucht wird, und startet Spiel und PopTracker mit derselben Server-Adresse. Welches Spiel was braucht, steht in `src/ap-defs.js`, der Ablauf in `src/ap.js`, die Karte auf der Spielseite in `src/ap-ui.js`.

Lizenzen fremder Projekte: siehe [THIRD-PARTY.md](THIRD-PARTY.md).

*Zelda ist eine Marke von Nintendo. Dies ist ein privates Fanprojekt ohne Verbindung zu Nintendo.*

## Item-Tracker für die normalen Spiele

Auf jeder Spielseite gibt es den Schalter „Startet zusammen mit dem Spiel“. Dann öffnet sich PopTracker mit einem Paket, das der Launcher selbst baut: ein Reiter mit allem, was man gerade holen kann (mit Fundort und „Nötig für“), ein Reiter mit allen Items. Bei Ocarina of Time, Majora’s Mask, The Minish Cap, den Spielen in Mesen und den Spielen in Dolphin (Wind Waker, Twilight Princess, Skyward Sword USA) liest der Launcher mit, was man schon hat. Bei den anderen hakt man selbst ab.

- `src/tracker-defs.js`: Item-Listen mit Voraussetzungen und Fundorten. Kürzel nie umbenennen.
- `src/tracker-icons.js`: selbst gezeichnete Symbole, `src/tracker-ui.js`: Karte und Bilder für das Paket
- `src/tracker.js`: baut das Paket, startet PopTracker und schickt ihm den Stand (UAT), `src/tracker-pack.lua`: Ablauf im Paket
- `src/trackerread.js`: liest Spielstände und Spielspeicher

## Ordner „Boat2Frendian“ in den Dokumenten

Der Ordner `Boat2Frendian/` hier im Repository zeigt den Aufbau von `Dokumente\Boat2Frendian` auf dem PC (bis Version 0.9.13 hieß er `Dokumente\Zelda Launcher`, ZUSAMMENSETZEN.bat von 1.0 benennt ihn um). Er enthält nur eine kurze Erklärung pro Ordner. Spiele, Cover, Spielstände, Randomizer-Daten werden bewusst nicht hochgeladen; die fertige App gibt es unter Releases.
