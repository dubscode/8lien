import {
  AMMO_NAMES,
  ARMOR,
  AmmoId,
  ArmorId,
  CharacterId,
  EnemyId,
  WEAPONS,
  WeaponId
} from './content';
import {
  GameEvent,
  Input,
  World,
  bossOf,
  createWorld,
  dropItem,
  nearTerminal,
  selectWeapon,
  step,
  toSave,
  useItem
} from './world';
import { PackItem, PlayerSave, SaveGame } from './save';

import { Renderer } from './renderer';
import { Sounds } from './audio';

export interface Hud {
  level: string;
  character: CharacterId;
  health: number;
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
  atTerminal: boolean;
}

export interface MapView {
  width: number;
  depth: number;
  walls: Uint8Array;
  seen: Uint8Array;
  doors: number[];
  player: { x: number; z: number; yaw: number };
  exit: { x: number; z: number };
}

const KEYS: Record<string, keyof typeof HELD> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  Space: 'fire',
  ControlLeft: 'fire'
};

const HELD = {
  forward: false,
  back: false,
  left: false,
  right: false,
  turnLeft: false,
  turnRight: false,
  fire: false
};

// Runs one level: reads the controls, steps the world and draws it, and reports what happened.
export class Session {
  private readonly touch = { forward: 0, strafe: 0, turn: 0, fire: false };

  private readonly renderer: Renderer;
  private readonly sounds = new Sounds();
  private readonly held = { ...HELD };
  private readonly listeners = new Set<() => void>();
  private readonly stop = new AbortController();
  private world: World | null = null;
  private running = false;
  private frame = 0;
  private last = 0;
  private turn = 0;
  private use = false;
  private slot: number | null = null;
  private view: Hud | null = null;
  private viewKey = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    sprites: Record<EnemyId, string>,
    private readonly report: (
      event: Exclude<GameEvent, { type: 'sound' }>
    ) => void
  ) {
    this.renderer = new Renderer(canvas, sprites);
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

  private key(event: KeyboardEvent, down: boolean) {
    if (!this.running) return;
    const control = KEYS[event.code];
    if (control) {
      this.held[control] = down;
      event.preventDefault();
    } else if (down && event.code === 'KeyE') {
      this.use = true;
    } else if (down && /^Digit[1-5]$/.test(event.code)) {
      this.slot = Number(event.code.slice(5));
    }
  }

  start(index: number, carried: PlayerSave, save: SaveGame | null) {
    this.world = createWorld(index, carried, save);
    this.renderer.resize();
    this.renderer.load(this.world);
    this.renderer.draw(this.world);
    this.publish();
  }

  setRunning(running: boolean) {
    if (running === this.running) return;
    this.running = running;
    cancelAnimationFrame(this.frame);
    Object.assign(this.held, HELD);
    this.turn = 0;

    if (running) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    } else if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  private readonly tick = (now: number) => {
    const world = this.world;
    if (!world || !this.running) return;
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
      slot: this.slot
    };
    this.turn = 0;
    this.use = false;
    this.slot = null;

    step(world, input, dt);
    this.renderer.draw(world);
    this.publish();

    for (const event of world.events.splice(0)) {
      if (event.type === 'sound') this.sounds.play(event.name);
      else this.report(event);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private publish() {
    const world = this.world;
    if (!world) return;
    const { player } = world;
    const weapon = WEAPONS[player.weapon];
    const boss = bossOf(world);
    const next: Hud = {
      level: world.level.def.name,
      character: player.character,
      health: Math.ceil(player.health),
      armor: player.armor && {
        id: player.armor.id,
        durability: Math.ceil(player.armor.durability),
        max: ARMOR[player.armor.id].durability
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
              max: boss.def.health
            }
          : null,
      firing: player.kick > 0,
      hurt: player.hurt > 0,
      stim: player.stim > 0,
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

  pressUse() {
    this.use = true;
  }

  pickWeapon(weapon: WeaponId) {
    if (this.world) selectWeapon(this.world, weapon);
    this.publish();
  }

  useItem(index: number) {
    if (this.world) useItem(this.world, index);
    this.flush();
  }

  dropItem(index: number) {
    if (this.world) dropItem(this.world, index);
    this.flush();
  }

  // Pack actions happen while the game is paused, so their sounds are played here.
  private flush() {
    for (const event of this.world?.events.splice(0) ?? []) {
      if (event.type === 'sound') this.sounds.play(event.name);
    }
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
        doors: [...world.doors.keys()],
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
    this.setRunning(false);
    this.stop.abort();
    this.renderer.dispose();
    this.sounds.dispose();
  }
}
