// Heart-rate zones, time in zone, HR-based training load and round recovery. Never used for diagnosis.
import type { ActivitySettings, RoundStat, Sample } from './types';

export interface ZoneModel { bounds: number[]; max: number; rest?: number; estimatedMax: boolean; method: 'max' | 'reserve' }

/** Tanaka et al. (2001): HRmax ≈ 208 − 0.7 × age. Clearly an estimate. */
export const estimateMaxHr = (age: number) => Math.round(208 - 0.7 * age);

/** 5 zones → 6 boundaries (bpm). %HRmax: 50/60/70/80/90/100. Reserve (Karvonen): rest + (max−rest) × same %. Custom zones win. */
export function zoneModel(s: ActivitySettings['hr'], age: number): ZoneModel {
  const estimatedMax = !s.max;
  const max = s.max ?? estimateMaxHr(age);
  if (s.zones && s.zones.length === 6) return { bounds: s.zones, max, rest: s.rest, estimatedMax, method: s.method };
  const pct = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
  const bounds = s.method === 'reserve' && s.rest ? pct.map(p => Math.round(s.rest! + (max - s.rest!) * p)) : pct.map(p => Math.round(max * p));
  return { bounds, max, rest: s.rest, estimatedMax, method: s.method };
}

/** 0 = below zone 1, 1..5 = zone. */
export function zoneOf(hr: number, m: ZoneModel): number {
  if (hr < m.bounds[0]) return 0;
  for (let z = 1; z <= 5; z++) if (hr < m.bounds[z]) return z;
  return 5;
}

/** Seconds per zone [z0..z5]. Gaps > 10 s (dropouts) are not counted. */
export function timeInZones(samples: Sample[], m: ZoneModel): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], dt = samples[i].t - a.t;
    if (a.hr == null || dt <= 0 || dt > 10) continue;
    out[zoneOf(a.hr, m)] += dt;
  }
  return out.map(Math.round);
}

/** Edwards TRIMP: minutes in zone × zone number (1..5). */
export const edwardsTrimp = (zoneSec: number[]) => Math.round(zoneSec.reduce((a, s, z) => a + (s / 60) * z, 0));

export function hrDropouts(samples: Sample[]): number {
  let n = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1].hr != null && samples[i].hr == null) n++;
  return n;
}

/** Per-round statistics from a combat session (rounds = alternating work/rest windows in seconds). */
export function roundStats(samples: Sample[], rounds: number, roundSec: number, restSec: number, m: ZoneModel, rpe: (number | undefined)[] = []): RoundStat[] {
  const out: RoundStat[] = [];
  for (let r = 0; r < rounds; r++) {
    const ws = r * (roundSec + restSec), we = ws + roundSec, re = we + restSec;
    const work = samples.filter(s => s.t >= ws && s.t < we && s.hr != null);
    const rest = samples.filter(s => s.t >= we && s.t < re && s.hr != null);
    if (!work.length && !rest.length) { out.push({ n: r + 1, workSec: roundSec, restSec, rpe: rpe[r] }); continue; }
    const hrs = work.map(s => s.hr!);
    const endHr = work.length ? work[work.length - 1].hr : undefined;
    const restEndHr = rest.length ? rest[rest.length - 1].hr : undefined;
    out.push({ n: r + 1, workSec: roundSec, restSec,
      avgHr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : undefined, maxHr: hrs.length ? Math.max(...hrs) : undefined,
      endHr, restEndHr, recovery: endHr != null && restEndHr != null ? endHr - restEndHr : undefined, rpe: rpe[r],
      zoneSec: timeInZones(samples.filter(s => s.t >= ws && s.t < we), m) });
  }
  return out;
}

/** Heart-rate recovery in the first 60 s after the hardest effort (peak HR → HR 60 s later). */
export function hrRecovery60(samples: Sample[]): number | undefined {
  const hs = samples.filter(s => s.hr != null);
  if (hs.length < 10) return undefined;
  const peak = hs.reduce((a, b) => (b.hr! > a.hr! ? b : a));
  const after = hs.find(s => s.t >= peak.t + 60);
  // Only meaningful when HR really dropped (you eased off/stopped) and the 60 s point is not a gap in the data.
  if (!after || after.t > peak.t + 75) return undefined;
  const drop = peak.hr! - after.hr!;
  return drop >= 5 ? drop : undefined;
}
