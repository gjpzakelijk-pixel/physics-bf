// Small browser helpers for drills: spoken commands and beeps. Both fail silently where unsupported.
let ctx: AudioContext | null = null;

export function beep(freq = 880, ms = 160, vol = 0.25) {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    const c = ctx!;
    if (c.state === 'suspended') c.resume();
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + ms / 1000 + 0.02);
  } catch { /* no audio */ }
}

/** Must be called from a user gesture once on iOS so later sounds/speech are allowed. */
export function unlockAudio() { beep(440, 20, 0.0001); try { window.speechSynthesis?.speak(new SpeechSynthesisUtterance(' ')); } catch { /* ignore */ } }

export function speak(text: string, locale: 'en' | 'nl') {
  try {
    const s = window.speechSynthesis; if (!s) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale === 'nl' ? 'nl-NL' : 'en-GB'; u.rate = 1.1;
    s.speak(u);
  } catch { /* no speech */ }
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pickOne = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
