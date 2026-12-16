// GPS maths: distance, filtering, metrics, splits, best efforts, elevation, calories (estimated), privacy zones.
import type { Activity, ActivitySport, Sample, Split } from './types';
import { isRide } from './types';

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function haversine(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = rad(bLat - aLat), dLon = rad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Highest plausible speed per sport (m/s) — faster jumps between fixes are GPS errors. */
export const MAX_SPEED: Record<ActivitySport, number> = {
  run: 11, trail_run: 9, walk: 4, hike: 4, ride: 25, mtb: 20, indoor_ride: 30, outdoor_intervals: 11, swim_open: 3,
  swim_pool: 3, boxing: 8, kickboxing: 8, mma: 8, muay_thai: 8, hiit: 11, gym: 8, mobility: 3, row: 8, football: 10, tennis: 9, basketball: 9, other: 30,
};
/** Below this speed you are considered stopped (auto-pause & moving time). */
export const STOP_SPEED: Record<ActivitySport, number> = {
  run: 0.9, trail_run: 0.6, walk: 0.45, hike: 0.35, ride: 1.5, mtb: 1.0, indoor_ride: 0.5, outdoor_intervals: 0.8, swim_open: 0.2,
  swim_pool: 0.2, boxing: 0, kickboxing: 0, mma: 0, muay_thai: 0, hiit: 0, gym: 0, mobility: 0, row: 0.5, football: 0, tennis: 0, basketball: 0, other: 0.5,
};

export interface Fix { t: number; lat: number; lon: number; alt?: number; acc?: number }
/** Decide whether a new GPS fix is good enough to add to the track. */
export function acceptFix(prev: Fix | undefined, f: Fix, sport: ActivitySport): { ok: boolean; reason?: 'accuracy' | 'jump' | 'duplicate' } {
  if (f.acc != null && f.acc > 35) return { ok: false, reason: 'accuracy' };
  if (!prev) return { ok: true };
  const dt = f.t - prev.t;
  if (dt <= 0) return { ok: false, reason: 'duplicate' };
  const d = haversine(prev.lat, prev.lon, f.lat, f.lon);
  if (d / dt > MAX_SPEED[sport] * 1.3 && d > 25) return { ok: false, reason: 'jump' };
  return { ok: true };
}

export const gpsQuality = (accs: number[]): 'good' | 'fair' | 'poor' | undefined => {
  if (!accs.length) return undefined;
  const s = [...accs].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)];
  return med <= 12 ? 'good' : med <= 25 ? 'fair' : 'poor';
};

/** Fill cumulative distance (d) and speed (v, ~10 s window) for samples with positions (keeps device values if present). */
export function enrich(samples: Sample[]): Sample[] {
  let d = 0; let last: Sample | undefined;
  const out = samples.map(s => ({ ...s }));
  for (const s of out) {
    if (s.d == null) {
      if (s.lat != null && s.lon != null && last?.lat != null && last.lon != null) d += haversine(last.lat, last.lon, s.lat, s.lon);
      s.d = d;
    } else d = s.d;
    if (s.lat != null) last = s;
  }
  let j = 0;
  for (let i = 0; i < out.length; i++) {
    if (out[i].v != null) continue;
    while (j < i && out[i].t - out[j].t > 10) j++;
    const dt = out[i].t - out[j].t;
    out[i].v = dt > 0 ? Math.max(0, (out[i].d! - out[j].d!) / dt) : 0;
  }
  return out;
}

/** Elevation gain/loss with a 3 m hysteresis to ignore GPS altitude noise. */
export function elevation(samples: Sample[]): { gain: number; loss: number } {
  let gain = 0, loss = 0, ref: number | undefined;
  for (const s of samples) {
    if (s.alt == null) continue;
    if (ref == null) { ref = s.alt; continue; }
    const diff = s.alt - ref;
    if (diff >= 3) { gain += diff; ref = s.alt; } else if (diff <= -3) { loss -= diff; ref = s.alt; }
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}

export function movingTime(samples: Sample[], sport: ActivitySport): number {
  let m = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    if (dt > 0 && dt < 30 && (samples[i].v ?? 0) >= STOP_SPEED[sport]) m += dt;
  }
  return Math.round(m);
}

/** Time at a given cumulative distance (linear interpolation). */
function timeAt(s: Sample[], dist: number, from = 0): { t: number; i: number } | null {
  for (let i = Math.max(1, from); i < s.length; i++) {
    if (s[i].d! >= dist) {
      const a = s[i - 1], b = s[i], span = b.d! - a.d!;
      const k = span > 0 ? (dist - a.d!) / span : 0;
      return { t: a.t + (b.t - a.t) * k, i };
    }
  }
  return null;
}

export function splits(samples: Sample[], every = 1000): Split[] {
  const out: Split[] = [];
  if (!samples.length) return out;
  const total = samples[samples.length - 1].d ?? 0;
  let prevT = 0, prevI = 0, km = 1;
  const altAt = (i: number) => samples.slice(0, i + 1).reverse().find(x => x.alt != null)?.alt;
  let prevAlt = altAt(0);
  while (km * every <= total + 1e-6) {
    const at = timeAt(samples, km * every, prevI);
    if (!at) break;
    const seg = samples.slice(prevI, at.i + 1).filter(x => x.hr != null);
    const alt = altAt(at.i);
    out.push({ km, sec: Math.round(at.t - prevT), d: every, elev: alt != null && prevAlt != null ? Math.round(alt - prevAlt) : 0,
      hr: seg.length ? Math.round(seg.reduce((a, x) => a + x.hr!, 0) / seg.length) : undefined });
    prevT = at.t; prevI = at.i; prevAlt = alt; km++;
  }
  const rest = total - (km - 1) * every;
  if (rest >= 50) out.push({ km: Math.round(((km - 1) * every + rest) / 10) / 100, sec: Math.round(samples[samples.length - 1].t - prevT), d: Math.round(rest), elev: 0 });
  return out;
}

export const PR_DISTANCES = [400, 800, 1000, 1609.34, 3000, 5000, 10000, 15000, 21097.5, 42195] as const;
/** Fastest time over each standard distance inside one activity (sliding window over cumulative distance). */
export function bestEfforts(samples: Sample[], distances: readonly number[] = PR_DISTANCES): Record<string, number> {
  const out: Record<string, number> = {};
  const total = samples.length ? samples[samples.length - 1].d ?? 0 : 0;
  for (const D of distances) {
    if (total < D) continue;
    let best = Infinity, j = 0;
    for (let i = 1; i < samples.length; i++) {
      const target = samples[i].d! - D;
      if (target < 0) continue;
      while (j < i && samples[j + 1].d! <= target) j++;
      const a = samples[j], b = samples[j + 1] ?? a;
      const span = b.d! - a.d!;
      const tStart = span > 0 ? a.t + (b.t - a.t) * ((target - a.d!) / span) : a.t;
      best = Math.min(best, samples[i].t - tStart);
    }
    if (isFinite(best)) out[String(D)] = Math.round(best);
  }
  return out;
}

/** Calories (estimated): ACSM metabolic equations for walking/running, MET table for cycling, generic MET otherwise. */
export function estimateCalories(sport: ActivitySport, distanceM: number, movingSec: number, weightKg: number, elevGainM = 0, avgPwr?: number): number {
  if (movingSec <= 0) return 0;
  const min = movingSec / 60;
  if (avgPwr && isRide(sport)) return Math.round((avgPwr * movingSec) / 1000 / 0.24 / 4.184); // mechanical work / ~24 % efficiency
  const speed = distanceM / min; // m/min
  const grade = distanceM > 0 ? Math.min(0.15, elevGainM / distanceM) : 0;
  let vo2: number; // ml/kg/min
  if (sport === 'walk' || sport === 'hike') vo2 = 3.5 + 0.1 * speed + 1.8 * speed * grade;
  else if (sport === 'run' || sport === 'trail_run' || sport === 'outdoor_intervals') vo2 = 3.5 + 0.2 * speed + 0.9 * speed * grade;
  else {
    const kmh = speed * 0.06;
    const met = isRide(sport) ? (kmh < 16 ? 4 : kmh < 19 ? 6 : kmh < 22 ? 8 : kmh < 25 ? 10 : 12) : sport === 'swim_open' || sport === 'swim_pool' ? 7 : 6;
    return Math.round(met * weightKg * (min / 60));
  }
  return Math.round(((vo2 * weightKg) / 1000) * 5 * min);
}

/** Keep storage small: at most one point per ~2 s or 8 m, always the first/last and any lap boundary. */
export function downsample(samples: Sample[]): Sample[] {
  const out: Sample[] = [];
  for (const s of samples) {
    const p = out[out.length - 1];
    if (!p || s.t - p.t >= 2 || Math.abs((s.d ?? 0) - (p.d ?? 0)) >= 8) out.push(s);
  }
  if (samples.length && out[out.length - 1] !== samples[samples.length - 1]) out.push(samples[samples.length - 1]);
  return out.map(s => ({ ...s, lat: s.lat != null ? +s.lat.toFixed(6) : undefined, lon: s.lon != null ? +s.lon.toFixed(6) : undefined,
    alt: s.alt != null ? +s.alt.toFixed(1) : undefined, d: s.d != null ? +s.d.toFixed(1) : undefined, v: s.v != null ? +s.v.toFixed(2) : undefined, acc: undefined }));
}

/** Remove points inside privacy zones (for export/sharing). */
export function applyPrivacyZones(samples: Sample[], zones: { lat: number; lon: number; radiusM: number }[]): Sample[] {
  if (!zones.length) return samples;
  return samples.map(s => (s.lat != null && s.lon != null && zones.some(z => haversine(z.lat, z.lon, s.lat!, s.lon!) <= z.radiusM) ? { ...s, lat: undefined, lon: undefined } : s));
}

export function nearestSample(samples: Sample[], lat: number, lon: number): number {
  let best = -1, bd = Infinity;
  samples.forEach((s, i) => { if (s.lat == null) return; const d = haversine(lat, lon, s.lat, s.lon!); if (d < bd) { bd = d; best = i; } });
  return best;
}

/** Distance from a point to a polyline (m) — used for "off route" alerts. */
export function distanceToRoute(lat: number, lon: number, route: [number, number][]): number {
  if (!route.length) return Infinity;
  const kx = Math.cos(rad(lat)) * 111320, ky = 110540;
  let best = Infinity;
  for (let i = 0; i < route.length - 1; i++) {
    const [aLat, aLon] = route[i], [bLat, bLon] = route[i + 1];
    const ax = (aLon - lon) * kx, ay = (aLat - lat) * ky, bx = (bLon - lon) * kx, by = (bLat - lat) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const k = L > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + k * dx, ay + k * dy));
  }
  if (route.length === 1) best = haversine(lat, lon, route[0][0], route[0][1]);
  return best;
}

export const routeLength = (pts: [number, number][]) => pts.reduce((a, p, i) => (i ? a + haversine(pts[i - 1][0], pts[i - 1][1], p[0], p[1]) : 0), 0);

/** Build the stored activity metrics from raw samples. */
export function summarize(base: Pick<Activity, 'sport'> & { weightKg: number }, raw: Sample[], durationSec?: number) {
  const s = enrich(raw);
  const last = s[s.length - 1];
  const distanceM = Math.round(last?.d ?? 0);
  const elev = elevation(s);
  const moving = s.some(x => x.lat != null || (x.v ?? 0) > 0) ? movingTime(s, base.sport) : Math.round(last?.t ?? 0);
  const hrs = s.filter(x => x.hr).map(x => x.hr!);
  const cads = s.filter(x => x.cad).map(x => x.cad!);
  const pwrs = s.filter(x => x.pwr != null).map(x => x.pwr!);
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : undefined);
  const accs = raw.filter(x => x.acc != null).map(x => x.acc!);
  return {
    samples: s, distanceM, elevGainM: elev.gain, elevLossM: elev.loss, durationSec: Math.round(durationSec ?? last?.t ?? 0), movingSec: moving,
    avgHr: avg(hrs), maxHr: hrs.length ? Math.max(...hrs) : undefined, minHr: hrs.length ? Math.min(...hrs) : undefined,
    avgCad: avg(cads), avgPwr: avg(pwrs), maxPwr: pwrs.length ? Math.max(...pwrs) : undefined,
    calories: estimateCalories(base.sport, distanceM, moving, base.weightKg, elev.gain, avg(pwrs)),
    gps: gpsQuality(accs),
  };
}

export const fmtPace = (secPerKm: number) => { if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '–:––'; const s = Math.round(secPerKm); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const fmtDur = (sec: number) => { const s = Math.max(0, Math.round(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`; };
export const fmtKm = (m: number) => (m / 1000).toFixed(m < 10000 ? 2 : 1).replace('.', ',');
