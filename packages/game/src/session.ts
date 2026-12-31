import {
  AMMO_NAMES,
  AlienId,
  AmmoId,
  ArmorId,
  CharacterId,
  DifficultyId,
  ITEM_NAMES,
  Loot,
  MAX_LEVEL,
  StatId,
  WEAPONS,
  WeaponId,
  levelOf,
  xpFor
} from './content';
import { Effect } from 'effect';
import { createActor, fromCallback, setup } from 'xstate';
import {
  Game,
  GameEvent,
  Host,
  Input,
  PackError,
  World,
  bossOf,
  createWorld,
  dropItem,
  fitLoot,
  maxHealth,
  nearTerminal,
  repairArmor,
  say,
  scrapLoot,
  selectWeapon,
  spendPoint,
  step,
  tally,
  toSave,
  upgradeWeapon,
  useItem
} from './world';
import { Action, Bindings, DEFAULT_KEYS, actionFor, slotOf } from './keys';
import { PackItem, PlayerSave, SaveGame } from './save';

import { Renderer } from './renderer';
import { Sounds } from './audio';

export interface Hud {
  level: string;
  character: CharacterId;
  difficulty: DifficultyId;
  health: number;
  maxHealth: number;
  // The character level, and how far the experience is into it.
  rank: number;
  xp: { into: number; span: number };
  points: number;
  stats: Record<StatId, number>;
  scrap: number;
  tiers: Record<string, number>;
  fitted: Record<string, Loot>;
  loot: Loot[];
  // Moving aliens at the tracker's last sweep, in tracker widths: x to the right, y ahead.
  tracker: { x: number; y: number }[];
  // The side a hit came from, while the hit still shows.
  hitFrom: 'front' | 'right' | 'back' | 'left' | 'all' | null;
  armor: { id: ArmorId; durability: number; max: number } | null;
  weapon: WeaponId;
  weapons: WeaponId[];
  ammo: Record<AmmoId, number>;
  loaded: { name: string; count: number } | null;
  pack: PackItem[];
  message: string;
  boss: { name: string; health: number; max: number } | null;
  firing: boolean;
  hurt: boolean;
  stim: boolean;
  crouched: boolean;
  atTerminal: boolean;
}

export interface MapView {
  width: number;
  depth: number;
  walls: Uint8Array;
  seen: Uint8Array;
  doors: number[];
  // Keycards still lying in the level. Only Bishop's map has them.
  keys: { x: number; z: number }[];
  player: { x: number; z: number; yaw: number };
  exit: { x: number; z: number };
}

const HELD = {
  forward: false,
  back: false,
  left: false,
  right: false,
  turnLeft: false,
  turnRight: false,
  fire: false,
  jump: false,
  crouch: false
};

// The controls that act for as long as their key is down.
const isHeld = (action: Action): action is keyof typeof HELD => action in HELD;

const PACK_REFUSALS: Record<PackError['reason'], string> = {
  'empty-slot': 'Nothing there',
  keycard: 'Keycards stay in the pack',
  'health-full': 'Health is full',
  'no-points': 'No points to spend',
  'stat-full': 'That is as far as it goes',
  'no-scrap': 'Not enough scrap',
  maxed: 'Nothing more to fit',
  'no-repair': 'The armor needs no repair'
};

// Which side a hit came from, from its angle off straight ahead.
function sideOf(angle: number) {
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (Math.abs(turn) < Math.PI / 4) return 'front';
  if (Math.abs(turn) > (Math.PI * 3) / 4) return 'back';
  return turn > 0 ? 'right' : 'left';
}

// The frame loop: stopped, or running and asking the browser for each next frame.
const loopMachine = setup({
  types: {
    events: {} as
      { type: 'RUN' } | { type: 'STOP' } | { type: 'FRAME'; now: number }
  },
  actors: {
    frames: fromCallback<{ type: 'FRAME'; now: number }>(({ sendBack }) => {
      let id = requestAnimationFrame(function next(now) {
        sendBack({ type: 'FRAME', now });
        id = requestAnimationFrame(next);
      });
      return () => cancelAnimationFrame(id);
    })
  },
  actions: {
    begin: () => {},
    end: () => {},
    frame: (_, params: { now: number }) => void params
  }
}).createMachine({
  id: 'loop',
  initial: 'stopped',
  states: {
    stopped: { on: { RUN: 'running' } },
    running: {
      entry: 'begin',
      exit: 'end',
      invoke: { src: 'frames' },
      on: {
        STOP: 'stopped',
        FRAME: {
          actions: {
            type: 'frame',
            params: ({ event }) => ({ now: event.now })
          }
        }
      }
    }
  }
});

// Runs one level: reads the controls, steps the world and draws it, and reports what happened.
export class Session {
  private readonly touch = {
    forward: 0,
    strafe: 0,
    turn: 0,
    fire: false,
    jump: false,
    crouch: false
  };

  private readonly renderer: Renderer;
  private readonly sounds = new Sounds();
  private readonly held = { ...HELD };
  private readonly listeners = new Set<() => void>();
  private readonly stop = new AbortController();
  private keys: Bindings = DEFAULT_KEYS;
  private world: World | null = null;
  private last = 0;
  private turn = 0;
  private use = false;
  private slot: number | null = null;
  private cycle = 0;
  private view: Hud | null = null;
  private viewKey = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    sprites: Record<AlienId, string>,
    private readonly report: (event: GameEvent) => void
  ) {
    this.renderer = new Renderer(canvas, sprites);
    this.loop.start();
    const signal = this.stop.signal;

    window.addEventListener('keydown', (event) => this.key(event, true), {
      signal
    });
    window.addEventListener('keyup', (event) => this.key(event, false), {
      signal
    });
    window.addEventListener('resize', () => this.renderer.resize(), { signal });
    window.addEventListener('blur', () => Object.assign(this.held, HELD), {
      signal
    });
    canvas.addEventListener(
      'mousedown',
      () => {
        if (!this.running) return;
        if (document.pointerLockElement === canvas) this.held.fire = true;
        else void canvas.requestPointerLock();
      },
      { signal }
    );
    window.addEventListener(
      'wheel',
      (event) => {
        if (this.running) this.cycle = Math.sign(event.deltaY);
      },
      { signal, passive: true }
    );
    window.addEventListener('mouseup', () => (this.held.fire = false), {
      signal
    });
    window.addEventListener(
      'mousemove',
      (event) => {
        if (this.running && document.pointerLockElement === canvas) {
          this.turn += event.movementX * 0.0025;
        }
      },
      { signal }
    );
  }

  private readonly loop = createActor(
    loopMachine.provide({
      actions: {
        begin: () => {
          Object.assign(this.held, HELD);
          this.turn = 0;
          this.last = performance.now();
        },
        end: () => {
          Object.assign(this.held, HELD);
          if (document.pointerLockElement === this.canvas) {
            document.exitPointerLock();
          }
        },
        frame: (_, { now }) => this.tick(now)
      }
    })
  );

  private get running() {
    return this.loop.getSnapshot().matches('running');
  }

  // Events are handed over after the frame, so a save reads the world as the frame left it.
  private readonly outbox: GameEvent[] = [];

  private readonly host = Host.of({
    sound: this.sounds.play,
    report: (event) => Effect.sync(() => void this.outbox.push(event))
  });

  // Runs a rule of the game against the current world.
  private play<A, E>(rule: Effect.Effect<A, E, Game | Host>, world: World) {
    return Effect.runSync(
      rule.pipe(
        Effect.provideService(Game, world),
        Effect.provideService(Host, this.host)
      )
    );
  }

  private key(event: KeyboardEvent, down: boolean) {
    if (!this.running) return;
    const action = actionFor(this.keys, event.code);
    if (action && isHeld(action)) {
      this.held[action] = down;
      event.preventDefault();
    } else if (!down) {
      return;
    } else if (action === 'use') {
      this.use = true;
    } else if (action === 'next') {
      this.cycle = 1;
    } else if (action === 'medkit' || action === 'stim') {
      this.quickUse(action);
    } else if (slotOf(event.code) > 0) {
      this.slot = slotOf(event.code);
    }
  }

  // The keys the player chose; the pack and map keys are read by the page, not here.
  setKeys(keys: Bindings) {
    this.keys = keys;
  }

  setFlicker(flicker: boolean) {
    this.renderer.flicker = flicker;
  }

  start(index: number, carried: PlayerSave, save: SaveGame | null) {
    this.world = Effect.runSync(createWorld(index, carried, save));
    Effect.runSync(this.sounds.ambience(this.world.level.def.theme));
    this.renderer.resize();
    this.renderer.load(this.world);
    this.renderer.draw(this.world);
    this.publish();
  }

  setRunning(running: boolean) {
    this.loop.send({ type: running ? 'RUN' : 'STOP' });
    Effect.runSync(this.sounds.running(running));
  }

  private tick(now: number) {
    const world = this.world;
    if (!world) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    const { held, touch } = this;
    const input: Input = {
      forward: Number(held.forward) - Number(held.back) + touch.forward,
      strafe: Number(held.right) - Number(held.left) + touch.strafe,
      turn:
        this.turn +
        (Number(held.turnRight) - Number(held.turnLeft) + touch.turn) *
          2.6 *
          dt,
      fire: held.fire || touch.fire,
      use: this.use,
      jump: held.jump || touch.jump,
      crouch: held.crouch || touch.crouch,
      slot: this.slot,
      cycle: this.cycle
    };
    this.cycle = 0;
    this.turn = 0;
    this.use = false;
    this.slot = null;

    this.play(step(input, dt), world);
    this.renderer.draw(world);
    this.publish();
    for (const event of this.outbox.splice(0)) this.report(event);
  }

  private publish() {
    const world = this.world;
    if (!world) return;
    const { player } = world;
    const weapon = WEAPONS[player.weapon];
    const boss = bossOf(world);
    const rank = levelOf(player.xp);
    const hurt = player.body.value === 'hurt';
    const next: Hud = {
      level: world.level.def.name,
      character: player.character,
      difficulty: player.difficulty,
      health: Math.ceil(player.health),
      maxHealth: maxHealth(player),
      rank,
      xp: {
        into: player.xp - xpFor(rank),
        span: rank < MAX_LEVEL ? xpFor(rank + 1) - xpFor(rank) : 0
      },
      points: player.points,
      stats: { ...player.stats },
      scrap: player.scrap,
      tiers: { ...player.tiers },
      fitted: { ...player.fitted },
      loot: [...player.loot],
      tracker: world.tracker.blips.map((blip) => ({
        x: Math.round(blip.x * 50) / 50,
        y: Math.round(blip.y * 50) / 50
      })),
      hitFrom: !hurt
        ? null
        : player.struck === null
          ? 'all'
          : sideOf(player.struck),
      armor: player.armor && {
        id: player.armor.id,
        durability: Math.ceil(player.armor.durability),
        max: player.armor.max
      },
      weapon: player.weapon,
      weapons: [...player.weapons],
      ammo: { ...player.ammo },
      loaded: weapon.ammo && {
        name: AMMO_NAMES[weapon.ammo],
        count: player.ammo[weapon.ammo]
      },
      pack: [...player.pack],
      message: world.messageTime > 0 ? world.message : '',
      boss:
        boss && boss.ai.value !== 'idle'
          ? {
              name: boss.def.name,
              health: Math.max(0, Math.ceil(boss.health)),
              max: boss.max
            }
          : null,
      firing: player.arm.value === 'firing',
      hurt,
      stim: player.body.context.stim > 0,
      crouched: player.stance.value === 'crouching',
      atTerminal: nearTerminal(world)
    };
    const key = JSON.stringify(next);
    if (key === this.viewKey) return;
    this.viewKey = key;
    this.view = next;
    for (const listener of this.listeners) listener();
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly hud = () => this.view;

  // The on-screen controls of touch devices steer through this.
  steer(change: Partial<Session['touch']>) {
    Object.assign(this.touch, change);
  }

  // Whether the on-screen crouch button is switched on.
  crouching() {
    return this.touch.crouch;
  }

  pressUse() {
    this.use = true;
  }

  pickWeapon(weapon: WeaponId) {
    if (this.world) this.play(selectWeapon(weapon), this.world);
    this.publish();
  }

  // Uses the first medkit or stim in the pack, without opening it.
  quickUse(item: 'medkit' | 'stim') {
    const world = this.world;
    if (!world) return;
    const index = world.player.pack.indexOf(item);
    if (index >= 0) return this.useItem(index);
    this.play(
      say(world, `No ${ITEM_NAMES[item].toLowerCase()} in the pack`),
      world
    );
    this.publish();
  }

  useItem(index: number) {
    this.pack(useItem(index));
  }

  dropItem(index: number) {
    this.pack(dropItem(index));
  }

  spendPoint(stat: StatId) {
    this.pack(spendPoint(stat));
  }

  upgradeWeapon(weapon: WeaponId) {
    this.pack(upgradeWeapon(weapon));
  }

  repairArmor() {
    this.pack(repairArmor());
  }

  fitLoot(index: number) {
    this.pack(fitLoot(index));
  }

  scrapLoot(index: number) {
    this.pack(scrapLoot(index));
  }

  // What the level report shows.
  tally() {
    return this.world && tally(this.world);
  }

  // A pack action the game refuses tells the player why.
  private pack(action: Effect.Effect<void, PackError, Game | Host>) {
    const world = this.world;
    if (!world) return;
    this.play(
      action.pipe(
        Effect.catchTag('PackError', (error) =>
          say(world, PACK_REFUSALS[error.reason])
        )
      ),
      world
    );
    this.publish();
  }

  save(): SaveGame | null {
    return this.world && toSave(this.world);
  }

  map(): MapView | null {
    const world = this.world;
    return (
      world && {
        width: world.level.width,
        depth: world.level.depth,
        walls: world.level.walls,
        seen: world.seen,
        doors: [...world.doors.values()]
          .filter(
            (door) => !(door.spawn.secret && door.state.value === 'locked')
          )
          .map((door) => door.spawn.id),
        keys:
          world.player.character === 'bishop'
            ? world.pickups.filter((pickup) => pickup.kind.startsWith('key-'))
            : [],
        player: {
          x: world.player.x,
          z: world.player.z,
          yaw: world.player.yaw
        },
        exit: world.level.exit
      }
    );
  }

  dispose() {
    this.loop.stop();
    this.stop.abort();
    this.renderer.dispose();
    void Effect.runPromise(this.sounds.dispose);
  }
}
