import { ItemId, WEAPON_IDS, WeaponId } from './content';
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
  },
  claws(p) {
    p.disc(13, 22, 9, 7, 0x1a2230);
    for (const x of [6, 12, 18]) p.line(x, 18, x + 8, 5, C.white, 2);
  },
  flamer(p) {
    p.rect(3, 16, 9, 12, C.hazard);
    p.rect(5, 13, 5, 3, C.steel);
    p.rect(10, 13, 16, 5, C.steelDark);
    p.rect(12, 18, 5, 8, C.steel);
    p.tri(26, 11, 31, 15, 26, 20, C.ember);
    p.set(28, 15, C.amber);
  },
  'ammo-fuel'(p) {
    p.rect(9, 9, 14, 18, C.hazard);
    p.rect(9, 15, 14, 4, C.ink);
    p.rect(13, 5, 6, 4, C.steel);
    p.tri(16, 20, 13, 25, 19, 25, C.ember);
  }
};

function keycard(p: Pix, color: number) {
  p.rect(6, 9, 20, 14, color);
  p.rect(8, 11, 6, 5, C.hazard);
  p.rect(16, 12, 8, 2, C.white);
  p.rect(16, 16, 8, 2, C.white);
}

const VIEW = 96;
const GLOVE = 0x3d4350;
const HIDE = 0x1a2230;

// A tube seen from behind, lit from the upper left.
function tube(p: Pix, x: number, y: number, w: number, h: number, c: number) {
  const band = Math.max(1, Math.round(w * 0.28));
  p.rect(x, y, w, h, tint(c, 0.5));
  p.rect(x + 1, y, w - 2, h, c);
  p.rect(x + 1, y, band, h, tint(c, 1.35));
  p.rect(x + w - 1 - band, y, band, h, tint(c, 0.72));
  p.rect(x, y, w, 1, tint(c, 1.5));
}

// A gloved fist around the weapon, with the forearm running off the bottom of the view.
function fist(p: Pix, x: number, y: number) {
  p.rect(x - 7, y + 5, 15, VIEW - y, tint(GLOVE, 0.6));
  p.rect(x - 6, y + 5, 5, VIEW - y, GLOVE);
  p.disc(x, y, 11, 8, tint(GLOVE, 0.6));
  p.disc(x - 1, y - 1, 9, 6, GLOVE);
  for (let i = 0; i < 4; i++) {
    p.rect(x - 9 + i * 5, y - 6, 4, 4, tint(GLOVE, 1.3));
  }
}

function blast(p: Pix, x: number, y: number, r: number, c: number) {
  for (const [dx, dy] of [
    [-1.5, -0.4],
    [1.5, -0.4],
    [0, -1.7],
    [-1, -1.2],
    [1, -1.2]
  ]) {
    p.tri(x - r / 3, y, x + r / 3, y, x + dx * r, y + dy * r, c);
  }
  p.disc(x, y, r, r * 0.8, c);
  p.disc(x, y, r * 0.65, r * 0.5, tint(c, 1.4));
  p.disc(x, y, r * 0.3, r * 0.25, C.white);
}

// First-person weapons, 96 pixels square, pointing up the view: at rest, then firing.
const VIEWS: Record<WeaponId, (p: Pix, firing: boolean) => void> = {
  cutter(p, firing) {
    const x = firing ? 34 : 48;
    tube(p, x - 5, 46, 10, 50, C.steelDark);
    tube(p, x - 10, 34, 20, 14, C.steel);
    tube(p, x - 3, 14, 6, 22, C.steelLight);
    p.line(x - 9, 16, x + 9, 16, C.teal, 3);
    p.line(x - 6, 14, x + 6, 14, C.crystal, 1);
    if (firing) {
      p.line(x - 18, 6, x + 34, 26, C.teal, 4);
      p.line(x - 16, 6, x + 32, 24, C.crystal, 2);
    }
    fist(p, x + 1, 66);
  },
  claws(p, firing) {
    for (const side of [-1, 1]) {
      const x = 48 + side * (firing ? 14 : 26);
      const top = firing ? 34 : 50;
      p.rect(x - 8, top + 12, 16, VIEW - top, tint(HIDE, 0.7));
      p.rect(x - 7, top + 12, 5, VIEW - top, tint(HIDE, 1.8));
      p.disc(x, top + 10, 11, 9, HIDE);
      p.disc(x - 2, top + 8, 7, 5, tint(HIDE, 1.8));
      for (const finger of [-1, 0, 1]) {
        const fx = x + finger * 6;
        p.line(fx, top + 4, fx - side * 4, top - 22, tint(HIDE, 1.4), 3);
        p.line(fx - side * 4, top - 22, fx - side * 7, top - 32, C.white, 2);
      }
    }
    if (firing) {
      for (const x of [34, 48, 62]) p.line(x - 10, 4, x + 8, 30, C.crystal, 2);
    }
  },
  pistol(p, firing) {
    tube(p, 40, 38, 16, 34, C.steel);
    p.rect(40, 50, 16, 3, C.hazard);
    p.rect(45, 34, 6, 5, C.ink);
    tube(p, 43, 70, 10, 26, C.steelDark);
    if (firing) blast(p, 48, 24, 13, C.hazard);
    fist(p, 49, 78);
  },
  scatter(p, firing) {
    tube(p, 35, 26, 12, 46, C.steelDark);
    tube(p, 49, 26, 12, 46, C.steelDark);
    p.rect(38, 24, 6, 3, C.ink);
    p.rect(52, 24, 6, 3, C.ink);
    tube(p, 37, 60, 22, 10, C.steel);
    tube(p, 39, 70, 18, 26, C.rust);
    if (firing) blast(p, 48, 14, 20, C.hazard);
    fist(p, 49, 80);
  },
  repeater(p, firing) {
    tube(p, 44, 16, 9, 24, C.steelLight);
    tube(p, 34, 36, 28, 34, C.steel);
    for (let y = 40; y < 68; y += 6) {
      p.rect(34, y, 28, 2, C.teal);
      p.rect(35, y, 8, 1, C.crystal);
    }
    tube(p, 41, 70, 14, 26, C.steelDark);
    if (firing) blast(p, 48, 8, 10, C.teal);
    fist(p, 49, 80);
  },
  lance(p, firing) {
    tube(p, 38, 16, 20, 28, C.steel);
    p.rect(45, 12, 6, 44, firing ? C.white : C.plasma);
    p.rect(46, 12, 2, 44, firing ? C.white : 0xffb0f4);
    tube(p, 31, 42, 34, 26, C.violetDark);
    p.rect(34, 50, 28, 3, C.plasma);
    tube(p, 40, 68, 16, 28, C.steelDark);
    if (firing) blast(p, 48, 8, 15, C.plasma);
    fist(p, 49, 80);
  },
  flamer(p, firing) {
    tube(p, 26, 46, 14, 36, C.hazard);
    p.rect(26, 58, 14, 4, C.ink);
    tube(p, 44, 22, 10, 50, C.steel);
    tube(p, 42, 18, 14, 6, C.steelDark);
    p.line(40, 52, 45, 44, C.steelDark, 3);
    tube(p, 43, 70, 12, 26, C.steelDark);
    p.disc(49, 14, 2, 3, C.blue);
    if (firing) {
      blast(p, 49, 6, 18, C.ember);
      p.disc(49, 8, 9, 8, C.amber);
    }
    fist(p, 50, 80);
  }
};

// Every weapon's two frames in one row, in slot order.
export function viewSheet() {
  return sheet(
    WEAPON_IDS.flatMap((weapon) =>
      [false, true].map((firing) => {
        const p = new Pix(VIEW, VIEW);
        VIEWS[weapon](p, firing);
        return p.finish();
      })
    )
  );
}

// An egg: shut, swollen, opening, and the empty husk.
export function eggSheet() {
  const shell = 0x6b7340;
  const dark = 0x3c4424;
  const light = 0x9aa35c;
  const hollow = 0x2a0f14;
  return sheet(
    [0, 1, 2, 3].map((pose) => {
      const p = new Pix(64, 64);
      for (const x of [12, 21, 43, 52]) {
        p.line(x, 62, 32 + (x - 32) / 2, 54, dark, 3);
      }
      p.rect(15, 58, 34, 5, dark);
      if (pose === 3) {
        p.disc(32, 52, 16, 10, dark);
        p.disc(32, 51, 14, 8, shell);
        p.tri(19, 50, 8, 39, 23, 44, shell);
        p.tri(45, 50, 56, 39, 41, 44, shell);
        p.disc(32, 47, 10, 4, hollow);
        return p.finish();
      }
      const swell = pose === 0 ? 0 : 1;
      p.disc(32, 44, 15 + swell, 18, dark);
      p.disc(31, 43, 13 + swell, 16, shell);
      p.disc(27, 38, 5, 8, light);
      if (pose < 2) {
        p.line(26, 27, 38, 27, dark, 2);
        p.line(32, 23, 32, 31, dark, 2);
      } else {
        p.tri(22, 31, 13, 15, 29, 26, shell);
        p.tri(42, 31, 51, 15, 35, 26, shell);
        p.tri(28, 26, 32, 9, 36, 26, light);
        p.disc(32, 30, 8, 5, 0xc46a6a);
        p.disc(32, 30, 5, 3, hollow);
      }
      return p.finish();
    })
  );
}

export const PROPS = [
  'vent',
  'console',
  'sign',
  'lamp',
  'gauge',
  'pod',
  'vein'
] as const;

export type PropName = (typeof PROPS)[number];

// Things fixed to a wall. `lit` draws only the parts that glow, for the layer that flickers.
function prop(name: PropName, lit: boolean): Pix {
  const p = new Pix(TILE, TILE);
  const body = (draw: () => void) => {
    if (!lit) draw();
  };
  switch (name) {
    case 'vent':
      body(() => {
        p.rect(12, 20, 40, 26, C.steelDark);
        p.rect(14, 22, 36, 22, C.ink);
        for (let y = 24; y < 43; y += 4) {
          p.rect(15, y, 34, 2, C.steel);
          p.rect(15, y, 34, 1, C.steelLight);
        }
        for (const x of [13, 50]) {
          for (const y of [21, 44]) p.set(x, y, C.steelLight);
        }
      });
      break;
    case 'console':
      body(() => {
        p.rect(13, 16, 38, 34, C.steelDark);
        p.rect(14, 17, 36, 1, C.steelLight);
        p.rect(16, 20, 32, 18, C.ink);
        p.rect(17, 21, 30, 16, C.screen);
        p.rect(16, 41, 32, 6, C.panel);
      });
      if (lit) {
        for (const [y, w] of [
          [23, 20],
          [26, 12],
          [29, 24],
          [32, 16]
        ]) {
          p.rect(19, y, w, 1, C.green);
        }
        for (const [x, c] of [
          [18, C.amber],
          [24, C.red],
          [30, C.green],
          [36, C.amber],
          [42, C.teal]
        ]) {
          p.rect(x, 43, 3, 2, c);
        }
      }
      break;
    case 'sign':
      body(() => {
        p.rect(14, 20, 36, 22, C.ink);
        p.rect(19, 21, 26, 20, C.hazard);
        for (let i = -20; i < 26; i += 8) {
          p.line(19 + i, 41, 39 + i, 21, C.ink, 3);
        }
        p.rect(14, 20, 5, 22, C.ink);
        p.rect(45, 20, 5, 22, C.ink);
        p.rect(14, 20, 36, 1, C.ink);
        p.rect(14, 41, 36, 1, C.ink);
        p.rect(24, 26, 16, 10, C.ink);
        p.tri(32, 27, 26, 34, 38, 34, C.hazard);
      });
      break;
    case 'lamp':
      body(() => {
        p.rect(22, 8, 20, 30, C.steelDark);
        p.rect(23, 9, 18, 1, C.steelLight);
        p.rect(25, 12, 14, 22, C.ink);
      });
      if (lit) {
        p.rect(26, 13, 12, 20, 0xdff4ff);
        p.rect(28, 14, 6, 18, C.white);
      }
      break;
    case 'gauge':
      body(() => {
        p.rect(12, 16, 40, 32, 0x524340);
        p.rect(13, 17, 38, 1, 0x998880);
        p.disc(24, 30, 8, 8, C.ink);
        p.disc(24, 30, 6, 6, 0xd9cbb0);
        p.disc(41, 30, 6, 6, C.ink);
        p.disc(41, 30, 4, 4, 0xd9cbb0);
        p.rect(15, 42, 34, 3, C.ink);
      });
      if (lit) {
        p.line(24, 30, 28, 26, C.red, 1);
        p.line(41, 30, 39, 27, C.red, 1);
        for (let x = 16; x < 48; x += 4) p.rect(x, 43, 2, 1, C.ember);
      }
      break;
    case 'pod':
      body(() => {
        p.disc(32, 34, 13, 16, 0x211d32);
        p.disc(31, 33, 11, 14, 0x403751);
        p.disc(28, 28, 4, 6, 0x625975);
        for (const x of [20, 44]) p.line(x, 44, 32, 52, 0x211d32, 3);
      });
      if (lit) {
        p.disc(33, 36, 4, 5, C.tealDark);
        p.disc(33, 36, 2, 3, C.teal);
      }
      break;
    case 'vein':
      body(() => {
        for (const [x, bend] of [
          [22, 6],
          [34, -5],
          [44, 4]
        ]) {
          p.line(x, 6, x + bend, 30, 0x211d32, 5);
          p.line(x + bend, 30, x - bend / 2, 58, 0x211d32, 5);
          p.line(x, 6, x + bend, 30, 0x536081, 2);
          p.line(x + bend, 30, x - bend / 2, 58, 0x536081, 2);
        }
      });
      if (lit) {
        p.disc(28, 30, 2, 2, C.teal);
        p.disc(29, 30, 1, 1, C.crystal);
      }
      break;
  }
  return lit ? p : p.finish();
}

export const propSheet = (lit: boolean) =>
  sheet(PROPS.map((name) => prop(name, lit)));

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

// Data URLs of the item icons, for the interface.
export function interfaceArt() {
  const items = Object.fromEntries(
    ITEM_KINDS.map((kind) => [kind, sheet([itemPix(kind)], 2).toDataURL()])
  ) as Record<ItemId, string>;
  return { items };
}
