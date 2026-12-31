import {
  AMMO_MAX,
  AMMO_PICKUP,
  ARMOR,
  ARMOR_BONUSES,
  AmmoId,
  ArmorId,
  BonusId,
  CharacterId,
  DECK_XP,
  DIFFICULTIES,
  DifficultyId,
  ENEMIES,
  EnemyDef,
  EnemyId,
  ITEM_NAMES,
  ItemId,
  LOOT_SLOTS,
  Loot,
  MAX_HEALTH,
  MEDKIT_HEAL,
  PACK_SLOTS,
  RARITIES,
  RARITY_IDS,
  RarityId,
  SECRET_XP,
  STAT_MAX,
  STIM_HEAL,
  STIM_SECONDS,
  StatId,
  TIER_COSTS,
  WEAPONS,
  WEAPON_BONUSES,
  WEAPON_IDS,
  WeaponId,
  levelOf,
  lootName
} from './content';
import { Context, Effect, Random, Schema } from 'effect';
import {
  DoorSnapshot,
  EnemySnapshot,
  OutcomeSnapshot,
  PlayerSnapshot,
  PoolSnapshot,
  ShotSnapshot,
  StanceSnapshot,
  WeaponSnapshot,
  newArm,
  newBody,
  newDoor,
  newEnemy,
  newOutcome,
  newPool,
  newShot,
  newStance,
  nextArm,
  nextBody,
  nextDoor,
  nextEnemy,
  nextOutcome,
  nextPool,
  nextShot,
  nextStance
} from './machines';
import {
  CEILING,
  CRATE,
  DoorSpawn,
  Level,
  STEP,
  Spawn,
  isWall,
  parseLevel
} from './level';
import { PROGRESS, PackItem, PlayerSave, SaveGame } from './save';

import { LEVELS } from './levels';

export type SoundName =
  | 'shot'
  | 'scatter'
  | 'lance'
  | 'swing'
  | 'empty'
  | 'hit'
  | 'kill'
  | 'hurt'
  | 'pickup'
  | 'door'
  | 'denied'
  | 'spit'
  | 'alert'
  | 'roar'
  | 'flame'
  | 'ping'
  | 'heart'
  | 'levelup'
  | 'scrap'
  | 'hatch'
  | 'leap'
  | 'secret'
  | 'buy'
  | 'smash';

export type GameEvent = { type: 'save' } | { type: 'exit' } | { type: 'died' };

// The world being played. Every rule of the game reads and changes it through this service.
export class Game extends Context.Service<Game, World>()('@8lien/game/Game') {}

// What the game asks of whatever runs it: play a sound, and hear that the player saved, left or died.
export class Host extends Context.Service<
  Host,
  {
    sound(name: SoundName): Effect.Effect<void>;
    report(event: GameEvent): Effect.Effect<void>;
  }
>()('@8lien/game/Host') {}

export class LevelError extends Schema.TaggedError<LevelError>()('LevelError', {
  index: Schema.Number
}) {}

export class PackError extends Schema.TaggedError<PackError>()('PackError', {
  reason: Schema.Literals([
    'empty-slot',
    'keycard',
    'health-full',
    'no-points',
    'stat-full',
    'no-scrap',
    'maxed',
    'no-repair'
  ])
}) {}

export interface Input {
  forward: number;
  strafe: number;
  turn: number;
  fire: boolean;
  use: boolean;
  jump: boolean;
  crouch: boolean;
  slot: number | null;
  // Steps through the carried weapons: 1 is the next one, -1 the one before.
  cycle: number;
}

export interface Player {
  character: CharacterId;
  x: number;
  z: number;
  y: number;
  yaw: number;
  health: number;
  weapons: WeaponId[];
  weapon: WeaponId;
  ammo: Record<AmmoId, number>;
  armor: {
    id: ArmorId;
    durability: number;
    max: number;
    absorb: number;
  } | null;
  pack: PackItem[];
  difficulty: DifficultyId;
  xp: number;
  points: number;
  stats: Record<StatId, number>;
  scrap: number;
  tiers: Record<string, number>;
  fitted: Record<string, Loot>;
  loot: Loot[];
  // Where the last hit came from, as an angle from straight ahead, or null for a hit with no direction.
  struck: number | null;
  body: PlayerSnapshot;
  arm: WeaponSnapshot;
  stance: StanceSnapshot;
  walked: number;
}

export interface Enemy {
  id: number;
  kind: EnemyId;
  def: EnemyDef;
  x: number;
  z: number;
  y: number;
  health: number;
  max: number;
  ai: EnemySnapshot;
  timer: number;
  special: number;
  // The wait before the next leap, and the direction of the leap under way.
  leap: number;
  dash: { x: number; z: number } | null;
  enraged: boolean;
  unseen: number;
  flash: number;
  age: number;
}

export interface Projectile {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  damage: number;
  friendly: boolean;
  struck: Set<number>;
  state: ShotSnapshot;
}

export interface Door {
  spawn: DoorSpawn;
  state: DoorSnapshot;
  open: number;
  timer: number;
}

// Acid blood left where an alien died. It burns the player who stands in it until it dries.
export interface Pool {
  x: number;
  y: number;
  z: number;
  radius: number;
  state: PoolSnapshot;
}

// Found loot lying on the floor until the player walks over it.
export interface Drop {
  id: number;
  x: number;
  y: number;
  z: number;
  loot: Loot;
}

// Something for the view to show for a moment: a spray, sparks, flame or a damage number.
export interface Burst {
  kind: 'acid' | 'milk' | 'spark' | 'splinter' | 'flame' | 'number';
  x: number;
  y: number;
  z: number;
  dx?: number;
  dz?: number;
  value?: number;
}

const POOL_DAMAGE = 6;
const POOL_TICK = 0.5;
// Height above the floor at which acid no longer reaches the player.
const POOL_CLEAR = 0.15;
// Height above the floor that a crouch gets under.
const DUCK_UNDER = 0.7;

export interface World {
  index: number;
  level: Level;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  pools: Pool[];
  doors: Map<number, Door>;
  // How far each crate and terminal stands above its floor cell.
  blocks: Map<number, number>;
  // The health each unbroken crate has left.
  crates: Map<number, number>;
  pickups: Spawn<ItemId>[];
  drops: Drop[];
  // What happened in the last frame, for the view.
  bursts: Burst[];
  // The motion tracker: where the moving aliens were at its last sweep, in tracker widths from the player.
  tracker: { blips: { x: number; y: number }[]; wait: number };
  heart: number;
  killed: number[];
  taken: number[];
  broken: number[];
  seen: Uint8Array;
  flow: Int16Array;
  flowCell: number;
  kills: number;
  seconds: number;
  message: string;
  messageTime: number;
  spawned: number;
  outcome: OutcomeSnapshot;
}

const PLAYER_RADIUS = 0.25;
const PLAYER_SPEED = 3.6;
const EYE = 1.1;
const DOOR_SECONDS = 0.45;
const CRATE_HEALTH = 30;
const ARMOR_IDS = Object.keys(ARMOR) as ArmorId[];

export const maxHealth = ({ stats }: Pick<Player, 'stats'>) =>
  MAX_HEALTH + 10 * stats.vigor;

export const trackerRange = ({ character }: Pick<Player, 'character'>) =>
  character === 'bishop' ? 20 : 12;

type Build = Pick<Player, 'character' | 'stats' | 'tiers' | 'fitted'>;

const tierOf = (player: Build, weapon: WeaponId) => player.tiers[weapon] ?? 0;

export function ammoMax(player: Build, ammo: AmmoId) {
  const upgraded = WEAPON_IDS.filter(
    (id) => WEAPONS[id].ammo === ammo && tierOf(player, id) >= 3
  ).length;
  return Math.round(
    AMMO_MAX[ammo] *
      (player.character === 'hicks' ? 1.5 : 1) *
      (1 + 0.5 * upgraded)
  );
}

// A weapon as this player fires it: its tiers, its found bonuses, the Aim stat and the class all count.
export function wield(player: Build, id: WeaponId) {
  const def = WEAPONS[id];
  const tier = tierOf(player, id);
  const bonus = (key: BonusId) =>
    1 + (player.fitted[id]?.bonus[key] ?? 0) / 100;
  return {
    ...def,
    damage:
      def.damage *
      (1 + 0.06 * player.stats.aim) *
      (tier >= 1 ? 1.2 : 1) *
      bonus('damage'),
    cooldown: def.cooldown / ((tier >= 2 ? 1.2 : 1) * bonus('rate')),
    spread:
      (def.spread *
        (1 - 0.06 * player.stats.aim) *
        (player.character === 'hicks' ? 0.6 : 1)) /
      bonus('steady'),
    range: def.range * (!def.ammo && tier >= 3 ? 1.4 : 1)
  };
}

function wear(id: ArmorId, bonus: Loot['bonus'] = {}) {
  const max = Math.round(
    ARMOR[id].durability * (1 + (bonus.plating ?? 0) / 100)
  );
  return {
    id,
    max,
    durability: max,
    absorb: Math.min(0.8, ARMOR[id].absorb * (1 + (bonus.absorb ?? 0) / 100))
  };
}

const cell = (level: Level, x: number, z: number) =>
  Math.floor(z) * level.width + Math.floor(x);

export function newPlayer(
  character: CharacterId = 'ripley',
  difficulty: DifficultyId = 'normal'
): PlayerSave {
  const hand = character === 'alien' ? 'claws' : 'cutter';
  const ripley = character === 'ripley';
  return {
    ...PROGRESS,
    difficulty,
    character,
    x: 0,
    z: 0,
    yaw: 0,
    health: MAX_HEALTH,
    weapons: ripley ? [hand, 'flamer'] : [hand],
    weapon: hand,
    ammo: { rivets: 0, shells: 0, cells: 0, fuel: ripley ? 120 : 0 },
    armor: null,
    pack: []
  };
}

// A saved game restores its level as it was; without one the player arrives at the level's start.
export const createWorld = Effect.fn('createWorld')(function* (
  index: number,
  carried: PlayerSave,
  save: SaveGame | null
) {
  if (!LEVELS[index]) return yield* new LevelError({ index });
  const level = parseLevel(LEVELS[index]);
  const killed = save ? [...save.killed] : [];
  const taken = save ? [...save.taken] : [];
  const broken = save ? [...save.broken] : [];
  const unlocked = new Set(save?.unlocked);
  // Keycards belong to their level, so they stay behind when the lift goes down.
  const from = save?.player ?? {
    ...carried,
    ...level.start,
    yaw: 0,
    pack: carried.pack.filter((item) => !item.startsWith('key-'))
  };

  const seen = new Uint8Array(level.width * level.depth);
  if (save)
    [...save.seen].forEach((flag, i) => (seen[i] = flag === '1' ? 1 : 0));

  const crates = level.crates
    .map((crate) => cell(level, crate.x, crate.z))
    .filter((id) => !broken.includes(id));
  // A crate is low enough to jump onto. A terminal is not.
  const blocks = new Map([
    ...crates.map((id) => [id, CRATE] as const),
    ...level.terminals.map(
      (terminal) => [cell(level, terminal.x, terminal.z), CEILING] as const
    )
  ]);

  const world: World = {
    index,
    level,
    player: {
      ...from,
      weapons: [...from.weapons],
      ammo: { ...from.ammo },
      armor: from.armor && { ...from.armor },
      pack: [...from.pack],
      stats: { ...from.stats },
      tiers: { ...from.tiers },
      fitted: { ...from.fitted },
      loot: [...from.loot],
      struck: null,
      y: ground({ level, blocks }, from.x, from.z),
      body: newBody(),
      arm: newArm(),
      stance: newStance(),
      walked: 0
    },
    enemies: level.enemies
      .filter((spawn) => !killed.includes(spawn.id))
      .map((spawn) =>
        spawnEnemy(
          level,
          spawn.id,
          spawn.kind,
          spawn.x,
          spawn.z,
          from.difficulty
        )
      ),
    projectiles: [],
    doors: new Map(
      level.doors.map((spawn) => [
        spawn.id,
        {
          spawn,
          state: newDoor(
            (spawn.key !== null || spawn.secret) && !unlocked.has(spawn.id)
          ),
          open: 0,
          timer: 0
        }
      ])
    ),
    blocks,
    crates: new Map(crates.map((id) => [id, CRATE_HEALTH])),
    pickups: level.pickups.filter((spawn) => !taken.includes(spawn.id)),
    drops: [],
    bursts: [],
    tracker: { blips: [], wait: 0 },
    heart: 0,
    killed,
    taken,
    broken,
    seen,
    flow: new Int16Array(level.width * level.depth),
    flowCell: -1,
    kills: save?.kills ?? 0,
    seconds: save?.seconds ?? 0,
    message: '',
    messageTime: 0,
    pools: [],
    spawned: 0,
    outcome: newOutcome()
  };
  if (!save) {
    // Arrive facing the longest clear view, not a wall.
    const views = [0, 1, 2, 3].map((turn) => (turn * Math.PI) / 2);
    const clear = (yaw: number) =>
      castWall(world, from.x, from.z, Math.sin(yaw), -Math.cos(yaw), 30);
    world.player.yaw = views.reduce((best, yaw) =>
      clear(yaw) > clear(best) ? yaw : best
    );
  }
  yield* look(world);
  return world;
});

export function toSave(world: World): SaveGame {
  const { player } = world;
  return {
    version: 2,
    level: world.index,
    broken: [...world.broken],
    player: {
      character: player.character,
      x: player.x,
      z: player.z,
      yaw: player.yaw,
      health: player.health,
      weapons: [...player.weapons],
      weapon: player.weapon,
      ammo: { ...player.ammo },
      armor: player.armor && { ...player.armor },
      pack: [...player.pack],
      difficulty: player.difficulty,
      xp: player.xp,
      points: player.points,
      stats: { ...player.stats },
      scrap: player.scrap,
      tiers: { ...player.tiers },
      fitted: { ...player.fitted },
      loot: [...player.loot]
    },
    killed: [...world.killed],
    taken: [...world.taken],
    unlocked: [...world.doors.values()]
      .filter(
        (door) =>
          (door.spawn.key || door.spawn.secret) && door.state.value !== 'locked'
      )
      .map((door) => door.spawn.id),
    seen: Array.from(world.seen, (flag) => (flag ? '1' : '0')).join(''),
    kills: world.kills,
    seconds: Math.round(world.seconds)
  };
}

function spawnEnemy(
  level: Level,
  id: number,
  kind: EnemyId,
  x: number,
  z: number,
  difficulty: DifficultyId
): Enemy {
  const max = Math.round(
    ENEMIES[kind].health * DIFFICULTIES[difficulty].health
  );
  return {
    id,
    kind,
    def: ENEMIES[kind],
    x,
    z,
    y: level.floor[cell(level, x, z)],
    health: max,
    max,
    ai: newEnemy(),
    timer: 0,
    special: 6,
    leap: 0.6,
    dash: null,
    enraged: false,
    unseen: 0,
    flash: 0,
    age: 0
  };
}

export const isAlive = (enemy: Enemy) => enemy.ai.value !== 'dead';

export const isEnraged = (enemy: Enemy) =>
  enemy.def.boss && enemy.health < enemy.max / 2;

export const bossOf = (world: World) =>
  world.enemies.find((enemy) => enemy.def.boss && isAlive(enemy));

export const packCount = (pack: readonly PackItem[]) =>
  pack.filter((item) => !item.startsWith('key-')).length;

export const say = (world: World, text: string) =>
  Effect.sync(() => {
    world.message = text;
    world.messageTime = 3;
  });

const sound = (name: SoundName) =>
  Effect.gen(function* () {
    const host = yield* Host;
    yield* host.sound(name);
  });

const report = (event: GameEvent) =>
  Effect.gen(function* () {
    const host = yield* Host;
    yield* host.report(event);
  });

function doorShut(world: World, id: number) {
  const door = world.doors.get(id);
  return door !== undefined && door.open < 0.9;
}

const shut = (world: World, x: number, z: number) =>
  isWall(world.level, x, z) || doorShut(world, cell(world.level, x, z));

// The height to stand at in a cell: its floor, or the top of what stands on it.
function ground(
  { level, blocks }: Pick<World, 'level' | 'blocks'>,
  x: number,
  z: number
) {
  const id = cell(level, x, z);
  return level.floor[id] + (blocks.get(id) ?? 0);
}

// Shots and sight stop at walls, shut doors, crates and terminals, but not at the crate the player stands on.
function solidCell(world: World, x: number, z: number) {
  if (shut(world, x, z)) return true;
  const id = cell(world.level, x, z);
  return (
    world.blocks.has(id) &&
    id !== cell(world.level, world.player.x, world.player.z)
  );
}

const corners = (r: number) =>
  [
    [-r, -r],
    [r, -r],
    [-r, r],
    [r, r]
  ] as const;

// Whether a body with its feet at `feet` cannot stand at this spot.
function blocked(world: World, x: number, z: number, feet: number, r: number) {
  return corners(r).some(
    ([dx, dz]) =>
      shut(world, x + dx, z + dz) || ground(world, x + dx, z + dz) - feet > STEP
  );
}

// A body stands on the highest ground it overlaps, so it cannot sink beside a ledge and get wedged.
const footing = (world: World, x: number, z: number, r: number) =>
  Math.max(...corners(r).map(([dx, dz]) => ground(world, x + dx, z + dz)));

const move = (
  world: World,
  body: { x: number; z: number; y: number },
  dx: number,
  dz: number,
  radius: number,
  dt: number,
  // How high the feet are above the ground, for a body in a jump.
  air = 0
) =>
  Effect.sync(() => {
    const feet = body.y + air;
    if (!blocked(world, body.x + dx, body.z, feet, radius)) body.x += dx;
    if (!blocked(world, body.x, body.z + dz, feet, radius)) body.z += dz;

    const under = footing(world, body.x, body.z, radius);
    // In a jump the feet keep their height, so the ground that rose underfoot is handed back.
    if (air > 0) {
      const lift = under - body.y;
      body.y = under;
      return lift;
    }
    body.y =
      under > body.y
        ? Math.min(under, body.y + 5 * dt)
        : Math.max(under, body.y - 9 * dt);
    return 0;
  });

// Distance along a ray to the first wall, crate or shut door, capped at `max`.
function castWall(
  world: World,
  x: number,
  z: number,
  dx: number,
  dz: number,
  max: number
) {
  let cx = Math.floor(x);
  let cz = Math.floor(z);
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const deltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
  let sideX = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - x : x - cx) * deltaX;
  let sideZ = dz === 0 ? Infinity : (dz > 0 ? cz + 1 - z : z - cz) * deltaZ;
  let distance = 0;

  while (distance < max) {
    if (sideX < sideZ) {
      distance = sideX;
      sideX += deltaX;
      cx += stepX;
    } else {
      distance = sideZ;
      sideZ += deltaZ;
      cz += stepZ;
    }
    if (solidCell(world, cx + 0.5, cz + 0.5)) return Math.min(distance, max);
  }
  return max;
}

function sees(world: World, ax: number, az: number, bx: number, bz: number) {
  const distance = Math.hypot(bx - ax, bz - az);
  if (distance < 0.01) return true;
  return (
    castWall(
      world,
      ax,
      az,
      (bx - ax) / distance,
      (bz - az) / distance,
      distance
    ) >= distance
  );
}

const look = (world: World) =>
  Effect.sync(() => {
    const { level, player } = world;
    const px = Math.floor(player.x);
    const pz = Math.floor(player.z);
    for (let z = pz - 4; z <= pz + 4; z++) {
      for (let x = px - 4; x <= px + 4; x++) {
        if (x < 0 || z < 0 || x >= level.width || z >= level.depth) continue;
        const id = z * level.width + x;
        if (world.seen[id]) continue;
        // A wall is seen when the cell in front of it is, so look at the near face.
        const tx = x + 0.5 + Math.sign(px - x) * 0.6;
        const tz = z + 0.5 + Math.sign(pz - z) * 0.6;
        if (sees(world, player.x, player.z, tx, tz)) world.seen[id] = 1;
      }
    }
  });

// Steps to the player from every cell, through unlocked doors, for enemies that cannot see the player.
const chart = (world: World) =>
  Effect.sync(() => {
    const { level, flow, player } = world;
    const start = cell(level, player.x, player.z);
    if (start === world.flowCell) return;
    world.flowCell = start;
    flow.fill(-1);
    flow[start] = 0;
    const queue = [start];

    for (let head = 0; head < queue.length; head++) {
      const id = queue[head];
      for (const next of [id - 1, id + 1, id - level.width, id + level.width]) {
        if (next < 0 || next >= flow.length || flow[next] >= 0) continue;
        if (level.walls[next] || world.blocks.has(next)) continue;
        if (world.doors.get(next)?.state.value === 'locked') continue;
        if (Math.abs(level.floor[next] - level.floor[id]) > STEP) continue;
        flow[next] = flow[id] + 1;
        queue.push(next);
      }
    }
  });

const harm = Effect.fnUntraced(function* (
  world: World,
  amount: number,
  from?: { x: number; z: number }
) {
  const { player } = world;
  const damage = amount * DIFFICULTIES[player.difficulty].damage;
  let taken = damage;
  player.struck = from
    ? Math.atan2(from.x - player.x, player.z - from.z) - player.yaw
    : null;

  if (player.armor) {
    const absorbed = damage * player.armor.absorb;
    taken -= absorbed;
    player.armor.durability -= absorbed;
    if (player.armor.durability <= 0) {
      yield* say(world, `${ARMOR[player.armor.id].name} is destroyed`);
      player.armor = null;
    }
  }

  player.health = Math.max(0, player.health - taken);
  player.body = nextBody(player.body, { type: 'HIT' });
  yield* sound('hurt');
});

// Experience raises the character level; each new level gives a point to spend and fills the health.
const earn = Effect.fnUntraced(function* (world: World, xp: number) {
  const { player } = world;
  const before = levelOf(player.xp);
  player.xp += xp;
  const level = levelOf(player.xp);
  if (level === before) return;
  player.points += level - before;
  player.health = maxHealth(player);
  yield* sound('levelup');
  yield* say(world, `Level ${level}. Spend your point in the pack.`);
});

const pick = <T>(from: readonly T[]) =>
  Effect.map(Random.next, (roll) => from[Math.floor(roll * from.length)]);

// Leaves a found weapon or armor on the floor. `best` makes it as rare as loot gets.
const drop = Effect.fnUntraced(function* (
  world: World,
  x: number,
  z: number,
  best = false
) {
  const roll = yield* Random.next;
  const rarity: RarityId =
    best || roll > 0.9 ? 'epic' : roll > 0.6 ? 'rare' : 'uncommon';
  const weapons: WeaponId[] =
    world.player.character === 'alien'
      ? ['claws']
      : WEAPON_IDS.filter(
          (id) => id !== 'claws' && WEAPONS[id].slot <= world.index + 3
        );
  const kind = yield* pick([...weapons, ...ARMOR_IDS]);
  const bonuses =
    kind in ARMOR
      ? ARMOR_BONUSES
      : WEAPON_BONUSES.filter(
          (id) => id !== 'steady' || WEAPONS[kind as WeaponId].spread > 0
        );
  const bonus: Record<string, number> = {};
  for (let i = 0; i <= RARITY_IDS.indexOf(rarity); i++) {
    const id = yield* pick(bonuses);
    bonus[id] = (bonus[id] ?? 0) + 8 + Math.floor((yield* Random.next) * 8);
  }
  world.drops.push({
    id: world.spawned++,
    x,
    y: world.level.floor[cell(world.level, x, z)],
    z,
    loot: { kind, rarity, bonus }
  });
});

const DROP_CHANCE: Partial<Record<EnemyId, number>> = { android: 0.3, egg: 0 };

// An enemy dies. An egg that opened dies too, but that is no kill.
const slay = Effect.fnUntraced(function* (
  world: World,
  enemy: Enemy,
  hatched = false
) {
  const { player } = world;
  enemy.ai = nextEnemy(enemy.ai, 'DIE');
  enemy.age = 0;
  if (enemy.id < world.level.width * world.level.depth) {
    world.killed.push(enemy.id);
  }
  if (hatched) return;

  world.kills++;
  yield* sound(enemy.def.boss ? 'roar' : 'kill');
  if (enemy.kind !== 'android' && enemy.kind !== 'egg') {
    world.pools.push({
      x: enemy.x,
      y: world.level.floor[cell(world.level, enemy.x, enemy.z)],
      z: enemy.z,
      radius: enemy.def.radius * 1.5 + 0.3,
      state: newPool()
    });
  }
  player.scrap +=
    Math.ceil(enemy.def.xp / 5) + Math.floor((yield* Random.next) * 4);
  if (
    enemy.def.boss ||
    (yield* Random.next) < (DROP_CHANCE[enemy.kind] ?? 0.12)
  ) {
    yield* drop(world, enemy.x, enemy.z, enemy.def.boss);
  }
  yield* earn(world, enemy.def.xp);
  if (enemy.def.boss)
    yield* say(world, `${enemy.def.name} is dead. The lift is open.`);
});

// A crate takes a few hits, then breaks open and stops being a step.
const smash = Effect.fnUntraced(function* (
  world: World,
  id: number,
  damage: number
) {
  const left = (world.crates.get(id) ?? 0) - damage;
  const x = (id % world.level.width) + 0.5;
  const z = Math.floor(id / world.level.width) + 0.5;
  world.bursts.push({ kind: 'splinter', x, y: world.level.floor[id] + 0.5, z });
  if (left > 0) {
    world.crates.set(id, left);
    return;
  }
  world.crates.delete(id);
  world.blocks.delete(id);
  world.broken.push(id);
  world.flowCell = -1;
  const scrap = 6 + Math.floor((yield* Random.next) * 9);
  world.player.scrap += scrap;
  yield* sound('smash');
  yield* say(world, `${scrap} scrap from the crate`);
  if ((yield* Random.next) < 0.2) yield* drop(world, x, z);
});

const wound = Effect.fnUntraced(function* (
  world: World,
  enemy: Enemy,
  damage: number
) {
  if (!isAlive(enemy)) return;
  enemy.health -= damage;
  enemy.flash = 0.12;
  world.bursts.push(
    {
      kind: enemy.kind === 'android' ? 'milk' : 'acid',
      x: enemy.x,
      y: enemy.y + enemy.def.height * 0.6,
      z: enemy.z
    },
    {
      kind: 'number',
      x: enemy.x,
      y: enemy.y + enemy.def.height + 0.25,
      z: enemy.z,
      value: Math.round(damage)
    }
  );

  if (enemy.health <= 0) {
    yield* slay(world, enemy);
    return;
  }

  yield* sound('hit');
  if (enemy.def.stagger > 0) {
    enemy.ai = nextEnemy(enemy.ai, 'HURT');
    if (enemy.ai.value === 'hurt') enemy.timer = enemy.def.stagger;
  } else if (enemy.ai.value === 'idle') {
    enemy.ai = nextEnemy(enemy.ai, 'SEE');
  }
});

const fire = Effect.fnUntraced(function* (world: World) {
  const { player } = world;
  const weapon = wield(player, player.weapon);
  const melee = !weapon.ammo;
  const flame = player.weapon === 'flamer';

  if (weapon.ammo && player.ammo[weapon.ammo] <= 0) {
    yield* sound('empty');
    player.arm = nextArm(player.arm, { type: 'EMPTY', wait: 0.3 });
    yield* say(world, `Out of ${weapon.ammo}`);
    return;
  }
  if (weapon.ammo) player.ammo[weapon.ammo]--;
  player.arm = nextArm(player.arm, { type: 'FIRE', wait: weapon.cooldown });
  yield* sound(
    melee
      ? 'swing'
      : flame
        ? 'flame'
        : player.weapon === 'scatter'
          ? 'scatter'
          : player.weapon === 'lance'
            ? 'lance'
            : 'shot'
  );

  if (weapon.projectile) {
    world.projectiles.push({
      x: player.x,
      z: player.z,
      y: player.y + EYE - 0.2,
      vx: Math.sin(player.yaw) * 16,
      vz: -Math.cos(player.yaw) * 16,
      damage: weapon.damage,
      friendly: true,
      struck: new Set(),
      state: newShot()
    });
    return;
  }

  for (let pellet = 0; pellet < weapon.pellets; pellet++) {
    // A crouch steadies the aim.
    const spread =
      weapon.spread * (player.stance.value === 'crouching' ? 0.5 : 1);
    const angle = player.yaw + ((yield* Random.next) - 0.5) * 2 * spread;
    const dx = Math.sin(angle);
    const dz = -Math.cos(angle);
    const reach = castWall(world, player.x, player.z, dx, dz, weapon.range);
    let target: Enemy | undefined;
    let nearest = reach;

    for (const enemy of world.enemies) {
      if (!isAlive(enemy)) continue;
      const ex = enemy.x - player.x;
      const ez = enemy.z - player.z;
      const along = ex * dx + ez * dz;
      if (along < 0 || along > nearest) continue;
      if (Math.abs(ex * dz - ez * dx) > enemy.def.radius + 0.12) continue;
      nearest = along;
      target = enemy;
    }
    const y = player.y + eyeHeight(player) - 0.2;
    if (flame) {
      world.bursts.push({
        kind: 'flame',
        x: player.x + dx * 0.8,
        y,
        z: player.z + dz * 0.8,
        dx,
        dz
      });
    }
    if (target) {
      yield* wound(world, target, weapon.damage);
    } else if (reach < weapon.range) {
      // The shot ended on something solid: a crate takes the hit, anything else throws sparks.
      const id = cell(
        world.level,
        player.x + dx * (reach + 0.01),
        player.z + dz * (reach + 0.01)
      );
      if (world.crates.has(id)) yield* smash(world, id, weapon.damage);
      else if (!melee && !flame) {
        world.bursts.push({
          kind: 'spark',
          x: player.x + dx * (reach - 0.05),
          y,
          z: player.z + dz * (reach - 0.05)
        });
      }
    }
  }
});

const collect = Effect.fnUntraced(function* (
  world: World,
  pickup: Spawn<ItemId>
) {
  const { player } = world;
  const kind = pickup.kind;

  const addAmmo = (ammo: AmmoId) => {
    const max = ammoMax(player, ammo);
    if (player.ammo[ammo] >= max) return false;
    player.ammo[ammo] = Math.min(max, player.ammo[ammo] + AMMO_PICKUP[ammo]);
    return true;
  };

  if (
    player.character === 'alien' &&
    (kind.startsWith('ammo-') || kind in WEAPONS)
  ) {
    // The Alien has no use for guns, so it takes them apart.
    player.scrap += 10;
    yield* say(world, 'Torn apart for 10 scrap');
    yield* sound('scrap');
    return true;
  }

  if (kind.startsWith('ammo-')) {
    if (!addAmmo(kind.slice(5) as AmmoId)) return false;
  } else if (kind in WEAPONS) {
    const weapon = kind as WeaponId;
    const ammo = WEAPONS[weapon].ammo;
    const owned = player.weapons.includes(weapon);
    if (owned && !(ammo && addAmmo(ammo))) return false;
    if (!owned) {
      player.weapons.push(weapon);
      player.weapon = weapon;
      if (ammo) addAmmo(ammo);
    }
  } else if (kind.startsWith('key-')) {
    player.pack.push(kind as PackItem);
  } else if (kind in ARMOR && !player.armor) {
    player.armor = wear(kind as ArmorId);
  } else {
    if (packCount(player.pack) >= PACK_SLOTS) {
      if (world.messageTime <= 0) yield* say(world, 'Your pack is full');
      return false;
    }
    player.pack.push(kind as PackItem);
  }

  yield* say(world, ITEM_NAMES[kind]);
  yield* sound('pickup');
  return true;
});

const updateDoors = Effect.fnUntraced(function* (
  world: World,
  dt: number,
  use: boolean
) {
  const { player } = world;

  for (const door of world.doors.values()) {
    const near = (x: number, z: number, reach: number) =>
      Math.hypot(door.spawn.x - x, door.spawn.z - z) < reach;
    const playerNear = near(player.x, player.z, 1.3);
    const enemyNear = world.enemies.some(
      (enemy) =>
        isAlive(enemy) &&
        enemy.ai.value !== 'idle' &&
        near(enemy.x, enemy.z, 1.3)
    );
    const before = door.state.value;

    if (before === 'locked' && door.spawn.secret) {
      if (playerNear && use) {
        door.state = nextDoor(door.state, 'UNLOCK');
        yield* sound('secret');
        yield* earn(world, SECRET_XP);
        yield* say(world, 'A hidden room');
      } else if (playerNear && world.messageTime <= 0) {
        yield* say(world, 'This wall sounds hollow. Try it.');
      }
    } else if (before === 'locked' && playerNear) {
      const key = `key-${door.spawn.key}` as PackItem;
      if (player.pack.includes(key)) {
        door.state = nextDoor(door.state, 'UNLOCK');
        yield* say(world, `${ITEM_NAMES[key]} accepted`);
      } else if (world.messageTime <= 0) {
        yield* say(world, `Locked. Needs the ${ITEM_NAMES[key]}.`);
        yield* sound('denied');
      }
    } else if (before === 'closed' && (playerNear || enemyNear)) {
      door.state = nextDoor(door.state, 'OPEN');
    } else if (before === 'opening') {
      door.open = Math.min(1, door.open + dt / DOOR_SECONDS);
      if (door.open === 1) {
        door.state = nextDoor(door.state, 'DONE');
        door.timer = 2.5;
      }
    } else if (before === 'open') {
      door.timer -= dt;
      if (door.timer <= 0) door.state = nextDoor(door.state, 'TIMER');
    } else if (before === 'closing') {
      if (playerNear || enemyNear) {
        door.state = nextDoor(door.state, 'BLOCKED');
      } else {
        door.open = Math.max(0, door.open - dt / DOOR_SECONDS);
        if (door.open === 0) door.state = nextDoor(door.state, 'DONE');
      }
    }

    if (before !== 'opening' && door.state.value === 'opening') {
      yield* sound('door');
    }
  }
});

const spit = (world: World, enemy: Enemy, angle: number, speed: number) =>
  Effect.sync(() => {
    world.projectiles.push({
      x: enemy.x,
      z: enemy.z,
      y: enemy.y + enemy.def.height * 0.6,
      vx: Math.sin(angle) * speed,
      vz: -Math.cos(angle) * speed,
      damage: enemy.def.damage,
      friendly: false,
      struck: new Set(),
      state: newShot()
    });
  });

// A facehugger that already knows where the player is.
const hatch = (world: World, x: number, z: number) =>
  Effect.sync(() => {
    const brood = spawnEnemy(
      world.level,
      world.level.width * world.level.depth + world.spawned++,
      'facehugger',
      x,
      z,
      world.player.difficulty
    );
    brood.ai = nextEnemy(brood.ai, 'SEE');
    world.enemies.push(brood);
  });

const brood = Effect.fnUntraced(function* (
  world: World,
  enemy: Enemy,
  count: number
) {
  for (let i = 0; i < count; i++) {
    const angle = (yield* Random.next) * Math.PI * 2;
    const x = enemy.x + Math.sin(angle) * 1.4;
    const z = enemy.z + Math.cos(angle) * 1.4;
    if (!blocked(world, x, z, enemy.y, 0.3)) yield* hatch(world, x, z);
  }
});

const unleash = Effect.fnUntraced(function* (world: World, enemy: Enemy) {
  const enraged = isEnraged(enemy);
  yield* sound('roar');

  if (enemy.kind === 'alpha')
    return yield* brood(world, enemy, enraged ? 3 : 2);
  if (enraged) yield* brood(world, enemy, 2);

  const count = enraged ? 18 : 11;
  const offset = (yield* Random.next) * Math.PI;
  for (let i = 0; i < count; i++) {
    yield* spit(world, enemy, offset + (i / count) * Math.PI * 2, 5);
  }
});

export const LEAP_SECONDS = 0.4;

const updateEnemy = Effect.fnUntraced(function* (
  world: World,
  enemy: Enemy,
  dt: number
) {
  const { player } = world;
  const { def } = enemy;
  enemy.age += dt;
  enemy.flash = Math.max(0, enemy.flash - dt);
  if (!isAlive(enemy)) return;

  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const distance = Math.hypot(dx, dz);
  const inSight =
    distance < def.sight && sees(world, enemy.x, enemy.z, player.x, player.z);
  const send = (type: Parameters<typeof nextEnemy>[1], timer = 0) => {
    enemy.ai = nextEnemy(enemy.ai, type);
    enemy.timer = timer;
  };
  enemy.timer -= dt;

  if (enemy.kind === 'egg') {
    const near = distance < def.reach && inSight;
    if (enemy.ai.value === 'idle' && near) send('SEE');
    if (enemy.ai.value === 'chase' && near) {
      send('IN_REACH', def.windup);
      yield* sound('hatch');
    } else if (enemy.ai.value === 'windup' && enemy.timer <= 0) {
      yield* slay(world, enemy, true);
      yield* hatch(world, enemy.x, enemy.z);
    }
    return;
  }

  if (isEnraged(enemy) && !enemy.enraged) {
    enemy.enraged = true;
    yield* sound('roar');
    yield* say(world, `${def.name} is enraged`);
  }

  switch (enemy.ai.value) {
    case 'idle':
    case 'search':
      if (inSight) {
        send('SEE');
        yield* sound(def.boss ? 'roar' : 'alert');
      } else if (enemy.ai.value === 'search' && enemy.timer <= 0) {
        send('TIMER');
      }
      return;

    case 'chase': {
      enemy.unseen = inSight ? 0 : enemy.unseen + dt;
      if (enemy.unseen > 6) return send('LOST', 3);
      if (inSight && distance < def.reach) return send('IN_REACH', def.windup);

      enemy.special -= dt;
      if (def.boss && enemy.special <= 0 && inSight) {
        enemy.special = isEnraged(enemy) ? 5 : 8;
        return send('SPECIAL', 0.9);
      }

      // A facehugger leaps the last few steps, and so does the Alpha once it is enraged.
      enemy.leap -= dt;
      if (
        (enemy.kind === 'facehugger' ||
          (enemy.kind === 'alpha' && isEnraged(enemy))) &&
        enemy.leap <= 0 &&
        inSight &&
        distance > 1.5 &&
        distance < 5
      ) {
        enemy.leap = 3;
        enemy.dash = { x: dx / distance, z: dz / distance };
        yield* sound('leap');
        return send('SPECIAL', 0.25);
      }

      let tx = dx;
      let tz = dz;
      // A xenomorph comes in from the side, each one from its own.
      if (enemy.kind === 'xenomorph' && inSight && distance > 3) {
        const swing = Math.min(distance * 0.6, 3) * (enemy.id % 2 ? 1 : -1);
        tx -= (dz / distance) * swing;
        tz += (dx / distance) * swing;
      }
      if (!inSight) {
        const here = cell(world.level, enemy.x, enemy.z);
        let best = world.flow[here];
        if (best < 0) return;
        for (const next of [
          here - 1,
          here + 1,
          here - world.level.width,
          here + world.level.width
        ]) {
          if (world.flow[next] >= 0 && world.flow[next] < best) {
            best = world.flow[next];
            tx = (next % world.level.width) + 0.5 - enemy.x;
            tz = Math.floor(next / world.level.width) + 0.5 - enemy.z;
          }
        }
      }
      const length = Math.hypot(tx, tz);
      if (length < 0.05 || distance < def.radius + PLAYER_RADIUS + 0.1) return;
      const speed = def.speed * (isEnraged(enemy) ? 1.4 : 1) * dt;
      yield* move(
        world,
        enemy,
        (tx / length) * speed,
        (tz / length) * speed,
        def.radius,
        dt
      );
      return;
    }

    case 'windup':
      if (enemy.timer > 0) return;
      send('TIMER', 0.15);
      if (def.ranged) {
        yield* sound('spit');
        const aim = Math.atan2(dx, -dz);
        yield* spit(world, enemy, aim, 7);
        if (isEnraged(enemy)) {
          yield* spit(world, enemy, aim - 0.25, 7);
          yield* spit(world, enemy, aim + 0.25, 7);
        }
      } else if (inSight && distance < def.reach + 0.35) {
        yield* harm(world, def.damage, enemy);
      }
      return;

    case 'special':
      if (enemy.timer > 0) return;
      send('TIMER', enemy.dash ? LEAP_SECONDS : 0.3);
      if (!enemy.dash) yield* unleash(world, enemy);
      return;

    case 'unleash':
      if (enemy.dash) {
        const speed = def.speed * 3 * dt;
        yield* move(
          world,
          enemy,
          enemy.dash.x * speed,
          enemy.dash.z * speed,
          def.radius,
          dt
        );
        // A leap lands one hit, then it is spent.
        if (distance < def.radius + PLAYER_RADIUS + 0.35) {
          enemy.dash = null;
          yield* harm(world, def.damage, enemy);
        }
      }
      if (enemy.timer <= 0) {
        enemy.dash = null;
        send('TIMER', def.recover);
      }
      return;

    case 'strike':
      if (enemy.timer <= 0) send('TIMER', def.recover);
      return;

    case 'recover':
    case 'hurt':
      if (enemy.timer <= 0) send('TIMER');
      return;
  }
});

const updateProjectiles = Effect.fnUntraced(function* (
  world: World,
  dt: number
) {
  const { player } = world;

  for (const shot of world.projectiles) {
    shot.x += shot.vx * dt;
    shot.z += shot.vz * dt;
    if (solidCell(world, shot.x, shot.z)) {
      shot.state = nextShot(shot.state);
      const id = cell(world.level, shot.x, shot.z);
      if (shot.friendly && world.crates.has(id)) {
        yield* smash(world, id, shot.damage);
      }
    } else if (!shot.friendly) {
      if (Math.hypot(shot.x - player.x, shot.z - player.z) > 0.45) continue;
      // A shot aimed at a standing head passes over a crouch.
      if (player.stance.context.duck > 0.5 && shot.y - player.y > DUCK_UNDER) {
        continue;
      }
      yield* harm(world, shot.damage, {
        x: shot.x - shot.vx,
        z: shot.z - shot.vz
      });
      shot.state = nextShot(shot.state);
    } else {
      for (const enemy of world.enemies) {
        if (shot.struck.has(enemy.id) || !isAlive(enemy)) continue;
        if (
          Math.hypot(shot.x - enemy.x, shot.z - enemy.z) <
          enemy.def.radius + 0.3
        ) {
          shot.struck.add(enemy.id);
          yield* wound(world, enemy, shot.damage);
        }
      }
    }
  }
  world.projectiles = world.projectiles.filter(
    (shot) => shot.state.value === 'flying'
  );
});

const updatePickups = Effect.fnUntraced(function* (world: World) {
  const { player } = world;
  const left: Spawn<ItemId>[] = [];

  for (const pickup of world.pickups) {
    if (
      Math.hypot(pickup.x - player.x, pickup.z - player.z) <= 0.7 &&
      (yield* collect(world, pickup))
    ) {
      world.taken.push(pickup.id);
    } else {
      left.push(pickup);
    }
  }
  world.pickups = left;

  const lying: Drop[] = [];
  for (const found of world.drops) {
    if (Math.hypot(found.x - player.x, found.z - player.z) > 0.7) {
      lying.push(found);
    } else if (player.loot.length >= LOOT_SLOTS) {
      lying.push(found);
      if (world.messageTime <= 0) {
        yield* say(world, 'No room for more loot. Scrap some in the pack.');
      }
    } else {
      player.loot.push(found.loot);
      yield* say(world, `Found: ${lootName(found.loot)}`);
      yield* sound('pickup');
    }
  }
  world.drops = lying;
});

// The tracker sweeps faster the nearer the closest moving alien is, and a weak heart is heard.
const scan = Effect.fnUntraced(function* (world: World, dt: number) {
  const { player, tracker } = world;
  tracker.wait -= dt;
  if (tracker.wait <= 0) {
    const range = trackerRange(player);
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    tracker.blips = world.enemies
      .filter(
        (enemy) =>
          isAlive(enemy) && enemy.kind !== 'egg' && enemy.ai.value !== 'idle'
      )
      .map((enemy) => {
        const dx = (enemy.x - player.x) / range;
        const dz = (enemy.z - player.z) / range;
        return { x: dx * cos + dz * sin, y: dx * sin - dz * cos };
      })
      .filter((blip) => Math.hypot(blip.x, blip.y) <= 1);
    const nearest = Math.min(
      1,
      ...tracker.blips.map((blip) => Math.hypot(blip.x, blip.y))
    );
    tracker.wait = tracker.blips.length > 0 ? 0.25 + nearest * 0.9 : 1.2;
    if (tracker.blips.length > 0) yield* sound('ping');
  }

  world.heart -= dt;
  if (player.health > 0 && player.health <= 30 && world.heart <= 0) {
    world.heart = 0.8;
    yield* sound('heart');
  }
});

const updatePools = Effect.fnUntraced(function* (world: World, dt: number) {
  const { player } = world;

  for (const pool of world.pools) pool.state = nextPool(pool.state, dt);
  world.pools = world.pools.filter((pool) => pool.state.value !== 'dry');

  if (
    player.character !== 'alien' &&
    player.body.context.burn === 0 &&
    player.stance.context.air < POOL_CLEAR &&
    world.pools.some(
      (pool) =>
        Math.abs(pool.y - player.y) < STEP &&
        Math.hypot(pool.x - player.x, pool.z - player.z) < pool.radius
    )
  ) {
    player.body = nextBody(player.body, { type: 'BURN', seconds: POOL_TICK });
    yield* harm(world, POOL_DAMAGE);
    yield* say(world, 'Acid blood. Get off it.');
  }
});

// One frame of the game: the player's input first, then everything else in the level.
export const step = Effect.fnUntraced(function* (input: Input, dt: number) {
  const world = yield* Game;
  if (world.outcome.value !== 'playing') return;
  const { player, level } = world;

  world.bursts.length = 0;
  world.seconds += dt;
  world.messageTime = Math.max(0, world.messageTime - dt);
  player.body = nextBody(player.body, { type: 'TICK', dt });
  player.arm = nextArm(player.arm, { type: 'TICK', dt });
  player.yaw += input.turn;
  const length = Math.hypot(input.forward, input.strafe);
  const speed =
    (PLAYER_SPEED *
      (1 + 0.04 * player.stats.agility) *
      (player.body.context.stim > 0 ? 1.35 : 1) *
      (player.stance.value === 'crouching' ? 0.5 : 1) *
      dt) /
    Math.max(1, length);
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const lift = yield* move(
    world,
    player,
    (sin * input.forward + cos * input.strafe) * speed,
    (-cos * input.forward + sin * input.strafe) * speed,
    PLAYER_RADIUS,
    dt,
    player.stance.context.air
  );
  player.walked += length * speed;
  player.stance = nextStance(player.stance, {
    dt,
    jump: input.jump,
    crouch: input.crouch,
    lift,
    spring: 1 + 0.05 * player.stats.agility
  });

  if (input.slot !== null) {
    const wanted = player.weapons.find((id) => WEAPONS[id].slot === input.slot);
    if (wanted) player.weapon = wanted;
  }
  if (input.cycle !== 0) {
    const owned = [...player.weapons].sort(
      (a, b) => WEAPONS[a].slot - WEAPONS[b].slot
    );
    const at = owned.indexOf(player.weapon) + Math.sign(input.cycle);
    player.weapon = owned[(at + owned.length) % owned.length];
  }
  if (input.fire && player.arm.value === 'ready') yield* fire(world);
  if (input.use && nearTerminal(world)) yield* report({ type: 'save' });

  yield* chart(world);
  yield* look(world);
  yield* updateDoors(world, dt, input.use);
  for (const enemy of world.enemies) yield* updateEnemy(world, enemy, dt);
  yield* updateProjectiles(world, dt);
  yield* updatePickups(world);
  yield* updatePools(world, dt);
  yield* scan(world, dt);

  if (player.health <= 0) {
    player.body = nextBody(player.body, { type: 'DIE' });
    world.outcome = nextOutcome(world.outcome, 'DIE');
    yield* report({ type: 'died' });
  } else if (
    Math.hypot(level.exit.x - player.x, level.exit.z - player.z) < 0.7
  ) {
    const boss = bossOf(world);
    if (boss) {
      if (world.messageTime <= 0) {
        yield* say(
          world,
          `The lift is locked down while ${boss.def.name} lives`
        );
      }
    } else {
      world.outcome = nextOutcome(world.outcome, 'EXIT');
      yield* earn(world, DECK_XP);
      yield* report({ type: 'exit' });
    }
  }
});

export function nearTerminal(world: World) {
  return world.level.terminals.some(
    (terminal) =>
      Math.hypot(terminal.x - world.player.x, terminal.z - world.player.z) < 1.5
  );
}

// How far the eye sits above the floor the player stands on.
export const eyeHeight = ({ stance }: Player) =>
  EYE + stance.context.air - stance.context.duck * 0.5;

export const useItem = Effect.fn('useItem')(function* (index: number) {
  const world = yield* Game;
  const { player } = world;
  const item = player.pack[index];
  if (!item) return yield* new PackError({ reason: 'empty-slot' });
  if (item.startsWith('key-'))
    return yield* new PackError({ reason: 'keycard' });

  if (item === 'medkit' || item === 'stim') {
    if (item === 'medkit' && player.health >= maxHealth(player)) {
      return yield* new PackError({ reason: 'health-full' });
    }
    player.health = Math.min(
      maxHealth(player),
      player.health + (item === 'medkit' ? MEDKIT_HEAL : STIM_HEAL)
    );
    if (item === 'stim') {
      player.body = nextBody(player.body, {
        type: 'STIM',
        seconds: STIM_SECONDS
      });
    }
  } else if (item === 'vest' || item === 'hardsuit') {
    player.armor = wear(item);
  }
  player.pack.splice(index, 1);
  yield* sound('pickup');
});

export const dropItem = Effect.fn('dropItem')(function* (index: number) {
  const { player } = yield* Game;
  const item = player.pack[index];
  if (!item) return yield* new PackError({ reason: 'empty-slot' });
  if (item.startsWith('key-'))
    return yield* new PackError({ reason: 'keycard' });
  player.pack.splice(index, 1);
});

export const selectWeapon = Effect.fn('selectWeapon')(function* (
  weapon: WeaponId
) {
  const { player } = yield* Game;
  if (player.weapons.includes(weapon)) player.weapon = weapon;
});

export const spendPoint = Effect.fn('spendPoint')(function* (stat: StatId) {
  const { player } = yield* Game;
  if (player.points <= 0) return yield* new PackError({ reason: 'no-points' });
  if (player.stats[stat] >= STAT_MAX) {
    return yield* new PackError({ reason: 'stat-full' });
  }
  player.points--;
  player.stats[stat]++;
  if (stat === 'vigor') player.health += 10;
  yield* sound('buy');
});

export const upgradeWeapon = Effect.fn('upgradeWeapon')(function* (
  weapon: WeaponId
) {
  const { player } = yield* Game;
  const tier = tierOf(player, weapon);
  if (!player.weapons.includes(weapon) || tier >= TIER_COSTS.length) {
    return yield* new PackError({ reason: 'maxed' });
  }
  if (player.scrap < TIER_COSTS[tier]) {
    return yield* new PackError({ reason: 'no-scrap' });
  }
  player.scrap -= TIER_COSTS[tier];
  player.tiers[weapon] = tier + 1;
  yield* sound('buy');
});

// One scrap mends two points of armor, as far as the scrap goes.
export const repairArmor = Effect.fn('repairArmor')(function* () {
  const { player } = yield* Game;
  const { armor } = player;
  const cost = armor ? Math.ceil((armor.max - armor.durability) / 2) : 0;
  if (!armor || cost === 0)
    return yield* new PackError({ reason: 'no-repair' });
  const spent = Math.min(cost, player.scrap);
  if (spent === 0) return yield* new PackError({ reason: 'no-scrap' });
  player.scrap -= spent;
  armor.durability = Math.min(armor.max, armor.durability + spent * 2);
  yield* sound('buy');
});

// Puts found loot to use. Armor replaces what is worn; a weapon's old version goes back among the loot.
export const fitLoot = Effect.fn('fitLoot')(function* (index: number) {
  const { player } = yield* Game;
  const loot = player.loot[index];
  if (!loot) return yield* new PackError({ reason: 'empty-slot' });
  if (loot.kind in ARMOR) {
    player.armor = wear(loot.kind as ArmorId, loot.bonus);
    player.loot.splice(index, 1);
  } else {
    const weapon = loot.kind as WeaponId;
    const before = player.fitted[weapon];
    player.fitted[weapon] = loot;
    if (!player.weapons.includes(weapon)) player.weapons.push(weapon);
    player.loot.splice(index, 1, ...(before ? [before] : []));
  }
  yield* sound('pickup');
});

export const scrapLoot = Effect.fn('scrapLoot')(function* (index: number) {
  const { player } = yield* Game;
  const loot = player.loot[index];
  if (!loot) return yield* new PackError({ reason: 'empty-slot' });
  player.scrap += RARITIES[loot.rarity].scrap;
  player.loot.splice(index, 1);
  yield* sound('scrap');
});

// What the level report shows when the lift is reached.
export function tally(world: World) {
  const { level, player } = world;
  const aliens = level.enemies.filter((spawn) => spawn.kind !== 'egg');
  const hidden = [...world.doors.values()].filter((door) => door.spawn.secret);
  return {
    killed: aliens.filter((spawn) => world.killed.includes(spawn.id)).length,
    aliens: aliens.length,
    secrets: hidden.filter((door) => door.state.value !== 'locked').length,
    hidden: hidden.length,
    seconds: Math.round(world.seconds),
    level: levelOf(player.xp),
    xp: player.xp
  };
}

export type Tally = ReturnType<typeof tally>;
