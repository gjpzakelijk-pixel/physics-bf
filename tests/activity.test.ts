// Activity engine tests. All tracks here are synthetic TEST fixtures — never shown as user data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptFix, bestEfforts, distanceToRoute, elevation, enrich, haversine, splits, summarize, applyPrivacyZones, fmtPace } from '../src/lib/activity/geo';
import { parseGpx, toGpx, parseTcx, toTcx, toCsv, parseCsv, parseFit, AppleHealthParser, parseGpxRoute, routeToGpx } from '../src/lib/activity/formats';
import { estimateMaxHr, roundStats, timeInZones, zoneModel, zoneOf, edwardsTrimp } from '../src/lib/activity/hr';
import { readiness, insights, loadItems, loadTrend, dayKey } from '../src/lib/activity/load';
import { buildActivity, isDuplicate } from '../src/lib/activity/build';
import { parseHeartRate } from '../src/lib/activity/ble';
import { defaultActivitySettings, type Activity, type DailyMetric, type Sample } from '../src/lib/activity/types';
import type { Profile } from '../src/lib/engine/types';

const profile = { age: 30, weightKg: 75 } as Profile;
/** Straight-line synthetic run: `km` at `pace` s/km, 1 Hz, optional HR. */
function track(km: number, pace: number, hr?: (t: number) => number, lat0 = 52.0, lon0 = 5.0): Sample[] {
  const n = Math.round(km * pace), out: Sample[] = [];
  const mPerDegLat = 111195;
  for (let t = 0; t <= n; t++) out.push({ t, lat: lat0 + ((t / pace) * 1000) / mPerDegLat, lon: lon0, alt: 10, acc: 6, hr: hr?.(t) });
  return out;
}

test('geo: distance, filtering, pace formatting', () => {
  assert.ok(Math.abs(haversine(52, 5, 52.01, 5) - 1112) < 3);
  assert.equal(acceptFix(undefined, { t: 0, lat: 52, lon: 5, acc: 50 }, 'run').reason, 'accuracy');
  assert.equal(acceptFix({ t: 0, lat: 52, lon: 5 }, { t: 1, lat: 52.001, lon: 5, acc: 5 }, 'run').reason, 'jump'); // 111 m in 1 s
  assert.ok(acceptFix({ t: 0, lat: 52, lon: 5 }, { t: 1, lat: 52.00003, lon: 5, acc: 5 }, 'run').ok);
  assert.equal(fmtPace(299.6), '5:00');
});

test('metrics: distance, splits, best efforts, moving time', () => {
  const s = summarize({ sport: 'run', weightKg: 75 }, track(5.2, 300));
  assert.ok(Math.abs(s.distanceM - 5200) < 15, `${s.distanceM}`);
  const sp = splits(s.samples);
  assert.equal(sp.filter(x => x.d === 1000).length, 5);
  for (const x of sp.filter(x => x.d === 1000)) assert.ok(Math.abs(x.sec - 300) <= 2, `${x.sec}`);
  const be = bestEfforts(s.samples);
  assert.ok(Math.abs(be['5000'] - 1500) <= 3 && Math.abs(be['1000'] - 300) <= 2);
  assert.ok(Math.abs(s.movingSec - 1560) < 15);
  assert.ok(s.calories > 300 && s.calories < 500, `${s.calories} kcal (estimated)`);
  assert.equal(s.gps, 'good');
});

test('elevation ignores noise but counts real climbs', () => {
  const noisy = Array.from({ length: 100 }, (_, t) => ({ t, alt: 10 + (t % 2 ? 1 : -1) }));
  assert.equal(elevation(noisy).gain, 0);
  const climb = Array.from({ length: 50 }, (_, t) => ({ t, alt: 10 + t * 0.5 }));
  assert.ok(elevation(climb).gain >= 21);
});

test('GPX, TCX and CSV round-trip keep route and heart rate', () => {
  const samples = enrich(track(1, 300, t => 140 + (t % 10)));
  const a = { name: 'Test', startedAt: '2026-12-01T08:00:00.000Z', sport: 'run', samples, durationSec: 300, distanceM: 1000 };
  const g = parseGpx(toGpx(a));
  assert.equal(g.sport, 'run'); assert.equal(g.samples.length, samples.length); assert.equal(g.samples[5].hr, samples[5].hr);
  assert.ok(Math.abs(g.samples[100].lat! - samples[100].lat!) < 1e-6);
  const t = parseTcx(toTcx(a));
  assert.equal(t.samples.length, samples.length); assert.equal(t.samples[42].hr, samples[42].hr); assert.equal(t.startedAt, a.startedAt);
  const c = parseCsv(toCsv(a));
  assert.equal(c.samples.length, samples.length); assert.equal(c.samples[7].hr, samples[7].hr);
  const route: [number, number][] = [[52, 5], [52.01, 5.01]];
  assert.deepEqual(parseGpxRoute(routeToGpx('r', route)), route);
});

test('privacy zones hide points near home; off-route distance', () => {
  const samples = track(1, 300);
  const hidden = applyPrivacyZones(samples, [{ lat: 52, lon: 5, radiusM: 200 }]);
  assert.ok(hidden.slice(0, 50).every(s => s.lat == null) && hidden[200].lat != null);
  assert.ok(Math.abs(distanceToRoute(52.005, 5.001, [[52, 5], [52.01, 5]]) - 68.5) < 2);
});

/** Minimal FIT writer for tests (record + session + compressed timestamps). */
function fitFile(points: { ts: number; lat: number; lon: number; hr: number; alt: number }[], sport: number): ArrayBuffer {
  const bytes: number[] = [];
  const u8 = (x: number) => bytes.push(x & 0xff);
  const u16 = (x: number) => { u8(x); u8(x >> 8); };
  const u32 = (x: number) => { u16(x & 0xffff); u16((x >>> 16) & 0xffff); };
  // definition local 0: record
  u8(0x40); u8(0); u8(0); u16(20); u8(5);
  [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [3, 1, 0x02], [2, 2, 0x84]].forEach(([n, s, b]) => { u8(n); u8(s); u8(b); });
  const semi = 2 ** 31 / 180;
  points.forEach((p, i) => {
    if (i % 2 === 1) { // compressed-timestamp header for odd samples (local 0, 5-bit offset)
      u8(0x80 | (p.ts & 0x1f)); u32(p.ts); u32(Math.round(p.lat * semi)); u32(Math.round(p.lon * semi)); u8(p.hr); u16((p.alt + 500) * 5);
    } else { u8(0x00); u32(p.ts); u32(Math.round(p.lat * semi)); u32(Math.round(p.lon * semi)); u8(p.hr); u16((p.alt + 500) * 5); }
  });
  // session: local 1, fields: sport(5) enum, total_distance(9) uint32
  u8(0x41); u8(0); u8(0); u16(18); u8(2); u8(5); u8(1); u8(0x00); u8(9); u8(4); u8(0x86);
  u8(0x01); u8(sport); u32(123400);
  const header = [14, 0x20, 0x08, 0x00, ...[bytes.length, bytes.length >> 8, bytes.length >> 16, bytes.length >> 24].map(x => x & 0xff), 0x2e, 0x46, 0x49, 0x54, 0, 0];
  const out = new Uint8Array(header.length + bytes.length + 2); out.set(header); out.set(bytes, 14);
  return out.buffer;
}

test('FIT import (Garmin/COROS/Polar export) incl. compressed timestamps', () => {
  const base = 1_100_000_000;
  // (the compressed header recomputes ts from the previous one, the extra uint32 is the record's own timestamp field)
  const pts = Array.from({ length: 20 }, (_, i) => ({ ts: base + i, lat: 52 + i * 0.0001, lon: 5, hr: 120 + i, alt: 3 }));
  const f = parseFit(fitFile(pts, 1));
  assert.equal(f.sport, 'run'); assert.equal(f.samples.length, 20);
  assert.equal(f.samples[19].hr, 139); assert.equal(f.samples[19].t, 19);
  assert.ok(Math.abs(f.samples[10].lat! - 52.001) < 1e-6); assert.ok(Math.abs(f.samples[0].alt! - 3) < 0.3);
  assert.equal(f.distanceM, 1234);
  assert.equal(f.startedAt, new Date((base + 631065600) * 1000).toISOString());
});

test('Apple Health export.xml: streamed daily aggregates, sleep stages (estimated) and workouts', () => {
  const xml = `<HealthData>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-12-10 08:00:00 +0100" endDate="2026-12-10 08:10:00 +0100" value="1200"/>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2026-12-10 18:00:00 +0100" endDate="2026-12-10 18:10:00 +0100" value="800"/>
<Record type="HKQuantityTypeIdentifierRestingHeartRate" unit="count/min" startDate="2026-12-10 07:00:00 +0100" endDate="2026-12-10 07:00:00 +0100" value="52"/>
<Record type="HKQuantityTypeIdentifierHeartRateVariabilitySDNN" unit="ms" startDate="2026-12-10 03:00:00 +0100" endDate="2026-12-10 03:00:00 +0100" value="60"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" startDate="2026-12-09 23:30:00 +0100" endDate="2026-12-10 02:30:00 +0100" value="HKCategoryValueSleepAnalysisAsleepCore"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" startDate="2026-12-10 02:30:00 +0100" endDate="2026-12-10 03:30:00 +0100" value="HKCategoryValueSleepAnalysisAsleepDeep"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" startDate="2026-12-10 03:30:00 +0100" endDate="2026-12-10 07:00:00 +0100" value="HKCategoryValueSleepAnalysisAsleepREM"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" startDate="2026-12-09 23:00:00 +0100" endDate="2026-12-10 07:10:00 +0100" value="HKCategoryValueSleepAnalysisInBed"/>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2020-01-01 08:00:00 +0100" endDate="2020-01-01 08:10:00 +0100" value="99999"/>
<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Apple Watch" startDate="2026-12-10 17:00:00 +0100" endDate="2026-12-10 17:31:00 +0100">
 <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="x" endDate="x" average="151.2" minimum="90" maximum="178" unit="count/min"/>
 <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="x" endDate="x" sum="5.1" unit="km"/>
 <WorkoutRoute sourceName="Apple Watch"><FileReference path="/workout-routes/route_2026-12-10_5.00pm.gpx"/></WorkoutRoute>
</Workout>
</HealthData>`;
  const p = new AppleHealthParser('2025-12-01');
  for (let i = 0; i < xml.length; i += 37) p.push(xml.slice(i, i + 37)); // arbitrary chunk boundaries
  const r = p.result();
  const get = (t: string) => r.metrics.find(m => m.type === t && m.date === '2026-12-10')?.value;
  assert.equal(get('steps'), 2000); assert.equal(get('resting_hr'), 52); assert.equal(get('hrv'), 60);
  assert.equal(get('sleep_min'), 450); assert.equal(get('sleep_deep_min'), 60); assert.equal(get('sleep_rem_min'), 210);
  assert.equal(r.metrics.find(m => m.type === 'sleep_deep_min')!.quality, 'estimated');
  assert.ok(!r.metrics.some(m => m.date.startsWith('2020')), 'old data skipped');
  assert.equal(r.workouts.length, 1);
  assert.deepEqual({ ...r.workouts[0], device: undefined }, { sport: 'run', startedAt: '2026-12-10T16:00:00.000Z', durationSec: 1830, avgHr: 151, maxHr: 178, distanceM: 5100, device: undefined, routeFile: '/workout-routes/route_2026-12-10_5.00pm.gpx' });
});

test('heart-rate zones (estimated max), time in zone, rounds and recovery', () => {
  assert.equal(estimateMaxHr(30), 187);
  const m = zoneModel({ method: 'max' }, 30);
  assert.ok(m.estimatedMax);
  assert.equal(zoneOf(150, m), 4); assert.equal(zoneOf(80, m), 0);
  const k = zoneModel({ method: 'reserve', max: 190, rest: 50 }, 30);
  assert.equal(k.bounds[2], 148);
  const samples: Sample[] = Array.from({ length: 600 }, (_, t) => ({ t, hr: t % 240 < 180 ? 170 : 130 })); // 3 min work / 1 min rest
  const tz = timeInZones(samples, m);
  assert.equal(tz.reduce((a, b) => a + b, 0), 599);
  assert.ok(edwardsTrimp(tz) > 30);
  const rs = roundStats(samples, 2, 180, 60, m, [7, 8]);
  assert.equal(rs[0].avgHr, 170); assert.equal(rs[0].recovery, 40); assert.equal(rs[1].rpe, 8);
});

test('BLE heart-rate measurement parsing (8- and 16-bit, RR intervals)', () => {
  assert.deepEqual(parseHeartRate(new DataView(new Uint8Array([0x00, 72]).buffer)).bpm, 72);
  const r = parseHeartRate(new DataView(new Uint8Array([0x11, 0x2c, 0x01, 0x00, 0x04]).buffer));
  assert.equal(r.bpm, 300); assert.deepEqual(r.rr, [1000]);
});

test('activities: build, PR eligibility and de-duplication', () => {
  const a = buildActivity({ sport: 'run', startedAt: '2026-12-01T08:00:00Z', source: 'gps', samples: track(3, 300), weightKg: 75, locale: 'nl' });
  assert.ok(a.quality.prEligible && a.isPrivate && a.distanceM > 2990);
  assert.ok(a.samples.length < 1000);
  const b = buildActivity({ sport: 'run', startedAt: '2026-12-01T08:01:00Z', source: 'gpx', samples: track(3, 300), weightKg: 75, locale: 'nl' });
  assert.equal(isDuplicate(b, [a])?.id, a.id);
  const c = buildActivity({ sport: 'ride', startedAt: '2026-12-01T08:01:00Z', source: 'gpx', samples: track(3, 120), weightKg: 75, locale: 'nl' });
  assert.equal(isDuplicate(c, [a]), undefined);
});

test('readiness needs ≥ 3 data sources and compares with personal baseline', () => {
  const now = new Date('2026-12-14T09:00:00');
  const day = (i: number) => dayKey(new Date(now.getTime() - i * 864e5));
  const m: DailyMetric[] = [];
  const add = (type: DailyMetric['type'], i: number, value: number) => m.push({ id: type + i, date: day(i), type, value, unit: '', source: 'apple_health', quality: 'imported' });
  for (let i = 1; i <= 20; i++) { add('resting_hr', i, 52 + (i % 3)); add('hrv', i, 60 + (i % 5)); add('sleep_min', i, 450); }
  assert.equal(readiness(m.filter(x => x.type === 'sleep_min'), [], [], now).score, null);
  add('resting_hr', 0, 53); add('hrv', 0, 62); add('sleep_min', 0, 460);
  const good = readiness(m, [], [], now);
  assert.ok(good.score! >= 65, `${good.score}`); assert.ok(good.missing.includes('load'));
  const bad = [...m.filter(x => x.date !== day(0))];
  bad.push({ id: 'r', date: day(0), type: 'resting_hr', value: 64, unit: '', source: 'apple_health', quality: 'imported' },
    { id: 'h', date: day(0), type: 'hrv', value: 35, unit: '', source: 'apple_health', quality: 'imported' },
    { id: 's', date: day(0), type: 'sleep_min', value: 300, unit: '', source: 'apple_health', quality: 'imported' });
  const r = readiness(bad, [], ['2026-12-16'], now);
  assert.ok(r.score! < good.score! - 25 && ['reduce', 'light', 'rest'].includes(r.advice!));
  assert.equal(r.competitionSoon, true);
});

test('coach insights only from real measurements: aerobic efficiency & hard streak', () => {
  const s = defaultActivitySettings();
  const now = new Date('2026-12-14T12:00:00Z');
  const runs: Activity[] = Array.from({ length: 6 }, (_, i) => buildActivity({ sport: 'run', startedAt: new Date(now.getTime() - (12 - i * 2) * 864e5).toISOString(), source: 'gps',
    samples: track(5, 300, () => (i < 3 ? 160 : 152)), weightKg: 75, locale: 'nl' }));
  const notes = insights(runs, [], [], [], profile, s, now);
  assert.ok(notes.some(n => n.key === 'ins.aerobic_up' && n.params!.bpm === 8));
  assert.equal(insights([], [], [], [], profile, s, now).length, 0, 'no data → no claims');
  const hard = Array.from({ length: 3 }, (_, i) => ({ ...buildActivity({ sport: 'run', startedAt: new Date(now.getTime() - i * 864e5).toISOString(), source: 'gps', samples: track(8, 270), weightKg: 75, locale: 'nl' }), rpe: 9 }));
  assert.equal(loadTrend(loadItems(hard, [], profile, s), now).hardStreak, 3);
  assert.ok(insights(hard, [], [], [], profile, s, now).some(n => n.key === 'ins.hard_streak'));
});
