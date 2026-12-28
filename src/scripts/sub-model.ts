// The sub as a solid object. Its paint comes from the side view that was
// already drawn; the shape is sculpted here. Units are a 100-wide drawing.
import { createVolume, MAT_CHROME, MAT_GLASS, MAT_MATTE, MAT_SATIN } from './ply2d/index.ts';
type C = [number, number, number];
const gold: C = [238, 166, 20], deep: C = [200, 116, 22], lit: C = [255, 204, 60], rust: C = [178, 96, 22];
const steel: C = [126, 130, 152], pale: C = [178, 182, 198], dark: C = [58, 62, 90], ink: C = [16, 20, 56];
const glass: C = [20, 186, 210], glassLit: C = [92, 226, 238], glassLow: C = [10, 140, 172], shine: C = [236, 255, 255];

export function buildSub(side: ArrayLike<number>, N: number, H: number) {
  const k = N / 100, W = Math.round(54 * k) | 1, cx = (W - 1) / 2, mid = 56 * k;
  const at = (x: number, r: number) => (r * N + x) * 4;
  const solid = (x: number, r: number) => x >= 0 && r >= 0 && x < N && r < H && side[at(x, r) + 3] > 0;
  const col = (x: number, r: number): C => [side[at(x, r)], side[at(x, r) + 1], side[at(x, r) + 2]];
  const lum = (c: C) => .3 * c[0] + .59 * c[1] + .11 * c[2];
  // The drawing's ink outline is flat, so take the paint from just inside it. The renderer inks a fresh one.
  const paint = (x: number, r: number): C => {
    const span = 8 * k + 3;
    for (let s = 0; s <= 5 * k + 2; s++) {
      const nx = Math.round(x + (60 * k - x) * s / span), nr = Math.round(r + (mid - r) * s / span);
      if (solid(nx, nr) && lum(col(nx, nr)) >= 45) return col(nx, nr);
    }
    return rust;
  };
  const vol = (l = N) => {
    const v = createVolume(W, l, H);
    const put = (x: number, r: number, d: number, c: C, m = MAT_MATTE, e = false) => { v.set(cx + d, x, H - 1 - r, c, m, e); };
    // A disc across the sub's length, and one standing upright.
    const disc = (xa: number, xb: number, r0: number, rad: number, c: C, m = MAT_SATIN, off = 0, e = false) => {
      for (let x = Math.round(xa * k); x <= xb * k; x++) for (let r = Math.floor((r0 - rad) * k); r <= (r0 + rad) * k; r++) for (let d = -Math.ceil(rad * k); d <= rad * k; d++)
        if ((r - r0 * k) ** 2 + d * d <= (rad * k) ** 2 + .5) put(x, r, d + off * k, c, m, e);
    };
    const tower = (ra: number, rb: number, x: number, rad: number, c: C) => {
      for (let r = Math.round(ra * k); r <= rb * k; r++) for (let i = -Math.ceil(rad * k); i <= rad * k; i++) for (let d = -Math.ceil(rad * k); d <= rad * k; d++)
        if (i * i + d * d <= (rad * k) ** 2 + .5) put(Math.round(x * k + i), r, d, c, MAT_SATIN);
    };
    const bar = (xa: number, xb: number, ra: number, rb: number, off: number, half: number, c: C) => {
      for (let x = Math.round(xa * k); x <= xb * k; x++) for (let r = Math.round(ra * k); r <= rb * k; r++) for (let d = -Math.round(half * k); d <= half * k; d++) put(x, r, off * k + d, c, MAT_CHROME);
    };
    return { v, put, disc, tower, bar };
  };

  const { v, put, disc, tower, bar } = vol();
  // Hull: a rounded barrel, painted from the side.
  const x0 = Math.round(20 * k);
  for (let x = x0; x < N; x++) {
    const u = Math.abs(x - 60 * k) / (x < 60 * k ? 41 * k : 40.5 * k);
    const R = 24.3 * k * Math.max(0, 1 - u ** 2.6) ** (1 / 2.3);
    for (let r = Math.floor(mid - R); r <= mid + R; r++) {
      const dz = r - mid, half = Math.round(Math.sqrt(Math.max(0, R * R - dz * dz)));
      for (let d = -half; d <= half; d++) {
        const X = x / k, Y = r / k, D = d / k, port = Math.hypot(X - 68.7, Y - 54.6);
        let c = Math.abs(dz) < R - 3 * k && X > 24 && X < 86 && solid(x, r) ? col(x, r) : paint(x, r), m = MAT_SATIN;
        if (port < 10.2) { // porthole, both flanks
          c = Math.hypot(X - 70.5, Y - 48.6) < 2.6 || Math.hypot(X - 66.6, Y - 53) < 1.1 ? shine : Y < 50 ? glassLit : Y > 60 ? glassLow : glass; m = MAT_GLASS;
        } else if (port > 17 && X > 87.5 && Y > 40.5 && Y < 57.5) { // windscreen across the nose
          const rim = X < 89.6 || Y < 42 || Y > 56 || Math.abs(D) < .8;
          c = rim ? ink : Math.abs(D + 6 - (Y - 48) * .5) < 1.6 ? shine : Y < 47 ? glassLit : Y > 53 ? glassLow : glass; if (!rim) m = MAT_GLASS;
        } else if (port > 17 && (X > 85 || (Y > 71 && lum(c) > 60 && Math.max(...c) - Math.min(...c) < 45) || (c[2] > c[0] + 40))) c = Y > 70 ? rust : Y > 63 ? deep : gold;
        put(x, r, d, c, m);
      }
    }
  }
  // Conning tower with its rivets, then the periscope.
  tower(26, 33, 60.5, 14.5, gold); tower(25, 26, 60.5, 14.5, lit); tower(23, 24.5, 60.5, 11, deep); tower(22.3, 23, 60.5, 10, lit);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; put(Math.round((60.5 + Math.cos(a) * 14.4) * k), Math.round(29.5 * k), Math.round(Math.sin(a) * 14.4 * k), dark); }
  tower(17.5, 22, 64, 4, steel); tower(8, 17.5, 64, 3.6, gold);
  disc(62, 71, 7.6, 3.7, gold); disc(71, 75, 7.6, 5.8, lit); disc(75, 81, 7.6, 5.8, steel, MAT_CHROME); disc(80.5, 82, 7.6, 3.8, glass, MAT_GLASS);
  // Air pipe, shaft housing.
  bar(41, 43, 20, 33, 0, 1.2, pale); bar(41, 50, 20, 22, 0, 1.2, pale);
  disc(17, 23, 58, 8.6, deep); disc(15.5, 17, 58, 6.5, steel, MAT_CHROME); disc(9, 15.5, 58, 3.4, gold);
  // Twin skids on struts, and a headlight on each cheek.
  for (const s of [-1, 1]) {
    bar(29, 74, 86.5, 87.4, s * 12, 1.6, pale); bar(29, 74, 87.6, 89.4, s * 12, 1.6, steel); bar(26.5, 29, 83.5, 87.5, s * 12, 1.6, steel); bar(74, 76.5, 83.5, 87.5, s * 12, 1.6, steel);
    bar(36, 39.5, 74, 87, s * 12, 1.6, steel); bar(65.5, 69, 74, 87, s * 12, 1.6, steel); bar(35, 41, 73, 76.5, s * 12, 2.2, dark); bar(64.5, 70.5, 73, 76.5, s * 12, 2.2, dark);
    disc(80, 90, 72.5, 4.9, steel, MAT_CHROME, s * 9.5); disc(89, 91.5, 72.5, 3.6, [255, 222, 120], MAT_GLASS, s * 9.5, true); disc(91, 91.6, 72.9, 1.6, [255, 250, 214], MAT_GLASS, s * 9.5, true);
  }

  // Propeller, a separate part so it can turn: a hub and four leaning blades.
  const p = vol(Math.ceil(15 * k));
  p.disc(2, 9, 58, 2.6, steel, MAT_CHROME);
  for (let q = 0; q < 4; q++) {
    const c = Math.cos(q * Math.PI / 2), s = Math.sin(q * Math.PI / 2);
    for (let rad = 3; rad <= 23; rad += .5) {
      const w = 4.6 * Math.sin(Math.min(1, (rad + 1) / 17) * Math.PI / 2) * (rad > 18 ? Math.sqrt(Math.max(0, 1 - ((rad - 18) / 5.4) ** 2)) : 1);
      for (let t = -w; t <= w; t += .5) for (const th of [0, .6])
        p.put(Math.round((7 + t * .55 + th) * k), Math.round((58 + c * rad + s * t) * k), Math.round((s * rad - c * t) * k), t < -w * .35 ? pale : steel, MAT_CHROME);
    }
  }
  const z = H - 1 - 58 * k;
  return { hull: v.build({ normals: true }), prop: p.v.build({ normals: true }), centre: [cx, (N - 1) / 2, (H - 1) / 2] as const, shaft: [cx, 7 * k, z] as const };
}
