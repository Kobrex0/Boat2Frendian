# Fremde Projekte

## Im Repository bzw. in der App mitgeliefert

| Projekt | Lizenz | Stand | Lizenztext |
|---|---|---|---|
| [Four Swords Adventures Randomizer](https://github.com/EverydaySimpleDev/Four-Swords-Adventures-Randomizer) (eigene CLI aus dessen Code) | MIT | 6f26d88 | `tools/fsa/LICENSE-FSARandomizer.txt` |
| [Twilight Princess Randomizer-Web-Generator](https://github.com/zsrtp/Randomizer-Web-Generator) | MIT | 2025e1f | `tools/tp/LICENSE-TPRandomizer.txt` |
| [Cult-of-GBA BIOS](https://github.com/Cult-of-GBA/BIOS) (freies Ersatz-BIOS für den Game Boy Advance, kein Nintendo-Code) | MIT | 61158c3 | `tools/bios/LICENSE-Cult-of-GBA-BIOS.txt` |
| [7zip-bin](https://github.com/develar/7zip-bin) | MIT | npm | über npm |
| [Electron](https://github.com/electron/electron) | MIT | npm | in der gebauten App (`LICENSE.electron.txt`) |

## Werden beim Benutzer aus ihren offiziellen Quellen heruntergeladen (nicht im Repository)

Emulatoren: [Mesen2](https://github.com/SourMesen/Mesen2), [mGBA](https://github.com/mgba-emu/mgba), [Dolphin](https://dolphin-emu.org), [melonDS](https://github.com/melonDS-emu/melonDS), [Cemu](https://github.com/cemu-project/Cemu), [Azahar](https://github.com/azahar-emu/azahar), [Ship of Harkinian](https://github.com/HarbourMasters/Shipwright), [2 Ship 2 Harkinian](https://github.com/HarbourMasters/2ship2harkinian).

Randomizer: [ZORA](https://github.com/tetraly/zora), [Z2Randomizer](https://github.com/Ellendar/Z2Randomizer), [ALttP Door Randomizer](https://github.com/aerinon/ALttPDoorRandomizer), [LADXR](https://github.com/daid/LADXR), [Minish Cap Randomizer](https://github.com/minishmaker/randomizer), [wwrando](https://github.com/LagoLunatic/wwrando), [ssrando](https://github.com/ssrando/ssrando), [disc-riider-py](https://pypi.org/project/disc-riider-py/) (entpackt und baut die ISO für ssrando), [z17-randomizer](https://github.com/rickfay/z17-randomizer), Oracles Randomizer., [OoT3D Randomizer](https://github.com/gamestabled/OoT3D_Randomizer), [MM3D Randomizer](https://github.com/Z3DR/MM3D_Randomizer), [TWWHD Randomizer](https://github.com/SuperDude88/TWWHD-Randomizer)

Randomizer-Rennen: `tools/race/memwatch.exe` ist eigener Code (Quelle in `tools/race/quelle`). Die Speicher-Adressen für die Ziel-Erkennung stammen aus den öffentlichen Clients von [Archipelago](https://github.com/ArchipelagoMW/Archipelago) und MultiworldGG, aus dem [OoT3D Randomizer](https://github.com/gamestabled/OoT3D_Randomizer) und dem [Z2Randomizer](https://github.com/Ellendar/Z2Randomizer). Es wird kein Code daraus übernommen.

Four Swords (GBA) online läuft über die Web-App [mgba-splitscreen](https://github.com/spuds0588/mgba-splitscreen).

Fan-Übersetzung von Tingle’s Balloon Trip of Love: Der Patch stammt von [Team Tingle](https://tingletranslation.blogspot.com/). Er ist nicht enthalten, der Launcher wendet nur die Patch-Datei des Benutzers auf dessen eigene Spieldatei an (`src/vcdiff.js` ist eigener Code nach RFC 3284).

Mitgeliefert (tools/soh-koop.7z): Ship of Harkinian 9.3.3 mit eigenen Koop-Änderungen, gebaut aus [HarbourMasters/Shipwright](https://github.com/HarbourMasters/Shipwright/tree/9.3.3), Stand f78e25d. Der Launcher benutzt es für den Koop und für Ocarina of Time mit Majora-Masken. Unsere Änderungen liegen in tools/koop-soh (Abgleich beweglicher Objekte und der Haltung zwischen Mitspielern, Tunic-Farbe, Masken aus Majora’s Mask, die jeder aus der eigenen Spieldatei mitbringt, Loslassen von Tasten beim Fensterwechsel). Das Projekt legt dem Quellcode keine Lizenzdatei bei. Bauanleitung: .github/workflows/koop-soh.yml. Enthält keine Spieldaten von Nintendo.

Mitgeliefert (tools/2ship-koop.7z): 2 Ship 2 Harkinian mit Koop „Anchor“, von uns unverändert gebaut aus [garrettjoecox/2ship2harkinian](https://github.com/garrettjoecox/2ship2harkinian/tree/anchor), Stand bc54b04 (CC0 1.0). Bauanleitung: .github/workflows/koop-2ship.yml. Enthält keine Spieldaten von Nintendo.

### Mods

Werden nur bei Bedarf von der offiziellen Seite geladen und liegen dem Launcher nicht bei: [Dusklight](https://github.com/TwilitRealm/dusklight) (CC0 1.0), [UKMM](https://github.com/NiceneNerd/UKMM) (GPL-3.0). Mods selbst liefert der Launcher nicht mit.

### Archipelago und PopTracker

Der Launcher lädt diese Programme erst, wenn der Benutzer auf der Spielseite auf „Alles einrichten“ klickt. Nichts davon ist im Repository oder in der App enthalten.

- Programme: [Archipelago](https://github.com/ArchipelagoMW/Archipelago) (MIT, einzelne Teile mit eigenen Lizenzen), [PopTracker](https://github.com/black-sliver/PopTracker) (GPL-3.0), [BizHawk](https://github.com/TASEmulators/BizHawk) (MIT, einzelne Kerne mit eigenen Lizenzen), [Zelda64Recomp](https://github.com/Zelda64Recomp/Zelda64Recomp) (GPL-3.0), [MMRecompRando](https://github.com/RecompRando/MMRecompRando) (GPL-3.0), [Wind Waker AP Randomizer](https://github.com/tanjo3/wwrando) (MIT), [FSA AP Patcher](https://github.com/Drogebot/ZeldaFSA-APPatcher) (MIT), Ship of Harkinian in der Archipelago-Version über [Archipelago-SoH](https://github.com/HarbourMasters/Archipelago-SoH).
- Spielwelten: [Ship of Harkinian](https://github.com/HarbourMasters/Archipelago-SoH), [The Minish Cap](https://github.com/eternalcode0/TMC-APWorld), [Oracle of Seasons](https://github.com/Ishigh1/Oracle-of-Seasons-apworld), [Oracle of Ages](https://github.com/josephanimate2021/ArchipelagoOoA), [Twilight Princess](https://github.com/WritingHusky/Twilight_Princess_apworld), [Four Swords Adventures](https://github.com/Drogebot/Archipelago-zfsa), [Phantom Hourglass](https://github.com/carrotinator/Archipelago), [Spirit Tracks](https://github.com/DayKat/spirit-tracks) (alle MIT), [Majora’s Mask](https://github.com/RecompRando/MMRecompRando), [A Link Between Worlds](https://github.com/randomsalience/albw-archipelago) (beide GPL-3.0), [Skyward Sword](https://github.com/Battlecats59/SS_APWorld) (Quellcode öffentlich, aber ohne Lizenzangabe).
- Tracker-Pakete: Die Projektseite steht in `src/ap-defs.js` und auf jeder Spielseite. Fast alle stehen unter MIT, die Pakete für A Link Between Worlds und Twilight Princess unter GPL-3.0. Das [Paket für Skyward Sword](https://github.com/taarna23/SkywardSword_Germ) hat keine Lizenzangabe und wird deshalb nur beim Benutzer geladen, nie weitergegeben.
- Die ISO für Twilight Princess entsteht auf der [Webseite des Projekts](https://ap.tprandomizer.com).

`src/ap.js` und `src/zip.js` sind eigener Code. Spieldateien lädt der Launcher nie.

### Item-Tracker für die normalen Spiele

Benutzt dasselbe [PopTracker](https://github.com/black-sliver/PopTracker) (GPL-3.0), geladen erst beim Einschalten. Das Tracker-Paket mit Listen, Symbolen und Lua-Ablauf ist eigener Code, ohne Bilder aus den Spielen. Welche Speicherstelle welches Item enthält, steht in den Projekten, die `src/trackerread.js` nennt; Code daraus ist nicht übernommen.
