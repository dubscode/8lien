import {
  AMMO_MAX,
  AMMO_PICKUP,
  ARMOR,
  AmmoId,
  ArmorId,
  ENEMIES,
  CharacterId,
  EnemyDef,
  EnemyId,
  ITEM_NAMES,
  ItemId,
  MAX_HEALTH,
  MEDKIT_HEAL,
  PACK_SLOTS,
  STIM_HEAL,
  STIM_SECONDS,
  WEAPONS,
  WeaponId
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
import { PackItem, PlayerSave, SaveGame } from './save';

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
  | 'roar';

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
  reason: Schema.Literals(['empty-slot', 'keycard', 'health-full'])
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
  armor: { id: ArmorId; durability: number } | null;
  pack: PackItem[];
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
  ai: EnemySnapshot;
  timer: number;
  special: number;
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
  pickups: Spawn<ItemId>[];
  killed: number[];
  taken: number[];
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

const cell = (level: Level, x: number, z: number) =>
  Math.floor(z) * level.width + Math.floor(x);

export function newPlayer(character: CharacterId = 'ripley'): PlayerSave {
  return {
    character,
    x: 0,
    z: 0,
    yaw: 0,
    health: MAX_HEALTH,
    weapons: ['cutter'],
    weapon: 'cutter',
    ammo: { rivets: 0, shells: 0, cells: 0 },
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

  const world: World = {
    index,
    level,
    player: {
      ...from,
      weapons: [...from.weapons],
      ammo: { ...from.ammo },
      armor: from.armor && { ...from.armor },
      pack: [...from.pack],
      y: 0,
      body: newBody(),
      arm: newArm(),
      stance: newStance(),
      walked: 0
    },
    enemies: level.enemies
      .filter((spawn) => !killed.includes(spawn.id))
      .map((spawn) =>
        spawnEnemy(level, spawn.id, spawn.kind, spawn.x, spawn.z)
      ),
    projectiles: [],
    doors: new Map(
      level.doors.map((spawn) => [
        spawn.id,
        {
          spawn,
          state: newDoor(spawn.key !== null && !unlocked.has(spawn.id)),
          open: 0,
          timer: 0
        }
      ])
    ),
    // A crate is low enough to jump onto. A terminal is not.
    blocks: new Map([
      ...level.crates.map(
        (crate) => [cell(level, crate.x, crate.z), CRATE] as const
      ),
      ...level.terminals.map(
        (terminal) => [cell(level, terminal.x, terminal.z), CEILING] as const
      )
    ]),
    pickups: level.pickups.filter((spawn) => !taken.includes(spawn.id)),
    killed,
    taken,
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
  world.player.y = ground(world, from.x, from.z);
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
    version: 1,
    level: world.index,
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
      pack: [...player.pack]
    },
    killed: [...world.killed],
    taken: [...world.taken],
    unlocked: [...world.doors.values()]
      .filter((door) => door.spawn.key && door.state.value !== 'locked')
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
  z: number
): Enemy {
  return {
    id,
    kind,
    def: ENEMIES[kind],
    x,
    z,
    y: level.floor[cell(level, x, z)],
    health: ENEMIES[kind].health,
    ai: newEnemy(),
    timer: 0,
    special: 6,
    unseen: 0,
    flash: 0,
    age: 0
  };
}

export const isAlive = (enemy: Enemy) => enemy.ai.value !== 'dead';

export const isEnraged = (enemy: Enemy) =>
  enemy.def.boss && enemy.health < enemy.def.health / 2;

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
function ground(world: World, x: number, z: number) {
  const id = cell(world.level, x, z);
  return world.level.floor[id] + (world.blocks.get(id) ?? 0);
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
    body.y =
      air > 0
        ? under
        : under > body.y
          ? Math.min(under, body.y + 5 * dt)
          : Math.max(under, body.y - 9 * dt);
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

const harm = Effect.fnUntraced(function* (world: World, damage: number) {
  const { player } = world;
  let taken = damage;

  if (player.armor) {
    const absorbed = damage * ARMOR[player.armor.id].absorb;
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

const wound = Effect.fnUntraced(function* (
  world: World,
  enemy: Enemy,
  damage: number
) {
  if (!isAlive(enemy)) return;
  enemy.health -= damage;
  enemy.flash = 0.12;

  if (enemy.health <= 0) {
    enemy.ai = nextEnemy(enemy.ai, 'DIE');
    enemy.age = 0;
    world.kills++;
    if (enemy.id < world.level.width * world.level.depth) {
      world.killed.push(enemy.id);
    }
    yield* sound(enemy.def.boss ? 'roar' : 'kill');
    if (enemy.kind !== 'android') {
      world.pools.push({
        x: enemy.x,
        y: world.level.floor[cell(world.level, enemy.x, enemy.z)],
        z: enemy.z,
        radius: enemy.def.radius * 1.5 + 0.3,
        state: newPool()
      });
    }
    if (enemy.def.boss)
      yield* say(world, `${enemy.def.name} is dead. The lift is open.`);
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
  const weapon = WEAPONS[player.weapon];

  if (weapon.ammo && player.ammo[weapon.ammo] <= 0) {
    yield* sound('empty');
    player.arm = nextArm(player.arm, { type: 'EMPTY', wait: 0.3 });
    yield* say(world, `Out of ${weapon.ammo}`);
    return;
  }
  if (weapon.ammo) player.ammo[weapon.ammo]--;
  player.arm = nextArm(player.arm, { type: 'FIRE', wait: weapon.cooldown });
  yield* sound(
    player.weapon === 'cutter'
      ? 'swing'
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
    if (target) yield* wound(world, target, weapon.damage);
  }
});

const collect = Effect.fnUntraced(function* (
  world: World,
  pickup: Spawn<ItemId>
) {
  const { player } = world;
  const kind = pickup.kind;

  const addAmmo = (ammo: AmmoId) => {
    if (player.ammo[ammo] >= AMMO_MAX[ammo]) return false;
    player.ammo[ammo] = Math.min(
      AMMO_MAX[ammo],
      player.ammo[ammo] + AMMO_PICKUP[ammo]
    );
    return true;
  };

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
    const armor = kind as ArmorId;
    player.armor = { id: armor, durability: ARMOR[armor].durability };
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

const updateDoors = Effect.fnUntraced(function* (world: World, dt: number) {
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

    if (before === 'locked' && playerNear) {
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

const unleash = Effect.fnUntraced(function* (world: World, enemy: Enemy) {
  const enraged = isEnraged(enemy);
  yield* sound('roar');

  if (enemy.kind === 'alpha') {
    for (let i = 0; i < (enraged ? 3 : 2); i++) {
      const angle = (yield* Random.next) * Math.PI * 2;
      const x = enemy.x + Math.sin(angle) * 1.4;
      const z = enemy.z + Math.cos(angle) * 1.4;
      if (blocked(world, x, z, enemy.y, 0.3)) continue;
      const brood = spawnEnemy(
        world.level,
        world.level.width * world.level.depth + world.spawned++,
        'facehugger',
        x,
        z
      );
      brood.ai = nextEnemy(brood.ai, 'SEE');
      world.enemies.push(brood);
    }
    return;
  }

  const count = enraged ? 18 : 11;
  const offset = (yield* Random.next) * Math.PI;
  for (let i = 0; i < count; i++) {
    yield* spit(world, enemy, offset + (i / count) * Math.PI * 2, 5);
  }
});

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

      let tx = dx;
      let tz = dz;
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
        yield* harm(world, def.damage);
      }
      return;

    case 'special':
      if (enemy.timer > 0) return;
      send('TIMER', 0.3);
      yield* unleash(world, enemy);
      return;

    case 'strike':
    case 'unleash':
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
    } else if (!shot.friendly) {
      if (Math.hypot(shot.x - player.x, shot.z - player.z) > 0.45) continue;
      // A shot aimed at a standing head passes over a crouch.
      if (player.stance.context.duck > 0.5 && shot.y - player.y > DUCK_UNDER) {
        continue;
      }
      yield* harm(world, shot.damage);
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
});

const updatePools = Effect.fnUntraced(function* (world: World, dt: number) {
  const { player } = world;

  for (const pool of world.pools) pool.state = nextPool(pool.state, dt);
  world.pools = world.pools.filter((pool) => pool.state.value !== 'dry');

  if (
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

  world.seconds += dt;
  world.messageTime = Math.max(0, world.messageTime - dt);
  player.body = nextBody(player.body, { type: 'TICK', dt });
  player.arm = nextArm(player.arm, { type: 'TICK', dt });
  player.yaw += input.turn;
  const from = player.y;
  const { air } = player.stance.context;
  const length = Math.hypot(input.forward, input.strafe);
  if (length > 0) {
    const speed =
      (PLAYER_SPEED *
        (player.body.context.stim > 0 ? 1.35 : 1) *
        (player.stance.value === 'crouching' ? 0.5 : 1) *
        dt) /
      Math.max(1, length);
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    yield* move(
      world,
      player,
      (sin * input.forward + cos * input.strafe) * speed,
      (-cos * input.forward + sin * input.strafe) * speed,
      PLAYER_RADIUS,
      dt,
      air
    );
    player.walked += length * speed;
  } else {
    yield* move(world, player, 0, 0, PLAYER_RADIUS, dt, air);
  }
  // In a jump the feet keep their height, so ground that rises underfoot shortens the fall.
  player.stance = nextStance(player.stance, {
    dt,
    jump: input.jump,
    crouch: input.crouch,
    lift: air > 0 ? player.y - from : 0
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
  yield* updateDoors(world, dt);
  for (const enemy of world.enemies) yield* updateEnemy(world, enemy, dt);
  yield* updateProjectiles(world, dt);
  yield* updatePickups(world);
  yield* updatePools(world, dt);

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
    if (item === 'medkit' && player.health >= MAX_HEALTH) {
      return yield* new PackError({ reason: 'health-full' });
    }
    player.health = Math.min(
      MAX_HEALTH,
      player.health + (item === 'medkit' ? MEDKIT_HEAL : STIM_HEAL)
    );
    if (item === 'stim') {
      player.body = nextBody(player.body, {
        type: 'STIM',
        seconds: STIM_SECONDS
      });
    }
  } else if (item === 'vest' || item === 'hardsuit') {
    player.armor = { id: item, durability: ARMOR[item].durability };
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

export { EYE };
