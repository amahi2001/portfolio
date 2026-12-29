// A minnow that swims after the cursor and never quite reaches it. Touch screens have no cursor, so there it keeps the
// sub company. water.ts decides where it is headed.
// The head is on a loose spring. The body is a chain that follows wherever the head has been, with a wave running down
// to the tail, so it bends through every turn. It has its own small canvas, which lets it move on every frame while the
// large effects canvas idles.
import { clamp, hex } from './util.ts';
import { Pen } from './wildlife.ts';

const SIZE = 44, JOINTS = 10, GAP = 1.7;
const ink = hex(0x1d0c28), white = hex(0xffffff);
// Back, flank, belly, fins: at rest, then in the sub's light.
const COATS = [[0xd8435c, 0xff6b7a, 0xffd9c2, 0xffd08b], [0xff8f7a, 0xffc79a, 0xffffff, 0xfff2b0]].map(c => c.map(hex));
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function minnow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE, className: 'fx minnow', hidden: true });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!, pen = new Pen(ctx.createImageData(SIZE, SIZE));
  const spine = Array.from({ length: JOINTS }, () => ({ x: 0, y: 0 }));
  let vx = 0, vy = 0, heading = 0, beat = 0, gap = GAP, scale = 0, fade = 1, leap = 0, scare = 0, sx = 0, sy = 0;

  const fish = {
    x: 0, y: 0, out: false, lit: false,
    /** Swims in from the side of the screen nearest to `x`. `size` 1 is about 15 pixels long. */
    enter(x: number, y: number, width: number, size: number) {
      const left = x < width / 2;
      fish.x = left ? -20 : width + 20; fish.y = y; fish.out = true;
      vx = vy = leap = scare = 0; heading = left ? 0 : Math.PI; fade = 1; gap = GAP * size;
      for (const [i, p] of spine.entries()) { p.x = fish.x + (left ? -1 : 1) * i * gap; p.y = y; }
      canvas.hidden = false;
    },
    hide() { fish.out = false; canvas.hidden = true; },
    /** Follow the cursor up through the surface, once. */
    jump() { leap = .7; },
    /** Caught in the light: bolt sideways out of it, then come back. */
    bolt(dx: number, dy: number) {
      const d = Math.hypot(dx, dy) || 1, side = Math.random() < .5 ? 1 : -1;
      sx = -dy / d * side; sy = dx / d * side; scare = .8;
      vx += sx * 260; vy += sy * 260;
    },
    /** Positions are effect pixels on screen. `sea` is the waterline. Returns the speed through the surface when it crosses. */
    swim(dt: number, S: number, to: { x: number; y: number }, sea: number, dim: boolean) {
      scare = Math.max(0, scare - dt); leap = Math.max(0, leap - dt);
      const air = fish.y < sea, was = fish.y - sea;
      if (air) { vy += 330 * dt; leap = 0; }
      else {
        // It strays while it is startled.
        const x = to.x + sx * 60 * scare, y = to.y + sy * 60 * scare;
        vx += ((x - fish.x) * 46 - vx * 9.4) * dt;
        vy += (((leap ? sea - 46 : Math.max(sea + 9, y)) - fish.y) * 46 - vy * 9.4) * dt;
      }
      const speed = Math.hypot(vx, vy), top = Math.min(1, 460 / (speed || 1));
      vx *= top; vy *= top;
      fish.x += vx * dt; fish.y += vy * dt;
      // The nose turns toward the way it is going. A slow fish levels out.
      const aim = speed > 7 ? Math.atan2(vy, vx) : Math.cos(heading) < 0 ? Math.PI : 0;
      heading += near(aim - heading) * (1 - Math.exp(-(5 + speed * .06) * dt));
      beat += dt * (6 + Math.min(17, speed * .09));

      spine[0].x = fish.x; spine[0].y = fish.y;
      let bend = heading + Math.PI;
      for (let i = 1; i < JOINTS; i++) {
        const a = spine[i - 1], b = spine[i];
        bend += clamp(near(Math.atan2(b.y - a.y, b.x - a.x) - bend), -.45, .45);
        b.x = a.x + Math.cos(bend) * gap; b.y = a.y + Math.sin(bend) * gap;
      }
      paint(speed);
      ctx.putImageData(pen.image, 0, 0);
      if (scale !== S) { scale = S; canvas.style.width = canvas.style.height = SIZE * S + 'px'; }
      canvas.style.transform = `translate(${((fish.x - SIZE / 2) * S).toFixed(1)}px,${((fish.y - SIZE / 2) * S).toFixed(1)}px)`;
      // Words stay readable: over text it is only a shape in the water.
      const next = fade + ((dim ? .3 : 1) - fade) * Math.min(1, dt * 9);
      if (Math.abs(next - fade) > .002) canvas.style.opacity = (fade = next).toFixed(2);
      // A leap clears the surface by about its own length, however fast the chase was.
      if (!air && fish.y < sea) vy = Math.max(vy, -190);
      return fish.y < sea !== air ? Math.abs(fish.y - sea - was) / dt : 0;
    },
  };

  function paint(speed: number) {
    const { pixels } = pen, [back, flank, belly, fin] = COATS[fish.lit ? 1 : 0], size = gap / GAP, sway = (1.3 + Math.min(1.5, speed / 130)) * size;
    // Its back stays up whichever way it faces.
    const up = Math.cos(heading) < 0 ? 1 : -1;
    const dot = (x: number, y: number, c: number) => { pixels[Math.floor(y + SIZE / 2) * SIZE + Math.floor(x + SIZE / 2)] = c; };
    pixels.fill(0);
    const steps = (JOINTS - 1) * 4;
    let eye: number[] | undefined;
    // Tail first, so the head is on top in a tight turn.
    for (let s = steps; s >= 0; s--) {
      const u = s / steps, i = Math.min(JOINTS - 2, Math.floor(s / 4)), f = s / 4 - i, a = spine[i], b = spine[i + 1];
      const tx = (a.x - b.x) / gap, ty = (a.y - b.y) / gap, wave = Math.sin(beat - u * 5.2) * sway * u ** 1.4;
      const x = a.x + (b.x - a.x) * f - fish.x - ty * wave, y = a.y + (b.y - a.y) * f - fish.y + tx * wave;
      const tail = u > .76, w = size * (tail ? .7 + (u - .76) * 14 : .8 + 2.5 * Math.sin(Math.PI * Math.min(1, u / .8) ** .72));
      const crest = u > .28 && u < .52 ? 1.6 : 0;
      for (let j = -w; j <= w + crest; j += .5) {
        // A notch in the tail makes the fork.
        if (tail && Math.abs(j) < (u - .88) * 18 * size) continue;
        const k = j / w;
        dot(x - ty * j * up, y + tx * j * up, tail || k > 1 ? fin : k > .45 ? back : k < -.35 ? belly : flank);
      }
      if (!eye && u <= .16) eye = [x - ty * up, y + tx * up, tx, ty];
    }
    if (eye) { dot(eye[0], eye[1], white); dot(eye[0] + eye[2], eye[1] + eye[3], ink); }
    pen.outline(ink);
  }
  return fish;
}
export type Minnow = ReturnType<typeof minnow>;
