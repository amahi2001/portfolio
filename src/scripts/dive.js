// The dive: depth instruments, scroll fallback and ambient water effects.
// Everything here is decoration. The page reads the same without it.
const html = document.documentElement;
html.classList.add('js');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sdt = CSS.supports('animation-timeline: view()');
if (!sdt && !reduce) html.classList.add('no-sdt');

const $ = (s, el = document) => el.querySelector(s);

// The harbor keeps New York time: dawn, day, dusk (the art as drawn) or night.
// ponytail: sunrise and sunset are a cosine over the year, good to ~20 minutes;
// swap in a solar calculation if the sky ever needs to be exact. `?sky=night`
// previews a look.
const timeZone = 'America/New_York';
const localTime = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
const solarTime = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
// The ferry's place on its 572 s crossing comes from the clock, so a reload does not reset it.
$('.ferry')?.style.setProperty('--ferry-at', `${-(Date.now() / 1000 % 572)}s`);
const asked = new URLSearchParams(location.search).get('sky');
const clock = $('.clock');
let sky, clockTimer, skyLight = 0.8;
function updateClock() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  const now = new Date();
  clock.textContent = localTime.format(now);
  clockTimer = setTimeout(updateClock, 60000 - now.getTime() % 60000);
  const nyc = Object.fromEntries(solarTime.formatToParts(now).map(p => [p.type, +p.value]));
  const hour = nyc.hour + nyc.minute / 60, winter = Math.cos(((nyc.month - 1) * 30.4 + nyc.day + 10) / 365 * Math.PI * 2);
  const sunrise = 6.35 + 0.95 * winter, sunset = 18.5 - 2 * winter;
  const next = ['dawn', 'day', 'dusk', 'night'].includes(asked) ? asked
    : hour < sunrise - 0.75 || hour >= sunset + 0.75 ? 'night' : hour < sunrise + 1 ? 'dawn' : hour < sunset - 1 ? 'day' : 'dusk';
  if (next === sky) return;
  sky = next;
  skyLight = { dawn: 0.7, day: 1, dusk: 0.8, night: 0.3 }[sky];
  if (sky === 'dusk') {
    delete html.dataset.sky;
  } else {
    const art = new Image();
    art.onload = () => { if (sky === next) html.dataset.sky = next; };
    art.src = `/assets/surface-${next}.webp`;
  }
}
document.addEventListener('visibilitychange', updateClock);
updateClock();
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const fmt = new Intl.NumberFormat('en-US');

const zones = $$('.zone').map(el => {
  const [a, b] = el.dataset.depth.split(' ').map(Number);
  return { el, a, b, name: el.dataset.name };
});
const MAX = zones.at(-1).b;
const depthOut = $('.sounder b');
const nameOut = $('.zone-name');
const pips = $$('.pips i');
const ruler = $('.ruler');
const chapters = $$('nav a').map(link => ({ link, el: $(link.hash) }));
const sub = $('.sub');
// Which way the sub points: 1 is right, -1 is left. The solid sub updates it.
let solid, facing = 1;
const surface = $('.surface');
const dockRange = $('.docking-range');
const fallback = [
  [$('.launch'), () => geo.launch],
  [$('.dock-approach'), () => geo.dock],
  [$('.berth'), () => geo.dock],
  [$('.progress'), () => geo.root],
];

// Hero name: letters bob independently, but assistive tech hears one word.
const h1 = $('h1.chroma');
if (h1 && !reduce) {
  const text = h1.firstChild;
  h1.setAttribute('aria-label', h1.textContent);
  const wrap = document.createElement('span');
  wrap.setAttribute('aria-hidden', 'true');
  let i = 0;
  text.textContent.split(' ').forEach((w, n) => {
    if (n) wrap.append(' ');
    const word = document.createElement('span');
    word.style.whiteSpace = 'nowrap';
    for (const c of w) {
      const s = document.createElement('span');
      s.className = 'ch'; s.style.setProperty('--i', i++); s.textContent = c;
      word.append(s);
    }
    wrap.append(word);
  });
  text.replaceWith(wrap);
}

let geo = {}, vh = innerHeight, lines = [];
const top = el => el.getBoundingClientRect().top + scrollY;
function measure() {
  vh = innerHeight;
  const max = Math.max(1, document.documentElement.scrollHeight - vh);
  zones.forEach(z => { z.top = top(z.el); z.h = z.el.offsetHeight; });
  const header = $('.helm').offsetHeight;
  // Contact is too short to reach the reading position, so the end of the page counts too.
  chapters.forEach(c => { c.start = Math.min(top(c.el) - header - 24, max - 2); });
  const sTop = top(surface), sBot = sTop + surface.offsetHeight;
  const dTop = top(dockRange), dH = dockRange.offsetHeight;
  geo = {
    max,
    root: y => y / max,
    launch: y => (y - sTop) / (sBot - 0.04 * vh - sTop),
    dock: y => (y - (dTop - vh)) / dH,
  };
  // Every line of text, in page pixels, for the flakes to pass behind.
  lines = [];
  const range = document.createRange();
  for (const walk of $$('.walk')) {
    const texts = document.createTreeWalker(walk, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode);
      for (const r of range.getClientRects()) lines.push({ x: r.left, y: r.top + scrollY, w: r.width, h: r.height });
    }
  }
  rulerH = ruler.clientHeight;
  // Ruler ticks where each zone begins, plus the floor.
  $$('.tick', ruler).forEach(t => t.remove());
  const marks = zones.map(z => [z.a, z.top]).concat([[MAX, max + vh * 0.6]]);
  marks.slice(1).forEach(([m, y]) => {
    const t = document.createElement('span');
    t.className = 'tick';
    t.textContent = fmt.format(m) + ' m';
    t.style.top = clamp((y - vh * 0.6) / max, 0.02, 0.97) * 100 + '%';
    ruler.append(t);
  });
  ticks = $$('.tick', ruler).map(t => [t, t.offsetTop]);
}

let depth = 0, zoneIndex = 0, lastZone = 0;
let activeChapter = null;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)', EASE_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const vignette = $('.vignette'), you = $('.ruler .you'), hold = $('.hold'), dark = $('.dark');
let lamp = '';
let rulerH = 0, ticks = [];
// Still water: a per-visitor preference that pauses idle loops and effects.
const store = { get: () => { try { return localStorage.getItem('still') === '1'; } catch { return false; } }, set: v => { try { localStorage.setItem('still', v ? '1' : '0'); } catch {} } };
const sonar = $('.ping');
const setStill = on => {
  html.classList.toggle('still', on);
  const action = on ? 'Resume' : 'Pause';
  hold.title = action + ' animations';
  $('.word', hold).textContent = action;
  $('.glyph', hold).textContent = on ? '▶' : '❚❚';
  sonar.disabled = on;
};
setStill(store.get());
hold.addEventListener('click', () => {
  const on = !html.classList.contains('still');
  setStill(on);
  store.set(on);
  if (on) cancelEffects();
  else start?.();
});
const lively = () => !reduce && !html.classList.contains('still');
// --p restyles every child of the element it's set on, so write only on change:
// zones above or below the viewport sit at 0 or 1 and are left alone.
const lastP = new Map();
const setP = (el, p) => { const v = p.toFixed(4); if (el && lastP.get(el) !== v) { lastP.set(el, v); el.style.setProperty('--p', v); } };
function update() {
  const y = clamp(scrollY, 0, geo.max), line = y + vh * 0.6;
  zoneIndex = 0;
  zones.forEach((z, i) => { if (line >= z.top) zoneIndex = i; });
  const z = zones[zoneIndex];
  // The 60% sight line cannot reach the first or last part of the document.
  const from = zoneIndex === 0 ? 0 : z.top - vh * 0.6;
  const to = zoneIndex === zones.length - 1 ? geo.max : zones[zoneIndex + 1].top - vh * 0.6;
  depth = z.a + (z.b - z.a) * clamp((y - from) / (to - from));
  // Browser zoom rounds the page height, so the last pixel can be out of reach.
  if (geo.max - y <= 2) depth = MAX;
  const current = chapters.findLast(c => y >= c.start);
  if (current !== activeChapter) {
    activeChapter?.link.removeAttribute('aria-current');
    current?.link.setAttribute('aria-current', 'location');
    activeChapter = current;
  }
  updateDock(geo.max - y);
  depthOut.textContent = fmt.format(Math.round(depth)) + ' m';
  nameOut.textContent = z.name;
  pips.forEach((p, i) => { p.classList.toggle('on', i < zoneIndex); p.classList.toggle('here', i === zoneIndex); });
  if (zoneIndex > lastZone && lively()) pips[zoneIndex]?.animate([{ scale: '1' }, { scale: '1.7' }, { scale: '1' }], { duration: 260, easing: EASE_OUT });
  lastZone = zoneIndex;
  // Fixed layers get their own writes: no inherited variables, no page-wide restyle.
  vignette.style.opacity = (depth / MAX).toFixed(3);
  const youY = clamp(geo.root(y), 0.02, 0.97) * rulerH;
  you.style.transform = `translateY(${youY.toFixed(1)}px) translateY(-50%)`;
  // A tick steps aside while the marker sits on it, so the two never overprint.
  ticks.forEach(([t, top]) => t.classList.toggle('under', Math.abs(top - youY) < 14));
  if (html.classList.contains('no-sdt')) {
    fallback.forEach(([el, f]) => setP(el, clamp(f()(y))));
    zones.forEach(z => setP(z.el, clamp((y + vh - z.top) / (z.h + vh))));
  }
  // The lamp rides with the hull, including the run in to the berth, so it is
  // measured after the hull has moved.
  if (dark && zoneIndex === zones.length - 1) {
    const r = sub.getBoundingClientRect(), o = dark.getBoundingClientRect();
    const at = `${Math.round(r.left + r.width * (0.5 + 0.1 * facing) - o.left)}px ${Math.round(r.top + r.height * 0.5 - o.top)}px`;
    if (at !== lamp) { lamp = at; const [x, y2] = at.split(' '); dark.style.setProperty('--lx', x); dark.style.setProperty('--ly', y2); }
  }
}

// Sonar lock: each key phrase lights up once, when it is comfortably in view.
const marks = $$('mark');
const lock = (el, wait = 0) => { if (el.classList.contains('locked')) return; el.style.setProperty('--wait', wait + 's'); el.classList.add('locked'); };
const spotter = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach((e, i) => {
  spotter.unobserve(e.target);
  // The opening waits for the console to power up.
  lock(e.target, i * 0.18 + (performance.now() < 1500 ? 0.8 : 0));
}), { rootMargin: '0px 0px -6% 0px', threshold: 1 });
marks.forEach(el => spotter.observe(el));

let queued = false;
const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { measure(); update(); resize(); });
// Late fonts can reflow a chapter after load without resizing the viewport.
const layout = new ResizeObserver(() => { measure(); update(); });
zones.forEach(z => layout.observe(z.el));

console.log('%c amahi.dev %c you found the engine room. the sub, the sonar and this page: github.com/amahi2001/portfolio',
  'background:#ffd08b;color:#071b2d;font-weight:700', 'color:#a7f8dc');

// ── Ambient water, drawn as pixel art ───────────────────────────────────
// Effects render into a small buffer on the same grid as the scenery, then
// scale up with hard pixels. A colour pass holds bubbles, snow and plankton;
// a light pass is added on top with a screen blend. Fades and glows use
// ordered (Bayer) dithering and stepped falloff instead of alpha and blur.
// Buffer, dithering and glow approach adapted from Sprite Fusion's
// pixel-art-vfx (MIT, Copyright (c) 2026 Hugo Duprez; see /assets/licenses).
const hex = h => { const v = parseInt(h.slice(1), 16); return (255 << 24) | ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255); };
const C = {
  hi: hex('#f4fffb'), lit: hex('#bff8e8'), rim: hex('#67c9c4'), shade: hex('#2c7f92'),
  snow: ['#4f7f8c', '#6f9ea5', '#93bfbd'].map(hex),
  core: hex('#effffb'), glow: hex('#4de3ff'), dim: hex('#1e6e86'),
  sun: hex('#bff8e8'), warm: hex('#ffd08b'), dock: hex('#7dffc8'),
  silt: ['#8aa0b4', '#b8c8d4', '#6f8296'].map(hex),
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
const TAU = Math.PI * 2;

class Buf {
  constructor(cls) {
    this.cv = document.createElement('canvas');
    this.cv.className = 'fx ' + cls; this.cv.setAttribute('aria-hidden', 'true');
    this.ctx = this.cv.getContext('2d');
  }
  size(w, h, s) {
    this.w = this.cv.width = w; this.h = this.cv.height = h;
    this.cv.style.width = w * s + 'px'; this.cv.style.height = h * s + 'px';
    this.img = this.ctx.createImageData(w, h); this.d = new Uint32Array(this.img.data.buffer);
  }
  clear() { this.d.fill(0); }
  flush() { this.ctx.putImageData(this.img, 0, 0); }
  i(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x; }
  set(x, y, c) { const i = this.i(x, y); if (i >= 0) this.d[i] = c; }
  dot(x, y, c, a = 1) { const px = Math.floor(x), py = Math.floor(y); if (a >= 1 || a > bayer(px, py)) this.set(px, py, c); }
  add(x, y, c, k) {
    const i = this.i(x, y); if (i < 0) return;
    const d = this.d[i];
    const r = Math.min(255, (d & 255) + (c & 255) * k), g = Math.min(255, ((d >>> 8) & 255) + ((c >>> 8) & 255) * k), b = Math.min(255, ((d >>> 16) & 255) + ((c >>> 16) & 255) * k);
    this.d[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  // Quadratic falloff, quantised into four steps so the halo reads as bands.
  glow(cx, cy, r, c, k) {
    if (r < 1 || k <= 0.01) return;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, q = dx * dx + dy * dy;
        if (q >= 1) continue;
        const f = 1 - Math.sqrt(q);
        this.add(x, y, c, Math.ceil(f * f * 4) / 4 * k);
      }
  }
}

const col = new Buf('color'), light = new Buf('light');
let S = 3, BW = 0, BH = 0;
function resize() {
  // One effect pixel ≈ one scenery pixel: the backgrounds are 512×341 art pixels.
  S = Math.min(6, Math.max(2, Math.round(Math.max(innerWidth / 512, innerHeight / 341))));
  BW = Math.ceil(innerWidth / S); BH = Math.ceil(innerHeight / S);
  col.size(BW, BH, S); light.size(BW, BH, S);
}

const rand = (a, b) => a + Math.random() * (b - a);
const box = el => { const r = el.getBoundingClientRect(); return { x: r.left / S, y: r.top / S, w: r.width / S, h: r.height / S, on: r.bottom > 0 && r.top < innerHeight }; };
const angler = $('.abyss .creature'), berth = $('.berth img');
const snow = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() < 0.3 ? 1 : Math.random() < 0.5 ? 0.6 : 0.35, seed: rand(0, 100), c: Math.floor(rand(0, 3)) }));
const plankton = Array.from({ length: 30 }, () => ({ x: Math.random(), y: Math.random(), per: rand(1.8, 3.6), ph: Math.random(), seed: rand(0, 100) }));
let bubbles = [], pops = [], rings = [], silt = [], spray = [], litUntil = new Map(), wasUnder = null, flash = 0;
let pointer = { x: -1e4, y: -1e4 }, lastY = scrollY, vel = 0, t = 0, t0 = performance.now(), docked = false, thumped = false, spawnAcc = 0;

function drawBubble(b) {
  const r = b.r, cx = b.x, cy = b.y;
  if (r < 0.9) return col.set(cx, cy, r < 0.7 ? C.rim : C.lit);
  if (r < 1.5) {
    const x = Math.floor(cx), y = Math.floor(cy);
    col.set(x, y, C.hi); col.set(x + 1, y, C.lit); col.set(x, y + 1, C.rim); col.set(x + 1, y + 1, C.shade);
    return light.glow(cx + 0.5, cy + 0.5, 3, C.lit, 0.12);
  }
  const sq = 0.1 * Math.sin(b.ph * 2) + b.wob * 0.25, rx = r * (1 + sq), ry = r * (1 - sq);
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.hypot(dx, dy) * r;
      if (d > r + 0.5) continue;
      const lit = (-dx - dy) / Math.SQRT2 / Math.max(0.01, d / r);
      if (d > r - 0.6) col.set(x, y, lit > 0.45 ? C.lit : lit < -0.55 ? C.shade : C.rim);
      else if (bayer(x, y) < 0.12) col.set(x, y, C.shade);
    }
  col.set(Math.round(cx - rx * 0.45), Math.round(cy - ry * 0.45), C.hi);
  if (r >= 2.5) col.set(Math.round(cx - rx * 0.45) + 1, Math.round(cy - ry * 0.45), C.lit);
  light.glow(cx, cy, r * 2.4 + 2, C.rim, 0.14);
}

// Slanted shafts: a 1-D intensity along the slant, dithered against the grid.
const shaftRow = new Float32Array(4096);
function drawShafts(sun, top) {
  const n = BW + BH;
  for (let u = 0; u < n; u++) {
    const v = Math.sin(u * 0.045 + t * 0.35) + Math.sin(u * 0.019 - t * 0.21 + 1.7) * 0.8 + Math.sin(u * 0.11 + t * 0.6) * 0.25;
    shaftRow[u] = Math.max(0, v - 0.55) * 0.9;
  }
  const y0 = Math.max(0, Math.ceil(top)), yMax = Math.floor(BH * 0.95);
  for (let y = y0; y < yMax; y++) {
    const fall = sun * (1 - (y - y0) / Math.max(1, yMax - y0));
    for (let x = 0; x < BW; x++) {
      // Three flat bands, dithered only where one band meets the next.
      const k = shaftRow[x + Math.floor((y - y0) * 0.42)] * fall * 2.2, b = bayer(x, y) * 0.22;
      if (k > 0.66 + b) light.add(x, y, C.sun, 0.13);
      else if (k > 0.36 + b) light.add(x, y, C.sun, 0.08);
      else if (k > 0.12 + b) light.add(x, y, C.sun, 0.04);
    }
  }
}

const RING_SPEED = 150;
const effects = new Set();
function play(el, frames, options) {
  const animation = el.animate(frames, options);
  effects.add(animation);
  animation.onfinish = () => effects.delete(animation);
}

let dockTimer;
function cancelEffects() {
  clearTimeout(dockTimer);
  for (const animation of effects) animation.cancel();
  effects.clear();
  for (const el of litUntil.keys()) el.classList.remove('sonar-lit');
  litUntil.clear();
  rings.length = silt.length = flash = 0;
}

function updateDock(remaining) {
  // A small bounce at the bottom should not re-arm the landing.
  const landed = remaining <= (docked ? 12 : 2);
  if (landed === docked) return;
  docked = landed;
  sub.classList.toggle('landed', landed);
  if (!landed) cancelEffects();
  else if (lively()) dockTimer = setTimeout(dock, 350);
}

let lastPing = 0;
function ping() {
  if (!lively()) return;
  // One ping per recoil, so mashing the key or the hull can't restart it mid-squash.
  const now = performance.now();
  if (now - lastPing < 300) return;
  lastPing = now;
  const s = box(sub), cx = s.x + s.w * 0.5, cy = s.y + s.h * 0.5;
  // Hull recoil: squash on the pulse, overshoot, settle.
  play(sub, [{ scale: '1' }, { scale: '1.08 0.92' }, { scale: '0.97 1.04' }, { scale: '1' }], { duration: 300, easing: EASE_OUT });
  rings.push({ x: cx, y: cy, r: 2, k: 0 });
  // Sonar shows the whole room for a moment, then the dark closes back in.
  if (dark && zoneIndex === zones.length - 1) play(dark, [{ opacity: 0.2, offset: 0 }], { duration: 1600, easing: 'ease-in' });
  // Each creature lights when the ring front reaches it, nearest first.
  for (const el of $$('.creature, .berth img')) {
    const b = box(el);
    if (!b.on) continue;
    const reach = Math.max(0, Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) - Math.min(b.w, b.h) * 0.3);
    litUntil.set(el, t + Math.min(1.4, reach / RING_SPEED) + 0.9);
  }
  // Key phrases flare as the ring passes over them.
  for (const el of marks) {
    const b = box(el);
    if (!b.on) continue;
    lock(el);
    play(el, [{ color: '#f4fffb', textShadow: '0 0 14px #a7f8dc', offset: 0 }], {
      delay: Math.min(1.4, Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) / RING_SPEED) * 1000, duration: 900, easing: 'ease-out' });
  }
}
sonar.addEventListener('click', ping);
addEventListener('pointerdown', e => {
  const r = sub.getBoundingClientRect();
  if (e.clientX > r.left - 12 && e.clientX < r.right + 12 && e.clientY > r.top - 12 && e.clientY < r.bottom + 12) ping();
});
addEventListener('pointermove', e => { pointer = { x: e.clientX / S, y: e.clientY / S }; }, { passive: true });
addEventListener('keydown', e => { if (!e.repeat && (e.key === 'p' || e.key === 'P') && !e.metaKey && !e.ctrlKey && !e.altKey && !/input|textarea/i.test(e.target.tagName)) ping(); });

function splash(x, y, w) {
  // Two fans of spray. Heights are relative to the moving waterline.
  spray = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const spread = i / 11;
      spray.push({ x: x + side * w * rand(0.39, 0.5), y: 0,
        vx: side * (14 + 48 * spread), vy: -(88 - 38 * spread + rand(-7, 7)) });
    }
  }
  for (let i = 0; i < 16; i++) bubbles.push({ x0: x + rand(-10, 10), x: x, y: y + rand(2, 14), r: rand(0.6, 2.4), vy: -rand(4, 14), ph: rand(0, TAU), wob: 1, top: y + 1 });
}

// Docking is the end of the dive: silt kicks up off the deck, the scene
// takes a small decaying thump, the berth lamp lights, and the email
// button pops once. Juice sized to a large event, but no flashing.
function dock() {
  if (!docked || !lively()) return;
  const s = box(sub), floor = s.y + s.h * 0.92;
  for (let i = 0; i < 44; i++) {
    const dir = i % 2 ? 1 : -1, sp = rand(8, 34);
    silt.push({ x: s.x + s.w * (0.5 + dir * rand(0.1, 0.45)), y: floor, vx: dir * sp, vy: -rand(6, 22), life: 1, max: rand(1.1, 2), c: Math.floor(rand(0, 3)), s: Math.random() < 0.4 ? 2 : 1 });
  }
  // The thump and the email pop land once per visit; re-docking only stirs silt.
  if (!thumped) {
    thumped = true;
    const frames = [];
    for (let i = 0; i <= 12; i++) { const k = (1 - i / 12) ** 2 * 4; frames.push({ translate: `${(k * Math.sin(i * 1.7)).toFixed(1)}px ${(k * Math.sin(i * 2.3)).toFixed(1)}px` }); }
    for (const el of $$('.abyss .ocean, .berth, .traveler')) play(el, frames, { duration: 420, easing: 'linear' });
    play($('.contact .button'), [{ scale: '1' }, { scale: '1.07' }, { scale: '1' }], { duration: 480, delay: 650, easing: EASE_BACK });
  }
  flash = 1;
  dockTimer = setTimeout(ping, 450);
}

function step(dt) {
  t += dt;
  const y = scrollY; vel = vel * 0.9 + ((y - lastY) / S) * 0.1; lastY = y;
  if (solid) facing = solid.pose(dt, clamp(geo.launch(y)), clamp(geo.dock(y)), geo.root(y), vel);
  const s = box(sub), tail = { x: s.x + s.w * (0.5 - 0.44 * facing), y: s.y + s.h * 0.56 };

  // Bubbles: a steady trickle from the propeller, more when the sub moves.
  spawnAcc += dt * (4 + Math.min(16, Math.abs(vel) * 0.9));
  for (; spawnAcc > 1; spawnAcc--) {
    const r = Math.random() < 0.6 ? rand(0.6, 1.5) : rand(1.5, 2.8);
    bubbles.push({ x0: tail.x + rand(-1, 1), x: tail.x, y: tail.y + rand(-1, 1), r, vy: -(8 + 6 * r), ph: rand(0, TAU), wob: 0, top: Math.max(waterline() + 1, tail.y - rand(24, 90)) });
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.vy += (-(10 + 7 * b.r) - b.vy) * Math.min(1, dt * 3);
    b.y += b.vy * dt - vel * 0.15;
    b.ph += dt * (4 + 2 / b.r);
    b.x0 -= dt * 3;
    b.x = b.x0 + Math.sin(b.ph) * (0.5 + b.r * 0.8);
    b.r = Math.min(3.5, b.r + dt * 0.15);
    b.wob *= 1 - Math.min(1, dt * 4);
    b.top = Math.max(b.top, waterline() + 1);
    if (b.y < b.top || b.y < -4) { pops.push({ x: b.x, y: b.y, r: b.r, k: 0 }); bubbles.splice(i, 1); }
  }
  for (let i = 0; i < bubbles.length; i++) {
    const a = bubbles[i]; if (a.r < 1) continue;
    for (let j = i + 1; j < bubbles.length; j++) {
      const b = bubbles[j];
      if (b.r < 1 || Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 0.75) continue;
      a.r = Math.cbrt(a.r ** 3 + b.r ** 3); a.wob = 1; bubbles.splice(j--, 1);
    }
  }
  pops = pops.filter(p => (p.k += dt / (p.r > 4 ? 0.6 : 0.22)) < 1);
  rings = rings.filter(r => { r.r += dt * RING_SPEED; r.k += dt / 1.5; return r.k < 1; });
  for (const p of snow) { p.y += dt * (0.004 + 0.004 * p.z); p.x += Math.sin(t * 0.3 + p.seed) * 0.00004; }
  for (const p of plankton) { p.y -= dt * 0.002; p.x += Math.sin(t * 0.2 + p.seed) * 0.00005; }
  // Launch: the first time the hull drops through the harbor surface, it splashes.
  const wl = waterline(), under = s.y + s.h * 0.3 > wl;
  if (wasUnder === false && under && vel > 0) splash(s.x + s.w * 0.5, wl, s.w);
  wasUnder = under;
  for (let i = spray.length - 1; i >= 0; i--) {
    const p = spray[i];
    p.vy += dt * 150;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y >= 0) spray.splice(i, 1);
  }
  for (let i = silt.length - 1; i >= 0; i--) {
    const p = silt[i];
    const damping = 1 - dt * 2.2;
    p.vx *= damping; p.vy = p.vy * damping + dt * 6; p.x += p.vx * dt; p.y += p.vy * dt;
    if ((p.life -= dt / p.max) <= 0) silt.splice(i, 1);
  }
  flash = Math.max(0, flash - dt * 4);
}

const waterline = () => (innerHeight * 0.47 - scrollY) / S;
function draw() {
  col.clear(); light.clear();
  const d = depth / MAX, sY = scrollY / S, wl = waterline();

  const sun = clamp(1 - depth / 200) * skyLight;
  if (sun > 0) drawShafts(sun, wl + 1);

  // Marine snow sinks; nearer flakes drift faster with the scroll.
  // A flake over text reads as stray punctuation, so it passes behind.
  // The margin covers the two-pixel arms of a plankton sparkle.
  const text = lines.map(r => ({ x: r.x / S, y: r.y / S - sY, w: r.w / S, h: r.h / S })).filter(r => r.y + r.h > 0 && r.y < BH).concat($$('.facts').map(box));
  const behind = (x, y) => text.some(r => x > r.x - 5 && x < r.x + r.w + 4 && y > r.y - 4 && y < r.y + r.h + 3);
  const snowShow = 0.35 + d * 0.5;
  for (const p of snow) {
    const x = Math.floor((((p.x % 1) + 1) % 1) * BW), y = Math.floor(((((p.y - sY * 0.35 * p.z / BH) % 1) + 1) % 1) * BH);
    const tw = Math.sin(t * 1.3 + p.seed);
    if (y < wl + 2) continue;
    if (bayer(x, y) > snowShow * (0.55 + 0.3 * tw) * (0.5 + p.z * 0.5) || behind(x, y)) continue;
    col.set(x, y, tw > 0.9 ? C.lit : C.snow[p.c]);
    if (p.z === 1 && tw > 0.3) col.set(x, y + 1, C.snow[0]);
  }

  for (const b of bubbles) drawBubble(b);
  for (const p of spray) {
    const y = wl + p.y;
    // A short tail shows the direction of travel even in a single frame.
    for (let j = 4; j > 0; j--) {
      const x = p.x - p.vx * j * 0.012, tailY = Math.min(wl, y - p.vy * j * 0.012);
      col.set(x, tailY, C.rim); col.set(x + 1, tailY, C.lit);
    }
    col.set(p.x, y, C.hi); col.set(p.x + 1, y, C.hi);
  }
  for (const p of silt) {
    const a = p.life * 1.4;
    col.dot(p.x, p.y, C.silt[p.c], a);
    if (p.s === 2) { col.dot(p.x + 1, p.y, C.silt[p.c], a); col.dot(p.x, p.y + 1, C.silt[p.c], a); col.dot(p.x + 1, p.y + 1, C.silt[p.c], a); }
  }
  for (const p of pops) {
    if (p.k < 0) continue;
    const r = p.r + 1 + p.k * 3;
    for (let a = 0; a < TAU; a += 0.5 / r) if (Math.sin(a) < 0.2) col.dot(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.5, p.k < 0.5 ? C.hi : C.lit, 1 - p.k);
  }

  // Bioluminescence below 900 m: pulses, a four-point flare at the peak,
  // brighter near the pointer.
  const bio = clamp((depth - 900) / 600);
  if (bio > 0) {
    const x0 = innerWidth < 760 ? 0.8 : 0.52;
    for (const p of plankton) {
      const x = (x0 + (((p.x % 1) + 1) % 1) * (1 - x0)) * BW, y = ((((p.y - sY * 0.12 / BH) % 1) + 1) % 1) * BH;
      const u = (t / p.per + p.ph) % 1, near = clamp(1 - Math.hypot(x - pointer.x, y - pointer.y) / 40);
      const pulse = Math.min(1, ((u < 0.6 ? Math.pow(Math.sin((u / 0.6) * Math.PI), 0.7) : 0) + near) * bio);
      const px = Math.round(x), py = Math.round(y);
      if (behind(px, py)) continue;
      col.dot(px, py, pulse > 0.25 ? C.core : C.dim, 0.4 + bio * 0.6);
      if (pulse > 0.5) col.set(px + 1, py, C.glow);
      if (pulse > 0.6) { const a = (pulse - 0.6) * 2.5; col.dot(px, py - 2, C.glow, a); col.dot(px, py + 2, C.glow, a); col.dot(px - 2, py, C.glow, a); col.dot(px + 2, py, C.glow, a); }
      if (pulse > 0.3) light.glow(x, y, 3 + pulse * 3, C.glow, 0.45 * pulse);
    }
  }

  // Lamps: the sub's porthole warms up with depth, the lure and the
  // station glow when in view.
  const s = box(sub);
  if (d > 0.05) light.glow(s.x + s.w * (0.5 + 0.28 * facing), s.y + s.h * 0.5, s.w * 0.45 + 6 * d, C.glow, 0.18 * d);
  if (angler) { const a = box(angler); if (a.on) { const k = 0.35 + 0.25 * Math.sin(t * 2.1); light.glow(a.x + a.w * 0.928, a.y + a.h * 0.235, 10, C.warm, k); light.glow(a.x + a.w * 0.928, a.y + a.h * 0.235, 3, C.hi, k); } }
  if (berth) {
    const b = box(berth);
    if (b.on) {
      light.glow(b.x + b.w * 0.74, b.y + b.h * 0.52, b.w * 0.16, C.warm, 0.16);
      if (docked) light.glow(b.x + b.w * 0.905, b.y + b.h * 0.05, 8 + flash * 10, C.dock, 0.45 + 0.15 * Math.sin(t * 3) + flash * 0.4);
    }
  }
  for (const [el, until] of litUntil) {
    if (t > until) { el.classList.remove('sonar-lit'); litUntil.delete(el); continue; }
    if (until - t > 0.9) continue;
    if (!el.classList.contains('sonar-lit')) el.classList.add('sonar-lit');
    const b = box(el), k = clamp((until - t) / 0.9);
    light.glow(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 0.6, C.rim, 0.3 * k);
  }

  // Sonar: a dithered ring with a trailing echo, sparks along the front.
  for (const r of rings) {
    const fade = 1 - r.k;
    for (let a = 0; a < TAU; a += 0.7 / r.r) {
      const x = r.x + Math.cos(a) * r.r, y = r.y + Math.sin(a) * r.r;
      col.dot(x, y, r.k < 0.3 ? C.hi : C.lit, fade);
      const ex = r.x + Math.cos(a) * (r.r - 4), ey = r.y + Math.sin(a) * (r.r - 4);
      col.dot(ex, ey, C.rim, fade * 0.45);
    }
    for (let a = (t * 0.7) % 0.6; a < TAU; a += 0.6) light.glow(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, 4, C.lit, 0.35 * fade);
  }

  col.flush(); light.flush();
}

let running = false, start = null;
measure(); update();
function frame(now) {
  step(Math.min(0.05, (now - t0) / 1000)); t0 = now;
  draw();
  running = !document.hidden && !html.classList.contains('still') && requestAnimationFrame(frame);
}
if (!reduce) {
  resize();
  document.body.append(col.cv, light.cv);
  start = () => { if (!running && !document.hidden) { t0 = performance.now(); running = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', start);
  start();
  // The body is decoration on top of decoration, so it loads once the page is quiet.
  (window.requestIdleCallback ?? setTimeout)(() => import('./sub-3d.ts').then(m => m.solidSub(sub)).then(s => { solid = s; s.show(); }).catch(() => {}));
}
