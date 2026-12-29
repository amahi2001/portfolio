// The sonar's voice: a soft ping, then an answer from each animal the ring reaches.
// Only a deliberate ping makes a sound. The sub's own pings stay silent.

import type { Animal } from './contacts.ts';

/** Pitches in Hz spread evenly over `secs`. `wobble` bends the pitch, `notes` repeats the call. */
interface Voice { type: OscillatorType; hz: number[]; secs: number; gain: number; notes?: number; wobble?: number }
const PING: Voice = { type: 'sine', hz: [1240, 1180, 1170], secs: 1.1, gain: .05 };
const VOICES: Record<Animal, Voice> = {
  Turtle: { type: 'triangle', hz: [420, 260], secs: .09, gain: .06, notes: 2 },
  Whale: { type: 'sine', hz: [130, 235, 175, 110], secs: 1.7, gain: .08, wobble: 5 },
  Oarfish: { type: 'sine', hz: [880, 1320, 1760], secs: .16, gain: .022, notes: 4 },
  Angler: { type: 'sawtooth', hz: [92, 70, 58], secs: .9, gain: .022, wobble: 9 },
  Octopus: { type: 'sine', hz: [240, 520], secs: .13, gain: .05, notes: 3 },
  Crab: { type: 'square', hz: [1500, 900], secs: .03, gain: .015, notes: 3 },
};

let ctx: AudioContext | undefined, rest: ReturnType<typeof setTimeout>, quiet = 0;
/** Returns when the last note ends. */
function say(ctx: AudioContext, v: Voice, start: number) {
  for (let n = 0; n < (v.notes ?? 1); n++) {
    const at = start + n * v.secs * 1.5, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = v.type;
    osc.frequency.setValueAtTime(v.hz[0], at);
    v.hz.slice(1).forEach((hz, i) => osc.frequency.exponentialRampToValueAtTime(hz, at + v.secs * (i + 1) / (v.hz.length - 1)));
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(v.gain, at + Math.min(.12, v.secs * .2));
    gain.gain.exponentialRampToValueAtTime(.0001, at + v.secs);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + v.secs);
    if (!v.wobble) continue;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = v.wobble;
    depth.gain.value = v.hz[0] * .05;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(at);
    lfo.stop(at + v.secs);
  }
  return start + v.secs * (1 + 1.5 * ((v.notes ?? 1) - 1));
}

/** Call from a press: browsers only allow sound after one. */
export function sonar(replies: { name: Animal; after: number }[]) {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  // iOS suspends the context when the page goes to the background.
  if (ctx.state !== 'running') void ctx.resume();
  const now = ctx.currentTime;
  // A second ping can end before a whale is done answering the first.
  quiet = Math.max(quiet, say(ctx, PING, now), ...replies.map(({ name, after }) => say(ctx!, VOICES[name], now + after)));
  // An idle context still costs power, so let it sleep once the last reply has faded.
  clearTimeout(rest);
  rest = setTimeout(() => void ctx?.suspend(), (quiet - now) * 1000 + 300);
}

export function hush() {
  clearTimeout(rest);
  void ctx?.close();
  ctx = undefined;
  quiet = 0;
}
