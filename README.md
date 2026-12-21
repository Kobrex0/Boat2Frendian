# The Legend of Zelda Launcher

Privater Windows-Launcher (Electron) für die Zelda-Spiele: Bibliothek, Emulatoren, Spielstände, Randomizer und Online-Räume.

**Dieses Repository enthält keine Spiele (ROMs), keine Cover und keine BIOS-Dateien.** Jeder benutzt seine eigenen Spieldateien.

## Herunterladen

Die fertige Version hängt unter **Releases** als ZIP. Entpacken und `The Legend of Zelda Launcher.exe` starten.

## Selbst bauen

```
npm install
npx electron-builder --win zip --x64
```

Das Ergebnis liegt danach in `dist/`.

## Aufbau

- `src/` – der Launcher (main.js, renderer.js, room.js für Online-Räume, rando*.js für die Randomizer, saves.js, sorter.js …)
- `tools/` – mitgelieferte, fertig gebaute Randomizer-Kommandozeilen (Four Swords Adventures, Twilight Princess), beide MIT-Lizenz
- `randomizer-cli/` – Quellcode bzw. Commit-Stand dieser Kommandozeilen

Lizenzen fremder Projekte: siehe [THIRD-PARTY.md](THIRD-PARTY.md).

*Zelda ist eine Marke von Nintendo. Dies ist ein privates Fanprojekt ohne Verbindung zu Nintendo.*
