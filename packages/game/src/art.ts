import { ItemId, WeaponId } from './content';
import { Pix, mulberry, sheet, tint } from './pix';

const C = {
  ink: 0x0b0a12,
  steel: 0x4a5a6e,
  steelDark: 0x2c3644,
  steelLight: 0x7f93a8,
  rust: 0x8a4b2a,
  hazard: 0xe3a72f,
  panel: 0x39424f,
  ember: 0xe2622b,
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

// The shell stacks these bays vertically as well as side by side.
function bulkhead(p: Pix, hive: boolean) {
  const seam = hive ? 0x191525 : 0x494849;
  const shadow = hive ? 0x211d32 : 0x817b71;
  const edge = hive ? 0x342e44 : 0xaaa28e;
  const cream = hive ? 0x403751 : 0xd5cbb3;
  const highlight = hive ? 0x545376 : 0xeee4cd;
  const light = hive ? 0x625975 : 0xfff4db;
  p.rect(0, 0, TILE, TILE, seam);

  function pad(x: number, y: number, w: number, h: number) {
    p.rect(x + 2, y, w - 4, h, shadow);
    p.rect(x, y + 2, w, h - 4, shadow);
    p.rect(x + 1, y + 1, w - 2, h - 3, edge);
    p.rect(x + 2, y + 1, w - 4, h - 5, cream);
    p.rect(x + 3, y, w - 6, 2, highlight);
    p.rect(x + 4, y + 1, w - 10, 1, light);
    p.rect(x + 1, y + 3, 1, h - 7, highlight);
  }

  pad(6, 5, 52, 15);
  pad(6, 21, 16, 22);
  pad(23, 21, 35, 22);
  pad(6, 44, 52, 15);

  // The two half ribs meet at the tile boundary around a recessed tube.
  for (let y = 0; y < TILE; y++) {
    const end = Math.min(y, 63 - y);
    const shoulder = Math.max(0, 10 - end);
    for (let x = 0; x < 6 + shoulder; x++) {
      const d = x - shoulder;
      const color = d >= 5 ? shadow : d === 4 ? edge : d === 1 ? light : cream;
      p.set(x, y, color);
      p.set(63 - x, y, color);
    }
  }
  for (const x of [0, 61]) {
    p.rect(x, 12, 3, 40, seam);
    p.rect(x, 14, 3, 36, hive ? cream : 0x99a6a3);
    p.rect(x === 0 ? 0 : 62, 15, 2, 34, hive ? light : 0xf0ffff);
    for (const y of [7, 55]) p.rect(x, y, 3, 2, shadow);
  }
  for (const y of [0, 61]) {
    p.rect(11, y, 42, 3, edge);
    p.rect(15, y, 34, 3, shadow);
    for (let x = 19; x < 46; x += 4) p.rect(x, y, 2, 3, seam);
  }
}

function machinery(p: Pix) {
  const dark = 0x251e21;
  const iron = 0x524340;
  const bronze = 0x986342;
  const copper = 0xd59252;
  const glint = 0xffda91;
  p.rect(0, 0, TILE, TILE, dark);

  // Cylindrical risers with collars on either side of the valve box.
  for (const x of [3, 16, 49]) {
    p.rect(x, 0, 11, TILE, iron);
    p.rect(x + 1, 0, 7, TILE, bronze);
    p.rect(x + 2, 0, 3, TILE, copper);
    for (const y of [6, 47]) {
      p.rect(x - 1, y, 13, 7, C.ink);
      p.rect(x - 1, y, 13, 4, iron);
      p.rect(x, y, 10, 1, copper);
      p.rect(x + 2, y + 1, 3, 3, bronze);
    }
  }
  for (const x of [30, 36, 42]) {
    p.rect(x, 0, 4, TILE, iron);
    p.rect(x, 0, 1, TILE, 0x998880);
  }
  p.rect(13, 16, 36, 29, C.ink);
  p.rect(14, 16, 34, 26, iron);
  p.rect(15, 16, 32, 2, 0x998880);
  p.rect(17, 20, 20, 19, dark);
  for (let y = 21; y < 39; y += 4) {
    p.rect(18, y, 18, 2, iron);
    p.rect(18, y, 18, 1, bronze);
  }
  p.rect(39, 19, 7, 20, dark);
  p.rect(40, 21, 5, 16, C.ember);
  p.rect(41, 22, 3, 14, glint);

  // A pair of supply lines turns down into the housing.
  for (const y of [23, 31]) {
    for (const [offset, size, color] of [
      [2, 5, C.ink],
      [0, 5, bronze],
      [-1, 2, copper]
    ]) {
      const h = y + offset;
      p.line(0, h, 8, h, color, size);
      p.line(8, h, 14, h + 6, color, size);
      p.line(63, h, 54, h, color, size);
      p.line(54, h, 48, h + 6, color, size);
    }
  }
  for (const x of [13, 47]) {
    p.rect(x, 25, 3, 16, iron);
    p.rect(x, 25, 1, 15, 0x998880);
  }
  p.rect(0, 53, TILE, 9, dark);
  p.rect(0, 54, TILE, 6, 0xab5128);
  p.rect(4, 55, 56, 4, C.ember);
  p.rect(6, 56, 52, 2, glint);
  for (const x of [1, 59]) p.rect(x, 53, 4, 8, iron);
}

function growth(p: Pix, hive: boolean) {
  const shell = 0x352943;
  const ridge = 0x536081;
  const sheen = 0x79b6b2;
  function tendon(x: number, y: number, end: number, rise: number) {
    const bend = x + Math.round((end - x) * 0.65);
    for (const [dy, width, color] of [
      [1, 7, C.ink],
      [0, 5, shell],
      [-1, 2, ridge]
    ]) {
      p.line(x, y + dy, bend, y + dy - 3, color, width);
      p.line(bend, y + dy - 3, end, y + dy - rise, color, width - 1);
    }
    p.line(bend - 2, y - 5, bend + 1, y - 5, sheen);
  }

  if (hive) {
    for (let y = 19; y <= 59; y += 8) {
      tendon(16, y, 49, 14);
      tendon(15, y, 4, 9);
    }
  }
  tendon(13, 27, 34, 24);
  tendon(13, 37, 39, 19);
  tendon(10, 57, 28, 15);

  // A continuous curved backbone, with a narrow reflected edge.
  for (let y = 0; y < TILE; y++) {
    const phase = (y * Math.PI * 2) / 63;
    const spine = 14 + Math.round(6 * Math.sin(phase));
    const arch = 48 + Math.round(5 * Math.cos(phase));
    for (const x of hive ? [spine, arch] : [spine]) {
      p.rect(x - 7, y, 15, 1, C.ink);
      p.rect(x - 5, y, 10, 1, shell);
      p.rect(x - 4, y, 4, 1, ridge);
      p.rect(x - 3, y, 2, 1, sheen);
      p.set(x + 2, y, ridge);
    }
  }
}

function grating(
  p: Pix,
  theme: 'station' | 'reactor' | 'hive',
  ceiling: boolean
) {
  const [base, rim, recess, lamp] = {
    station: [0x565b60, 0x838789, 0x30363b, 0xf0ffff],
    reactor: [0x52433a, 0x886a50, 0x271d1a, 0xffc576],
    hive: [0x342e44, 0x545376, 0x191525, 0x79b6b2]
  }[theme];
  p.rect(0, 0, TILE, TILE, recess);
  p.rect(1, 1, 62, 62, base);
  p.rect(2, 1, 60, 1, rim);
  p.rect(1, 2, 1, 60, rim);
  if (ceiling) {
    for (let x = 6; x <= 54; x += 6) {
      for (let y = 6; y <= 54; y += 6) p.rect(x, y, 3, 3, recess);
    }
    p.rect(5, 22, 54, 20, base);
    p.rect(6, 23, 52, 17, recess);
    for (const y of [25, 33]) {
      p.rect(9, y, 46, 6, rim);
      p.rect(11, y, 42, 4, lamp);
    }
  } else {
    for (const x of [9, 34]) {
      p.rect(x, 5, 21, 54, recess);
      for (let y = 7; y < 58; y += 6) {
        p.rect(x, y, 21, 3, base);
        p.rect(x, y, 21, 1, rim);
      }
      p.rect(x + 9, 5, 3, 54, base);
    }
  }
}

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
    case 'wall-growth':
    case 'wall-hive':
      bulkhead(p, name === 'wall-hive');
      if (name !== 'wall-station') growth(p, name === 'wall-hive');
      break;
    case 'wall-reactor':
      machinery(p);
      break;
    case 'floor-station':
    case 'ceiling-station':
      grating(p, 'station', name === 'ceiling-station');
      break;
    case 'floor-reactor':
    case 'ceiling-reactor':
      grating(p, 'reactor', name === 'ceiling-reactor');
      break;
    case 'floor-hive':
    case 'ceiling-hive':
      grating(p, 'hive', name === 'ceiling-hive');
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

export const ITEM_KINDS = Object.keys(ITEMS) as ItemId[];

export function atlas() {
  return sheet(TILES.map(tile));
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

// A pool of acid blood, seen from above.
export function poolSheet() {
  const p = new Pix(32, 32);
  p.disc(16, 16, 15, 14, 0x3d5a12);
  p.disc(15, 16, 13, 12, 0x6f9a1e);
  p.disc(14, 15, 10, 9, C.acid);
  p.disc(11, 12, 4, 3, 0xe9ff9a);
  p.disc(22, 21, 2, 2, 0xe9ff9a);
  p.rect(7, 22, 2, 2, 0x6f9a1e);
  p.rect(20, 9, 3, 2, 0x6f9a1e);
  return sheet([p]);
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
