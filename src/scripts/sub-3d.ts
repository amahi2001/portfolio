// Gives the sub a body: it turns as it dives, noses down with the scroll and
// spins when dragged. It watches the fish that follows the cursor. The drawing in the page stays as the still version.
import side from '../assets/sub-side.webp?url';
import { subRenderer } from './sub-draw.ts';
import type { buildSub } from './sub-model.ts';
import { clamp } from './util.ts';
const ease = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const near = (d: number) => ((d + 180) % 360 + 360) % 360 - 180;

export type SolidSub = Awaited<ReturnType<typeof solidSub>>;
export async function solidSub(sub: HTMLElement) {
  const art = new Image(); art.src = side; await art.decode();
  // The first image drawn on a readable canvas costs several ms. Paying it here, while the page is idle, spares the
  // painted animals from paying it mid-scroll.
  const { width, height } = art, read = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!;
  read.drawImage(art, 0, 0);
  // Building the hull scans half a million cells. Keep it off the scrolling thread.
  const worker = new Worker(new URL('./sub-worker.ts', import.meta.url), { type: 'module' });
  const model = await new Promise<ReturnType<typeof buildSub>>((resolve, reject) => {
    worker.onmessage = e => resolve(e.data);
    worker.onerror = worker.onmessageerror = reject;
    const pixels = read.getImageData(0, 0, width, height);
    worker.postMessage(pixels, [pixels.data.buffer]);
  }).finally(() => worker.terminate());
  const body = subRenderer(model);
  const cv = Object.assign(document.createElement('canvas'), { width: body.size, height: body.size, className: 'solid' });
  const g = cv.getContext('2d')!, img = g.createImageData(body.size, body.size), out = new Uint32Array(img.data.buffer);

  let turn = -68, pitch = 0, roll = 0, spin = 0, drawn = '', wait = 0, off = 0, offV = 0, held = false, idle = 9, glance = 0, tilt = 0;
  const drag = (dx: number, ms: number) => {
    const d = dx * 1.1;
    held = true; off += d; offV = clamp(d * 1000 / Math.max(8, ms), -900, 900); idle = 0;
  };

  /** launch and dock run 0 to 1, root is the whole page, vel is scroll speed in art pixels.
   *  `look` is where the fish is, in hull lengths right of and below the sub. `lamp` lights the periscope. */
  const pose = (dt: number, launch: number, dock: number, root: number, vel: number, look?: { x: number; y: number }, lamp = false) => {
    // Leaves harbor facing right, swings round past you to face the text, squares up to land.
    const heading = -68 + 116 * ease(launch) + 16 * clamp(root) + (90 - 64) * ease(dock);
    if (!held) {
      idle += dt; off += offV * dt; offV *= Math.exp(-2.2 * dt);
      if (idle > 1.4) { off = near(off); off *= Math.exp(-3 * dt); }
    }
    // The fish counts as one hull length in front of the page, so the sub faces you when it is on the hull.
    // The sub looks away again to land, and holds its gaze during a spin.
    if (!held) {
      const slow = 1 - Math.exp(-5 * dt);
      glance += ((look ? -Math.atan(look.x) * 180 / Math.PI - heading : 0) - glance) * slow;
      tilt += ((look ? clamp(-Math.atan2(look.y, Math.hypot(look.x, 1)) * 180 / Math.PI, -32, 32) : 0) - tilt) * slow;
    }
    const before = turn; turn = heading + glance * (1 - ease(dock)) + off;
    const landed = ease(dock * 2 - 1);
    const k = 1 - Math.exp(-6 * dt);
    pitch += (clamp(vel * -1.5 + tilt, -32, 32) * (1 - landed) - pitch) * k;
    roll += (clamp((turn - before) * 1.6, -12, 12) * (1 - landed) - roll) * k;
    spin += dt * (70 + Math.min(700, Math.abs(vel) * 60)) * (1 - landed);
    // Whole steps at 20 frames a second at most, so it moves like hand-drawn frames and stays cheap.
    const q = [Math.round(turn / 4) * 4, Math.round(pitch / 4) * 4, Math.round(roll / 4) * 4, Math.round(spin / 10) * 10 % 90] as const;
    const key = q.join() + lamp;
    wait -= dt;
    if (key !== drawn && wait <= 0) {
      drawn = key; wait = .045;
      const headingStep = String(q[0]);
      if (cv.dataset.turn !== headingStep) cv.dataset.turn = headingStep;
      out.set(body.draw(...q, lamp)); g.putImageData(img, 0, 0);
    }
    return -Math.sin(turn * Math.PI / 180); // 1 faces right, -1 faces left
  };
  pose(0, 0, 0, 0, 0);
  sub.append(cv);
  sub.classList.add('is-solid');
  // The lens as a share of the hull's width from its centre. The canvas is a quarter wider than the hull.
  const lens = () => ({ x: (body.lens.x / body.size - .5) * 1.25, y: (body.lens.y / body.size - .5) * 1.25 });
  return { pose, lens, drag, drop: () => { held = false; } };
}
