// Interval engine + BLE sensor parser tests (synthetic fixtures only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_PRESETS, addTime, advance, buildTimeline, cuesOf, dueCues, fmtClock, newCueState, next, pause, prevRound, remaining, restartRound, resume,
  roundStatsFromMarks, sessionElapsed, sessionRemaining, sessionTotals, skipRest, startClock, totalSec, type CueId, type Mark, type TimerConfig,
} from '../src/lib/activity/interval';
import { RevCounter, parseCsc, parseCyclingPower, parseIndoorBike, parseWeight } from '../src/lib/activity/sensors';
import { zoneModel } from '../src/lib/activity/hr';
import type { Sample } from '../src/lib/activity/types';

const cfg = (o: Partial<TimerConfig> = {}): TimerConfig => ({ prepSec: 10, warmupSec: 300, cooldownSec: 300, blockRestSec: 0, autoAdvance: true,
  blocks: [{ id: 'a', name: '', rounds: 12, workSec: 180, restSec: 60 }], ...o });
const prefs = { warn30: true, warn10: true, countWork: true };

/** Simulate a whole session at `stepMs` resolution and collect all cues with their session time. */
function run(c: TimerConfig, stepMs = 100) {
  const ph = buildTimeline(c);
  let k = startClock(ph, 0, c.autoAdvance);
  const st = newCueState(), log: { t: number; id: CueId; phase: number }[] = [];
  for (let now = 0; now <= (totalSec(ph) + 2) * 1000; now += stepMs) {
    k = advance(k, now);
    for (const q of dueCues(k, now, st, prefs)) log.push({ t: now / 1000, id: q.id, phase: q.phase });
    if (k.done) break;
  }
  return { ph, k, log };
}

test('acceptance scenario: 10 s prep + 5 min warm-up + 12×3 min / 1 min rest + 5 min cool-down = 57:10', () => {
  const ph = buildTimeline(cfg());
  assert.equal(totalSec(ph), 57 * 60 + 10);
  assert.equal(ph.filter(p => p.kind === 'work').length, 12);
  assert.equal(ph.filter(p => p.kind === 'rest').length, 11);       // no rest after the last round
  assert.equal(ph[ph.length - 2].kind, 'work');
  assert.equal(ph[ph.length - 2].lastWork, true);
  assert.equal(fmtClock(totalSec(ph)), '57:10');
});

test('every cue fires exactly once, at the right moment, without double gongs', () => {
  const { log, k } = run(cfg());
  assert.ok(k.done);
  const keys = log.map(x => `${x.phase}:${x.id}`);
  assert.equal(new Set(keys).size, keys.length, 'no duplicates');
  const starts = log.filter(x => x.id === 'start_work');
  assert.equal(starts.length, 12);
  assert.equal(starts[0].t, 310);                                        // gong exactly when round 1 starts
  assert.ok(starts.every((s, i) => Math.abs(s.t - (310 + i * 240)) < 0.11), 'start gongs every 4 min');
  assert.equal(log.filter(x => x.id === 'end_work').length, 11);
  assert.equal(log.filter(x => x.id === 'final').length, 1);
  assert.equal(log.find(x => x.id === 'final')!.t, 310 + 11 * 240 + 180);
  // clapper at 10 s left in every round and before every round (warm-up + 11 rests)
  assert.equal(log.filter(x => x.id === 'clap10').length, 12 + 12);
  // 3-2-1 before round 1 comes from the warm-up
  const w = log.filter(x => x.phase === 1 && x.id.startsWith('count')).map(x => x.t);
  assert.deepEqual(w, [307, 308, 309]);
  // no "end_work" gong at the same moment as a "start_work" gong
  for (const e of log.filter(x => x.id === 'end_work')) assert.ok(!starts.some(s => Math.abs(s.t - e.t) < 0.5));
  assert.equal(log.filter(x => x.id === 'complete').length, 1);
  assert.equal(log[log.length - 1].id, 'complete');
});

test('15-second rounds: fast check of transitions and warnings', () => {
  const { log } = run(cfg({ prepSec: 5, warmupSec: 0, cooldownSec: 0, blocks: [{ id: 'a', name: '', rounds: 3, workSec: 15, restSec: 15 }] }));
  const ids = log.map(x => x.id);
  assert.deepEqual(ids.slice(0, 5), ['start_prep', 'count3', 'count2', 'count1', 'start_work']);
  assert.equal(ids.filter(x => x === 'start_work').length, 3);
  assert.equal(ids.filter(x => x === 'clap10').length, 3 + 2);
  assert.equal(ids[ids.length - 1], 'final');
  assert.ok(!ids.includes('warn30'));
});

test('no drift: phases end exactly at their scheduled times even with irregular ticks', () => {
  const ph = buildTimeline(cfg({ warmupSec: 0, cooldownSec: 0, prepSec: 0 }));
  let k = startClock(ph, 1_000_000);
  let now = 1_000_000;
  while (now < 1_000_000 + 4000 * 1000) { now += 337 + Math.floor(Math.random() * 900); k = advance(k, now); if (k.done) break; }
  assert.ok(k.done);
  assert.equal(k.doneAt, 1_000_000 + totalSec(ph) * 1000);
});

test('background: returning after 2 minutes shows the right time and plays nothing late', () => {
  const ph = buildTimeline(cfg({ prepSec: 0, warmupSec: 0, cooldownSec: 0 }));
  let k = startClock(ph, 0); const st = newCueState();
  k = advance(k, 1000); dueCues(k, 1000, st, prefs);
  k = advance(k, 200_500);                                               // 3:20 later → in the rest after round 1
  assert.equal(k.idx, 1);
  assert.ok(Math.abs(remaining(k, 200_500) - 39.5) < 1e-6);
  assert.deepEqual(dueCues(k, 200_500, st, prefs), []);                  // end gong + rest start were missed → not replayed late
});

test('pause / resume / add time / skip rest / previous and restart round', () => {
  const ph = buildTimeline(cfg({ prepSec: 0, warmupSec: 0, cooldownSec: 0 }));
  let k = startClock(ph, 0);
  k = pause(k, 50_000);
  assert.equal(remaining(k, 500_000), 130);                              // frozen while paused
  k = resume(k, 80_000);
  assert.equal(remaining(k, 80_000), 130);
  assert.equal(sessionElapsed(k, 80_000), 50);
  k = addTime(k, 30, 80_000); assert.equal(remaining(k, 80_000), 160);
  k = addTime(k, -500, 80_000); assert.equal(remaining(k, 80_000), 1);    // never below 1 s
  k = advance(k, 81_000); assert.equal(ph[k.idx].kind, 'rest');
  k = skipRest(k, 82_000); assert.equal(ph[k.idx].kind, 'work'); assert.equal(ph[k.idx].round, 2);
  k = prevRound(k, 83_000); assert.equal(ph[k.idx].round, 1);            // <5 s in → previous round
  k = advance(k, 100_000);
  k = restartRound(k, 100_000); assert.equal(remaining(k, 100_000), 180);
  assert.equal(Math.round(sessionRemaining(k, 100_000)), 12 * 180 + 11 * 60);
});

test('restarting a round replays its start gong once', () => {
  const ph = buildTimeline(cfg({ prepSec: 0, warmupSec: 0, cooldownSec: 0 }));
  let k = startClock(ph, 0); const st = newCueState();
  assert.deepEqual(dueCues(advance(k, 0), 0, st, prefs).map(q => q.id), ['start_work']);
  k = advance(k, 20_000); dueCues(k, 20_000, st, prefs);
  k = restartRound(k, 20_000);
  assert.deepEqual(dueCues(k, 20_000, st, prefs).map(q => q.id), ['start_work']);
  assert.deepEqual(dueCues(k, 20_500, st, prefs), []);
});

test('manual mode waits at the end of each phase', () => {
  const ph = buildTimeline(cfg({ prepSec: 0, warmupSec: 0, cooldownSec: 0, autoAdvance: false }));
  let k = startClock(ph, 0, false);
  k = advance(k, 200_000);
  assert.equal(k.idx, 0); assert.ok(k.waiting); assert.equal(remaining(k, 200_000), 0);
  k = next(k, 210_000); assert.equal(k.idx, 1); assert.equal(remaining(k, 210_000), 60);
});

test('combined blocks, rest between blocks, and presets', () => {
  const ph = buildTimeline({ prepSec: 0, warmupSec: 0, cooldownSec: 0, blockRestSec: 90, autoAdvance: true,
    blocks: [{ id: 'a', name: 'A', rounds: 2, workSec: 30, restSec: 10 }, { id: 'b', name: 'B', rounds: 2, workSec: 20, restSec: 10 }] });
  assert.deepEqual(ph.map(p => `${p.kind}${p.dur}`), ['work30', 'rest10', 'work30', 'rest90', 'work20', 'rest10', 'work20']);
  const tabata = BUILTIN_PRESETS.find(p => p.id === 'tabata')!;
  assert.equal(totalSec(buildTimeline({ ...tabata.cfg, prepSec: 0 })), 8 * 20 + 7 * 10);
  const pro = BUILTIN_PRESETS.find(p => p.id === 'pro')!;
  assert.equal(buildTimeline(pro.cfg).filter(p => p.kind === 'work').length, 12);
  assert.equal(cuesOf(ph, 0, { warn30: true, warn10: true, countWork: false }).some(q => q.id === 'count3'), false);
});

test('per-round heart rate from recorded marks; gaps are reported, never filled', () => {
  const marks: Mark[] = [{ kind: 'work', round: 1, start: 0, end: 180 }, { kind: 'rest', round: 1, start: 180, end: 240 }, { kind: 'work', round: 2, start: 240, end: 420 }];
  const s: Sample[] = [];
  for (let t = 0; t < 420; t++) {
    if (t >= 300 && t < 330) continue;                                   // strap dropped out for 30 s in round 2
    const hr = t < 180 ? 120 + t / 3 : t < 240 ? 180 - (t - 180) * 0.6 : 150 + (t - 240) / 6;
    s.push({ t, hr: Math.round(hr) });
  }
  const r = roundStatsFromMarks(s, marks, zoneModel({ method: 'max', max: 195 }, 30), [7, 8]);
  assert.equal(r.length, 2);
  assert.equal(r[0].maxHr, 180); assert.equal(r[0].endHr, 180);
  assert.equal(r[0].hr30, 162); assert.equal(r[0].restEndHr, 145); assert.equal(r[0].recovery, 35);
  assert.equal(r[0].missingSec, 0); assert.equal(r[0].rpe, 7);
  assert.equal(r[1].missingSec, 30);
  assert.equal(r[1].hr30, undefined);                                    // no rest after last round
  assert.ok(r[0].intensity! > 70 && r[0].intensity! < 90);
  assert.deepEqual(sessionTotals(marks), { work: 360, rest: 60, warmup: 0, cooldown: 0, prep: 0 });
});

const dv = (bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
test('BLE sensor parsers: power, CSC, FTMS indoor bike, weight scale', () => {
  // power 250 W with crank data (flags 0x20): revs 100, time 1024/1024 s
  const p = parseCyclingPower(dv([0x20, 0x00, 250, 0, 100, 0, 0x00, 0x04]));
  assert.equal(p.power, 250); assert.deepEqual(p.crank, { revs: 100, time: 1 });
  const rc = new RevCounter(16);
  assert.equal(rc.rpm({ revs: 100, time: 1 }), undefined);
  assert.equal(Math.round(rc.rpm({ revs: 101.5 as any, time: 2 })!), 90);
  const roll = new RevCounter(16); roll.rpm({ revs: 65535, time: 63.5 }); assert.equal(Math.round(roll.rpm({ revs: 0, time: 0.1666 })!), 90); // roll-over
  const c = parseCsc(dv([0x03, 10, 0, 0, 0, 0x00, 0x04, 5, 0, 0x00, 0x08]));
  assert.deepEqual(c.wheel, { revs: 10, time: 1 }); assert.deepEqual(c.crank, { revs: 5, time: 2 });
  // FTMS: flags = cadence (0x04) + power (0x40); speed present (bit0 = 0): 30.00 km/h, cadence 85 rpm (170/2), 210 W
  const b = parseIndoorBike(dv([0x44, 0x00, 0xb8, 0x0b, 170, 0, 210, 0]));
  assert.deepEqual(b, { speedKmh: 30, cad: 85, pwr: 210 });
  assert.equal(parseWeight(dv([0x00, 0x98, 0x3a])), 75);                 // 15000 × 0.005 kg
  assert.equal(parseWeight(dv([0x00, 0xff, 0xff])), undefined);
  assert.equal(parseWeight(dv([0x01, 0x98, 0x3a])), 68);             // 150.00 lb
});
