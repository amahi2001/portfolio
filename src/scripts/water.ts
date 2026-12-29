// Ambient water, drawn as pixel art, and everything the sonar and the landing set off.
// Effects render into a small buffer on the same grid as the scenery, then
// scale up with hard pixels. A colour pass holds bubbles, snow and plankton;
// a light pass fills the gaps between them before it is shown. Fades and glows use
// ordered (Bayer) dithering and stepped falloff instead of alpha and blur.
// Buffer, dithering and glow approach adapted from Sprite Fusion's
// pixel-art-vfx (MIT, Copyright (c) 2026 Hugo Duprez; see /assets/licenses).
import { skyLight } from './sky.ts';
import octopusArt from '../assets/octopus.webp?url';
import { animate, puppet } from './puppet.ts';
import { hush, sonar } from './sound.ts';
import { minnow } from './fish.ts';
import { sprite } from './wildlife.ts';
import type { SolidSub } from './sub-3d.ts';
import { $, $$, clamp, hex } from './util.ts';

/** Where the reader is. dive.ts keeps it current. */
export interface View {
  depth: number; max: number;
  /** The last zone has reached the reading line. */
  atBottom: boolean;
  onScreen(el: HTMLElement): boolean;
  /** The ring has reached an animal for the first time. */
  meet(animal: HTMLElement): void;
  /** The visitor sent a ping. */
  pinged(): void;
  /** Scroll position in, progress from 0 to 1 out: leaving harbor, meeting the berth, the whole page. */
  launch(y: number): number; dock(y: number): number; root(y: number): number;
}

const C = {
  hi: hex(0xf4fffb), lit: hex(0xbff8e8), rim: hex(0x67c9c4), shade: hex(0x2c7f92),
  snow: [0x4f7f8c, 0x6f9ea5, 0x93bfbd].map(hex), silt: [0x8aa0b4, 0xb8c8d4, 0x6f8296].map(hex),
  core: hex(0xeffffb), glow: hex(0x4de3ff), dim: hex(0x1e6e86), warm: hex(0xffd08b), dock: hex(0x7dffc8),
  ink: hex(0x07354b), gold: hex(0xf89454), violet: hex(0x948dff), iris: hex(0x6159b4),
};
const scale = (c: number, k: number) => (255 << 24 | (c >> 16 & 255) * k << 16 | (c >> 8 & 255) * k << 8 | (c & 255) * k) >>> 0;
// The lamp is stronger near the surface, where it has daylight to beat.
const BEAMS = [[.13, .24, .38], [.07, .13, .2]].map(b => b.map(k => scale(C.warm, k)));
const SHAFTS = [.04, .08, .13].map(k => scale(C.lit, k));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) << 2 | x & 3];
const TAU = Math.PI * 2;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)', EASE_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const LOCK = 1.8; // seconds a result stays framed after the ring reaches it
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (v: number) => (v % 1 + 1) % 1;

class Buffer {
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
function mix(color: Uint32Array, light: Uint32Array) {
  for (let i = 0; i < light.length; i++) {
    const l = light[i];
    if (!l || color[i]) continue;
    const r = l & 255, g = l >> 8 & 255, b = l >> 16 & 255, a = Math.max(r, g, b), k = 255 / a;
    if (a) color[i] = (a << 24 | b * k << 16 | g * k << 8 | r * k) >>> 0;
  }
}

interface Bubble { x: number; y: number; x0: number; r: number; vy: number; ph: number; wob: number; top: number; shy?: boolean }

export function startWater(sub: HTMLElement, view: View) {
  const col = new Buffer(), light = new Buffer();
  const canvas = Object.assign(document.createElement('canvas'), { className: 'fx color' }), ctx = canvas.getContext('2d')!;
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const marks = $$('mark'), facts = $$('.facts'), berth = $('.berth img'), dark = $('.dark');
  const turtle = $('.reef .creature'), whale = $('.twilight .creature'), angler = $('.abyss .creature');
  const oarfish = $<HTMLCanvasElement>('.oarfish'), octopus = $<HTMLCanvasElement>('.octopus'), crab = $<HTMLCanvasElement>('.crab');
  const animals = [turtle, whale, angler, oarfish, octopus], sights = [...animals, berth];
  // What a ping is for: each result with its subject, each employer and each lab service.
  const proof = $$('.catch,.strip a,.timeline h3,#server dt');
  const swim = sprite(oarfish, 'oarfish'), wave = sprite(crab, 'crab');
  const painted = [{ el: turtle, body: animate(turtle, 'turtle') }, { el: whale, body: animate(whale, 'whale') }, { el: angler, body: animate(angler, 'angler') }];
  // The octopus only shows with motion, so its art waits until the reader is near.
  const ink = new Image(), jet = puppet(octopus, ink, 'octopus');
  let S = 3, BW = 0, BH = 0, on = false, raf = 0, t = 0, t0 = 0;
  const box = (el: HTMLElement | Range) => { const r = el.getBoundingClientRect(); return { x: r.left / S, y: r.top / S, w: r.width / S, h: r.height / S, on: r.bottom > 0 && r.top < innerHeight }; };
  // Safari's toolbar changes innerHeight but not the harbor art, so the waterline follows the art.
  const harbor = $('.surface .landscape');
  let sea = 0;
  const waterline = () => (sea - scrollY) / S;
  let invite = matchMedia('(max-width: 64rem)').matches && !location.hash;

  // Which way the sub points: 1 is right, -1 is left. The solid sub updates it.
  let solid: SolidSub | undefined, facing = 1;
  // A saved pause keeps the still image until the first time motion is enabled.
  let loading = false;
  function loadHull() {
    if (!on || loading) return;
    loading = true;
    import('./sub-3d.ts').then(m => m.solidSub(sub)).then(s => { solid = s; }).catch(() => {});
  }

  // ── Text the flakes pass behind ──
  // Left, top, right and bottom of every line, in effect pixels from the top of the page. The margin covers the
  // two-pixel arms of a plankton sparkle.
  const lines: number[][] = [], visible: number[][] = [];
  let textY = NaN;
  const around = (r: { x: number; y: number; w: number; h: number }) => [r.x - 5, r.y - 4, r.x + r.w + 4, r.y + r.h + 3];
  function measure() {
    // One effect pixel ≈ one scenery pixel: the backgrounds are 512×341 art pixels.
    const was = S;
    sea = harbor.offsetHeight * .47;
    S = clamp(Math.round(Math.max(innerWidth / 512, innerHeight / 341)), 2, 6);
    const w = Math.ceil(innerWidth / S), h = Math.ceil(innerHeight / S);
    if (w !== BW || h !== BH || S !== was) { BW = canvas.width = w; BH = canvas.height = h; canvas.style.width = w * S + 'px'; canvas.style.height = h * S + 'px'; col.size(w, h); light.size(w, h); }
    lines.length = 0;
    textY = NaN;
    const range = document.createRange();
    for (const walk of $$('.walk')) {
      const texts = document.createTreeWalker(walk, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        for (const r of range.getClientRects()) lines.push(around({ x: r.left / S, y: (r.top + scrollY) / S, w: r.width / S, h: r.height / S }));
      }
    }
  }

  // Keep line boxes in document coordinates. Only the sticky fact panels move relative to the text.
  function updateText(y: number) {
    if (y === textY) return;
    textY = y;
    visible.length = 0;
    for (const line of lines) if (line[3] > y && line[1] < y + BH) visible.push(line);
    for (const el of facts) if (view.onScreen(el)) {
      const b = box(el);
      b.y += y;
      if (b.w) visible.push(around(b));
    }
  }
  function behind(x: number, y: number) {
    y += textY;
    for (const r of visible) if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true;
    return false;
  }

  // ── Effects on the page: they are cancelled when the reader moves on ──
  const effects = new Set<Animation>(), hitAt = new Map<HTMLElement, number>();
  const sinceHit = (el: HTMLElement) => t - (hitAt.get(el) ?? -Infinity);
  // The swimmers drift up through their own stretch of water, away from the reading column.
  function pass(el: HTMLCanvasElement, paint: typeof swim, range: number) {
    const offset = (view.depth - Number(el.dataset.pingAt)) / range;
    if (Math.abs(offset) >= 1) {
      if (!el.hidden) el.hidden = true;
      return;
    }
    const progress = offset.toFixed(3);
    if (el.hidden || el.style.getPropertyValue('--swim') !== progress) {
      el.hidden = false;
      el.style.setProperty('--swim', progress);
      el.style.opacity = String(clamp((1 - Math.abs(offset)) * 3));
    }
    paint(t, sinceHit(el));
  }
  // On the way down each animal waits for its depth. On the way up, or after a jump past it, being in view is enough.
  function inSight(el: HTMLElement) {
    if (greeted.has(el) || hitAt.has(el) || !(rising || Math.round(view.depth) >= Number(el.dataset.pingAt))) return false;
    if (!view.onScreen(el) || Number(el.style.opacity || 1) < .3) return false;
    const b = box(el), y = b.y + b.h / 2;
    return b.w > 0 && y > 0 && y < BH;
  }
  function play(el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = el.animate(frames, options);
    effects.add(animation);
    animation.onfinish = () => effects.delete(animation);
  }
  let landing: ReturnType<typeof setTimeout>, flash = 0, docked = false, welcomed = false;
  const greeted = new Set<HTMLElement>();
  let readyAt = 0, rising = false;
  let hailed = -Infinity, mast = 0;
  let locks: { range: Range; at: number }[] = [];
  let bubbles: Bubble[] = [], pops: { x: number; y: number; r: number; k: number }[] = [], rings: { x: number; y: number; r: number; k: number; speed: number }[] = [];
  let silt: { x: number; y: number; vx: number; vy: number; life: number; max: number; c: number; big: boolean }[] = [], spray: { x: number; y: number; vx: number; vy: number }[] = [];
  function cancel() {
    hailed = -Infinity;
    lastSignal = -Infinity;
    invite = false;
    release();
    clearTimeout(landing);
    for (const animation of effects) animation.cancel();
    effects.clear();
    for (const el of hitAt.keys()) el.classList.remove('sonar-lit');
    hitAt.clear();
    locks = [];
    readyAt = t + .18;
    hush();
    rings = []; silt = []; flash = 0;
    lampAt = -Infinity;
  }

  // Key phrases and lab lamps light up once, when comfortably in view.
  const lock = (el: HTMLElement, wait = 0) => { if (!el.classList.contains('locked')) { el.style.setProperty('--wait', wait + 's'); el.classList.add('locked'); } };
  const spotter = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach((e, i) => {
    spotter.unobserve(e.target);
    // A run of lamps speeds up slightly. The opening waits for the console to power up.
    const delay = e.target.tagName === 'DT'
      ? i * Math.max(.04, .07 - .004 * i)
      : i * .18 + (performance.now() < 1500 ? .8 : 0);
    lock(e.target as HTMLElement, delay);
  }), { rootMargin: '0px 0px -6% 0px', threshold: 1 });
  for (const el of [...marks, ...$$('#server dt')]) spotter.observe(el);

  const center = (b: ReturnType<typeof box>) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const lure = (b: ReturnType<typeof box>) => {
    const { x, y } = painted[2].body.tip(4);
    return { x: b.x + b.w * (.928 + x / 128), y: b.y + b.h * (.235 + y / 81) };
  };
  let lastPing = -Infinity, lastSignal = -Infinity;
  function ping(only?: HTMLElement[]) {
    // One ping per recoil, so mashing the key or the hull can't restart it mid-squash.
    const now = performance.now();
    if (!on || now - lastPing < 300) return;
    invite = false;
    lastPing = now;
    lastSignal = t;
    const { x: cx, y: cy } = center(box(sub));
    // Give a ping enough range to reach the whale across a wide screen before it fades.
    const speed = Math.max(150, BW * .8);
    const away = (at: { x: number; y: number }) => Math.hypot(at.x - cx, at.y - cy);
    const delay = (d: number) => clamp((d - 2) / speed, 0, 1.4);
    // Hull recoil: squash on the pulse, overshoot, settle.
    play(sub, [{ scale: '1' }, { scale: '1.08 0.92' }, { scale: '0.97 1.04' }, { scale: '1' }], { duration: 300, easing: EASE_OUT });
    rings.push({ x: cx, y: cy, r: 2, k: 0, speed });
    // Sonar shows the whole room for a moment, then the dark closes back in.
    if (view.atBottom) play(dark, [{ opacity: .2, offset: 0 }], { duration: 1600, easing: 'ease-in' });
    // Each creature lights when the ring front reaches it, nearest first.
    const replies: { name: string; after: number }[] = [];
    for (const el of only ?? sights) {
      const b = view.onScreen(el) && box(el);
      if (!b || !b.on || sinceHit(el) < .9) continue;
      const distance = el === angler ? away(lure(b)) : away(center(b)) - Math.min(b.w, b.h) * .3;
      const after = delay(distance);
      hitAt.set(el, t + after);
      replies.push({ name: el.dataset.animal!, after });
    }
    // Automatic pings leave the reading column alone.
    if (only) return;
    sonar(replies);
    view.pinged();
    const flare = (el: HTMLElement, after: number) => play(el, [{ color: '#f4fffb', textShadow: '0 0 14px #a7f8dc', offset: 0 }], { delay: after * 1000, duration: 900, easing: 'ease-out' });
    for (const el of marks) {
      const b = box(el);
      if (!b.on) continue;
      lock(el);
      flare(el, delay(away(center(b))));
    }
    locks = [];
    for (const el of proof) {
      if (!box(el).on) continue;
      // Measure the words, since some of these boxes fill their column.
      const range = document.createRange();
      range.selectNodeContents(el);
      const after = delay(away(center(box(range))));
      if (el.tagName === 'DT') lock(el);
      flare($$('b', el)[0] ?? el, after);
      locks.push({ range, at: t + after });
    }
  }
  for (const el of [$('.ping'), crab]) el.addEventListener('click', () => ping());
  addEventListener('keydown', e => { if (!e.repeat && /^p$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as HTMLElement).closest?.('input,textarea')) ping(); });
  // One gesture, even before the solid hull loads. A spin or a pan can never end in a ping.
  let press: PointerEvent | undefined, dragged = false;
  function release() {
    if (!press) return;
    press = undefined;
    sub.classList.remove('pressed');
    solid?.drop();
  }
  const moved = (from: PointerEvent, e: PointerEvent) => Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 6;
  sub.addEventListener('dragstart', e => e.preventDefault());
  sub.addEventListener('pointerdown', e => {
    if (!on || press || !e.isPrimary || e.button !== 0) return;
    invite = false;
    press = e; dragged = false;
    sub.setPointerCapture(e.pointerId);
    sub.classList.add('pressed');
  });
  sub.addEventListener('pointermove', e => {
    if (e.pointerId !== press?.pointerId || (!dragged && !moved(press, e))) return;
    const dx = e.clientX - press.clientX;
    if (!dragged && Math.abs(dx) < Math.abs(e.clientY - press.clientY)) return release();
    dragged = true;
    sub.classList.remove('pressed');
    solid?.drag(dx, e.timeStamp - press.timeStamp);
    press = e;
  });
  sub.addEventListener('pointerup', e => {
    if (e.pointerId !== press?.pointerId) return;
    const tap = !dragged && !moved(press, e);
    release();
    if (tap) ping();
  });
  const abort = (e: PointerEvent) => { if (e.pointerId === press?.pointerId) release(); };
  sub.addEventListener('pointercancel', abort);
  sub.addEventListener('lostpointercapture', abort);
  let px = -1e4, py = -1e4, mouse = false;
  addEventListener('pointermove', e => { px = e.clientX / S; py = e.clientY / S; mouse = e.pointerType !== 'touch'; }, { passive: true });
  // Nothing follows a cursor that has left the window.
  document.documentElement.addEventListener('pointerleave', () => { px = py = -1e4; mouse = false; });
  // A lifted finger is gone, so the fish stop avoiding it. A mouse stays where it is.
  for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, e => { if (e.pointerType !== 'mouse') { px = py = -1e4; mouse = false; } }, { passive: true });

  // Docking is the end of the dive: silt kicks up off the deck, the scene
  // takes a small decaying thump, the berth lamp lights, and the email
  // button pops once. Juice sized to a large event, but no flashing.
  function dock() {
    if (!docked || !on) return;
    const s = box(sub), floor = s.y + s.h * .92;
    for (let i = 0; i < 44; i++) {
      const dir = i % 2 ? 1 : -1;
      silt.push({ x: s.x + s.w * (.5 + dir * rand(.1, .45)), y: floor, vx: dir * rand(8, 34), vy: -rand(6, 22), life: 1, max: rand(1.1, 2), c: Math.floor(rand(0, 3)), big: Math.random() < .4 });
    }
    // Push the deck down on contact, then let the supports ring out.
    const frames = ['0 0', '2px 9px', '-4px -5px', '3px 4px', '-2px -3px', '1px 2px', '0 -1px', '0 0'];
    for (const el of $$('.abyss .ocean, .berth, .traveler')) {
      play(el, frames.map(translate => ({ translate })), { duration: 420 });
    }
    play(crab, [
      { transform: 'none', easing: 'ease-out' },
      { transform: 'translateY(-120%) rotate(-12deg)', offset: .4, easing: 'ease-in' },
      { transform: 'scale(1.12,.84)', offset: .82, easing: 'ease-out' },
      { transform: 'none' },
    ], { duration: 600 });
    if (!welcomed) {
      welcomed = true;
      play($('.contact .button'), [{ scale: '1' }, { scale: '1.07' }, { scale: '1' }], { duration: 480, delay: 650, easing: EASE_BACK });
    }
    flash = 1;
    landing = setTimeout(() => ping([berth]), 650);
    // The dock answers first. Animals in view get their turn after it.
    readyAt = t + 1.6;
  }

  let launched = -Infinity;
  function splash(x: number, y: number, w: number) {
    launched = t;
    // Two fans of spray. Heights are relative to the moving waterline.
    spray = [-1, 1].flatMap(side => Array.from({ length: 12 }, (_, i) => ({ x: x + side * w * rand(.39, .5), y: 0, vx: side * (14 + 48 * i / 11), vy: -(88 - 38 * i / 11 + rand(-7, 7)) })));
    for (let i = 0; i < 16; i++) bubbles.push({ x0: x + rand(-10, 10), x, y: y + rand(2, 14), r: rand(.6, 2.4), vy: -rand(4, 14), ph: rand(0, TAU), wob: 1, top: y + 1 });
  }

  // ── The minnow: it swims after the cursor, and the sub tries to hold it in its light ──
  const fish = minnow(), aim = { x: 0, y: 0 };
  let stirred = -Infinity, lampAt = -Infinity, held = 0, lamp = 0, lap = 0;
  // Without a mouse the fish keeps the sub company, and comes to look at a tap.
  // Ask about the main pointer: iOS claims `any-pointer:fine` on an iPhone.
  const touch = matchMedia('(pointer:coarse)');
  let call: { x: number; y: number; until: number } | undefined;
  function chase(dt: number) {
    const wl = waterline(), escort = touch.matches && !mouse;
    lap += dt;
    if (!fish.out) {
      if (mouse) fish.enter(px, Math.max(py, wl + 24), BW, 1);
      else if (escort && solid) fish.enter(BW, Math.max(BH * .6, wl + 24), BW, .75);
      else return;
      aim.x = fish.x; aim.y = fish.y;
    }
    if (call && t > call.until) call = undefined;
    let to: { x: number; y: number };
    // It circles whatever it has come to see.
    if (mouse || escort && call) { const { x, y } = mouse ? { x: px, y: py } : call!; to = { x: x + Math.cos(lap * 1.5) * 15, y: y + 5 + Math.sin(lap * 3) * 5 }; }
    else if (escort) {
      // Down past the nose, then up behind the hull. It falls behind while the sub dives. On deck it stays overhead.
      const s = box(sub), a = lap * 1.15;
      to = docked
        ? { x: s.x + s.w * (.5 + .55 * Math.cos(a)), y: s.y - s.w * (.2 + .1 * Math.sin(a * 2)) }
        : { x: s.x + s.w * (.36 - .55 * Math.cos(a)), y: s.y + s.h * .5 + s.w * 1.25 * Math.sin(a) - clamp(vel * 5, -45, 45) };
    }
    // With the cursor gone it leaves by the nearer side.
    else to = { x: fish.x < BW / 2 ? -60 : BW + 60, y: fish.y };
    const force = fish.swim(dt, S, to, wl, behind(fish.x, fish.y));
    if (force) plunge(fish.x, wl, clamp(force / 260, .3, 1));
    if (!mouse && !escort && (fish.x < -24 || fish.x > BW + 24)) fish.hide();
  }
  // A tap on open water, not on a control and not the start of a scroll.
  let down: PointerEvent | undefined;
  addEventListener('pointerdown', e => { down = e.pointerType === 'touch' && e.isPrimary && !(e.target as Element).closest('a,button,.sub,.crab,.helm') ? e : undefined; }, { passive: true });
  addEventListener('pointerup', e => {
    if (!on || !down || e.pointerId !== down.pointerId || moved(down, e) || e.timeStamp - down.timeStamp > 400) return;
    const x = e.clientX / S, y = e.clientY / S, wl = waterline();
    if (y < wl) return;
    puff(x, y, wl);
    call = { x, y, until: t + 2.6 };
    stirred = t;
  }, { passive: true });
  // The light swings slower than the fish swims. When it does catch up, the fish bolts.
  function hunt(dt: number, s: ReturnType<typeof box>) {
    const lens = solid?.lens(), x = s.x + s.w * (.5 + (lens?.x ?? 0)), y = s.y + s.h / 2 + s.w * (lens?.y ?? 0);
    const seen = !!lens && fish.out && (mouse || call) && !press && t - stirred < 5 && Math.hypot(fish.x - x, fish.y - y) > s.w * .7 && (fish.x - x) * facing > -s.w * .5;
    if (!seen) lampAt = -Infinity;
    else if (lampAt < 0) { lampAt = t; aim.x = x + facing * 50; aim.y = y + 20; held = 0; }
    // It stutters once as it comes on.
    const age = t - lampAt;
    lamp = seen && !(age > .09 && age < .19) ? 1 : 0;
    const k = 1 - Math.exp(-2.7 * dt);
    aim.x += (fish.x - aim.x) * k; aim.y += (fish.y - aim.y) * k;
    fish.lit = !!lamp && Math.hypot(fish.x - aim.x, fish.y - aim.y) < 8;
    held = fish.lit ? held + dt : 0;
    if (held > .4) {
      held = 0;
      for (let i = 0; i < 4; i++) fizz(fish.x + rand(-3, 3), fish.y + rand(-2, 2), rand(.7, 1.8), waterline());
      fish.bolt(fish.x - x, fish.y - y);
    }
    return { x, y };
  }
  // A widening cone in flat bands, one row at a time, with a pool where it lands.
  function drawBeam(x0: number, y0: number, x1: number, y1: number) {
    const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy) + 10, ux = dx / (length - 10), uy = dy / (length - 10), spread = .13;
    const beam = BEAMS[view.depth < 700 ? 0 : 1];
    const far = 1.5 + length * spread, { pixels } = light;
    const corners = [[x0 - uy * 1.5, y0 + ux * 1.5], [x0 + uy * 1.5, y0 - ux * 1.5], [x0 + ux * length + uy * far, y0 + uy * length - ux * far], [x0 + ux * length - uy * far, y0 + uy * length + ux * far]];
    const ys = corners.map(c => c[1]), low = Math.min(BH - 1, Math.max(...ys));
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= low; y++) {
      let a = Infinity, b = -Infinity;
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4];
        if (ay > y === by > y) continue;
        const x = ax + (y - ay) / (by - ay) * (bx - ax);
        a = Math.min(a, x); b = Math.max(b, x);
      }
      for (let x = Math.max(0, Math.ceil(a)); x <= Math.min(BW - 1, b); x++) {
        const rx = x - x0, ry = y - y0, along = rx * ux + ry * uy, across = Math.abs(ry * ux - rx * uy) / (1.5 + along * spread);
        // The end is round and breaks up over the last stretch.
        const u = Math.hypot(rx, ry) / length;
        if (u > 1 - bayer(x, y) * .16) continue;
        pixels[y * BW + x] = beam[(across < .5 ? 1 : 0) + (u + bayer(x, y) * .3 < .6 ? 1 : 0)];
      }
    }
    light.glow(x1, y1, 11, C.warm, .45);
    light.glow(x0, y0, 7, C.warm, .7);
  }

  // ── The cursor: it trails bubbles under water, splashes through the surface and drips above it ──
  let tail: { x: number; y: number; deep: number } | undefined, swum = 0, wet = 0;
  const fizz = (x: number, y: number, r: number, wl: number) => {
    if (bubbles.length < 90) bubbles.push({ x0: x, x, y, r, vy: -rand(2, 10), ph: rand(0, TAU), wob: .6, top: Math.max(wl + 1, y - rand(18, 52)), shy: true });
  };
  const puff = (x: number, y: number, wl: number) => { for (let i = 0; i < 6; i++) fizz(x + rand(-4, 4), y + rand(-3, 3), rand(.8, 2.6), wl); };
  // A faster crossing throws more water. The cap keeps scribbling across the surface cheap.
  function plunge(x: number, wl: number, force: number) {
    if (wl < 0 || wl > BH) return;
    for (let i = 0; i < 4 + 10 * force && spray.length < 48; i++) {
      const side = i % 2 ? 1 : -1;
      spray.push({ x: x + side * rand(1, 4), y: 0, vx: side * rand(6, 14 + 30 * force), vy: -rand(24, 40 + 50 * force) });
    }
    pops.push({ x, y: wl + 1, r: 3 + 3 * force, k: 0 });
  }
  function trail(dt: number, wl: number) {
    if (!mouse) { tail = undefined; return; }
    // The arrow's tail, a few pixels below and right of its point.
    const x = px + 10 / S, y = py + 22 / S, deep = y - wl, was = tail;
    tail = { x, y, deep };
    if (!was || Math.abs(x - was.x) + Math.abs(y - was.y) > .5) stirred = t;
    if (!was) return;
    if (deep > 0 !== was.deep > 0 && wl > 0 && wl < BH) {
      plunge(x, wl, clamp(Math.abs(deep - was.deep) / dt / 350, .3, 1));
      // The fish leaps after a cursor that leaves the water.
      if (deep < 0 && fish.y - wl < 80) fish.jump();
      if (deep > 0) for (let i = 0; i < 4; i++) fizz(x + rand(-5, 5), wl + rand(4, 12), rand(.8, 2.2), wl);
    }
    if (deep > 0) {
      wet = 1;
      const far = Math.hypot(x - was.x, y - was.y);
      // One bubble every ten pixels or so, set down along the path. A flick leaves four at most.
      swum = Math.min(40, swum + far);
      for (; swum > 10; swum -= 10) {
        const k = Math.random();
        fizz(was.x + (x - was.x) * k + rand(-1, 1), was.y + (y - was.y) * k, Math.random() < .65 ? rand(.6, 1.5) : rand(1.5, 2.4), wl);
      }
    } else if (wet > 0) {
      wet -= dt / 1.4;
      if (wl < BH && Math.random() < dt * 12 * wet) spray.push({ x: x + rand(-3, 2), y: deep, vx: 0, vy: 0 });
    }
  }
  // A click under water lets out a puff. The hull and the crab answer with sonar instead.
  addEventListener('pointerdown', e => {
    if (!on || e.pointerType === 'touch' || e.button !== 0 || (e.target as Element).closest('.sub,.crab,.helm')) return;
    const x = e.clientX / S, y = e.clientY / S, wl = waterline();
    if (y > wl) puff(x, y, wl);
  }, { passive: true });

  // ── One frame: move everything, then draw it ──
  const snow = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() < .3 ? 1 : Math.random() < .5 ? .6 : .35, seed: rand(0, 100), c: Math.floor(rand(0, 3)) }));
  const plankton = Array.from({ length: 30 }, () => ({ x: Math.random(), y: Math.random(), per: rand(1.8, 3.6), ph: Math.random(), seed: rand(0, 100) }));
  let lens = { x: 0, y: 0 }, lastY = scrollY, vel = 0, due = 0, wasUnder: boolean | undefined;

  /** `dt` moves things and is capped, so a slow frame never makes them leap. `passed` is the real time since the last frame. */
  function step(dt: number, passed: number) {
    t += dt;
    const y = scrollY;
    pass(oarfish, swim, 210);
    pass(octopus, (t, age) => { if (!ink.src) ink.src = octopusArt; jet.paint(t, age); }, 630);
    for (const { el, body } of painted) if (view.onScreen(el)) body.paint(t, sinceHit(el));
    if (view.depth > 2650) {
      if (crab.hidden) crab.hidden = false;
      wave(t, sinceHit(berth), animals.every(el => greeted.has(el)));
    } else if (!crab.hidden) crab.hidden = true;
    // Fast scrolling and chapter jumps pass animals by without a ping.
    if (Math.abs(y - lastY) > innerHeight * 3 * passed) readyAt = t + .18;
    if (y !== lastY) { rising = y < lastY; if (touch.matches) stirred = t; }
    if (on && t >= readyAt && !press && performance.now() - lastPing > 600) {
      // One ring meets everything in view, nearest first.
      const found = animals.filter(inSight);
      if (found.length) ping(found);
    }
    vel = vel * .9 + (y - lastY) / S * .1; lastY = y;
    const s = box(sub), wl = waterline();
    if (solid) facing = solid.pose(dt, view.launch(y), view.dock(y), view.root(y), vel,
      // On a phone it watches while the dive moves, then settles, so a reader's battery is not spent on turning the hull.
      fish.out && (mouse || touch.matches && t - stirred < 4) ? { x: (fish.x - s.x - s.w / 2) / s.w, y: (fish.y - s.y - s.h / 2) / s.w } : undefined, lamp > 0);
    trail(dt, wl);
    lens = hunt(dt, s);
    const prop = { x: s.x + s.w * (.5 - .44 * facing), y: s.y + s.h * .56 };

    // Bubbles: a steady trickle from the propeller, more when the sub moves.
    due += dt * (4 + Math.min(16, Math.abs(vel) * .9));
    for (; due > 1; due--) {
      const r = Math.random() < .6 ? rand(.6, 1.5) : rand(1.5, 2.8);
      bubbles.push({ x0: prop.x + rand(-1, 1), x: prop.x, y: prop.y + rand(-1, 1), r, vy: -(8 + 6 * r), ph: rand(0, TAU), wob: 0, top: Math.max(wl + 1, prop.y - rand(24, 90)) });
    }
    bubbles = bubbles.filter(b => {
      b.vy += (-(10 + 7 * b.r) - b.vy) * Math.min(1, dt * 3);
      b.y += b.vy * dt - vel * .15;
      b.ph += dt * (4 + 2 / b.r);
      b.x0 -= dt * 3;
      b.x = b.x0 + Math.sin(b.ph) * (.5 + b.r * .8);
      b.r = Math.min(3.5, b.r + dt * .15);
      b.wob *= 1 - Math.min(1, dt * 4);
      b.top = Math.max(b.top, wl + 1);
      if (b.y >= b.top && b.y >= -4) return true;
      if (!(b.shy && behind(b.x, b.y))) pops.push({ x: b.x, y: b.y, r: b.r, k: 0 });
    });
    // Bubbles that touch merge.
    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i];
      if (a.r < 1) continue;
      for (let j = i + 1; j < bubbles.length; j++) {
        const b = bubbles[j], reach = (a.r + b.r) * .75, dx = a.x - b.x, dy = a.y - b.y;
        if (b.r < 1 || dx * dx + dy * dy > reach * reach) continue;
        a.r = Math.cbrt(a.r ** 3 + b.r ** 3); a.wob = 1; bubbles.splice(j--, 1);
      }
    }
    pops = pops.filter(p => (p.k += dt / (p.r > 4 ? .6 : .22)) < 1);
    rings = rings.filter(r => { r.r += dt * r.speed; r.k += dt / 1.5; return r.k < 1; });
    for (const p of snow) { p.y += dt * (.004 + .004 * p.z); p.x += Math.sin(t * .3 + p.seed) * .0024 * dt; }
    for (const p of plankton) { p.y -= dt * .002; p.x += Math.sin(t * .2 + p.seed) * .003 * dt; }
    // Launch: the first time the hull drops through the harbor surface, it splashes.
    const under = s.y + s.h * .3 > wl;
    if (wasUnder === false && under && vel > 0) splash(s.x + s.w * .5, wl, s.w);
    wasUnder = under;
    spray = spray.filter(p => { p.vy += dt * 150; p.x += p.vx * dt; p.y += p.vy * dt; return p.y < 0; });
    silt = silt.filter(p => {
      const damping = 1 - dt * 2.2;
      p.vx *= damping; p.vy = p.vy * damping + dt * 6; p.x += p.vx * dt; p.y += p.vy * dt;
      return (p.life -= dt / p.max) > 0;
    });
    flash = Math.max(0, flash - dt * 4);
    return s;
  }

  // Slanted shafts: a 1-D intensity along the slant, in three flat bands, dithered only where one band meets the next.
  let shafts = new Float32Array();
  function drawShafts(sun: number, top: number) {
    const n = BW + BH, y0 = Math.max(0, Math.ceil(top)), low = Math.floor(BH * .95), { pixels } = light;
    if (shafts.length < n) shafts = new Float32Array(n);
    for (let u = 0; u < n; u++) shafts[u] = Math.max(0, Math.sin(u * .045 + t * .35) + Math.sin(u * .019 - t * .21 + 1.7) * .8 + Math.sin(u * .11 + t * .6) * .25 - .55) * 1.98;
    for (let y = y0; y < low; y++) {
      const fall = sun * (1 - (y - y0) / Math.max(1, low - y0)), slant = Math.floor((y - y0) * .42);
      if (fall <= .02) break;
      for (let x = 0; x < BW; x++) {
        const k = shafts[x + slant] * fall - bayer(x, y) * .22;
        if (k > .12) pixels[y * BW + x] = SHAFTS[k > .66 ? 2 : k > .36 ? 1 : 0];
      }
    }
  }

  function drawBubble({ x: cx, y: cy, r, ph, wob }: Pick<Bubble, 'x' | 'y' | 'r' | 'ph' | 'wob'>) {
    if (r < .9) return col.set(cx, cy, r < .7 ? C.rim : C.lit);
    if (r < 1.5) {
      const x = Math.floor(cx), y = Math.floor(cy);
      col.set(x, y, C.hi); col.set(x + 1, y, C.lit); col.set(x, y + 1, C.rim); col.set(x + 1, y + 1, C.shade);
      return light.glow(cx + .5, cy + .5, 3, C.lit, .12);
    }
    const sq = .1 * Math.sin(ph * 2) + wob * .25, rx = r * (1 + sq), ry = r * (1 - sq);
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, d = Math.sqrt(dx * dx + dy * dy) * r;
      if (d > r + .5) continue;
      const lit = (-dx - dy) / Math.SQRT2 / Math.max(.01, d / r);
      if (d > r - .6) col.set(x, y, lit > .45 ? C.lit : lit < -.55 ? C.shade : C.rim);
      else if (bayer(x, y) < .12) col.set(x, y, C.shade);
    }
    const x = Math.round(cx - rx * .45), y = Math.round(cy - ry * .45);
    col.set(x, y, C.hi);
    if (r >= 2.5) col.set(x + 1, y, C.lit);
    light.glow(cx, cy, r * 2.4 + 2, C.rim, .14);
  }

  // A smaller, single wave for the phone invitation and the angler's reply.
  function ripple(x: number, y: number, radius: number, k: number, color: number) {
    if (k < 0 || k >= 1) return;
    for (let a = 0; a < TAU; a += .65 / radius) {
      col.dot(x + Math.cos(a) * radius, y + Math.sin(a) * radius, color, 1 - k * k);
    }
  }

  // The shoal follows a loose oval. Each fish turns a little later than its neighbour.
  function shoal(cx: number, cy: number, age: number, behind: (x: number, y: number) => boolean) {
    const span = Math.min(BW * .12, 60);
    for (let i = 0; i < (BW < 240 ? 7 : 14); i++) {
      const phase = t * .72 - i * .14, row = i % 3 - 1;
      let x = cx + Math.cos(phase) * span + Math.sin(i * 2.4) * span * .5;
      let y = cy + Math.sin(phase * 2 + i * .2) * 7 + row * 9 + Math.cos(i * 4) * 4;
      // Split above and below the turtle, then ease back into formation.
      const u = clamp((age - i * .016) / 1.8), dart = 8 * u * (1 - u) ** 2.5;
      const side = i % 2 ? 1 : -1;
      x += side * dart * span * .72;
      y += (row || side) * dart * (13 + i);
      const dx = x - px, dy = y - py, flee = clamp(1 - Math.hypot(dx, dy) / 36);
      x += dx * flee * 2; y += dy * flee * 2;
      x = Math.round(x); y = Math.round(y);
      if (behind(x - 4, y) || behind(x + 4, y)) continue;
      const dir = (flee > .1 ? dx : dart > .25 ? side * (.3 - u) : -Math.sin(phase)) > 0 ? 1 : -1;
      const fin = i % 4 ? C.rim : C.gold, stripe = i % 4 ? C.lit : C.warm;
      const tail = x - dir * (3 + Math.round(Math.sin(t * 13 + i)));
      col.set(tail, y - 1, fin); col.set(tail, y + 1, fin);
      for (let k = -2; k <= 2; k++) col.set(x + k, y, fin);
      for (let k = -1; k <= 1; k++) {
        col.set(x + k, y - 1, stripe); col.set(x + k, y + 1, C.shade);
      }
      col.set(x + dir, y, C.ink); col.set(x + dir, y - 1, C.hi);
    }
  }

  // A bell contracts first. The same pulse travels down the trailing arms.
  function jelly(x: number, y: number, size: number, phase: number, age: number) {
    const beat = Math.max(0, Math.cos(phase)) ** 4;
    const pulse = Math.sin(Math.PI * clamp(age / 1.5));
    const w = size * (1 - beat * .22), h = size * (.64 + beat * .24);
    y -= beat * 2 + pulse * size * .8;
    light.glow(x, y - h * .3, size * 2, C.violet, .16 + pulse * .38);
    for (let arm = -2; arm <= 2; arm++) {
      const length = size * (arm % 2 ? 2.5 : 1.7);
      for (let j = 0; j < length; j++) {
        const u = j / length, sway = Math.sin(phase * 1.6 + arm - u * 5) * u * size * .42;
        const bright = Math.abs(age - .48 * u) < .2;
        col.dot(x + arm * w * .36 + sway, y + j, bright ? C.lit : C.violet, 1 - u * .5);
      }
    }
    for (let i = -Math.floor(w); i <= w; i++) {
      const height = Math.round(Math.sqrt(1 - (i / w) ** 2) * h);
      for (let j = 1; j < height; j++) col.dot(x + i, y - j, C.iris, .58);
      col.set(x + i, y - height, pulse > .35 ? C.hi : C.violet);
      col.set(x + i, y - Math.round(Math.abs(Math.cos(i * .58))), pulse > .35 ? C.lit : C.violet);
    }
  }

  function harborReply(wl: number, age: number, behind: (x: number, y: number) => boolean) {
    // The wash spreads along the surface while the gulls lift off in pairs.
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const u = (age - i * .13) / 1.2;
      if (u < 0 || u > 1) continue;
      for (let j = 0; j < 10; j++) {
        const x = mast + side * (16 + 45 * u + j);
        col.dot(x, wl + 3 + i * 2 + Math.sin(j * .5), C.hi, 1 - u);
      }
    }
    for (let i = 0; i < 7; i++) {
      const u = (age - i * .08) / 2.6;
      if (u <= 0 || u >= 1) continue;
      const side = i % 2 ? 1 : -1, flap = Math.sin(32 * u + i);
      const x = mast + side * (10 + i * 3 + u * (42 + i * 13));
      const y = wl - 4 - Math.sqrt(u) * (32 + i % 3 * 18) + flap;
      if (behind(x, y)) continue;
      for (const wing of [-1, 1]) for (let j = 0; j < 5; j++) {
        const h = y - Math.sin(j * .78) - flap * j * .64;
        col.dot(x + wing * j, h + 1, C.ink, 1 - u);
        col.dot(x + wing * j, h, C.hi, (1 - u) * 2);
      }
    }
  }

  function draw(s: ReturnType<typeof box>) {
    col.clear(); light.clear();
    const { depth } = view, d = depth / view.max, y0 = scrollY / S, wl = waterline();
    const sun = clamp(1 - depth / 200) * skyLight();
    if (sun > 0) drawShafts(sun, wl + 1);

    // A flake over text reads as stray punctuation, so it passes behind.
    updateText(y0);

    // Marine snow sinks; nearer flakes drift faster with the scroll.
    for (const p of snow) {
      const x = Math.floor(wrap(p.x) * BW), y = Math.floor(wrap(p.y - y0 * .35 * p.z / BH) * BH);
      if (y < wl + 2) continue;
      const tw = Math.sin(t * 1.3 + p.seed);
      if (bayer(x, y) > (.35 + d * .5) * (.55 + .3 * tw) * (.5 + p.z * .5) || behind(x, y)) continue;
      col.set(x, y, tw > .9 ? C.lit : C.snow[p.c]);
      if (p.z === 1 && tw > .3) col.set(x, y + 1, C.snow[0]);
    }

    if (t - hailed < 3.1 && wl > 0) harborReply(wl, t - hailed, behind);
    if (depth < 10) shoal(BW * .77, BH * .72 - y0 * .86, t - lastSignal, behind);
    if (view.onScreen(turtle)) {
      const b = box(turtle);
      shoal(b.x + b.w * .25, b.y - 16, sinceHit(turtle), behind);
    }
    if (view.onScreen(whale)) {
      const b = box(whale), age = sinceHit(whale);
      for (let i = 0; i < 3; i++) {
        const phase = t * 2.1 - i * 2, size = (b.w < 50 ? 4 : 9) * (1 - i * .18);
        const x = b.x + b.w * (.8 - i * .32) + size * .65 * Math.sin(phase * .5);
        const y = b.y - size * (4 + Math.sin(i * 2) * 2.5) + size * .6 * Math.cos(phase * .5);
        if (!behind(x, y)) jelly(x, y, size, phase, age - .12 - i * .18);
      }
      // A flick of the flukes leaves a rising, widening trail.
      if (age > 0 && age < 2) for (let i = 0; i < 16; i++) {
        const u = (age - .12 - i * .018) / 1.5;
        if (u <= 0 || u >= 1) continue;
        const x = b.x + b.w * (.84 + Math.cos(i * 2.4) * (.09 + .22 * u)) + Math.sin(i + 6 * u);
        const y = b.y + b.h * .12 - u * (22 + i * 3);
        if (!behind(x, y)) drawBubble({ x, y, r: (1 - u) * (1 + i % 4 * .44), ph: i + 4 * u, wob: 0 });
      }
    }
    // The cursor is often on the text, so its bubbles pass behind the words.
    for (const b of bubbles) if (!(b.shy && behind(b.x, b.y))) drawBubble(b);
    if (invite) {
      const k = (t - 2.5) / .6;
      if (scrollY > 0 || k >= 1) invite = false;
      else if (k >= 0) ripple(s.x + s.w / 2, s.y + s.h / 2, s.w * (.4 + k * .25), k, C.hi);
    }
    for (const p of spray) {
      const y = wl + p.y;
      // A short tail shows the direction of travel even in a single frame.
      for (let j = 4; j > 0; j--) {
        const x = p.x - p.vx * j * .012, tailY = Math.min(wl, y - p.vy * j * .012);
        col.set(x, tailY, C.rim); col.set(x + 1, tailY, C.lit);
      }
      col.set(p.x, y, C.hi); col.set(p.x + 1, y, C.hi);
    }
    for (const p of silt) for (const [x, y] of p.big ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) col.dot(p.x + x, p.y + y, C.silt[p.c], p.life * 1.4);
    for (const p of pops) {
      const r = p.r + 1 + p.k * 3;
      for (let a = 0; a < TAU; a += .5 / r) if (Math.sin(a) < .2) col.dot(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * .5, p.k < .5 ? C.hi : C.lit, 1 - p.k);
    }

    // Bioluminescence below 900 m: pulses, a four-point flare at the peak,
    // brighter near the pointer.
    const bio = clamp((depth - 900) / 600);
    if (bio > 0) {
      const from = innerWidth < 760 ? .8 : .52;
      for (const p of plankton) {
        const x = (from + wrap(p.x) * (1 - from)) * BW, y = wrap(p.y - y0 * .12 / BH) * BH, ix = Math.round(x), iy = Math.round(y);
        if (behind(ix, iy)) continue;
        const u = (t / p.per + p.ph) % 1, near = clamp(1 - Math.hypot(x - px, y - py) / 40);
        const pulse = Math.min(1, ((u < .6 ? Math.sin(u / .6 * Math.PI) ** .7 : 0) + near) * bio);
        col.dot(ix, iy, pulse > .25 ? C.core : C.dim, .4 + bio * .6);
        if (pulse > .5) col.set(ix + 1, iy, C.glow);
        if (pulse > .6) for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0]]) col.dot(ix + dx, iy + dy, C.glow, (pulse - .6) * 2.5);
        if (pulse > .3) light.glow(x, y, 3 + pulse * 3, C.glow, .45 * pulse);
      }
    }

    if (lamp) drawBeam(lens.x, lens.y, aim.x, aim.y);
    // Lamps: the sub's porthole warms up with depth, the lure and the
    // station glow when in view.
    if (d > .05) light.glow(s.x + s.w * (.5 + .28 * facing), s.y + s.h * .5, s.w * .45 + 6 * d, C.glow, .18 * d);
    if (view.onScreen(berth)) {
      const a = box(angler), b = box(berth), k = .35 + .25 * Math.sin(t * 2.1);
      if (a.on) {
        const { x, y } = lure(a);
        for (const [r, c] of [[10, C.warm], [3, C.hi]]) light.glow(x, y, r, c, k);
        const age = sinceHit(angler);
        if (age > 0 && age < 2.2) {
          // The lure gathers a spiral of plankton, then sends a gold echo back out.
          const reply = (age - .85) / 1.1, reach = clamp(a.w * .85, 36, 65);
          ripple(x, y, 4 + reply * reach, reply, C.warm);
          light.glow(x, y, reach * .46, C.warm, .85 * Math.sin(Math.PI * clamp((age - .35) / 1.1)));
          for (let i = 0; i < (a.w < 50 ? 12 : 30); i++) {
            const u = (age - i % 6 * .045) / 1.85;
            if (u < 0 || u > 1) continue;
            const color = u < .43 ? C.glow : C.warm;
            for (let j = 0; j < 4; j++) {
              const v = u - .009 * j, angle = i * 2.4 + v * 4.2;
              const r = 2 + Math.abs(v - .43) * 2 * reach * (.55 + i % 5 * .12);
              const sx = x + Math.cos(angle) * r, sy = y + Math.sin(angle) * r;
              if (behind(sx, sy)) continue;
              const fade = clamp(Math.min(u, 1 - u) * 6);
              col.dot(sx, sy, j ? color : C.hi, fade - j * .23);
              if (!j) light.glow(sx, sy, 3, color, fade * .4);
            }
          }
        }
      }
      if (b.on) light.glow(b.x + b.w * .74, b.y + b.h * .52, b.w * .16, C.warm, .16);
      if (b.on && docked) light.glow(b.x + b.w * .905, b.y + b.h * .05, 8 + flash * 10, C.dock, .45 + .15 * Math.sin(t * 3) + flash * .4);
    }
    for (const [el, hit] of hitAt) {
      // The wake outlasts the lit pose. A fresh ping can still interrupt it.
      if (t > hit + .9) {
        el.classList.toggle('sonar-lit', false);
        if (t > hit + 2.2) hitAt.delete(el);
        continue;
      }
      if (t < hit) continue;
      if (!greeted.has(el)) {
        greeted.add(el);
        view.meet(el);
      }
      el.classList.toggle('sonar-lit', true);
      const b = box(el);
      light.glow(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * .6, C.rim, .3 * (1 - (t - hit) / .9));
    }

    // The sonar locks on: four corners close in on each result, hold, then fade.
    locks = locks.filter(l => t < l.at + LOCK);
    for (const { range, at } of locks) {
      const age = t - at;
      if (age < 0) continue;
      const b = box(range), close = Math.round(6 * (1 - clamp(age / .18)) ** 2), gap = 3 + close, rise = 1 + close, arm = 4;
      const left = Math.round(b.x) - gap, top = Math.round(b.y) - rise, right = Math.round(b.x + b.w) + gap - 1, low = Math.round(b.y + b.h) + rise - 1;
      for (let i = 0; i < arm; i++) for (const [x, y] of [
        [left + i, top], [left, top + i], [right - i, top], [right, top + i],
        [left + i, low], [left, low - i], [right - i, low], [right, low - i],
      ]) col.dot(x, y, C.warm, (LOCK - age) * 3);
    }

    // Sonar: a dithered ring with a trailing echo, sparks along the front.
    for (const r of rings) {
      const fade = 1 - r.k;
      for (let a = 0; a < TAU; a += .7 / r.r) {
        const cos = Math.cos(a), sin = Math.sin(a), x = r.x + cos * r.r, y = r.y + sin * r.r;
        if (x < 0 || x >= BW || y < 0 || y >= BH) continue;
        if (behind(x, y)) { col.dot(x, y, C.shade, fade * .35); continue; }
        col.dot(x, y, r.k < .3 ? C.hi : C.lit, fade);
        col.dot(r.x + cos * (r.r - 4), r.y + sin * (r.r - 4), C.rim, fade * .45);
      }
      for (let a = t * .7 % .6; a < TAU; a += .6) light.glow(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, 4, C.lit, .35 * fade);
    }

    mix(col.pixels, light.pixels);
    ctx.putImageData(col.image, 0, 0);
  }

  let swam = 0;
  const go = () => { if (!raf && on && !document.hidden) { t0 = swam = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(now: number) {
    raf = 0;
    if (!on || document.hidden) return;
    raf = requestAnimationFrame(frame);
    // Ambient pixels can idle at 30 Hz, and so can the cursor's bubbles and spray. Render every frame during scrolling and reactions.
    const elapsed = now - t0;
    const idle = scrollY === lastY && Math.abs(vel) < .1 && !press &&
      !rings.length && !locks.length && !silt.length && t - launched > 1.3 && !effects.size && t - hailed > 3.1;
    // The fish has its own small canvas, so it can move on every frame without redrawing this one.
    if (mouse || fish.out || touch.matches) {
      if (t - stirred < 1.5 || elapsed >= 32) { chase(Math.min(.05, (now - swam) / 1000)); swam = now; }
    } else swam = now;
    if (idle && elapsed < 32) return;
    t0 = now;
    const hull = step(Math.min(.05, elapsed / 1000), elapsed / 1000);
    draw(hull);
  }
  document.addEventListener('visibilitychange', go);

  return {
    measure,
    hail(ferry: HTMLElement) {
      mast = center(box(ferry)).x;
      hailed = lastSignal = t;
      play($('span', ferry), [
        { transform: 'none' }, { transform: 'translateY(5%) rotate(-3deg)' },
        { transform: 'translateY(-8%) rotate(2deg)' }, { transform: 'translateY(2%) rotate(-1deg)' },
        { transform: 'none' },
      ], { duration: 1100, easing: EASE_OUT });
    },
    facing: () => facing,
    run(moving: boolean) {
      on = moving;
      if (!on) return cancel();
      if (!loading) (window.requestIdleCallback ?? setTimeout)(loadHull);
      go();
    },
    land(landed: boolean) { docked = landed; if (!landed) cancel(); else if (on) dock(); },
    pop(el: HTMLElement) { if (on) el.animate([{ scale: '1' }, { scale: '1.7' }, { scale: '1' }], { duration: 260, easing: EASE_OUT }); },
  };
}
