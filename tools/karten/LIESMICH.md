# Karten für den Item-Tracker

`bauen.js` erzeugt `src/karten/<spiel>.json`: je Fundort eines offenen PopTracker-Pakets die Items, die man dafür im normalen Spiel braucht, und welches unserer Items (`src/tracker-defs.js`) dort liegt. Bilder, Koordinaten und Ortsnamen selbst stehen dort nicht, die lädt der Launcher beim Einschalten von der Projektseite des Pakets (`src/karten.js`).

- `spiele.js`: Paket, fester Stand, Lizenz, Reihenfolge und deutsche Namen der Karten
- `lua/`: Nachbau der Lua-Schnittstelle von PopTracker. `gen.lua` probiert aus, welche Item-Kombinationen einen Fundort in der Logik des Pakets öffnen, `lua/cfg/` übersetzt die Items und stellt das Paket auf das normale Spiel
- `hand.js`: Regeln von Hand, wo das Paket nichts Brauchbares ergibt
- `inhalt.js`: was im normalen Spiel an einem Fundort liegt
- `vanilla.js`: dasselbe für kleine Sammelsachen, nachgeschlagen in den Randomizern (welche Projekte unter `QUELLEN` liegen müssen, steht oben in der Datei)
- `zusatz.js`: Sammelsachen, die in keinem Paket stehen, mit Karte und Lage von Hand
- `lage.js`: Bezugspunkte Spiel -> Kartenbild für die Position der Figur (`src/karten/lage.json`, benutzt von `src/trackerlage.js`). Aufruf: `node tools/karten/lage.js <Ordner der Kartenpakete> <Klon von HarbourMasters/Shipwright> <Klon von zeldaret/tmc>`
- `merker.js`: woran man im Spielstand erkennt, dass ein Fundort erledigt ist (`merker` in den JSON-Dateien). Braucht zusätzlich Klone von ArchipelagoMW/Archipelago (`z_Archipelago`), HarbourMasters/Archipelago-SoH (`z_AP-SoH`) und WritingHusky/Twilight_Princess_apworld (`z_Twilight_Princess_apworld`), dazu Klone von Battlecats59/SS_APWorld, randomsalience/albw-archipelago und Drogebot/Archipelago-zfsa, aus denen nur Text gelesen wird

Neu bauen (Lua 5.4, die Pakete als Klone `<Besitzer>_<Projekt>` auf dem Stand aus `spiele.js`):

    export PACKS=/pfad/zu/den/klonen OUT=/pfad/ergebnisse QUELLEN=/pfad/zu/den/randomizern
    lua lua/maps.lua <spiel> > $OUT/<spiel>.maps        # Ocarina of Time: maps.lua soh > oot.maps
    lua lua/gen.lua <spiel> && lua lua/gen.lua <spiel> pins
    sed -i 's/vulkan_/bombs/g' $OUT/oos.txt; sed -i -E 's/tri:8/t1,t2,t3,t4,t5,t6,t7,t8/g' $OUT/tloz.txt
    node bauen.js $PACKS $OUT [spiel …]        # MEHR=1 zeigt, was offen blieb

Four Swords Adventures nicht neu bauen, ohne zu vergleichen: Das Ergebnis verliert zurzeit 28 Fundorte. Spiele ohne Paket stehen in `src/karten-eigen.js`, ihre Sammelsachen in `src/karten-klein.js`.
