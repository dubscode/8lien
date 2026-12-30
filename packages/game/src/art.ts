import { EnemyId, ItemId, WeaponId } from './content';
import { Pix, mulberry, sheet, tint } from './pix';

// The Vharn are drawn in teal shell and violet flesh with amber eyes and pale crystal growths.
const C = {
  ink: 0x0b0a12,
  steel: 0x4a5a6e,
  steelDark: 0x2c3644,
  steelLight: 0x7f93a8,
  rust: 0x8a4b2a,
  hazard: 0xe3a72f,
  panel: 0x39424f,
  reactor: 0x2a2530,
  ember: 0xe2622b,
  hive: 0x3a2147,
  hiveDark: 0x24132e,
  teal: 0x1fb5a6,
  tealDark: 0x12736d,
  violet: 0x7a4bb5,
  violetDark: 0x4a2a78,
  crystal: 0xc9f5ee,
  amber: 0xffc857,
  red: 0xd8413c,
  green: 0x4fc26b,
  blue: 0x4c8de0,
  white: 0xf2f0e6,
  plasma: 0xf06adf,
  acid: 0xb6e34a,
  screen: 0x0f2a22
};

export const TILE = 64;

export const TILES = [
  'wall-station',
  'wall-growth',
  'wall-reactor',
  'wall-hive',
  'floor-station',
  'floor-reactor',
  'floor-hive',
  'ceiling-station',
  'ceiling-reactor',
  'ceiling-hive',
  'door',
  'door-red',
  'door-green',
  'door-blue',
  'terminal',
  'crate',
  'lift'
] as const;

export type TileName = (typeof TILES)[number];

function tile(name: TileName): Pix {
  const p = new Pix(TILE, TILE);
  const random = mulberry(TILES.indexOf(name) * 977 + 5);
  const fill = (color: number) => p.rect(0, 0, TILE, TILE, color);

  const panels = (base: number, seam: number) => {
    fill(base);
    p.grain(TILES.indexOf(name) + 1, 0.12);
    for (const edge of [0, 32]) {
      p.rect(0, edge, TILE, 1, seam);
      p.rect(edge, 0, 1, TILE, seam);
      p.rect(0, edge + 1, TILE, 1, tint(base, 1.25));
    }
    for (const x of [4, 28, 36, 60]) {
      for (const y of [4, 28, 36, 60]) p.set(x, y, tint(base, 1.5));
    }
  };

  const veins = (color: number, count: number) => {
    for (let i = 0; i < count; i++) {
      let x = random() * TILE;
      let y = 0;
      while (y < TILE) {
        p.rect(Math.round(x), y, 2, 2, color);
        x += (random() - 0.5) * 4;
        y += 1 + Math.round(random());
      }
    }
  };

  const door = (stripe: number) => {
    fill(C.steel);
    p.grain(11, 0.1);
    p.rect(0, 0, TILE, 4, C.steelDark);
    p.rect(0, 60, TILE, 4, C.steelDark);
    p.rect(31, 4, 2, 56, C.ink);
    p.rect(6, 14, 52, 6, stripe);
    p.rect(6, 44, 52, 6, stripe);
    for (let i = 0; i < 4; i++) {
      p.line(12 + i * 12, 28, 18 + i * 12, 34, C.steelLight, 2);
      p.line(18 + i * 12, 34, 12 + i * 12, 40, C.steelLight, 2);
    }
  };

  switch (name) {
    case 'wall-station':
      panels(C.steel, C.steelDark);
      p.rect(0, 46, TILE, 5, C.hazard);
      for (let x = 0; x < TILE; x += 10) p.line(x, 50, x + 4, 46, C.ink, 2);
      break;
    case 'wall-growth':
      panels(C.steel, C.steelDark);
      veins(C.tealDark, 5);
      veins(C.teal, 2);
      for (let i = 0; i < 4; i++) {
        p.disc(8 + random() * 48, 8 + random() * 48, 3, 3, C.violet);
      }
      break;
    case 'wall-reactor':
      panels(C.reactor, C.ink);
      p.rect(0, 12, TILE, 3, C.ember);
      for (let y = 24; y < 44; y += 5) p.rect(10, y, 44, 2, C.ink);
      p.rect(0, 56, TILE, 2, tint(C.ember, 0.6));
      break;
    case 'wall-hive':
      fill(C.hive);
      p.grain(3, 0.2);
      for (let i = 0; i < 7; i++) {
        const x = i * 10 + random() * 4;
        p.line(x, 0, x + (random() - 0.5) * 14, TILE, C.hiveDark, 3);
      }
      for (let i = 0; i < 5; i++) {
        const x = 6 + random() * 52;
        const y = 6 + random() * 52;
        p.disc(x, y, 3, 4, C.tealDark);
        p.disc(x, y - 1, 1, 2, C.teal);
      }
      break;
    case 'floor-station':
      panels(C.panel, C.ink);
      for (let y = 8; y < 28; y += 4) p.rect(8, y, 16, 1, C.steelDark);
      break;
    case 'floor-reactor':
      fill(C.reactor);
      for (let i = 0; i < TILE; i += 8) {
        p.rect(i, 0, 1, TILE, C.ink);
        p.rect(0, i, TILE, 1, C.ink);
      }
      p.grain(5, 0.1);
      break;
    case 'floor-hive':
      fill(C.hiveDark);
      p.grain(7, 0.25);
      veins(C.hive, 6);
      break;
    case 'ceiling-station':
      panels(C.steelDark, C.ink);
      p.rect(24, 28, 16, 8, C.white);
      p.rect(24, 28, 16, 1, C.steelLight);
      break;
    case 'ceiling-reactor':
      fill(C.ink);
      for (let i = 4; i < TILE; i += 12) p.rect(i, 0, 4, TILE, C.reactor);
      p.rect(0, 30, TILE, 3, tint(C.ember, 0.5));
      break;
    case 'ceiling-hive':
      fill(C.hiveDark);
      p.grain(9, 0.2);
      for (let i = 0; i < 6; i++) {
        p.disc(random() * TILE, random() * TILE, 4, 4, C.ink);
      }
      break;
    case 'door':
      door(C.steelDark);
      break;
    case 'door-red':
      door(C.red);
      break;
    case 'door-green':
      door(C.green);
      break;
    case 'door-blue':
      door(C.blue);
      break;
    case 'terminal':
      panels(C.steelDark, C.ink);
      p.rect(10, 10, 44, 30, C.ink);
      p.rect(12, 12, 40, 26, C.screen);
      for (let y = 15; y < 35; y += 4) {
        p.rect(15, y, 10 + Math.round(random() * 22), 2, C.green);
      }
      p.rect(14, 46, 36, 8, C.steel);
      for (let x = 16; x < 48; x += 4) p.rect(x, 48, 2, 2, C.amber);
      break;
    case 'crate':
      fill(C.rust);
      p.grain(13, 0.15);
      p.rect(0, 0, TILE, 4, tint(C.rust, 0.6));
      p.rect(0, 60, TILE, 4, tint(C.rust, 0.6));
      p.rect(0, 0, 4, TILE, tint(C.rust, 0.6));
      p.rect(60, 0, 4, TILE, tint(C.rust, 0.6));
      p.line(4, 4, 60, 60, tint(C.rust, 0.7), 3);
      p.line(60, 4, 4, 60, tint(C.rust, 0.7), 3);
      break;
    case 'lift':
      fill(C.panel);
      for (let i = -TILE; i < TILE; i += 12) {
        p.line(i, 0, i + TILE, TILE, C.hazard, 4);
      }
      p.rect(8, 8, 48, 48, C.steelDark);
      p.tri(32, 14, 16, 34, 48, 34, C.green);
      p.rect(26, 34, 12, 16, C.green);
      break;
  }
  return p;
}

// Poses: 0 and 1 walk, 2 attack, 3 dead.
type Pose = 0 | 1 | 2 | 3;

function eyes(p: Pix, points: readonly (readonly [number, number])[]) {
  for (const [x, y] of points) {
    p.rect(x, y, 2, 2, C.amber);
    p.set(x, y, C.white);
  }
}

function remains(p: Pix, flesh: number, shell: number) {
  p.disc(32, 58, 22, 4, tint(flesh, 0.6));
  p.disc(24, 56, 8, 3, shell);
  p.disc(40, 57, 9, 3, flesh);
  p.tri(18, 56, 12, 48, 22, 54, C.crystal);
}

const VHARN: Record<EnemyId, (p: Pix, pose: Pose) => void> = {
  // A low six-legged crawler with a crystal ridge on its back.
  skitter(p, pose) {
    if (pose === 3) return remains(p, C.violetDark, C.tealDark);
    const lift = pose === 2 ? -8 : 0;
    const swing = pose === 1 ? 3 : -3;
    for (const [i, hip] of [22, 26, 30].entries()) {
      const foot = 60 - (i === 1 ? Math.abs(swing) : 0);
      p.line(
        hip,
        50 + lift,
        8 + i * 5 + (i % 2 ? swing : -swing),
        foot,
        C.tealDark,
        2
      );
    }
    p.disc(32, 50 + lift, 15, 8, C.teal);
    p.disc(32, 53 + lift, 11, 5, C.violet);
    p.tri(32, 30 + lift, 26, 46 + lift, 32, 46 + lift, C.crystal);
    p.tri(22, 36 + lift, 19, 46 + lift, 26, 46 + lift, C.crystal);
    if (pose === 2) {
      p.tri(24, 56 + lift, 20, 64 + lift, 28, 58 + lift, C.white);
    }
    p.mirror();
    eyes(p, [
      [26, 50 + lift],
      [31, 48 + lift],
      [36, 50 + lift]
    ]);
  },

  // A tall three-legged hunter with a fan of crystal blades for a head.
  stalker(p, pose) {
    if (pose === 3) return remains(p, C.violet, C.teal);
    const stride = pose === 1 ? 4 : -4;
    p.line(32, 40, 32 + stride, 62, C.tealDark, 3);
    p.line(28, 38, 14 - stride, 62, C.tealDark, 3);
    p.disc(32, 30, 8, 13, C.teal);
    p.disc(32, 34, 5, 8, C.violet);
    for (const [tipX, tipY] of [
      [14, 6],
      [22, 2],
      [32, 0]
    ]) {
      p.tri(tipX, tipY, 28, 20, 32, 16, C.crystal);
    }
    const reach = pose === 2 ? 8 : 26;
    p.line(25, 26, 12, reach + 12, C.violetDark, 3);
    p.tri(12, reach + 12, 6, reach, 10, reach + 16, C.white);
    p.mirror();
    p.line(32, 40, 32 + stride, 62, C.tealDark, 3);
    eyes(p, [
      [28, 20],
      [34, 20],
      [31, 24],
      [31, 17]
    ]);
  },

  // A swollen sac on short legs that throws acid from three glowing throats.
  spitter(p, pose) {
    if (pose === 3) return remains(p, C.violet, C.acid);
    const swell = pose === 2 ? 3 : 0;
    const shift = pose === 1 ? 2 : -2;
    p.line(22, 52, 16 + shift, 62, C.tealDark, 3);
    p.line(28, 54, 26 - shift, 62, C.tealDark, 3);
    p.disc(32, 36, 17 + swell, 18 + swell, C.violet);
    p.disc(32, 30, 12, 10, C.violetDark);
    p.disc(22, 42, 5 + swell, 5 + swell, pose === 2 ? C.acid : C.tealDark);
    p.disc(32, 47, 5 + swell, 5 + swell, pose === 2 ? C.acid : C.teal);
    p.tri(24, 16, 20, 6, 28, 18, C.crystal);
    p.mirror();
    p.rect(27, 34, 10, 3, C.ink);
    eyes(p, [
      [25, 26],
      [31, 23],
      [37, 26]
    ]);
  },

  // A slow wall of shell with crystal growing through its shoulders.
  husk(p, pose) {
    if (pose === 3) return remains(p, C.steelDark, C.tealDark);
    const stride = pose === 1 ? 3 : -3;
    p.rect(20, 50, 8, 12 + (pose === 1 ? 0 : -2), C.steelDark);
    p.disc(32, 34, 20, 22, C.tealDark);
    p.disc(32, 38, 15, 15, C.steelDark);
    p.tri(14, 8, 10, 24, 22, 20, C.crystal);
    p.tri(22, 4, 20, 18, 28, 16, C.crystal);
    const arm = pose === 2 ? 14 : 40;
    p.line(13, 30, 6, arm + stride, C.tealDark, 6);
    p.disc(6, arm + stride, 5, 5, C.steelDark);
    p.mirror();
    p.rect(24, 26, 16, 2, C.ink);
    eyes(p, [
      [25, 26],
      [29, 26],
      [34, 26],
      [38, 26]
    ]);
  },

  // The Broodwarden: four arms, a crest of crystal, and a brood sac it guards.
  warden(p, pose) {
    if (pose === 3) return remains(p, C.violet, C.teal);
    const stride = pose === 1 ? 3 : -3;
    p.line(26, 46, 18 + stride, 62, C.tealDark, 5);
    p.disc(32, 34, 17, 16, C.teal);
    p.disc(32, 44, 12, 9, C.violet);
    p.disc(32, 46, 7, 5, pose === 2 ? C.acid : C.violetDark);
    p.disc(32, 16, 10, 9, C.tealDark);
    for (const [tipX, tipY] of [
      [16, 2],
      [24, 0],
      [32, 0]
    ]) {
      p.tri(tipX, tipY, 26, 12, 32, 9, C.crystal);
    }
    const high = pose === 2 ? 4 : 18;
    p.line(17, 26, 4, high, C.violetDark, 4);
    p.line(17, 34, 4, pose === 2 ? 30 : 44, C.violetDark, 4);
    p.tri(4, high, 0, high - 4, 8, high - 2, C.white);
    p.mirror();
    eyes(p, [
      [26, 14],
      [30, 12],
      [34, 12],
      [38, 14],
      [28, 18],
      [36, 18]
    ]);
  },

  // The Vharn Sovereign: a crowned column of eyes carried on a skirt of tendrils.
  sovereign(p, pose) {
    if (pose === 3) return remains(p, C.violetDark, C.crystal);
    const sway = pose === 1 ? 3 : -3;
    for (const x of [14, 20, 26, 31]) {
      p.line(x + 6, 44, x + (x % 4 ? sway : -sway), 63, C.violetDark, 3);
    }
    p.disc(32, 34, 15, 20, C.violet);
    p.disc(32, 30, 9, 16, C.tealDark);
    for (const [tipX, tipY, baseX] of [
      [8, 10, 20],
      [16, 2, 24],
      [25, 0, 28]
    ]) {
      p.tri(tipX, tipY, baseX, 20, baseX + 5, 16, C.crystal);
    }
    p.line(18, 30, 4, pose === 2 ? 14 : 38, C.teal, 4);
    if (pose === 2) p.disc(4, 12, 4, 4, C.acid);
    p.mirror();
    eyes(p, [
      [31, 16],
      [31, 21],
      [31, 26],
      [31, 31],
      [31, 36],
      [26, 23],
      [36, 23]
    ]);
  }
};

const ITEMS: Record<ItemId, (p: Pix) => void> = {
  medkit(p) {
    p.rect(6, 10, 20, 16, C.white);
    p.rect(14, 12, 4, 12, C.red);
    p.rect(10, 16, 12, 4, C.red);
    p.rect(12, 7, 8, 3, C.steel);
  },
  stim(p) {
    p.rect(13, 4, 6, 20, C.steelLight);
    p.rect(14, 10, 4, 12, C.acid);
    p.rect(15, 24, 2, 5, C.white);
    p.rect(10, 4, 12, 2, C.steel);
  },
  vest(p) {
    p.rect(8, 8, 16, 18, C.hazard);
    p.rect(13, 6, 6, 6, -1);
    p.rect(8, 14, 16, 2, C.white);
    p.rect(8, 20, 16, 2, C.white);
    p.rect(8, 6, 4, 4, C.hazard);
    p.rect(20, 6, 4, 4, C.hazard);
  },
  hardsuit(p) {
    p.rect(7, 8, 18, 18, C.steel);
    p.rect(4, 8, 4, 8, C.steelLight);
    p.rect(24, 8, 4, 8, C.steelLight);
    p.rect(12, 12, 8, 6, C.blue);
    p.rect(7, 22, 18, 2, C.steelDark);
  },
  cutter(p) {
    p.rect(4, 18, 10, 6, C.steelDark);
    p.rect(14, 16, 12, 4, C.steel);
    p.line(26, 14, 30, 22, C.teal, 2);
    p.set(29, 13, C.white);
  },
  pistol(p) {
    p.rect(6, 12, 20, 6, C.steel);
    p.rect(8, 18, 6, 10, C.steelDark);
    p.rect(24, 13, 4, 3, C.ink);
    p.rect(10, 13, 8, 2, C.hazard);
  },
  scatter(p) {
    p.rect(2, 12, 28, 4, C.steelDark);
    p.rect(2, 17, 28, 4, C.steelDark);
    p.rect(8, 21, 10, 3, C.rust);
    p.rect(2, 21, 6, 7, C.rust);
  },
  repeater(p) {
    p.rect(2, 13, 28, 6, C.steel);
    for (let x = 14; x < 30; x += 4) p.rect(x, 12, 2, 8, C.teal);
    p.rect(6, 19, 6, 9, C.steelDark);
    p.rect(14, 19, 4, 6, C.ink);
  },
  lance(p) {
    p.rect(2, 14, 20, 6, C.steelDark);
    p.rect(22, 12, 8, 10, C.violetDark);
    p.rect(24, 14, 4, 6, C.plasma);
    p.rect(6, 20, 5, 8, C.steel);
    p.rect(8, 15, 10, 2, C.plasma);
  },
  'key-red': (p) => keycard(p, C.red),
  'key-green': (p) => keycard(p, C.green),
  'key-blue': (p) => keycard(p, C.blue),
  'ammo-rivets'(p) {
    p.rect(6, 12, 20, 14, C.steelDark);
    for (let x = 8; x < 24; x += 4) p.rect(x, 8, 2, 8, C.hazard);
    p.rect(6, 20, 20, 2, C.hazard);
  },
  'ammo-shells'(p) {
    for (const x of [7, 14, 21]) {
      p.rect(x, 10, 5, 14, C.red);
      p.rect(x, 22, 5, 4, C.hazard);
    }
  },
  'ammo-cells'(p) {
    p.rect(9, 8, 14, 20, C.violetDark);
    p.rect(11, 11, 10, 14, C.plasma);
    p.rect(13, 5, 6, 3, C.steel);
    p.rect(13, 13, 2, 8, C.white);
  }
};

function keycard(p: Pix, color: number) {
  p.rect(6, 9, 20, 14, color);
  p.rect(8, 11, 6, 5, C.hazard);
  p.rect(16, 12, 8, 2, C.white);
  p.rect(16, 16, 8, 2, C.white);
}

// First-person weapons, 96 pixels square: frame 0 at rest, frame 1 firing.
const VIEWS: Record<WeaponId, (p: Pix, firing: boolean) => void> = {
  cutter(p, firing) {
    const x = firing ? 30 : 44;
    p.rect(x + 6, 60, 18, 36, C.steelDark);
    p.rect(x + 2, 44, 26, 20, C.steel);
    p.rect(x + 10, 20, 10, 26, C.steelLight);
    p.line(x + 4, 22, x + 26, 22, C.teal, 3);
    if (firing) p.line(x - 14, 8, x + 40, 30, C.crystal, 3);
  },
  pistol(p, firing) {
    p.rect(40, 62, 20, 34, C.steelDark);
    p.rect(36, 44, 28, 22, C.steel);
    p.rect(44, 34, 12, 12, C.steelLight);
    p.rect(40, 50, 20, 4, C.hazard);
    if (firing) {
      p.disc(50, 26, 12, 10, C.hazard);
      p.disc(50, 28, 6, 5, C.white);
    }
  },
  scatter(p, firing) {
    p.rect(34, 58, 32, 38, C.rust);
    p.rect(34, 34, 14, 28, C.steelDark);
    p.rect(52, 34, 14, 28, C.steelDark);
    p.rect(37, 30, 8, 6, C.ink);
    p.rect(55, 30, 8, 6, C.ink);
    if (firing) {
      p.disc(50, 20, 22, 12, C.hazard);
      p.disc(50, 22, 12, 6, C.white);
    }
  },
  repeater(p, firing) {
    p.rect(38, 56, 26, 40, C.steelDark);
    p.rect(34, 36, 34, 24, C.steel);
    for (let y = 38; y < 58; y += 6) p.rect(34, y, 34, 2, C.teal);
    p.rect(44, 24, 14, 14, C.steelLight);
    if (firing) {
      p.disc(51, 16, 9, 9, C.teal);
      p.disc(51, 17, 4, 4, C.white);
    }
  },
  lance(p, firing) {
    p.rect(36, 60, 30, 36, C.steelDark);
    p.rect(30, 38, 42, 26, C.violetDark);
    p.rect(40, 16, 22, 26, C.steel);
    p.rect(46, 20, 10, 36, firing ? C.white : C.plasma);
    if (firing) p.disc(51, 10, 14, 10, C.plasma);
  }
};

export const ENEMY_KINDS = Object.keys(VHARN) as EnemyId[];
export const ITEM_KINDS = Object.keys(ITEMS) as ItemId[];

export function atlas() {
  return sheet(TILES.map(tile));
}

export function enemySheet(kind: EnemyId) {
  return sheet(
    ([0, 1, 2, 3] as const).map((pose) => {
      const p = new Pix(64, 64);
      VHARN[kind](p, pose);
      return p.finish().grain(kind.length * 31 + pose, 0.08);
    })
  );
}

function itemPix(kind: ItemId) {
  const p = new Pix(32, 32);
  ITEMS[kind](p);
  return p.finish();
}

export function itemSheet() {
  return sheet(ITEM_KINDS.map(itemPix));
}

export function shotSheet() {
  const acid = new Pix(16, 16);
  acid.disc(8, 8, 6, 6, C.tealDark);
  acid.disc(8, 8, 4, 4, C.acid);
  acid.set(6, 6, C.white);
  const bolt = new Pix(16, 16);
  bolt.disc(8, 8, 7, 7, C.violet);
  bolt.disc(8, 8, 5, 5, C.plasma);
  bolt.disc(8, 8, 2, 2, C.white);
  return sheet([acid, bolt]);
}

// Data URLs for the interface: item icons and the first-person weapon frames.
export function interfaceArt() {
  const url = (pix: Pix, scale: number) => sheet([pix], scale).toDataURL();
  const items = Object.fromEntries(
    ITEM_KINDS.map((kind) => [kind, url(itemPix(kind), 2)])
  ) as Record<ItemId, string>;
  const views = Object.fromEntries(
    (Object.keys(VIEWS) as WeaponId[]).map((weapon) => [
      weapon,
      [false, true].map((firing) => {
        const p = new Pix(96, 96);
        VIEWS[weapon](p, firing);
        return url(p.finish(), 3);
      })
    ])
  ) as Record<WeaponId, string[]>;
  return { items, views };
}
