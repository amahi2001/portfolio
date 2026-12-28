// Draws the solid sub at any heading, on the same chunky grid as the harbor:
// rendered at twice the size, averaged down, then held to a few flat colours.
import { createStage, drawVolumeInverse, makeLight, mul3, mulVec3, rotZXY, type Mat3, type Vec3 } from './ply2d/index.ts';
import { buildSub } from './sub-model.ts';
const SQUASH = .3, LIFT = Math.sqrt(1 - SQUASH * SQUASH), RAD = Math.PI / 180;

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
    known.set(key, out = (255 << 24 | pb << 16 | pg << 8 | pr) >>> 0);
  }
  return out;
}

/** The side view is twice as wide as the sub is drawn. */
export function subRenderer(side: ArrayLike<number>, W: number, H: number) {
  const N = W / 2, model = buildSub(side, W, H), size = Math.ceil(N * 1.22 / 2) * 2, stage = createStage(size * 2, size * 2);
  const c = model.centre as unknown as Vec3, s = model.shaft as unknown as Vec3;
  const at = { squash: SQUASH, lift: LIFT, light: makeLight([-.35, -.5, .8], SQUASH), originX: size, originY: size };
  const big = stage.buf32, out = new Uint32Array(size * size);
  /** Degrees. Turn -90 faces right, 0 faces you, 90 faces left. */
  return { N, size, draw(turn: number, pitch: number, roll: number, spin: number) {
    stage.clear(0);
    const M = rotZXY(turn * RAD, pitch * RAD, roll * RAD), b = mulVec3(M, -c[0], -c[1], -c[2]);
    drawVolumeInverse(stage, model.hull, { M, bx: b[0], by: b[1], bz: b[2], partId: 1 }, at);
    const cs = Math.cos(spin * RAD), sn = Math.sin(spin * RAD), P: Mat3 = mul3(M, [cs, 0, sn, 0, 1, 0, -sn, 0, cs]);
    const hub = mulVec3(M, s[0] - c[0], s[1] - c[1], s[2] - c[2]), o = mulVec3(P, -s[0], -s[1], -s[2]);
    drawVolumeInverse(stage, model.prop, { M: P, bx: hub[0] + o[0], by: hub[1] + o[1], bz: hub[2] + o[2], partId: 2 }, at);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size * 4 + x * 2;
      let r = 0, g = 0, b = 0, n = 0;
      for (const p of [big[i], big[i + 1], big[i + size * 2], big[i + size * 2 + 1]]) if (p >>> 24) { n++; r += p & 255; g += p >> 8 & 255; b += p >> 16 & 255; }
      // Half covered is enough to count, which keeps the skids and the pipe.
      out[y * size + x] = n > 1 ? flat(Math.round(r / n), Math.round(g / n), Math.round(b / n)) : 0;
    }
    return out;
  } };
}
