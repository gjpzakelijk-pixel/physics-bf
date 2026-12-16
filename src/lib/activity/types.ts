import type { TimerConfig, TimerPreset } from './interval';
// Unified activity & health-metric model. Every value records where it came from and whether it was measured or estimated.

export type ActivitySport =
  | 'run' | 'trail_run' | 'walk' | 'hike' | 'ride' | 'mtb' | 'indoor_ride' | 'outdoor_intervals'
  | 'swim_pool' | 'swim_open' | 'boxing' | 'kickboxing' | 'mma' | 'muay_thai' | 'hiit' | 'gym' | 'mobility' | 'row' | 'football' | 'tennis' | 'basketball' | 'other';

export type DataSource = 'gps' | 'ble' | 'gpx' | 'tcx' | 'fit' | 'csv' | 'apple_health' | 'manual' | 'app';
export type Quality = 'measured' | 'imported' | 'manual' | 'estimated';

/** One sample. t = seconds since activity start. Missing channels are simply absent (never invented). */
export interface Sample {
  t: number;
  lat?: number; lon?: number; alt?: number; acc?: number;
  hr?: number; cad?: number; pwr?: number;
  d?: number;   // cumulative distance in m (computed or from device)
  v?: number;   // speed m/s (computed or from device)
}

export interface Lap { t: number; d: number }
export interface Split { km: number; sec: number; d: number; elev: number; hr?: number }
export interface RoundStat { n: number; workSec: number; restSec: number; avgHr?: number; maxHr?: number; endHr?: number; hr30?: number; restEndHr?: number; recovery?: number; rpe?: number; zoneSec?: number[]; intensity?: number; missingSec?: number }

export interface Activity {
  id: string;
  sport: ActivitySport;
  name: string;
  startedAt: string;        // ISO, UTC
  tz?: string;              // IANA zone of the device at recording time
  source: DataSource;
  device?: string;          // e.g. "Polar H10", "Garmin Forerunner 265" (from file), "iPhone GPS"
  durationSec: number;      // elapsed
  movingSec: number;
  distanceM: number;
  elevGainM: number;
  elevLossM: number;
  avgHr?: number; maxHr?: number; minHr?: number;
  avgCad?: number; avgPwr?: number; maxPwr?: number;
  calories?: number;        // always estimated unless the file provides it
  caloriesQuality?: Quality;
  rpe?: number;             // session RPE 1..10 (user)
  notes?: string;
  samples: Sample[];        // downsampled for storage
  laps: Lap[];
  rounds?: RoundStat[];     // combat sessions
  /** warm-up / cool-down / mobility session details */
  mobility?: { phase: 'warmup' | 'cooldown' | 'mobility'; routine: string; dayId?: string; done: number; skipped: number; exercises: string[] };
  combat?: { type: string; rounds: number; roundSec: number; restSec: number; target?: string; format?: string; planned?: number; completed?: number; endedEarly?: boolean;
    warmupSec?: number; cooldownSec?: number; workSec?: number; restTotalSec?: number; preset?: string; blocks?: { name: string; rounds: number; workSec: number; restSec: number }[] };
  pool?: { lengthM: number; lengths?: number };
  isPrivate: boolean;       // routes are private by default
  quality: { gps?: 'good' | 'fair' | 'poor'; hrDropouts?: number; prEligible: boolean };
  dedupKey: string;         // sport + start minute — used to avoid double imports
  bests?: Record<string, number>;   // fastest seconds per standard distance (PR-eligible runs only)
  zoneSec?: number[];       // seconds in HR zones 0..5 at save time
  samplesLoaded?: boolean;  // false when only the summary was loaded (samples fetched on demand)
  plannedRouteId?: string;
}

export interface DailyMetric {
  id: string;
  date: string;             // YYYY-MM-DD (local)
  type: 'steps' | 'distance' | 'active_min' | 'active_kcal' | 'resting_hr' | 'avg_hr' | 'hrv' | 'sleep_min'
    | 'sleep_deep_min' | 'sleep_rem_min' | 'sleep_core_min' | 'bedtime' | 'waketime' | 'weight' | 'body_fat' | 'resp_rate' | 'spo2' | 'vo2max'
    | 'soreness' | 'stress' | 'fatigue' | 'recovery' | 'sleep_quality';
  value: number;
  unit: string;
  source: DataSource;
  quality: Quality;
}

export interface Goal {
  id: string;
  type: 'run_time' | 'run_weekly_km' | 'ride_weekly_km' | 'sessions_per_week' | 'strength_pr' | 'combat_recovery' | 'sleep_consistency' | 'competition_prep';
  target: number;           // seconds (run_time), km, count, kg, bpm, minutes std-dev, weeks
  distanceM?: number;       // run_time
  exerciseId?: string;      // strength_pr
  deadline?: string;
  createdAt: string;
  done?: boolean;
}

export interface PlannedRoute { id: string; name: string; points: [number, number][]; distanceM: number; loop: boolean; favorite: boolean; createdAt: string }

export interface TimerColors { prep: string; warmup: string; work: string; last10: string; rest: string; cooldown: string }
export interface TimerPrefs {
  cfg: TimerConfig; presetId: string; sport: ActivitySport; sessionType: string;
  pack: 'classic' | 'fight' | 'digital'; mode: 'sounds' | 'voice' | 'both'; volume: number;
  warn30: boolean; warn10: boolean; countWork: boolean; spokenCount: boolean; vibrate: boolean; mixMusic: boolean;
  colors: TimerColors; presets: TimerPreset[]; audioV?: number;
}
export const defaultTimerColors = (): TimerColors => ({ prep: '#F5C542', warmup: '#F5C542', work: '#34C759', last10: '#FF9F0A', rest: '#FF453A', cooldown: '#8ED1FC' });

export interface ActivitySettings {
  hr: { max?: number; maxMeasured?: boolean; rest?: number; zones?: number[]; method: 'max' | 'reserve' };
  units: 'metric';
  liveStats: string[];      // ids of stats on the live screen
  audio: { enabled: boolean; everyKm: boolean; zoneChanges: boolean; pacer: boolean; intervals: boolean };
  autoPause: boolean;
  privacyZones: { lat: number; lon: number; radiusM: number }[];
  primaryDevice?: string;
  consent: { health: boolean; gps: boolean; ble: boolean; appleHealth: boolean; fileImport: boolean; aiSummary: boolean; at?: string };
  notifications: { planned: boolean; intervals: boolean; zones: boolean; prs: boolean; goals: boolean; recovery: boolean; sync: boolean; weekly: boolean };
  timer?: TimerPrefs;
  mobility?: import('../engine/mobility/types').MobilityData;
  sensors?: { wheelM?: number; saved?: { kind: string; name: string; id?: string }[] };
}

export const defaultActivitySettings = (): ActivitySettings => ({
  hr: { method: 'max' }, units: 'metric',
  liveStats: ['time', 'distance', 'pace', 'avg_pace', 'hr', 'zone', 'elev', 'kcal'],
  audio: { enabled: false, everyKm: true, zoneChanges: false, pacer: true, intervals: true },
  autoPause: true, privacyZones: [],
  consent: { health: false, gps: false, ble: false, appleHealth: false, fileImport: false, aiSummary: false },
  notifications: { planned: true, intervals: true, zones: false, prs: true, goals: true, recovery: true, sync: true, weekly: false },
});

export const GPS_SPORTS: ActivitySport[] = ['run', 'trail_run', 'walk', 'hike', 'ride', 'mtb', 'outdoor_intervals', 'swim_open'];
export const isRide = (s: ActivitySport) => s === 'ride' || s === 'mtb' || s === 'indoor_ride';
export const isRun = (s: ActivitySport) => s === 'run' || s === 'trail_run' || s === 'outdoor_intervals';
export const isCombat = (s: ActivitySport) => s === 'boxing' || s === 'kickboxing' || s === 'mma' || s === 'muay_thai';
