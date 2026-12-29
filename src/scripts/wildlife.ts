// The oarfish and the crab, drawn on a small integer grid, including the curves. puppet.ts moves the painted animals.
// A frame depends only on the dive clock and the time since a sonar hit.
import { BEAT } from './puppet.ts';
import { clamp, hex } from './util.ts';

const { sin, round, PI } = Math;
const ink = hex(0x081932), cream = hex(0xfff2c0), ice = hex(0xcafff6), glow = hex(0x57f2fb);
const red = hex(0xbd3555), coral = hex(0xff724e), peach = hex(0xffb063);
const night = hex(0x1d0c28);
const sides = [-1, 1];

export class Pen {
  readonly pixels: Uint32Array;
  private readonly solid: Uint32Array;
  constructor(readonly image: ImageData) { this.pixels = new Uint32Array(image.data.buffer); this.solid = this.pixels.slice(); }
  box(x: number, y: number, w: number, h: number, color: number) {
    const { width, height } = this.image;
    x = round(x); y = round(y); w = round(w); h = round(h);
    if (h < 0) { y += h; h = -h; }
    const end = Math.min(width, x + w), bottom = Math.min(height, y + h);
    for (let j = Math.max(0, y); j < bottom; j++) {
      for (let i = Math.max(0, x); i < end; i++) this.pixels[j * width + i] = color;
    }
  }
  oval(x: number, y: number, rx: number, ry: number, color: number) {
    rx = round(rx); ry = round(ry);
    for (let j = -ry; j <= ry; j++) {
      const span = round(rx * Math.sqrt(1 - (j / (ry + .4)) ** 2));
      this.box(x - span, y + j, span * 2 + 1, 1, color);
    }
  }
  line(x: number, y: number, dx: number, dy: number, color: number, size = 1) {
    const n = Math.ceil(Math.max(1, Math.abs(dx), Math.abs(dy)));
    for (let j = 0; j <= n; j++) this.box(x + dx * j / n, y + dy * j / n, size, size, color);
  }
  /** Rings everything drawn so far with one pixel of color. */
  outline(color: number) {
    const { width, height } = this.image, { solid } = this;
    solid.set(this.pixels);
    for (let i = 0; i < solid.length; i++) {
      const x = i % width;
      if (!solid[i] && (x && solid[i - 1] || x < width - 1 && solid[i + 1] || solid[i - width] || i < width * (height - 1) && solid[i + width])) this.pixels[i] = color;
    }
  }
}

// The crest leads the swim. A silver wave travels down the long dorsal fin.
function oarfish(p: Pen, t: number, age: number) {
  const flick = Math.sin(PI * clamp(age / 1.3));
  const wave = (x: number) => sin(x * .079 + t * 2.4 + flick * 2);
  const spine = (x: number) => 29 + wave(x) * (14 + 4 * flick) * (1 - x / 170) - x * .04;
  const y = spine(136);
  // Long rays of the crown stream back independently.
  for (let j = 0; j < 4; j++) {
    const len = 19 + j * 7;
    for (let i = 0; i < len; i++) {
      const u = i / len, h = y - (9 + j * 2 + flick * 3) * (1 - (1 - u) ** 5) + 2 * u * wave(112 - i + j * 10);
      p.box(136 - i, h, 2, 2, j % 2 ? red : coral);
      if (i === len - 1) p.oval(136 - i, h, 2, 1, peach);
    }
  }
  for (let i = 0; i < 138; i++) {
    const x = i + 3, h = round(spine(x)), r = round(1 + 5 * i / 138);
    const fin = round((2 + r * .55) * (.8 + .25 * wave(x + 9)));
    const shine = Math.abs(134 - x - (age - .1) * 130) < 9;
    p.box(x, h - r - fin, 1, fin + 1, shine ? peach : i % 3 ? red : coral);
    p.box(x, h - r, 1, r * 2 + 1, hex(0x33569a));
    p.box(x, h - r + 1, 1, r + 1, shine ? ice : hex(0x75cedb));
    p.box(x, h + 1, 1, r - 1, hex(0xb4dff2));
    if (r > 2 && i % 9 < 2) p.box(x, h - 2, 1, 3, hex(0x235079));
    if (i % 5 === 0) p.box(x, h + r, 2, 1, shine ? cream : glow);
    if (shine) p.box(x, h - r, 1, r, ice);
  }
  p.oval(142, y, 9, 7, ink);
  p.oval(142, y, 9, 6, hex(0x77abda));
  p.oval(146, y + 1, 8, 4, hex(0xc1e9ea));
  p.line(151, y + 1, 4, -1, ink);
  p.oval(145, y - 2, 3, 3, peach);
  p.oval(145, y - 2, 2, 2, ink);
  p.box(146, y - 3, 1, 1, ice);
  for (let j = 0; j < 2; j++) {
    const dx = -17 - j * 7, dy = 11 + 3 * sin(t * 3 + j);
    p.line(138, y + 4, dx, dy, coral);
    p.oval(138 + dx, y + 4 + dy, 2, 1, peach);
  }
}

// The dock crab has borrowed an old brass diving helmet for a shell.
// It waves one claw at the sub, and both at a visitor who has met every animal.
function crab(p: Pen, t: number, age: number, cheer: boolean) {
  const salute = sin(PI * clamp(age / 1.7)), tick = sin(t * 3);
  const x = 27 + round(3 * tick), y = 23 - round(salute * (cheer ? 5 : 2));
  for (const dir of sides) {
    for (let i = 0; i < 3; i++) {
      const knee = x + dir * (11 + i * 3), h = 31 - i * 2;
      p.line(x + dir * 7, y + 6, knee - x - dir * 7, h - y - 6, red, 2);
      p.line(knee, h, 3 * dir, 6 + i - round(sin(6 * t + i)), coral, 2);
    }
    const lift = (dir < 0 || cheer) && age < 1.7 ? salute * (10 + 3 * sin(age * 14)) : 0;
    const claw = x + dir * 18, cy = y - lift;
    p.line(x + dir * 9, y + 5, dir * 9, -4 - lift, red, 3);
    p.oval(claw, cy, 4, 4, coral);
    p.line(claw - 4, cy, 1, -5, peach, 2);
    p.line(claw + 2, cy, 1, -3 - salute * 3, coral, 2);
  }
  p.oval(x, y + 5, 11, 6, red);
  p.oval(x, y, 12, 10, hex(0x843e32));
  p.oval(x, y - 2, 11, 10, hex(0xdf853b));
  p.box(x - 4, y - 14, 9, 3, peach);
  p.box(x - 10, y - 6, 20, 2, cream);
  p.oval(x, y - 1, 9, 8, peach);
  p.oval(x, y, 8, 7, ink);
  p.oval(x, y - 2, 7, 5, hex(0x135375));
  p.box(x - 5, y - 4, 4, 1, ice);
  for (const dir of sides) p.box(x + dir * 3 - 1, y, 2, 3, salute > .2 ? cream : glow);
}

export function sprite(canvas: HTMLCanvasElement, kind: 'oarfish' | 'crab') {
  // Batch the thousands of small strokes into one upload per sprite frame.
  const ctx = canvas.getContext('2d')!, paint = { oarfish, crab }[kind];
  const pen = new Pen(ctx.createImageData(canvas.width, canvas.height));
  let last = -1;
  return (t: number, age: number, cheer = false) => {
    const frame = Math.floor(t * BEAT);
    if (frame === last) return;
    last = frame;
    pen.pixels.fill(0);
    paint(pen, t, age, cheer);
    // The painted animals all have a dark edge.
    pen.outline(night);
    ctx.putImageData(pen.image, 0, 0);
  };
}
