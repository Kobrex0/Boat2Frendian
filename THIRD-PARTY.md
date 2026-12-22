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

Mitgeliefert (tools/2ship-koop.7z): 2 Ship 2 Harkinian mit Koop „Anchor“, von uns unverändert gebaut aus [garrettjoecox/2ship2harkinian](https://github.com/garrettjoecox/2ship2harkinian/tree/anchor), Stand bc54b04 (CC0 1.0). Bauanleitung: .github/workflows/koop-2ship.yml. Enthält keine Spieldaten von Nintendo.
