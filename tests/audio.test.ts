// Audio policy: external music must keep playing (iOS audio session) and preferences must apply.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
const sess = { type: 'auto' };
Object.defineProperty(globalThis, 'navigator', { value: { audioSession: sess, userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 }, configurable: true });

test('default: music allowed → ambient session (mixes with Spotify / Apple Music)', async () => {
  const a = await import('../src/lib/audio/audio');
  assert.deepEqual(a.getAudioPrefs(), a.DEFAULT_AUDIO);
  a.applyBaseSession(); assert.equal(sess.type, 'ambient');
});

test('ducking: transient during a signal, back to ambient afterwards', async () => {
  const a = await import('../src/lib/audio/audio');
  a.duckFor(0.1); assert.equal(sess.type, 'transient');
  await new Promise(r => setTimeout(r, 800)); assert.equal(sess.type, 'ambient');
});

test('"together without lowering" never ducks; music off → exclusive playback', async () => {
  const a = await import('../src/lib/audio/audio');
  a.setAudioPrefs({ duck: false }); a.duckFor(1); assert.equal(sess.type, 'ambient');
  a.setAudioPrefs({ allowMusic: false }); assert.equal(sess.type, 'playback');
  a.duckFor(1); assert.equal(sess.type, 'playback');
  a.setAudioPrefs({ allowMusic: true, duck: true }); assert.equal(sess.type, 'ambient');
});

test('volume and sound toggles; persisted per device', async () => {
  const a = await import('../src/lib/audio/audio');
  a.setAudioPrefs({ volume: 140 }); assert.equal(a.getAudioPrefs().volume, 100);
  a.setAudioPrefs({ volume: 40 }); assert.equal(a.soundGain(), 0.4);
  a.setAudioPrefs({ sounds: false }); assert.equal(a.soundGain(), 0);
  a.setAudioPrefs({ voice: false }); assert.equal(a.voiceOn(), false);
  assert.equal(JSON.parse(store['physics-bf:audio']).volume, 40);
  assert.ok(a.isIos());
});
