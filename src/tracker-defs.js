// Item-Listen für den Item-Tracker der normalen Spiele (PopTracker-Paket baut src/tracker.js).
// Aufbau je Zeile:  Kürzel|Name;Name Stufe 2;…|Bild.Farbe|braucht;braucht für Stufe 2;…|Fundort;Fundort Stufe 2;…|xAnzahl
//   braucht: „,“ = und, „/“ = oder (bindet schwächer), „kürzel:3“ = mindestens 3 Stück oder Stufe 3
//   mehrere Namen = Stufen eines Items; xAnzahl = Zähler (Herzteile, Skulltulas …)
//   Kürzel nie umbenennen: PopTracker speichert den Stand darunter, und src/trackerread.js füllt sie automatisch.
// „@@ Titel“ beginnt ein Spiel, „@@ Titel = Anderes Spiel“ übernimmt dessen Liste, darin „~ zeile“ ersetzt, „~ + zeile“ ergänzt, „- kürzel“ streicht.
// „# Name“ beginnt eine Gruppe. „win“ ist immer das Ende des Spiels.
(function (root) {
  "use strict";
  const LISTE = `
@@ Ocarina of Time
# Ausrüstung
ksword|Kokiri-Schwert|sword.green||Kokiri-Dorf: durch das Kriechloch auf dem Hügel
dekushield|Deku-Schild|shield.brown||Laden in Kokiri, 40 Rubine
hyliashield|Hylia-Schild|shield.blue|emerald|Kakariko: Friedhof, Grab hinten links, oder Basar
msword|Master-Schwert|sword.blue|sot,ootime|Zitadelle der Zeit
bsword|Biggoron-Schwert|sword.gold|claim|Todesberg-Gipfel: 3 Tage nach dem Zertifikat
gtunic|Goronen-Rüstung|tunic.red|msword,bombs|Goronia: als Erwachsener den rollenden Goronen mit einer Bombe stoppen
ztunic|Zora-Rüstung|tunic.blue|ironboots|Zoras Reich: König Zora mit blauem Feuer auftauen
ironboots|Eisenstiefel|boots.grey|msword,sapphire|Eishöhle an Zoras Quelle
hoverboots|Gleitstiefel|boots.gold|nocturne,lens,din,magic,hookshot|Schattentempel
mshield|Spiegelschild|shield.red|strength:2,spiritaccess|Geistertempel, als Erwachsener
# Items
slingshot|Feen-Schleuder|slingshot|ksword,dekushield|Deku-Baum
bombs|Bombentasche für 20;Bombentasche für 30;Bombentasche für 40|bombbag|strength;bombs;bombs:2|Dodongos Höhle;Bombchu-Bowling in Hyrule-Stadt;Goronia: als Kind den großen rollenden Goronen stoppen
boomerang|Bumerang|boomerang|letter|Jabu-Jabus Bauch
ocarina|Feen-Okarina|ocarina.brown|emerald|Von Salia auf der Brücke zur Hylianischen Steppe
ootime|Okarina der Zeit|ocarina.blue|emerald,ruby,sapphire|Zugbrücke von Hyrule: in den Burggraben tauchen
bow|Feen-Bogen;Köcher für 40;Köcher für 50|bow|hookshot,saria;bow;bow:2,gcard,epona|Waldtempel;Schießbude in Kakariko als Erwachsener;Berittenes Bogenschießen, 1.500 Punkte
hookshot|Fanghaken;Enterhaken (Langer Fanghaken)|hook|msword;ironboots,ztunic,lullaby|Friedhof: Wettrennen gegen Boris;Wassertempel: nach dem Schwarzen Link
hammer|Stahlhammer|hammer|gtunic,hookshot,strength|Feuertempel
lens|Auge der Wahrheit|lens|storms,lullaby,magic|Grund des Brunnens in Kakariko, als Kind
bombchu|Krabbelminen (Bombchus)|bombchu|bombs|Bombchu-Bowling oder Laden in Hyrule-Stadt
beans|Zauberbohnen|seed.green|emerald|Zoras Fluss: Bohnenverkäufer, als Kind
firearrow|Feuerpfeile|arrow.red|watermed,bow,magic|Hylia-See: morgens auf die Sonne schießen
icearrow|Eispfeile|arrow.blue|gcard,strength:2,hammer,lens,ironboots,bow,sot,magic|Gerudo-Trainingsgelände
lightarrow|Lichtpfeile|arrow.gold|forestmed,firemed,watermed,shadowmed,spiritmed|Zitadelle der Zeit: Zelda
din|Dins Feuerinferno|crystal.red|lullaby,bombs|Große Fee neben Schloss Hyrule, als Kind
farore|Farores Donnersturm|crystal.green|lullaby,bombs,letter|Große Fee an Zoras Quelle
nayru|Nayrus Umarmung|crystal.blue|lullaby,bombs,spiritaccess|Große Fee am Wüstenkoloss
# Upgrades
magic|Magieleiste;Doppelte Magieleiste|magic|lullaby,bombs;magic,hammer|Todesberg-Gipfel: Große Fee;Todeskrater: Große Fee, als Erwachsener mit dem Hammer
ddef|Doppelte Verteidigung|heart.blue|strength:3,lullaby|Große Fee vor Ganons Schloss
strength|Goronen-Armband;Silberne Krafthandschuhe;Goldene Krafthandschuhe|glove|saria,lullaby;requiem;lightarrow,strength:2|Goronia: Darunia Salias Lied vorspielen;Geistertempel, als Kind;Ganons Schloss: Schattenprüfung
scale|Silberschuppe;Goldschuppe|scale|lullaby,bombs;msword|Tauchspiel am Zora-Wasserfall, als Kind;Angelteich am Hylia-See: großer Fisch als Erwachsener
wallet|Große Geldbörse (200);Riesige Geldbörse (500)|wallet|skull:10;skull:30|Haus der Skulltulas: 10 Stück;Haus der Skulltulas: 30 Stück
bulletbag|Deku-Kerne-Beutel für 40;Deku-Kerne-Beutel für 50|bag.brown|slingshot|Schießbude in Hyrule-Stadt oder Zielscheibe in den Verlorenen Wäldern
sticks|Deku-Stäbe: 20;Deku-Stäbe: 30|stick|emerald;skullmask|Deku-Händler in den Verlorenen Wäldern, 40 Rubine;Deku-Waldbühne mit der Schädel-Maske
nuts|Deku-Nüsse: 30;Deku-Nüsse: 40|seed.brown|saria;truthmask|Deku-Händler bei der Heiligen Lichtung;Deku-Waldbühne mit der Maske der Wahrheit
agony|Stein des Leids|stone.purple|skull:20|Haus der Skulltulas: 20 Stück
bottle|Flasche|bottle.blue|emerald;zletter;letter;bow,epona|Hühnerfrau in Kakariko;Talons Hühnerspiel auf der Lon-Lon-Farm;Rutos Flaschenpost, leer nach der Abgabe;10 Nachtschwärmer beim Händler in der zerstörten Stadt abgeben|x4
# Quest-Items
emerald|Kokiri-Smaragd|gem.green|slingshot|Deku-Baum: Gohma
zletter|Zeldas Brief|letter.pink|emerald|Schlossgarten: Zelda treffen
ruby|Goronen-Rubin|gem.red|bombs|Dodongos Höhle: King Dodongo
letter|Rutos Brief|letter.green|scale|Hylia-See: Flasche am Grund, als Kind
sapphire|Zora-Saphir|gem.blue|boomerang|Jabu-Jabus Bauch: Barinade
gcard|Gerudo-Mitgliedskarte|card|msword,hookshot:2/msword,epona|Gerudo-Festung: alle vier Zimmerleute befreien
lightmed|Medaillon des Lichts|medallion.gold|msword|Rauru, nach dem Master-Schwert
forestmed|Medaillon des Waldes|medallion.green|bow|Waldtempel: Phantom-Ganon
firemed|Medaillon des Feuers|medallion.red|hammer|Feuertempel: Volvagia
watermed|Medaillon des Wassers|medallion.blue|hookshot:2|Wassertempel: Morpha
shadowmed|Medaillon des Schattens|medallion.purple|hoverboots,bombs,bow|Schattentempel: Bongo Bongo
spiritaccess|Weg zum Wüstenkoloss|sun|gcard,lens,hookshot:2/gcard,lens,hoverboots|Durch die Geisterwüste
spiritmed|Medaillon der Geister|medallion.orange|mshield|Geistertempel: Twinrova
# Lieder
lullaby|Zeldas Wiegenlied|note.pink|zletter|Schlossgarten: Impa
epona|Eponas Lied|note.orange|zletter,ocarina|Lon-Lon-Farm: Malon, als Kind
saria|Salias Lied|note.green|zletter,ocarina|Heilige Lichtung in den Verlorenen Wäldern
sun|Hymne der Sonne|note.gold|lullaby|Friedhof von Kakariko: Königsgrab
sot|Hymne der Zeit|note.blue|emerald,ruby,sapphire|Mit der Okarina der Zeit
storms|Hymne des Sturms|note.purple|msword|Windmühle in Kakariko, als Erwachsener
minuet|Menuett des Waldes|note.green|hookshot,saria|Heilige Lichtung, als Erwachsener
bolero|Bolero des Feuers|note.red|hookshot,strength|Todeskrater, als Erwachsener
serenade|Serenade des Wassers|note.blue|ironboots|Eishöhle, nach den Eisenstiefeln
nocturne|Nocturne des Schattens|note.purple|forestmed,firemed,watermed|Kakariko, als Erwachsener
requiem|Requiem der Geister|note.orange|spiritaccess|Wüstenkoloss: Shiek
prelude|Kantate des Lichts|note.gold|forestmed|Zitadelle der Zeit
scarecrow|Lied der Vogelscheuche|note.brown|zletter,ocarina|Hylia-See: als Kind vorspielen, als Erwachsener wiederholen
# Tausch als Erwachsener
egg|Taschen-Ei|egg|msword|Hühnerfrau in Kakariko
cojiro|Henni (Cojiro)|bird.blue|egg|Mit dem geschlüpften Huhn Talon wecken, dann zur Hühnerfrau
oddmush|Schimmelpilz|mushroom|cojiro|Verlorene Wälder: Grogs Bruder
oddpotion|Modertrank|bottle.green|oddmush|Alte Hexe in Kakariko, 3 Minuten Zeit
saw|Säge|saw|oddpotion|Verlorene Wälder
brokensword|Zerbrochenes Goronen-Schwert|sword.grey|saw,hookshot:2/saw,epona|Gerudo-Tal: Zimmermann
rezept|Rezept|letter.white|brokensword|Todesberg-Gipfel: Biggoron
frog|Glotzfrosch|frog|rezept,ironboots|König Zora, aufgetaut
drops|Augentropfen|drop.blue|frog|Labor am Hylia-See, 3 Minuten Zeit
claim|Zertifikat|letter.gold|drops|Biggoron, 4 Minuten Zeit
# Masken
keaton|Fuchs-Maske|mask.gold|zletter|Maskenladen, für die Wache in Kakariko
skullmask|Schädel-Maske|mask.white|keaton,saria|Maskenladen, für das Horror-Kid
spooky|Geister-Maske|mask.brown|skullmask|Maskenladen, für den Jungen auf dem Friedhof
bunny|Hasenohren|mask.pink|spooky,emerald,ruby,sapphire|Maskenladen, für den Marathonmann
truthmask|Maske der Wahrheit|mask.purple|bunny|Maskenladen, nach allen Verkäufen
# Sammeln
hc|Herzcontainer|heart.red|emerald|Endgegner der Dungeons|x8
hp|Herzteile|piece||Überall in Hyrule, Liste in deiner Checkliste|x36
skull|Goldene Skulltulas|spider||Überall in Hyrule, nachts hörst du sie kratzen|x100
poes|Nachtschwärmer (Big Poes)|ghost|bow,epona|Hylianische Steppe, auf Epona mit dem Bogen|x10
win|Ganon besiegt|flag|lightarrow,strength:3|Ganons Schloss
@@ Ocarina of Time 3D = Ocarina of Time
~ + bosscave|Boss-Herausforderung|sword.red|ootime|In Links Bett in Kokiri, je besiegtem Endgegner
@@ Majora’s Mask
# Verwandlung und Musik
magic|Magie;Doppelte Magieleiste|magic|;hot,lullaby|Große Fee in Unruh-Stadt: verlorene Fee zurückbringen;Schneeberg: 15 Feen zur Großen Fee bringen
ocarina|Okarina der Zeit|ocarina.blue|magic|Uhrturm: 3. Nacht um Mitternacht, Horror-Kid
time|Hymne der Zeit|note.blue|ocarina|Uhrturm, sobald du die Okarina hast
healing|Lied der Befreiung|note.pink|time|Maskenhändler im Uhrturm
deku|Deku-Maske|mask.brown|healing|Maskenhändler im Uhrturm
goron|Goronen-Maske|mask.orange|lens,healing|Goronen-Friedhof am Schneeberg: Darmani
zora|Zora-Maske|mask.blue|epona,healing|Schädelküste: Mikau
fierce|Maske der Grimmigen Gottheit|mask.white|allmasks|Auf dem Mond, alle Masken abgeben
sonata|Sonate des Erwachens|note.green|deku,pictobox,beans|Deku-Palast: Affe im Käfig
lullaby|Wiegenlied der Goronen|note.orange|goron|Goronendorf: Kind des Ältesten, vorher den Ältesten auftauen
epona|Eponas Lied|note.brown|keg|Romani-Ranch: Felsen mit dem Pulverfass sprengen
soaring|Hymne des Fluges|note.gold|pictobox|Steintafel vor dem Dämmerwald
storms|Hymne des Sturms|note.purple|captain|Ikana: Flat unter dem Friedhof
bossanova|Bossa Nova der Zoras|note.blue|hookshot,bottle|Meereslabor: alle 7 Zora-Eier abgeben
elegy|Elegie der Leere|note.purple|mshield,firearrow|Antike Festung von Ikana: König Igos
oath|Hymne des Ordens|note.gold|odolwa|Nach dem ersten Riesen
# Items
sword|Kokiri-Schwert;Rasiermesser-Schwert;Vergoldetes Schwert|sword.gold|;hot;sword:2,goht,goron,bottle|Hast du nach dem Zurückverwandeln;Schmied in den Bergen, 100 Rubine;Schmied, mit Goldstaub vom Goronen-Rennen
bow|Heldenbogen;Köcher für 40;Köcher für 50|bow|sonata;bow;bow:2|Dämmerwald-Tempel;Schießbude in Unruh-Stadt;Schießbude am Sumpf
bombs|Bombentasche für 20;Bombentasche für 30;Bombentasche für 40|bombbag|deku;bombs;bombs:2,goron,wallet|Bombenladen in Unruh-Stadt, 50 Rubine;Bombenladen, nach der Rettung der alten Dame;Deku-Händler im Goronendorf, 200 Rubine
pictobox|Fotobox|camera|bottle|Sumpf: Bootsfahrt, nach der Rettung von Koume
beans|Zauberbohnen|seed.green|deku|Deku-Palast: Bohnenverkäufer in der Höhle
bombchu|Krabbelminen (Bombchus)|bombchu|deku|Bombenladen in Unruh-Stadt
lens|Auge der Wahrheit|lens|bow|Höhle beim Goronendorf, dem Eulenflug folgen
keg|Pulverfass|bombchu.red|goron,hot|Goronendorf: Prüfung bestehen
firearrow|Feuerpfeile|arrow.red|lullaby,bow|Schneeberg-Tempel
icearrow|Eispfeile|arrow.blue|bossanova,hookshot,firearrow|Schädelbucht-Tempel
lightarrow|Lichtpfeile|arrow.gold|elegy,goron,zora|Felsenturm-Tempel
hookshot|Enterhaken|hook|zora|Piratenfestung
gfsword|Großfeen-Schwert|sword.purple|lightarrow|Ikana: 15 Feen zur Großen Fee bringen
mshield|Spiegelschild|shield.red|gibdo,bottle,magic|Unter dem Brunnen in Ikana
bottle|Flasche|bottle.blue|deku;bow,epona;goht,goron;zora,hookshot;captain,bombs;kafei,romani|Hexenladen im Sumpf;Romani-Ranch: Aliens abwehren;Goronen-Rennen;Biber-Rennen, zweimal gewinnen;Boris unter dem Friedhof von Ikana;Madame Aroma, mit Eilbrief an Mama|x6
# Tempel
odolwa|Odolwas Vermächtnis|skull.green|bow|Dämmerwald-Tempel
goht|Gohts Vermächtnis|skull.red|firearrow|Schneeberg-Tempel
gyorg|Gyorgs Vermächtnis|skull.blue|icearrow|Schädelbucht-Tempel
twinmold|Twinmolds Vermächtnis|skull.gold|lightarrow,giant|Felsenturm-Tempel, umgedreht
hot|Feuer oder Heißes Wasser|drop.red|firearrow/goht/goron,bottle|Heiße Quelle: Eis schmelzen
# Masken
postman|Postboten-Mütze|mask.red|kafei,letter|Eilbrief an Mama beim Postboten abgeben
allnight|Maske der Nacht|mask.purple|wallet:2,deku|Kuriositätenladen, 3. Nacht, 500 Rubine, vorher alte Dame retten
blast|Bomben-Maske|mask.grey|deku|Nord-Unruh-Stadt: 1. Nacht um Mitternacht alte Dame retten
stone|Stein-Maske|mask.grey|epona,lens,bottle|Weg nach Ikana: unsichtbarer Soldat, rotes Elixier
gfmask|Maske der Großen Fee|mask.pink|deku,magic|Große Fee in Unruh-Stadt, als Mensch
keaton|Fuchs-Maske|mask.gold|pendant|Kafei in Unruh-Stadt, 3. Tag im Kuriositätenladen
bremen|Bremer Maske|mask.white|deku|Waschplatz: Guru-Guru, 1. oder 2. Nacht
bunny|Hasenohren|mask.white|bremen,epona|Hühnerstall neben der Romani-Ranch
dongero|Don Geros Maske|mask.green|goron,firearrow/goron,hot|Goronendorf: Fleisch vom Leuchter holen
scents|Maske der Düfte|mask.pink|odolwa,bottle|Deku-Palast: Rennen mit dem Butler
romani|Romanis Maske|mask.brown|epona,bow|Cremias Kutsche beschützen, 2. Nacht
circus|Zirkus-Maske|mask.blue|romani,deku,goron,zora|Milchbar: Vorspiel mit allen Gestalten
kafei|Kafeis Maske|mask.purple|deku|Madame Aroma im Rathaus
letter|Brief an Kafei|letter.red|kafei|Anju im Gasthaus, 1. Nacht um 23:30 Uhr
pendant|Pendel der Erinnerung|medallion.gold|letter|Kafei im Hinterzimmer, 2. Tag
couple|Maske der Liebenden|mask.gold|pendant,hookshot,garo,keaton|Gasthaus, 3. Nacht um 5 Uhr: Kafei zurückbringen
truth|Maske der Wahrheit|mask.red|swampskull:30|Skulltula-Haus im Sumpf
kamaro|Kamaros Maske|mask.white|healing|Ebene von Termina, Nordosten, Mitternacht bis 6 Uhr
gibdo|Gibdo-Maske|mask.brown|storms,icearrow,bombs|Ikana: Haus mit der Spieluhr
garo|Garo-Maske|mask.purple|epona|Pferderennen gegen die Gorman-Brüder
captain|Hauptmanns-Maske|mask.gold|garo,sonata,bow|Friedhof von Ikana: Skull Keeta einholen
giant|Maske der Titanen|mask.orange|lightarrow|Felsenturm-Tempel, umgedreht
allmasks|Alle 20 übrigen Masken abgegeben|star|postman,allnight,blast,stone,gfmask,keaton,bremen,bunny,dongero,scents,romani,circus,kafei,couple,truth,kamaro,gibdo,garo,captain,giant,twinmold,gyorg|Auf dem Mond, bei den vier Kindern
# Upgrades
wallet|Große Geldbörse (200);Riesige Geldbörse (500)|wallet|deku;wallet,oceanskull:30|Bank in Unruh-Stadt: 200 Rubine einzahlen;Skulltula-Haus am Ozean, am 1. Tag
spin|Verbesserte Wirbelattacke|star.green|bow|Dämmerwald: 15 Feen zur Großen Fee bringen
ddef|Doppelte Verteidigung|heart.blue|icearrow|Schädelbucht: 15 Feen zur Großen Fee bringen
notebook|Bomber-Notizbuch|book.red|deku|Bomber-Versteck in Unruh-Stadt
# Sammeln
townfairy|Verirrte Fee in Unruhstadt|fairy.gold||Tagsüber am Waschplatz, nachts im Osten der Stadt
fairy1|Feen im Dämmerwald-Tempel|fairy.pink|sonata|Dämmerwald-Tempel|x15
fairy2|Feen im Schneeberg-Tempel|fairy.green|lullaby|Schneeberg-Tempel|x15
fairy3|Feen im Schädelbucht-Tempel|fairy.blue|bossanova,hookshot|Schädelbucht-Tempel|x15
fairy4|Feen im Felsenturm-Tempel|fairy.gold|elegy|Felsenturm-Tempel|x15
hc|Herzcontainer|heart.red|bow|Endgegner der vier Tempel|x4
hp|Herzteile|piece||Überall in Termina, Liste in deiner Checkliste|x52
swampskull|Skulltulas im Sumpf|spider.green|bottle,deku|Skulltula-Haus im Sumpf|x30
oceanskull|Skulltulas am Ozean|spider.blue|epona,hookshot|Skulltula-Haus an der Schädelküste|x30
owls|Eulenstatuen|bird.brown|deku|Mit dem Schwert berühren|x10
frogs|Frösche für den Chor|frog.green|dongero|Mit Don Geros Maske ansprechen|x4
maps|Tingles Karten|map|deku|Bei Tingle kaufen|x6
win|Majora besiegt|flag|odolwa,goht,gyorg,twinmold,oath|Auf dem Mond
@@ Majora’s Mask 3D = Majora’s Mask
~ bottle|Flasche|bottle.blue|deku;bow,odolwa;bow,epona;goht,goron;zora,hookshot;circus,epona;kafei,romani|Hexenladen im Sumpf;Koumes Schießspiel am Sumpf, 20 Treffer;Romani-Ranch: Aliens abwehren;Goronen-Rennen;Biber-Rennen, zweimal gewinnen;Mysteriöse Milch der Gorman-Brüder zu Gorman ins Gasthaus bringen, 2. Tag;Madame Aroma, mit Eilbrief an Mama|x7
~ magic|Magie;Doppelte Magieleiste|magic|;bow|Große Fee in Unruh-Stadt: verlorene Fee zurückbringen;Dämmerwald: 15 Feen zur Großen Fee bringen
~ spin|Verbesserte Wirbelattacke|star.green|hot,lullaby|Schneeberg: 15 Feen zur Großen Fee bringen
~ stone|Stein-Maske|mask.grey|epona,zora,lens,bottle|Piratenfestung, unter dem Turm in der Mitte: unsichtbarer Soldat
~ giant|Maske der Titanen|mask.orange|lightarrow|Während des Kampfs gegen Twinmold
~ twinmold|Twinmolds Vermächtnis|skull.gold|lightarrow|Felsenturm-Tempel, umgedreht
~ soaring|Hymne des Fluges|note.gold|deku|Eule am Eingang zum Sumpf
~ notebook|Bomber-Notizbuch|book.red|deku|Vom Maskenhändler nach der Deku-Maske
~ wallet|Große Geldbörse (200);Riesige Geldbörse (500)|wallet|deku;wallet,oceanskull:30|Bank in Unruh-Stadt: 200 Rubine einzahlen;Skulltula-Haus am Ozean
~ + fish|Fischarten|fish|bottle|Angelteiche in Sumpf und Ozean|x24
@@ The Legend of Zelda
# Ausrüstung
sword|Holzschwert;Weißes Schwert;Magisches Schwert|sword.brown|;hc:2;hc:9|Höhle am Startbild;Höhle oben am Wasserfall, ab 5 Herzen;Friedhof, unter einem Grabstein, ab 12 Herzen
ring|Blauer Ring;Roter Ring|ring.blue|;l9|Geheimer Laden, 250 Rubine;Level 9
shield|Magischer Schild|shield.blue||In Läden für 90 bis 160 Rubine
bracelet|Kraftarmband|glove.red||Unter einer Gegner-Statue am Nordrand
letter|Brief der alten Frau|letter.white||Höhle im Nordosten, schaltet Heiltränke frei
# Items
boomerang|Bumerang;Magischer Bumerang|boomerang||Level 1;Level 2
bow|Bogen|bow||Level 1
arrow|Holzpfeile;Silberpfeil|arrow.brown|;l9,bow|Laden, 80 Rubine;Level 9
candle|Blaue Kerze;Rote Kerze|candle|;ladder|Laden, 60 Rubine;Level 7
bombs|Bomben|bomb||Von Gegnern oder im Laden
bombup|Bomben für 12;Bomben für 16|bombbag|ladder,bombs|Level 5, 100 Rubine;Level 7, 100 Rubine
raft|Floß|raft|bombs|Level 3
ladder|Leiter|ladder|raft|Level 4
flute|Blockflöte|flute|ladder,bombs|Level 5
wand|Zauberstab|rod.blue|ladder,bow|Level 6
bait|Köder|meat||Laden, 60 bis 100 Rubine
book|Zauberbuch|book.red|wand,candle|Level 8
key|Zauberschlüssel|key.gold|candle,bow|Level 8
# Triforce
t1|Triforce-Teil 1 (Adler)|triforce||Level 1
t2|Triforce-Teil 2 (Mond)|triforce|bombs|Level 2
t3|Triforce-Teil 3 (Manji)|triforce|bombs|Level 3
t4|Triforce-Teil 4 (Schlange)|triforce|raft,ladder|Level 4, mit dem Floß
t5|Triforce-Teil 5 (Eidechse)|triforce|flute|Level 5: Digdogger mit der Flöte schwächen
t6|Triforce-Teil 6 (Drache)|triforce|bow,arrow,ladder|Level 6: Gohma mit dem Bogen
t7|Triforce-Teil 7 (Dämon)|triforce|flute,bait,bombs|Level 7: Teich mit der Flöte leeren
t8|Triforce-Teil 8 (Löwe)|triforce|candle,bow|Level 8: Busch abbrennen
l9|Zugang zu Level 9|temple|t1,t2,t3,t4,t5,t6,t7,t8,bombs|Todesberg: Felswand aufbomben
# Sammeln
hc|Herzcontainer|heart.red||8 in den Leveln, 5 in der Oberwelt|x13
win|Ganon besiegt|flag|arrow:2,bow,l9|Level 9
quest2|Zweite Quest geschafft|star|win|Nach der ersten Quest oder mit dem Namen ZELDA
@@ Zelda II: The Adventure of Link
# Zauber
shield|Schild|scroll.blue||Rauru: Weiser in der Stadt
jump|Sprung|scroll.green|trophy|Ruto: Göttinnen-Statue abgeben
life|Leben|scroll.red|mirror|Saria: Spiegel abgeben
fairy|Fee|scroll.pink|medicine|Mido: Medizin abgeben
fire|Feuer|scroll.orange|water,mc:1|Nabooru: der durstigen Frau Wasser bringen
reflect|Reflexion|scroll.purple|child,mc:2|Darunia: Kind zurückbringen
spell|Verwandlung|scroll.gold|raft,hammer,mc:3|Verstecktes Kasuto: Wald mit dem Hammer fällen
thunder|Donner|scroll.grey|cross,mc:4|Alt-Kasuto, von unsichtbaren Moas bewohnt
# Items
candle|Kerze|candle|trophy/jump/shield|Parapa-Palast
hammer|Hammer|hammer|candle,jump|Todesberg, tief in den Höhlen im Süden
glove|Handschuh|glove|candle,jump,fairy|Midoro-Palast
raft|Floß|raft|glove,hammer|Insel-Palast
boots|Stiefel|boots.brown|raft,reflect|Labyrinth-Insel-Palast
flute|Flöte|flute|boots|Palast im Meer
cross|Kreuz|cross|flute,key|Drei-Augen-Fels-Palast
key|Zauberschlüssel|key.gold|spell|Neu-Kasuto: im versteckten Gebäude
# Quest-Items
trophy|Göttinnen-Statue|statue||Höhle bei Ruto, von Gumas bewacht
mirror|Spiegel|mirror||Saria: unter einem Tisch
medicine|Medizin (Heiliges Wasser)|bottle.red|hammer|Höhle im Moruge-Sumpf, Felsen mit dem Hammer zerschlagen
water|Wasser|drop.blue|raft|Nabooru: Brunnen in der Stadt
child|Verlorenes Kind|doll|raft|Labyrinth-Insel
# Techniken
downstab|Abwärtsstoß|sword.blue|jump|Mido: Ritter in der Kirche
upstab|Aufwärtsstoß|sword.red|raft,jump|Darunia: durch einen Kamin
# Paläste
p1|Parapa-Palast geschafft|temple|candle|Kristall einsetzen
p2|Midoro-Palast geschafft|temple|glove,fairy|Kristall einsetzen
p3|Insel-Palast geschafft|temple|raft,downstab|Kristall einsetzen
p4|Labyrinth-Insel-Palast geschafft|temple|boots,reflect|Kristall einsetzen
p5|Palast im Meer geschafft|temple|flute|Kristall einsetzen
p6|Drei-Augen-Fels-Palast geschafft|temple|cross,flute|Kristall einsetzen
# Sammeln
hc|Herzbehälter|heart.red||In der Oberwelt versteckt|x4
mc|Magiebehälter|magic||In der Oberwelt versteckt|x4
atk|Angriff-Stufe|sword.gold||Erfahrung sammeln|x8
mag|Magie-Stufe|magic||Erfahrung sammeln|x8
lif|Leben-Stufe|heart.pink||Erfahrung sammeln|x8
win|Dunklen Link besiegt|flag|p1,p2,p3,p4,p5,p6,thunder,fairy/p1,p2,p3,p4,p5,p6,thunder,key|Großer Palast
@@ A Link to the Past
# Ausrüstung
sword|Schwert;Master-Schwert;Gehärtetes Schwert;Goldenes Schwert|sword.blue|;pendant1,pendant2,pendant3;sword:2,glove:2,mirror;sword:3,bigbomb|Geheimgang unter Schloss Hyrule: Onkel;Verlorene Wälder;Schmiede: Bruder aus der Schattenwelt zurückbringen;Pyramiden-Fee: Schwert in den Teich werfen
shield|Schild;Feuerschild;Spiegelschild|shield.blue|;shield;hammer,firerod,somaria,icerod,quake/hammer,firerod,somaria,icerod,ether|Onkel im Geheimgang;Feenteich bei Zoras Fluss oder Laden, 500 Rubine;Schildkrötenfels
armor|Blaue Rüstung;Rote Rüstung|tunic.blue|glove:2,hammer,flippers;sword:2,hammer,crystal:7,firerod,somaria|Eispalast;Ganons Turm
glove|Krafthandschuh;Titanhandschuh|glove|boots,book;moonpearl,hammer/moonpearl,glove,agahnim|Wüstenpalast;Diebesversteck
boots|Pegasus-Stiefel|boots.red|pendant1|Sahasrahla, nach dem Ostpalast
flippers|Zora-Flossen|flipper||König Zora, 500 Rubine
moonpearl|Mondperle|orb.red|glove|Turm des Hera
# Items
bow|Bogen;Silberpfeile|bow|;bigbomb|Ostpalast;Pyramiden-Fee
boomerang|Bumerang;Magischer Bumerang|boomerang||Schloss Hyrule, Keller;Feenteich hinter dem Wasserfall, Bumerang hineinwerfen
hookshot|Enterhaken|hook|moonpearl,flippers,mirror,hammer|Sumpfpalast
bombs|Bomben|bomb||Von Gegnern oder im Laden
mushroom|Pilz|mushroom||Verlorene Wälder
powder|Magiepulver|powder|mushroom|Hexenhütte: Pilz abgeben, später abholen
firerod|Feuerstab|rod.red|moonpearl,agahnim|Skelettwald
icerod|Eisstab|rod.blue|bombs|Eishöhle östlich vom Hylia-See
bombos|Bombos-Medaillon|medallion.red|book,mirror,sword:2|Wüste: Steintafel über den Spiegel
ether|Äther-Medaillon|medallion.blue|book,sword:2,glove|Todesberg: Steintafel links vom Turm
quake|Beben-Medaillon|medallion.green|moonpearl,agahnim|Schattenwelt, See des Unheils: etwas in den Steinkreis werfen
lamp|Lampe|lantern||Links Haus
hammer|Magischer Hammer|hammer|moonpearl,bow,agahnim|Palast der Finsternis
shovel|Schaufel;Flöte|shovel|moonpearl,agahnim;shovel|Hain in der Schattenwelt: Flötenspieler;Hain in der Lichtwelt ausgraben
net|Schmetterlingsnetz|net|bottle|Krankes Kind in Kakariko
book|Buch Mudora|book.green|boots|Bücherei in Kakariko: gegen das Regal rennen
somaria|Somaria-Stab|cane.red|moonpearl,flute2,glove:2,ether,hookshot/moonpearl,flute2,glove:2,ether,boots|Sumpf des Elends
byrna|Byrna-Stab|cane.blue|moonpearl,hammer,mirror,glove:2|Schildkrötenfels: Höhle mit den Stacheln
cape|Zaubermantel|cape.red|moonpearl,glove:2|Schattenwelt: Friedhof, unter dem Grabstein
mirror|Zauberspiegel|mirror|glove|Todesberg: alter Mann
flute2|Flöte aktiviert (Vogel)|bird.blue|shovel:2|Vor dem Wetterhahn in Kakariko spielen
bigbomb|Riesenbombe|bomb.red|crystal:7,hammer,mirror|Bombenladen in der Schattenwelt, zur Pyramide bringen
bottle|Flasche|bottle.blue|;;flippers;glove:2,mirror|Händler in Kakariko, 100 Rubine;Gasthaus in Kakariko, von hinten;Unter der Brücke: Camper;Verschlossene Truhe aus der Schattenwelt|x4
halfmagic|Halber Magieverbrauch|magic|powder,hammer|Magiepulver auf den Altar der Fledermaus streuen
# Fortschritt
pendant1|Amulett des Mutes|pendant.green|bow|Ostpalast
pendant2|Amulett der Kraft|pendant.blue|boots,glove,lamp/book,glove,firerod|Wüstenpalast
pendant3|Amulett der Weisheit|pendant.red|glove,mirror|Turm des Hera
agahnim|Agahnim besiegt|star|sword:2|Schloss-Turm
crystal|Kristalle der Weisen|crystal.blue|agahnim,moonpearl|Dungeons der Schattenwelt|x7
# Sammeln
hc|Herzcontainer|heart.red|bow|Endgegner und Sanktuarium|x11
hp|Herzteile|piece||Überall, Liste in deiner Checkliste|x24
bombcap|Bomben-Kapazität (+5)|bombbag||Feen-Teich des Glücks am Hylia-See, je 100 Rubine|x7
arrowcap|Pfeil-Kapazität (+5)|quiver|bow|Feen-Teich des Glücks am Hylia-See, je 100 Rubine|x7
win|Ganon besiegt|flag|sword:3,bow:2,crystal:7|Ganons Turm und Pyramide
@@ Link’s Awakening
# Ausrüstung
shield|Schild;Spiegelschild|shield.blue|;i6,hookshot,bracelet|Von Tarin nach dem Aufwachen;Level 7: Adlerturm
sword|Schwert;Level-2-Schwert|sword.blue|shield;shell:20|Strand im Süden;Muschelhaus, mit 20 Muscheln
bracelet|Kraftarmband;Kraftarmband Stufe 2|glove|feather,bowwow;facekey|Level 2: Flaschengrotte;Level 6: Gesichtsschrein
feather|Rocs Feder|feather.white|tailkey|Level 1: Schwanzhöhle
boots|Pegasus-Stiefel|boots.red|slimekey|Level 3: Schlüsselhöhle
flippers|Schwimmflossen|flipper|anglerkey|Level 4: Anglertunnel
tunic|Rote oder Blaue Tunika|tunic.red|bracelet,powder,boots|Farbdungeon unter dem Friedhof (DX)
# Items
powder|Magiepulver|powder|mushroom|Hexenhütte: Schimmelpilz abgeben
mushroom|Schimmelpilz|mushroom|sword|Geheimnisvoller Wald
bombs|Bomben|bomb||Laden in Mövendorf, 10 Rubine
shovel|Schaufel|shovel|sword|Laden in Mövendorf, 200 Rubine
bow|Bogen|bow|shovel|Laden in Mövendorf, 980 Rubine
hookshot|Enterhaken|hook|flippers,feather|Level 5: Welsmaul
rod|Feuerstab|rod.red|birdkey,shield:2/i7,hookshot|Level 8: Schildkrötenfels
ocarina|Okarina|ocarina.blue|boots/bracelet,bombs|Traumschrein in Mövendorf
boomerang|Bumerang|boomerang|trade:14|Höhle am Strand, gegen Schaufel oder anderes Item tauschen
toadstool|Unsichtbare Dinge sehen (Lupe)|lens|trade:14|Letztes Tauschitem
# Lieder
ballad|Ballade des Windfischs|note.blue|ocarina|Marin auf dem Dorfplatz
mambo|Manbos Mambo|note.green|ocarina,flippers|Fisch Manbo im Teich bei Level 4
frogsong|Froschlied der Seele|note.gold|ocarina,hookshot,bracelet|Mamu im Schilder-Labyrinth, 300 Rubine
# Schlüssel und Helfer
tailkey|Schwanzschlüssel|key.brown|powder|Geheimnisvoller Wald: Waschbär mit Pulver bestäuben
bowwow|Bowwow|ball|i1|Moblin-Versteck nach Level 1
leaves|Goldene Blätter|leaf.gold|i2,bracelet|Schloss Kanalet|x5
slimekey|Schleimschlüssel|key.green|leaves:5|Richards Villa, im Schlammfeld ausgraben
marin|Marin begleitet dich|doll|i4/i3|Am Strand abholen, für das Walross
anglerkey|Anglerschlüssel|key.blue|i3,marin|Yarna-Wüste: Lanmola
facekey|Gesichtsschlüssel|key.grey|i5,hookshot,bracelet|Südlicher Schrein
rooster|Fliegender Hahn|bird.red|frogsong,i6|Unter dem Wetterhahn in Mövendorf
birdkey|Vogelschlüssel|key.gold|rooster|Tal-Tal-Gebirge: Höhle mit dem Hahn
trade|Tauschhandel|bag.brown||Yoshi-Puppe im Modeladen, Kette bis zur Lupe|x14
# Instrumente
i1|Vollmond-Cello|instrument.gold|feather|Level 1: Moldorm
i2|Muschelhorn|instrument.pink|bracelet|Level 2: Flaschengeist
i3|Lilienglocke|instrument.blue|boots|Level 3: Schleimauge
i4|Brandungsharfe|instrument.green|flippers|Level 4: Angler
i5|Windmarimba|instrument.orange|hookshot|Level 5: Schleimaal
i6|Korallentriangel|instrument.red|bracelet:2|Level 6: Fassade
i7|Orgel der Abendruhe|instrument.purple|birdkey,bracelet:2|Level 7: Teufelsadler
i8|Donnertrommel|instrument.grey|rod|Level 8: Heißkopf
# Sammeln
bagup|Größere Taschen (Pulver, Bomben, Pfeile)|bombbag|powder|Verrückte Fledermäuse mit Pulver wecken|x3
hc|Herzcontainer|heart.red|feather|Endgegner der Level 1 bis 8|x8
hp|Herzteile|piece||Überall auf Cocolint, Liste in deiner Checkliste|x12
shell|Geheime Muscheln|shell||Büsche, Truhen und Gräben|x26
photos|Fotos (DX)|camera||Die Maus taucht an 12 Stellen auf|x12
win|Windfisch geweckt|flag|i1,i2,i3,i4,i5,i6,i7,i8,ballad|Ei auf dem Berg Tamaranch
@@ Oracle of Seasons
# Ausrüstung
sword|Holzschwert;Edles Schwert|sword.brown|;trade:12|Heldenhöhle westlich von Horon;Verlorene Wälder: Stein aus dem Tauschhandel
shield|Holzschild;Eisenschild;Spiegelschild|shield.brown|;hardore;shield:2,linked|Laden in Horon, 30 Rubine;Schmied in Subrosia;Nur mit Passwort (verknüpftes Spiel)
bracelet|Kraftarmband|glove|winter,shovel|Level 2: Schlangenreste
flippers|Zora-Flossen|flipper|plaque|Tauchmeister in der Versunkenen Stadt
feather|Rocs Feder;Rocs Umhang|feather.white|summer,bracelet;piratebell|Level 3: Giftmotten-Bau;Level 7: Entdecker-Krypta
# Items
satchel|Samenbeutel|bag.brown|gnarledkey|Level 1: Knorrige Wurzel
bombs|Bomben|bomb|gnarledkey|Level 1 oder Laden
rod|Stab der Jahreszeiten|rod.green|satchel|Tempel der Jahreszeiten in Subrosia
shovel|Schaufel|shovel|winter|Holly: durch den Kamin im Winter
boomerang|Bumerang;Magischer Bumerang|boomerang|satchel;jewels|Tanzspiel in Subrosia;Level 6: Uralte Ruinen
slingshot|Schleuder;Hyper-Schleuder|slingshot|dragonkey,flippers;feather:2,magnet,bombs|Level 4: Tanzender Drache;Level 8: Schwert-und-Schild-Irrgarten
magnet|Magnethandschuhe|magnet|autumn,feather|Level 5: Einhornhöhle
flute|Tierflöte (Ricky, Dimitri oder Moosh)|flute|satchel|Je nach Tier: Holodrum-Ebene, Sumpf oder Laden
# Jahreszeiten
winter|Kraft des Winters|snow|rod|Turm des Winters
summer|Kraft des Sommers|sun|bracelet|Turm des Sommers in Subrosia
spring|Kraft des Frühlings|flower|feather|Turm des Frühlings in Subrosia
autumn|Kraft des Herbstes|leaf.orange|bombs,feather,bracelet|Turm des Herbstes in Subrosia
# Samen
ember|Glutsamen|seed.red|satchel|Baum in Horon
mystery|Rätselsamen|seed.purple|satchel,shovel|Baum im Wald des Winters
scent|Duftsamen|seed.pink|satchel,bracelet|Baum in Nord-Horon
pegasus|Pegasus-Samen|seed.blue|satchel,bracelet|Baum im Spulen-Sumpf
gale|Sturmsamen|seed.green|satchel,flippers|Baum in der Versunkenen Stadt
# Schlüssel und Quest-Items
gnarledkey|Knorriger Schlüssel|key.brown|sword|Maku-Baum: Blase platzen lassen
gloves|Rickys Handschuhe|glove.red|shovel|Subrosia-Dieb, westlich vom Tempel
floodkey|Schleusenschlüssel|key.blue|bracelet|Haus des Schleusenwärters im Spulen-Sumpf
starore|Sternen-Erz|star|shovel|Strand von Subrosia ausgraben
ribbon|Schleife|ribbon|starore|Markt in Subrosia
card|Mitgliedskarte|card|ribbon|Markt in Subrosia, für den Geheimladen
plaque|Meister-Plakette|scroll.gold|feather,summer|Prüfung des Tauchmeisters
banana|Frühlingsbanane|banana|spring,feather|Berg Cucco: Baum im Frühling
dragonkey|Drachenschlüssel|key.red|banana,spring|Berg Cucco: mit Moosh
redore|Rotes Erz|stone.red|feather,bracelet|Subrosia
blueore|Blaues Erz|stone.blue|feather,bracelet|Subrosia
hardore|Hartes Erz|stone.grey|redore,blueore|Schmelzofen in Subrosia
jmap|Schatzkarte|map|card|Geheimladen in Horon, 200 Rubine
jewel1|Rundes Juwel|gem.red|flippers/flute|Alter Mann im Spulen-Sumpf
jewel2|Pyramiden-Juwel|gem.blue|flippers|Am Damm, unter Wasser
jewel3|Quadratisches Juwel|gem.green|feather,winter,shovel|Spulen-Sumpf, im Winter
jewel4|X-förmiges Juwel|gem.gold|slingshot/flippers|Moblin-Burg
jewels|Tor der Tarm-Ruinen geöffnet|temple|jewel1,jewel2,jewel3,jewel4|Alle vier Juwelen einsetzen
rustybell|Rostige Glocke|bell.brown|e6,feather|Samasa-Wüste, im Treibsand
piratebell|Piratenglocke|bell.gold|rustybell|Schmied in Subrosia
trade|Tauschhandel|bag.brown|sword|Von der Kuckucksuhr bis zum Edlen Schwert|x12
# Essenzen
e1|Fruchtbare Erde|orb.green|satchel|Level 1: Aquamentus
e2|Geschenk der Zeit|orb.blue|bracelet|Level 2: Dodongo
e3|Strahlende Sonne|orb.gold|feather|Level 3: Mothula
e4|Sanfter Regen|orb.blue|slingshot|Level 4: Gohma
e5|Nährende Wärme|orb.orange|magnet|Level 5: Digdogger
e6|Wehender Wind|orb.grey|boomerang:2|Level 6: Manhandla
e7|Saat des Lebens|orb.green|feather:2|Level 7: Gleeok
e8|Wandel der Jahreszeiten|orb.purple|slingshot:2|Level 8: Medusa
makuseed|Großer Maku-Samen|seed.green|e1,e2,e3,e4,e5,e6,e7,e8|Maku-Baum
# Sammeln
ringbox|Ringkiste L-1;Ringkiste L-2;Ringkiste L-3|chest|;bracelet,bombs;linked|Vasu in Horon;Goronen am Berg Cucco;Nur mit Passwort (verknüpftes Spiel)
hc|Herzcontainer|heart.red|satchel|Endgegner der acht Dungeons|x8
hp|Herzteile|piece||Überall in Holodrum, Liste in deiner Checkliste|x12
rings|Ringe|ring.gold||Gasha-Samen, Truhen und Vasu; viele nur verknüpft|x64
gasha|Gasha-Stellen (weiche Erde)|seed.green||Gasha-Samen pflanzen, nach 40 Gegnern ernten|x16
linked|Verknüpftes Spiel begonnen|link|win|Passwort aus dem anderen Spiel eingeben
win|Onox besiegt|flag|makuseed,feather|Onox’ Schloss
@@ Oracle of Ages
# Ausrüstung
sword|Holzschwert;Edles Schwert|sword.brown|;trade:12|Von Impa beim Maku-Baum;Zerbrochenes Schwert aus dem Tauschhandel, Flick auf dem Gipfel
shield|Holzschild;Eisenschild;Spiegelschild|shield.brown|;e5,bombs;shield:2,linked|Laden in Lynna, 30 Rubine;Goronen am Rollenden Grat;Nur mit Passwort (verknüpftes Spiel)
bracelet|Kraftarmband;Krafthandschuh|glove|gravekey;eyeball|Level 1: Geistergrab;Level 8: Uraltes Grab
feather|Rocs Feder|feather.white|harp,bracelet,bombs|Level 2: Flügel-Dungeon
flippers|Zora-Flossen;Meerjungfrau-Anzug|flipper|feather,bracelet;mermaidkey|Chevals Grab auf dem Yoll-Friedhof;Level 6: Meerjungfrauen-Höhle
# Items
shovel|Schaufel|shovel||Baustelle am Schwarzen Turm
satchel|Samenbeutel|bag.brown|sword|Maku-Baum in der Vergangenheit
bombs|Bomben|bomb||Laden in Lynna oder Truhen
harp|Harfe der Zeiten: Echo-Lied;Strömungs-Lied;Lied der Zeiten|harp|bracelet;flippers,harp;hook,mystery|Nayrus Haus;Tokkey in Symmetria, Vergangenheit;Königin Ambis Palast: Nayru retten
shooter|Samenschießer|slingshot|raft|Level 3: Mondschein-Grotte
hook|Wechselhaken;Langer Wechselhaken|hook|tuninut;zoraking,potion|Level 4: Schädel-Dungeon;Level 7: Jabu-Jabus Bauch
somaria|Somaria-Stab|cane.red|crownkey|Level 5: Kronen-Dungeon
boomerang|Bumerang|boomerang|e5,bombs,harp|Schießbude der Goronen
flute|Tierflöte (Ricky, Dimitri oder Moosh)|flute|satchel|Je nach Tier: Nuun-Hochland, Tokay oder Laden
# Samen
ember|Glutsamen|seed.red|satchel|Baum in Lynna
mystery|Rätselsamen|seed.purple|satchel,bracelet|Baum im Deku-Wald
scent|Duftsamen|seed.pink|seedling|Baum auf der Halbmond-Insel, Setzling pflanzen
pegasus|Pegasus-Samen|seed.blue|satchel,tuninut|Baum am Rollenden Grat
gale|Sturmsamen|seed.green|satchel,harp|Baum in Symmetria
# Schlüssel und Quest-Items
gravekey|Friedhofsschlüssel|key.brown|ember|Yoll-Friedhof: Baum abbrennen
rope|Chevals Seil|rope|flippers|Chevals Grab auf dem Yoll-Friedhof
rickyglove|Rickys Handschuhe|glove.red|shovel|Südküste: ausgraben
islandchart|Seekarte|map|rickyglove|Tingle: Ballon platzen lassen
raft|Floß|raft|rope,islandchart|Rafton in Lynna, Vergangenheit
seedling|Duftsetzling|flower|raft,mystery|Tokay-Markt auf der Halbmond-Insel
crackednut|Zerbrochene Tuni-Nuss|seed.brown|harp:2|Brüder in Symmetria, Vergangenheit
tuninut|Tuni-Nuss|seed.gold|crackednut,bracelet,flippers|Flick auf dem Talus-Gipfel
bombflower|Bombenblume|bomb.red|hook,bracelet|Rollender Grat: Goronen-Ältesten befreien
crownkey|Kronenschlüssel|key.gold|bombflower|Goronen-Ältester
emblem|Bruder-Emblem|medallion.orange|e5|Goronen-Tanz
lavajuice|Lavasaft|bottle.red|emblem,hook|Goronen-Tauschkette
goronade|Goronade|bottle.green|lavajuice|Goronen-Tauschkette, für das Bombenspiel
oldmermaid|Alter Meerjungfrauen-Schlüssel|key.grey|goronade|Bombenspiel der Goronen
mermaidkey|Meerjungfrauen-Schlüssel|key.blue|oldmermaid,emblem|Goronen-Tanz mit dem Empfehlungsbrief
libkey|Bibliotheksschlüssel|key.purple|flippers:2,potion|König Zora, Gegenwart
bookseals|Buch der Siegel|book.purple|libkey|Eyeball-Insel: Bibliothek
fairypowder|Feenpulver|powder|bookseals,harp:3|Bibliothek in der Vergangenheit
potion|Magischer Trank|bottle.red|gravekey,feather|Syrups Laden auf dem Friedhof, 300 Rubine
zoraking|Meer gereinigt (Jabu-Jabu)|drop.blue|fairypowder,flippers:2|Feenkönigin an der Küste
zorascale|Zora-Schuppe|scale|e7|König Zora
eyeball|Tokay-Auge|orb.gold|zorascale|Piratenkapitän im Meer der Stürme
slate|Steintafeln|stone.grey|eyeball|Level 8|x4
trade|Tauschhandel|bag.brown|gravekey|Von der Poe-Uhr bis zum Zerbrochenen Schwert|x12
# Essenzen
e1|Ewiger Geist|orb.blue|bracelet|Level 1: Kürbiskopf
e2|Uraltes Holz|orb.green|feather|Level 2: Kopfschlagmonster
e3|Heulender Wind|orb.grey|shooter|Level 3: Schattenhag
e4|Brennende Flamme|orb.red|hook|Level 4: Eyesoar
e5|Heiliger Boden|orb.brown|somaria|Level 5: Smog
e6|Einsamer Berg|orb.purple|flippers:2|Level 6: Octogon
e7|Rollende See|orb.blue|hook:2|Level 7: Plasmarine
e8|Fallender Stern|orb.gold|bracelet:2|Level 8: Ramrock
makuseed|Großer Maku-Samen|seed.green|e1,e2,e3,e4,e5,e6,e7,e8|Maku-Baum
# Sammeln
ringbox|Ringkiste L-1;Ringkiste L-2;Ringkiste L-3|chest|;bombs;linked|Vasu in Lynna;Goronen am Rollenden Grat;Nur mit Passwort (verknüpftes Spiel)
hc|Herzcontainer|heart.red|bracelet|Endgegner der acht Dungeons|x8
hp|Herzteile|piece||Überall in Labrynna, Liste in deiner Checkliste|x12
rings|Ringe|ring.gold||Gasha-Samen, Truhen und Vasu; viele nur verknüpft|x64
gasha|Gasha-Stellen (weiche Erde)|seed.green||Gasha-Samen pflanzen, nach 40 Gegnern ernten|x16
linked|Verknüpftes Spiel begonnen|link|win|Passwort aus dem anderen Spiel eingeben
win|Veran besiegt|flag|makuseed,hook,bombs,mystery|Schwarzer Turm
@@ The Minish Cap
# Schwert
sword|Schmiedeschwert;Weißes Schwert;Weißes Schwert (zwei Elemente);Weißes Schwert (drei Elemente);Vierschwert|sword.blue|;fire;sword:2;sword:3,water;sword:4,wind|Zu Beginn von Meister Schmied;Melari in den Minen am Gongolberg;Elementar-Heiligtum: Erd- und Feuer-Element;Elementar-Heiligtum mit dem Wasser-Element;Elementar-Heiligtum mit dem Wind-Element
shield|Schild;Spiegelschild|shield.blue|;win,goron|Zu Beginn von Zelda;Biggoron: Schild fressen lassen, nach der Goronen-Suche
# Items
jar|Wirbelkrug|jar|sword|Tiefenwald-Schrein
lantern|Flammenlaterne|lantern|flippers|Tempel der Tropfen
cane|Paccis Stab|cane.green|grip,bombs|Höhle der Flammen
bombs|Bomben;Fernzünder-Bomben|bomb|earth;bombs,kinstone|Minish-Dorf: Belari, nach dem Tiefenwald-Schrein;Belari, nach einer Fusion mit Gentari
bow|Bogen;Lichtpfeile|bow|sword:3,boots;cape,kinstone|Cattera-Sümpfe;Palast der Winde: Gregal heilen, dann Haus in den Wolken
boomerang|Bumerang;Magischer Bumerang|boomerang|earth;boomerang,kinstone|Laden in Hyrule-Stadt, 300 Rubine;Nordfeld: vier Bäume, nach Fusionen mit allen Tingle-Brüdern
mitts|Maulwurfshandschuhe|mitts|bow|Festung der Winde
cape|Rocs Umhang|cape.blue|cane,ocarina,mitts|Palast der Winde
boots|Pegasus-Stiefel|boots.red|wakeshroom|Schuster Rem in Hyrule-Stadt wecken
ocarina|Okarina des Windes|ocarina.blue|mitts|Festung der Winde, nach dem Endgegner
# Ausrüstung
grip|Kletterring|ring.gold|earth,bombs|Gongolberg: Deku-Händler in der Höhle, 40 Rubine
glove|Krafthandschuhe|glove|cane,boots,mitts|Hyrule-Stadt: bei der Suche nach den drei Büchern
flippers|Zora-Flossen|flipper|books|Bibliothek in Hyrule-Stadt: Librari
wakeshroom|Weckpilz|mushroom|sword:3|Hexe Syrup im Minish-Wald, 60 Rubine
books|Drei Bücher der Bibliothek|book.red|glove|Hyrule-Stadt: ausgeliehene Bücher zurückbringen
gravekey|Friedhofsschlüssel|key.brown|lantern|Boris im Königstal, dann den Vogel besiegen
# Elemente
earth|Erd-Element|crystal.green|jar|Tiefenwald-Schrein
fire|Feuer-Element|crystal.red|cane|Höhle der Flammen
water|Wasser-Element|crystal.blue|lantern,flippers|Tempel der Tropfen
wind|Wind-Element|crystal.grey|cape|Palast der Winde
# Upgrades und Helfer
bottle|Flasche|bottle.blue|jar;kinstone;books;kinstone|Belaris Kiste oder Hund abholen;Fusionen;Librari;Fusionen|x4
wallet|Größere Geldbörse|wallet|earth|Laden in Hyrule-Stadt und Fusionen|x3
bombbag|Größere Bombentasche|bombbag|bombs|Laden, Große Fee und Fusionen|x3
quiver|Größerer Köcher|quiver|bow|Laden, Große Fee und Fusionen|x3
skills|Schwert-Techniken (Tiger-Schriftrollen)|scroll.gold|sword|Dojos der Klingenbrüder|x8
butter1|Freudenfalter: schneller schießen|butterfly.blue|bow,kinstone|Nach einer Fusion
butter2|Freudenfalter: schneller graben|butterfly.gold|mitts,kinstone|Nach einer Fusion
butter3|Freudenfalter: schneller schwimmen|butterfly.pink|flippers,kinstone|Nach einer Fusion
kinstone|Beutel für Kinstones|kinstone|earth|Hyrule-Stadt: Bürgermeister-Gehilfe
goron|Goronen-Suche abgeschlossen|stone.brown|kinstone,bombs|Goronen-Höhle auf der Lon-Lon-Farm, 6 Goronen
# Sammeln
tingle|Tingle-Trophäe|trophy|fusions:100|Tingle-Brüder: alle 100 Fusionen
medal|Carlov-Medaille|medallion.gold|figures:130|Carlov in Hyrule-Stadt: alle Figuren
hc|Herzcontainer|heart.red|jar|Endgegner der sechs Dungeons|x6
hp|Herzteile|piece||Überall in Hyrule, Liste in deiner Checkliste|x44
fusions|Kinstone-Fusionen|kinstone|kinstone|Mit allen Bewohnern fusionieren|x100
figures|Figuren|statue|kinstone|Carlovs Automat in Hyrule-Stadt, gegen Muscheln|x136
crests|Wind-Wappen|flag.blue|ocarina|Wappen in ganz Hyrule berühren|x8
win|Vaati besiegt|flag|sword:5,cape,bombs,bow,lantern|Dunkles Schloss Hyrule
@@ Four Swords
# Items (in jeder Stage neu)
sword|Vierschwert|sword.blue||Zu Beginn
bow|Bogen|bow||Auf dem Podest in der Stage
bombs|Bomben|bomb||Auf dem Podest in der Stage
boomerang|Bumerang|boomerang||Auf dem Podest in der Stage
shield|Schild|shield.blue||Auf dem Podest in der Stage
boots|Pegasus-Stiefel|boots.red||Auf dem Podest in der Stage
gnat|Gnat-Hut (klein werden)|hat||Auf dem Podest in der Stage
magnet|Magnethandschuh|magnet||Auf dem Podest in der Stage
cape|Rocs Umhang|cape.blue||Auf dem Podest in der Stage
# Silberschlüssel
s1|Silberschlüssel: Meer der Bäume|key.grey||Endgegner, 1.000 Rubine
s2|Silberschlüssel: Taluns Höhle|key.grey||Endgegner, 1.000 Rubine
s3|Silberschlüssel: Todesberg|key.grey||Endgegner, 1.000 Rubine
palace|Vaatis Palast geöffnet|temple|s1,s2,s3|Drei Silberschlüssel
# Goldschlüssel
g1|Goldschlüssel: Meer der Bäume|key.gold|win|3.000 Rubine in der Stage
g2|Goldschlüssel: Taluns Höhle|key.gold|win|3.000 Rubine in der Stage
g3|Goldschlüssel: Todesberg|key.gold|win|3.000 Rubine in der Stage
# Heldenschlüssel
h1|Heldenschlüssel: Meer der Bäume|key.blue|g1,g2,g3|5.000 Rubine in der Stage
h2|Heldenschlüssel: Taluns Höhle|key.blue|g1,g2,g3|5.000 Rubine in der Stage
h3|Heldenschlüssel: Todesberg|key.blue|g1,g2,g3|5.000 Rubine in der Stage
# Medaillen
medal|Medaillen des Mutes|medallion.gold||Meiste Rubine in einer Stage, bis zu 10|x10
win|Vaati besiegt|flag|palace|Vaatis Palast
@@ Four Swords Adventures
# Items (in jeder Stage neu)
bow|Bogen;Bogen Stufe 2|bow|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
bombs|Bomben;Riesenbomben|bomb|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
boomerang|Bumerang;Magischer Bumerang|boomerang|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
lamp|Lampe;Feuer-Lampe|lantern|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
hammer|Magischer Hammer;Stufe 2|hammer|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
shovel|Schaufel|shovel||Auf dem Podest in der Stage
slingshot|Schleuder;Schleuder Stufe 2|slingshot|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
firerod|Feuerstab;Feuerstab Stufe 2|rod.red|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
feather|Rocs Feder;Rocs Umhang|feather.white|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
boots|Pegasus-Stiefel;Stufe 2|boots.red|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
bracelet|Kraftarmband;Stufe 2|glove|;fairy|Auf dem Podest in der Stage;Feen-Kraft in der Stage
fairy|Große Fee gefunden|fairy.pink||Verstärkt eines deiner Items für die Stage
# Stages
w1|Level 1: Hyrule-See, 3 Stages|temple||Seeschloss, Höhle ohne Wiederkehr, Schloss Hyrule|x3
w2|Level 2: Ost-Hyrule, 3 Stages|temple|w1:3|Küste, Dorf am See, Ostpalast|x3
w3|Level 3: Todesberg, 3 Stages|temple|w2:3|Todesberg, Bergpfad, Turm der Flammen|x3
w4|Level 4: Nahe der Felder, 3 Stages|temple|w3:3|Das Feld, Sumpf, Eindringen in Schloss Hyrule|x3
w5|Level 5: Schattenwelt, 3 Stages|temple|w4:3|Verlorene Wälder, Kakariko, Tempel der Finsternis|x3
w6|Level 6: Wüste, 3 Stages|temple|w5:3|Wüste, Tempel, Pyramide|x3
w7|Level 7: Eis-Hyrule, 3 Stages|temple|w6:3|Eisfeld, Eisschloss, Turm der Winde|x3
w8|Level 8: Himmelreich, 3 Stages|temple|w7:3|Himmel, Palast der Winde, Schloss|x3
# Weise
maidens|Schreinmädchen befreit|doll|w1:1|Endgegner der Level|x7
win|Ganon besiegt|flag|w8:2|Letzte Stage
@@ Twilight Princess
# Ausrüstung
sword|Holzschwert;Ordon-Schwert;Master-Schwert;Lichtschwert|sword.blue|;;water3;sols|Ordon: eigenes Haus;Ordon: Haus des Schwertmeisters, als Wolf;Heiliger Hain;Palast der Schatten: beide Sols
shield|Ordon-Schild;Hylia-Schild|shield.brown|;forest1|Ordon: Haus von Taro, als Wolf;Marke in Kakariko, 200 Rubine
zarmor|Zora-Rüstung|tunic.blue|bombs|Rutela, nach der Eskorte des Zora-Prinzen
marmor|Magische Rüstung|tunic.red|malo|Laden in Hyrule-Stadt, 598 Rubine nach der Spende
boots|Eisenstiefel|boots.grey|forest1|Ordon: vom Bürgermeister nach dem Ringkampf
# Items
slingshot|Schleuder|slingshot||Seras Laden in Ordon, 30 Rubine
lantern|Laterne|lantern||Von Colin am Eingang zum Phirone-Wald
rod|Angel|rod.brown||Ordon: Korb des Babys zurückbringen
earring|Korall-Ohrring|ring.pink|zarmor,mirror:1|Prinz Ralis am Grab in Kakariko
galeboom|Sturmbumerang|boomerang|lantern,sword:2|Waldschrein: Affenkönig Ook
bow|Heldenbogen;Großer Köcher (60);Riesiger Köcher (100)|bow|boots;bow,clawshot;bow:2,clawshot:2|Goronen-Minen;Sternenspiel in Hyrule-Stadt, Runde 1;Sternenspiel, Runde 2 mit Doppelgreifhaken
hawkeye|Falkenauge|lens|bow|Marke in Kakariko, 100 Rubine
bombs|Bombentasche|bombbag|fire2;bombs,boots,zarmor;bombs,zarmor|Barnes in Kakariko;Zoras Reich: Goronen unter Wasser aus dem Felsen sprengen;Iza am oberen Zora-Fluss: Felsen wegsprengen|x3
bombbig|Riesige Bombentaschen|bombbag.red|bombs:3|Izas Kanu-Spiel: 25 Punkte oder mehr
clawshot|Greifhaken;Doppelgreifhaken|hook|zarmor,bombs,boots;skychars:6|Seeschrein;Kumula, die Stadt in den Wolken
spinner|Gleiter (Kreisel)|top|memo|Wüstenburg
ballchain|Morgenstern (Kugel mit Kette)|ball|earring,rod|Bergruine
dominion|Kopierstab;Kopierstab mit neuer Kraft|rod.gold|ballchain,sword:3;skybook|Zeitschrein;Shad in Kakariko, mit dem Himmelsbuch
crystal|Schattenkristall (Wolf)|crystal.purple|water3|Nach dem Seeschrein und dem Master-Schwert
flute|Pferdepfeife|flute|skybook|Ilia in Kakariko, wenn sie sich erinnert
bottle|Flasche|bottle.blue|slingshot;lantern;rod;souls:20|Sera in Ordon, Katze zurückbringen;Pumu im Phirone-Wald, mit Lampenöl;Angelteich: im Wasser versunkene Flasche;Jovani in Hyrule-Stadt: 20 Geister-Seelen|x4
# Quest-Items
gorons|Goronen-Minen offen|temple|boots|Ringkampf mit dem Goronen gewinnen
memo|Aurus Notiz|letter.white|crystal,sword:3|Auru auf dem Turm am Hylia-See
letter|Renados Brief und Ilias Erinnerungen|letter.gold|dominion|Renado in Kakariko, dann Telmas Bar
skybook|Uraltes Himmelsbuch|book.blue|letter,bow,clawshot|Impaz im Verborgenen Dorf
skychars|Himmels-Schriftzeichen|scroll.blue|dominion:2|Eulenstatuen in Hyrule verschieben|x6
malo|Spenden für den Malo-Markt|wallet|gorons|Kakariko 1.000 Rubine, dann Hyrule-Stadt
sols|Beide Sols|sun|clawshot:2,mirror:4|Palast der Schatten
# Fortschritt
forest1|Schattenkristall-Teil 1|crystal.green|galeboom|Waldschrein: Diababa
fire2|Schattenkristall-Teil 2|crystal.red|bow|Goronen-Minen: Endgegner
water3|Schattenkristall-Teil 3|crystal.blue|clawshot|Seeschrein: Okubol
mirror|Teile des Schattenspiegels|mirror|spinner;ballchain;dominion,spinner,bow;clawshot:2|Wüstenburg;Bergruine: Yeta;Zeitschrein: Armogohma;Kumula: Argorok|x4
tears|Lichttropfen der drei Gebiete|drop.gold||Phirone, Eldin und Ranelle, als Wolf|x3
# Upgrades
wallet|Große Geldbörse;Riesige Geldbörse|wallet|bugs:1;bugs:24|Agitha in Hyrule-Stadt: ersten Käfer bringen;Agitha: alle 24 Käfer
skills|Verborgene Fertigkeiten|scroll.gold|lantern,sword:2|Heulsteine als Wolf, dann der Goldene Wolf|x7
# Sammeln
hc|Herzcontainer|heart.red|galeboom|Endgegner der Dungeons|x8
hp|Herzteile (5 pro Herz)|piece||Überall in Hyrule, Liste in deiner Checkliste|x45
souls|Geister-Seelen|ghost|crystal|Nachts als Wolf mit den Sinnen|x60
bugs|Goldene Käfer|beetle|galeboom|Überall in Hyrule, je ein Paar pro Art|x24
win|Ganondorf besiegt|flag|sword:4|Schloss Hyrule
@@ Twilight Princess HD = Twilight Princess
~ + stamps|Miiverse-Stempel|stamp||Truhen in ganz Hyrule|x50
~ + ghostlantern|Geisterlaterne|lantern.purple|souls:20|Jovani in Hyrule-Stadt: 20 Geister-Seelen
~ + wolfcave|Schattenhöhle (amiibo)|ghost.purple|crystal|Nur mit der Wolf-Link-Figur
@@ The Wind Waker
# Ausrüstung
sword|Heldenschwert;Master-Schwert;Master-Schwert, halbe Kraft;Master-Schwert, volle Kraft|sword.blue|;tower;medli;makar|Präludien: Orca;Schloss Hyrule unter dem Meer;Terra-Tempel;Zephir-Tempel
shield|Schild;Spiegelschild|shield.blue|;medli|Präludien: Großmutter;Terra-Tempel
charm|Heldenamulett|medallion.gold|joy:40|Lehrerin Marie auf Port Monee: 40 Freudenanhänger
bracelet|Krafthandschuhe|glove|bow:2|Feuerberg: mit den Eispfeilen
ironboots|Eisenstiefel|boots.grey|bow:2|Eisring-Insel: mit den Feuerpfeilen
marmor|Magische Rüstung|tunic.blue|bag3|Port Monee: Tauschhandel für Zunaris Laden
# Items
telescope|Teleskop|telescope||Präludien: von Aril
tuner|Tingle-Empfänger|card|picto|Tingle auf Port Monee befreien
wand|Taktstock des Windes|rod.white|sail|Roter Leuenkönig auf Drakonia
sail|Segel|boat||Zunari auf Port Monee, 80 Rubine
picto|Bildbox;Deluxe-Bildbox|camera|sail;picto|Gefängnis auf Port Monee, Schiebe-Labyrinth;Lenzo: Glühwürmchen aus dem Waldhafen
bag1|Beutebeutel|bag.brown||Verwunschene Festung, 1. Besuch
bag2|Köderbeutel|bag.green|sail|Terry (Schiffsladen), 20 Rubine
bag3|Postbeutel|bag.red|sail|Drakonia: vom Häuptling der Orni
grapple|Greifhaken|rope|bottle|Drachenhöhle
leaf|Deku-Blatt|leaf|pearl1,grapple|Deku-Baum auf der Wald-Insel
boomerang|Bumerang|boomerang|leaf|Verbotener Hain
bombs|Bomben|bomb|pearl2|Port Monee: Bombenhändler, nachts mit den Piraten
bow|Heldenbogen;Feuer- und Eispfeile;Lichtpfeile|bow|pearl1,pearl2,pearl3;songstorm,hammer;bow:2,sword:4|Turm der Götter;Mutter-und-Kind-Inseln, innen: Feenkönigin;Ganons Turm: Phantom-Ganon
hammer|Stahlhammer|hammer|sword:2|Verwunschene Festung, 2. Besuch: Phantom-Ganon
hookshot|Enterhaken|hook|makar|Zephir-Tempel
bottle|Flasche|bottle.blue|wand;sail;bombs;grapple,bow|Medli auf Drakonia;Terris Ladenschiff, 500 Rubine;U-Boot auf dem Meer;U-Boot auf dem Meer|x4
joy|Freudenanhänger|coin|bag1|Von Bokblins und aus Truhen, für das Heldenamulett|x40
# Melodien
songwind|Requiem des Windes|note.green|wand|Drakonia: Stein am Wind-Altar
songstorm|Ballade der Stürme|note.purple|songwind,bow|Kyklos im Sturm mit dem Bogen treffen
songcmd|Lied der Lenkung|note.blue|tower|Turm der Götter
songearth|Lied der Erde|note.brown|hammer,sword:2|Kopfstein-Insel: Terra-Weise
songaria|Arie des Windes|note.gold|hammer,sword:2|Zephir-Insel: Wind-Weiser
songpass|Lied des Übergangs|note.orange|wand|Port Monee: Tott, der Tänzer
# Fortschritt
pearl1|Dins Perle|orb.red|grapple|Drachenhöhle: Gohma
pearl2|Farores Perle|orb.green|boomerang|Verbotener Hain: Kalle Demos
pearl3|Nayrus Perle|orb.blue|bombs|Präludien: Höhle hinter dem Wasserfall, Jabun
tower|Turm der Götter geschafft|temple|bow,grapple,bombs|Godan besiegen
medli|Medli als Weise geweckt|bird.gold|songearth,bracelet,sword:2|Drakonia, mit dem Spiegelschild der Harfe folgen
makar|Makorus als Weiser geweckt|leaf.gold|songaria,ironboots,sword:3|Wald-Insel, hinter dem Wasserfall
trichart|Triforce-Karten|map|hookshot,sword:4|Acht Karten, Tingle entschlüsselt sie|x8
triforce|Triforce-Fragmente|triforce|grapple,trichart|Mit dem Greifhaken bergen|x8
# Upgrades
wallet|Geldbörse für 1.000;Geldbörse für 5.000|wallet|bombs;hammer|Große Fee auf der Nord-Feeninsel;Große Fee auf der Außen-Feeninsel
quiver|Köcher für 60;Köcher für 99|quiver|bow:2;bow:2|Große Fee auf der Dornen-Feeninsel;Große Fee auf der West-Feeninsel
bombbag|Bombentasche für 60;Bombentasche für 99|bombbag|bombs|Große Fee auf der Süd- oder Ost-Feeninsel;Große Fee auf der Süd-Feeninsel
magic|Magieleiste;Doppelte Magieleiste|magic|leaf;hookshot|Mit dem Deku-Blatt;Oktopus zwischen den Inseln: Große Fee
spin|Wirbelsturm-Attacke|star.gold|crests:10|Präludien: Orca, 10 Ritterwappen
crests|Ritterwappen|medallion.blue|hookshot|Mit dem Enterhaken von Darknuts stehlen|x10
# Sammeln
hc|Herzcontainer|heart.red|grapple|Endgegner der Dungeons|x6
hp|Herzteile|piece||Überall auf dem Meer, Liste in deiner Checkliste|x44
charts|Seekarten-Quadranten|map.blue|bag2,sail|Fischmensch mit Köder füttern|x49
tcharts|Schatzkarten|map.gold|sail|Truhen, Auktion und Nebenaufgaben|x41
figures|Figuren der Nintendo-Galerie|statue|picto:2,hookshot|Carlov: Farbfotos abgeben|x134
win|Ganondorf besiegt|flag|triforce:8,bow:3|Ganons Turm
@@ The Wind Waker HD = The Wind Waker
- tuner
~ trichart|Triforce-Karten|map|songwind,bombs|Nur drei Karten, die übrigen Teile liegen direkt am Ort|x3
~ tcharts|Schatzkarten|map.gold|sail|Truhen, Auktion und Nebenaufgaben|x46
~ charm|Heldenamulett|medallion.gold|hammer,hookshot,bracelet,shield:2|Präludien: Höhle mit 50 Ebenen, ganz unten
~ picto|Bildbox;Deluxe-Bildbox|camera|sail;picto|Gefängnis auf Port Monee, Schiebe-Labyrinth;Lenzo: sein Gehilfe werden
~ triforce|Triforce-Fragmente|triforce|grapple,hookshot|Fünf direkt finden, drei bergen|x8
~ + swiftsail|Flinkes Segel|boat.red|picto,wallet|Auktion auf Port Monee
~ + tinglebottle|Tingle-Flasche|bottle.green|picto|Tingle auf Port Monee befreien
@@ Skyward Sword
# Ausrüstung
sword|Übungsschwert;Schwert der Göttin;Langschwert der Göttin;Weißes Schwert der Göttin;Master-Schwert;Wahres Master-Schwert|sword.blue|;sword;flame1;flame2;flame3;sword:5|Ritterschule in Wolkenhort;Statue der Göttin;Farores Flamme;Nayrus Flamme;Dins Flamme;Tempel der Hylia: Segen von Zelda
shield|Holzschild;Eisenschild;Heiliger Schild;Hylia-Schild|shield.brown|;t1;t3;goldmitts|Basar, 50 Rubine;Basar, 100 Rubine;Basar, 500 Rubine;Donnerdrache in Ranelle: Bossrausch, 8 Siege in Folge
cloth|Parasegel|cloth|sword|Von Zelda, nach der Vogelreiter-Zeremonie
pouch|Abenteuertasche|bag.brown|sword:2|Basar in Wolkenhort
bottle|Flasche|bottle.blue|pouch;scale;goldmitts;cubes:10;cubes:10|Basar;Phirone;Eldin;Göttinnentruhe;Göttinnentruhe|x5
earrings|Feuerschutz-Ohrringe|ring.red|song4|Stilles Reich in Eldin
scale|Wasserdrachen-Schuppe|scale|song2|Stilles Reich in Phirone
# Items
slingshot|Schleuder;Streuschleuder|slingshot|sword:2;slingshot,t2|Kikwi-Ältester Bulba im Phirone-Wald;Werkstatt im Basar
beetle|Käfer;Greifkäfer;Flinker Käfer;Starker Käfer|beetle|slingshot;bellows;beetle:2;beetle:3|Tempel des Himmelsblicks;Mine von Ranelle;Werkstatt im Basar;Werkstatt im Basar
bombs|Bombentasche|bombbag|mitts|Tempel der Erde
bellows|Magischer Krug|jar|t2|Mine von Ranelle
whip|Peitsche|whip|scale|Alte Zisterne
bow|Bogen;Eisenbogen;Heiliger Bogen|bow|clawshot;bow;bow:2|Sandschiff;Werkstatt im Basar;Werkstatt im Basar
clawshot|Greifhaken|hook|song3|Stilles Reich in Ranelle
net|Käfernetz;Großes Käfernetz|net|pouch;net|Beedles Luftschiff, 50 Rubine;Werkstatt im Basar
harp|Harfe der Göttin|harp|t3|Zeittempel in Ranelle: von Zelda
mitts|Grabhandschuhe|mitts|t1|Eldin: von den Mogmas
goldmitts|Mogma-Handschuhe|mitts.gold|earrings,whip,clawshot|Feuerheiligtum
rattle|Babyrassel|bell.gold|clawshot|Nest im Himmel, Nebenaufgabe in Wolkenhort
# Lieder
song1|Ballade der Göttin|note.gold|harp|Tempel des Siegels: Impa
song2|Farores Mut|note.green|song1|Phirone-Wald, nach dem Verbannten
song3|Nayrus Weisheit|note.blue|flame1|Statue der Göttin, danach Ranelle
song4|Dins Kraft|note.red|flame2|Insel im Himmel, danach Eldin
songhero|Lied des Helden (4 Teile)|note.white|sword:6|Drachen in Phirone, Eldin und Ranelle, dazu Levias|x4
# Dungeons und Quest-Items
tablets|Steintafeln (Smaragd, Rubin, Bernstein)|stone.green|;t1;t2|Statue der Göttin;Himmelsblick-Quelle;Erdquelle|x3
t1|Tempel des Himmelsblicks geschafft|temple|beetle|Ghirahim
t2|Tempel der Erde geschafft|temple|bombs|Magmos Belrok
t3|Mine von Ranelle geschafft|temple|bellows|Moldarach
flame1|Farores Flamme|flame.green|whip|Alte Zisterne: Da Ilohm
flame2|Nayrus Flamme|flame.blue|bow|Sandschiff: Tentalus
flame3|Dins Flamme|flame.red|goldmitts|Feuerheiligtum: Ghirahim
stonetrial|Stein der Prüfungen|stone.blue|songhero:4|Stilles Reich in Wolkenhort
triforce|Triforce-Teile|triforce|stonetrial,whip,clawshot,bow|Himmelsfestung|x3
# Upgrades
wallet|Geldbörsen-Stufe|wallet|crystals:5;crystals:30;crystals:50;crystals:70|Batreaux: 5 Kristalle;Batreaux: 30 Kristalle;Batreaux: 50 Kristalle;Batreaux: 70 Kristalle|x4
pouchup|Taschen-Erweiterung|bag.green|pouch|Beedles Luftschiff, Göttinnentruhen und Batreaux|x4
# Sammeln
hc|Herzcontainer|heart.red|beetle|Endgegner der Dungeons|x6
hp|Herzteile|piece||Überall, Liste in deiner Checkliste|x24
crystals|Dankbarkeitskristalle|crystal.gold|t1|Nachts und für Nebenaufgaben|x80
cubes|Göttinnenwürfel|stone.blue|sword:2|Himmelsschlag auf den Würfel, Truhe im Himmel|x27
bugs|Insekten-Arten|bug|net|Mit dem Käfernetz|x12
treasures|Schatz-Arten|gem.purple||Von Gegnern und aus Truhen|x16
win|Todbringer besiegt|flag|triforce:3|Tempel der Hylia
@@ Phantom Hourglass
# Schwert
sword|Oshus’ Schwert;Phantomschwert|sword.blue|;blade,metal1,metal2,metal3|Höhle auf der Insel Merkay;Oshus: Klinge von Zauz und Phantom-Sanduhr
shield|Holzschild|shield.brown||Laden auf Merkay
hourglass|Phantom-Sanduhr|hourglass|spirit1|Tempel des Meereskönigs
# Items
boomerang|Bumerang|boomerang|chart1|Feuertempel
shovel|Schaufel|shovel|cannon|Insel Molida: verborgenes Versteck des Wanderers
bombs|Bomben|bomb|shovel,chart2|Windtempel
bow|Bogen|bow|bombs,sunkey|Tempel des Mutes
bombchu|Krabbelminen|bombchu|chart3,bow|Goronen-Tempel
grapple|Greifhaken|rope|chart3,bow|Eistempel
hammer|Hammer|hammer|kingkey|Mutohs Tempel
# Schiff
cannon|Kanone|cannon|chart2,bombs/chart2|Kanoneninsel: Eddo, 50 Rubine
arm|Bergungsarm|anchor|sunkey/bombs|Kanoneninsel: Eddo
cyclone|Zyklonschiefer|stone.green|chart2,cannon|Frosch-Insel, alle goldenen Frösche treffen
rod|Angel|rod.brown|arm|Alter Wayfarer oder Fischer auf See
# Seekarten und Quest-Items
chart1|Seekarte Südwest|map|sword|Tempel des Meereskönigs, Eingang
chart2|Seekarte Nordwest|map.blue|hourglass|Tempel des Meereskönigs, 3. Untergeschoss
chart3|Seekarte Südost|map.gold|spirit3,ghostkey|Tempel des Meereskönigs, 9. Untergeschoss
chart4|Seekarte Nordost|map.green|grapple,bombchu|Tempel des Meereskönigs, 13. Untergeschoss
sunkey|Sonnenschlüssel|key.gold|arm|Mit dem Bergungsarm vom Meeresgrund
ghostkey|Geisterschlüssel|key.blue|bow,spirit3|Geisterschiff
necklace|Königliches Amulett|medallion.gold|chart4,hammer/chart4|Toteninsel: McNeys Prüfungen
kingkey|Königsschlüssel|key.gold|necklace|Ruineninsel
blade|Klinge von Zauz|sword.grey|metal1,metal2,metal3|Insel des Schmieds Zauz
# Geister und Metalle
spirit1|Geist der Kraft|flame.red|boomerang|Feuertempel: Blaaz
spirit2|Geist der Weisheit|flame.blue|bombs|Windtempel: Cyclok
spirit3|Geist des Mutes|flame.green|bow|Tempel des Mutes: Crayk
metal1|Karmesin|stone.red|bombchu|Goronen-Tempel: Dongorongo
metal2|Azurin|stone.blue|grapple|Eistempel: Gleeok
metal3|Aquanin|stone.green|hammer|Mutohs Tempel: Eox
# Upgrades
quiver|Köcher für 30;Köcher für 50|quiver|bow|Beedles Schiffsladen, 1.000 Rubine;Schießbude auf Molida
bombbag|Bombentasche für 20;Bombentasche für 30|bombbag|bombs|Beedles Schiffsladen, 1.000 Rubine;Nebenaufgaben
bchubag|Minentasche für 20;Minentasche für 30|bombbag.blue|bombchu|Goronen-Spiel;Beedles Schiffsladen, 3.000 Rubine
# Sammeln
hc|Herzcontainer|heart.red||Dungeons, Beedle, Spiele und Romanos|x13
gemp|Geistersteine der Kraft|gem.red|boomerang|Truhen, Laden und Schatzkarten|x20
gemw|Geistersteine der Weisheit|gem.blue|boomerang|Truhen, Laden und Schatzkarten|x20
gemc|Geistersteine des Mutes|gem.green|boomerang|Truhen, Laden und Schatzkarten|x20
tmaps|Schatzkarten geborgen|map|arm|Mit dem Bergungsarm|x31
fish|Fischarten|fish|rod|Schatten im Meer|x6
win|Bellum besiegt|flag|sword:2|Tempel des Meereskönigs, unterste Etage
@@ Spirit Tracks
# Ausrüstung
sword|Rekruten-Schwert;Lokomo-Schwert|sword.blue|;lightbow|Schloss Hyrule, Schwertübung;Anjean im Geisterzug, nach dem Sandtempel
shield|Schild;Schild der Antike|shield.brown|;stamps:10|Läden, ab 80 Rubine;Nico in Aboda: 10 Stempel
cloth|Lokführer-Kleidung|tunic.green|stamps:15|Nico in Aboda: 15 Stempel
scroll|Schwert-Schriftrollen|scroll.gold|rabbits:50;stamps:20|Hasen-Rettung: alle 50 Hasen;Nico: alle 20 Stempel|x2
# Items
flute|Geisterflöte|flute|sword|Zeldas Gemächer
whirl|Wirbelwind|leaf|rail1|Waldtempel
boomerang|Bumerang|boomerang|rail2|Schneetempel
bombs|Bombentasche;Bomben für 20;Bomben für 30|bombbag|r2;bombs;bombs,whip|Beedles Luftladen, 500 Rubine;Kampfspiel auf Level 2;Peitschen-Rennen, Streckenrekord
whip|Peitsche|whip|rail3|Meerestempel
bow|Bogen;Köcher für 30;Köcher für 50|bow|rail4;bow;bow|Feuertempel;Laden im Goronen-Dorf, 2.000 Rubine;Piratenversteck, 3.000 Punkte
sandwand|Sandstab|rod.gold|rail5|Sandtempel
lightbow|Lichtbogen|bow.gold|sandwand|Sandtempel: nach Skeldritch
compass|Kompass des Lichts|compass|sword:2|Turm der Geister, letzter Aufstieg
# Zug
cannon|Kanone|cannon|rail1|Alfonzo, zurück in Aboda
freight|Güterwagen|train.brown|rail4|Goronen-Dorf: Kagoron
net|Hasennetz|net|rail1|Hasen-Rettung im Waldgebiet
# Schienenkarten
rail1|Schienenkarte Wald|map.green|flute|Turm der Geister, 1. Abschnitt
rail2|Schienenkarte Schnee|map.blue|r1|Turm der Geister, 2. Abschnitt
rail3|Schienenkarte Meer|map|r2|Turm der Geister, 3. Abschnitt
rail4|Schienenkarte Feuer|map.red|r3|Turm der Geister, 4. Abschnitt
rail5|Schienenkarte Sand|map.gold|r4|Turm der Geister, 5. Abschnitt
# Tempel
r1|Waldtempel geschafft|temple|whirl|Mothula-Käfer Stagnox
r2|Schneetempel geschafft|temple|boomerang|Fraaz
r3|Meerestempel geschafft|temple|whip|Phytops
r4|Feuertempel geschafft|temple|bow|Cragma
r5|Sandtempel geschafft|temple|sandwand|Skeldritch
# Lieder
songs|Lieder der Geisterflöte|note.gold|flute|Luftsteine: Erwecken, Heilung, Vögel, Licht, Entdeckung|x5
duets|Lokomo-Duette|note.blue|flute|Bei den fünf Lokomos|x5
# Sammeln
hc|Herzcontainer|heart.red||Tempel, Spiele und Beedle|x13
gems|Kraftsteine|gem.gold|r1|Passagier- und Frachtaufträge|x20
rabbits|Hasen|rabbit|net|Auf den Felsen entlang der Gleise|x50
stamps|Stempel|stamp|r1/rail1|Stempelstationen, Buch von Nico|x20
treasures|Schatz-Arten|gem.purple||Truhen, Gegner und Postkarten|x16
parts|Zugteil-Sets|train|rail1|Linebeck in Hyrule-Handelsposten, gegen Schätze|x8
win|Malladus besiegt|flag|compass|Reich der Finsternis
@@ A Link Between Worlds
# Ausrüstung
sword|Vergessenes Schwert;Master-Schwert;Master-Schwert Stufe 2;Master-Schwert Stufe 3|sword.blue|;pend1,pend2,pend3;sword:2,ore:2;sword:3,ore:4|Vom Hauptmann;Verlorene Wälder;Schmied in Hyrule: 2 Meistererze;Schmied in Lorule: 2 Meistererze
shield|Schild;Hylia-Schild|shield.blue|;icerod,sages|Laden, 50 Rubine;Schildkrötenfels
mail|Blaue Rüstung;Rote Rüstung|tunic.blue|hookshot,sages,flippers;sage:7|Sumpfpalast;Schloss Lorule
glove|Krafthandschuh;Titanhandschuh|glove|pend1;sandrod|Rosso in seinem Haus;Wüstenpalast
flippers|Zora-Flossen|flipper|pend1|Zora-Königin: Glatten Edelstein zurückbringen
boots|Pegasus-Stiefel|boots.red|pend1|Kakariko: Shady Guy einholen
bracelet|Ravios Armreif (Wandgemälde)|ring.gold|pend1|Von Ravio, nach dem Ostpalast
scroll|Ausdauer-Schriftrolle|scroll.gold|firerod,sages|Eisruine
spin|Größere Wirbelattacke und Schwertstrahl|star.gold|maiamai:100|Mutter Maiamai oder Übung
bell|Glocke|bell.brown|pend1|Irene, die Hexe
lightbow|Lichtbogen|bow.gold|sage:7|Schloss Lorule: von Zelda
# Ravios Items
bow|Bogen;Super-Bogen|bow|;bow,sages,maiamai:10|Ravios Laden;Mutter Maiamai, je 10 Kleine
boomerang|Bumerang;Super-Bumerang|boomerang|pend1;boomerang,maiamai:10|Ravios Laden;Mutter Maiamai
hookshot|Enterhaken;Super-Enterhaken|hook|pend1;hookshot,maiamai:10|Ravios Laden;Mutter Maiamai
bombs|Bomben;Super-Bomben|bomb|pend1;bombs,maiamai:10|Ravios Laden;Mutter Maiamai
hammer|Hammer;Super-Hammer|hammer|pend1;hammer,maiamai:10|Ravios Laden;Mutter Maiamai
firerod|Feuerstab;Super-Feuerstab|rod.red|pend1;firerod,maiamai:10|Ravios Laden;Mutter Maiamai
icerod|Eisstab;Super-Eisstab|rod.blue|pend1;icerod,maiamai:10|Ravios Laden;Mutter Maiamai
tornado|Wirbelstab;Super-Wirbelstab|rod.green|pend1;tornado,maiamai:10|Ravios Laden;Mutter Maiamai
sandrod|Sandstab;Super-Sandstab|rod.gold|osfala;sandrod,maiamai:10|Ravios Laden, nach der Rettung von Osfala;Mutter Maiamai
# Weitere Items
lamp|Lampe;Super-Lampe|lantern|;lamp,sages|Heiligtum;Schattenwelt: Schatzdungeon in Lorule
net|Schmetterlingsnetz;Super-Schmetterlingsnetz|net|pend1;net,sages|Krankes Kind in Kakariko;Turm der Prüfungen
pouch|Item-Tasche|bag.brown|pend1|Kakariko oder Truhe
glasses|Hinweis-Brille|lens||Geisterhaus: Wahrsager in Kakariko
bottle|Flasche|bottle.blue|pend1;pend1;flippers;bombs;sages|Händler in Kakariko, 100 Rubine;Fischer mit Flaschenpost;Unter der Brücke;Lorule: Hexen-Nebenaufgabe;Lorule: Milchbar|x5
# Fortschritt
pend1|Amulett des Mutes|pendant.green|bow|Ostpalast, dann von Zelda
pend2|Amulett der Weisheit|pendant.blue|tornado|Haus der Winde: Margomill
pend3|Amulett der Kraft|pendant.red|hammer|Turm des Hera: Moldorm
sages|Weg nach Lorule|temple|sword:2|Schloss Hyrule: Yuga
sage|Weise befreit|doll|sages|Dungeons in Lorule|x7
osfala|Osfala befreit|doll.gold|sages|Diebesversteck
ore|Meistererze|stone.blue|sages|Dungeons und Höhlen in Lorule|x4
# Sammeln
hc|Herzcontainer|heart.red|bow|Endgegner der Dungeons|x10
hp|Herzteile|piece||Hyrule und Lorule, Liste in deiner Checkliste|x28
maiamai|Kleine Maiamai|shell|bombs|In Hyrule und Lorule, auf das Fiepen hören|x100
win|Yuga-Ganon besiegt|flag|lightbow|Schloss Lorule
@@ Tri Force Heroes
# Items (in jedem Level neu)
bow|Bogen|bow||Auf dem Podest im Level
bombs|Bomben|bomb|w1|Auf dem Podest im Level
grip|Greifhaken|hook|w1|Auf dem Podest im Level
boomerang|Bumerang|boomerang|w1|Auf dem Podest im Level
jar|Magischer Krug|jar|w2|Auf dem Podest im Level
waterrod|Wasserstab|rod.blue|w1|Auf dem Podest im Level
firegloves|Feuerhandschuhe|glove.red|w2|Auf dem Podest im Level
hammer|Hammer|hammer|w3|Auf dem Podest im Level
# Welten
w1|Wald-Welt, 4 Level|temple||Königreich Textilia: Portal|x4
w2|Fluss-Welt, 4 Level|temple|w1|Portal|x4
w3|Vulkan-Welt, 4 Level|temple|w2:4|Portal|x4
w4|Eis-Welt, 4 Level|temple|w3|Portal|x4
w5|Festungs-Welt, 4 Level|temple|w3:4,w4:4|Portal|x4
w6|Dünen-Welt, 4 Level|temple|w5:4|Portal|x4
w7|Ruinen-Welt, 4 Level|temple|w5:4|Portal|x4
w8|Himmelreich, 4 Level|temple|w6:4,w7:4|Portal|x4
den|Höhle der Prüfungen, 8 Zonen|temple|win|Kostenloses Update, 40 Etagen|x8
# Sammeln
challenge|Level-Herausforderungen|star|w1|3 pro Level, erst nach dem ersten Abschluss|x96
costumes|Kostüme|tunic.green|w1|Madame Couture, gegen Materialien|x38
materials|Materialien|cloth|w1|Schatztruhen am Ende der Level|x70
win|Hexe besiegt|flag|w8:4|Himmelreich
@@ Breath of the Wild
# Shiekah-Stein
bombs|Bomben-Modul|bomb.blue||Plateau: Ma-Onu-Schrein-Gebiet, Ja-Bashif-Schrein
magnet|Magnet-Modul|magnet||Plateau: Ma-Onu-Schrein
stasis|Stasis-Modul|clock||Plateau: Owa-Daim-Schrein
cryo|Cryo-Modul|snow||Plateau: Kiha-Yunah-Schrein
glider|Parasegel|glider|bombs,magnet,stasis,cryo|Vom alten Mann, nach vier Schreinen
camera|Kamera-Modul|camera|glider|Institut in Hateno
upgrades|Module verbessert|star.blue|camera|Institut in Hateno, mit Antiken Teilen|x3
sensor|Shiekah-Sensor +|compass|camera|Institut in Hateno
# Ausrüstung
msword|Master-Schwert|sword.blue|hearts:10|Krog-Wald, ab 13 Herzen
mswordup|Master-Schwert, volle Kraft (DLC)|sword.gold|msword|Prüfung des Schwertes, alle drei Teile
hshield|Hylia-Schild|shield.blue|glider|Kerker von Schloss Hyrule
lightbow|Bogen des Lichts|bow.gold|castle|Kampf gegen die Dämonenbestie Ganon
bike|Meister-Motorrad Null (DLC)|horse.blue|ballad|Ballade der Recken abschließen
# Kleidung
warm|Warme Kleidung|tunic.red||Plateau: Gericht des alten Mannes oder Berg
zora|Zora-Rüstung|tunic.blue|glider|König Dorephan im Reich der Zoras
fire|Feuerfeste Rüstung|tunic.orange|glider|Laden in Goronia
gerudo|Gerudo-Frauenkleidung|tunic.pink|glider|Händler im Kara-Kara-Basar
climb|Kletter-Set|tunic.green|glider|Drei Schreine|x3
barbar|Barbaren-Set|tunic.brown|glider|Drei Labyrinth-Schreine|x3
stealth|Shiekah-Set|tunic.purple|glider|Laden in Kakariko|x3
# Recken-Fähigkeiten
mipha|Miphas Gebet|crystal.blue|zora|Vah Ruta, Reich der Zoras
daruk|Daruks Schutz|crystal.red|fire|Vah Rudania, Goronia
revali|Revalis Sturm|crystal.green|glider|Vah Medoh, Orni-Dorf
urbosa|Urbosas Zorn|crystal.gold|helm|Vah Naboris, Gerudo-Stadt
helm|Donnerhelm|helmet|gerudo|Versteck der Yiga-Bande
ballad|Alle vier Recken-Prüfungen (DLC)|star.gold|mipha,daruk,revali,urbosa|Plateau, danach die vier Regionen
castle|Bereit für Schloss Hyrule|temple|glider|Jederzeit nach dem Plateau möglich
# Sammeln
shrines|Schreine|temple.blue||Überall in Hyrule|x120
hearts|Herzcontainer|heart.red|glider|Göttinnenstatue: 4 Zeichen der Bewährung|x27
stamina|Ausdauer-Gefäße|star.green|glider|Göttinnenstatue: 4 Zeichen der Bewährung|x10
towers|Türme|tower||Hochklettern und aktivieren|x15
memories|Erinnerungen|camera.gold|camera|Orte auf den Fotos, dazu Story|x18
korok|Krog-Samen|seed.gold||Kleine Rätsel überall, Maronus vergrößert die Taschen|x900
fairies|Große Feen|fairy.pink|glider|100, 500, 1.000 und 10.000 Rubine|x4
squests|Schrein-Quests|scroll.blue|glider|Bewohner und Barde Kashiwa|x42
quests|Nebenquests|scroll.green|glider|In den Dörfern und Ställen|x76
dlcshrines|DLC-Schreine|temple.gold|mipha,daruk,revali,urbosa|Ballade der Recken|x16
win|Verheerung Ganon besiegt|flag|castle|Schloss Hyrule
@@ Freshly-Picked Tingle’s Rosy Rupeeland
# Werkzeug
shovel|Schaufel|shovel||Lon-Lon-Wiese: bei Duke kaufen, 750 Rubine
ocarina|Knochen-Okarina|ocarina.white|pirate|Kap der Schätze: Endgegner, später im Sumpf verstärken
jar|Leere Krüge|bottle.blue||Bei Händlern und in Truhen, für deine Kochrezepte
rupeekey|Rubin-Schlüssel|key.green|fairy|Feengarten: von der Großen Fee
# Weg durch das Land
pirate|Piratenversteck geschafft|temple||Kap der Schätze
deku|Deku-Tempel geschafft|temple|pirate|Deku-Wald
insect|Insekten-Höhle geschafft|temple|deku|Zäher Sumpf
desma|Desmas Labyrinth geschafft|temple|insect|Berg Desma
fairy|Feengarten erreicht|temple|desma|Hinter dem Berg Desma
auros|Auros-Ruinen geschafft|temple|fairy,rupeekey|Rubin-Schrein
# Sammeln
goods|Rubin-Waren|coin.green||30 besondere Sammelstücke in allen Gebieten|x30
win|Onkel Rubin besiegt|flag|auros|Turm in der Westlichen Stadt
@@ Tingle’s Balloon Trip of Love
# Begleiter
kakashi|Kakashi, die Vogelscheuche|doll.gold||Passt durch enge Stellen
buriki|Buriki, der Blechroboter|doll.blue|kakashi|Löst knifflige Rätsel
lion|Lion, der Löwe|doll.orange|buriki|Stark, aber ängstlich
# Damen
ladies|Herz einer Dame erobert|heart.pink||Richtige Worte und passende Geschenke|x5
# Items
pad|Steuerkreuz|card||Laden, 1.000 Rubine, für das Dungeon-Spiel
win|Aus dem Buch entkommen|flag|kakashi,buriki,lion,ladies:5|Letzte Buchseite
`;

  // "a,b:2/c" → [[{id,n},{id,n}],[{id,n}]] (oder-Liste aus und-Listen); leer = immer möglich
  const expr = s => !s.trim() ? [] : s.split("/").map(p => p.split(",").map(x => { const [id, n] = x.trim().split(":"); return { id, n: +n || 1 }; }));

  function zeile(l, group) {
    const f = l.split("|"), names = f[1].split(";"), count = /^x(\d+)$/.exec((f[5] || "").trim());
    const max = count ? +count[1] : names.length;
    return { id: f[0].trim(), names, icon: f[2].trim(), need: (f[3] || "").split(";").map(expr), where: (f[4] || "").split(";"), max, count: !!count, group };
  }

  function lesen() {
    const out = {};
    let g = null, group = "";
    for (const raw of LISTE.split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      let m;
      if ((m = /^@@ (.+?)(?: = (.+))?$/.exec(l))) {
        g = out[m[1]] = { title: m[1], items: m[2] ? out[m[2]].items.slice() : [] };
        group = "Weitere";
      } else if (l[0] === "#") group = l.slice(1).trim();
      else if (l.startsWith("- ")) g.items = g.items.filter(x => x.id !== l.slice(2).trim());
      else if (l.startsWith("~ + ")) { const w = g.items.findIndex(x => x.id === "win"); g.items.splice(w, 0, zeile(l.slice(4), "Sammeln")); }
      else if (l.startsWith("~ ")) { const n = zeile(l.slice(2)), i = g.items.findIndex(x => x.id === n.id); n.group = g.items[i].group; g.items[i] = n; }
      else g.items.push(zeile(l, group));
    }
    return out;
  }
  const alle = lesen();

  // Die Oracle-Spiele teilen sich im Launcher einen Eintrag mit zwei Spielständen
  const name = (title, slot) => /^Oracle of Seasons/.test(title) ? (slot ? "Oracle of Ages" : "Oracle of Seasons") : title;
  const get = (title, slot) => alle[name(title, slot)] || null;

  // Bedingung für die nächste Stufe (n = bisher erhalten)
  const needFor = (it, n) => it.need[Math.min(n, it.need.length - 1)];
  const whereFor = (it, n) => it.where[Math.min(n, it.where.length - 1)];
  const nameFor = (it, n) => it.names[Math.min(n, it.names.length - 1)];

  // Wofür man die nächste Stufe braucht: alle Items, die genau diese Stufe (oder Anzahl) verlangen
  function usedFor(spiel, it, n) {
    const out = [];
    for (const o of spiel.items) o.need.forEach((alt, stufe) => {
      if (o !== it && alt.some(a => a.some(x => x.id === it.id && (it.count ? x.n > n : x.n === n + 1)))) out.push(nameFor(o, stufe));
    });
    return [...new Set(out)];
  }
  // Zahl der verschiedenen Karten: Stufen mit eigenem Namen, Fundort oder Zweck
  const cards = (spiel, it) => {
    if (it.max === 1) return 1;
    const k = Array.from({ length: it.count ? 1 : it.max }, (_, n) => n);
    return Math.max(k.length, Math.min(it.max, Math.max(it.names.length, it.where.length)));
  };
  // Für Dateinamen und Paket-Kennung
  const slug = n => "b2f_" + n.normalize("NFD").replace(/[^\w ]/g, "").trim().toLowerCase().replace(/ +/g, "_");

  const TRACKER = { get, name, all: alle, needFor, whereFor, nameFor, usedFor, cards, slug, expr };
  root.TRACKER = TRACKER;
  if (typeof module !== "undefined") module.exports = TRACKER;
})(typeof window !== "undefined" ? window : globalThis);
