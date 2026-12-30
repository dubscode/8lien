import { EnemyId } from './content';
import { Pix } from './pix';

// The Vharn are sculpted as lit volumes: every part is a ball or a tapered limb with a depth, and each
// pixel takes one of five shades of its material from the light that falls from the upper left.
const RAMPS = {
  shell: [0x06222b, 0x0d4750, 0x15807a, 0x2bb9a4, 0x8cf0d6],
  flesh: [0x180b2c, 0x341a57, 0x5a3391, 0x8853c4, 0xc496ec],
  crystal: [0x3d6f8c, 0x74b4c4, 0xb4e8e2, 0xe4fbf5, 0xffffff],
  armor: [0x080b12, 0x161d2a, 0x2a3647, 0x485a72, 0x8196ad],
  bone: [0x3b2f3c, 0x75666a, 0xb3a394, 0xe2d6bf, 0xfff8e4],
  acid: [0x2c4410, 0x55801a, 0x93c62b, 0xcdf25a, 0xf6ffc0],
  sac: [0x3a1247, 0x6e2584, 0xa843b8, 0xdf7be0, 0xffd3f8]
} as const;

type Material = keyof typeof RAMPS;
type Point = readonly [number, number];

const INK = 0x07060d;
const AMBER = 0xffc857;
const SIZE = 64;
const LIGHT = [-0.4, -0.8, 0.45] as const;

// Poses: 0 and 1 walk, 2 attack, 3 dead.
export type Pose = 0 | 1 | 2 | 3;

class Sculpt {
  private readonly depth = new Float32Array(SIZE * SIZE).fill(-Infinity);
  private readonly lit = new Float32Array(SIZE * SIZE);
  private readonly part = new Int16Array(SIZE * SIZE).fill(-1);
  private readonly shift = new Int8Array(SIZE * SIZE);
  private readonly materials: Material[] = [];
  private readonly eyes: (readonly [number, number, number])[] = [];

  private put(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number
  ) {
    if (x < 1 || y < 1 || x >= SIZE - 1 || y >= SIZE - 1) return;
    const i = y * SIZE + x;
    if (z <= this.depth[i]) return;
    this.depth[i] = z;
    this.lit[i] = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
    this.part[i] = this.materials.length - 1;
    this.shift[i] = 0;
  }

  ball(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    material: Material,
    z = 0
  ) {
    this.materials.push(material);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        const nz = Math.sqrt(1 - d);
        this.put(x, y, z + nz * Math.min(rx, ry), dx, dy, nz);
      }
    }
    return this;
  }

  // A tube through the points that tapers from the first radius to the second.
  limb(
    points: readonly Point[],
    from: number,
    to: number,
    material: Material,
    z = 0
  ) {
    this.materials.push(material);
    const lengths = points
      .slice(1)
      .map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
    let walked = 0;
    for (const [i, length] of lengths.entries()) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const reach = Math.max(from, to) + 1;
      for (
        let y = Math.floor(Math.min(ay, by) - reach);
        y <= Math.max(ay, by) + reach;
        y++
      ) {
        for (
          let x = Math.floor(Math.min(ax, bx) - reach);
          x <= Math.max(ax, bx) + reach;
          x++
        ) {
          const t = Math.max(
            0,
            Math.min(
              1,
              ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) /
                (length * length || 1)
            )
          );
          const ox = x - (ax + (bx - ax) * t);
          const oy = y - (ay + (by - ay) * t);
          const radius = Math.max(
            0.62,
            from + ((to - from) * (walked + length * t)) / total
          );
          const d = Math.hypot(ox, oy) / radius;
          if (d > 1) continue;
          const nz = Math.sqrt(1 - d * d);
          this.put(x, y, z + nz * radius, ox / radius, oy / radius, nz);
        }
      }
      walked += length;
    }
    return this;
  }

  // Moves the pixels along a line one shade down (a seam) or up (a glint).
  mark(points: readonly Point[], by: number) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by2] = points[i + 1];
      const steps = Math.max(Math.abs(bx - ax), Math.abs(by2 - ay), 1);
      for (let s = 0; s <= steps; s++) {
        const x = Math.round(ax + ((bx - ax) * s) / steps);
        const y = Math.round(ay + ((by2 - ay) * s) / steps);
        if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) {
          this.shift[y * SIZE + x] = by;
        }
      }
    }
    return this;
  }

  // A slit eye. `out` is the side it slants up toward; 0 gives an upright eye.
  eye(x: number, y: number, out: -1 | 0 | 1 = 0) {
    this.eyes.push([x, y, out]);
    return this;
  }

  // A row of fangs between two points, each pointing along (dx, dy).
  teeth(from: Point, to: Point, dx: number, dy: number, z: number, count = 4) {
    for (let i = 0; i < count; i++) {
      const x = from[0] + ((to[0] - from[0]) * i) / Math.max(1, count - 1);
      const y = from[1] + ((to[1] - from[1]) * i) / Math.max(1, count - 1);
      this.limb(
        [
          [x, y],
          [x + dx, y + dy]
        ],
        1.1,
        0.3,
        'bone',
        z
      );
    }
    return this;
  }

  pix() {
    const p = new Pix(SIZE, SIZE);
    const partAt = (x: number, y: number) => this.part[y * SIZE + x];
    for (let y = 1; y < SIZE - 1; y++) {
      for (let x = 1; x < SIZE - 1; x++) {
        const i = y * SIZE + x;
        const part = this.part[i];
        if (part < 0) {
          if (
            partAt(x - 1, y) >= 0 ||
            partAt(x + 1, y) >= 0 ||
            partAt(x, y - 1) >= 0 ||
            partAt(x, y + 1) >= 0
          ) {
            p.set(x, y, INK);
          }
          continue;
        }
        const light = this.lit[i];
        let shade =
          light < -0.12
            ? 0
            : light < 0.24
              ? 1
              : light < 0.6
                ? 2
                : light < 0.88
                  ? 3
                  : 4;
        // A part in front throws a shadow down and to the right, and is cut out from what lies behind it.
        for (const [dx, dy, drop] of [
          [-1, 0, 2],
          [0, -1, 2],
          [1, 0, 1],
          [0, 1, 1]
        ]) {
          const j = (y + dy) * SIZE + x + dx;
          if (this.part[j] !== part && this.depth[j] > this.depth[i] + 0.9) {
            shade -= drop;
            break;
          }
        }
        shade = Math.max(0, Math.min(4, shade + this.shift[i]));
        p.set(x, y, RAMPS[this.materials[part]][shade]);
      }
    }
    for (const [x, y, out] of this.eyes) {
      p.set(x, y, 0xfff6cf);
      if (out) {
        p.set(x + out, y - 1, AMBER);
        p.set(x + out, y, 0xb5611f);
        p.set(x, y + 1, INK);
      } else {
        p.set(x, y + 1, AMBER);
        p.set(x, y + 2, 0xb5611f);
      }
    }
    return p;
  }
}

// Runs the drawing once for each side of the body. `m` mirrors an x coordinate onto that side.
function sides(draw: (m: (x: number) => number, side: 1 | -1) => void) {
  draw((x) => 32 - x, -1);
  draw((x) => 32 + x, 1);
}

function corpse(
  s: Sculpt,
  width: number,
  shell: Material,
  flesh: Material,
  pool: Material
) {
  s.ball(32, 60, width, 2.4, pool, -3);
  s.ball(32 + width * 0.3, 57, width * 0.45, 4, flesh, 0);
  s.ball(32 - width * 0.25, 55.5, width * 0.5, 5.5, shell, 1);
  s.ball(32 - width * 0.05, 57.5, width * 0.3, 3.6, shell, 2);
  s.limb(
    [
      [32 + width * 0.2, 55],
      [32 + width * 0.62, 48],
      [32 + width * 0.92, 59]
    ],
    2,
    0.7,
    shell,
    1.5
  );
  s.limb(
    [
      [32 - width * 0.6, 57],
      [32 - width * 0.95, 53],
      [32 - width * 1.1, 60]
    ],
    1.8,
    0.7,
    shell,
    0.5
  );
  s.limb(
    [
      [32 - width * 0.35, 53],
      [32 - width * 0.55, 43]
    ],
    2.2,
    0.4,
    'crystal',
    1.2
  );
  s.limb(
    [
      [32 - width * 0.1, 53],
      [32 + width * 0.05, 47]
    ],
    1.6,
    0.4,
    'crystal',
    1.4
  );
  s.mark(
    [
      [32 - width * 0.55, 56],
      [32 - width * 0.1, 53]
    ],
    -1
  );
}

const VHARN: Record<EnemyId, (s: Sculpt, pose: Pose) => void> = {
  // A low crawler: knees above its back, a crystal ridge, hooked jaws under four slit eyes.
  skitter(s, pose) {
    if (pose === 3) return corpse(s, 12, 'shell', 'flesh', 'flesh');
    const rear = pose === 2;
    const by = rear ? 40 : pose === 1 ? 50 : 49;
    sides((m, side) => {
      for (let i = 0; i < 3; i++) {
        const stepping = (i % 2 === 0) === ((pose === 1) === (side === 1));
        const raised = rear && i === 0;
        s.limb(
          raised
            ? [
                [m(8), by + 1],
                [m(16), by - 14],
                [m(25), by - 25]
              ]
            : [
                [m(7 + i * 2), by + 1 + i],
                [m(16 + i * 4), by - 12 + i * 4],
                [m(22 + i * 3 + (stepping ? 2 : 0)), stepping ? 59 : 62]
              ],
          2,
          0.5,
          i === 0 ? 'shell' : 'armor',
          raised ? 4 : i - 3
        );
      }
      s.limb(
        [
          [m(4), by + 6],
          [m(rear ? 11 : 9), by + 10],
          [m(rear ? 6 : 3), by + (rear ? 16 : 12)]
        ],
        1.7,
        0.4,
        'bone',
        6
      );
      s.limb(
        [
          [m(6), by - 5],
          [m(12), by - (side === 1 ? 12 : 16)]
        ],
        2,
        0.3,
        'crystal',
        0.4
      );
    });
    s.ball(32, by - 2, 12, 6.5, 'shell', 0);
    s.ball(32, by + 1.5, 9.5, 5, 'shell', 1.6);
    if (rear) {
      s.ball(32, by + 10, 6.5, 9, 'flesh', 1);
      s.limb(
        [
          [32, by + 6],
          [32, by + 17]
        ],
        1.8,
        1,
        'armor',
        7
      );
      s.teeth([29, by + 8], [29, by + 15], 2, 0.5, 9, 3);
      s.teeth([35, by + 8], [35, by + 15], -2, 0.5, 9, 3);
    }
    s.limb(
      [
        [32, by + 2],
        [32, by + 9]
      ],
      5.6,
      2.4,
      'armor',
      3.2
    );
    s.limb(
      [
        [31, by - 7],
        [28, by - 22]
      ],
      2.8,
      0.3,
      'crystal',
      0.8
    );
    s.mark(
      [
        [22, by - 3],
        [32, by],
        [42, by - 3]
      ],
      -1
    );
    s.eye(30, by + 5, -1)
      .eye(33, by + 5, 1)
      .eye(27, by + 3, -1)
      .eye(36, by + 3, 1);
  },

  // A lean hunter on bent legs with two long scythes and a swept crest of crystal.
  stalker(s, pose) {
    if (pose === 3) return corpse(s, 16, 'armor', 'flesh', 'flesh');
    const strike = pose === 2;
    const lean = pose === 1 ? 1 : 0;
    sides((m, side) => {
      const lifted = pose !== 2 && (pose === 1) === (side === 1);
      s.limb(
        [
          [m(3), 42],
          [m(lifted ? 12 : 10), lifted ? 47 : 49],
          [m(6), lifted ? 53 : 56],
          [m(lifted ? 10 : 12), lifted ? 59 : 62]
        ],
        2.5,
        0.7,
        'armor',
        side === 1 ? -1 : -2
      );
      const wrist: Point = strike ? [m(16), 6] : [m(16), 41 + lean];
      s.limb(
        [[m(9), 23 + lean], strike ? [m(20), 15] : [m(18), 31 + lean], wrist],
        2,
        1.3,
        'flesh',
        strike ? 4 : -0.5
      );
      s.limb(
        strike
          ? [wrist, [m(9), 4], [m(4), 24]]
          : [wrist, [m(22), 50], [m(16), 61]],
        2.4,
        0.3,
        'bone',
        strike ? 6 : 0.5
      );
      s.ball(m(9), 22 + lean, 3.6, 3, 'armor', 2.6);
      s.limb(
        [
          [m(9), 20 + lean],
          [m(15), 11 + lean]
        ],
        1.6,
        0.3,
        'crystal',
        2.2
      );
      for (const [i, y] of [29, 33, 37].entries()) {
        s.limb(
          [
            [m(1), y - 1 + lean],
            [m(6 - i), y + lean],
            [m(5 - i), y + 3 + lean]
          ],
          1.3,
          0.6,
          'shell',
          0.8
        );
      }
      s.limb(
        [
          [m(2), 11 + lean],
          [m(7), 2 + lean]
        ],
        1.6,
        0.3,
        'crystal',
        3
      );
      s.limb(
        [
          [m(4), 12 + lean],
          [m(13), 6 + lean]
        ],
        1.4,
        0.3,
        'crystal',
        2.8
      );
      s.limb(
        [
          [m(1.5), 22 + lean],
          [m(1), 26 + lean]
        ],
        1,
        0.3,
        'bone',
        6
      );
    });
    s.limb(
      [
        [32, 41],
        [32, 26 + lean]
      ],
      2.2,
      3,
      'flesh',
      0
    );
    s.ball(32, 42, 5, 3.2, 'shell', 1);
    s.ball(32, 25 + lean, 6.5, 4, 'shell', 2);
    s.limb(
      [
        [32, 13 + lean],
        [32, 23 + lean]
      ],
      4.6,
      2,
      'armor',
      3.4
    );
    s.ball(32, 12.5 + lean, 5.5, 2.6, 'shell', 4.4);
    s.limb(
      [
        [32, 11 + lean],
        [32, 2 + lean]
      ],
      1.8,
      0.3,
      'crystal',
      3.2
    );
    s.eye(30, 17 + lean, -1).eye(33, 17 + lean, 1);
  },

  // A plated hood with a row of fangs over a swollen acid sac.
  spitter(s, pose) {
    if (pose === 3) return corpse(s, 16, 'shell', 'flesh', 'acid');
    const spit = pose === 2;
    const bob = pose === 1 ? 1 : 0;
    sides((m, side) => {
      const lifted = pose !== 2 && (pose === 1) === (side === 1);
      s.limb(
        [
          [m(10), 49],
          [m(20), 45],
          [m(lifted ? 20 : 18), lifted ? 59 : 62]
        ],
        2.2,
        0.5,
        'armor',
        -1
      );
      s.limb(
        [
          [m(5), 54],
          [m(10), 56],
          [m(8), lifted ? 62 : 60]
        ],
        2,
        0.5,
        'armor',
        -2
      );
      s.limb(
        [
          [m(8), 26 + bob],
          [m(side === 1 ? 15 : 13), (side === 1 ? 13 : 9) + bob]
        ],
        2.4,
        0.3,
        'crystal',
        6
      );
      s.limb(
        [
          [m(13), 29 + bob],
          [m(21), 21 + bob]
        ],
        1.8,
        0.3,
        'crystal',
        5
      );
      s.limb(
        [
          [m(10), 39 + bob],
          [m(8), 46 + bob],
          [m(3), 55 + bob]
        ],
        1,
        0.5,
        'flesh',
        11
      );
    });
    s.ball(32, 46 + bob, spit ? 13.5 : 12, spit ? 11 : 10, 'acid', 1);
    s.mark(
      [
        [29, 46 + bob],
        [33, 46 + bob],
        [34, 49 + bob],
        [30, 50 + bob],
        [29, 47 + bob]
      ],
      -1
    );
    s.ball(32, 31 + bob, 15, 8, 'shell', 8);
    s.ball(32, 27 + bob, 10, 5, 'shell', 11);
    s.limb(
      [
        [21, 37 + bob],
        [43, 37 + bob]
      ],
      2,
      2,
      'flesh',
      12
    );
    s.teeth([23, 38 + bob], [41, 38 + bob], 0, spit ? 3 : 5, 14, 6);
    if (spit) {
      s.ball(32, 43, 5, 4, 'acid', 16);
      s.mark(
        [
          [30, 41],
          [32, 41]
        ],
        1
      );
    }
    s.mark(
      [
        [20, 32 + bob],
        [32, 35 + bob],
        [44, 32 + bob]
      ],
      -1
    );
    s.eye(29, 33 + bob, -1)
      .eye(34, 33 + bob, 1)
      .eye(24, 31 + bob, -1)
      .eye(39, 31 + bob, 1);
  },

  // An armored brute that walks on its fists. Its chest splits into a toothed maw.
  husk(s, pose) {
    if (pose === 3) return corpse(s, 20, 'armor', 'flesh', 'flesh');
    const slam = pose === 2;
    sides((m, side) => {
      const lifted = pose !== 2 && (pose === 1) === (side === 1);
      const up = lifted ? 2 : 0;
      s.limb(
        [
          [m(7), 49],
          [m(8), 60 - up]
        ],
        4.6,
        4,
        'shell',
        -1
      );
      s.ball(m(9), 60 - up, 5.5, 2.6, 'armor', 0);
      const fist: Point = slam ? [m(21), 8] : [m(21), 55 - up];
      s.limb(
        [[m(17), 29], slam ? [m(26), 19] : [m(24), 43 - up], fist],
        4.4,
        4.8,
        'shell',
        slam ? 4 : 2.5
      );
      s.ball(fist[0], fist[1], 6.5, 6, 'armor', slam ? 5 : 3.5);
      s.teeth(
        [fist[0] - 4, fist[1] + (slam ? -4 : 4)],
        [fist[0] + 4, fist[1] + (slam ? -4 : 4)],
        side,
        slam ? -4 : 4,
        slam ? 5.5 : 4,
        3
      );
      s.ball(m(15), 26, 10, 8.5, 'armor', 3);
      s.mark(
        [
          [m(7), 27],
          [m(13), 30],
          [m(21), 29]
        ],
        -1
      );
      s.limb(
        [
          [m(14), 20],
          [m(side === 1 ? 17 : 15), side === 1 ? 9 : 4]
        ],
        2.6,
        0.3,
        'crystal',
        2.6
      );
      s.limb(
        [
          [m(19), 22],
          [m(26), 12]
        ],
        2,
        0.3,
        'crystal',
        2.4
      );
      s.teeth([m(4), 34], [m(3), 44], -side * 2.5, 0.5, 17, 4);
    });
    s.ball(32, 37, 13, 13, 'shell', 1);
    s.ball(32, 39, 6.5, 9.5, 'flesh', 9);
    s.limb(
      [
        [32, 32],
        [32, 46]
      ],
      slam ? 3.4 : 2.4,
      slam ? 2.6 : 1.6,
      'armor',
      14
    );
    s.ball(32, 26, 5.5, 5.5, 'flesh', 2.4);
    s.ball(32, 22.5, 7, 3.2, 'armor', 3.6);
    s.eye(29, 26, -1).eye(34, 26, 1);
  },

  // The Broodwarden: a glowing brood sac caged in bone ribs under four arms and a crystal crown.
  warden(s, pose) {
    if (pose === 3) return corpse(s, 25, 'shell', 'sac', 'flesh');
    const call = pose === 2;
    const sway = pose === 1 ? 1 : 0;
    sides((m, side) => {
      const lifted = pose !== 2 && (pose === 1) === (side === 1);
      s.limb(
        [
          [m(12), 51],
          [m(21), 53],
          [m(20), lifted ? 60 : 62]
        ],
        4,
        1.2,
        'armor',
        -1
      );
      s.limb(
        [
          [m(5), 54],
          [m(8), lifted ? 62 : 60]
        ],
        3.2,
        1.2,
        'armor',
        -2
      );
      const hand: Point = call ? [m(28), 6] : [m(28), 28 + sway * side];
      s.limb(
        [[m(11), 21], call ? [m(23), 14] : [m(24), 15 + sway * side], hand],
        3.2,
        1.6,
        'flesh',
        call ? 4 : 2
      );
      s.limb(
        [hand, [hand[0] + side * 2, hand[1] + (call ? -5 : 9)]],
        1.8,
        0.3,
        'bone',
        call ? 5 : 3
      );
      s.limb(
        [hand, [hand[0] - side * 3, hand[1] + (call ? -4 : 8)]],
        1.6,
        0.3,
        'bone',
        call ? 5 : 3
      );
      s.limb(
        [
          [m(15), 31],
          [m(25), 36],
          [m(28), 48]
        ],
        2.4,
        0.4,
        'bone',
        1
      );
      s.ball(m(12), 20, 5.5, 4.6, 'armor', 9);
      for (const [i, y] of [35, 40, 45].entries()) {
        s.limb(
          [
            [m(16 - i), y - 2],
            [m(13 - i), y + 5],
            [m(4 - i), y + 10]
          ],
          1.7,
          0.6,
          'bone',
          17
        );
      }
      s.limb(
        [
          [m(3), 9],
          [m(side === 1 ? 8 : 7), side === 1 ? 3 : 1]
        ],
        1.8,
        0.3,
        'crystal',
        9
      );
      s.limb(
        [
          [m(6), 11],
          [m(15), 5]
        ],
        1.6,
        0.3,
        'crystal',
        8.6
      );
      s.limb(
        [
          [m(14), 17],
          [m(20), 8]
        ],
        1.8,
        0.3,
        'crystal',
        8
      );
    });
    s.ball(32, 41, 19, 14.5, 'shell', 0);
    s.ball(32, 45, call ? 14 : 13, 11, 'sac', 6);
    for (const [x, y] of [
      [28, 41],
      [35, 45],
      [30, 50],
      [37, 40]
    ]) {
      s.mark(
        [
          [x, y],
          [x + 1, y + 1]
        ],
        call ? 2 : 1
      );
    }
    s.ball(32, 24, 12, 8.5, 'shell', 6);
    s.mark(
      [
        [23, 26],
        [32, 29],
        [41, 26]
      ],
      -1
    );
    s.limb(
      [
        [32, 11],
        [32, 20]
      ],
      6,
      3,
      'armor',
      10
    );
    s.ball(32, 10, 7, 3, 'shell', 11.4);
    s.teeth([29, 20], [35, 20], 0, 3, 12, 3);
    s.limb(
      [
        [32, 8],
        [32, 1]
      ],
      2,
      0.3,
      'crystal',
      9.4
    );
    s.eye(30, 14, -1)
      .eye(33, 14, 1)
      .eye(27, 13, -1)
      .eye(36, 13, 1)
      .eye(30, 17, -1)
      .eye(33, 17, 1);
  },

  // The Vharn Sovereign: a crowned column of eyes in a mantle of blades, carried on a skirt of tendrils.
  sovereign(s, pose) {
    if (pose === 3) return corpse(s, 24, 'armor', 'flesh', 'flesh');
    const cast = pose === 2;
    const wave = pose === 1 ? 2 : -2;
    for (let k = -4; k <= 4; k++) {
      const turn = k % 2 ? wave : -wave;
      s.limb(
        [
          [32 + k * 2.5, 42],
          [32 + k * 5 + turn, 52],
          [32 + k * 6.5 - turn, 62]
        ],
        2.4,
        0.5,
        k % 2 ? 'armor' : 'flesh',
        -Math.abs(k)
      );
    }
    sides((m, side) => {
      const hand: Point = cast ? [m(26), 10] : [m(27), 47];
      s.limb(
        [[m(12), 24], cast ? [m(24), 22] : [m(25), 34], hand],
        2,
        1.1,
        'flesh',
        cast ? 6 : 1
      );
      for (const k of [-2, 0, 2]) {
        s.limb(
          [hand, [hand[0] + k, hand[1] + (cast ? -5 : 6)]],
          1.1,
          0.3,
          'bone',
          cast ? 6.5 : 1.5
        );
      }
      if (cast) s.ball(hand[0], hand[1] - 2, 4, 4, 'acid', 8);
      s.limb(
        [
          [m(11), 22],
          [m(21), 25],
          [m(25), 36]
        ],
        3,
        0.4,
        'armor',
        2.4
      );
      s.limb(
        [
          [m(9), 23],
          [m(17), 31],
          [m(19), 46]
        ],
        4,
        0.4,
        'shell',
        3
      );
      s.limb(
        [
          [m(7), 24],
          [m(11), 34],
          [m(11), 49]
        ],
        3.6,
        0.4,
        'shell',
        3.6
      );
      s.ball(m(10), 22, 6, 3.6, 'armor', 4.4);
      s.limb(
        [
          [m(3), 9],
          [m(side === 1 ? 8 : 9), side === 1 ? 2 : 1]
        ],
        1.7,
        0.3,
        'crystal',
        4
      );
      s.limb(
        [
          [m(4), 12],
          [m(15), 5]
        ],
        1.6,
        0.3,
        'crystal',
        3.8
      );
      s.limb(
        [
          [m(12), 20],
          [m(19), 11]
        ],
        1.8,
        0.3,
        'crystal',
        3.4
      );
    });
    s.limb(
      [
        [32, 45],
        [32, 20]
      ],
      4.5,
      3.5,
      'flesh',
      2
    );
    s.limb(
      [
        [32, 9],
        [32, 20]
      ],
      3.8,
      1.8,
      'armor',
      5
    );
    s.ball(32, 9.5, 4.6, 2.6, 'shell', 6);
    s.limb(
      [
        [32, 8],
        [32, 1]
      ],
      2.2,
      0.3,
      'crystal',
      4.4
    );
    s.eye(30, 14, -1).eye(33, 14, 1).eye(32, 25).eye(32, 31).eye(32, 37);
  }
};

export const VHARN_KINDS = Object.keys(VHARN) as EnemyId[];

export function vharn(kind: EnemyId, pose: Pose) {
  const s = new Sculpt();
  VHARN[kind](s, pose);
  return s.pix();
}
