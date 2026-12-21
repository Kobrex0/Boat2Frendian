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

Lizenzen fremder Projekte: siehe [THIRD-PARTY.md](THIRD-PARTY.md).

*Zelda ist eine Marke von Nintendo. Dies ist ein privates Fanprojekt ohne Verbindung zu Nintendo.*

## Ordner „Boat2Frendian“ in den Dokumenten

Der Ordner `Boat2Frendian/` hier im Repository zeigt den Aufbau von `Dokumente\Boat2Frendian` auf dem PC (bis Version 0.9.13 hieß er `Dokumente\Zelda Launcher`, ZUSAMMENSETZEN.bat von 1.0 benennt ihn um). Er enthält nur eine kurze Erklärung pro Ordner. Spiele, Cover, Spielstände, Randomizer-Daten werden bewusst nicht hochgeladen; die fertige App gibt es unter Releases.
