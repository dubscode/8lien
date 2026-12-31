import * as THREE from 'three';

import {
  ITEM_KINDS,
  TILES,
  TileName,
  atlas,
  itemSheet,
  poolSheet,
  shotSheet
} from './art';
import { CEILING, CRATE, Level, Theme } from './level';
import { Enemy, World, eyeHeight, isAlive } from './world';

import { ENEMY_KINDS, EnemyId } from './content';
import { poolSize } from './machines';

const LOOK: Record<
  Theme,
  { fog: number; light: number; floor: TileName; ceiling: TileName }
> = {
  station: {
    fog: 0x0a0f16,
    light: 0xbfd8ff,
    floor: 'floor-station',
    ceiling: 'ceiling-station'
  },
  reactor: {
    fog: 0x140a08,
    light: 0xffa366,
    floor: 'floor-reactor',
    ceiling: 'ceiling-reactor'
  },
  hive: {
    fog: 0x0d0714,
    light: 0x6ff0df,
    floor: 'floor-hive',
    ceiling: 'ceiling-hive'
  }
};

// Rendered small and scaled up by the page, so the pixels stay square and visible.
const LINES = 270;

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

const BAR_WIDTH = 0.6;

export class Renderer {
  private readonly gl: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 60);
  private readonly lantern = new THREE.PointLight(0xffe8c8, 3, 9, 1.6);
  private readonly tiles = pixelTexture(atlas());
  private readonly items = pixelTexture(itemSheet());
  private readonly shots = pixelTexture(shotSheet());
  private readonly acid = pixelTexture(poolSheet());
  private readonly sheets: Map<EnemyId, THREE.Texture>;

  private scene = new THREE.Scene();
  private doors = new Map<number, THREE.Mesh>();
  private enemies = new Map<number, THREE.Sprite>();
  private bars = new Map<number, { back: THREE.Sprite; fill: THREE.Sprite }>();
  private pickups = new Map<number, THREE.Sprite>();
  private bolts: THREE.Sprite[] = [];
  private pools: THREE.Mesh[] = [];

  // `sprites` gives the address of each enemy's sheet: four square frames in a row (walk, walk, attack, dead).
  constructor(
    private readonly canvas: HTMLCanvasElement,
    sprites: Record<EnemyId, string>
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false });
    const loader = new THREE.TextureLoader();
    this.sheets = new Map(
      ENEMY_KINDS.map((kind) => [kind, pixelated(loader.load(sprites[kind]))])
    );
    this.resize();
  }

  resize() {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    const aspect = clientWidth / clientHeight;
    this.gl.setSize(Math.round(LINES * aspect), LINES, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private tileUv(name: TileName) {
    const count = TILES.length;
    const inset = 0.5 / (count * 64);
    const left = TILES.indexOf(name) / count + inset;
    return { left, width: 1 / count - inset * 2 };
  }

  private box(name: TileName, w: number, h: number, d: number) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const { left, width } = this.tileUv(name);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, left + uv.getX(i) * width);
    return new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ map: this.tiles })
    );
  }

  private clear() {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      } else if (object instanceof THREE.Sprite) {
        object.material.map?.dispose();
        object.material.dispose();
      }
    });
    this.scene = new THREE.Scene();
    this.doors.clear();
    this.enemies.clear();
    this.bars.clear();
    this.pickups.clear();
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
    this.scene.add(this.lantern);
    for (const light of level.lights) {
      const lamp = new THREE.PointLight(look.light, 8, 11, 1.4);
      lamp.position.set(light.x, CEILING - 0.6, light.z);
      this.scene.add(lamp);
    }

    this.scene.add(this.shell(level, look.floor, look.ceiling));

    for (const door of world.doors.values()) {
      const { x, z, key, id } = door.spawn;
      const base = level.floor[id];
      const alongX =
        level.walls[id - 1] !== 0 && level.walls[id + 1] !== 0 ? 1 : 0;
      const mesh = this.box(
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
      const base =
        level.floor[Math.floor(crate.z) * level.width + Math.floor(crate.x)];
      mesh.position.set(crate.x, base + CRATE / 2, crate.z);
      this.scene.add(mesh);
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
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: frame(
            this.items,
            ITEM_KINDS.indexOf(pickup.kind),
            ITEM_KINDS.length
          ),
          fog: true
        })
      );
      sprite.scale.set(0.5, 0.5, 1);
      sprite.userData.base =
        level.floor[Math.floor(pickup.z) * level.width + Math.floor(pickup.x)] +
        0.4;
      sprite.position.set(pickup.x, sprite.userData.base, pickup.z);
      this.scene.add(sprite);
      this.pickups.set(pickup.id, sprite);
    }
  }

  // Floors, ceilings, walls and the risers between floors of different height, as one mesh.
  private shell(level: Level, floorTile: TileName, ceilingTile: TileName) {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const quad = (
      corners: readonly (readonly [number, number, number])[],
      name: TileName,
      vTop = 1
    ) => {
      const { left, width } = this.tileUv(name);
      const start = positions.length / 3;
      for (const corner of corners) positions.push(...corner);
      uvs.push(left, 0, left + width, 0, left + width, vTop, left, vTop);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    };

    const wallTile = (kind: number): TileName =>
      kind === 3
        ? 'wall-reactor'
        : kind === 2
          ? level.def.theme === 'hive'
            ? 'wall-hive'
            : 'wall-growth'
          : level.def.theme === 'hive'
            ? 'wall-hive'
            : 'wall-station';

    const sides = [
      // dx, dz, then the face's two bottom corners, left to right as seen from inside the cell
      [0, -1, 0, 0, 1, 0],
      [1, 0, 1, 0, 1, 1],
      [0, 1, 1, 1, 0, 1],
      [-1, 0, 0, 1, 0, 0]
    ] as const;

    const exit =
      Math.floor(level.exit.z) * level.width + Math.floor(level.exit.x);

    for (let z = 0; z < level.depth; z++) {
      for (let x = 0; x < level.width; x++) {
        const id = z * level.width + x;
        if (level.walls[id]) continue;
        const h = level.floor[id];

        quad(
          [
            [x, h, z + 1],
            [x + 1, h, z + 1],
            [x + 1, h, z],
            [x, h, z]
          ],
          id === exit ? 'lift' : floorTile
        );
        quad(
          [
            [x, CEILING, z],
            [x + 1, CEILING, z],
            [x + 1, CEILING, z + 1],
            [x, CEILING, z + 1]
          ],
          ceilingTile
        );

        for (const [dx, dz, ax, az, bx, bz] of sides) {
          const nx = x + dx;
          const nz = z + dz;
          const outside =
            nx < 0 || nz < 0 || nx >= level.width || nz >= level.depth;
          const next = nz * level.width + nx;
          const kind = outside ? 1 : level.walls[next];
          const top = kind ? CEILING : level.floor[next];
          const name = kind ? wallTile(kind) : floorTile;

          for (let y = h; y < top - 0.001; y = Math.floor(y + 1.001)) {
            const upper = Math.min(top, Math.floor(y + 1.001));
            quad(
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

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3)
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ map: this.tiles })
    );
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

  draw(world: World) {
    const { player } = world;
    const bob = Math.sin(player.walked * 2.2) * 0.04;
    this.camera.position.set(
      player.x,
      player.y + eyeHeight(player) + bob,
      player.z
    );
    this.camera.rotation.set(0, -player.yaw, 0);
    // The lantern hangs a step behind the eye, so a wall the player is pressed against does not burn out to white.
    this.lantern.position.set(
      player.x - Math.sin(player.yaw) * 0.9,
      this.camera.position.y,
      player.z + Math.cos(player.yaw) * 0.9
    );

    for (const door of world.doors.values()) {
      const mesh = this.doors.get(door.spawn.id)!;
      mesh.position.y = mesh.userData.base + door.open * (CEILING - 0.15);
    }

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
      sprite.material.color.set(enemy.flash > 0 ? 0xff7a7a : 0xffffff);
      sprite.position.set(enemy.x, enemy.y, enemy.z);

      const { back, fill } = this.bar(enemy);
      const left = Math.max(0, enemy.health / enemy.def.health);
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

    this.gl.render(this.scene, this.camera);
  }

  dispose() {
    this.clear();
    for (const texture of [
      this.tiles,
      this.items,
      this.shots,
      this.acid,
      ...this.sheets.values()
    ]) {
      texture.dispose();
    }
    this.gl.dispose();
  }
}
