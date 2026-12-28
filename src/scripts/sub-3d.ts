// Gives the sub a body: it turns as it dives, noses down with the scroll and
// spins when dragged. The drawing in the page stays as the still version.
import side from '../assets/sub-side.webp?url';
import { subRenderer } from './sub-draw.ts';
import { clamp } from './util.ts';
const ease = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const near = (d: number) => ((d + 180) % 360 + 360) % 360 - 180;

export type SolidSub = Awaited<ReturnType<typeof solidSub>>;
export async function solidSub(sub: HTMLElement) {
  const art = new Image(); art.src = side; await art.decode();
  const { width, height } = art, read = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
  read.drawImage(art, 0, 0);
  const body = subRenderer(read.getImageData(0, 0, width, height).data, width, height);
  const cv = Object.assign(document.createElement('canvas'), { width: body.size, height: body.size, className: 'solid' });
  const g = cv.getContext('2d')!, img = g.createImageData(body.size, body.size), out = new Uint32Array(img.data.buffer);

  let turn = -68, pitch = 0, roll = 0, spin = 0, drawn = '', wait = 0, off = 0, offV = 0, held = false, lastX = 0, lastT = 0, idle = 9;
  sub.addEventListener('pointerdown', e => { held = true; lastX = e.clientX; lastT = e.timeStamp; offV = 0; sub.setPointerCapture(e.pointerId); });
  sub.addEventListener('pointermove', e => {
    if (!held) return;
    const d = (e.clientX - lastX) * 1.1, dt = Math.max(8, e.timeStamp - lastT) / 1000;
    off += d; offV = clamp(d / dt, -900, 900); lastX = e.clientX; lastT = e.timeStamp; idle = 0;
  });
  const drop = () => { held = false; };
  sub.addEventListener('pointerup', drop); sub.addEventListener('pointercancel', drop);
  sub.addEventListener('dragstart', e => e.preventDefault());

  /** launch and dock run 0 to 1, root is the whole page, vel is scroll speed in art pixels. */
  const pose = (dt: number, launch: number, dock: number, root: number, vel: number) => {
    // Leaves harbor facing right, swings round past you to face the text, squares up to land.
    const heading = -68 + 116 * ease(launch) + 16 * clamp(root) + (90 - 64) * ease(dock);
    if (!held) {
      idle += dt; off += offV * dt; offV *= Math.exp(-2.2 * dt);
      if (idle > 1.4) { off = near(off); off *= Math.exp(-3 * dt); }
    }
    const before = turn; turn = heading + off;
    const landed = ease(dock * 2 - 1);
    const k = 1 - Math.exp(-6 * dt);
    pitch += (clamp(vel * -1.5, -18, 18) * (1 - landed) - pitch) * k;
    roll += (clamp((turn - before) * 1.6, -12, 12) * (1 - landed) - roll) * k;
    spin += dt * (70 + Math.min(700, Math.abs(vel) * 60)) * (1 - landed);
    // Whole steps at 20 frames a second at most, so it moves like hand-drawn frames and stays cheap.
    const q = [Math.round(turn / 4) * 4, Math.round(pitch / 4) * 4, Math.round(roll / 4) * 4, Math.round(spin / 10) * 10 % 90] as const;
    const key = q.join();
    wait -= dt;
    if (key !== drawn && wait <= 0) { drawn = key; wait = .045; cv.dataset.turn = String(q[0]); out.set(body.draw(...q)); g.putImageData(img, 0, 0); }
    return -Math.sin(turn * Math.PI / 180); // 1 faces right, -1 faces left
  };
  pose(0, 0, 0, 0, 0);
  sub.append(cv);
  sub.classList.add('is-solid');
  return { pose };
}
