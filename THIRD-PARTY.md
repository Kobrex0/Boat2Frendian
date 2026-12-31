# Fremde Projekte

## Im Repository bzw. in der App mitgeliefert

| Projekt | Lizenz | Stand | Lizenztext |
|---|---|---|---|
| [Four Swords Adventures Randomizer](https://github.com/EverydaySimpleDev/Four-Swords-Adventures-Randomizer) (eigene CLI aus dessen Code) | MIT | 6f26d88 | `tools/fsa/LICENSE-FSARandomizer.txt` |
| [Twilight Princess Randomizer-Web-Generator](https://github.com/zsrtp/Randomizer-Web-Generator) | MIT | 2025e1f | `tools/tp/LICENSE-TPRandomizer.txt` |
| [Cult-of-GBA BIOS](https://github.com/Cult-of-GBA/BIOS) (freies Ersatz-BIOS für den Game Boy Advance, kein Nintendo-Code) | MIT | 61158c3 | `tools/bios/LICENSE-Cult-of-GBA-BIOS.txt` |
| [7zip-bin](https://github.com/develar/7zip-bin) | MIT | npm | über npm |
| [pdf.js](https://github.com/mozilla/pdf.js) (zeigt die Spielanleitungen an) | Apache-2.0 | 6.5.438 | `src/pdf/LICENSE`, Zusatzmodule in `src/pdf/wasm/` |
| [Electron](https://github.com/electron/electron) | MIT | npm | in der gebauten App (`LICENSE.electron.txt`) |

## Werden beim Benutzer aus ihren offiziellen Quellen heruntergeladen (nicht im Repository)

Emulatoren: [Mesen2](https://github.com/SourMesen/Mesen2), [mGBA](https://github.com/mgba-emu/mgba), [Dolphin](https://dolphin-emu.org), [melonDS](https://github.com/melonDS-emu/melonDS), [Cemu](https://github.com/cemu-project/Cemu), [Azahar](https://github.com/azahar-emu/azahar), [Ship of Harkinian](https://github.com/HarbourMasters/Shipwright), [2 Ship 2 Harkinian](https://github.com/HarbourMasters/2ship2harkinian).

Randomizer: [ZORA](https://github.com/tetraly/zora), [Z2Randomizer](https://github.com/Ellendar/Z2Randomizer), [ALttP Door Randomizer](https://github.com/aerinon/ALttPDoorRandomizer), [LADXR](https://github.com/daid/LADXR), [Minish Cap Randomizer](https://github.com/minishmaker/randomizer), [wwrando](https://github.com/LagoLunatic/wwrando), [ssrando](https://github.com/ssrando/ssrando), [disc-riider-py](https://pypi.org/project/disc-riider-py/) (entpackt und baut die ISO für ssrando), [z17-randomizer](https://github.com/rickfay/z17-randomizer), Oracles Randomizer., [OoT3D Randomizer](https://github.com/gamestabled/OoT3D_Randomizer), [MM3D Randomizer](https://github.com/Z3DR/MM3D_Randomizer), [TWWHD Randomizer](https://github.com/SuperDude88/TWWHD-Randomizer)

Item-Tracker: `tools/mitlesen/mitlesen.exe` ist eigener Code (Quelle in `tools/mitlesen/quelle`). Die Speicher-Adressen in `src/trackerlive.js` sind als reine Tatsachen nachgeschlagen in: Shipwright, 2ship2harkinian, zeldaret/tmc, zeldaret/ss, [SS_APWorld](https://github.com/Battlecats59/SS_APWorld), Archipelago-zfsa, albw-archipelago, OoT3D Randomizer, [spirit-tracks](https://github.com/DayKat/spirit-tracks) und [Archipelago (carrotinator)](https://github.com/carrotinator/Archipelago). Es wird kein Code daraus übernommen.

Randomizer-Rennen: `tools/race/memwatch.exe` ist eigener Code (Quelle in `tools/race/quelle`). Die Speicher-Adressen für die Ziel-Erkennung stammen aus den öffentlichen Clients von [Archipelago](https://github.com/ArchipelagoMW/Archipelago) und MultiworldGG, aus dem [OoT3D Randomizer](https://github.com/gamestabled/OoT3D_Randomizer) und dem [Z2Randomizer](https://github.com/Ellendar/Z2Randomizer). Es wird kein Code daraus übernommen.

Four Swords (GBA) online läuft über die Web-App [mgba-splitscreen](https://github.com/spuds0588/mgba-splitscreen).

Fan-Übersetzung von Tingle’s Balloon Trip of Love: Der Patch stammt von [Team Tingle](https://tingletranslation.blogspot.com/). Er ist nicht enthalten, der Launcher wendet nur die Patch-Datei des Benutzers auf dessen eigene Spieldatei an (`src/vcdiff.js` ist eigener Code nach RFC 3284).

Mitgeliefert (tools/soh-koop.7z): Ship of Harkinian 9.3.3 mit eigenen Koop-Änderungen, gebaut aus [HarbourMasters/Shipwright](https://github.com/HarbourMasters/Shipwright/tree/9.3.3), Stand f78e25d. Der Launcher benutzt es für den Koop und für Ocarina of Time mit Majora-Masken. Unsere Änderungen liegen in tools/koop-soh (Abgleich beweglicher Objekte und der Haltung zwischen Mitspielern, Tunic-Farbe, Masken aus Majora’s Mask, die jeder aus der eigenen Spieldatei mitbringt, Loslassen von Tasten beim Fensterwechsel). Das Projekt legt dem Quellcode keine Lizenzdatei bei. Bauanleitung: .github/workflows/koop-soh.yml. Enthält keine Spieldaten von Nintendo.

Mitgeliefert (tools/2ship-koop.7z): 2 Ship 2 Harkinian mit Koop „Anchor“, von uns um das Umsehen mit der Maus ergänzt (tools/koop-2ship/maus.patch) und gebaut aus [garrettjoecox/2ship2harkinian](https://github.com/garrettjoecox/2ship2harkinian/tree/anchor), Stand bc54b04 (CC0 1.0). Bauanleitung: .github/workflows/koop-2ship.yml. Enthält keine Spieldaten von Nintendo.

Mitgeliefert (tools/2ship-maus.7z): Programmdatei von [2 Ship 2 Harkinian 5.0.1](https://github.com/HarbourMasters/2ship2harkinian/tree/5.0.1) (CC0 1.0) mit derselben Ergänzung, für „Maus & Tastatur“ in Majora’s Mask. Gleiche Bauanleitung, keine Spieldaten von Nintendo.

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

Karten im Item-Tracker: Kartenbilder, Koordinaten und Ortsnamen lädt der Launcher beim Einschalten von der Projektseite, immer in einem festen Stand. Sie liegen nur auf dem PC des Benutzers. In `src/karten/` stehen je Fundort der Pfad im Paket, die nötigen Items und die Stelle im Spielstand. Diese Dateien erzeugt `tools/karten/` aus den Paketen (MIT, wenn nicht anders angegeben):

| Spiel | Projekt | Lizenz |
| --- | --- | --- |
| Ocarina of Time | [ship-of-harkinian-ap-tracker](https://github.com/Brian0255/ship-of-harkinian-ap-tracker) | MIT, © 2026 OnlySpaghettiCode |
| Majora’s Mask | [Majoras-Mask-AP-PopTracker-Pack](https://github.com/G4M3RL1F3/Majoras-Mask-AP-PopTracker-Pack) | MIT, © 2024 seto10987 |
| The Legend of Zelda | [tloz_brooty](https://github.com/Br00ty/tloz_brooty) | MIT, © 2026 Brooty Johnson |
| A Link to the Past | [alttp-ap-poptracker-pack](https://github.com/StripesOO7/alttp-ap-poptracker-pack) | MIT, © 2019 EmoSaru |
| Link’s Awakening | [LADX_AP_Poptracker](https://github.com/Ishigh1/LADX_AP_Poptracker) | MIT, © 2024 Ishigh |
| Oracle of Seasons | [Oracle-of-Seasons-AP-Poptracker-Pack](https://github.com/OmegaZeron/Oracle-of-Seasons-AP-Poptracker-Pack) | MIT, © 2024 seto10987 |
| Oracle of Ages | [ooa_brooty](https://github.com/Dranzior/ooa_brooty) | MIT, © 2026 Brooty Johnson |
| The Minish Cap | [tmcrando_maptracker_deoxis](https://github.com/deoxis9001/tmcrando_maptracker_deoxis) | MIT, © 2019 EmoSaru |
| Four Swords Adventures | [zfsa-poptracker](https://github.com/Drogebot/zfsa-poptracker) | MIT, © 2026 Drogebot |
| The Wind Waker | [ww-poptracker](https://github.com/Mysteryem/ww-poptracker) | MIT, © 2024 Ouro |
| Twilight Princess | [TPRAP_poptracker](https://github.com/Kizugaya/TPRAP_poptracker) | GPL-3.0 |
| A Link Between Worlds | [albw-ap-poptracker](https://github.com/guigui0246/albw-ap-poptracker) | GPL-3.0 |
| Skyward Sword | [SkywardSword_Germ](https://github.com/taarna23/SkywardSword_Germ) | keine Lizenzangabe |
| Breath of the Wild | [zeldadungeon/maps](https://github.com/zeldadungeon/maps) | keine Lizenzangabe |

`src/karten/tp.json` und `src/karten/albw.json` sind aus GPL-3.0-Paketen abgeleitet und stehen deshalb selbst unter der [GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html). Aus den beiden Projekten ohne Lizenzangabe sind keine Bilder und kein Code enthalten.

Symbole im Item-Tracker: Die Original-Symbole aus den Spielen (© Nintendo) lädt der Launcher beim Einschalten des Trackers vom [Zelda Wiki](https://zeldawiki.wiki) und einige aus den oben genannten Paketen. Sie liegen nur auf dem PC des Benutzers. In `src/tracker-bilder.js` stehen nur die Dateinamen. Genauso kommen die Kartenbilder für Zelda II, Four Swords, Phantom Hourglass, Spirit Tracks, Tri Force Heroes und die beiden Tingle-Spiele vom Zelda Wiki (`WIKI` in `src/karten-eigen.js`).

Namen von Orten und Items je Sprache (`src/namen/`): offizielle Namen aus den Spielen (© Nintendo), nachgeschlagen in den Namenstabellen des [Zelda Wiki](https://zeldawiki.wiki) und in den Übersetzungen von [Ship of Harkinian](https://github.com/HarbourMasters/Shipwright).

Woran man im Spielstand erkennt, dass ein Fundort erledigt ist, stammt aus den Listen von [Archipelago](https://github.com/ArchipelagoMW/Archipelago) (MIT, © 2017 LLCoolDave und weitere), [Archipelago-SoH](https://github.com/HarbourMasters/Archipelago-SoH) und [Twilight_Princess_apworld](https://github.com/WritingHusky/Twilight_Princess_apworld) (MIT, © 2024 tanjo3).

Was im normalen Spiel an einem Fundort liegt (Herzteile, Feen, Maiamais und andere Sammelsachen), ist als reine Tatsache nachgeschlagen in: wwrando, Randomizer-Web-Generator (zsrtp), ssrando, oracles-randomizer-ng (Stewmath), OoT-Randomizer, z17-randomizer, LADX-Disassembly, 2ship2harkinian und im Zelda Wiki (`tools/karten/vanilla.js`, `tools/karten/zusatz.js`, `src/karten-klein.js`). Code daraus ist nicht enthalten. Die Lage der Krog-Samen lädt der Launcher mit der Karte von zeldadungeon/maps.

Für Zelda II, Four Swords, Phantom Hourglass, Spirit Tracks, Tri Force Heroes und die beiden Tingle-Spiele zeichnet der Launcher einfache Karten selbst (`src/karten-eigen.js`).

Auflösungs-Pakete für Cemu in `tools/cemu-grafik`: aus [cemu_graphic_packs](https://github.com/cemu-project/cemu_graphic_packs) (CC0 1.0). HD-Texturen sind nicht enthalten, der Launcher lädt sie nur auf Wunsch direkt von der Seite des jeweiligen Autors.
