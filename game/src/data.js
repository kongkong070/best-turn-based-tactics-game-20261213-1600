// Ashen Banner — static game data: terrain, unit classes and the three missions.
// Everything here is plain data; rules.js turns it into movement and combat.

export const COLS = 11;
export const ROWS = 8;

// Terrain keyed by the single character used in each mission map.
// cost: movement points to enter (99 = impassable). def/avo: bonuses for a defender standing there.
export const TERRAIN = {
  '.': { name: 'Plain',   cost: 1,  def: 0, avo: 0,  blurb: 'Open ground. No cover.' },
  'R': { name: 'Road',    cost: 1,  def: 0, avo: 0,  blurb: 'A worn road. Fast, exposed.' },
  'F': { name: 'Forest',  cost: 2,  def: 1, avo: 20, blurb: '+1 DEF, +20 avoid. Slow going.' },
  'H': { name: 'Hill',    cost: 2,  def: 1, avo: 10, blurb: '+1 DEF, +10 avoid. High ground.' },
  'M': { name: 'Peak',    cost: 99, def: 0, avo: 0,  blurb: 'Impassable rock.' },
  'W': { name: 'River',   cost: 99, def: 0, avo: 0,  blurb: 'Impassable water. Use a bridge.' },
  'B': { name: 'Bridge',  cost: 1,  def: 0, avo: 0,  blurb: 'A narrow crossing. Hold it!' },
  'T': { name: 'Fort',    cost: 2,  def: 2, avo: 15, blurb: '+2 DEF, +15 avoid. Heals 20% each turn.' },
  'V': { name: 'Village', cost: 1,  def: 0, avo: 10, blurb: 'Visit for gold and supplies.' },
  'S': { name: 'Dunes',   cost: 2,  def: 0, avo: 10, blurb: '+10 avoid. Sand slows boots.' },
  'C': { name: 'Cactus',  cost: 2, def: 1, avo: 15, blurb: '+1 DEF, +15 avoid. Mind the spines.' },
  'N': { name: 'Snowfield', cost: 2, def: 0, avo: 10, blurb: '+10 avoid. Deep, cold snow.' },
  'P': { name: 'Pines',   cost: 2,  def: 1, avo: 20, blurb: '+1 DEF, +20 avoid. Snowy pines.' },
  'K': { name: 'Keep',    cost: 2,  def: 3, avo: 15, blurb: '+3 DEF, +15 avoid. The warlord\'s seat.' },
};

// Unit classes. rng is [min, max] attack distance (Manhattan). kind picks the drawn sprite.
// ability: the class special, used from the action menu once per turn (some have a cooldown).
export const CLASSES = {
  lord:     { label: 'Lord',     kind: 'sword',  hp: 31, atk: 9,  def: 6, res: 4, spd: 8,  skl: 9,  mov: 5, rng: [1, 1], mt: 6, weapon: 'Emberbrand',  ability: 'Rally',      abilityText: 'Allies within 2 gain +3 ATK this turn.' },
  knight:   { label: 'Knight',   kind: 'lance',  hp: 39, atk: 8,  def: 11, res: 3, spd: 4,  skl: 7,  mov: 4, rng: [1, 1], mt: 7, weapon: 'Oathlance',   ability: 'Shield Wall', abilityText: '+6 DEF until your next turn.' },
  archer:   { label: 'Archer',   kind: 'bow',    hp: 26, atk: 8,  def: 4, res: 4, spd: 9,  skl: 11, mov: 5, rng: [2, 2], mt: 6, weapon: 'Yew Longbow', ability: 'Longshot',   abilityText: 'Shoot at range 3–4 for −2 damage.' },
  mage:     { label: 'Mage',     kind: 'tome',   hp: 25, atk: 11, def: 3, res: 8, spd: 7,  skl: 8,  mov: 5, rng: [1, 2], mt: 5, weapon: 'Cinder Tome', ability: 'Fireball',   abilityText: 'Blast a tile and its neighbours. 3-turn cooldown.', magic: true, cooldown: 3 },
  cleric:   { label: 'Cleric',   kind: 'staff',  hp: 27, atk: 7,  def: 4, res: 9, spd: 8,  skl: 6,  mov: 5, rng: [1, 2], mt: 0, weapon: 'Dawn Staff',  ability: 'Mend',       abilityText: 'Restore an ally\'s HP at range 1–2.', healer: true },
  cavalier: { label: 'Cavalier', kind: 'horse',  hp: 33, atk: 9,  def: 7, res: 4, spd: 10, skl: 8,  mov: 7, rng: [1, 1], mt: 6, weapon: 'Stormspear',  ability: 'Gallop',     abilityText: 'Move again up to 4 tiles after acting.', charge: true },
  raider:   { label: 'Raider',   kind: 'axe',    hp: 27, atk: 8,  def: 5, res: 2, spd: 6,  skl: 6,  mov: 5, rng: [1, 1], mt: 7, weapon: 'Headsman Axe', ability: '—', abilityText: '' },
  brute:    { label: 'Orc Brute', kind: 'axe',   hp: 38, atk: 10, def: 7, res: 1, spd: 3,  skl: 5,  mov: 4, rng: [1, 1], mt: 8, weapon: 'Maul',        ability: '—', abilityText: '' },
  goblin:   { label: 'Goblin Archer', kind: 'bow', hp: 19, atk: 6, def: 3, res: 3, spd: 10, skl: 8, mov: 5, rng: [2, 2], mt: 5, weapon: 'Scrap Bow',   ability: '—', abilityText: '' },
  cultist:  { label: 'Cultist',  kind: 'tome',   hp: 20, atk: 9, def: 2, res: 7, spd: 6,  skl: 7,  mov: 5, rng: [1, 2], mt: 5, weapon: 'Hex Tome',    ability: '—', abilityText: '', magic: true },
  wolf:     { label: 'Dire Wolf', kind: 'wolf',  hp: 22, atk: 8,  def: 4, res: 2, spd: 12, skl: 8,  mov: 7, rng: [1, 1], mt: 5, weapon: 'Fangs',       ability: '—', abilityText: '' },
  lancer:   { label: 'Dark Lancer', kind: 'lance', hp: 29, atk: 8, def: 8, res: 4, spd: 7, skl: 8, mov: 6, rng: [1, 1], mt: 7, weapon: 'Umbral Lance', ability: '—', abilityText: '' },
  warlord:  { label: 'Warlord',  kind: 'sword',  hp: 46, atk: 11, def: 9, res: 6, spd: 7,  skl: 10, mov: 5, rng: [1, 1], mt: 8, weapon: 'Ashen Greatblade', ability: '—', abilityText: '', boss: true },
};

// The player's company. Colours drive the sprite cloaks and portrait chips.
export const COMPANY = [
  { id: 'kael',  name: 'Kael',  cls: 'lord',     color: '#e8b34b', cloak: '#b3352c', skin: '#f0c297', hair: '#5a3a22', lord: true },
  { id: 'bram',  name: 'Bram',  cls: 'knight',   color: '#9fb6c9', cloak: '#33506e', skin: '#d99e6f', hair: '#2e2a26' },
  { id: 'sylvi', name: 'Sylvi', cls: 'archer',   color: '#7fc46a', cloak: '#2f6b3a', skin: '#f2cfae', hair: '#d8e6c8' },
  { id: 'mira',  name: 'Mira',  cls: 'mage',     color: '#b98ae0', cloak: '#5b3a8a', skin: '#eec39b', hair: '#7a3a6e' },
  { id: 'noa',   name: 'Noa',   cls: 'cleric',   color: '#f2e3b3', cloak: '#c9a13b', skin: '#c98a5a', hair: '#241d18' },
  { id: 'rook',  name: 'Rook',  cls: 'cavalier', color: '#5ec8c0', cloak: '#1f6f74', skin: '#f0c297', hair: '#8a4a22' },
];

const ENEMY_LOOK = {
  raider:  { color: '#a8583c', cloak: '#5e3226', skin: '#c98a5a', hair: '#1c1713' },
  brute:   { color: '#6f9a52', cloak: '#3d4a2a', skin: '#7fae5f', hair: '#141a10' },
  goblin:  { color: '#8aa653', cloak: '#4a5a2e', skin: '#9cbf6a', hair: '#20260f' },
  cultist: { color: '#7a4a8a', cloak: '#33203f', skin: '#d9c2a8', hair: '#0f0b14' },
  wolf:    { color: '#8a8f9a', cloak: '#4a4f5a', skin: '#6a6f7a', hair: '#2c2f36' },
  lancer:  { color: '#5a5f8a', cloak: '#23263f', skin: '#d9b48f', hair: '#10121f' },
  warlord: { color: '#c93a3a', cloak: '#3a1214', skin: '#e0aa7a', hair: '#120d0d' },
};
export function enemyLook(cls) { return ENEMY_LOOK[cls] || ENEMY_LOOK.raider; }

// Three hand-built missions. Map rows are strings of terrain characters (11 wide, 8 tall).
// spawns: [companyId, x, y]. foes: [cls, name, x, y, levelBonus, opts?]
export const MISSIONS = [
  {
    id: 'river',
    title: 'Chapter 1 · The River Ambush',
    place: 'Greenford Ford, dawn',
    objective: 'Rout every raider',
    objectiveKind: 'rout',
    par: 7,
    theme: 'verdant',
    intro: 'Raiders burned the tollhouse at dawn. Kael\'s company holds the ford — drive them off the bridge and keep the village standing.',
    map: [
      '..F....W..F',
      '.F..V..W.F.',
      '....R..B..T',
      '..F.RR.B...',
      '.H..R..W.F.',
      '....R..W...',
      '.F..V..W.H.',
      '..F....W..F',
    ],
    spawns: [['kael', 1, 3], ['bram', 2, 4], ['sylvi', 1, 2], ['mira', 0, 4], ['noa', 1, 5], ['rook', 2, 2]],
    foes: [
      ['raider', 'Ghor', 8, 2, 0], ['raider', 'Pell', 9, 4, 0], ['goblin', 'Snit', 10, 1, 0],
      ['raider', 'Varga', 8, 5, 1], ['wolf', 'Fang', 9, 6, 0], ['cultist', 'Morvain', 10, 3, 0],
      ['brute', 'Ugg', 9, 3, 0],
    ],
    reinforcements: null,
  },
  {
    id: 'dunes',
    title: 'Chapter 2 · Embers in the Dunes',
    place: 'The Saffron Waste, dusk',
    objective: 'Seize the fort with Kael',
    objectiveKind: 'seize',
    par: 9,
    theme: 'dusk',
    intro: 'The raiders fell back to a sand fort and dug in. Cross the dunes under arrow fire, take the gate, and plant the Ashen Banner on the fort.',
    map: [
      'S..C....H..',
      '.S....C....',
      '..H..S...CT',
      '....S..C...',
      '.C...HH....',
      '....S...C..',
      '.H....S....',
      '..S..C...V.',
    ],
    spawns: [['kael', 0, 4], ['bram', 1, 5], ['sylvi', 0, 3], ['mira', 1, 3], ['noa', 0, 5], ['rook', 1, 6]],
    foes: [
      ['goblin', 'Tik', 6, 1, 1], ['goblin', 'Razz', 7, 4, 1], ['raider', 'Sef', 8, 3, 1],
      ['lancer', 'Odric', 8, 2, 1], ['cultist', 'Sable', 9, 1, 1], ['brute', 'Karg', 9, 3, 1],
      ['wolf', 'Dune Jackal', 6, 6, 1], ['raider', 'Yara', 10, 4, 1],
    ],
    reinforcements: { turn: 4, foes: [['wolf', 'Jackal', 10, 7, 1], ['raider', 'Nix', 10, 6, 1]], note: 'Sand riders circle in from the south-east!' },
  },
  {
    id: 'keep',
    title: 'Chapter 3 · The Ashen Keep',
    place: 'Frostfall Keep, night',
    objective: 'Defeat Warlord Vex',
    objectiveKind: 'boss',
    par: 10,
    theme: 'frost',
    intro: 'Warlord Vex waits on his keep above the snowfields, banner of ash flying. End this war tonight — but his lancers will not make it easy.',
    map: [
      'P..N....P.K',
      '.P....N....',
      '..N..P...PT',
      '....N..P...',
      '.P...NN....',
      '....N...P..',
      '.N....N....',
      '..P..N...V.',
    ],
    spawns: [['kael', 0, 4], ['bram', 1, 5], ['sylvi', 0, 3], ['mira', 1, 3], ['noa', 0, 5], ['rook', 1, 6]],
    foes: [
      ['lancer', 'Ivo', 6, 2, 2], ['lancer', 'Petra', 7, 5, 2], ['cultist', 'Hollow', 8, 1, 2],
      ['brute', 'Grom', 8, 4, 2], ['goblin', 'Wisp', 9, 6, 2], ['wolf', 'Winter Wolf', 6, 6, 2],
      ['raider', 'Ash Guard', 9, 2, 2], ['warlord', 'Vex', 10, 0, 2, { boss: true, hold: true }],
    ],
    reinforcements: { turn: 5, foes: [['lancer', 'Reinforcement', 10, 7, 2], ['cultist', 'Acolyte', 9, 7, 2]], note: 'Keep guards pour from the postern gate!' },
  },
];

// Palette per mission theme: sky header, tile bases, accents.
export const THEMES = {
  verdant: { grassA: '#5d9a4e', grassB: '#549145', dark: '#3c6b34', road: '#c9b183', water: '#3f7fbf', sand: '#d9c08a', snow: '#e8eef2', accent: '#e8b34b', sky: '#1d2b3a' },
  dusk:    { grassA: '#d9b878', grassB: '#cfae68', dark: '#a87f45', road: '#e6cf9a', water: '#3f7fbf', sand: '#e3c184', snow: '#e8eef2', accent: '#ff9a4d', sky: '#33202e' },
  frost:   { grassA: '#cfdce8', grassB: '#bfcfe0', dark: '#8aa3ba', road: '#aebfd0', water: '#7fb2d9', sand: '#d9c08a', snow: '#eef4f9', accent: '#8fd0ff', sky: '#141e30' },
};
