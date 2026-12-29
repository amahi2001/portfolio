export const $ = <T extends HTMLElement = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s)!;
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<T>(s)];
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Pack RGB into opaque RGBA pixels for ImageData.
export const hex = (h: number) => (255 << 24 | (h & 255) << 16 | h & 0xff00 | h >> 16) >>> 0;
