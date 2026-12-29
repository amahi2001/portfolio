// The moving parts are drawn on a small integer grid, including the curves.
// A frame depends only on the dive clock and the time since a sonar hit.
import { clamp, hex } from './util.ts';

const { sin, cos, round, PI } = Math;
const ink = hex(0x081932), cream = hex(0xfff2c0), ice = hex(0xcafff6), glow = hex(0x57f2fb);
const red = hex(0xbd3555), coral = hex(0xff724e), peach = hex(0xffb063);
const sides = [-1, 1];

class Pen {
  readonly pixels: Uint32Array;
  constructor(readonly image: ImageData) { this.pixels = new Uint32Array(image.data.buffer); }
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
    const { width, height } = this.image, solid = this.pixels.slice();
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

// A three-quarter view. The web contracts first and the tips of the arms follow.
// Shaded like the painted animals: a dark outline, broad flat patches of a few deep
// colors, and the palest one kept for the light on the brow.
const night = hex(0x1d0c28), shade = hex(0x3b1739), plum = hex(0x5f2348), rust = hex(0x85324c), rose = hex(0xa94852), apricot = hex(0xcb6a58);
const SKIN = [shade, plum, rust, rose, apricot];
function dumbo(p: Pen, t: number, age: number) {
  const rush = sin(PI * clamp(age / 1.6)) ** 2, beat = sin(t * 3 + rush * 4);
  const y = round(46 + 2 * cos(t * 1.8) - 10 * rush);
  // Soft fins taper where they join the mantle.
  function fin(x: number, dir: number, len: number) {
    for (let i = 0; i < len; i++) {
      const u = i / len, h = y - 7 - (14 + 12 * beat) * u - 5 * sin(u * PI);
      const w = round(2 + 10 * sin(PI * u) ** .65);
      p.box(x + dir * i, h - w, 1, w * 2, plum);
      p.box(x + dir * i, h - w, 1, w * (1.25 - u * .5), rust);
      p.box(x + dir * i, h - w, 1, w * .45, rose);
    }
  }
  fin(62, -1, 28);
  // Each arm has a separate length, curl and phase. Two pairs trail behind the hood.
  const tips = [[-45, 28], [-31, 49], [44, 27], [37, 48], [-54, 36], [-18, 61], [9, 63], [50, 36]];
  for (let j = 0; j < tips.length; j++) {
    const [dx, dy] = tips[j], back = j < 4, phase = t * 2.1 + j * 2.3;
    for (let i = 0; i <= 48; i++) {
      const u = i / 48, curl = u ** 3, a = u * 7 + sin(phase) * .9;
      const x = 59 + dx * (.26 + .74 * u - .19 * rush) + 10 * curl * sin(a) + 4 * u * sin(phase - u * 4);
      const h = y + 11 + u * (dy - 11 + rush * 11) - curl * 7 * cos(a);
      const r = round(1 + 9 * (1 - u) ** 1.5);
      p.oval(x, h, r + 1, r, shade);
      p.oval(x, h - 1, r, r, back ? plum : rust);
      if (!back && r > 2) p.box(x - r * .5, h - r, r, 2, rose);
    }
  }
  // Broad pleats fan from the head to a scalloped edge.
  for (let j = 0; j < 37; j++) {
    const half = round(18 + j * (.73 - rush * .35));
    for (let x = -half; x <= half; x++) {
      const u = x / half, fold = cos(u * 11 + sin(t) * .55);
      const edge = 35 - 11 * u * u + 3 * fold + 2 * sin(t * 3 + u * 5);
      if (j > edge) continue;
      const lit = fold * .7 - u * .6 - j / 50;
      p.box(59 + x, y + 9 + j, 1, 1, lit > .45 ? rose : lit > -.35 ? rust : lit > -1 ? plum : shade);
    }
  }
  // Mantle in flat bands with a few large blotches fixed to the skin.
  for (let j = -33; j <= 19; j++) {
    const v = (j + 7) / 26, w = round((26 - v * 3) * Math.sqrt(1 - v * v));
    for (let i = -w; i <= w; i++) {
      const u = i / 29, z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      const blotch = sin(i * .42 + 1.3) * sin(j * .37 + i * .13) > .72 ? .8 : 0;
      p.box(64 - j * .35 + i, y + j, 1, 1, SKIN[clamp(round(.7 + 1.9 * z - u * 1.5 - v * 1.7 - blotch), 0, 4)]);
    }
  }
  fin(80, 1, 37);
  // A hooded eye, small and dark like the whale's, with one glint.
  p.oval(47, y + 3, 7, 5, plum);
  p.oval(46, y + 3, 5, 4, night);
  p.oval(45, y + 3, 4, 2, hex(0xc98a4e));
  p.oval(45, y + 3, 2, 2, night);
  p.box(44, y + 2, 1, 1, cream);
  p.line(40, y - 1, 7, -2, rose, 2);
  p.line(47, y - 3, 6, 2, rose, 2);
  p.outline(night);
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

export function sprite(canvas: HTMLCanvasElement, kind: 'oarfish' | 'dumbo' | 'crab') {
  // Batch the thousands of small strokes into one upload per sprite frame.
  const ctx = canvas.getContext('2d')!, paint = { oarfish, dumbo, crab }[kind];
  const pen = new Pen(ctx.createImageData(canvas.width, canvas.height));
  let last = -1;
  return (t: number, age: number, cheer = false) => {
    const frame = Math.floor(t * 16);
    if (frame === last) return;
    last = frame;
    pen.pixels.fill(0);
    paint(pen, t, age, cheer);
    ctx.putImageData(pen.image, 0, 0);
  };
}
