// Round-timer audio: every sound is synthesised here (no third-party recordings, so no licence issues), rendered once
// into AudioBuffers with an OfflineAudioContext and played through one AudioContext → master gain → system output.
// Bluetooth speakers / AirPods / gym systems therefore work automatically: the OS routes the audio, no pairing in-app.
// Voice uses the device's own text-to-speech (no API calls). Everything fails silently where unsupported.
import type { CueId } from '@/lib/activity/interval';
import { applyBaseSession, duckFor, getAudioPrefs, soundGain, speechSec, voiceOn } from '@/lib/audio/audio';

export type SoundPack = 'classic' | 'fight' | 'digital' | 'soft';
export type SoundName = 'bell' | 'bell3' | 'clap3' | 'tick' | 'warn' | 'start_long' | 'blip';
export type AudioMode = 'sounds' | 'voice' | 'both';

const AC = () => (typeof window !== 'undefined' ? (window as any).AudioContext || (window as any).webkitAudioContext : undefined);
const OAC = () => (typeof window !== 'undefined' ? (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext : undefined);

let ctx: AudioContext | null = null;
function newContext(A: any) { ctx = new A(); master = ctx!.createGain(); master!.connect(ctx!.destination); master!.gain.value = gainNow(); }
/** Timer volume × the app-wide training-sound volume (Settings → Audio). */
const gainNow = () => (muted ? 0 : volume * soundGain());
let master: GainNode | null = null;
const cache = new Map<string, AudioBuffer>();
let volume = 0.9;
let muted = false;

/**
 * iOS routes Web Audio to the *ringer* channel by default, so the side silent switch mutes it completely.
 * 'playback' puts it on the media channel (audible in silent mode, but iOS pauses other music);
 * 'ambient' mixes with Spotify/Apple Music but obeys the silent switch. Safari 16.4+; ignored elsewhere.
 */
// The session type now follows the app-wide audio setting (applyBaseSession); kept for reference:
// 'playback' = exclusive (stops Spotify), 'ambient' = mixes with other apps.

/** Older iOS without navigator.audioSession: a looping silent <audio> element moves Web Audio to the media channel. */
let keepAlive: HTMLAudioElement | null = null;
function silentWav(): string {
  const n = 4000, b = new ArrayBuffer(44 + n), v = new DataView(b);
  const w = (o: number, str: string) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  let bin = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}
function startKeepAlive() {
  try {
    if (!keepAlive) { keepAlive = new Audio(silentWav()); keepAlive.loop = true; (keepAlive as any).playsInline = true; keepAlive.setAttribute('x-webkit-airplay', 'deny'); }
    keepAlive.play().catch(() => { /* needs a gesture; retried on next tap */ });
  } catch { /* ignore */ }
}
export function release() { try { keepAlive?.pause(); } catch { /* ignore */ } }

// ---------------------------------------------------------------- synthesis (offline render)

type Draw = (c: OfflineAudioContext, out: AudioNode) => void;
const SR = 44100;

async function render(seconds: number, draw: Draw): Promise<AudioBuffer | null> {
  const O = OAC(); if (!O) return null;
  const c: OfflineAudioContext = new O(1, Math.ceil(SR * seconds), SR);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -8; comp.ratio.value = 4; comp.connect(c.destination);
  draw(c, comp);
  return c.startRendering();
}

/** Metal bell: inharmonic partials with exponential decay + a short strike transient. */
function bell(c: OfflineAudioContext, out: AudioNode, t0: number, f0: number, decay: number, gain = 0.6, partials = [1, 2.32, 2.76, 4.07, 5.4, 6.8], beat = 1.5) {
  partials.forEach((r, k) => {
    for (const det of [0, beat]) {                       // two slightly detuned copies → shimmering beat like a real bell
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f0 * r + det;
      const a = (gain / (k + 1.2)) * (det ? 0.5 : 1);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay / (1 + k * 0.45));
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + decay + 0.05);
    }
  });
  noise(c, out, t0, 0.03, 3500, gain * 0.5, 2);           // hammer strike
}

function noise(c: OfflineAudioContext, out: AudioNode, t0: number, dur: number, freq: number, gain: number, q = 1) {
  const n = Math.ceil(SR * dur), b = c.createBuffer(1, n, SR), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  s.connect(f).connect(g).connect(out); s.start(t0);
}

/** Wooden clapper: two hardwood sticks — a bright noise crack plus a short resonant knock. */
function clap(c: OfflineAudioContext, out: AudioNode, t0: number, pitch = 1) {
  noise(c, out, t0, 0.05, 2600 * pitch, 1.6, 1.2);
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1150 * pitch, t0); o.frequency.exponentialRampToValueAtTime(700 * pitch, t0 + 0.05);
  g.gain.setValueAtTime(0.7, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.08);
}

function tone(c: OfflineAudioContext, out: AudioNode, t0: number, f: number, dur: number, type: OscillatorType = 'sine', gain = 0.5) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.005);
  g.gain.setValueAtTime(gain, t0 + dur - 0.02); g.gain.linearRampToValueAtTime(0, t0 + dur);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.01);
}

const RECIPES: Record<SoundPack, Record<SoundName, [number, Draw]>> = {
  classic: {
    bell: [3, (c, o) => bell(c, o, 0, 820, 2.8)],
    bell3: [4.2, (c, o) => { for (const t of [0, 0.7, 1.4]) bell(c, o, t, 820, 2.6, 0.5); }],
    clap3: [0.8, (c, o) => { for (const t of [0, 0.22, 0.44]) clap(c, o, t); }],
    tick: [0.25, (c, o) => { tone(c, o, 0, 1500, 0.13, 'triangle', 0.9); tone(c, o, 0, 3000, 0.06, 'sine', 0.25); }],
    warn: [0.6, (c, o) => { clap(c, o, 0, 0.85); }],
    start_long: [3, (c, o) => bell(c, o, 0, 820, 2.8)],
    blip: [0.15, (c, o) => tone(c, o, 0, 1200, 0.06, 'sine', 0.4)],
  },
  fight: {
    bell: [3.6, (c, o) => { bell(c, o, 0, 640, 3.4, 0.7, [1, 2.0, 2.92, 4.2, 5.5, 7.1, 8.9], 2.2); }],
    bell3: [5, (c, o) => { for (const t of [0, 0.85, 1.7]) bell(c, o, t, 640, 3.1, 0.6, [1, 2.0, 2.92, 4.2, 5.5, 7.1, 8.9], 2.2); }],
    clap3: [0.9, (c, o) => { for (const t of [0, 0.25, 0.5]) clap(c, o, t, 0.9); }],
    tick: [0.25, (c, o) => { tone(c, o, 0, 1300, 0.14, 'triangle', 0.9); tone(c, o, 0, 2600, 0.06, 'sine', 0.25); }],
    warn: [0.6, (c, o) => { clap(c, o, 0, 0.8); clap(c, o, 0.16, 0.8); }],
    start_long: [4.3, (c, o) => { bell(c, o, 0, 640, 3.4, 0.7, [1, 2.0, 2.92, 4.2, 5.5, 7.1, 8.9], 2.2); bell(c, o, 0.55, 640, 3.2, 0.6, [1, 2.0, 2.92, 4.2, 5.5, 7.1, 8.9], 2.2); }],
    blip: [0.15, (c, o) => tone(c, o, 0, 1000, 0.06, 'triangle', 0.45)],
  },
  // calm chimes for warm-up, stretching and recovery sessions
  soft: {
    bell: [1.6, (c, o) => { tone(c, o, 0, 1318, 0.05, 'sine', 0.35); bell(c, o, 0, 1318, 1.4, 0.35, [1, 2.0, 3.01], 0.8); }],
    bell3: [3, (c, o) => { for (const [t, f] of [[0, 1046], [0.45, 1318], [0.9, 1568]] as const) bell(c, o, t, f, 1.6, 0.32, [1, 2.0, 3.01], 0.8); }],
    clap3: [0.7, (c, o) => { for (const t of [0, 0.2, 0.4]) tone(c, o, t, 1760, 0.07, 'sine', 0.35); }],
    tick: [0.25, (c, o) => tone(c, o, 0, 1175, 0.12, 'sine', 0.6)],
    warn: [0.5, (c, o) => tone(c, o, 0, 1568, 0.12, 'sine', 0.35)],
    start_long: [1.8, (c, o) => { bell(c, o, 0, 1046, 1.5, 0.35, [1, 2.0, 3.01], 0.8); bell(c, o, 0.18, 1568, 1.5, 0.3, [1, 2.0, 3.01], 0.8); }],
    blip: [0.2, (c, o) => tone(c, o, 0, 1318, 0.08, 'sine', 0.3)],
  },
  digital: {
    bell: [0.8, (c, o) => tone(c, o, 0, 1400, 0.7, 'square', 0.22)],
    bell3: [2, (c, o) => { for (const t of [0, 0.55, 1.1]) tone(c, o, t, 1400, 0.4, 'square', 0.22); }],
    clap3: [0.7, (c, o) => { for (const t of [0, 0.2, 0.4]) tone(c, o, t, 2000, 0.1, 'square', 0.2); }],
    tick: [0.25, (c, o) => tone(c, o, 0, 1500, 0.14, 'square', 0.35)],
    warn: [0.5, (c, o) => { tone(c, o, 0, 1600, 0.12, 'square', 0.2); tone(c, o, 0.2, 1600, 0.12, 'square', 0.2); }],
    start_long: [0.8, (c, o) => tone(c, o, 0, 1600, 0.7, 'square', 0.22)],
    blip: [0.15, (c, o) => tone(c, o, 0, 1800, 0.05, 'square', 0.18)],
  },
};

/** Which sound each cue plays per pack. Start of a round = bell (fight night: double bell), end = bell, final = 3 bells. */
const CUE_SOUND: Record<CueId, SoundName | null> = {
  start_work: 'start_long', end_work: 'bell', final: 'bell3', complete: 'bell3', warn30: 'warn', clap10: 'clap3',
  count3: 'tick', count2: 'tick', count1: 'tick', start_rest: null, start_prep: 'blip', start_warmup: 'blip', start_cooldown: 'blip',
};
export const soundOf = (cue: CueId) => CUE_SOUND[cue];

async function buffer(pack: SoundPack, name: SoundName) {
  const k = `${pack}:${name}`;
  if (cache.has(k)) return cache.get(k)!;
  const [len, draw] = RECIPES[pack][name];
  const b = await render(len, draw);
  if (b) cache.set(k, b);
  return b;
}

/** Call from the Start tap (user gesture): creates/resumes the audio context and pre-renders the pack. */
export async function unlock(pack: SoundPack, _mixWithMusic = false) {
  const A = AC(); if (!A) return false;
  // app-wide setting decides: mix with the user's music (default) or exclusive playback
  const mixWithMusic = getAudioPrefs().allowMusic;
  applyBaseSession();
  if (!mixWithMusic) startKeepAlive(); else release();
  if (!ctx || (ctx.state as string) === 'closed') newContext(A);
  master!.gain.value = gainNow();
  if (ctx!.state !== 'running') {
    // iOS home-screen apps sometimes leave the context 'interrupted' and resume() never settles → start a fresh one
    const ok = await Promise.race([ctx!.resume().then(() => true, () => false), new Promise<boolean>(r => setTimeout(() => r(false), 800))]);
    if (!ok || (ctx!.state as string) !== 'running') { try { ctx!.close(); } catch { /* ignore */ } newContext(A); try { await ctx!.resume(); } catch { /* ignore */ } }
  }
  // a silent buffer inside the gesture unlocks iOS output
  try { const s = ctx!.createBufferSource(); s.buffer = ctx!.createBuffer(1, 1, 22050); s.connect(master!); s.start(); } catch { /* ignore */ }
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* no speech */ }
  await Promise.all((Object.keys(RECIPES[pack]) as SoundName[]).map(n => buffer(pack, n)));
  return true;
}

/** Plays a sound now (or at `when` seconds from now). Returns its length in seconds. */
export async function play(pack: SoundPack, name: SoundName, when = 0) {
  if (!ctx || !master || !getAudioPrefs().sounds) return 0;
  master.gain.value = gainNow();
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch { return 0; } }
  const b = await buffer(pack, name); if (!b) return 0;
  duckFor(when + RECIPES[pack][name][0]);
  const s = ctx.createBufferSource(); s.buffer = b; s.connect(master); s.start(ctx.currentTime + when);
  return RECIPES[pack][name][0];
}

export function setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); if (master) master.gain.value = gainNow(); }
export function setMuted(m: boolean) { muted = m; if (master) master.gain.value = gainNow(); if (m) try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }
export const isMuted = () => muted;
export const audioState = () => ctx?.state ?? 'none';
export const audioSupported = () => !!AC();
export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

let speakTimer: ReturnType<typeof setTimeout> | undefined;
/** Speak after `delaySec` (so it doesn't talk over a gong); a newer phrase replaces a pending/older one. */
export function say(text: string, locale: 'en' | 'nl', delaySec = 0) {
  if (muted || !voiceOn() || !speechSupported()) return;
  clearTimeout(speakTimer);
  speakTimer = setTimeout(() => {
    try {
      const s = window.speechSynthesis; s.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = locale === 'nl' ? 'nl-NL' : 'en-GB'; u.rate = 1.05; u.volume = Math.max(0.2, volume * getAudioPrefs().volume / 100);
      duckFor(speechSec(text));
      const v = s.getVoices().find(x => x.lang?.toLowerCase().startsWith(locale)); if (v) u.voice = v;
      s.speak(u);
    } catch { /* no speech */ }
  }, delaySec * 1000);
}

export function vibrate(pattern: number | number[]) { try { (navigator as any).vibrate?.(pattern); } catch { /* iOS: not supported */ } }
export const vibrateSupported = () => typeof navigator !== 'undefined' && typeof (navigator as any).vibrate === 'function';
