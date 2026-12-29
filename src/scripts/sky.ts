// The harbor keeps New York time: dawn, day, dusk (the art as drawn) or night.
import dawn from '../assets/surface-dawn.webp?url';
import day from '../assets/surface-day.webp?url';
import night from '../assets/surface-night.webp?url';
import { $ } from './util.ts';

/** The art that fades in over the dusk harbor, and how strong the light under water is. */
const SKIES = { dawn: { art: dawn, light: .7 }, day: { art: day, light: 1 }, dusk: { art: '', light: .8 }, night: { art: night, light: .3 } };
type Sky = keyof typeof SKIES;
const timeZone = 'America/New_York';
const localTime = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });

let sky: Sky | undefined, timer: ReturnType<typeof setTimeout>;
export const skyLight = () => SKIES[sky ?? 'dusk'].light;

// ponytail: sunrise and sunset are a cosine over the year, good to ~20 minutes;
// swap in a solar calculation if the sky ever needs to be exact.
function skyAt(now: Date): Sky {
  const nyc = Object.fromEntries(parts.formatToParts(now).map(p => [p.type, +p.value]));
  const hour = nyc.hour + nyc.minute / 60, winter = Math.cos(((nyc.month - 1) * 30.4 + nyc.day + 10) / 365 * Math.PI * 2);
  const sunrise = 6.35 + .95 * winter, sunset = 18.5 - 2 * winter;
  return hour < sunrise - .75 || hour >= sunset + .75 ? 'night' : hour < sunrise + 1 ? 'dawn' : hour < sunset - 1 ? 'day' : 'dusk';
}

// One short, brassy blast. Create the audio device only on a deliberate press.
export function horn() {
  if (!window.AudioContext) return;
  const ctx = new AudioContext(), gain = ctx.createGain(), now = ctx.currentTime;
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(.075, now + .06);
  gain.gain.linearRampToValueAtTime(.055, now + .46);
  gain.gain.exponentialRampToValueAtTime(.0001, now + 1.1);
  // Detuned reeds and a soft drop in pressure at the end of the blast.
  const wave = ctx.createPeriodicWave([0, 0, 0, 0, 0, 0], [0, 1, .65, .34, .15, .08]);
  for (const hz of [131, 133]) {
    const reed = ctx.createOscillator();
    reed.setPeriodicWave(wave);
    reed.frequency.setValueAtTime(hz, now + .44);
    reed.frequency.linearRampToValueAtTime(hz - 5, now + .72);
    reed.connect(gain);
    if (hz === 133) reed.onended = () => void ctx.close();
    reed.start(now);
    reed.stop(now + 1.1);
  }
}

export function keepTime() {
  const { dataset } = document.documentElement;
  // `?sky=night` previews a look.
  const asked = new URLSearchParams(location.search).get('sky') ?? '', preview = Object.hasOwn(SKIES, asked) ? asked as Sky : undefined;
  // The ferry's place on its 572 s crossing comes from the clock, so a reload does not reset it.
  $('.ferry').style.setProperty('--ferry-at', `${-(Date.now() / 1000 % 572)}s`);
  const tick = () => {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = new Date(), next = preview ?? skyAt(now);
    $('.clock').textContent = localTime.format(now);
    timer = setTimeout(tick, 60000 - now.getTime() % 60000);
    if (next === sky) return;
    sky = next;
    if (next === 'dusk') { delete dataset.sky; return; }
    const art = new Image();
    art.onload = () => { if (sky === next) dataset.sky = next; };
    art.src = SKIES[next].art;
  };
  document.addEventListener('visibilitychange', tick);
  tick();
}
