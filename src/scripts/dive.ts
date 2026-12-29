// The dive: depth instruments and a scroll fallback. sky.ts keeps the clock and water.ts draws the effects.
// Everything here is decoration. The page reads the same without it.
import abyss from '../assets/abyss.webp?url';
import octopus from '../assets/octopus.webp?url';
import reef from '../assets/reef.webp?url';
import twilight from '../assets/twilight.webp?url';
import { contactLog, type Animal } from './contacts.ts';
import { horn, keepTime } from './sky.ts';
import { $, $$, clamp } from './util.ts';
import { startWater, type View } from './water.ts';

const html = document.documentElement;
html.classList.add('js');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), reduce = calm.matches;
// The two versions of the page are set up differently, so a reader who changes the setting mid-visit gets a fresh start.
calm.addEventListener('change', () => location.reload());
const scrub = !reduce && !CSS.supports('animation-timeline: view()');
html.classList.toggle('no-sdt', scrub);
keepTime();

// Hero name: letters bob independently, but assistive tech hears one word.
if (!reduce) {
  const h1 = $('h1'), text = h1.firstChild as Text, name = document.createElement('span');
  h1.setAttribute('aria-label', h1.textContent!);
  name.setAttribute('aria-hidden', 'true');
  let i = 0;
  name.append(...text.data.split(/( )/).map(word => {
    if (word === ' ') return word;
    const whole = document.createElement('span');
    whole.style.whiteSpace = 'nowrap';
    whole.append(...[...word].map(c => {
      const letter = document.createElement('span');
      letter.className = 'ch'; letter.style.setProperty('--i', String(i++)); letter.textContent = c;
      return letter;
    }));
    return whole;
  }));
  text.replaceWith(name);
  // The browser keeps restyling moving letters even far below the harbor, so they rest while out of view.
  new IntersectionObserver(([e]) => h1.classList.toggle('away', !e.isIntersecting)).observe(h1);
}

const zones = $$('.zone').map(el => {
  const [from, to] = el.dataset.depth!.split(' ').map(Number);
  return { el, scene: $('.ocean', el), name: el.dataset.name!, from, to, top: 0, height: 0 };
});
const MAX = zones.at(-1)!.to;
const depthOut = $('.sounder b').appendChild(new Text()), nameOut = $('.zone-name'), pips = $$('.pips i'), ruler = $('.ruler'), you = $('.you'), vignette = $('.vignette');
const chapters = $$<HTMLAnchorElement>('nav a').map(link => ({ link, el: $(link.hash), start: 0 }));
const helm = $('.helm'), sub = $('.sub'), surface = $('.surface'), dockRange = $('.docking-range');
const meters = new Intl.NumberFormat('en-US');
// Ruler ticks where each zone begins, plus the floor.
const ticks = [...zones.slice(1).map(z => z.from), MAX].map(m => {
  const el = document.createElement('span');
  el.className = 'tick'; el.textContent = meters.format(m) + ' m';
  ruler.append(el);
  return { el, at: 0 };
});

declare global { interface Window { umami?: { track(event: string, data: Record<string, string>): void } } }
const log = reduce ? undefined : contactLog($$('[data-animal]').map(el => el.dataset.animal as Animal));
const counted = new Set<string>();
let naming: ReturnType<typeof setTimeout>;
const view: View = {
  depth: 0, max: MAX, atBottom: false,
  onScreen(el) {
    const y = scrollY;
    return zones.some(z => z.top < y + vh && z.top + z.height > y && z.el.contains(el));
  },
  meet(el) {
    const name = el.dataset.animal as Animal;
    log?.(name);
    // The console names the animal for a moment, then goes back to the zone.
    nameOut.textContent = name;
    clearTimeout(naming);
    naming = setTimeout(() => { nameOut.textContent = zones[zone].name; }, 2400);
  },
  pinged() {
    // Counted once per zone, so holding the key down is not a flood of events.
    const { name } = zones[zone];
    if (counted.has(name)) return;
    counted.add(name);
    window.umami?.track('Sonar ping', { zone: name });
  },
  launch: () => 0, dock: () => 0, root: () => 0,
};
const water = reduce ? undefined : startWater(sub, view);
const ferry = $<HTMLButtonElement>('.ferry');
let lastHail = -Infinity;
ferry.addEventListener('click', () => {
  const now = performance.now();
  if (now - lastHail < 1200) return;
  lastHail = now;
  water?.hail(ferry);
  horn();
});

let vh = innerHeight, end = 1, rulerH = 0;
const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
function measure() {
  vh = innerHeight;
  end = Math.max(1, html.scrollHeight - vh);
  rulerH = ruler.clientHeight;
  for (const z of zones) { z.top = top(z.el); z.height = z.el.offsetHeight; }
  // Contact is too short to reach the reading position, so the end of the page counts too.
  for (const c of chapters) c.start = Math.min(top(c.el) - helm.offsetHeight - 24, end - 2);
  const sea = top(surface), left = sea + surface.offsetHeight - .04 * vh, deck = top(dockRange) - vh, run = dockRange.offsetHeight;
  view.root = y => y / end;
  view.launch = y => clamp((y - sea) / (left - sea));
  view.dock = y => clamp((y - deck) / run);
  water?.measure();
  ticks.forEach((t, i) => {
    const at = clamp(((zones[i + 1]?.top ?? end + vh * .6) - vh * .6) / end, .02, .97);
    t.at = at * rulerH; t.el.style.top = at * 100 + '%';
  });
}

// --p restyles every child of the element it's set on, so write only on change:
// zones above or below the viewport sit at 0 or 1 and are left alone.
const lastP = new Map<HTMLElement, string>();
const setP = (el: HTMLElement, p: number) => { const v = p.toFixed(4); if (lastP.get(el) !== v) { lastP.set(el, v); el.style.setProperty('--p', v); } };
const launch = $('.launch'), approach = $('.dock-approach'), berth = $('.berth'), progress = $('.progress'), dark = $('.dark');

let zone = -1, chapter: typeof chapters[number] | undefined, docked = false, lamp = '';
function update() {
  const y = clamp(scrollY, 0, end), line = y + vh * .6;
  const now = Math.max(0, zones.findLastIndex(z => line >= z.top)), z = zones[now], next = zones[now + 1];
  // The 60% sight line cannot reach the first or last part of the document.
  const from = now ? z.top - vh * .6 : 0, to = next ? next.top - vh * .6 : end;
  const previous = Math.round(view.depth);
  // Browser zoom rounds the page height, so the last pixel can be out of reach.
  view.depth = end - y <= 2 ? MAX : z.from + (z.to - z.from) * clamp((y - from) / (to - from));
  view.atBottom = !next;
  const depth = Math.round(view.depth);
  if (depth !== previous || zone < 0) depthOut.data = meters.format(depth) + ' m';
  if (now !== zone) {
    clearTimeout(naming);
    nameOut.textContent = z.name;
    pips.forEach((p, i) => { p.classList.toggle('on', i < now); p.classList.toggle('here', i === now); });
    if (now > zone && zone >= 0) water?.pop(pips[now]);
    zone = now;
  }
  const current = chapters.findLast(c => y >= c.start);
  if (current !== chapter) {
    chapter?.link.removeAttribute('aria-current');
    current?.link.setAttribute('aria-current', 'location');
    chapter = current;
  }
  // A small bounce at the bottom should not re-arm the landing.
  const landed = end - y <= (docked ? 12 : 2);
  if (landed !== docked) {
    docked = landed;
    sub.classList.toggle('landed', landed);
    water?.land(landed);
  }
  // Fixed layers get their own writes: no inherited variables, no page-wide restyle.
  vignette.style.opacity = (view.depth / MAX).toFixed(3);
  const at = clamp(view.root(y), .02, .97) * rulerH;
  you.style.transform = `translateY(${at.toFixed(1)}px) translateY(-50%)`;
  // A tick steps aside while the marker sits on it, so the two never overprint.
  for (const t of ticks) t.el.classList.toggle('under', Math.abs(t.at - at) < 14);
  if (scrub) {
    setP(launch, view.launch(y)); setP(approach, view.dock(y)); setP(berth, view.dock(y)); setP(progress, clamp(view.root(y)));
    for (const z of zones) setP(z.scene, clamp((y + vh - z.top) / (z.height + vh)));
  }
  // The lamp rides with the hull, including the run in to the berth, so it is
  // measured after the hull has moved.
  if (view.atBottom && !reduce) {
    const r = sub.getBoundingClientRect(), o = dark.getBoundingClientRect();
    const x = Math.round(r.left + r.width * (.5 + .1 * (water?.facing() ?? 1)) - o.left) + 'px', y = Math.round(r.top + r.height * .5 - o.top) + 'px';
    if (x + y !== lamp) { lamp = x + y; dark.style.setProperty('--lx', x); dark.style.setProperty('--ly', y); }
  }
}

// Still water: a per-visitor preference that pauses idle loops and effects.
const hold = $('.hold'), sonar = $<HTMLButtonElement>('.ping');
const setStill = (on: boolean) => {
  html.classList.toggle('still', on);
  const action = on ? 'Resume' : 'Pause';
  hold.title = action + ' animations';
  $('.word', hold).textContent = action;
  $('.glyph', hold).textContent = on ? '▶' : '❚❚';
  sonar.disabled = on;
  ferry.disabled = on && !reduce;
  water?.run(!on);
};
// Private windows can refuse storage. The switch still works for the visit.
const saved = () => { try { return localStorage.getItem('still') === '1'; } catch { return false; } };
hold.addEventListener('click', () => {
  const on = !html.classList.contains('still');
  setStill(on);
  try { localStorage.setItem('still', on ? '1' : '0'); } catch {}
});

// Scrolls and resizes share one pass per frame, so a burst of events measures the page once.
let queued = false, stale = false;
const refresh = (resized: boolean) => {
  stale ||= resized;
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; if (stale) { stale = false; measure(); } update(); });
};
setStill(saved()); measure(); update();
addEventListener('scroll', () => refresh(false), { passive: true });
addEventListener('resize', () => refresh(true));
// Late fonts can reflow a chapter after load without resizing the viewport.
const layout = new ResizeObserver(() => refresh(true));
for (const z of zones) layout.observe(z.el);

// Warm the scenery one zone below and above the reader. Those who stay in the harbor skip the deep water.
const scenery = [[], [reef], [twilight], reduce ? [abyss] : [abyss, octopus]];
addEventListener('scroll', () => {
  for (const near of [zone + 1, zone - 1]) for (const src of scenery[near]?.splice(0) ?? []) Object.assign(new Image(), { fetchPriority: 'low', src });
}, { passive: true });

console.log('%c amahi.dev %c you found the engine room. the sub, the sonar and this page: github.com/amahi2001/portfolio',
  'background:#ffd08b;color:#071b2d;font-weight:700', 'color:#a7f8dc');
