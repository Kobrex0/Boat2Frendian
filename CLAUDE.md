# Boat2Frendian – working rules

Windows launcher for Zelda games (Electron, plain JS, no framework, no bundler; `npm test` runs the test scripts from the project files).
Goal of this file: spend as few tokens as possible. Keep it short; fix a line when it becomes wrong.

## Language
- Work, think and take notes in English. Reply to Kai in German: very short, result first, no previews unless asked.
- UI texts, code comments, commit messages and release notes stay German, like the existing ones.

## Saving tokens
- Use the map below, then `grep -n "term" src/file.js | cut -c1-200`, then read only that range (`sed -n '120,180p'`).
- Never read whole: `src/index.html`, `room.js`, `main.js`, `rando.js`, `gbahook.js`, `tracker-defs.js`, `rando-defs.json` (70–170 KB each).
- Never print: `src/games.js`, `src/sch.js` (one huge line), `package-lock.json`, `src/karten/`, `tools/tp` (1800 files), `tools/fsa`. Exclude them: `git grep -n "term" -- src ':!src/karten' ':!src/*.json' ':!src/games.js' ':!src/sch.js' | cut -c1-200`.
- Limit all output (`| head -40`, `| tail -20`, `git diff --stat` first). Send long logs to a file and grep it.
- Paths contain spaces and « »: use `git ls-files -z | xargs -0`, otherwise you get thousands of error lines.
- Memory: read only the one or two notes that match the task. Don't re-read files you just edited.
- Batch independent commands in one call. No subagents, web research or screenshots unless the task needs them.
- Change only what was asked. No side refactoring, no extra documents.
- Stop when it works. Report what was not tested in one line.

## Map (src/)
| Topic | File |
| --- | --- |
| Main process, IPC, game start (`launchGame`), installs, folders | main.js |
| IPC bridge to the UI | preload.js |
| UI: library, right bar (`NAVMENU`, `buildTabs`), game page, settings, keyboard/controller navigation | renderer.js |
| Start page "Weiterspielen" (last game, quest, favourites, open rooms). Game page cards choose their tab with `dataset.tab` ("help", "set"; none = Spielen) | start-ui.js |
| All HTML and CSS; launcher styles are near `===== Launcher` and `===== Online-Räume` | index.html |
| Game list / emulator list | games.js / emulators.js |
| ROM detection / sorting / BIOS / folders | romid.js / sorter.js / bios.js / dirs.js |
| Saves per game and start mode (own folder each) / automatic backups | saves.js / sicherung.js |
| Save sync between devices through a folder (one file per device and save, counters, conflicts): logic / UI | abgleich.js / abgleich-ui.js |
| "Alles prüfen" button (game file, emulator, controller, saves, connection): checks / window | pruefen.js / pruefen-ui.js |
| Savestates with preview on the game page: list, watch, start / UI | zustand.js / zustand-ui.js |
| Error report button (text without private data, messages kept in memory only): logic / UI | bericht.js / bericht-ui.js |
| Controller UI / mappings written to emulators | pads.js / padcfg.js |
| Online rooms: host, guest, races, room UI | room.js |
| Own name and profile picture (Einstellungen → Profil, `__profil`, profil.json; others get a hash first, then ask for the picture) | profil-ui.js |
| Friends: connection, keys, requests, stats window, `ZLFreunde` for other parts / page "Freunde" with chat, seed sharing, friends in the right bar (`__fchat`) | freunde-ui.js / freunde-seite.js |
| Room connection (MQTT) / UDP tunnel for Dolphin and Azahar / ENet | relay.js / tunnel.js / enetproxy.js |
| Tournament points (UI in room.js, `cup…`) | turnier.js |
| Watching a race: picture player → spectator / which window (main) | zuschauen.js / zuschaubild.js |
| Seed of the day: logic / tab, start page row, leaderboard (`ZLRelay.brett`) | tagesseed.js / tages-ui.js |
| Room reset, online saves | roomsaves.js |
| Four Swords GBA window | gbahook.js |
| Randomizer logic / UI (own presets, share code) / options / ready-made presets | rando.js / rando-ui.js / rando-defs.json / rando-presets.js |
| Race goal / progress / SoH and 2S2H / ranking window | racewatch.js / raceprogress.js / shiprace.js / ranking.html |
| SoH and 2S2H first start / co-op | ship.js / coop.js |
| Majora masks: co-op / their sounds / normal OoT / switch | mmmasken.js / mmtoene.js / ootmasken.js / masks-ui.js |
| OoT/MM old or new controls (C buttons / free look): logic / UI | steuerung.js / steuerung-ui.js |
| Console mode (game inside the launcher window, Home button, close/resume): logic / UI / Windows helper | konsole.js / konsole-ui.js / tools/konsole (C source in quelle/) |
| Quick menu in the game (Home button: savestate keys, screenshot, map, quest helper, volume): UI and map viewer / logic / map data | schnell-ui.js / konsole.js / tracker.js (`karteZeigen`) |
| Mods logic / UI | mods.js / mods-ui.js |
| Graphics level per game ("Original", "Schön", "Schwacher PC") / HD texture packs / UI for both | grafik.js (Cemu packs in tools/cemu-grafik) / texturen.js / grafik-ui.js |
| Patches: fan translations / ROM hacks / xdelta | patcher.js / rompatch.js / vcdiff.js |
| Archipelago logic / games / UI | ap.js / ap-defs.js / ap-ui.js |
| Multiworld for one player (several games mixed, local server): logic / UI | multi.js / multi-ui.js |
| Item tracker: build pack / items / read saves+Mesen / read running game (Windows helper tools/mitlesen) / player position on the map / icons / UI / pack script | tracker.js / tracker-defs.js / trackerread.js / trackerlive.js / trackerlage.js / tracker-icons.js / tracker-ui.js / tracker-pack.lua |
| Quest helper (staged hints, hidden until revealed; Bombers' Notebook in mm-notiz.txt): logic and detection / card and window / texts per game (`npm test questtexte` checks them) | quests.js / quests-ui.js / quests/*.txt |
| Language of the UI (de, en, fr, es, it; `cfg.sprache`): code keeps German texts, translated when shown / dictionary `Deutsch\|English\|Français\|Español\|Italiano` (never print) | sprache.js / sprachen/texte.txt |
| Names of places and items in the game's language (tracker, randomizer, Multiworld), language detection / data: own lists, Zelda Wiki (built by tools/namen/bauen.js) | namen.js / namen/items.txt, orte.txt, wiki.json (never print) |
| Tracker maps / own maps / their small collectibles / data | karten.js / karten-eigen.js / karten-klein.js / karten/ (generated by tools/karten) |
| Game manuals (PDF from Nintendo): list, download / card and page viewer / pdf.js files (never print) | anleitungen.js / anleitung-ui.js / pdf/ |
| Hyrule-Chronik (timeline page: playtime, finished, own achievements, screenshots with Ctrl+Shift+F, year review): logic / page | chronik.js / chronik-ui.js |
| Launcher update (header button, download, swap by PowerShell, rollback) / UI | update.js / update-ui.js |
| First start on a new device (data folder `cfg.root`, desktop shortcut): logic / window | erststart.js / erststart.html |
| Sources page | quellen.js |

Outside src/: `tools/koop-soh` = patches for the own OoT co-op program (built by `koop-soh.yml`), `tools/*.7z` = finished co-op builds, `randomizer-cli/` = sources of the bundled randomizers, `release-notes/` = one file per version.

## Pitfalls
- A changed version in `package.json` on main builds a public release. Never touch it without Kai's go.
- Never commit ROMs, covers, BIOS files or private data (names of folders on the PC, e-mail).
- A new IPC call needs both `ipcMain.handle` in main.js and an entry in preload.js.
- New or changed German UI texts need a line in `src/sprachen/texte.txt` (`{}` = inserted parts, same order in all languages); text drawn on a canvas or spoken needs `ZLSprache.t()`. Elements with user content (chat): `translate="no"`. `npm test sprache` finds gaps.
- Every new download, template or library gets a line in `src/quellen.js`.
- Game buttons in `buildTabs` must keep the class `tab sub`.
- `gh api` only (no `gh pr`); use the repo name `Kobrex0/Zelda-Launcher`.
- Changes under `tools/koop-soh` start a long GitHub build: bundle them into one push.

## Checking
1. Always: `node --check src/<file>.js` for each changed file.
2. Then only the area that fits: `npm test <area>` (grund, mods, archipelago, randomizer, online, tracker); a single script: `npm test z1`. Prints one line when all pass, otherwise only the failures (logs in `/tmp/zltest/`). Sets itself up.
3. `npm test` (all, about 5 minutes) only before a release.
4. After a failure repeat only the failed test. The test scripts live in `/mnt/project-files/zelda-launcher/tests-*`, the run list in `tests-grund/alles-liste.txt` (add new tests there).

## Finishing
- Commit and push the branch, then add it under "Queued" in `zelda-launcher-release-status.md`. No release without Kai's go.
- Put lasting findings into the matching memory note in one or two lines, not into this file.
