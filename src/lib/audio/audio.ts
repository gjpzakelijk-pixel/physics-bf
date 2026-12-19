'use client';
// Physics BF audio policy — one place that decides how the app's sounds coexist with the user's own music
// (Spotify, Apple Music, SoundCloud, YouTube Music…). Device-level preference (localStorage), no account linking.
//
// Why: an app that plays through an <audio> element or puts iOS in the 'playback' audio session takes exclusive
// audio focus and stops other apps' music. Physics BF therefore plays signals through Web Audio with the iOS
// audio session set to 'ambient' (mixes with other apps) and, for ducking, briefly to 'transient' (other audio is
// lowered while a signal plays, then restored by the OS). Android Chrome does not take audio focus for Web Audio,
// so music keeps playing there; the system TTS voice may duck it briefly.

export interface AudioPrefs {
  sounds: boolean;     // training sounds (gong, countdown, warnings, start/end)
  volume: number;      // 0–100, volume of training sounds and voice
  voice: boolean;      // spoken instructions
  allowMusic: boolean; // keep external music playing
  duck: boolean;       // lower music during signals (true) or play together without lowering (false)
}
export const DEFAULT_AUDIO: AudioPrefs = { sounds: true, volume: 90, voice: true, allowMusic: true, duck: true };
const KEY = 'physics-bf:audio';
let prefs: AudioPrefs | null = null;
const subs = new Set<() => void>();

export function getAudioPrefs(): AudioPrefs {
  if (prefs) return prefs;
  let saved: Partial<AudioPrefs> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* storage unavailable */ }
  prefs = { ...DEFAULT_AUDIO, ...saved };
  return prefs;
}
export function setAudioPrefs(patch: Partial<AudioPrefs>) {
  prefs = { ...getAudioPrefs(), ...patch, volume: Math.max(0, Math.min(100, Math.round(patch.volume ?? getAudioPrefs().volume))) };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
  applyBaseSession();
  subs.forEach(f => f());
}
export function subscribeAudio(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
export const soundGain = () => { const p = getAudioPrefs(); return p.sounds ? p.volume / 100 : 0; };
export const voiceOn = () => getAudioPrefs().voice;

// ── iOS / Safari audio session (Safari 16.4+; ignored by other browsers) ──
type SessionType = 'auto' | 'ambient' | 'playback' | 'transient' | 'transient-solo';
const session = () => (typeof navigator !== 'undefined' ? (navigator as Navigator & { audioSession?: { type: SessionType } }).audioSession : undefined);
const setType = (t: SessionType) => { try { const s = session(); if (s && s.type !== t) s.type = t; } catch { /* unsupported */ } };
export const sessionSupported = () => !!session();

/** Call before creating/resuming an AudioContext. */
export function applyBaseSession() { setType(getAudioPrefs().allowMusic ? 'ambient' : 'playback'); }

let restore: ReturnType<typeof setTimeout> | undefined;
/** Lower other apps' music while a signal of `sec` seconds plays (iOS); afterwards the OS restores the volume. */
export function duckFor(sec: number) {
  const p = getAudioPrefs();
  if (!p.allowMusic || !p.duck || !session()) return;
  setType('transient');
  clearTimeout(restore);
  restore = setTimeout(() => setType('ambient'), Math.max(0.4, sec) * 1000 + 300);
}

/** Rough speaking time, used to keep music ducked while the voice talks. */
export const speechSec = (text: string) => Math.min(12, 0.6 + text.split(/\s+/).length * 0.42);

// ── one shared AudioContext for short clips (AI voice replies) without taking audio focus ──
let clipCtx: AudioContext | null = null;
let clipSrc: AudioBufferSourceNode | null = null;
/** Plays an audio file (mp3) through Web Audio so external music keeps playing. Returns false if not possible. */
export async function playClip(data: ArrayBuffer): Promise<boolean> {
  try {
    const A = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return false;
    applyBaseSession();
    clipCtx = clipCtx && clipCtx.state !== 'closed' ? clipCtx : new A();
    if (clipCtx.state !== 'running') await clipCtx.resume();
    const buf = await clipCtx.decodeAudioData(data.slice(0));
    stopClip();
    const g = clipCtx.createGain(); g.gain.value = Math.max(0.2, getAudioPrefs().volume / 100);
    const s = clipCtx.createBufferSource(); s.buffer = buf; s.connect(g).connect(clipCtx.destination);
    duckFor(buf.duration); s.start(); clipSrc = s;
    return true;
  } catch { return false; }
}
export function stopClip() { try { clipSrc?.stop(); } catch { /* already stopped */ } clipSrc = null; }

export const isIos = () => typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
