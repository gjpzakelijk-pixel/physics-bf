// Turn raw recordings and imports into stored Activity objects (metrics, PR eligibility, dedup key).
import { bestEfforts, downsample, summarize } from './geo';
import type { ParsedActivity } from './formats';
import { hrDropouts } from './hr';
import type { Activity, ActivitySport, DataSource, Lap, Sample } from './types';
import { GPS_SPORTS } from './types';

const NAMES: Record<string, { en: string; nl: string }> = {
  run: { en: 'Run', nl: 'Hardloopsessie' }, trail_run: { en: 'Trail run', nl: 'Trailrun' }, walk: { en: 'Walk', nl: 'Wandeling' }, hike: { en: 'Hike', nl: 'Hike' },
  ride: { en: 'Ride', nl: 'Fietsrit' }, mtb: { en: 'MTB ride', nl: 'MTB-rit' }, indoor_ride: { en: 'Indoor ride', nl: 'Indoor fietsen' }, outdoor_intervals: { en: 'Intervals', nl: 'Intervaltraining' },
  swim_pool: { en: 'Pool swim', nl: 'Zwemmen (bad)' }, swim_open: { en: 'Open water swim', nl: 'Openwaterzwemmen' }, boxing: { en: 'Boxing session', nl: 'Bokstraining' },
  kickboxing: { en: 'Kickboxing session', nl: 'Kickbokstraining' }, mma: { en: 'MMA session', nl: 'MMA-training' }, muay_thai: { en: 'Muay Thai session', nl: 'Muay Thai-training' }, hiit: { en: 'Interval training', nl: 'Intervaltraining (HIIT)' }, gym: { en: 'Strength', nl: 'Krachttraining' }, mobility: { en: 'Mobility & stretching', nl: 'Mobiliteit & stretching' }, row: { en: 'Rowing', nl: 'Roeien' }, other: { en: 'Activity', nl: 'Activiteit' },
};
export const sportName = (s: ActivitySport, l: 'en' | 'nl') => NAMES[s]?.[l] ?? s;
export const dedupKey = (sport: string, startedAt: string) => `${sport.replace(/_.*/, '')}|${new Date(startedAt).toISOString().slice(0, 16)}`;

export function buildActivity(o: {
  sport: ActivitySport; startedAt: string; source: DataSource; samples: Sample[]; weightKg: number; locale: 'en' | 'nl';
  device?: string; name?: string; durationSec?: number; laps?: Lap[]; calories?: number; distanceM?: number; tz?: string; pool?: Activity['pool'];
}): Activity {
  const s = summarize({ sport: o.sport, weightKg: o.weightKg }, o.samples, o.durationSec);
  const distanceM = s.distanceM || Math.round(o.distanceM ?? 0);
  const hasGps = o.samples.some(x => x.lat != null);
  const deviceDistance = o.samples.some(x => x.d != null);
  const prEligible = distanceM > 0 && (deviceDistance || (hasGps && (s.gps === 'good' || s.gps === 'fair' || (o.source !== 'gps' && GPS_SPORTS.includes(o.sport)))));
  const d = new Date(o.startedAt);
  return {
    id: crypto.randomUUID(), sport: o.sport, startedAt: d.toISOString(), tz: o.tz, source: o.source, device: o.device,
    name: o.name || `${sportName(o.sport, o.locale)} ${d.toLocaleDateString(o.locale === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'short' })}`,
    durationSec: s.durationSec || o.durationSec || 0, movingSec: s.movingSec, distanceM, elevGainM: s.elevGainM, elevLossM: s.elevLossM,
    avgHr: s.avgHr, maxHr: s.maxHr, minHr: s.minHr, avgCad: s.avgCad, avgPwr: s.avgPwr, maxPwr: s.maxPwr,
    calories: o.calories ?? s.calories, caloriesQuality: o.calories != null ? 'imported' : 'estimated',
    samples: downsample(s.samples), laps: o.laps ?? [], isPrivate: true, pool: o.pool,
    quality: { gps: s.gps, hrDropouts: hrDropouts(o.samples) || undefined, prEligible },
    dedupKey: dedupKey(o.sport, o.startedAt),
    bests: prEligible && (o.sport === 'run' || o.sport === 'trail_run' || o.sport === 'outdoor_intervals') ? bestEfforts(s.samples) : undefined,
  };
}

export function fromParsed(p: ParsedActivity, source: DataSource, weightKg: number, locale: 'en' | 'nl', sportOverride?: ActivitySport): Activity {
  return buildActivity({ sport: sportOverride ?? p.sport, startedAt: p.startedAt, source, samples: p.samples, weightKg, locale, device: p.device, name: p.name,
    calories: p.calories, durationSec: p.durationSec, distanceM: p.distanceM, pool: p.pool });
}

/** Same sport starting within 2 minutes = the same workout recorded by two devices/platforms. */
export function isDuplicate(a: Activity, existing: Activity[]): Activity | undefined {
  const t = new Date(a.startedAt).getTime();
  return existing.find(x => x.id !== a.id && x.sport.replace(/_.*/, '') === a.sport.replace(/_.*/, '') && Math.abs(new Date(x.startedAt).getTime() - t) <= 120000);
}
