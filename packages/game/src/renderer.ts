import * as THREE from 'three';

import {
  ITEM_KINDS,
  PROPS,
  PropName,
  TILES,
  TileName,
  atlas,
  eggSheet,
  itemSheet,
  poolSheet,
  propSheet,
  shotSheet,
  viewSheet
} from './art';
import { Burst, Enemy, LEAP_SECONDS, World, eyeHeight, isAlive } from './world';
import { CEILING, CRATE, Level, Theme } from './level';
import { AlienId, EnemyId, RARITIES, WEAPON_IDS, WeaponId } from './content';

import { poolSize } from './machines';

const LOOK: Record<
  Theme,
  {
    fog: number;
    light: number;
    floor: TileName;
    ceiling: TileName;
    props: readonly PropName[];
  }
> = {
  station: {
    fog: 0x0a0f16,
    light: 0xbfd8ff,
    floor: 'floor-station',
    ceiling: 'ceiling-station',
    props: ['vent', 'console', 'sign', 'lamp']
  },
  reactor: {
    fog: 0x140a08,
    light: 0xffa366,
    floor: 'floor-reactor',
    ceiling: 'ceiling-reactor',
    props: ['gauge', 'sign', 'vent', 'lamp']
  },
  hive: {
    fog: 0x0d0714,
    light: 0x6ff0df,
    floor: 'floor-hive',
    ceiling: 'ceiling-hive',
    props: ['pod', 'vein', 'vein']
  }
};

// The light a weapon throws when it fires.
const MUZZLE: Record<WeaponId, number> = {
  cutter: 0x1fb5a6,
  claws: 0x000000,
  pistol: 0xffc857,
  scatter: 0xffc857,
  repeater: 0x1fb5a6,
  lance: 0xf06adf,
  flamer: 0xe2622b
};

// Rendered below the screen's size and scaled up by the page, so the pixels stay square.
const LINES = 360;

// The sides of a floor cell: the way out of it, then the wall's two bottom corners, left to right as seen from inside.
const SIDES = [
  [0, -1, 0, 0, 1, 0],
  [1, 0, 1, 0, 1, 1],
  [0, 1, 1, 1, 0, 1],
  [-1, 0, 0, 1, 0, 0]
] as const;

function pixelTexture(canvas: HTMLCanvasElement) {
  return pixelated(new THREE.CanvasTexture(canvas));
}

function pixelated<T extends THREE.Texture>(texture: T) {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function frame(texture: THREE.Texture, index: number, count: number) {
  const cut = texture.clone();
  cut.repeat.set(1 / count, 1);
  cut.offset.set(index / count, 0);
  cut.needsUpdate = true;
  return cut;
}

type Corner = readonly [number, number, number];

// Collects flat four-cornered faces that share one sheet of pictures, and makes one mesh of them.
class Quads {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  constructor(private readonly count: number) {}

  add(corners: readonly Corner[], index: number, vTop = 1) {
    const inset = 0.5 / (this.count * 64);
    const left = index / this.count + inset;
    const right = (index + 1) / this.count - inset;
    const start = this.positions.length / 3;
    for (const corner of corners) this.positions.push(...corner);
    this.uvs.push(left, 0, right, 0, right, vTop, left, vTop);
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.positions, 3)
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }
}

const PARTICLES = 400;

const SPRAY: Record<
  Exclude<Burst['kind'], 'number'>,
  { colors: number[]; count: number; speed: number; life: number; fall: number }
> = {
  acid: {
    colors: [0xb6e34a, 0x6f9a1e],
    count: 8,
    speed: 2.2,
    life: 0.5,
    fall: 7
  },
  milk: {
    colors: [0xf2f0e6, 0xb9c2c9],
    count: 8,
    speed: 2.2,
    life: 0.5,
    fall: 7
  },
  spark: {
    colors: [0xffc857, 0xffffff],
    count: 5,
    speed: 3,
    life: 0.25,
    fall: 5
  },
  splinter: {
    colors: [0x8a4b2a, 0x5a3019],
    count: 9,
    speed: 2.6,
    life: 0.6,
    fall: 8
  },
  flame: {
    colors: [0xe2622b, 0xffc857, 0xfff1b0],
    count: 3,
    speed: 7,
    life: 0.85,
    fall: -0.6
  }
};

// Small square specks: acid spray, sparks, splinters and flame.
class Particles {
  private readonly position = new Float32Array(PARTICLES * 3).fill(-100);
  private readonly color = new Float32Array(PARTICLES * 3);
  private readonly velocity = new Float32Array(PARTICLES * 3);
  private readonly life = new Float32Array(PARTICLES);
  private readonly fall = new Float32Array(PARTICLES);
  private next = 0;
  readonly points: THREE.Points;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.position, 3)
    );
    geometry.setAttribute('color', new THREE.BufferAttribute(this.color, 3));
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ size: 0.07, vertexColors: true })
    );
    this.points.frustumCulled = false;
  }

  emit(burst: Burst) {
    if (burst.kind === 'number') return;
    const { colors, count, speed, life, fall } = SPRAY[burst.kind];
    const tint = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = this.next++ % PARTICLES;
      const spread = () => (Math.random() - 0.5) * 2;
      // Flame flies where the weapon points; everything else bursts outward.
      const aimed = burst.dx !== undefined && burst.dz !== undefined;
      this.position.set([burst.x, burst.y, burst.z], i * 3);
      this.velocity.set(
        aimed
          ? [
              (burst.dx! + spread() * 0.12) * speed,
              spread() * 0.6,
              (burst.dz! + spread() * 0.12) * speed
            ]
          : [spread() * speed, Math.random() * speed, spread() * speed],
        i * 3
      );
      this.life[i] = life * (0.6 + Math.random() * 0.4);
      this.fall[i] = fall;
      tint.set(colors[Math.floor(Math.random() * colors.length)]);
      this.color.set([tint.r, tint.g, tint.b], i * 3);
    }
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.velocity[i * 3 + 1] -= this.fall[i] * dt;
      for (let axis = 0; axis < 3; axis++) {
        this.position[i * 3 + axis] += this.velocity[i * 3 + axis] * dt;
      }
      if (this.life[i] <= 0) this.position[i * 3 + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

const NUMBERS = 12;
const NUMBER_SECONDS = 0.7;

// The damage numbers that rise from a hit.
class Numbers {
  private readonly slots = Array.from({ length: NUMBERS }, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 20;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pixelTexture(canvas),
        depthTest: false,
        transparent: true
      })
    );
    sprite.scale.set(0.6, 0.25, 1);
    sprite.renderOrder = 3;
    sprite.visible = false;
    return { canvas, sprite, left: 0 };
  });

  private next = 0;

  get sprites() {
    return this.slots.map((slot) => slot.sprite);
  }

  show(burst: Burst) {
    const slot = this.slots[this.next++ % NUMBERS];
    const context = slot.canvas.getContext('2d')!;
    context.clearRect(0, 0, 48, 20);
    context.font = 'bold 16px monospace';
    context.textAlign = 'center';
    context.lineWidth = 3;
    context.strokeStyle = '#0b0a12';
    context.fillStyle = '#ffe9a8';
    context.strokeText(String(burst.value), 24, 16);
    context.fillText(String(burst.value), 24, 16);
    slot.sprite.material.map!.needsUpdate = true;
    slot.sprite.position.set(burst.x, burst.y, burst.z);
    slot.sprite.visible = true;
    slot.left = NUMBER_SECONDS;
  }

  update(dt: number) {
    for (const slot of this.slots) {
      if (slot.left <= 0) continue;
      slot.left -= dt;
      slot.sprite.position.y += dt * 0.9;
      slot.sprite.material.opacity = Math.min(1, slot.left * 4);
      slot.sprite.visible = slot.left > 0;
    }
  }
}

const BAR_WIDTH = 0.6;

export class Renderer {
  private readonly gl: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 60);
  private readonly lantern = new THREE.PointLight(0xffe8c8, 3, 9, 1.6);
  private readonly muzzle = new THREE.PointLight(0xffffff, 0, 9, 1.4);
  private readonly tiles = pixelTexture(atlas());
  private readonly items = pixelTexture(itemSheet());
  private readonly shots = pixelTexture(shotSheet());
  private readonly acid = pixelTexture(poolSheet());
  private readonly props = pixelTexture(propSheet(false));
  private readonly glows = pixelTexture(propSheet(true));
  private readonly views = pixelTexture(viewSheet());
  private readonly sheets: Map<EnemyId, THREE.Texture>;

  // The weapon in hand is drawn over the level, in a flat view of its own.
  private readonly overlay = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly hand = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: this.views })
  );

  private scene = new THREE.Scene();
  private particles = new Particles();
  private numbers = new Numbers();
  private doors = new Map<number, THREE.Mesh>();
  private crates = new Map<number, THREE.Mesh>();
  private enemies = new Map<number, THREE.Sprite>();
  private bars = new Map<number, { back: THREE.Sprite; fill: THREE.Sprite }>();
  private pickups = new Map<number, THREE.Sprite>();
  private drops = new Map<number, THREE.Sprite>();
  private lamps: {
    light: THREE.PointLight;
    alarm: boolean;
    faulty: boolean;
    phase: number;
  }[] = [];
  private glow: THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  > | null = null;
  private bolts: THREE.Sprite[] = [];
  private pools: THREE.Mesh[] = [];
  private seconds = 0;

  // `sprites` gives the address of each alien's sheet: four square frames in a row (walk, walk, attack, dead).
  constructor(
    private readonly canvas: HTMLCanvasElement,
    sprites: Record<AlienId, string>
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.gl.autoClear = false;
    const loader = new THREE.TextureLoader();
    this.sheets = new Map<EnemyId, THREE.Texture>([
      ...Object.entries(sprites).map(
        ([kind, address]) =>
          [kind as EnemyId, pixelated(loader.load(address))] as const
      ),
      ['egg', pixelTexture(eggSheet())]
    ]);
    this.views.repeat.set(1 / (WEAPON_IDS.length * 2), 1);
    this.hand.center.set(0.5, 0);
    this.overlay.add(this.hand);
    this.resize();
  }

  resize() {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    const aspect = clientWidth / clientHeight;
    this.gl.setSize(Math.round(LINES * aspect), LINES, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.flat.left = -aspect;
    this.flat.right = aspect;
    this.flat.updateProjectionMatrix();
  }

  private box(name: TileName, w: number, h: number, d: number) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const count = TILES.length;
    const inset = 0.5 / (count * 64);
    const left = TILES.indexOf(name) / count + inset;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, left + uv.getX(i) * (1 / count - inset * 2));
    }
    return new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ map: this.tiles })
    );
  }

  private clear() {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        object.geometry.dispose();
        object.material.dispose();
      } else if (object instanceof THREE.Sprite) {
        object.material.map?.dispose();
        object.material.dispose();
      }
    });
    this.scene = new THREE.Scene();
    this.particles = new Particles();
    this.numbers = new Numbers();
    this.doors.clear();
    this.crates.clear();
    this.enemies.clear();
    this.bars.clear();
    this.pickups.clear();
    this.drops.clear();
    this.lamps = [];
    this.bolts = [];
    this.pools = [];
  }

  load(world: World) {
    this.clear();
    const { level } = world;
    const look = LOOK[level.def.theme];

    this.scene.background = new THREE.Color(look.fog);
    this.scene.fog = new THREE.Fog(look.fog, 3, 24);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.3));
    this.scene.add(this.lantern, this.muzzle);
    this.scene.add(this.particles.points, ...this.numbers.sprites);
    level.lights.forEach((light, index) => {
      const lamp = new THREE.PointLight(
        light.alarm ? 0xff3b30 : look.light,
        8,
        11,
        1.4
      );
      lamp.position.set(light.x, CEILING - 0.6, light.z);
      this.scene.add(lamp);
      this.lamps.push({
        light: lamp,
        alarm: light.alarm,
        faulty: index % 3 === 0,
        phase: index * 2.4
      });
    });

    this.scene.add(this.shell(level, look.floor, look.ceiling));
    this.furnish(level, look.props);

    for (const door of world.doors.values()) {
      const { x, z, key, id, secret } = door.spawn;
      const base = level.floor[id];
      const alongX =
        level.walls[id - 1] !== 0 && level.walls[id + 1] !== 0 ? 1 : 0;
      // A secret door fills its cell, so it sits flush with the wall beside it.
      const mesh = secret
        ? this.box(
            this.wallTile(
              level,
              Math.max(level.walls[id - level.width], level.walls[id - 1])
            ),
            1,
            CEILING - base,
            1
          )
        : this.box(
            key ? (`door-${key}` as TileName) : 'door',
            alongX ? 1 : 0.2,
            CEILING - base,
            alongX ? 0.2 : 1
          );
      mesh.position.set(x, base + (CEILING - base) / 2, z);
      mesh.userData.base = mesh.position.y;
      this.scene.add(mesh);
      this.doors.set(id, mesh);
    }

    for (const crate of level.crates) {
      const mesh = this.box('crate', 1, CRATE, 1);
      const id = Math.floor(crate.z) * level.width + Math.floor(crate.x);
      mesh.position.set(crate.x, level.floor[id] + CRATE / 2, crate.z);
      this.scene.add(mesh);
      this.crates.set(id, mesh);
    }

    for (const terminal of level.terminals) {
      const mesh = this.box('terminal', 0.8, 1.5, 0.8);
      const base =
        level.floor[
          Math.floor(terminal.z) * level.width + Math.floor(terminal.x)
        ];
      mesh.position.set(terminal.x, base + 0.75, terminal.z);
      this.scene.add(mesh);
      const glow = new THREE.PointLight(0x4fc26b, 3, 4, 1.5);
      glow.position.set(terminal.x, base + 1.2, terminal.z);
      this.scene.add(glow);
    }

    for (const pickup of world.pickups) {
      const sprite = this.icon(pickup.kind);
      sprite.userData.base =
        level.floor[Math.floor(pickup.z) * level.width + Math.floor(pickup.x)] +
        0.4;
      sprite.position.set(pickup.x, sprite.userData.base, pickup.z);
      this.pickups.set(pickup.id, sprite);
    }
  }

  private icon(kind: (typeof ITEM_KINDS)[number]) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: frame(this.items, ITEM_KINDS.indexOf(kind), ITEM_KINDS.length),
        fog: true
      })
    );
    sprite.scale.set(0.5, 0.5, 1);
    this.scene.add(sprite);
    return sprite;
  }

  private wallTile(level: Level, kind: number): TileName {
    if (kind === 3) return 'wall-reactor';
    if (level.def.theme === 'hive') return 'wall-hive';
    return kind === 2 ? 'wall-growth' : 'wall-station';
  }

  // Floors, ceilings, walls and the risers between floors of different height, as one mesh.
  private shell(level: Level, floorTile: TileName, ceilingTile: TileName) {
    const quads = new Quads(TILES.length);
    const add = (corners: readonly Corner[], name: TileName, vTop = 1) =>
      quads.add(corners, TILES.indexOf(name), vTop);
    const exit =
      Math.floor(level.exit.z) * level.width + Math.floor(level.exit.x);

    for (let z = 0; z < level.depth; z++) {
      for (let x = 0; x < level.width; x++) {
        const id = z * level.width + x;
        if (level.walls[id]) continue;
        const h = level.floor[id];

        add(
          [
            [x, h, z + 1],
            [x + 1, h, z + 1],
            [x + 1, h, z],
            [x, h, z]
          ],
          id === exit ? 'lift' : floorTile
        );
        add(
          [
            [x, CEILING, z],
            [x + 1, CEILING, z],
            [x + 1, CEILING, z + 1],
            [x, CEILING, z + 1]
          ],
          ceilingTile
        );

        for (const [dx, dz, ax, az, bx, bz] of SIDES) {
          const kind = this.wallAt(level, x + dx, z + dz);
          const top = kind
            ? CEILING
            : level.floor[(z + dz) * level.width + x + dx];
          const name = kind ? this.wallTile(level, kind) : floorTile;

          for (let y = h; y < top - 0.001; y = Math.floor(y + 1.001)) {
            const upper = Math.min(top, Math.floor(y + 1.001));
            add(
              [
                [x + ax, y, z + az],
                [x + bx, y, z + bz],
                [x + bx, upper, z + bz],
                [x + ax, upper, z + az]
              ],
              name,
              upper - y
            );
          }
        }
      }
    }

    return quads.mesh(new THREE.MeshLambertMaterial({ map: this.tiles }));
  }

  // The kind of wall in a cell; everything outside the level is wall.
  private wallAt(level: Level, x: number, z: number) {
    const outside = x < 0 || z < 0 || x >= level.width || z >= level.depth;
    return outside ? 1 : level.walls[z * level.width + x];
  }

  // Hangs vents, consoles, signs and growths on about one wall face in seven, the same ones every visit.
  private furnish(level: Level, props: readonly PropName[]) {
    const bodies = new Quads(PROPS.length);
    const lights = new Quads(PROPS.length);

    for (let z = 0; z < level.depth; z++) {
      for (let x = 0; x < level.width; x++) {
        const id = z * level.width + x;
        if (level.walls[id]) continue;
        SIDES.forEach(([dx, dz, ax, az, bx, bz], side) => {
          const kind = this.wallAt(level, x + dx, z + dz);
          const roll = (id * 7919 + side * 104729 + level.width) % 97;
          if (!kind || kind === 3 || roll >= 14) return;
          const name =
            kind === 2
              ? roll % 2
                ? 'vein'
                : 'pod'
              : props[roll % props.length];
          const y = level.floor[id] + 0.7;
          const corners = (gap: number): Corner[] => {
            const ox = -dx * gap;
            const oz = -dz * gap;
            return [
              [x + ax + ox, y, z + az + oz],
              [x + bx + ox, y, z + bz + oz],
              [x + bx + ox, y + 1, z + bz + oz],
              [x + ax + ox, y + 1, z + az + oz]
            ];
          };
          bodies.add(corners(0.01), PROPS.indexOf(name));
          lights.add(corners(0.02), PROPS.indexOf(name));
        });
      }
    }

    this.scene.add(
      bodies.mesh(
        new THREE.MeshLambertMaterial({ map: this.props, alphaTest: 0.5 })
      )
    );
    this.glow = lights.mesh(
      new THREE.MeshBasicMaterial({ map: this.glows, alphaTest: 0.5 })
    ) as NonNullable<Renderer['glow']>;
    this.scene.add(this.glow);
  }

  private sprite(enemy: Enemy) {
    let sprite = this.enemies.get(enemy.id);
    if (!sprite) {
      sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: frame(this.sheets.get(enemy.kind)!, 0, 4),
          fog: true
        })
      );
      const size = enemy.def.height * 1.3;
      sprite.scale.set(size, size, 1);
      sprite.center.set(0.5, 0);
      this.scene.add(sprite);
      this.enemies.set(enemy.id, sprite);
    }
    return sprite;
  }

  // The health bar that floats over an enemy: a dark strip with a red one on it.
  private bar(enemy: Enemy) {
    let bar = this.bars.get(enemy.id);
    if (!bar) {
      const strip = (color: number, order: number) => {
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ color, depthWrite: false })
        );
        sprite.renderOrder = order;
        this.scene.add(sprite);
        return sprite;
      };
      bar = { back: strip(0x14181f, 1), fill: strip(0xef4444, 2) };
      bar.back.scale.set(BAR_WIDTH + 0.04, 0.09, 1);
      this.bars.set(enemy.id, bar);
    }
    return bar;
  }

  // Off holds every light steady and drops the muzzle flash, for players whom flashing light can harm.
  flicker = true;

  draw(world: World) {
    const { player } = world;
    const dt = Math.max(0, Math.min(0.05, world.seconds - this.seconds));
    this.seconds = world.seconds;
    const stride = player.walked * 2.2;
    const shake = player.body.context.hurt * 0.06;
    const kick = player.arm.context.kick;

    this.camera.position.set(
      player.x,
      player.y + eyeHeight(player) + Math.sin(stride) * 0.04,
      player.z
    );
    // A hit jolts the view.
    this.camera.rotation.set(
      Math.sin(world.seconds * 53) * shake,
      -player.yaw,
      Math.sin(world.seconds * 71) * shake,
      'YXZ'
    );
    // The lantern hangs a step behind the eye, so a wall the player is pressed against does not burn out to white.
    this.lantern.position.set(
      player.x - Math.sin(player.yaw) * 0.9,
      this.camera.position.y,
      player.z + Math.cos(player.yaw) * 0.9
    );
    this.muzzle.position.copy(this.camera.position);
    this.muzzle.color.set(MUZZLE[player.weapon]);
    this.muzzle.intensity = this.flicker && kick > 0 ? 4 : 0;

    for (const { light, alarm, faulty, phase } of this.lamps) {
      const time = world.seconds + phase;
      // Alarm lights pulse. One lamp in three has a bad tube.
      light.intensity = !this.flicker
        ? 8
        : alarm
          ? 2 + 9 * Math.abs(Math.sin(time * 2.2))
          : faulty && Math.sin(time * 13) * Math.sin(time * 7.3) > 0.55
            ? 3
            : 8;
    }
    this.glow?.material.color.setScalar(
      this.flicker && Math.sin(world.seconds * 9) > 0.92 ? 0.45 : 1
    );

    const index =
      WEAPON_IDS.indexOf(player.weapon) * 2 +
      (player.arm.value === 'firing' ? 1 : 0);
    this.views.offset.x = index / (WEAPON_IDS.length * 2);
    // The weapon keeps its share of a wide view and shrinks with a narrow one.
    const size = 0.9 * Math.min(1, this.camera.aspect);
    this.hand.scale.set(size, size, 1);
    this.hand.position.set(
      Math.sin(stride) * 0.035,
      -1.08 +
        Math.abs(Math.cos(stride)) * 0.03 -
        (kick / 0.12) * 0.07 -
        player.stance.context.duck * 0.06,
      0
    );

    for (const door of world.doors.values()) {
      const mesh = this.doors.get(door.spawn.id)!;
      mesh.position.y = mesh.userData.base + door.open * (CEILING - 0.15);
    }
    for (const [id, mesh] of this.crates) mesh.visible = world.blocks.has(id);

    for (const enemy of world.enemies) {
      const sprite = this.sprite(enemy);
      const state = enemy.ai.value;
      const pose = !isAlive(enemy)
        ? 3
        : state === 'chase'
          ? Math.floor(enemy.age * 6) % 2
          : state === 'idle' || state === 'search' || state === 'hurt'
            ? 0
            : 2;
      sprite.material.map!.offset.x = pose / 4;
      sprite.material.color.set(
        enemy.flash > 0 ? 0xff7a7a : enemy.enraged ? 0xffb8a8 : 0xffffff
      );
      // A leap leaves the floor and comes back to it.
      const arc =
        enemy.dash && state === 'unleash'
          ? Math.sin((1 - enemy.timer / LEAP_SECONDS) * Math.PI) * 0.5
          : 0;
      sprite.position.set(enemy.x, enemy.y + Math.max(0, arc), enemy.z);

      const { back, fill } = this.bar(enemy);
      const left = Math.max(0, enemy.health / enemy.max);
      back.visible = fill.visible = isAlive(enemy);
      const top = enemy.y + enemy.def.height + 0.1;
      back.position.set(enemy.x, top, enemy.z);
      fill.position.set(enemy.x, top, enemy.z);
      fill.scale.set(BAR_WIDTH * left, 0.05, 1);
      // The fill is anchored so that its left end stays on the left end of the strip.
      fill.center.set(left > 0 ? 0.5 / left : 0.5, 0.5);
    }

    const present = new Set(world.pickups.map((pickup) => pickup.id));
    for (const [id, sprite] of this.pickups) {
      sprite.visible = present.has(id);
      sprite.position.y =
        sprite.userData.base + Math.sin(world.seconds * 3 + id) * 0.06;
    }

    // Found loot shows as its item, in the colour of its rarity.
    for (const found of world.drops) {
      let sprite = this.drops.get(found.id);
      if (!sprite) {
        sprite = this.icon(found.loot.kind);
        sprite.material.color.set(RARITIES[found.loot.rarity].color);
        sprite.scale.set(0.6, 0.6, 1);
        this.drops.set(found.id, sprite);
      }
      sprite.position.set(
        found.x,
        found.y + 0.45 + Math.sin(world.seconds * 4 + found.id) * 0.08,
        found.z
      );
    }
    for (const [id, sprite] of this.drops) {
      if (world.drops.some((found) => found.id === id)) continue;
      this.scene.remove(sprite);
      sprite.material.map?.dispose();
      sprite.material.dispose();
      this.drops.delete(id);
    }

    world.projectiles.forEach((shot, i) => {
      if (!this.bolts[i]) {
        this.bolts[i] = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: frame(this.shots, 0, 2) })
        );
        this.scene.add(this.bolts[i]);
      }
      const bolt = this.bolts[i];
      bolt.visible = true;
      bolt.material.map!.offset.x = shot.friendly ? 0.5 : 0;
      bolt.scale.setScalar(shot.friendly ? 0.5 : 0.35);
      bolt.position.set(shot.x, shot.y, shot.z);
    });
    for (let i = world.projectiles.length; i < this.bolts.length; i++) {
      this.bolts[i].visible = false;
    }

    world.pools.forEach((pool, i) => {
      if (!this.pools[i]) {
        this.pools[i] = new THREE.Mesh(
          new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: this.acid, transparent: true })
        );
        this.scene.add(this.pools[i]);
      }
      const mesh = this.pools[i];
      mesh.visible = true;
      const size = pool.radius * poolSize(pool.state);
      mesh.scale.set(size, 1, size);
      mesh.position.set(pool.x, pool.y + 0.02 + i * 0.001, pool.z);
    });
    for (let i = world.pools.length; i < this.pools.length; i++) {
      this.pools[i].visible = false;
    }

    for (const burst of world.bursts) {
      if (burst.kind === 'number') this.numbers.show(burst);
      else this.particles.emit(burst);
    }
    this.particles.update(dt);
    this.numbers.update(dt);

    this.gl.clear();
    this.gl.render(this.scene, this.camera);
    this.gl.clearDepth();
    this.gl.render(this.overlay, this.flat);
  }

  dispose() {
    this.clear();
    this.hand.material.dispose();
    for (const texture of [
      this.tiles,
      this.items,
      this.shots,
      this.acid,
      this.props,
      this.glows,
      this.views,
      ...this.sheets.values()
    ]) {
      texture.dispose();
    }
    this.gl.dispose();
  }
}
