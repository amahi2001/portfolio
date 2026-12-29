// Draws solids made of voxels into a small pixel buffer, with one light and hard-edged shading.
// Cut down from ply2d (MIT, Copyright (c) Daniel White; see /assets/licenses),
// github.com/danielwh2/ply2d at ff25a42, to the one camera and the materials the sub needs.
export type Vec3 = [number, number, number];
export type Mat3 = [number, number, number, number, number, number, number, number, number];
/** A lamp ignores the light. */
export const SATIN = 1, CHROME = 2, GLASS = 3, LAMP = 4;

export const SQUASH = .3, LIFT = Math.sqrt(1 - SQUASH * SQUASH);
const unit = (v: Vec3): Vec3 => { const n = Math.hypot(...v); return [v[0] / n, v[1] / n, v[2] / n]; };
const LIGHT = unit([-.35, -.5, .8]), HALF = unit([LIGHT[0], LIGHT[1] + LIFT, LIGHT[2] + SQUASH]);

export const mul3 = (a: Mat3, b: Mat3) => [0, 3, 6].flatMap(r => [0, 1, 2].map(c => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6])) as Mat3;
export const mulVec3 = (m: Mat3, x: number, y: number, z: number) => [0, 3, 6].map(r => m[r] * x + m[r + 1] * y + m[r + 2] * z) as Vec3;
export function rotZXY(turn: number, pitch: number, roll: number): Mat3 {
  const ct = Math.cos(turn), st = Math.sin(turn), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  return [
    ct * cr - st * sp * sr, -st * cp, ct * sr + st * sp * cr,
    st * cr + ct * sp * sr, ct * cp, st * sr - ct * sp * cr,
    -cp * sr, sp, cp * cr,
  ];
}

/** Cells share a table of colours, materials and normals. Index zero is empty. */
export interface Volume { size: Vec3; stride: Vec3; origin: number; cells: Uint16Array; paint: Uint32Array; normal: Int8Array; bounds: Int16Array[] }
// The two axes that span a slice across x, y or z.
const ACROSS = [[1, 2], [0, 2], [0, 1]] as const;

export function createVolume(w: number, l: number, h: number) {
  const size: Vec3 = [w, l, h], stride: Vec3 = [1, w + 2, (w + 2) * (l + 2)], origin = stride[0] + stride[1] + stride[2], n = stride[2] * (h + 2);
  // A border of empty cells spares every neighbour lookup a bounds check.
  const color = new Uint32Array(n);
  return {
    set(x: number, y: number, z: number, [r, g, b]: Vec3, m: number) {
      x = Math.round(x); y = Math.round(y); z = Math.round(z);
      if (x < 0 || x >= w || y < 0 || y >= l || z < 0 || z >= h) return;
      const i = origin + x + y * stride[1] + z * stride[2];
      color[i] = (m + 1) << 24 | b << 16 | g << 8 | r;
    },
    /** Points every voxel's normal at the empty space around it and notes how far each slice reaches. */
    build(): Volume {
      const cells = new Uint16Array(n), entries = new Map<number, number>();
      const paint = [0], normal = [0, 0, 0], near: number[] = [], tug: number[] = [];
      const pull = (d: number, a: number, b: number) => -d * ((a ? 1 : 2) * (b ? 1 : 2) * .125 + (a || b ? 0 : .75));
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1])
        if (x || y || z) { near.push(x + y * stride[1] + z * stride[2]); tug.push(pull(x, y, z), pull(y, x, z), pull(z, x, y)); }
      const bounds = ACROSS.map(([u, v], s) => Int16Array.from({ length: size[s] * 4 }, (_, i) => i % 2 ? -1 : size[i % 4 ? v : u]));
      const at: Vec3 = [0, 0, 0];
      for (at[2] = 0; at[2] < h; at[2]++) for (at[1] = 0; at[1] < l; at[1]++) for (at[0] = 0; at[0] < w; at[0]++) {
        const i = origin + at[0] + at[1] * stride[1] + at[2] * stride[2];
        if (!color[i]) continue;
        for (let s = 0; s < 3; s++) {
          const b = bounds[s], o = at[s] * 4, u = at[ACROSS[s][0]], v = at[ACROSS[s][1]];
          if (u < b[o]) b[o] = u;
          if (u > b[o + 1]) b[o + 1] = u;
          if (v < b[o + 2]) b[o + 2] = v;
          if (v > b[o + 3]) b[o + 3] = v;
        }
        let nx = 0, ny = 0, nz = 0;
        for (let k = 0; k < 26; k++) if (color[i + near[k]]) { nx += tug[k * 3]; ny += tug[k * 3 + 1]; nz += tug[k * 3 + 2]; }
        let len = Math.hypot(nx, ny, nz);
        if (len < 1e-4) {
          // Buried, or a sheet one voxel thick, which is lit from above.
          const open = (d: number) => !color[i - d] && !color[i + d], z = open(stride[2]);
          nx = !z && open(1) ? 1 : 0; ny = !z && !nx && open(stride[1]) ? 1 : 0; nz = 1; len = Math.hypot(nx, ny, nz);
        }
        const x = Math.round(nx / len * 127), y = Math.round(ny / len * 127), z = Math.round(nz / len * 127);
        // 27 bits of paint and 24 bits of normal fit exactly in a JS number.
        const key = color[i] * 0x1000000 + ((x & 255) << 16 | (y & 255) << 8 | z & 255);
        let id = entries.get(key);
        if (id === undefined) {
          id = paint.length;
          if (id > 65535) throw new RangeError('Voxel palette exceeds 16 bits');
          entries.set(key, id);
          paint.push(color[i]); normal.push(x, y, z);
        }
        cells[i] = id;
      }
      return { size, stride, origin, cells, paint: new Uint32Array(paint), normal: new Int8Array(normal), bounds };
    },
  };
}

/** A square buffer. Its centre is the origin of the scene. */
export const createStage = (size: number) => ({ size, color: new Uint32Array(size * size), depth: new Float32Array(size * size) });
export type Stage = ReturnType<typeof createStage>;

/** Draws the volume turned by M and moved by b, slice by slice along the axis that faces the camera most. */
export function drawVolume({ size, color: out, depth: zs }: Stage, vol: Volume, M: Mat3, b: Vec3) {
  const down = (i: number) => M[3 + i] * SQUASH - M[6 + i] * LIFT, into = (i: number) => M[3 + i] * LIFT + M[6 + i] * SQUASH;
  const area = ACROSS.map(([u, v]) => Math.abs(M[u] * down(v) - M[v] * down(u)));
  const S = area[2] >= area[0] && area[2] >= area[1] ? 2 : area[1] >= area[0] ? 1 : 0, [U, V] = ACROSS[S];
  const A = M[U], B = M[V], C = down(U), D = down(V), det = A * D - B * C;
  // How far one pixel right or down moves across the slice, and into the scene.
  const ux = D / det, uy = -B / det, vx = -C / det, vy = A / det;
  const dx = into(U) * ux + into(V) * vx, dy = into(U) * uy + into(V) * vy;
  const uxFp = Math.round(ux * 65536), vxFp = Math.round(vx * 65536);
  const padX = .5 * (Math.abs(A) + Math.abs(B)), padY = .5 * (Math.abs(C) + Math.abs(D));
  // The light, turned into the volume's own axes instead of turning every normal.
  const [lx, ly, lz, hx, hy, hz] = [LIGHT, HALF].flatMap(d => [0, 1, 2].map(i => (M[i] * d[0] + M[3 + i] * d[1] + M[6 + i] * d[2]) / 127));
  const step = Math.abs(M[S]) > .3 || Math.abs(down(S)) > .94 ? .5 : 1, last = Math.floor((vol.size[S] - .01) / step);
  const { cells, paint, normal } = vol, bounds = vol.bounds[S], su = vol.stride[U], sv = vol.stride[V];
  for (let k = 0; k <= last; k++) {
    // Nearest slice first, so hidden voxels fail the depth test before any shading.
    const f = (into(S) >= 0 ? last - k : k) * step, s = Math.floor(f), u0 = bounds[s * 4], u1 = bounds[s * 4 + 1], v0 = bounds[s * 4 + 2], v1 = bounds[s * 4 + 3];
    if (u1 < u0) continue;
    const base = vol.origin + s * vol.stride[S], y3 = b[1] + M[3 + S] * f, z3 = b[2] + M[6 + S] * f;
    const sx = size / 2 + b[0] + M[S] * f, sy = size / 2 + y3 * SQUASH - z3 * LIFT, sd = y3 * LIFT + z3 * SQUASH - (f > s ? .25 : 0);
    const xs = [A * u0 + B * v0, A * u1 + B * v0, A * u0 + B * v1, A * u1 + B * v1], ys = [C * u0 + D * v0, C * u1 + D * v0, C * u0 + D * v1, C * u1 + D * v1];
    const minX = Math.max(1, Math.floor(sx + Math.min(...xs) - padX)), maxX = Math.min(size - 2, Math.ceil(sx + Math.max(...xs) + padX));
    const minY = Math.max(1, Math.floor(sy + Math.min(...ys) - padY)), maxY = Math.min(size - 2, Math.ceil(sy + Math.max(...ys) + padY));
    const uMin = u0 * 65536, uMax = (u1 + 1) * 65536 - 1, vMin = v0 * 65536, vMax = (v1 + 1) * 65536 - 1;
    const inside = (u: number, v: number) => u >= uMin && u <= uMax && v >= vMin && v <= vMax;
    for (let y = minY; y <= maxY; y++) {
      const u = ux * (minX - sx) + uy * (y - sy), v = vx * (minX - sx) + vy * (y - sy);
      // Clip the row to the slice first, then settle the last pixel in fixed point.
      const ua = (u0 - .5 - u) / ux, ub = (u1 + .5 - u) / ux, va = (v0 - .5 - v) / vx, vb = (v1 + .5 - v) / vx;
      let from = Math.max(0, Math.ceil(Math.max(Math.min(ua, ub), Math.min(va, vb)) - 1e-9));
      let to = Math.min(maxX - minX, Math.floor(Math.min(Math.max(ua, ub), Math.max(va, vb)) + 1e-9));
      if (from > to) continue;
      let uf = Math.floor((u + ux * from + .5) * 65536), vf = Math.floor((v + vx * from + .5) * 65536);
      while (from <= to && !inside(uf, vf)) { from++; uf += uxFp; vf += vxFp; }
      while (to >= from && !inside(uf + uxFp * (to - from), vf + vxFp * (to - from))) to--;
      let z = sd + dx * (minX - sx + from) + dy * (y - sy);
      for (let i = y * size + minX + from, end = y * size + minX + to; i <= end; i++, uf += uxFp, vf += vxFp, z += dx) {
        if (z <= zs[i]) continue;
        const c = cells[base + (uf >> 16) * su + (vf >> 16) * sv];
        if (!c) continue;
        zs[i] = z;
        const rgb = paint[c], m = (rgb >>> 24) - 1, nx = normal[c * 3], ny = normal[c * 3 + 1], nz = normal[c * 3 + 2];
        const lit = nx * lx + ny * ly + nz * lz, shine = nx * hx + ny * hy + nz * hz;
        const tone = m === LAMP ? 1.12 : lit > .52 ? 1.14 : lit > .12 ? 1.01 : lit > -.34 ? .87 : .73;
        const spec = m === SATIN ? shine > .85 ? 18 : 0 : m === CHROME ? shine > .9 ? 50 : shine > .8 ? 22 : 0 : m === GLASS && shine > .88 ? 48 : 0;
        const R = (rgb & 255) * tone + (m === LAMP ? 16 : spec), G = (rgb >> 8 & 255) * tone + (m === LAMP ? 12 : spec * .98), Bl = (rgb >> 16 & 255) * tone + (m === LAMP ? 8 : spec * 1.02);
        out[i] = 255 << 24 | Math.min(255, Bl + .5 | 0) << 16 | Math.min(255, G + .5 | 0) << 8 | Math.min(255, R + .5 | 0);
      }
    }
  }
}
