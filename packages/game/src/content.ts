export type AmmoId = 'rivets' | 'shells' | 'cells';

export type WeaponId = 'cutter' | 'pistol' | 'scatter' | 'repeater' | 'lance';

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
  }
};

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
  cells: 'Plasma Cells'
};

export const AMMO_PICKUP: Record<AmmoId, number> = {
  rivets: 30,
  shells: 8,
  cells: 6
};

export const AMMO_MAX: Record<AmmoId, number> = {
  rivets: 200,
  shells: 40,
  cells: 30
};

export const ITEM_NAMES: Record<ItemId, string> = {
  cutter: WEAPONS.cutter.name,
  pistol: WEAPONS.pistol.name,
  scatter: WEAPONS.scatter.name,
  repeater: WEAPONS.repeater.name,
  lance: WEAPONS.lance.name,
  vest: ARMOR.vest.name,
  hardsuit: ARMOR.hardsuit.name,
  medkit: 'Medkit',
  stim: 'Stim Shot',
  'key-red': 'Red Keycard',
  'key-green': 'Green Keycard',
  'key-blue': 'Blue Keycard',
  'ammo-rivets': AMMO_NAMES.rivets,
  'ammo-shells': AMMO_NAMES.shells,
  'ammo-cells': AMMO_NAMES.cells
};

export const ITEM_HELP: Partial<Record<ItemId, string>> = {
  medkit: 'Restores 40 health.',
  stim: 'Restores 15 health and speeds you up for 20 seconds.',
  vest: 'Absorbs 30% of damage until it breaks.',
  hardsuit: 'Absorbs 50% of damage until it breaks.',
  cutter: 'Short reach. Needs no ammo.',
  pistol: 'Accurate single shots. Uses rivets.',
  scatter: 'Seven pellets in a cone. Uses shells.',
  repeater: 'Fast and loose. Uses rivets.',
  lance: 'A slow bolt that burns through a line of aliens. Uses plasma cells.'
};

export const MEDKIT_HEAL = 40;
export const STIM_HEAL = 15;
export const STIM_SECONDS = 20;
export const MAX_HEALTH = 100;
export const PACK_SLOTS = 8;

export type EnemyId =
  'facehugger' | 'xenomorph' | 'chestburster' | 'android' | 'alpha' | 'queen';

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
    boss: false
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
    boss: false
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
    boss: false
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
    boss: false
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
    boss: true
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
    boss: true
  }
};

export const ENEMY_KINDS = Object.keys(ENEMIES) as EnemyId[];

// The cast of the maze game. The player picks one at the start of a run.
export const CAST = {
  ripley: 'Ripley',
  hicks: 'Hicks',
  bishop: 'Bishop',
  alien: 'Alien'
} as const;

export type CharacterId = keyof typeof CAST;
