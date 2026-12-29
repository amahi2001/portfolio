// The effects' pixel buffer: dithered dots, stepped glows and the pass that lays light under colour.
// Adapted from Sprite Fusion's pixel-art-vfx (MIT, Copyright (c) 2026 Hugo Duprez; see /assets/licenses).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
export const bayer = (x: number, y: number) => BAYER[(y & 3) << 2 | x & 3];

export class Buffer {
  w = 0; h = 0;
  image!: ImageData;
  pixels = new Uint32Array();
  size(w: number, h: number) { this.w = w; this.h = h; this.image = new ImageData(w, h); this.pixels = new Uint32Array(this.image.data.buffer); }
  clear() { this.pixels.fill(0); }
  set(x: number, y: number, c: number) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.pixels[y * this.w + x] = c; }
  /** Fades by dithering. */
  dot(x: number, y: number, c: number, a: number) { x = Math.floor(x); y = Math.floor(y); if (a >= 1 || a > bayer(x, y)) this.set(x, y, c); }
  /** Quadratic falloff, quantised into four steps so the halo reads as bands. */
  glow(cx: number, cy: number, r: number, c: number, k: number) {
    if (r < 1 || k <= .01) return;
    const { w, pixels } = this, right = Math.min(w - 1, Math.ceil(cx + r)), low = Math.min(this.h - 1, Math.ceil(cy + r));
    for (let y = Math.max(0, Math.floor(cy - r)); y <= low; y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= right; x++) {
      const dx = (x + .5 - cx) / r, dy = (y + .5 - cy) / r, q = dx * dx + dy * dy;
      if (q >= 1) continue;
      const f = 1 - Math.sqrt(q), a = Math.ceil(f * f * 4) / 4 * k, i = y * w + x, d = pixels[i];
      pixels[i] = 255 << 24 | Math.min(255, (d >> 16 & 255) + (c >> 16 & 255) * a) << 16 | Math.min(255, (d >> 8 & 255) + (c >> 8 & 255) * a) << 8 | Math.min(255, (d & 255) + (c & 255) * a);
    }
  }
}

/** Fills the gaps between the colours with light. A `mix-blend-mode` on a layer this big would make the browser redraw
 *  the whole window off screen on every frame, so the light turns into see-through colour here instead. */
export function mix(color: Uint32Array, light: Uint32Array) {
  for (let i = 0; i < light.length; i++) {
    const l = light[i];
    if (!l || color[i]) continue;
    const r = l & 255, g = l >> 8 & 255, b = l >> 16 & 255, a = Math.max(r, g, b), k = 255 / a;
    if (a) color[i] = (a << 24 | b * k << 16 | g * k << 8 | r * k) >>> 0;
  }
}
