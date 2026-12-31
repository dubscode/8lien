import { EnemyId, ItemId, KeyId } from './content';

export type Theme = 'station' | 'reactor' | 'hive';

// [x0, y0, x1, y1, height]: every floor cell in the rectangle gets this height.
type Area = readonly [number, number, number, number, number];

// [x0, y0, x1, y1, from, to, axis]: floor rises evenly from `from` to `to` along the axis.
type Stairs = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  'x' | 'y'
];

export interface LevelDef {
  name: string;
  intro: string;
  theme: Theme;
  map: readonly string[];
  areas?: readonly Area[];
  stairs?: readonly Stairs[];
}

export type WallKind = 0 | 1 | 2 | 3;

export interface Spawn<T> {
  id: number;
  x: number;
  z: number;
  kind: T;
}

export interface DoorSpawn {
  id: number;
  x: number;
  z: number;
  key: KeyId | null;
  // A secret door looks like wall until the player tries it.
  secret: boolean;
}

export interface Level {
  def: LevelDef;
  width: number;
  depth: number;
  // 0 is open floor; 1 to 3 are wall kinds.
  walls: Uint8Array;
  floor: Float32Array;
  start: { x: number; z: number };
  exit: { x: number; z: number };
  enemies: Spawn<EnemyId>[];
  pickups: Spawn<ItemId>[];
  doors: DoorSpawn[];
  terminals: { x: number; z: number }[];
  lights: { x: number; z: number; alarm: boolean }[];
  crates: { x: number; z: number }[];
}

export const CEILING = 3.5;
export const STEP = 0.3;
export const CRATE = 0.8;

const WALLS: Record<string, WallKind> = { '#': 1, '%': 2, '=': 3 };

const ENEMY_GLYPHS: Record<string, EnemyId> = {
  s: 'facehugger',
  t: 'xenomorph',
  p: 'chestburster',
  h: 'android',
  W: 'alpha',
  S: 'queen',
  o: 'egg'
};

const PICKUP_GLYPHS: Record<string, ItemId> = {
  m: 'medkit',
  i: 'stim',
  a: 'ammo-rivets',
  e: 'ammo-shells',
  u: 'ammo-cells',
  f: 'ammo-fuel',
  v: 'vest',
  H: 'hardsuit',
  r: 'key-red',
  g: 'key-green',
  b: 'key-blue',
  '2': 'pistol',
  '3': 'scatter',
  '4': 'repeater',
  '5': 'lance',
  '6': 'flamer'
};

const DOOR_GLYPHS: Record<string, KeyId | null> = {
  D: null,
  R: 'red',
  G: 'green',
  B: 'blue',
  '?': null
};

export function parseLevel(def: LevelDef): Level {
  const depth = def.map.length;
  const width = def.map[0].length;
  const level: Level = {
    def,
    width,
    depth,
    walls: new Uint8Array(width * depth),
    floor: new Float32Array(width * depth),
    start: { x: 1.5, z: 1.5 },
    exit: { x: 1.5, z: 1.5 },
    enemies: [],
    pickups: [],
    doors: [],
    terminals: [],
    lights: [],
    crates: []
  };

  def.map.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`${def.name}: row ${y} is ${row.length} wide`);
    }
    [...row].forEach((glyph, x) => {
      const id = y * width + x;
      const at = { x: x + 0.5, z: y + 0.5 };

      if (glyph in WALLS) level.walls[id] = WALLS[glyph];
      else if (glyph === 'P') level.start = at;
      else if (glyph === 'X') level.exit = at;
      else if (glyph === 'T') level.terminals.push(at);
      else if (glyph === 'L' || glyph === 'l') {
        level.lights.push({ ...at, alarm: glyph === 'l' });
      } else if (glyph === 'c') level.crates.push(at);
      else if (glyph in ENEMY_GLYPHS) {
        level.enemies.push({ id, ...at, kind: ENEMY_GLYPHS[glyph] });
      } else if (glyph in PICKUP_GLYPHS) {
        level.pickups.push({ id, ...at, kind: PICKUP_GLYPHS[glyph] });
      } else if (glyph in DOOR_GLYPHS) {
        level.doors.push({
          id,
          ...at,
          key: DOOR_GLYPHS[glyph],
          secret: glyph === '?'
        });
      } else if (glyph !== '.') {
        throw new Error(`${def.name}: unknown glyph "${glyph}" at ${x},${y}`);
      }
    });
  });

  for (const [x0, y0, x1, y1, height] of def.areas ?? []) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) level.floor[y * width + x] = height;
    }
  }

  for (const [x0, y0, x1, y1, from, to, axis] of def.stairs ?? []) {
    const steps = axis === 'x' ? x1 - x0 + 1 : y1 - y0 + 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const step = axis === 'x' ? x - x0 : y - y0;
        level.floor[y * width + x] =
          from + ((to - from) * (step + 1)) / (steps + 1);
      }
    }
  }

  return level;
}

export function cellAt(level: Level, x: number, z: number) {
  return Math.floor(z) * level.width + Math.floor(x);
}

export function isWall(level: Level, x: number, z: number) {
  if (x < 0 || z < 0 || x >= level.width || z >= level.depth) return true;
  return level.walls[cellAt(level, x, z)] !== 0;
}

export function floorAt(level: Level, x: number, z: number) {
  return isWall(level, x, z) ? CEILING : level.floor[cellAt(level, x, z)];
}
