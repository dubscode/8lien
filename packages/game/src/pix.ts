// A small pixel canvas. Colors are 0xRRGGBB; a pixel that was never painted is transparent.
export class Pix {
  readonly data: Int32Array;

  constructor(
    readonly width: number,
    readonly height: number
  ) {
    this.data = new Int32Array(width * height).fill(-1);
  }

  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return -1;
    return this.data[y * this.width + x];
  }

  set(x: number, y: number, color: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.data[y * this.width + x] = color;
  }

  rect(x: number, y: number, w: number, h: number, color: number) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
    }
  }

  disc(cx: number, cy: number, rx: number, ry: number, color: number) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) {
          this.set(x, y, color);
        }
      }
    }
  }

  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    thick = 1
  ) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      this.rect(
        Math.round(x - thick / 2),
        Math.round(y - thick / 2),
        thick,
        thick,
        color
      );
    }
  }

  tri(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number
  ) {
    const side = (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      x: number,
      y: number
    ) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    for (let y = Math.min(y0, y1, y2); y <= Math.max(y0, y1, y2); y++) {
      for (let x = Math.min(x0, x1, x2); x <= Math.max(x0, x1, x2); x++) {
        const a = side(x0, y0, x1, y1, x, y);
        const b = side(x1, y1, x2, y2, x, y);
        const c = side(x2, y2, x0, y0, x, y);
        if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) {
          this.set(x, y, color);
        }
      }
    }
  }

  // Copies the left half onto the right half.
  mirror() {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width / 2; x++) {
        this.data[y * this.width + (this.width - 1 - x)] =
          this.data[y * this.width + x];
      }
    }
    return this;
  }

  // Lightens pixels with open sky above them and darkens pixels with nothing below, then outlines the shape.
  finish(outline = 0x0b0a12) {
    const source = this.data.slice();
    const at = (x: number, y: number) =>
      x < 0 || y < 0 || x >= this.width || y >= this.height
        ? -1
        : source[y * this.width + x];

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const color = at(x, y);
        if (color >= 0) {
          if (at(x, y - 1) < 0) this.set(x, y, tint(color, 1.3));
          else if (at(x, y + 1) < 0 || at(x + 1, y) < 0) {
            this.set(x, y, tint(color, 0.65));
          }
        } else if (
          at(x - 1, y) >= 0 ||
          at(x + 1, y) >= 0 ||
          at(x, y - 1) >= 0 ||
          at(x, y + 1) >= 0
        ) {
          this.set(x, y, outline);
        }
      }
    }
    return this;
  }

  // Scatters lighter and darker pixels over painted pixels of one color.
  grain(seed: number, amount: number, only?: number) {
    const random = mulberry(seed);
    for (let i = 0; i < this.data.length; i++) {
      const color = this.data[i];
      if (color < 0 || (only !== undefined && color !== only)) continue;
      const roll = random();
      if (roll < amount) this.data[i] = tint(color, 0.8);
      else if (roll > 1 - amount) this.data[i] = tint(color, 1.18);
    }
    return this;
  }

  draw(
    context: CanvasRenderingContext2D,
    offsetX: number,
    offsetY: number,
    scale = 1
  ) {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const color = this.data[y * this.width + x];
        if (color < 0) continue;
        context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        context.fillRect(
          offsetX + x * scale,
          offsetY + y * scale,
          scale,
          scale
        );
      }
    }
  }
}

export function tint(color: number, factor: number) {
  const channel = (shift: number) =>
    Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * factor)));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sheet(frames: readonly Pix[], scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = frames.reduce((sum, frame) => sum + frame.width, 0) * scale;
  canvas.height = frames[0].height * scale;
  const context = canvas.getContext('2d')!;
  let x = 0;
  for (const frame of frames) {
    frame.draw(context, x, 0, scale);
    x += frame.width * scale;
  }
  return canvas;
}
