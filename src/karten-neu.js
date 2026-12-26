// Neuauflagen, in denen Fundorte anders sind als im Original: Majora’s Mask 3D und The Wind Waker HD. Sie benutzen die Karten des Originals (karten/<spiel>.json), hier steht nur, was sich ändert.
// Quellen: Zelda Dungeon Wiki (MM3D, Stone Mask, Mystery Milk, WWHD, Triforce Chart), Zelda Central, Prima Games. Mitgelesen wird bei beiden nicht, darum fallen die Stellen im Spielstand (merker) weg.
"use strict";
// weg: Fundorte, die es nicht mehr gibt. inhalt: dort liegt etwas anderes. regel: andere Regel für einen Ort. neu: [Name, Karte, x, y, Regel, Item] wie „zusatz“ in den Karten
const SEE = "The Great Sea/", ALT = "The Great Sea (Deprecated)/", TRI = "Triforce Salvaging/", MMT = "Dungeons/Inverted Stone Tower Temple/";
const SCHATZ = "grapple,sail,sword,tcharts";
const ANDERS = {
  "Majora’s Mask 3D": {
    weg: ["Ikana/Road to Ikana Stone Soldier/Stone Soldier", "Southern Swamp/Southern Swamp Song Tablet/Song of Soaring Tablet"],
    inhalt: { "Ikana/Lower Graveyard/Day 3 Dampe Big Poe Chest": "hp", "Southern Swamp/Swamp Tourist Center/Boat Archery": "bottle", [MMT + "Eyegore Chest"]: "" },
    ohne: { [MMT + "Twinmold's Remains"]: "giant" }, // die Maske bekommt man erst im Kampf
    neu: [["Shiro (Stone Mask)", "pirates_fortress", 926, 498, "bottle,epona,healing,lens,magic,zora", "stone"], ["Kaepora Gaebora (Song of Soaring)", "overworld", 985, 712, "deku,healing", "soaring"],
      ["Gorman (Mystery Milk)", "clock_town", 800, 441, "circus,epona,healing", "bottle"]]
  },
  "The Wind Waker HD": {
    // fünf Triforce-Teile liegen dort, wo früher ihre Karten waren; an ihren alten Bergungsstellen liegen gewöhnliche Schätze
    weg: ["Gale Isle - Sunken Triforce 2", "Outset island - Sunken Triforce 4", "Southern Triangle Island - Sunken Triforce 6", "Seven-Star Isles - Sunken Triforce 7", "Two-Eye Reef - Sunken Triforce 8"].map(x => TRI + x + "/Salvage").concat(ALT + "Windfall Island - Long Sidequests/Lenzo's House - Bring Forest Firefly"),
    inhalt: { [SEE + "Overlook Island Sector/Overlook Island - Cave/"]: "triforce", [SEE + "Stone Watcher Island Sector/Stone Watcher Island - Cave/"]: "triforce", [SEE + "Private Oasis Sector/Private Oasis/Cabana Labyrinth - Upper Floor Chest"]: "triforce",
      [SEE + "Outset Island Sector/Outset Island/Savage Labyrinth - Floor 30"]: "triforce", [ALT + "Great Sea/Ghost Ship"]: "triforce", [SEE + "Outset Island Sector/Outset Island/Savage Labyrinth - Floor 50"]: "charm",
      [ALT + "Windfall Island - Long Sidequests/Mrs. Marie - Give 40 Joy Pendants"]: "tcharts", [ALT + "Windfall Island - Free/Jail - Tingle - First Gift"]: "tinglebottle", [ALT + "Windfall Island - Long Sidequests/Lenzo's House - Become Lenzo's Assistant"]: ["picto", 2] },
    neu: [["Two-Eye Reef - Sunken Treasure 46", "salvage", 388, 699, SCHATZ, "hp"], ["Gale Isle - Sunken Treasure", "salvage", 408, 41, SCHATZ, ""], ["Outset Island - Sunken Treasure", "salvage", 171, 738, SCHATZ, ""],
      ["Southern Triangle Island - Sunken Treasure", "salvage", 389, 499, SCHATZ, ""], ["Seven-Star Isles - Sunken Treasure", "salvage", 626, 41, SCHATZ, ""]]
  }
};
// Kartendaten D des Originals -> Kartendaten der Neuauflage
function anders(name, D) {
  const A = ANDERS[name]; if (!A) return D;
  const orte = { ...D.orte }, regeln = D.regeln.slice(), nr = t => { const i = regeln.indexOf(t); return i >= 0 ? i : regeln.push(t) - 1; }, da = p => { if (!(p in orte)) throw new Error("Fundort fehlt: " + p); return [].concat(orte[p]); };
  A.weg.forEach(p => { da(p); delete orte[p]; });
  Object.entries(A.inhalt).forEach(([p, i]) => { const [r] = da(p); orte[p] = i ? [r].concat(i) : r; });
  Object.entries(A.ohne || {}).forEach(([p, id]) => { const [r, ...x] = da(p); orte[p] = [nr(regeln[r].split("/").map(a => a.split(",").filter(t => t !== id).join(",")).join("/")), ...x]; });
  const neu = A.neu.map(([n, karte, x, y, r, id]) => [n, karte, x, y, nr(r), id, [n], 1, ""]);
  return { ...D, orte, regeln, merker: null, zusatz: (D.zusatz || []).map(z => z.slice(0, 8)).concat(neu) };
}
module.exports = { anders, ANDERS };
