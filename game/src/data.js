// Emberfall Tactics data: terrain, unit classes, abilities and the three
// hand-drawn missions. Everything here is original to this game.

export const COLS = 14;
export const ROWS = 10;

// Terrain: move = movement points to enter (99 = impassable),
// def = damage soaked, avo = evasion bonus, hit = accuracy bonus for a
// unit standing on it, heal = HP restored at the start of its side's turn.
export const TERRAIN = {
  ".": { name: "Meadow", move: 1, def: 0, avo: 0, hit: 0, heal: 0 },
  R: { name: "Road", move: 1, def: 0, avo: 0, hit: 5, heal: 0 },
  F: { name: "Pinewood", move: 2, def: 1, avo: 20, hit: 0, heal: 0 },
  H: { name: "High hill", move: 2, def: 1, avo: 10, hit: 15, heal: 0 },
  W: { name: "River", move: 99, def: 0, avo: 0, hit: 0, heal: 0 },
  B: { name: "Bridge", move: 1, def: 0, avo: 0, hit: 5, heal: 0 },
  T: { name: "Watchtower", move: 2, def: 2, avo: 15, hit: 10, heal: 3 },
  V: { name: "Village", move: 1, def: 1, avo: 10, hit: 0, heal: 4 },
  M: { name: "Crags", move: 99, def: 0, avo: 0, hit: 0, heal: 0 },
  S: { name: "Ash flats", move: 2, def: 0, avo: -10, hit: 0, heal: 0 },
};

// Weapon triangle: blade beats axe, axe beats lance, lance beats blade;
// bow and tome sit outside it and strike from range.
export const TRIANGLE = { blade: "axe", axe: "lance", lance: "blade" };

export const CLASSES = {
  blade: {
    title: "Blade", weapon: "blade", glyph: "sword", move: 5, minRange: 1, maxRange: 1,
    hp: 24, atk: 9, def: 5, spd: 8, skl: 9,
    ability: { name: "Whirlwind", kind: "whirl", cooldown: 3,
      text: "Hit every adjacent enemy for 70% damage." },
    blurb: "Fast duellist. Whirlwind punishes a crowd.",
  },
  lancer: {
    title: "Lancer", weapon: "lance", glyph: "spear", move: 5, minRange: 1, maxRange: 1,
    hp: 27, atk: 10, def: 7, spd: 6, skl: 8,
    ability: { name: "Skyfall Charge", kind: "charge", cooldown: 3,
      text: "A lunging strike: +5 damage, cannot be countered." },
    blurb: "Armoured spear. Charge breaks a line.",
  },
  archer: {
    title: "Archer", weapon: "bow", glyph: "bow", move: 5, minRange: 2, maxRange: 3,
    hp: 20, atk: 9, def: 3, spd: 9, skl: 11,
    ability: { name: "Arrow Rain", kind: "blast", cooldown: 3,
      text: "Rain arrows on a tile: 60% damage to all within 1." },
    blurb: "Range 2-3. Arrow Rain softens a formation.",
  },
  mage: {
    title: "Ember Mage", weapon: "tome", glyph: "flame", move: 5, minRange: 1, maxRange: 2,
    hp: 19, atk: 12, def: 2, spd: 7, skl: 10,
    ability: { name: "Ember Nova", kind: "blast", cooldown: 3,
      text: "Detonate a tile: 75% damage to all within 1." },
    blurb: "Fragile, devastating. Ignores half of defence.",
  },
  cleric: {
    title: "Cleric", weapon: "staff", glyph: "cross", move: 5, minRange: 1, maxRange: 1,
    hp: 21, atk: 4, def: 4, spd: 7, skl: 8,
    ability: { name: "Greater Mend", kind: "heal", cooldown: 2,
      text: "Restore 14 HP to an ally within 2 tiles." },
    blurb: "Keeps the squad alive. Mend every other turn.",
  },
  rider: {
    title: "Dawn Rider", weapon: "axe", glyph: "axe", move: 7, minRange: 1, maxRange: 1,
    hp: 26, atk: 11, def: 6, spd: 8, skl: 7,
    ability: { name: "Rallying Horn", kind: "rally", cooldown: 4,
      text: "Allies within 2 gain +3 attack for 2 turns." },
    blurb: "Seven-move cavalry. Rally turns a flank.",
  },
  brute: {
    title: "Cinder Brute", weapon: "axe", glyph: "axe", move: 4, minRange: 1, maxRange: 1,
    hp: 30, atk: 12, def: 5, spd: 3, skl: 6,
    ability: { name: "Whirlwind", kind: "whirl", cooldown: 3,
      text: "Hit every adjacent enemy for 70% damage." },
    blurb: "Slow wall of muscle. Do not trade blows.",
  },
  wraith: {
    title: "Ash Wraith", weapon: "tome", glyph: "flame", move: 6, minRange: 1, maxRange: 2,
    hp: 18, atk: 11, def: 2, spd: 10, skl: 9,
    ability: { name: "Ember Nova", kind: "blast", cooldown: 3,
      text: "Detonate a tile: 75% damage to all within 1." },
    blurb: "Drifts over the ash, striking at range.",
  },
};

// The player's named squad. Fallen heroes are injured, not killed: they
// miss the next mission and return at half strength after that.
export const SQUAD = [
  { id: "kael", name: "Kael", cls: "blade", x: 1, y: 4 },
  { id: "mira", name: "Mira", cls: "archer", x: 0, y: 6 },
  { id: "brann", name: "Brann", cls: "lancer", x: 1, y: 6 },
  { id: "solenne", name: "Solenne", cls: "mage", x: 0, y: 3 },
  { id: "tomas", name: "Tomas", cls: "cleric", x: 0, y: 5 },
  { id: "yara", name: "Yara", cls: "rider", x: 1, y: 2 },
];

export const MISSIONS = [
  {
    id: "ford",
    name: "Mission 1 · The Ember Ford",
    objective: "Rout the raiders holding the ford",
    par: 6,
    intro: "Raiders seized the only bridge before dawn. Take it back.",
    map: [
      "..FF....WW..FF",
      ".F....H.WW....",
      "....FF..WW.H..",
      "..H.....BB....",
      ".V...F..WW..T.",
      "....RRRRBBRR..",
      "..F.....WW....",
      ".....H..WW.FF.",
      ".FF.....WW....",
      "....F...WW..H.",
    ],
    enemies: [
      { cls: "lancer", name: "Ford Guard", x: 10, y: 4 },
      { cls: "blade", name: "Raider", x: 10, y: 5 },
      { cls: "archer", name: "Raider Bow", x: 11, y: 3 },
      { cls: "brute", name: "Ghor the Toll", x: 12, y: 5, boss: true },
      { cls: "blade", name: "Raider", x: 11, y: 7 },
      { cls: "archer", name: "Raider Bow", x: 12, y: 2 },
    ],
  },
  {
    id: "pines",
    name: "Mission 2 · Ambush in the Pines",
    objective: "Survive the ambush — rout every attacker",
    par: 7,
    intro: "The pinewood is too quiet. Wraiths drift between the trunks.",
    map: [
      "FF..F....F..FF",
      "F..FF.H...FF..",
      "..F....FF...F.",
      ".FF..V...F.H..",
      "....FF..FF....",
      ".H....RR...FF.",
      "..FF.RR..F....",
      "F....FF....H..",
      ".FF....F..FF..",
      "FF..H....F..FF",
    ],
    enemies: [
      { cls: "blade", name: "Pine Raider", x: 10, y: 2 },
      { cls: "wraith", name: "Ash Wraith", x: 11, y: 4 },
      { cls: "archer", name: "Pine Bow", x: 12, y: 1 },
      { cls: "lancer", name: "Pine Raider", x: 10, y: 7 },
      { cls: "wraith", name: "Ash Wraith", x: 9, y: 5 },
      { cls: "blade", name: "Pine Raider", x: 12, y: 8 },
      { cls: "brute", name: "Mother Cinder", x: 13, y: 5, boss: true },
    ],
  },
  {
    id: "keep",
    name: "Mission 3 · The Cinder Keep",
    objective: "Defeat the Cinder Lord on his throne hill",
    par: 8,
    intro: "Ash flats, crags and a throne of embers. End it here.",
    map: [
      "MM..SS....SS.M",
      "M..SS..TT..SS.",
      "..S....HH....S",
      ".SS.F..HH..F..",
      "....SS....SS..",
      ".V...RRRR....V",
      "....SS....SS..",
      "..F...WW...F..",
      ".SS...BB...SS.",
      "....S.WW.S....",
    ],
    enemies: [
      { cls: "lancer", name: "Keep Guard", x: 9, y: 3 },
      { cls: "archer", name: "Keep Bow", x: 11, y: 2 },
      { cls: "wraith", name: "Ash Wraith", x: 10, y: 5 },
      { cls: "brute", name: "Gate Brute", x: 8, y: 5 },
      { cls: "blade", name: "Keep Blade", x: 11, y: 6 },
      { cls: "mage", name: "Cinder Acolyte", x: 12, y: 4 },
      { cls: "brute", name: "The Cinder Lord", x: 7, y: 2, boss: true },
    ],
  },
];
