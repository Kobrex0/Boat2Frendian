'use strict';
// Von Hand geschriebene Regeln für die Karten im Item-Tracker. Sie gehen vor den errechneten Regeln (siehe LIESMICH.md).
// Eintrag: [Muster für den Pfad des Fundorts, Regel]. Der erste Treffer zählt. Regel: "," = und, "/" = oder, "id:n" = ab Stufe n, "" = immer.
// Ein "&" vorne ergänzt die errechnete Regel, statt sie zu ersetzen.
const und = (...r) => r.reduce((a, b) => a.split('/').flatMap(x => b.split('/').map(y => [x, y].filter(Boolean).join(','))).join('/'));
const nach = (vorn, l) => l.map(([m, r]) => [new RegExp('^' + vorn + '/.*' + m), r]);

// --- A Link to the Past ---
const dwWest = 'glove:2,moonpearl/glove,moonpearl,hammer/moonpearl,hookshot,hammer,agahnim/moonpearl,flippers,hookshot,agahnim/glove,moonpearl,hookshot,agahnim';
const dwOst = 'moonpearl,agahnim/glove,moonpearl,hammer/glove:2,flippers,moonpearl';
const dm = 'glove,lamp/flute2', dmOst = und(dm, 'hookshot/hammer,mirror');
const sumpf = 'glove:2,moonpearl,flute2';
const gt = 'glove:2,moonpearl,crystal:7,hookshot/glove:2,moonpearl,crystal:7,hammer,mirror';
const eis = und('glove:2,flippers,moonpearl', 'firerod/bombos,sword'), sp = und(dwWest, 'mirror,flippers'), mm = sumpf + ',ether,sword,boots/' + sumpf + ',ether,sword,hookshot';
const tr = und(dmOst, 'glove:2,hammer,moonpearl,quake,sword,somaria'), sw = und(dwWest, 'firerod');
const alttp = [
  [/^Bosses\//, false],
  [/^Lightworld\/Link's House/, ''], [/Hyrule Castle\/Zelda's Chest/, ''], [/Castle Escape\/Secret Passage/, 'lamp,bombs/lamp,boots/glove'],
  [/^Lightworld\/Master Sword Pedestal/, 'pendant1,pendant2,pendant3'], [/Sick Kid/, 'bottle'], [/Checkerboard Cave/, sumpf + ',mirror'], [/Desert Ledge/, 'book/' + sumpf + ',mirror'],
  [/Mimic Cave/, tr + ',mirror,firerod/' + und(tr, 'mirror')], [/Dam\/|Flute Spot/, null], [/Purple Chest Return/, 'glove:2,moonpearl,hammer'], [/Big Bomb Fairy/, 'bigbomb,moonpearl,crystal:5'], [/^Darkworld Swamp/, sumpf],
  [/^Agahnim's Tower\/Front/, 'sword:2/cape,sword'], [/^Agahnim's Tower/, 'sword:2,lamp/cape,sword,lamp'],
  [/^Eastern Palace\/Big Key/, 'lamp'], [/^Eastern Palace\/Boss/, 'bow,lamp'], [/^Eastern Palace/, ''],
  [/^Desert Palace\/Torch/, 'book,boots'], [/^Desert Palace Back/, 'book,glove,lamp/book,glove,firerod'], [/^Desert Palace/, 'book'],
  ...nach('Tower of Hera', [['Big Key', und(dm, 'mirror/hookshot,hammer', 'lamp/firerod')], ['Boss', und(dm, 'mirror/hookshot,hammer', 'sword/hammer')], ['', und(dm, 'mirror/hookshot,hammer')]]),
  ...nach('Palace of Darkness', [['Dark (Maze|Basement)', und(dwOst, 'lamp')], ['(Big Key|Ledge|Map)', und(dwOst, 'bow/bombs')], ['Big Chest', und(dwOst, 'bombs,lamp')], ['Boss', und(dwOst, 'hammer,bow,lamp')], ['', dwOst]]),
  ...nach('Swamp Palace', [['Entrance', sp], ['Map Chest', und(sp, 'bombs')], ['(Flooded|Waterfall)', und(sp, 'hammer,hookshot')], ['Boss', und(sp, 'hammer,hookshot')], ['', und(sp, 'hammer')]]),
  ...nach('Skull Woods Front', [['Big Chest', und(dwWest, 'bombs')], ['', dwWest]]), ...nach('Skull Woods Back', [['Boss', und(sw, 'sword')], ['', sw]]),
  ...nach('Thieves Town (Front|Back)', [['Big Chest', und(dwWest, 'hammer')], ['Attic', und(dwWest, 'bombs')], ['Boss', und(dwWest, 'sword/hammer/somaria/byrna', 'bombs')], ['', dwWest]]),
  ...nach('Misery Mire', [['(Compass|Big Key) Chest', und(mm, 'lamp/firerod')], ['Boss', und(mm, 'somaria,lamp')], ['', mm]]),
  ...nach('Ice Palace', [['(Map|Big Key)', und(eis, 'hammer,hookshot/hammer,somaria/hammer,bombs')], ['Boss', und(eis, 'hammer,bombs')], ['(Spike|Freezor|Iced)', und(eis, 'bombs')], ['', eis]]),
  ...nach('Turtle Rock (Front|Back)', [['(Map Chest|Roller Room)', und(tr, 'firerod')], ['Eye Bridge', und(tr, 'lamp', 'byrna/cape/shield:3')], ['(Crystalroller|Big Chest)', tr], ['Boss', und(tr, 'lamp,firerod,icerod')], ['', tr]]),
  ...nach("Ganon's Tower [^/]*", [["Bob's Torch", und(gt, 'boots')], ['Tile Room', und(gt, 'somaria')], ['Compass (Chest|Room)', und(gt, 'somaria,firerod')], ['(DMs|Randomizer|Firesnake|Map)', und(gt, 'hammer,hookshot')], ['Top/(Mini|Pre)', und(gt, 'bow,lamp/bow,firerod')], ['Validation', und(gt, 'bow,hookshot,lamp/bow,hookshot,firerod')], ['', gt]]),
];
const G7 = { SP: 'Swamp Palace', PoD: 'Palace of Darkness', TR: 'Turtle Rock (Front|Back)', SW: 'Skull Woods (Front|Back)', MM: 'Misery Mire', IP: 'Ice Palace', TT: 'Thieves Town (Front|Back)', GT: "Ganon's Tower [^/]*", DP: 'Desert Palace', 'DP Back': 'Desert Palace Back', EP: 'Eastern Palace', AT: "Agahnim's Tower", HC: 'Hyrule Castle', CE: '(Castle Escape|Sanctuary)', ToH: 'Tower of Hera' };

// --- Link's Awakening ---
const prärie = 'bracelet', bucht = und(prärie, 'feather,boots/feather/flippers/rooster'), wasser = 'bracelet,flippers';
const sumpfLA = 'powder,sword', tier = 'bracelet,flippers/bracelet,hookshot/bracelet,boots/bracelet,rooster';
const berg = 'bracelet', bergOst = 'bracelet,flippers,feather/bracelet,rooster/bracelet:2,flippers', bergWest = 'bracelet:2,feather/bracelet:2,rooster';
const d2 = und(sumpfLA, 'bowwow/hookshot/rod/boomerang'), d3 = 'bracelet,slimekey,feather/bracelet,slimekey,flippers', d4 = 'bracelet,anglerkey', d6 = 'facekey,bracelet,flippers/facekey,bracelet,hookshot', d7 = 'birdkey,bracelet:2,feather/birdkey,bracelet:2,rooster', d8 = und(bergWest, 'ocarina,frogsong,sword');
const ladx = [
  [/region$/, null],
  [/^Tail Cave\/(Feather Chest|Three of a Kind)/, 'tailkey,sword'], [/^Tail Cave\/(Moldorm|Full Moon|Nightmare)/, 'tailkey,sword,feather'], [/^Tail Cave\/Bombable/, 'tailkey,sword,bombs'], [/^Tail Cave/, 'tailkey,sword'],
  [/^Bottle Grotto\/Button Spawn/, und(d2, 'feather')], [/^Bottle Grotto\/(Genie|Conch|Enemy Order)/, und(d2, 'feather,bracelet')], [/^Bottle Grotto/, und(d2, 'feather')],
  [/^Key Cavern\/(Three Bombite|Three Zol, Stalfos|Boots Chest)/, und(d3, 'bombs')], [/^Key Cavern\/(Tile Arrow|Nightmare Door)/, und(d3, 'feather,boots')], [/^Key Cavern\/Two Zol, Stalfos/, und(d3, 'feather,boots,bombs')], [/^Key Cavern\/(Slime Eye|Sea Lily)/, und(d3, 'feather,boots,bombs')], [/^Key Cavern/, d3],
  [/^Angler's Tunnel\/(Watery Statue|NW of|Lower Bomb|Upper Bomb|Flipper Locked|Nightmare|Angler|Surf|Pit Key)/, und(d4, 'feather,flippers')], [/^Angler's Tunnel\/(Flippers Chest|Blob)/, und(d4, 'feather,boots')], [/^Angler's Tunnel\/(Spark|Two Spiked)/, und(d4, 'feather')], [/^Angler's Tunnel/, d4],
  [/^Catfish's Maw\/(Entrance Hook|Flying Bomb Chest South|Crystal Key|Slime Eel|Wind Marimba|Nightmare)/, wasser + ',feather,hookshot'], [/^Catfish's Maw\/(Master Stalfos)/, wasser + ',feather,bombs,sword'], [/^Catfish's Maw/, wasser + ',feather'],
  [/^Face Shrine\/Raft/, bergOst], [/^Face Shrine\/(L2 Bracelet|Flying Heart|Mini-Moldorm|Three Wizz)/, und(d6, 'bombs')], [/^Face Shrine\/(Facade|Coral|Pot Locked|Top Right|Tile Room)/, und(d6, 'bracelet:2,feather,bombs')], [/^Face Shrine\/Water Tektite/, und(d6, 'bracelet:2')], [/^Face Shrine/, und(d6, 'bracelet:2')],
  [/^Eagle's Tower\/(Evil Eagle|Organ|Mirror|Conveyor|Nightmare|Hinox)/, und(d7, 'hookshot,feather,sword/shield:2,feather,sword')], [/^Eagle's Tower/, und(d7, 'feather,sword')],
  [/^Turtle Rock\/Outside Heart/, und(bergWest, 'bombs')], [/^Turtle Rock\/(Hot Head|Thunder)/, und(d8, 'rod,feather,bombs')], [/^Turtle Rock\/(Push Block|Left of Hinox|Vacuum|Left Vire|Spark)/, d8], [/^Turtle Rock\/(Nightmare|West of Boss|Lava Arrow|Lava Ledge)/, und(d8, 'rod,feather,hookshot')], [/^Turtle Rock/, und(d8, 'bombs,feather')],
  [/^Goponga Swamp/, d2], [/^Write Cave\/Write Cave West/, 'powder,sword,feather'], [/^Write Cave/, 'powder,sword,feather,bracelet'], [/^MrWrite/, 'powder,sword,feather,trade:9'],
  [/Fishing Game|Well Heart|Bush Field|Trendy|Swamp Chest/, 'sword'], [/Ballad of/, 'ocarina'], [/\/Rooster\//, 'bracelet:2,ocarina,frogsong'], [/Papahl's Wife/, 'trade:1'], [/Shop|Tarin/, ''], [/Dream Hut West/, 'bracelet,boots,sword'], [/Dream Hut/, 'bracelet,sword'], [/Dog House/, 'shovel'], [/YipYip/, 'trade:2'],
  [/Lone Bush/, und(bucht, 'sword')], [/Island Bush/, wasser + ',sword'], [/Fisher/, wasser + ',feather,trade:11'], [/Water\/Mermaid/, wasser + ',trade:12'], [/Ghost House Barrel/, prärie], [/Mad Batter \(Martha/, 'bracelet,feather,flippers,powder,sword'], [/Peninsula Dig/, und(tier, 'shovel')], [/Mermaid Statue/, und(tier, 'trade:13,hookshot')],
  [/^Mysterious Woods South/, 'sword,bracelet'], [/Tail Key/, 'sword'], [/^Mad Batter \(Mys/, 'bracelet,powder'], [/^Toadstool/, 'sword'], [/Cave Crystal/, 'sword'], [/Cave Skull/, 'bracelet'], [/^Hookshot Cave/, 'bracelet,hookshot'],
  [/Windfish Egg/, berg + ',flippers/' + berg + ',feather'], [/^Tal Tal Heights/, 'bracelet,flippers'], [/^Moblin Cave/, 'sword,feather/sword,bracelet'], [/^Damp Cave/, 'bracelet,flippers'],
  [/Bridge Rock/, 'bracelet:2,hookshot/bracelet:2,rooster'], [/Entrance Exterior/, 'bracelet:2,sword/bracelet,sword,flippers'], [/Obstacle Cave/, bergOst], [/Papahl Cave/, bergOst], [/Five Chest/, bergOst], [/Mad Batter \(Tal/, 'bracelet:2,powder,feather/bracelet:2,powder,rooster'], [/Outside Mad Batter/, 'bracelet:2,feather/bracelet:2,rooster'], [/Bombable Heart/, und(bergOst, 'bombs')], [/Bird Key Cave/, 'bracelet:2,rooster'], [/D7 Platau/, bergWest],
  [/Banana Sale/, 'sword,trade:3'], [/Boomerang Guy/, 'bombs,trade:14'], [/Sword on the Beach/, 'shield'], [/West of Ghost/, 'bracelet'], [/D1 Tree Bonk/, 'boots'],
  [/D3 Ledge Dig/, und('bracelet', 'feather/flippers', 'shovel')], [/D3 Island Bush/, wasser + ',sword'], [/East of Seashell/, 'bracelet,sword'], [/Mabe Tree Bonk/, 'bracelet,boots'], [/^Cave East of Mabe/, prärie], [/Bomb Cave Chest/, 'bracelet,bombs,boots'], [/Bombable Wall/, 'bracelet,bombs,boots'], [/^Seashell Mansion/, 'bracelet,shell:20'],
  [/Richard|Pothole/, 'bracelet,leaves:5,feather'], [/Slime Key/, 'bracelet,leaves:5,shovel,sword'], [/Mamu/, 'ocarina,bracelet,feather,boots,hookshot/ocarina,bracelet,rooster'], [/Kanalet|Crow|Mad Bomber|Leaf/i, 'bracelet,trade:4,sword,feather'], [/Desert|Lanmola/, und(tier, 'sword,ocarina,ballad')], [/Animal|Kiki|Honey|Chef|Goat|Phone/i, tier], [/Witch/, 'toadstool,sword'], [/Moat|Kanalet Heart/, wasser],
];

// --- Skyward Sword ---
const segel = 'cloth', eldin = 'cloth,t2', lan = 'cloth,t3', donner = 'harp,songhero', ofen = 'cloth,t1,t2,scale', sand = 'cloth,t3,clawshot';
const flut = 'cloth,scale,sword:4,songhero:1', vulkan = 'cloth,t2,earrings';
const ss = [
  [/Relic \d+$|Tadtone|Strike Crest|- hint/, false],
  [/^Faron Province\/Sealed Grounds\/Chest/, ''], [/Song from Impa/, 'harp'], [/Gorko/, 'cloth,song1/cloth,song2,harp'], [/Zelda's Blessing/, 'sword:5'],
  [/Faron Woods\/(Item behind Lower|Chest behind Upper)/, 'cloth,bombs'], [/Kikwi/, 'cloth'], [/Hollow Tree|Rupee on Great Tree/, 'cloth,beetle'], [/near Floria Door/, 'cloth,slingshot/cloth,beetle'], [/Deep Woods Chest/, 'cloth,beetle'], [/inside Great Tree/, 'cloth,scale'], [/^Faron Province\/Faron Woods/, 'cloth'],
  [/Water Dragon's Reward/, 'cloth,sword:5,scale'], [/High Ledge outside Ancient/, 'cloth,scale,beetle'], [/Lake Floria/, 'cloth,scale'],
  [/Skyview\/(Item behind Bars|.*Boss Key|.*Three Eyes|.*Boss Door|Heart|Rupee on Spring)/, 'cloth,sword,slingshot,beetle'], [/Skyview\/(Rupee|Digging)/, 'cloth,sword,slingshot,beetle'], [/Skyview/, 'cloth,sword,slingshot'],
  [/Ancient Cistern\/(Chest after Whip|Chest near Vines|Boss Key|Heart|Farore|Bokoblin|.*Key Locked)/, 'cloth,scale,whip,sword:2'], [/Ancient Cistern/, 'cloth,scale'], [/Faron Silent/, 'cloth,harp,song1'],
  [/Eldin Volcano\/.*Bombable/, 'cloth,t2,bombs'], [/Eldin Volcano\/Digging Spot in front/, 'cloth,t2,mitts'], [/Eldin Volcano\/Digging/, 'cloth,t2,mitts'], [/Eldin Volcano\/(Item on Cliff|North Rupee|Southeast)/, 'cloth,t2,beetle'], [/Eldin Volcano/, eldin], [/Mogma Turf\/.*Bombable/, 'cloth,t2,bombs'], [/Mogma Turf\/Sand Slide/, 'cloth,t2,mitts'], [/Mogma Turf/, eldin],
  [/Volcano Summit/, vulkan + ',mitts:1,clawshot'], [/Bokoblin Base/, 'cloth,t2,earrings,harp,song3,sword:4'], [/Earth Temple\/(Rupee|Boss Key|Heart|Strike|Chest Guarded|Chest after)/, 'cloth,t2,mitts,bombs'], [/Earth Temple\/Ledd/, 'cloth,t2,mitts'], [/Earth Temple/, 'cloth,t2,mitts'],
  [/Fire Sanctuary\/(Plats|Boss Key|Heart|Din|Chest in Stair|Chest after Bomb|Rescue Second)/, vulkan + ',goldmitts,clawshot,bottle'], [/Fire Sanctuary/, vulkan + ',goldmitts,clawshot,bottle'], [/Eldin Silent/, vulkan + ',harp,song3'],
  [/Lanayru Mine/, lan], [/on top of Lanayru Mining|Secret Passageway/, lan + ',clawshot'], [/Lanayru Desert\/.*(Lightning|Fire Node)/, lan + ',beetle:2,bombs'], [/Lanayru Desert\/Chest near Party/, lan + ',bombs'], [/Lanayru Desert/, lan], [/Lanayru Mining Facility\/(Exit|Heart|Boss|Shortcut|Chest in Spike|Chest behind First|.*Hop)/, lan + ',beetle:2,bellows,sword'], [/Lanayru Mining Facility/, lan + ',beetle:2,sword'],
  [/Lanayru Caves\/Golo/, sand], [/Lanayru Caves/, lan], [/Lanayru Gorge\/Thunder/, 'cloth,t3,clawshot,sword:5'], [/Lanayru Gorge/, 'cloth,t3,clawshot,sword:5'], [/Rickety/, sand], [/Skipper's Retreat - (Skydive|Chest in Shack|Chest on top)/, sand + ',whip'], [/Lanayru Sand Sea/, sand],
  [/Sandship\/(Chest after Scervo|Boss Key|Heart|Nayru|Treasure|Robot)/, sand + ',bow,sword:3'], [/Sandship/, sand], [/Lanayru Silent/, 'cloth,t3,clawshot,harp,song2'],
  [/Fledge's Gift|Owlan's Gift|Zelda's Closet|Academy Bell/, ''], [/Sparring Hall/, ''], [/Goddess Sword Item/, 'sword'], [/near Goddess Statue/, ''], [/Owlan's Crystals|Fledge's Crystals/, 'crystals'], [/Cawlin/, 'cloth'], [/Pipit/, ''], [/Pumpkin Archery/, 'cloth,bow'],
  [/Goddess Chest/, 'cloth,sword:2'], [/Gondo/, 'cloth,clawshot'], [/Waterfall Cave|Potion Lady|Shed Chest/, ''], [/Bird Nest/, 'beetle'], [/Parrow|Orielle/, 'cloth,bottle'], [/^Skyloft\/(Central|Skyloft V)/, 'cloth'], [/Batreaux's House\/(\d+)/, m => 'cloth,crystals:' + m[1]],
  [/Beedle's Shop\/(800|1000|1200|1600)/, 'cloth,wallet:2'], [/Beedle's Shop\/600/, 'cloth,wallet'], [/Beedle/, 'cloth'], [/Sky Keep\/First Chest/, 'stonetrial'], [/Sky Keep/, 'stonetrial,clawshot,bow,whip,bellows,goldmitts'], [/Skyloft Silent/, 'harp,song4'],
  [/Fun Fun Island Minigame/, 'cloth,t3'], [/Harp Minigame/, 'cloth,harp'], [/Chandelier/, 'cloth'], [/Thunderhead\/Song from Levias/, 'cloth,harp,sword:5,songhero:3'], [/Bug Heaven/, 'cloth,harp,net'], [/^The Thunderhead/, 'cloth,harp'], [/^The Sky/, 'cloth'],
];

// --- Four Swords Adventures: in jedem Abschnitt liegt alles bereit, was man dort braucht ---
const FSA = [['Lake Hylia', 'Cave of No Return', 'Hyrule Castle'], ['The Coast', 'Village of the Blue Maiden', 'Eastern Temple'], ['Death Mountain Foothills', 'The Mountain Path', 'Tower of Flames'], ['The Field', 'The Swamp', 'Infiltration of Hyrule Castle'],
  ['Lost Woods', 'Kakariko Village', 'Temple of Darkness'], ['Desert of Doubt', 'Desert Temple', 'Pyramid'], ['Frozen Hyrule', 'The Ice Temple', 'Tower of Winds'], ['Realm of the Heavens', 'The Dark Cloud', 'Palace of Winds']];
const fsa = FSA.flatMap((w, i) => w.map((n, s) => [new RegExp('^' + n + '/'), [i ? 'w' + i + ':3' : '', s ? 'w' + (i + 1) + (s > 1 ? ':' + s : '') : ''].filter(Boolean).join(',')]));

// --- kleine Nachträge zu den errechneten Regeln ---
const albwLC = 'pend1,pend2,pend3,sword:2,bracelet,sages,bow,hookshot,bombs,lamp';
const albw = [
  [/Ghost_|Ravio's Shop|Hint-Glasses/, false], [/Master Sword Pedestal/, 'pend1,pend2,pend3'], [/Rosso's House\/Power/, 'bracelet'], [/Rosso's House/, 'glove'], [/Graveyard\/Ledge Cave/, 'glove,bracelet,lamp'], [/Hyrule Graveyard Wall/, 'bracelet'], [/Queen Oren/, 'bracelet,glove'], [/Milk Bar/, 'bottle'], [/Stylish Woman/, 'bracelet'], [/Bee Badge/, 'net:2/net,bottle'], [/Street Merchant\/Right/, ''], [/Shady Guy/, ''], [/Osfala/, 'pend1'],
  [/Haunted Grove Stump/, 'bracelet'], [/Irene the Witch/, 'bracelet'], [/Runaway/, 'bracelet'], [/Blacksmith \(Lorule\)/, 'ore:4,bracelet'], [/Thief Girl/, 'bracelet,sword:2'], [/Misery Mire Ledge/, 'bracelet,sandrod,sword:2'], [/Bouldering Guy/, 'glove,bracelet,bottle'], [/Floating Island/, 'glove,bracelet,sword:2'], [/Hyrule Castle\/Throne/, 'pend3,bracelet'], [/^Lorule Castle/, albwLC], [/Mother Maiamai's Item Upgrades/, 'pouch'],
];
const tloz = [[/Overworld\/.*(White|2nd) Sword|White Sword/i, 'hc:2'], [/Magical Sword|Master Sword/i, 'hc:9'], [/^Secret Rupees/, false]];
const mmH = [[/Win All Days/, ''], [/King Song/, 'sonata,magic,bow,firearrow,lightarrow,hookshot,epona,gibdo/sonata,magic,bow,firearrow,lightarrow,hookshot,epona,garo'], [/Link Trial\/Heart Piece/, 'sword,bombchu,hookshot,bow,oath,odolwa,goht,gyorg,twinmold'], [/Trade All Masks/, false]];

const oot = [[/Trade Claim Check/, 'claim']];
const ooa = [[/Crescent Island: Seed Tree/, false]];
const oos = [[/See Your Companion|Shield the Scrub|Serenade the Scrub|Reach the Rupee Room|Medusa Head|Changing Seasons/, false]];
const tmc = [[/Crenel - Mines( - Melari|\/Melari)/, 'grip,bombs'], [/Pull the Pedestal/, false]];

const tp = [[/^Exterior/, false]];

// Dungeons, die im Paket doppelt stehen (Übersicht und eigene Karte): die Übersicht zeigt dann nur Verweise
const tlozDoppelt = Object.fromEntries(['Eagle Dungeon (D1)', 'Moon (D2)', 'Manji (D3)', 'Snake (D4)', 'Lizard (D5)', 'Dragon (D6)', 'Demon (D7)', 'Lion (D8)', 'Death Mountain (D9)'].map(n => ['Overworld/' + n, n.replace(/[()]/g, '\\$&') + '/']));
const bleibt = /^(Reward|First Gibdos|Other Gibdos|Vaati)$/;
const tmcDoppelt = { DeepWoods: ['Deepwoods - ', bleibt], 'Cave Of Flame': ['Cave Of Flame - ', bleibt], Fortress: ['Fortress - ', bleibt], Palace: ['Palace - ', bleibt], Droplet: ['Droplet - ', bleibt], 'Royal Crypt': ['Crypt - ', bleibt], DHC: ['Dark Hyrule Castle - ', bleibt] };

// Startausrüstung, die Randomizer-Regeln verschweigen: erster Treffer gilt
const grund = {
  ww: [[/Outset Island\/(Underneath|Mesa)/, null], [/Windfall Island|Forsaken Fortress/, 'sword'], [/^Dragon Roost Cavern/, 'sword,sail,bottle'], [/./, 'sword,sail']],
  mm: [[/Happy Mask|Clock Tower Platform|Stray Fairy \(Clock|Clock Town Business Scrub|Deku Playground|Astral Observatory|Top of Clock Tower|Tree Heart Piece/, null], [/./, 'healing']],
};

module.exports = { grund, tp, oot, ooa, oos, tmc, und, sammeln: { alttp: G7, tloz: tlozDoppelt, tmc: tmcDoppelt }, alttp, ladx, ss, fsa, albw, tloz, mm: mmH };
