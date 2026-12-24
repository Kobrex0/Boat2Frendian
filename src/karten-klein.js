// Kleine Sammelsachen auf den Karten, für die es kein PopTracker-Paket gibt (karten-eigen.js). Fundorte nach dem Zelda Wiki, eigene kurze Texte.
// Je Spiel: [Name des Pins, x, y, [[Item, Text, Bedingung], …], Name auf der Karte?]. x/y auf dem Kartenbild (WIKI in karten-eigen.js), Bedingung wie in tracker-defs.js.
// Namen und Texte nicht ändern: Der gespeicherte Stand hängt daran.
"use strict";
const mal = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const karten = (nrn, r) => nrn.map(n => ["tmaps", "Schatzkarte Nr. " + n, r]);
const hasen = (gebiet, r) => mal(10, i => ["rabbits", gebiet + " " + i, r]);
const K = "Stein der Kraft: ", W = "Stein der Weisheit: ", M = "Stein des Mutes: ";

const KLEIN = {
  "Phantom Hourglass": [
    ["Merkay: Sammelsachen", 300, 460, [["gemp", K + "Laden, 500 Rubine", "sword"], ["gemp", K + "Oshus nach dem Tempel des Windes", "spirit2"], ["gemp", K + "Höhle beim Tempel des Meereskönigs", "bombs"], ["gemw", W + "Insel im Nordosten, östlich von Freedle", "bombs,bow"], ["gemc", M + "versteckte Höhle im Norden", "bow,bombs"], ...karten([9, 10, 12], "arm")]],
    ["Tempel des Meereskönigs: Sammelsachen", 450, 500, [["gemc", M + "U1, Seil über dem Abgrund", "hourglass,bow,grapple"], ["gemw", W + "U2, Kristallschalter im Nordwesten", "hourglass,bombchu"], ["gemp", K + "U3, Augenschalter im Nordosten", "hourglass,bow"], ["gemp", K + "U4, drei Phantomaugen besiegen", "hourglass"], ["gemp", K + "U7, Kristallschalter im Nordosten", "hourglass,grapple"], ["gemc", M + "U8, Dreieck auf den Sockel im Norden", "hourglass,bombs"], ["gemw", W + "U9, vier Pyromagi besiegen", "hourglass"], ...karten([11, 23, 30, 31], "hourglass,arm")]],
    ["Kanoneninsel: Sammelsachen", 80, 570, [["gemp", K + "Truhe in der Höhle mit dem Bombengarten", "chart1"], ...karten([1], "arm")]],
    ["Insel des Feuers: Sammelsachen", 475, 665, [["gemp", K + "Astrid nach dem Feuertempel", "spirit1"], ["gemw", W + "Astrid nach dem Tempel des Windes", "spirit2"], ["gemc", M + "kleine Insel im Nordwesten", "grapple"], ...karten([3, 4], "arm")]],
    ["Insel Molida: Sammelsachen", 283, 612, [["gemp", K + "hoher Vorsprung in der Höhle", "grapple"], ["gemw", W + "graben am Eingang zum Wald im Norden", "shovel,sunkey"], ["gemc", M + "kleine Insel westlich vom Tempel des Mutes", "grapple"], ...karten([2, 13, 20], "arm")]],
    ["Tempel des Mutes: Sammelsachen", 378, 612, [["gemp", K + "EG, Ecke im Nordwesten", "sunkey,bombs"], ["gemp", K + "1. Stock, zwei Augenschalter im Süden", "bow"], ["gemw", W + "U1, Pfeilziel im Nordosten", "bow"], ["gemc", M + "2. Stock, versteckter Raum im Norden", "bow,bombs"]]],
    ["Geisterinsel", 125, 710, [["gemc", M + "Truhe östlich vom Steg", "chart1"], ["gemp", K + "Osten der Insel", "grapple"]], 1],
    ["Insel der Winde: Sammelsachen", 345, 215, [["gemp", K + "Plattform am Westrand", "chart2"], ["gemw", W + "Truhe in der Miniblin-Grube", "chart2"], ["gemc", M + "verstecktes Studierzimmer", "chart2"], ["gemp", K + "Tempel des Windes, U2, Westen beim Sandwurm", "bombs"], ["gemc", M + "Tempel des Windes, U1, über die Windgeysire", "bombs"], ...karten([7, 8], "chart2,arm")]],
    ["Insel von Zauz: Sammelsachen", 205, 25, [["gemw", W + "mit einem Huhn zur Truhe östlich der Hütte", "chart2"], ...karten([5], "chart2,arm")]],
    ["Bannan-Insel", 370, 70, [["gemw", W + "Jolenes Brief an Joanne geben", "chart2,spirit3"], ["gemp", K + "kleine Insel östlich vom Steg", "chart2,grapple"], ["gemc", M + "kleine Insel im Norden, bei Salvatore", "chart2,grapple"], ...karten([21, 22], "chart2,arm")], 1],
    ["Frosch-Insel: Sammelsachen", 453, 160, [["gemc", M + "Vorsprung in der mittleren Höhle", "chart2,grapple"], ...karten([6], "chart2,arm")]],
    ["Goronen-Insel: Sammelsachen", 735, 612, [["gemp", K + "Truhe im nördlichen Labyrinth", "chart3,bombs"], ["gemw", W + "alle Fragen von Biggoron beantworten", "chart3"], ["gemc", M + "Dach im Südwesten", "chart3,grapple"], ...karten([14, 15, 16], "chart3,arm")]],
    ["Harrow-Insel", 690, 473, karten([18, 19, 24, 25], "chart3,metal2,arm"), 1],
    ["Eisinsel: Sammelsachen", 975, 455, [["gemp", K + "hoher Vorsprung im großen Eisfeld", "chart3,grapple"], ["gemw", W + "Plattform im Südwesten", "chart3,grapple"], ["gemw", W + "Eistempel, 2. Stock, Westen", "chart3,bombs"], ["gemw", W + "Eistempel, U1, verschlossener Raum im Nordosten", "chart3,grapple"], ...karten([17], "chart3,arm")]],
    ["Dee-Ess-Insel", 840, 712, [["gemc", M + "graben, unten links auf dem unteren Bildschirm", "chart3,shovel"], ["gemc", M + "zwei Hinox auf dem oberen Bildschirm besiegen", "chart3"]], 1],
    ["Labyrinth-Insel", 757, 50, [["gemw", W + "Labyrinth in der leichten Stufe schaffen", "chart4"], ["gemw", W + "hinter einer Bombenwand in der Mitte", "chart4,bombs"], ...karten([27], "chart4,arm")], 1],
    ["Toteninsel: Sammelsachen", 943, 80, [["gemp", K + "versteckte Höhle, Bombenwand", "chart4,shovel,bombs"], ["gemc", M + "hinten im Raum voller Rubinräuber", "chart4,bombs"], ...karten([28, 29], "chart4,arm")]],
    ["Ruineninsel: Sammelsachen", 660, 150, [["gemp", K + "Wasser ablassen, nordöstlich vom Labyrinth", "chart4,kingkey"], ["gemw", W + "Wasser ablassen, Höhle südöstlich von Bremeurs Tempel", "chart4,kingkey"], ["gemw", W + "Felsen über die Brücke nördlich von Max’ Tempel schieben", "chart4,kingkey"], ["gemc", M + "Wasser ablassen, vor Doylans Tempel", "chart4,kingkey"], ["gemc", M + "Tempel von Mutoh, U2, Südwesten", "chart4,hammer"]]],
    ["Briefkasten", 500, 440, [["gemp", K + "Brief von König Mutoh nach seinem Tempel", "metal3"], ["gemw", W + "Brief von Salvatore nach dem Kanonenspiel", "spirit2,bombs"], ["gemw", W + "Brief von Aroo nach dem Eistempel", "metal2"], ["gemc", M + "Brief von Gongoron nach dem Goronen-Tempel", "metal1"]], 1],
    ["Schiffe", 590, 385, [["gemw", W + "Beedles Laden, 500 Rubine", "chart1"], ["gemc", M + "Maskenschiff, 500 Rubine", "chart1"], ["gemc", M + "Linebeck nach den Piraten im Südosten", "chart3"], ...karten([26], "chart4,arm")], 1],
  ],
  "Spirit Tracks": [
    ["Hasen im Waldgebiet", 120, 640, hasen("Grashase", "net"), 1], ["Hasen im Schneegebiet", 250, 110, hasen("Schneehase", "net,rail2"), 1], ["Hasen im Meeresgebiet", 830, 650, hasen("Meereshase", "net,rail3"), 1],
    ["Hasen im Feuergebiet", 690, 75, hasen("Berghase", "net,rail4"), 1], ["Hasen im Sandgebiet", 760, 480, hasen("Wüstenhase", "net,rail5"), 1],
    ["Aboda: Sammelsachen", 180, 660, [["stamps", "Stempel: westlich von Alfonzos Haus", ""], ["gems", "Kraftstein: Ferrus vom Schneetempel nach Aboda fahren", "r4"], ["gems", "Kraftstein: 10 Hühner aus Hyrule-Stadt für Harry", "freight"]]],
    ["Hyrule-Stadt: Sammelsachen", 425, 400, [["stamps", "Stempel: Mauer im Nordwesten, Steine an der Treppe sprengen", "bombs"], ["gems", "Kraftstein: 10 Fische aus Papuchia für Lucia", "freight"], ["gems", "Kraftstein: Goronen-Kind nach Hyrule-Stadt fahren", "r4"]]],
    ["Waldhausen", 332, 580, [["stamps", "Stempel: Nordosten des Dorfs", "rail1"], ["gems", "Kraftstein: 5 Goronen-Eisen für Mash", "freight"], ["gems", "Kraftstein: 15 Holz und Kenzo zur kaputten Brücke im Handelsposten", "freight"]], 1],
    ["Wald-Heiligtum", 188, 592, [["stamps", "Stempel: über die Brücke, auf dem Weg zu Gage", "rail1"]], 1],
    ["Waldtempel: Sammelsachen", 240, 385, [["stamps", "Stempel: im Giftnebel des ersten Raums", "whirl"]]],
    ["Hasen-Rettung: Sammelsachen", 145, 475, [["gems", "Kraftstein: Mona zur Hasen-Rettung fahren", "r3"]]],
    ["Beedles Luftladen: Sammelsachen", 490, 120, [["gems", "Kraftstein: Joe zu Beedles Luftladen fahren", "r3"]]],
    ["Handelsposten", 405, 655, [["stamps", "Stempel: ganz im Norden der Raubschleim-Höhle", "bombs"], ["gems", "Kraftstein: 5 Dunkelerz für Linebeck III.", "r5,freight"]], 1],
    ["Anouki-Dorf", 125, 270, [["stamps", "Stempel: im Osten hinter Bäumen", "rail2"], ["gems", "Kraftstein: Gorone ins Anouki-Dorf fahren", "r4"]], 1],
    ["Schnee-Heiligtum: Sammelsachen", 120, 180, [["stamps", "Stempel: auf dem Weg zu Steem", "rail2"], ["gems", "Kraftstein: Vase aus Papuchia für Steem", "freight"]]],
    ["Quellstation", 345, 185, [["stamps", "Stempel: Wasser mit dem Bumerang einfrieren", "boomerang"], ["gems", "Kraftstein: Noko zur Quellstation fahren", "rail2"]], 1],
    ["Schneetempel: Sammelsachen", 175, 60, [["stamps", "Stempel: U1 im Nordosten, Eisbrücke mit dem Bumerang", "boomerang"]]],
    ["Papuchia", 620, 700, [["stamps", "Stempel: südwestliche Insel, Lied der Vögel", "whip"], ["gems", "Kraftstein: Dovok aus Waldhausen nach Papuchia fahren", "r3"], ["gems", "Kraftstein: 10 Eisblöcke für Niboshi", "r4,freight"], ["gems", "Kraftstein: Wadatsumi aus dem Piratenversteck holen", "r4,freight"]], 1],
    ["Meeres-Heiligtum", 740, 690, [["stamps", "Stempel: Lied der Vögel vor Carbens Höhle", "whip"], ["gems", "Kraftstein: Carben zum Heiligtum fahren", "rail3"]], 1],
    ["Meerestempel: Sammelsachen", 885, 540, [["stamps", "Stempel: 1. Stock, versteckter Raum hinter der Schlucht", "bombs,whip"], ["gems", "Kraftstein: Ferrus vom Feuertempel zum Meerestempel fahren", "r5"]]],
    ["Piratenversteck: Sammelsachen", 610, 520, [["stamps", "Stempel: Lied der Vögel am Eingang", "whip"]]],
    ["Goronen-Dorf: Sammelsachen", 785, 165, [["stamps", "Stempel: Westhälfte, ganz im Nordwesten", "rail4,whip"], ["gems", "Kraftstein: Kofu ins Goronen-Dorf fahren", "r4"], ["gems", "Kraftstein: 10 Eisblöcke für das Goronen-Dorf", "freight"]]],
    ["Feuer-Heiligtum", 632, 222, [["stamps", "Stempel: alle Fackeln bei den Feuer-Babas anzünden", "rail4,boomerang"]], 1],
    ["Feuertempel: Sammelsachen", 880, 85, [["stamps", "Stempel: U1, Loren in der richtigen Reihenfolge", "bow"]]],
    ["Sand-Heiligtum", 680, 448, [["stamps", "Stempel: mit einem Huhn zur größeren Insel im Süden", "sandwand,freight"], ["gems", "Kraftstein: 5 Hühner für Rael", "sandwand,freight"]], 1],
    ["Sandtempel: Sammelsachen", 925, 405, [["stamps", "Stempel: Norden von U1", "sandwand"]]],
    ["Turm der Geister: Sammelsachen", 560, 300, [["stamps", "Stempel: ganz oben, nach dem Sandtempel", "r5"]]],
  ],
  // Je Level drei Herausforderungen; frei, sobald das Level geschafft ist
  "Tri Force Heroes": [["Wald", 535, 515], ["Fluss", 875, 485], ["Vulkan", 385, 235], ["Eis", 845, 205], ["Festung", 1015, 335], ["Dünen", 225, 375], ["Ruinen", 245, 205], ["Himmel", 535, 115]].map(([n, x, y], i) =>
    [n + ": Herausforderungen", x, y, [].concat(...mal(4, l => mal(3, h => ["challenge", "Level " + (i + 1) + "-" + l + ", Herausforderung " + h, "w" + (i + 1) + (l > 1 ? ":" + l : "")])))]),
};
module.exports = KLEIN;
