// Draws the solid sub at any heading, on the same chunky grid as the harbor:
// rendered at twice the size, averaged down, then held to a few flat colours.
import type { buildSub } from './sub-model.ts';
import { createStage, drawVolume, LIFT, mul3, mulVec3, rotZXY, SQUASH } from './voxel.ts';
const RAD = Math.PI / 180;

// Hull, glass and steel, light to dark. The hull shares its oranges with the ferry.
const PALETTE = [
  0xffe680, 0xfcc534, 0xe9a01f, 0xc2741d, 0x8c4c20, 0x55302c,
  0xe8f8f4, 0x9adfe6, 0x35b4c8, 0x1a7f9c, 0x1c4a66,
  0xc3c9d6, 0x8b90a8, 0x5a5f7e, 0x343a5c,
].map(c => [c >> 16, c >> 8 & 255, c & 255]);
const known = new Map<number, number>();
/** The nearest palette colour, packed the way a canvas stores it. */
function flat(r: number, g: number, b: number) {
  const key = r << 16 | g << 8 | b;
  let out = known.get(key);
  if (out === undefined) {
    const far = (p: number[]) => 2 * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + 3 * (p[2] - b) ** 2;
    const [pr, pg, pb] = PALETTE.reduce((a, p) => far(p) < far(a) ? p : a);
    // Every new pose mixes new shades, so without a limit this would grow for the whole visit.
    if (known.size >= 8192) known.clear();
    known.set(key, out = (255 << 24 | pb << 16 | pg << 8 | pr) >>> 0);
  }
  return out;
}

/** The side view is twice as wide as the sub is drawn. */
export function subRenderer({ hull, prop, centre: c, shaft: s, lamp: l }: ReturnType<typeof buildSub>) {
  const size = Math.ceil(hull.size[1] / 2 * 1.22 / 2) * 2, big = size * 2;
  const still = createStage(big), stage = createStage(big), out = new Uint32Array(size * size);
  let M = rotZXY(0, 0, 0), posed = '';
  // Where the periscope's lens is, in drawn pixels.
  const lens = { x: 0, y: 0 };
  /** Degrees. Turn -90 faces right, 0 faces you, 90 faces left. `lamp` lights the lens. */
  return { size, lens, draw(turn: number, pitch: number, roll: number, spin: number, lamp = false) {
    // At rest only the propeller moves, so the hull is drawn again only when it turns.
    const pose = [turn, pitch, roll].join();
    if (pose !== posed) {
      posed = pose; M = rotZXY(turn * RAD, pitch * RAD, roll * RAD);
      still.color.fill(0); still.depth.fill(-1e9);
      drawVolume(still, hull, M, mulVec3(M, -c[0], -c[1], -c[2]));
      const at = mulVec3(M, l[0] - c[0], l[1] - c[1], l[2] - c[2]);
      lens.x = (big / 2 + at[0]) / 2; lens.y = (big / 2 + at[1] * SQUASH - at[2] * LIFT) / 2;
    }
    stage.color.set(still.color); stage.depth.set(still.depth);
    const cs = Math.cos(spin * RAD), sn = Math.sin(spin * RAD), P = mul3(M, [cs, 0, sn, 0, 1, 0, -sn, 0, cs]);
    const hub = mulVec3(M, s[0] - c[0], s[1] - c[1], s[2] - c[2]), o = mulVec3(P, -s[0], -s[1], -s[2]);
    drawVolume(stage, prop, P, [hub[0] + o[0], hub[1] + o[1], hub[2] + o[2]]);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size * 4 + x * 2;
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < 4; j++) {
        const p = stage.color[i + (j & 1) + (j >> 1) * big];
        if (p) { n++; r += p & 255; g += p >> 8 & 255; b += p >> 16 & 255; }
      }
      // Half covered is enough to count, which keeps the skids and the pipe.
      out[y * size + x] = n > 1 ? flat(Math.round(r / n), Math.round(g / n), Math.round(b / n)) : 0;
    }
    // Only glass lights up, so the lamp goes dark when it points away.
    if (lamp) for (let y = Math.max(0, Math.floor(lens.y - 3)); y < lens.y + 3; y++) for (let x = Math.max(0, Math.floor(lens.x - 3)); x < lens.x + 3 && x < size; x++) {
      const p = out[y * size + x];
      if (p && (p >> 16 & 255) > (p & 255) + 40) out[y * size + x] = 0xffd2f8ff;
    }
    return out;
  } };
}
