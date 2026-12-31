export type AmmoId = 'rivets' | 'shells' | 'cells' | 'fuel';

export type WeaponId =
  'cutter' | 'claws' | 'pistol' | 'scatter' | 'repeater' | 'lance' | 'flamer';

export type ArmorId = 'vest' | 'hardsuit';

export type KeyId = 'red' | 'green' | 'blue';

export type ConsumableId = 'medkit' | 'stim';

export type ItemId =
  WeaponId | ArmorId | ConsumableId | `key-${KeyId}` | `ammo-${AmmoId}`;

export interface WeaponDef {
  name: string;
  slot: number;
  ammo: AmmoId | null;
  damage: number;
  pellets: number;
  spread: number;
  range: number;
  cooldown: number;
  projectile: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  cutter: {
    name: 'Arc Cutter',
    slot: 1,
    ammo: null,
    damage: 18,
    pellets: 1,
    spread: 0,
    range: 1.6,
    cooldown: 0.4,
    projectile: false
  },
  // The Alien's own weapon. It carries nothing else.
  claws: {
    name: 'Claws',
    slot: 1,
    ammo: null,
    damage: 42,
    pellets: 1,
    spread: 0,
    range: 2,
    cooldown: 0.3,
    projectile: false
  },
  pistol: {
    name: 'Rivet Pistol',
    slot: 2,
    ammo: 'rivets',
    damage: 14,
    pellets: 1,
    spread: 0.01,
    range: 40,
    cooldown: 0.32,
    projectile: false
  },
  scatter: {
    name: 'Scatter Driver',
    slot: 3,
    ammo: 'shells',
    damage: 9,
    pellets: 7,
    spread: 0.09,
    range: 18,
    cooldown: 0.85,
    projectile: false
  },
  repeater: {
    name: 'Coil Repeater',
    slot: 4,
    ammo: 'rivets',
    damage: 11,
    pellets: 1,
    spread: 0.035,
    range: 40,
    cooldown: 0.1,
    projectile: false
  },
  lance: {
    name: 'Plasma Lance',
    slot: 5,
    ammo: 'cells',
    damage: 70,
    pellets: 1,
    spread: 0,
    range: 40,
    cooldown: 0.7,
    projectile: true
  },
  flamer: {
    name: 'Flamethrower',
    slot: 6,
    ammo: 'fuel',
    damage: 5,
    pellets: 3,
    spread: 0.2,
    range: 6.5,
    cooldown: 0.09,
    projectile: false
  }
};

export const WEAPON_IDS = (Object.keys(WEAPONS) as WeaponId[]).sort(
  (a, b) => WEAPONS[a].slot - WEAPONS[b].slot
);

export interface ArmorDef {
  name: string;
  absorb: number;
  durability: number;
}

export const ARMOR: Record<ArmorId, ArmorDef> = {
  vest: { name: 'Hazard Vest', absorb: 0.3, durability: 60 },
  hardsuit: { name: 'Hardsuit Plating', absorb: 0.5, durability: 120 }
};

export const AMMO_NAMES: Record<AmmoId, string> = {
  rivets: 'Rivets',
  shells: 'Shells',
  cells: 'Plasma Cells',
  fuel: 'Fuel'
};

export const AMMO_PICKUP: Record<AmmoId, number> = {
  rivets: 30,
  shells: 8,
  cells: 6,
  fuel: 60
};

export const AMMO_MAX: Record<AmmoId, number> = {
  rivets: 200,
  shells: 40,
  cells: 30,
  fuel: 200
};

export const ITEM_NAMES: Record<ItemId, string> = {
  cutter: WEAPONS.cutter.name,
  claws: WEAPONS.claws.name,
  pistol: WEAPONS.pistol.name,
  scatter: WEAPONS.scatter.name,
  repeater: WEAPONS.repeater.name,
  lance: WEAPONS.lance.name,
  flamer: WEAPONS.flamer.name,
  vest: ARMOR.vest.name,
  hardsuit: ARMOR.hardsuit.name,
  medkit: 'Medkit',
  stim: 'Stim Shot',
  'key-red': 'Red Keycard',
  'key-green': 'Green Keycard',
  'key-blue': 'Blue Keycard',
  'ammo-rivets': AMMO_NAMES.rivets,
  'ammo-shells': AMMO_NAMES.shells,
  'ammo-cells': AMMO_NAMES.cells,
  'ammo-fuel': AMMO_NAMES.fuel
};

export const ITEM_HELP: Partial<Record<ItemId, string>> = {
  medkit: 'Restores 40 health.',
  stim: 'Restores 15 health and speeds you up for 20 seconds.',
  vest: 'Absorbs 30% of damage until it breaks.',
  hardsuit: 'Absorbs 50% of damage until it breaks.',
  cutter: 'Short reach. Needs no ammo.',
  claws: 'Long, fast and yours. Needs no ammo.',
  pistol: 'Accurate single shots. Uses rivets.',
  scatter: 'Seven pellets in a cone. Uses shells.',
  repeater: 'Fast and loose. Uses rivets.',
  lance: 'A slow bolt that burns through a line of aliens. Uses plasma cells.',
  flamer: 'A short cone of fire. Burns eggs before they open. Uses fuel.'
};

export const MEDKIT_HEAL = 40;
export const STIM_HEAL = 15;
export const STIM_SECONDS = 20;
export const MAX_HEALTH = 100;
export const PACK_SLOTS = 8;

export type EnemyId =
  | 'facehugger'
  | 'xenomorph'
  | 'chestburster'
  | 'android'
  | 'alpha'
  | 'queen'
  | 'egg';

export interface EnemyDef {
  name: string;
  health: number;
  speed: number;
  radius: number;
  height: number;
  damage: number;
  reach: number;
  ranged: boolean;
  windup: number;
  recover: number;
  stagger: number;
  sight: number;
  boss: boolean;
  xp: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  facehugger: {
    name: 'Facehugger',
    health: 22,
    speed: 3.4,
    radius: 0.28,
    height: 0.7,
    damage: 6,
    reach: 0.9,
    ranged: false,
    windup: 0.25,
    recover: 0.5,
    stagger: 0.25,
    sight: 14,
    boss: false,
    xp: 10
  },
  xenomorph: {
    name: 'Xenomorph',
    health: 65,
    speed: 2.4,
    radius: 0.34,
    height: 1.5,
    damage: 14,
    reach: 1.2,
    ranged: false,
    windup: 0.4,
    recover: 0.7,
    stagger: 0.3,
    sight: 16,
    boss: false,
    xp: 25
  },
  chestburster: {
    name: 'Chestburster',
    health: 45,
    speed: 1.7,
    radius: 0.34,
    height: 1.3,
    damage: 12,
    reach: 11,
    ranged: true,
    windup: 0.6,
    recover: 1.3,
    stagger: 0.35,
    sight: 18,
    boss: false,
    xp: 20
  },
  android: {
    name: 'Android',
    health: 170,
    speed: 1.3,
    radius: 0.42,
    height: 1.7,
    damage: 26,
    reach: 1.4,
    ranged: false,
    windup: 0.7,
    recover: 1,
    stagger: 0.12,
    sight: 14,
    boss: false,
    xp: 40
  },
  alpha: {
    name: 'Alpha Xenomorph',
    health: 650,
    speed: 2,
    radius: 0.7,
    height: 2.2,
    damage: 24,
    reach: 1.9,
    ranged: false,
    windup: 0.6,
    recover: 0.9,
    stagger: 0,
    sight: 30,
    boss: true,
    xp: 300
  },
  queen: {
    name: 'The Queen',
    health: 1000,
    speed: 1.8,
    radius: 0.8,
    height: 2.5,
    damage: 18,
    reach: 14,
    ranged: true,
    windup: 0.5,
    recover: 0.8,
    stagger: 0,
    sight: 40,
    boss: true,
    xp: 500
  },
  // An egg does not move. It opens when the player comes close and lets a facehugger out.
  egg: {
    name: 'Egg',
    health: 30,
    speed: 0,
    radius: 0.32,
    height: 0.8,
    damage: 0,
    reach: 2.6,
    ranged: false,
    windup: 0.9,
    recover: 0,
    stagger: 0,
    sight: 6,
    boss: false,
    xp: 5
  }
};

// The enemies that have a sprite sheet of their own. The egg is drawn in code.
export type AlienId = Exclude<EnemyId, 'egg'>;

// The cast of the maze game. The player picks one at the start of a run.
export const CAST = {
  ripley: 'Ripley',
  hicks: 'Hicks',
  bishop: 'Bishop',
  alien: 'Alien'
} as const;

export type CharacterId = keyof typeof CAST;

// What sets each of the cast apart.
export const TRAITS: Record<CharacterId, string> = {
  ripley: 'Starts with the flamethrower.',
  hicks: 'Carries half as much ammo again and shoots tighter.',
  bishop: 'The tracker reaches further and the map shows keycards.',
  alien: 'Fights with claws alone. Acid blood does not burn it.'
};

export const STATS = {
  vigor: { name: 'Vigor', help: '10 more health for each point.' },
  aim: { name: 'Aim', help: '6% more damage and steadier shots.' },
  agility: { name: 'Agility', help: '4% faster and a higher jump.' }
};

export type StatId = keyof typeof STATS;

export const STAT_IDS = Object.keys(STATS) as StatId[];
export const STAT_MAX = 5;
export const MAX_LEVEL = 10;

// The experience at which a character level begins.
export const xpFor = (level: number) => 30 * level * (level - 1);

export function levelOf(xp: number) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpFor(level + 1)) level++;
  return level;
}

export const SECRET_XP = 50;
export const DECK_XP = 100;

export const DIFFICULTIES = {
  easy: { name: 'Easy', health: 0.8, damage: 0.6 },
  normal: { name: 'Normal', health: 1, damage: 1 },
  hard: { name: 'Hard', health: 1.3, damage: 1.5 }
};

export type DifficultyId = keyof typeof DIFFICULTIES;

export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

// What a workbench adds to a weapon, one tier after the other, and what each costs in scrap.
export const TIER_COSTS = [40, 80, 140];

export const tierName = (weapon: WeaponId, tier: number) =>
  [
    '20% more damage',
    'Fires 20% faster',
    WEAPONS[weapon].ammo ? 'Carries half as much ammo again' : 'Reaches further'
  ][tier];

export const RARITIES = {
  uncommon: { name: 'Uncommon', color: '#4fc26b', scrap: 15 },
  rare: { name: 'Rare', color: '#4c8de0', scrap: 30 },
  epic: { name: 'Epic', color: '#c77dff', scrap: 60 }
};

export type RarityId = keyof typeof RARITIES;

export const RARITY_IDS = Object.keys(RARITIES) as RarityId[];

export const BONUSES = {
  damage: 'damage',
  rate: 'fire rate',
  steady: 'steadier aim',
  absorb: 'damage absorbed',
  plating: 'durability'
};

export type BonusId = keyof typeof BONUSES;

export const WEAPON_BONUSES: BonusId[] = ['damage', 'rate', 'steady'];
export const ARMOR_BONUSES: BonusId[] = ['absorb', 'plating'];

// A weapon or armor found with bonuses, in percent. The rarer it is, the more bonuses it has.
export interface Loot {
  readonly kind: WeaponId | ArmorId;
  readonly rarity: RarityId;
  readonly bonus: { readonly [id: string]: number };
}

export const LOOT_SLOTS = 6;

export const lootName = (loot: Loot) =>
  `${RARITIES[loot.rarity].name} ${ITEM_NAMES[loot.kind]}`;

export const bonusText = (bonus: Loot['bonus']) =>
  (Object.keys(BONUSES) as BonusId[])
    .filter((id) => bonus[id])
    .map((id) => `+${bonus[id]}% ${BONUSES[id]}`)
    .join(', ');
