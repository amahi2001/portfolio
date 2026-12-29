// Brings a painted animal to life without redrawing it. Each limb is a line from its joint to its tip.
// Pixels near the line shift by whole art pixels, more toward the tip, so the painting bends but never blurs.
import { clamp } from './util.ts';

const { sin, round, PI, SQRT2 } = Math;
/** Frames a second for every animal, painted or drawn, so they move as one cast. */
export const BEAT = 10;
/** Room around the painting for a limb to swing into, in art pixels. */
const PAD = 8;
/** Preparing an animal takes 5 to 20 ms, longer than a frame. This is how many ms of it each frame takes on. */
const SLICE = 1.5;

/** Joint x and y, tip x and y, and how far the limb reaches either side of that line. */
type Limb = [number, number, number, number, number];
/** How far the tip swings across the limb, and stretches along it, in art pixels. */
type Move = [swing: number, stretch: number];
/** `solid` outlines a part that no limb may bend, such as a shell. */
interface Rig { limbs: Limb[]; solid?: [x: number, y: number][]; pose(t: number, hit: number, age: number): Move[]; lift?(t: number, hit: number): number }

// A quick stroke and a long glide, from 0 to 1 and back.
const stroke = (phase: number) => (.5 + .5 * sin(phase + .6 * sin(phase))) ** 1.5;

export const RIGS = {
  // The front flippers row together and the hind one steers. A ping makes the head duck into the shell.
  turtle: {
    limbs: [[52, 47, 82, 80, 14], [41, 26, 60, 2, 12], [126, 46, 158, 62, 10], [42, 38, 2, 30, 14]],
    solid: [[40, 26], [46, 20], [54, 17], [66, 12], [79, 10], [95, 10], [107, 13], [119, 20], [131, 29], [139, 35], [135, 42], [131, 45], [121, 50], [109, 57], [95, 61], [73, 61], [68, 52], [61, 49], [55, 43], [49, 36], [44, 31]],
    pose(t, hit) {
      const row = stroke(t * 1.7);
      return [[11 * row - 5, -4 * row], [7 - 12 * row, 0], [4 * sin(t * 1.7 - 1.2), 0], [2 * sin(t * .85), -10 * hit]];
    },
  },
  // One slow beat runs from the head to the flukes. A ping makes the tail kick.
  whale: {
    limbs: [[84, 56, 128, 8, 24], [62, 72, 102, 120, 14], [42, 58, 6, 44, 10], [52, 72, 0, 94, 24]],
    pose(t, hit, age) {
      const beat = t * 1.6, kick = hit * sin(age * 9) * 5;
      return [[9 * sin(beat) + kick, 4 * sin(beat + .8) - 3 + kick * .4], [10 * sin(beat - 1.4), 0], [-7 * sin(beat - 1.4), 0], [3.5 * sin(beat + 2.4), 0]];
    },
  },
  // Fins flutter while the body hangs still. A ping makes the jaw drop and the lure bounce.
  angler: {
    limbs: [[26, 44, 0, 43, 26], [52, 24, 58, 2, 20], [66, 52, 40, 54, 11], [58, 68, 50, 80, 8], [92, 14, 122, 14, 12], [76, 60, 114, 65, 11]],
    pose(t, hit, age) {
      return [[3 * sin(t * 2.6), -4 + 4 * sin(t * 2.6 + 1)], [3 * sin(t * 1.9), 0], [4 * sin(t * 3.4), 0], [2 * sin(t * 3.4 + 1), 0],
        [2.5 * sin(t * 1.5) + hit * 4 * sin(age * 8), 0], [.8 + .8 * sin(t * .9) + 3 * hit, 0]];
    },
  },
  // The ears row and the skirt closes a beat later, arm by arm. A ping makes it close hard and hop.
  octopus: {
    limbs: [[33, 17, 20, 3, 9], [60, 21, 80, 5, 13], [46, 44, 3, 70, 12], [46, 44, 22, 84, 11], [48, 44, 56, 90, 13], [52, 44, 88, 76, 13], [54, 42, 108, 60, 11]],
    pose(t, hit) {
      const ear = 4 * sin(t * 1.8), arm = (i: number): Move => {
        const shut = Math.max(stroke(t * 1.8 - .9 - i * .25), hit);
        return [(i < 2 ? -1 : i > 2 ? 1 : 0) * (4 * shut - 1), -4 * shut];
      };
      return [[ear + 1, 0], [-ear - 1, 0], arm(0), arm(1), arm(2), arm(3), arm(4)];
    },
    lift: (t, hit) => round(1.5 * sin(t * 1.8 - 1.6) + 5 * hit),
  },
} satisfies Record<string, Rig>;

export interface Puppet {
  /** Prepares the animal a little at a time, then draws it. False until there is something to show. */
  paint(t: number, age: number): boolean;
  /** Where a limb's tip is, in art pixels from where it was painted. */
  tip(limb: number): { x: number; y: number };
}

/** Draws `art` into `canvas`, which is the painting plus PAD on every side. Nothing shows until the art has loaded. */
export function puppet(canvas: HTMLCanvasElement, art: HTMLImageElement, name: keyof typeof RIGS): Puppet {
  const rig: Rig = RIGS[name], ways = rig.limbs.map(([x, y, tx, ty]) => {
    const length = Math.hypot(tx - x, ty - y);
    return { length, ax: (tx - x) / length, ay: (ty - y) / length };
  });
  const tips = rig.limbs.map(() => ({ x: 0, y: 0 }));
  let last = -1, job: Iterator<void> | undefined, decoded = false, ready = false, ctx: CanvasRenderingContext2D, image: ImageData, out: Uint32Array, source: Uint32Array, w = 0, h = 0;
  let solid = new Uint8Array();
  // The pixels that limbs move, and each limb's pull on them, worked out once.
  let moving = new Int32Array(), pulls = new Float32Array();
  function* build() {
    w = canvas.width = art.naturalWidth + PAD * 2; h = canvas.height = art.naturalHeight + PAD * 2;
    ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(art, PAD, PAD);
    source = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
    image = ctx.createImageData(w, h);
    out = new Uint32Array(image.data.buffer);
    out.set(source);
    solid = new Uint8Array(source.length);
    yield;
    for (let j = 0; rig.solid && j < w * h; j++) {
      if (j % w === 0) yield;
      const x = j % w - PAD, y = Math.floor(j / w) - PAD;
      rig.solid.forEach(([ax, ay], i, points) => {
        const [bx, by] = points.at(i - 1)!;
        if (ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay)) solid[j] ^= 1;
      });
    }
    const count = rig.limbs.length, pull = new Float32Array(count), near: number[] = [], shares: number[] = [];
    for (let j = 0; j < w * h; j++) {
      if (j % w === 0) yield;
      if (solid[j]) continue;
      const px = j % w - PAD, py = Math.floor(j / w) - PAD;
      let sum = 0, most = 0;
      for (let i = 0; i < count; i++) {
        const [x, y, , , reach] = rig.limbs[i], { ax, ay, length } = ways[i], dx = px - x, dy = py - y;
        const along = clamp((dx * ax + dy * ay) / length, 0, 1.2), across = Math.abs(dy * ax - dx * ay);
        const side = clamp((reach * SQRT2 - across) / (reach * (SQRT2 - 1)));
        // Most pixels are out of reach, and powers are slow.
        pull[i] = along && side ? along ** 1.6 * side * side * (3 - 2 * side) : 0;
        sum += pull[i];
        most = Math.max(most, pull[i]);
      }
      // Where limbs overlap they share the pixel, so two swings never add up to a tear.
      const share = Math.max(1, sum);
      if (most / share <= .02) continue;
      near.push(j);
      for (let i = 0; i < count; i++) shares.push(pull[i] / share);
    }
    moving = Int32Array.from(near);
    pulls = Float32Array.from(shares);
  }
  function prepare() {
    if (!art.complete || !art.naturalWidth) return;
    if (!job) {
      job = build();
      // Drawing an image that is not decoded yet would decode it on this thread.
      art.decode().catch(() => {}).then(() => { decoded = true; });
    }
    for (const end = performance.now() + SLICE; decoded && !ready && performance.now() < end;) ready = !!job.next().done;
  }
  return {
    tip: limb => tips[limb],
    paint(t, age) {
      if (!ready) prepare();
      const frame = Math.floor(t * BEAT);
      if (!ready || frame === last) return ready;
      last = frame;
      // An animal that was never pinged has an endless age.
      age = Math.min(age, 1.4);
      const hit = sin(PI * clamp(age / 1.4)), lift = rig.lift?.(t, hit) ?? 0;
      rig.pose(t, hit, age).forEach(([swing, stretch], i) => {
        const { ax, ay } = ways[i];
        tips[i].x = ax * stretch - ay * swing;
        tips[i].y = ay * stretch + ax * swing;
      });
      for (let n = 0, k = 0; n < moving.length; n++) {
        const j = moving[n];
        let dx = 0, dy = 0;
        for (let i = 0; i < tips.length; i++, k++) { dx += tips[i].x * pulls[k]; dy += tips[i].y * pulls[k]; }
        // Adding a large whole number first makes the quick truncation round.
        const x = j % w - ((dx + 99.5 | 0) - 99), y = (j / w | 0) - ((dy + 99.5 | 0) - 99);
        const from = y * w + x;
        // A limb beside a solid part must not smear a copy of it.
        out[j] = x >= 0 && y >= 0 && x < w && y < h ? source[solid[from] ? j : from] : 0;
      }
      if (rig.lift) ctx.clearRect(0, 0, w, h);
      ctx.putImageData(image, 0, -lift);
      return true;
    },
  };
}

/** Lays a puppet over the still painting of an animal, which stays for readers without motion. */
export function animate(animal: HTMLElement, name: keyof typeof RIGS): Puppet {
  const art = animal.querySelector('img')!, canvas = document.createElement('canvas');
  // Measure from the attributes: the painting itself loads late.
  const [w, h] = ['width', 'height'].map(side => Number(art.getAttribute(side)));
  canvas.className = 'puppet';
  Object.assign(canvas.style, { left: -PAD / w * 100 + '%', top: -PAD / h * 100 + '%', width: (1 + PAD * 2 / w) * 100 + '%' });
  const body = puppet(canvas, art, name);
  return {
    tip: body.tip,
    paint(t, age) {
      const shown = body.paint(t, age);
      if (shown && !canvas.isConnected) { animal.append(canvas); animal.classList.add('is-live'); }
      return shown;
    },
  };
}
