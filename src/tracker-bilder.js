// Original-Symbole aus den Spielen für den Item-Tracker. Hier stehen nur die Dateinamen: Die Bilder selbst (Nintendo-Material) lädt der Launcher
// beim Einschalten des Trackers vom Zelda-Wiki auf den PC des Benutzers (Ordner PopTracker\b2f-symbole), sie gehören nicht ins Projekt.
// Liste je Spiel: "id=Bild" oder je Stufe "id=Bild 1|Bild 2" (fehlende Stufen nehmen das letzte Bild). Der Dateiname ist vor + Bild + nach;
// mit „!“ davor steht er vollständig da, mit „@“ ebenso, dann ist es ein Foto und wird quadratisch zugeschnitten, mit „#“ kommt das Bild aus dem PopTracker-Paket, von dem auch die Karte stammt. Was hier fehlt oder sich nicht laden lässt, bekommt das selbst gezeichnete Symbol (tracker-icons.js).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), fsp = fs.promises;

const OOT = { vor: "OoT ", nach: " Icon", b: `
ksword=Kokiri Sword;dekushield=Deku Shield;hyliashield=Hylian Shield;msword=Master Sword;bsword=Giant's Knife;gtunic=Goron Tunic;ztunic=Zora Tunic;ironboots=Iron Boots;hoverboots=Hover Boots;mshield=Mirror Shield
slingshot=Fairy Slingshot;bombs=Bomb Bag|Big Bomb Bag|Biggest Bomb Bag;boomerang=Boomerang;ocarina=Fairy Ocarina;ootime=Ocarina of Time;bow=Fairy Bow|Big Quiver|Biggest Quiver;hookshot=Hookshot|Longshot;hammer=Megaton Hammer
lens=Lens of Truth;bombchu=Bombchu;beans=Magic Bean;firearrow=Fire Arrow;icearrow=Ice Arrow;lightarrow=Light Arrow;din=Din's Fire;farore=Farore's Wind;nayru=Nayru's Love;magic=!OoT Magic Jar Model|!OoT Magic Jar Model 2
ddef=Heart Container;strength=Goron's Bracelet|Silver Gauntlets|Golden Gauntlets;scale=Silver Scale|Golden Scale;wallet=Adult's Wallet|Giant's Wallet;bulletbag=Bigger Bullet Bag|Biggest Bullet Bag;sticks=Deku Stick;nuts=Deku Nut
agony=Stone of Agony;bottle=Bottle;emerald=Spiritual Stone of the Forest;ruby=Spiritual Stone of Fire;sapphire=Spiritual Stone of Water;zletter=Zelda's Letter;letter=!OoT Ruto's Letter Icon 2;gcard=Gerudo Token
lightmed=Light Medallion;forestmed=Forest Medallion;firemed=Fire Medallion;watermed=Water Medallion;shadowmed=Shadow Medallion;spiritmed=Spirit Medallion
lullaby=#images/items/zeldas_lullaby;epona=#images/items/eponas_song;saria=#images/items/sarias_song;sun=#images/items/suns_song;sot=#images/items/song_of_time;storms=#images/items/song_of_storms;minuet=#images/items/minuet_of_forest;bolero=#images/items/bolero_of_fire;serenade=#images/items/serenade_of_water;nocturne=#images/items/nocturne_of_shadow;requiem=#images/items/requiem_of_spirit;prelude=#images/items/prelude_of_light
egg=Weird Egg;cojiro=Cojiro;oddmush=Odd Mushroom;oddpotion=Odd Potion;saw=Poacher's Saw;brokensword=Broken Goron's Sword;rezept=Prescription;frog=Eyeball Frog;drops=World's Finest Eye Drops;claim=Claim Check
keaton=Keaton Mask;skullmask=Skull Mask;spooky=Spooky Mask;bunny=Bunny Hood;truthmask=Mask of Truth;hc=Heart Container;hp=Piece of Heart;skull=Token;poes=Big Poe Soul;spiritaccess=@OoT Desert Colossus;scarecrow=!OoT Scarecrow Model;bosscave=@OoT3D Boss Challenge;win=!OoT Ganon Model` };
const MM = { vor: "MM ", nach: " Icon", b: `
ocarina=!OoT Ocarina of Time Icon;time=#images/equipment/song_time;healing=#images/equipment/song_healing;deku=Deku Mask;goron=!OoT Goron Mask Icon;zora=Zora Mask;fierce=Fierce Deity's Mask;sonata=!OoT Minuet of Forest Icon;lullaby=!OoT Bolero of Fire Icon;epona=#images/equipment/song_epona;soaring=#images/equipment/song_soaring;storms=#images/equipment/song_storms;bossanova=!OoT Serenade of Water Icon;elegy=!OoT Requiem of Spirit Icon;oath=!OoT Nocturne of Shadow Icon
sword=Kokiri Sword|Razor Sword|Gilded Sword;bow=Hero's Bow|!OoT Big Quiver Icon|Largest Quiver;bombs=Bomb Bag|Big Bomb Bag|Biggest Bomb Bag;pictobox=Pictograph Box;beans=!OoT Magic Bean Icon;bombchu=!OoT Bombchu Icon;lens=!OoT Lens of Truth Icon;keg=Powder Keg;firearrow=!OoT Fire Arrow Icon;icearrow=!OoT Ice Arrow Icon;lightarrow=!OoT Light Arrow Icon
hookshot=Hookshot;gfsword=Great Fairy's Sword;mshield=Mirror Shield;bottle=!OoT Bottle Icon;odolwa=Odolwa's Remains;goht=Goht's Remains;gyorg=Gyorg's Remains;twinmold=Twinmold's Remains;hot=Hot Spring Water
postman=Postman's Hat;allnight=All-Night Mask;blast=Blast Mask;stone=Stone Mask;gfmask=Great Fairy's Mask;keaton=Keaton Mask;bremen=Bremen Mask;bunny=!OoT Bunny Hood Icon;dongero=Don Gero's Mask;scents=Mask of Scents;romani=Romani's Mask;circus=Circus Leader's Mask;kafei=Kafei's Mask;letter=Letter to Kafei;pendant=Pendant of Memories
couple=Couple's Mask;truth=!OoT Mask of Truth Icon;kamaro=Kamaro's Mask;gibdo=Gibdo Mask;garo=Garo's Mask;captain=Captain's Hat;giant=Giant's Mask;wallet=!OoT Adult's Wallet Icon|!OoT Giant's Wallet Icon;ddef=#images/equipment/double_defense;notebook=Bombers' Notebook;hc=!OoT Heart Container Icon;townfairy=!MM3D Stray Fairy Icon;frogs=!MM3D Frog 1 Icon;fairy1=Fairy;fairy2=Fairy;fairy3=Fairy;fairy4=Fairy;magic=#images/equipment/magic1|#images/equipment/magic2;hp=#images/equipment/heart_piece;spin=#images/equipment/spin_attack;owls=#images/icons/gossip_stone;swampskull=!OoT Token Icon;oceanskull=!OoT Token Icon;maps=!OoT Dungeon Map Icon;allmasks=!MM Moon Child Model;fish=!MM3D Fishing Hole Pass Icon;win=!MM Majora's Mask Model` };
const TP = { vor: "TP ", nach: " Icon", b: `
sword=Wooden Sword|Ordon Sword|Master Sword|Master Sword;shield=Ordon Shield|Hylian Shield;zarmor=Zora Armor;marmor=Magic Armor;boots=Iron Boots;slingshot=Slingshot;lantern=Lantern;rod=!TP Fishing Rod Sprite;earring=Coral Earring;galeboom=Gale Boomerang;bow=Hero's Bow|Big Quiver|Giant Quiver;hawkeye=Hawkeye
bombs=Bomb Bag;bombbig=Giant Bomb Bag;clawshot=Clawshot|Double Clawshots;spinner=Spinner;ballchain=Ball and Chain;dominion=Dominion Rod|!TP Dominion Rod Icon 2;crystal=Wolf Link;flute=Horse Call;bottle=!TP Empty Bottle Sprite;gorons=Goron Mines Big Key;memo=Ashei's Sketch;letter=Letter;skybook=Ancient Sky Book;skychars=Ancient Sky Book;malo=Silver Rupee
forest1=#images/Items/FusedShadows;fire2=#images/Items/FusedShadows;water3=#images/Items/FusedShadows;mirror=Mirror Shard;tears=Vessel of Light;wallet=Big Wallet|Giant Wallet;skills=Hidden Skill;hc=Heart Container;hp=Piece of Heart;souls=Poe Soul;bugs=Male Beetle;sols=!TP Sol Model;ghostlantern=!TPHD Ghost Lantern Icon;stamps=!TPHD Happy Link Stamp Icon;wolfcave=@TPHD Howling Wolf Link;win=!TP Ganondorf Model` };
const TWW = { vor: "TWW ", nach: " Icon", b: `
sword=Hero's Sword|Master Sword Powerless|Master Sword Half|Master Sword;shield=Hero's Shield|Mirror Shield;charm=Hero's Charm;bracelet=Power Bracelets;ironboots=Iron Boots;marmor=Magic Armor;telescope=Telescope;tuner=Tingle Tuner;wand=Wind Waker;sail=Sail;picto=Picto Box|Deluxe Picto Box;bag1=Spoils Bag;bag2=Bait Bag;bag3=Delivery Bag
grapple=Grappling Hook;leaf=Deku Leaf;boomerang=Boomerang;bombs=Bomb;bow=Hero's Bow|Fire and Ice Arrows|Light Arrow;hammer=Skull Hammer;hookshot=Hookshot;bottle=Empty Bottle;joy=Joy Pendant;pearl1=Din's Pearl;pearl2=Farore's Pearl;pearl3=Nayru's Pearl;medli=!TWW Medli TT Sprite;makar=!TWW Makar TT Sprite
trichart=Triforce Chart;triforce=Triforce of Courage;wallet=Wallet Upgrade 1|Wallet Upgrade 2;quiver=Quiver Upgrade 1|Quiver Upgrade 2;bombbag=Bomb Bag Upgrade 1|Bomb Bag Upgrade 2;crests=Knight's Crest;hc=Heart Container;hp=Piece of Heart;charts=Area Map;tcharts=Treasure Chart;songwind=#images/items/song0;songstorm=#images/items/song1;songcmd=#images/items/song2;songearth=#images/items/song3;songaria=#images/items/song4;songpass=#images/items/song5;tower=!TWW Servant of the Tower TT Sprite;magic=!TWW Magic Jar Model;spin=@TWW Hurricane Spin;figures=!TWW Carlov the Sculptor Figurine Model;swiftsail=!TWWHD Swift Sail Icon;tinglebottle=!TWWHD Tingle Bottle Icon;win=!TWW Ganondorf Model` };
const SPIELE = {
  "Ocarina of Time": OOT, "Ocarina of Time 3D": OOT, "Majora’s Mask": MM, "Majora’s Mask 3D": MM, "Twilight Princess": TP, "Twilight Princess HD": TP, "The Wind Waker": TWW, "The Wind Waker HD": TWW,
  "The Legend of Zelda": { vor: "TLoZ ", nach: " Sprite", b: `
sword=Sword|White Sword|Magical Sword;ring=Blue Ring|Red Ring;shield=Magical Shield;bracelet=Power Bracelet;letter=Letter;boomerang=Boomerang|Magical Boomerang;bow=Bow;arrow=Arrow|Silver Arrow;candle=Blue Candle|Red Candle;bombs=Bomb;bombup=Bomb;raft=Raft;ladder=Stepladder;flute=Flute;wand=Magical Rod;bait=Food;book=Book of Magic;key=Magical Key
t1=Triforce Shard;t2=Triforce Shard;t3=Triforce Shard;t4=Triforce Shard;t5=Triforce Shard;t6=Triforce Shard;t7=Triforce Shard;t8=Triforce Shard;l9=Triforce Shard;hc=Heart Container;win=Ganon;quest2=Princess Zelda` },
  "Zelda II: The Adventure of Link": { vor: "TAoL ", nach: " Sprite", b: `
shield=Link Shield;fairy=Fairy;candle=Candle;hammer=Hammer;glove=Handy Glove;raft=Raft;boots=Boots;flute=Flute;cross=Cross;key=Magical Key;trophy=Trophy;medicine=Water of Life;child=Child;downstab=Link Downward Thrust;upstab=Link Jump Thrust
p1=Crystal;p2=Crystal;p3=Crystal;p4=Crystal;p5=Crystal;p6=Crystal;hc=Bowl of Hearts;mc=Magic Container;win=Link's Shadow;jump=Link Jump Thrust;life=!TLoZ Heart Sprite;fire=Fire Bago-Bago;reflect=Magical Shield;spell=Bot;thunder=Thunderbird;mirror=@TAoL Link Getting Mirror;water=!TLoZ 2nd Potion Sprite;atk=Magical Sword;mag=Magic Jar Blue;lif=!TLoZ LIFE Heart Container Sprite` },
  "A Link to the Past": { vor: "ALttP ", nach: " Sprite", b: `
sword=Fighter's Sword|Master Sword|Master Sword Lv2|Master Sword Lv3;shield=Fighter's Shield|Red Shield|Mirror Shield;armor=Blue Mail|Red Mail;glove=Power Glove|Titan's Mitt;boots=Pegasus Shoes;flippers=Zora's Flippers;moonpearl=Moon Pearl;bow=Bow|Silver Arrow;boomerang=Boomerang|Magical Boomerang;hookshot=Hookshot;bombs=Bomb
mushroom=Mushroom;powder=Magic Powder;firerod=Fire Rod;icerod=Ice Rod;bombos=Bombos Medallion;ether=Ether Medallion;quake=Quake Medallion;lamp=Lamp;hammer=Magic Hammer;shovel=Shovel|Flute;net=Bug Catching Net;book=Book of Mudora;somaria=Cane of Somaria;byrna=Cane of Byrna;cape=Magic Cape;mirror=Magic Mirror;flute2=Bird;bigbomb=Super Bomb;bottle=Magic Bottle
halfmagic=Magical Decanter;pendant1=Pendant of Courage;pendant2=Pendant of Power;pendant3=Pendant of Wisdom;agahnim=Agahnim;crystal=Crystal;hc=Heart Container;hp=Piece of Heart;bombcap=Bombs 10;arrowcap=Arrows 10;win=Ganon` },
  "Link’s Awakening": { vor: "LA ", nach: " Sprite", b: `
shield=#images/key_items/shield|#images/key_items/shield_2;sword=#images/key_items/sword|#images/key_items/sword_2;bracelet=#images/key_items/bracelet|#images/key_items/bracelet_2;feather=#images/key_items/feather;boots=#images/key_items/boots;flippers=#images/key_items/flippers;powder=#images/key_items/powder;mushroom=#images/key_items/toadstool;bombs=#images/key_items/bomb;shovel=#images/key_items/shovel;bow=#images/key_items/bow;hookshot=#images/key_items/hookshot;rod=#images/key_items/rod;ocarina=#images/key_items/ocarina;boomerang=#images/key_items/boomerang;toadstool=Magnifying Lens
ballad=#images/key_items/marin;mambo=Manbo;frogsong=#images/key_items/frog;tailkey=#images/keys/tail_key;bowwow=#images/key_items/bowwow;leaves=#images/currency/leaf;slimekey=#images/keys/slime_key;marin=#images/key_items/marin;anglerkey=#images/keys/angler_key;facekey=#images/keys/face_key;rooster=#images/key_items/rooster;birdkey=#images/keys/bird_key;trade=#images/trade/yoshi_doll;i1=#images/dungeon/full_moon_cello;i2=#images/dungeon/conch_horn;i3=#images/dungeon/sea_lilys_bell;i4=#images/dungeon/surf_harp;i5=#images/dungeon/wind_marimba;i6=#images/dungeon/coral_triangle;i7=#images/dungeon/organ_of_evening_calm;i8=#images/dungeon/thunder_drum
bagup=Mad Batter;hc=!LADX Heart Container Sprite;hp=!OoS Piece of Heart Sprite;shell=#images/currency/seashell;win=Wind Fish;tunic=!LADX Link Wearing Red Clothes Sprite;photos=!LADX Photographer Sprite` },
  "Oracle of Seasons": { vor: "OoS ", nach: " Sprite", b: `
sword=Wooden Sword|Noble Sword;shield=Wooden Shield|Iron Shield|Mirror Shield;bracelet=Power Bracelet;flippers=Zora's Flippers;feather=Roc's Feather|Roc's Cape;satchel=Seed Satchel;bombs=Bomb;rod=Rod of Seasons;shovel=Shovel;boomerang=Boomerang|Magical Boomerang;slingshot=Slingshot|Hyper Slingshot;magnet=Magnetic Glove North;flute=Strange Flute
gasha=!OoS Gasha Seed Sprite;winter=Spirit of Winter;summer=Spirit of Summer;spring=Spirit of Spring;autumn=Spirit of Autumn;ember=Ember Seed;mystery=Mystery Seed;scent=Scent Seed;pegasus=Pegasus Seed;gale=Gale Seed;gnarledkey=Gnarled Key;gloves=!OoA Ricky's Gloves Sprite;floodkey=Floodgate Key;starore=Star-Shaped Ore;ribbon=Ribbon;card=Member's Card;plaque=Master's Plaque;banana=Spring Banana;dragonkey=Dragon Key
redore=Red Ore;blueore=Blue Ore;hardore=Hard Ore;jmap=Treasure Map;jewel1=Round Jewel;jewel2=Pyramid Jewel;jewel3=Square Jewel;jewel4=X-Shaped Jewel;rustybell=Rusty Bell;piratebell=Pirate's Bell;trade=Cuccodex;e1=Fertile Soil;e2=Gift of Time;e3=Bright Sun;e4=Soothing Rain;e5=Nurturing Warmth;e6=Blowing Wind;e7=Seed of Life;e8=Changing Seasons
makuseed=Huge Maku Seed;ringbox=Ring Box L-1|Ring Box L-2|Ring Box L-3;hc=!LADX Heart Container Sprite;hp=Piece of Heart;rings=Red Ring;linked=Zelda;win=Onox;jewels=#images/items/jewelall` },
  "Oracle of Ages": { vor: "OoA ", nach: " Sprite", b: `
sword=!OoS Wooden Sword Sprite|!OoS Noble Sword Sprite;shield=!OoS Wooden Shield Sprite|!OoS Iron Shield Sprite|!OoS Mirror Shield Sprite;bracelet=!OoS Power Bracelet Sprite|Power Glove;feather=!OoS Roc's Feather Sprite;flippers=!OoS Zora's Flippers Sprite|Mermaid Suit;shovel=!OoS Shovel Sprite;satchel=!OoS Seed Satchel Sprite;bombs=!OoS Bomb Sprite;harp=Harp of Ages|Tune of Currents|Tune of Ages;shooter=Seed Shooter;hook=Switch Hook|Switch Hook;somaria=Cane of Somaria;boomerang=!OoS Boomerang Sprite;flute=!OoS Strange Flute Sprite
gasha=!OoS Gasha Seed Sprite;ember=!OoS Ember Seed Sprite;mystery=!OoS Mystery Seed Sprite;scent=!OoS Scent Seed Sprite;pegasus=!OoS Pegasus Seed Sprite;gale=!OoS Gale Seed Sprite;gravekey=Graveyard Key;rope=Cheval Rope;rickyglove=Ricky's Gloves;islandchart=Island Chart;raft=Raft;seedling=Scent Seedling;crackednut=Cracked Tuni Nut;tuninut=Tuni Nut;bombflower=Bomb Flower;crownkey=Crown Key;emblem=Brother Emblem;lavajuice=Lava Juice;goronade=Goronade
oldmermaid=Old Mermaid Key;mermaidkey=Mermaid Key;libkey=Library Key;bookseals=Book of Seals;fairypowder=!OoA Fairy Powder Sprite;potion=!OoS Magic Potion Sprite;zoraking=King Zora (Present);zorascale=Zora Scale;eyeball=Tokay Eyeball;slate=Slate;trade=Poe Clock;e1=Eternal Spirit;e2=Ancient Wood;e3=Echoing Howl;e4=Burning Flame;e5=Sacred Soil;e6=Lonely Peak;e7=Rolling Sea;e8=Falling Star
makuseed=Huge Maku Seed;ringbox=!OoS Ring Box L-1 Sprite|!OoS Ring Box L-2 Sprite|!OoS Ring Box L-3 Sprite;hc=!LADX Heart Container Sprite;hp=!OoS Piece of Heart Sprite;rings=!OoS Red Ring Sprite;linked=!OoS Zelda Sprite;win=Veran` },
  "The Minish Cap": { vor: "TMC ", nach: " Sprite", b: `
sword=Smith's Sword|White Sword|White Sword (Two Elements)|White Sword (Three Elements)|Four Sword;shield=Small Shield|Mirror Shield;jar=Gust Jar;lantern=Flame Lantern;cane=Cane of Pacci;bombs=Bomb|Remote Bomb;bow=Bow|Bow of Light;boomerang=Boomerang|Magical Boomerang;mitts=Mole Mitts;cape=Roc's Cape;boots=Pegasus Boots;ocarina=Ocarina of Wind;grip=Grip Ring;glove=Power Bracelets;flippers=Flippers
wakeshroom=Wake-Up Mushroom;books=A Hyrulean Bestiary;gravekey=Graveyard Key;earth=Earth Element;fire=Fire Element;water=Water Element;wind=Wind Element;bottle=Empty Bottle;wallet=Wallet;bombbag=Bomb Bag;quiver=Quiver;skills=Tiger Scroll;butter1=Joy Butterfly;butter2=Joy Butterfly;butter3=Joy Butterfly;kinstone=Kinstone Bag;goron=Goron Digger;tingle=Tingle Trophy;medal=Carlov Medal
hc=Heart Container;hp=Piece of Heart;fusions=Gold Kinstone;figures=Mysterious Shell;crests=Wind Crest;win=Vaati` },
  "Four Swords": { vor: "FS ", nach: " Sprite", b: `
sword=Four Sword;bow=Bow;bombs=Bomb;boomerang=Boomerang;shield=Shield;boots=Pegasus Shoes;gnat=Gnat Hat;magnet=Magnetic Glove;cape=Roc's Cape;s1=!Silver Keys;s2=!Silver Keys;s3=!Silver Keys;g1=!Golden Keys;g2=!Golden Keys;g3=!Golden Keys;h1=!Hero's Keys;h2=!Hero's Keys;h3=!Hero's Keys;win=Vaati;palace=@FS Vaati's Palace;medal=!FS Medal of Courage` },
  "Four Swords Adventures": { vor: "FSA ", nach: " Sprite", b: `
bow=Bow;bombs=Bomb|Giant Bomb;boomerang=Boomerang;lamp=Lamp;hammer=Magic Hammer;shovel=Shovel;slingshot=Slingshot;firerod=Fire Rod;feather=Roc's Feather|Magic Cape;boots=Pegasus Boots;bracelet=Power Bracelet;fairy=Great Fairy;maidens=Blue Maiden;win=Ganon;w1=@FSA Lake Hylia;w2=@FSA Eastern Temple;w3=@FSA Death Mountain;w4=@FSA The Field;w5=@FSA Temple of Darkness;w6=@FSA Pyramid;w7=@FSA Frozen Hyrule;w8=@FSA Realm of the Heavens` },
  "Skyward Sword": { vor: "SS ", nach: " Icon", b: `
sword=Practice Sword|Goddess Sword|Goddess Longsword|Goddess White Sword|Master Sword|True Master Sword;shield=Wooden Shield|Iron Shield|Sacred Shield|Hylian Shield;cloth=Sailcloth;pouch=#assets/pouch;pouchup=#assets/pouch;flame1=#assets/swords/Farores_Flame;flame2=#assets/swords/Nayrus_Flame;flame3=#assets/swords/Dins_Flame;bottle=Empty Bottle;earrings=Fireshield Earrings;scale=Water Dragon's Scale;slingshot=Slingshot|Scattershot;beetle=Beetle|Hook Beetle|Quick Beetle|Tough Beetle;bombs=Bomb Bag;bellows=Gust Bellows;whip=Whip
bow=Wooden Bow|Iron Bow|Sacred Bow;clawshot=Clawshots;net=Bug Net|Big Bug Net;harp=Goddess's Harp;mitts=Digging Mitts;goldmitts=Mogma Mitts;rattle=Rattle;song1=!SS Ballad of the Goddess Sprite;song2=!SS Farore's Courage Sprite;song3=!SS Nayru's Wisdom Sprite;song4=!SS Din's Power Sprite;songhero=!SS Song of the Hero Sprite;tablets=Amber Tablet;stonetrial=Stone of Trials;triforce=Triforce Piece
wallet=Medium Wallet|Big Wallet|Giant Wallet|Tycoon Wallet;hc=Life Medal;crystals=Gratitude Crystal;cubes=Goddess Cube;bugs=Blessed Butterfly;treasures=Treasure;t1=@SS Skyview Temple;t2=@SS Earth Temple;t3=@SS Lanayru Mining Facility;hp=!SS Piece of Heart Model;win=!SS Demise Model` },
  "Phantom Hourglass": { vor: "PH ", nach: " Icon", b: `
sword=Oshus's Sword|Phantom Sword;shield=Wooden Shield;hourglass=Phantom Hourglass Collection 10;boomerang=Boomerang;shovel=Shovel;bombs=Bomb;bow=Bow;bombchu=Bombchu;grapple=Grappling Hook;hammer=Hammer;cannon=Cannon;cyclone=Cyclone;rod=Big Catch Lure;sunkey=Sun Key;ghostkey=Ghost Key;necklace=Regal Necklace;kingkey=King's Key;blade=Sword Blade
spirit1=Spirit of Power;spirit2=Spirit of Wisdom;spirit3=Spirit of Courage;metal1=Crimsonine;metal2=Azurine;metal3=Aquanine;quiver=Quiver 30|Quiver 50;bombbag=Bomb Bag 20|Bomb Bag 30;bchubag=Bombchu Bag 20|Bombchu Bag 30;gemp=Power Gem;gemw=Wisdom Gem;gemc=Courage Gem;tmaps=Treasure Map;fish=Skippyjack;arm=!PH Salvage Arm Model;chart1=@PH Southwestern Sea Chart;chart2=@PH Northwestern Sea Chart;chart3=@PH Southeastern Sea Chart;chart4=@PH Northeastern Sea Chart;hc=!PH Heart Container Model;win=!PH Bellum Model` },
  "Spirit Tracks": { vor: "ST ", nach: " Icon", b: `
sword=Recruit's Sword|Lokomo Sword;shield=Shield|Shield of Antiquity;cloth=Engineer's Clothes;scroll=Swordsman's Scroll 1|Swordsman's Scroll 2;flute=Spirit Flute Collection;whirl=Whirlwind;boomerang=Boomerang;bombs=Bomb Bag|Medium Bomb Bag|Big Bomb Bag;whip=Whip;bow=Bow|Quiver 20|Quiver 50;sandwand=Sand Wand;lightbow=Bow of Light;compass=Compass of Light;cannon=Cannon;freight=Freight Car;net=Rabbit Net
rail1=Rail Map;rail2=Rail Map;rail3=Rail Map;rail4=Rail Map;rail5=Rail Map;r1=Forest Seal;r2=Snow Seal Collection;r3=Ocean Seal Collection;r4=Fire Seal Collection;r5=Sand Seal Collection;songs=Song of Awakening;gems=Tear of Light;rabbits=Rabbit;stamps=Stamp Book;treasures=Treasures;parts=Engine;duets=!ST Song of Restoration;hc=!PH Heart Container Model;win=!ST Malladus Model` },
  "A Link Between Worlds": { vor: "ALBW ", nach: " Icon", b: `
sword=Forgotten Sword|Master Sword|Master Sword Lv2|Master Sword Lv3;shield=Shield|Hylian Shield;mail=Blue Mail|Red Mail;glove=Power Glove|Titan's Mitt;flippers=Zora's Flippers;boots=Pegasus Boots;bracelet=Ravio's Bracelet Active;scroll=Stamina Scroll;spin=Great Spin;lightbow=Bow of Light;bow=Bow|Nice Bow;boomerang=Boomerang|Nice Boomerang;hookshot=Hookshot|Nice Hookshot;bombs=Bomb|Nice Bomb;hammer=Hammer|Nice Hammer
firerod=Fire Rod|Nice Fire Rod;icerod=Ice Rod|Nice Ice Rod;tornado=Tornado Rod|Nice Tornado Rod;sandrod=Sand Rod|Nice Sand Rod;lamp=Lamp|Super Lamp;net=Net|Super Net;bell=#images/items/bell;pouch=#images/items/pouch;hc=#images/junk/heart_container;glasses=Hint Glasses;bottle=Bottle;pend1=Pendant of Courage;pend2=Pendant of Wisdom;pend3=Pendant of Power;sage=Sage Impa;osfala=Sage Osfala;ore=Master Ore;hp=Three Quarters Piece of Heart;maiamai=Lost Maiamai;sages=!ALBW Ravio Symbol;win=!ALBW Yuga Ganon Model` },
  "Tri Force Heroes": { vor: "TFH ", nach: " Icon", b: `
bow=Bow;bombs=Bomb;grip=Gripshot;boomerang=Boomerang;jar=Gust Jar;waterrod=Water Rod;firegloves=Fire Gloves;hammer=Magic Hammer;challenge=Friendly Token;costumes=Hero's Tunic;materials=Hytopian Silk;win=Lady's Ensemble;w1=@TFH Coliseum Woodlands Thumbnail;w2=@TFH Coliseum Riverside Thumbnail;w3=@TFH Coliseum Volcano Thumbnail;w4=@TFH Coliseum Ice Cavern Thumbnail;w5=@TFH Coliseum Fortress Thumbnail;w6=@TFH Coliseum The Dunes Thumbnail;w7=@TFH Coliseum The Ruins Thumbnail;w8=@TFH Coliseum Sky Realm Thumbnail;den=@TFH Den of Trials` },
  "Breath of the Wild": { vor: "BotW ", nach: " Icon", b: `
bombs=Remote Bomb;magnet=Magnesis;stasis=Stasis;cryo=Cryonis;glider=Paraglider;camera=Camera;upgrades=Remote Bomb +;sensor=Sheikah Sensor;msword=Master Sword;mswordup=True Master Sword;hshield=Hylian Shield;lightbow=Bow of Light;bike=Master Cycle Zero;warm=Snowquill Tunic;zora=Zora Armor;fire=Flamebreaker Armor;gerudo=Gerudo Veil;climb=Climbing Gear;barbar=Barbarian Armor;stealth=Stealth Chest Guard
mipha=Mipha's Grace;daruk=Daruk's Protection;revali=Revali's Gale;urbosa=Urbosa's Fury;helm=Thunder Helm;ballad=Picture of the Champions;shrines=Shrine;hearts=Heart Container;stamina=Stamina Vessel;towers=Tower;korok=Korok Seed;dlcshrines=Spirit Orb;castle=@BotW Hyrule Castle;memories=@BotW Captured Memories;fairies=!BotW Cotera Model;squests=!BotW Main Quest Sprite;quests=!BotW Main Quest Sprite;win=!BotW Calamity Ganon Model` },
  "Freshly-Picked Tingle’s Rosy Rupeeland": { vor: "FPTRR ", nach: " Sprite", b: `
shovel=Shovel;ocarina=Bone Ocarina;jar=Empty Jar;rupeekey=Rupee Key;pirate=Stalfos Pirate;deku=Deku's Heir;insect=Insect Head;desma=Desma Bear;fairy=Pinkle (Fairy Form);auros=Hometown Prairie;goods=Rupee Poster;win=Uncle Rupee (Boss)` },
  "Tingle’s Balloon Trip of Love": { vor: "RTBToL ", nach: " Sprite", b: `kakashi=Kakashi;buriki=!RTBToL Buriki Artwork;ladies=@RTBToL Tingle and Iona date;pad=!RTBToL DS Game Icon;win=@RTBToL Page 1 Tingle Sleeping` },
};

// { id: [Dateiname je Stufe] } für ein Spiel; „#“ und „@“ bleiben vorn stehen
function liste(name) {
  const S = SPIELE[name], out = {}; if (!S) return out;
  S.b.trim().split(/[;\n]/).forEach(t => { const i = t.indexOf("="); out[t.slice(0, i)] = t.slice(i + 1).split("|").map(b => (b[0] === "!" ? b.slice(1) : b[0] === "#" || b[0] === "@" ? b : S.vor + b + S.nach) + ".png"); });
  return out;
}
const dateien = name => [...new Set(Object.values(liste(name)).flat())];

let H; // Helfer: dir() -> Ordner, download(key, url, datei, titel), quelle(name) -> { gh, stand } vom Kartenpaket
const init = h => { H = h; };
const kurz = s => crypto.createHash("md5").update(s).digest("hex");
const datei = f => path.join(H.dir(), kurz(f) + ".png"); // gleiche Bilder (z. B. in der Neuauflage) liegen nur einmal da
function adresse(name, f) {
  if (f[0] === "#") { const q = H.quelle(name); return "https://raw.githubusercontent.com/" + q.gh + "/" + q.stand + "/" + f.slice(1).split("/").map(encodeURIComponent).join("/"); }
  const n = f.replace(/^@/, "").replace(/ /g, "_"), h = kurz(n); return "https://cdn.wikimg.net/en/zeldawiki/images/" + h[0] + "/" + h.slice(0, 2) + "/" + encodeURIComponent(n);
}
const stand = name => kurz(dateien(name).join("\n")), marke = name => path.join(H.dir(), "fertig-" + kurz(name) + ".txt");
const da = name => { try { return fs.readFileSync(marke(name), "utf8") === stand(name); } catch (e) { return false; } };
const braucht = name => !!SPIELE[name] && !da(name);
const istBild = b => b.length > 8 && b.readUInt32BE(0) === 0x89504E47;
const laeuft = new Map();
function holen(name, key) {
  if (!braucht(name)) return Promise.resolve();
  if (!laeuft.has(name)) laeuft.set(name, (async () => {
    try {
      const L = dateien(name).filter(f => !fs.existsSync(datei(f))); let fehler = null, n = 0;
      await fsp.mkdir(H.dir(), { recursive: true });
      const hol = async f => {
        const neu = datei(f) + "." + kurz(name).slice(0, 6) + ".neu";
        try {
          await H.download(key, adresse(name, f), neu, "die Symbole (" + ++n + " von " + L.length + ")");
          if (istBild(await fsp.readFile(neu))) await fsp.rename(neu, datei(f)); else throw new Error("kein Bild erhalten");
        } catch (e) { await fsp.rm(neu, { force: true }).catch(() => {}); if (!/HTTP (404|410)/.test(e.message)) fehler = e; } // gibt es das Bild nicht mehr, bleibt das gezeichnete
      };
      const reihe = L.slice(); await Promise.all(Array.from({ length: 6 }, async () => { while (reihe.length) await hol(reihe.shift()); }));
      if (fehler) throw fehler; await fsp.writeFile(marke(name), stand(name));
    } finally { laeuft.delete(name); }
  })());
  return laeuft.get(name);
}
// Was schon auf der Platte liegt: { bilder: { Dateiname: Bytes }, liste: { id: [Dateiname je Stufe] } }
async function fuer(name) {
  const bilder = {}, L = liste(name); await Promise.all(dateien(name).map(async f => { try { bilder[f] = await fsp.readFile(datei(f)); } catch (e) {} }));
  return { bilder, liste: L };
}
module.exports = { init, liste, dateien, holen, braucht, fuer, SPIELE };
