'use strict';
// Fundorte kleiner Sammelsachen, die in keinem Paket stehen, von Hand auf dessen Karten gesetzt.
// Je Karten-Schlüssel: [Name, Karte im Paket, x, y, Item, Regel wie in hand.js, [Namen der einzelnen Stücke] (sonst eines), Anzahl je Stück]
// Namen nicht ändern: Der Stand des Trackers hängt daran.
const tier = 'bracelet,flippers/bracelet,hookshot'; // Link’s Awakening: bis zum Tierdorf und zur Wüste
module.exports = {
  // Ein Bildschirm ist auf der Karte 161 × 129 Pixel groß. Lage aus der LADX-Disassembly (Räume), Muscheln und Herzteile ohne Pin im Paket
  ladx: [
    ['Muschel: Prärie, nahe Schloss Kanalet', 'overworld', 748, 959, 'shell', 'bracelet,shovel'],
    ['Muschel: vergraben in der Ukuku-Prärie', 'overworld', 1344, 1378, 'shell', 'bracelet,shovel'],
    ['Muschel: unter einem Stein in der Prärie', 'overworld', 1521, 1475, 'shell', 'bracelet'],
    ['Muschel: Yarna-Wüste', 'overworld', 2503, 2007, 'shell', tier],
    ['Muschel: Höhle beim Schloss Kanalet', 'overworld', 1328, 1015, 'shell', 'bracelet,feather,boots'],
    ['Muschel: Höhle unter Richards Haus', 'overworld', 1038, 1757, 'shell', 'bracelet,leaves:5'],
    ['Muschel: Höhle nahe dem Tierdorf', 'overworld', 2326, 1402, 'shell', tier],
    ['Muschel-Villa: Geschenke', 'overworld', 1698, 1096, 'shell', 'bracelet,shell:5', ['mit 5 Muscheln', 'mit 10 Muscheln']],
    ['Herzteil: Goponga-Sumpf', 'overworld', 716, 588, 'hp', 'hookshot/boomerang'],
    ['Herzteil: Höhle am Friedhof', 'overworld', 1070, 983, 'hp', 'bracelet,bombs,feather,hookshot/bracelet,bombs,feather,boots'],
    ['Herzteil: Höhle über dem Tierdorf', 'overworld', 2173, 1588, 'hp', 'bracelet,flippers,bombs,feather,hookshot/bracelet,bombs,feather,hookshot'],
    ['Herzteil: Höhle in der Wüste', 'overworld', 2503, 1564, 'hp', 'bracelet,flippers,bombs/bracelet,hookshot,bombs'],
    ['Herzteil: Graben von Schloss Kanalet', 'overworld', 1368, 967, 'hp', 'bracelet,flippers'],
  ],
  // Die Eulenstatuen zeigt das Paket nicht; Lage nach den Nachbarn auf der Karte
  mm: [
    ['Eulenstatue: Unruhstadt', 'clock_town', 640, 610, 'owls', '', undefined, 1, 'o4'],
    ['Eulenstatue: Milchstraße', 'overworld', 800, 690, 'owls', '', undefined, 1, 'o5'],
    ['Eulenstatue: Sümpfe des Vergessens', 'overworld', 1000, 735, 'owls', '', undefined, 1, 'o7'],
    ['Eulenstatue: Dämmerwald', 'overworld', 1040, 805, 'owls', 'deku,healing', undefined, 1, 'o6'],
    ['Eulenstatue: Bergdorf', 'overworld', 975, 312, 'owls', 'bow', undefined, 1, 'o3'],
    ['Eulenstatue: Pic Hibernia', 'overworld', 945, 195, 'owls', 'bow,goron,healing,magic', undefined, 1, 'o2'],
    ['Eulenstatue: Schädelbucht', 'overworld', 520, 575, 'owls', 'epona', undefined, 1, 'o0'],
    ['Eulenstatue: Zora-Kap', 'overworld', 535, 735, 'owls', 'epona', undefined, 1, 'o1'],
    ['Eulenstatue: Ikana Canyon', 'overworld', 1455, 520, 'owls', 'epona,hookshot,icearrow,bow,magic,garo/epona,hookshot,icearrow,bow,magic,gibdo', undefined, 1, 'o8'],
    ['Eulenstatue: Felsenturm', 'overworld', 1620, 550, 'owls', 'epona,hookshot,icearrow,bow,magic,garo,elegy,goron,zora,healing/epona,hookshot,icearrow,bow,magic,gibdo,elegy,goron,zora,healing', undefined, 1, 'o9'],
  ],
};
