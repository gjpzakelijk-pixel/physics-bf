// Recovery model: body regions, training load per region, residual fatigue, the daily Recovery Score and
// what the app learns about the individual user. Deterministic and explainable; no medical claims.
import type { Activity } from '../../activity/types';
import { getExercise } from '../exercises';
import { CATALOG } from '../performance/catalog';
import { activityOf, addDaysIso, occurrenceEnd, occurrenceStart, occurrences, TYPE_RPE, todayIn, type SportsData } from '../sport-plan';
import type { BodyPart } from '../mobility/types';
import type { Exercise, Muscle, Note, Prescription, Session, WorkoutDay } from '../types';

export type Region = 'chest' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'upper_back' | 'lower_back' | 'abs' | 'obliques' | 'hips' | 'glutes' | 'quads' | 'hamstrings' | 'calves' | 'neck' | 'knees' | 'ankles' | 'groin' | 'wrists';
export const REGIONS: Region[] = ['neck', 'chest', 'shoulders', 'biceps', 'triceps', 'forearms', 'wrists', 'upper_back', 'lower_back', 'abs', 'obliques', 'hips', 'glutes', 'groin', 'quads', 'hamstrings', 'knees', 'calves', 'ankles'];
/** Joints and the neck: load there is stress, not muscle soreness. */
export const JOINTS: Region[] = ['knees', 'ankles', 'neck', 'wrists'];
/** 0 recovered (green) · 1 light (yellow) · 2 moderate (orange) · 3 heavy (red) · 4 extreme (dark red) */
export type Level = 0 | 1 | 2 | 3 | 4;
/** Complaints are not soreness: they block loading of that region and lead to advice, never to "train through it". */
export type Complaint = 'joint' | 'sharp' | 'injury' | 'swelling';
export const COMPLAINTS: Complaint[] = ['joint', 'sharp', 'injury', 'swelling'];
/** Per body part: level 0–4 (used by the engine) and, when entered on the 0–10 scale, the original score and type. */
export interface RegionReport { level: Level; score?: number; kind?: 'soreness' | 'fatigue'; complaints?: Complaint[] }
/** 0–10 → 0–4: 0 none · 1–3 light · 4–5 moderate · 6–7 heavy · 8–10 extreme */
export const levelFromScore = (n: number): Level => (n <= 0 ? 0 : n <= 3 ? 1 : n <= 5 ? 2 : n <= 7 ? 3 : 4);
/** Complaints listed after a session (several at once). */
export type EvalComplaint = 'none' | 'light_soreness' | 'heavy_soreness' | 'stiffness' | 'joint_pain' | 'reduced_mobility' | 'possible_injury' | 'existing_injury' | 'other';
export const EVAL_COMPLAINTS: EvalComplaint[] = ['none', 'light_soreness', 'heavy_soreness', 'stiffness', 'joint_pain', 'reduced_mobility', 'possible_injury', 'existing_injury', 'other'];
export type BodyReport = Partial<Record<Region, RegionReport>>;

export interface TrainingEvaluation {
  id: string; sessionId: string; dayId: string; at: string;
  /** 6 extremely hard · 5 very hard · 4 hard · 3 moderate · 2 light · 1 very light */
  effort: 1 | 2 | 3 | 4 | 5 | 6;
  loaded: Region[]; fatigue: 1 | 2 | 3 | 4 | 5; energyLeft: 1 | 2 | 3 | 4 | 5;
  body: BodyReport; note?: string; durationMin: number;
  /** 1 excellent … 6 exhausted */
  feeling?: 1 | 2 | 3 | 4 | 5 | 6;
  complaints?: EvalComplaint[]; mental?: number; concentration?: number; quality?: number;
  /** symptoms after a blow to the head (headache, dizziness, nausea, blurred vision…) */
  headImpact?: boolean;
  /** external sport session this evaluation belongs to */
  sport?: { occKey: string; sport: string; type: string };
}
export interface RecoveryCheckin {
  id: string; date: string; at: string;
  sleepQuality: 1 | 2 | 3 | 4 | 5; sleepHours: number; energy: 1 | 2 | 3 | 4 | 5;
  /** 1 fresh … 5 exhausted */
  physical: 1 | 2 | 3 | 4 | 5; mental: 1 | 2 | 3 | 4 | 5;
  readiness: 1 | 2 | 3 | 4 | 5; body: BodyReport; note?: string; headImpact?: boolean;
  /** stored so history keeps the score that was shown */
  score?: number;
}
export interface RecoveryModel {
  /** >1 = this region recovers slower than average for this user (learned) */
  regionFactor: Partial<Record<Region, number>>;
  /** reported soreness after an exercise (EMA, 0–4) */
  exerciseSoreness: Record<string, { n: number; avg: number }>;
  samples: number; updatedAt?: string;
}
export const emptyModel = (): RecoveryModel => ({ regionFactor: {}, exerciseSoreness: {}, samples: 0 });

// ───────────────────────── exercise → regions ─────────────────────────
const MUSCLE_REGIONS: Record<Muscle, [Region, number][]> = {
  chest: [['chest', 1]], back: [['upper_back', 1], ['lower_back', 0.25]], shoulders: [['shoulders', 1]], biceps: [['biceps', 1]], triceps: [['triceps', 1]],
  forearms: [['forearms', 1], ['wrists', 0.3]], abs: [['abs', 1], ['obliques', 0.5]], quads: [['quads', 1]], hamstrings: [['hamstrings', 1]], glutes: [['glutes', 1], ['hips', 0.35]], calves: [['calves', 1]],
};
const cache = new Map<string, Partial<Record<Region, number>>>();
/** How much one set of an exercise loads each region (primary 1, secondary 0.5, plus joint / indirect stress). */
export function exerciseRegions(id: string): Partial<Record<Region, number>> {
  const hit = cache.get(id); if (hit) return hit;
  const ex = getExercise(id); const w: Partial<Record<Region, number>> = {};
  const add = (r: Region, v: number) => { w[r] = Math.max(w[r] ?? 0, 0) + v; };
  if (ex) {
    ex.primary.forEach(m => MUSCLE_REGIONS[m].forEach(([r, v]) => add(r, v)));
    ex.secondary.forEach(m => MUSCLE_REGIONS[m].forEach(([r, v]) => add(r, v * 0.5)));
    patternStress(ex).forEach(([r, v]) => add(r, v));
  }
  (Object.keys(w) as Region[]).forEach(r => (w[r] = Math.min(1.4, Math.round(w[r]! * 100) / 100)));
  cache.set(id, w); return w;
}
function patternStress(ex: Exercise): [Region, number][] {
  const loaded = ex.equipment.some(e => e === 'barbell' || e === 'trap_bar');
  switch (ex.pattern) {
    case 'squat': return [['knees', 0.5], ['lower_back', loaded ? 0.5 : 0.2], ['hips', 0.3]];
    case 'lunge': return [['knees', 0.5], ['groin', 0.3], ['hips', 0.4]];
    case 'hinge': return [['lower_back', loaded ? 0.8 : 0.5], ['hips', 0.4]];
    case 'power': case 'speed': return [['knees', 0.4 * ex.impact], ['ankles', 0.4 * ex.impact]];
    case 'agility': return [['ankles', 0.5], ['knees', 0.3], ['groin', 0.3]];
    case 'conditioning': return ex.impact >= 2 ? [['knees', 0.3], ['ankles', 0.4]] : [];
    case 'carry': return [['forearms', 0.6], ['wrists', 0.4], ['upper_back', 0.3], ['neck', 0.2]];
    case 'vertical_push': return [['neck', 0.1]];
    case 'skill': return [['shoulders', 0.4], ['obliques', 0.5], ['neck', 0.15]];
    case 'core': return ex.id.includes('pallof') || ex.id.includes('side_plank') ? [['obliques', 0.5]] : [];
    default: return [];
  }
}
/** Sport activities (runs, rides, boxing…) also load the body. */
const SPORT_REGIONS: Partial<Record<Activity['sport'], [Region, number][]>> = {
  run: [['quads', 0.8], ['hamstrings', 0.6], ['calves', 1], ['knees', 0.6], ['ankles', 0.6], ['hips', 0.4]],
  trail_run: [['quads', 1], ['hamstrings', 0.6], ['calves', 1], ['knees', 0.7], ['ankles', 0.8], ['hips', 0.5]],
  walk: [['calves', 0.3], ['quads', 0.2]], hike: [['quads', 0.6], ['calves', 0.6], ['knees', 0.4], ['glutes', 0.4]],
  ride: [['quads', 0.9], ['glutes', 0.5], ['calves', 0.3]], mtb: [['quads', 0.9], ['glutes', 0.5], ['forearms', 0.4], ['upper_back', 0.3]], indoor_ride: [['quads', 0.9], ['glutes', 0.5]],
  outdoor_intervals: [['quads', 0.8], ['hamstrings', 0.6], ['calves', 0.8], ['ankles', 0.4]],
  swim_pool: [['shoulders', 0.9], ['upper_back', 0.7], ['triceps', 0.3]], swim_open: [['shoulders', 0.9], ['upper_back', 0.7]],
  boxing: [['shoulders', 1], ['forearms', 0.7], ['wrists', 0.5], ['obliques', 0.6], ['calves', 0.5], ['upper_back', 0.4], ['triceps', 0.4], ['neck', 0.2]],
  football: [['quads', 1], ['hamstrings', 1], ['calves', 0.9], ['groin', 0.7], ['hips', 0.5], ['knees', 0.6], ['ankles', 0.7], ['glutes', 0.4]],
  tennis: [['shoulders', 0.8], ['forearms', 0.8], ['wrists', 0.5], ['obliques', 0.6], ['calves', 0.6], ['quads', 0.5], ['knees', 0.4], ['ankles', 0.5]],
  basketball: [['quads', 0.9], ['calves', 0.9], ['knees', 0.7], ['ankles', 0.8], ['hamstrings', 0.5], ['shoulders', 0.3]],
  kickboxing: [['shoulders', 0.9], ['obliques', 0.6], ['hips', 0.5], ['quads', 0.5], ['calves', 0.5]],
  muay_thai: [['shoulders', 0.8], ['obliques', 0.6], ['hips', 0.6], ['quads', 0.6], ['calves', 0.6], ['neck', 0.3]],
  mma: [['shoulders', 0.8], ['obliques', 0.6], ['upper_back', 0.6], ['hips', 0.5], ['neck', 0.4], ['forearms', 0.5]],
  hiit: [['quads', 0.6], ['shoulders', 0.4], ['abs', 0.4], ['calves', 0.4], ['knees', 0.3]], row: [['upper_back', 0.8], ['quads', 0.6], ['lower_back', 0.3]],
};
const EFFORT_MULT = [0, 0.6, 0.8, 1, 1.2, 1.4, 1.6];

// ───────────────────────── load history ─────────────────────────
export interface LoadEvent { at: string; regions: Partial<Record<Region, number>>; srpe: number; effort: number; minutes: number; title?: string; exercises: string[] }
/** One entry per finished session or sport activity with its load per region and its session-RPE load. */
export function loadEvents(sessions: Session[], activities: Activity[], evals: TrainingEvaluation[], sportByActivity: Record<string, string> = {}): LoadEvent[] {
  const byS = new Map(evals.map(e => [e.sessionId, e]));
  const out: LoadEvent[] = [];
  for (const s of sessions) {
    if (s.status !== 'finished') continue;
    const ev = byS.get(s.id);
    const effort = ev?.effort ?? s.feedback?.difficulty ?? 3;
    const minutes = ev?.durationMin ?? Math.max(10, Math.round(((new Date(s.finishedAt ?? s.startedAt).getTime() - new Date(s.startedAt).getTime()) - s.pausedMs) / 60000) || 45);
    const regions: Partial<Record<Region, number>> = {};
    for (const p of s.exercises) {
      if (s.skipped.includes(p.exerciseId)) continue;
      const done = s.sets.filter(x => x.exerciseId === p.exerciseId && x.completed).length;
      const sets = s.sets.length ? done : p.sets;
      if (!sets) continue;
      const w = exerciseRegions(p.exerciseId), k = sets * (p.rpe / 8) * EFFORT_MULT[effort];
      (Object.keys(w) as Region[]).forEach(r => (regions[r] = (regions[r] ?? 0) + w[r]! * k));
    }
    out.push({ at: s.finishedAt ?? s.startedAt, regions, srpe: minutes * rpeOf(effort), effort, minutes, exercises: s.exercises.map(e => e.exerciseId) });
  }
  for (const a of activities) {
    if (a.sport === 'gym' || a.sport === 'mobility' || a.mobility) continue; // gym sessions are counted above; mobility is recovery
    const minutes = Math.round((a.movingSec || a.durationSec) / 60); if (minutes < 5) continue;
    const rpe = a.rpe ?? 5, effort = Math.max(1, Math.min(5, Math.round(rpe / 2))) as 1;
    const regions: Partial<Record<Region, number>> = {};
    (sportByActivity[a.id] ? sportRegions(sportByActivity[a.id]) : SPORT_REGIONS[a.sport] ?? []).forEach(([r, v]) => (regions[r] = v * (minutes / 12) * (rpe / 7)));
    out.push({ at: a.startedAt, regions, srpe: minutes * rpe, effort, minutes, title: a.name, exercises: [] });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
/** Regions a sport loads: hand-tuned for common sports, otherwise derived from the catalogue (muscles, leg / upper load). */
export function sportRegions(sport: string): [Region, number][] {
  const own = SPORT_REGIONS[activityOf(sport)];
  if (own && activityOf(sport) !== 'other') return own;
  const def = CATALOG.find(c => c.id === sport); if (!def) return [['quads', 0.5], ['shoulders', 0.4], ['abs', 0.3], ['calves', 0.4]];
  const out = new Map<Region, number>();
  def.muscles.forEach(m => MUSCLE_REGIONS[m].forEach(([r, v]) => out.set(r, Math.max(out.get(r) ?? 0, v * 0.8))));
  if (def.legLoad) { out.set('knees', 0.3 * def.legLoad); out.set('ankles', 0.3 * def.legLoad); }
  return [...out];
}
/** Planned sport sessions that have ended but are not checked in yet count as planned (typical RPE per type). */
export function sportEvents(d: SportsData, now: Date): LoadEvent[] {
  const today = todayIn(d.prefs.tz, now);
  return occurrences(d.plans, addDaysIso(today, -7), today).filter(o => !d.log[o.key] && occurrenceEnd(o, d.prefs.tz) <= now).map(o => {
    const rpe = TYPE_RPE[o.type], regions: Partial<Record<Region, number>> = {};
    sportRegions(o.sport).forEach(([r, v]) => (regions[r] = v * (o.minutes / 12) * (rpe / 7)));
    return { at: occurrenceStart(o, d.prefs.tz).toISOString(), regions, srpe: o.minutes * rpe, effort: Math.round(rpe / 2), minutes: o.minutes, title: o.sport, exercises: [] };
  });
}
export const rpeOf = (effort: number) => [0, 3, 4.5, 6, 7.5, 8.5, 9.5][Math.max(0, Math.min(6, effort))];

/** Recovery time constant (hours) per region before the personal factor. */
const TAU: Record<Region, number> = {
  quads: 30, hamstrings: 30, glutes: 28, lower_back: 30, chest: 24, upper_back: 24, shoulders: 24, hips: 24, groin: 26,
  biceps: 18, triceps: 18, forearms: 16, wrists: 22, calves: 18, abs: 16, obliques: 16, neck: 20, knees: 24, ankles: 22,
};
const toLevel = (units: number) => 4 * (1 - Math.exp(-units / 8));
/** Predicted fatigue (0–4, fractional) per region from training history. */
export function predictedFatigue(events: LoadEvent[], now: Date, model: RecoveryModel = emptyModel()): Record<Region, number> {
  const res = Object.fromEntries(REGIONS.map(r => [r, 0])) as Record<Region, number>;
  for (const e of events) {
    const h = (now.getTime() - new Date(e.at).getTime()) / 36e5; if (h < 0 || h > 24 * 7) continue;
    (Object.keys(e.regions) as Region[]).forEach(r => { res[r] += e.regions[r]! * Math.exp(-h / (TAU[r] * (model.regionFactor[r] ?? 1))); });
  }
  REGIONS.forEach(r => (res[r] = Math.round(toLevel(res[r]) * 10) / 10));
  return res;
}

export interface RegionStatus { level: Record<Region, number>; source: Record<Region, 'checkin' | 'evaluation' | 'model'>; pain: Partial<Record<Region, Complaint[]>>; reportedAt?: string;
  /** head-impact symptoms reported in the last 7 days and not cleared by a later check-in: no intensive training */
  headImpact?: boolean }
/**
 * Current status per region. A check-in from today is the truth for soreness (what you feel beats the model).
 * Without one, an earlier report fades by about one level a day and is combined with the model's prediction.
 * Complaints stay active until a later report no longer mentions them.
 */
export function regionStatus(events: LoadEvent[], checkins: RecoveryCheckin[], evals: TrainingEvaluation[], now: Date, today: string, model: RecoveryModel = emptyModel()): RegionStatus {
  const pred = predictedFatigue(events, now, model);
  const level = { ...pred }, source = Object.fromEntries(REGIONS.map(r => [r, 'model'])) as RegionStatus['source'];
  const reports = [...checkins.map(c => ({ at: c.at, body: c.body, today: c.date === today, kind: 'checkin' as const })), ...evals.map(e => ({ at: e.at, body: e.body, today: false, kind: 'evaluation' as const }))]
    .filter(r => (now.getTime() - new Date(r.at).getTime()) / 36e5 <= 96).sort((a, b) => b.at.localeCompare(a.at));
  const last = reports[0];
  const pain: RegionStatus['pain'] = {};
  if (last) REGIONS.forEach(r => { const c = last.body[r]?.complaints; if (c?.length) pain[r] = c; });
  const todayCheck = reports.find(r => r.today && r.kind === 'checkin');
  if (todayCheck) {
    REGIONS.forEach(r => { level[r] = todayCheck.body[r]?.level ?? 0; source[r] = 'checkin'; });
    // a check-in can clear complaints from an earlier evaluation
    REGIONS.forEach(r => { const c = todayCheck.body[r]?.complaints; if (c?.length) pain[r] = c; else delete pain[r]; });
  } else if (last) {
    const h = (now.getTime() - new Date(last.at).getTime()) / 36e5;
    REGIONS.forEach(r => {
      const rep = last.body[r]?.level; if (rep == null) return;
      const faded = Math.max(0, rep - h / (24 * (model.regionFactor[r] ?? 1)));
      if (faded > level[r]) { level[r] = Math.round(faded * 10) / 10; source[r] = last.kind; }
    });
  }
  // Head-impact symptoms stay active for 7 days (a check-in without symptoms does not clear them: that needs a professional).
  const headImpact = [...checkins, ...evals].some(x => x.headImpact && (now.getTime() - new Date(x.at).getTime()) / 864e5 <= 7);
  return { level, source, pain, reportedAt: todayCheck?.at, headImpact };
}
export const levelOf = (v: number): Level => (v >= 3.5 ? 4 : v >= 2.5 ? 3 : v >= 1.5 ? 2 : v >= 0.5 ? 1 : 0);

// ───────────────────────── Recovery Score ─────────────────────────
/** 90–100 excellent · 75–89 good · 50–74 adapted training · 25–49 light / recovery · 0–24 rest */
export type Readiness = 'excellent' | 'good' | 'adapted' | 'light' | 'rest';
export interface ScoreResult {
  score: number; raw: number; band: Readiness;
  parts: { key: string; value: number; weight: number }[];
  /** set when complaints lowered the score: they always weigh heavier than the calculation */
  cappedBy?: 'joint' | 'serious' | 'head';
  /** no check-in: estimated from training data only */
  estimated?: boolean;
  acwr: number | null; yesterdayLoad: number;
}
export const bandOf = (s: number): Readiness => (s >= 90 ? 'excellent' : s >= 75 ? 'good' : s >= 50 ? 'adapted' : s >= 25 ? 'light' : 'rest');
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Training load per local day (session-RPE: minutes × RPE). */
export function dailyLoad(events: LoadEvent[]): Map<string, { load: number; effort: number; n: number }> {
  const m = new Map<string, { load: number; effort: number; n: number }>();
  for (const e of events) { const k = dayKey(new Date(e.at)); const x = m.get(k) ?? { load: 0, effort: 0, n: 0 }; x.load += e.srpe; x.effort = Math.max(x.effort, e.effort); x.n++; m.set(k, x); }
  return m;
}
export function acuteChronic(events: LoadEvent[], now: Date) {
  const d = (n: number) => events.filter(e => { const h = (now.getTime() - new Date(e.at).getTime()) / 864e5; return h >= 0 && h < n; }).reduce((a, e) => a + e.srpe, 0);
  const acute = d(7), chronic = d(28) / 4;
  return { acute, chronic, acwr: chronic >= 200 ? Math.round((acute / chronic) * 100) / 100 : null };
}
export function recoveryScore(c: Pick<RecoveryCheckin, 'sleepQuality' | 'sleepHours' | 'energy' | 'physical' | 'mental' | 'readiness' | 'body' | 'headImpact'>, events: LoadEvent[], now: Date): ScoreResult {
  const h = c.sleepHours, hours = h < 5 ? 0 : h < 6 ? 0.4 : h < 7 ? 0.7 : h <= 9.5 ? 1 : 0.85;
  const levels: number[] = REGIONS.filter(r => !JOINTS.includes(r)).map(r => c.body[r]?.level ?? 0).sort((a, b) => b - a);
  const top = levels.slice(0, 3), sore = 1 - (0.6 * top[0] + 0.4 * (top.reduce((a, b) => a + b, 0) / 3)) / 4;
  const yest = events.filter(e => { const x = (now.getTime() - new Date(e.at).getTime()) / 36e5; return x >= 0 && x < 30; }).reduce((a, e) => a + e.srpe, 0);
  const ac = acuteChronic(events, now);
  const load = Math.max(0, 1 - Math.min(1, (yest / 500) * 0.5 + Math.max(0, (ac.acwr ?? 1) - 1.3) * 1.2));
  const parts = [
    { key: 'sleep', value: (c.sleepQuality - 1) / 4, weight: 0.15 }, { key: 'hours', value: hours, weight: 0.1 },
    { key: 'energy', value: (c.energy - 1) / 4, weight: 0.15 }, { key: 'soreness', value: sore, weight: 0.2 },
    { key: 'physical', value: (5 - c.physical) / 4, weight: 0.12 }, { key: 'mental', value: (5 - c.mental) / 4, weight: 0.06 },
    { key: 'readiness', value: (c.readiness - 1) / 4, weight: 0.12 }, { key: 'load', value: load, weight: 0.1 },
  ];
  const raw = Math.round(parts.reduce((a, p) => a + p.value * p.weight, 0) * 100);
  const complaints = Object.values(c.body).flatMap(x => x?.complaints ?? []);
  let score = raw, cappedBy: ScoreResult['cappedBy'];
  if (c.headImpact && score > 24) { score = 24; cappedBy = 'head'; }
  else if (complaints.some(x => x !== 'joint') && score > 49) { score = 49; cappedBy = 'serious'; }
  else if (complaints.includes('joint') && score > 74) { score = 74; cappedBy = 'joint'; }
  return { score, raw, band: bandOf(score), parts, cappedBy, acwr: ac.acwr, yesterdayLoad: Math.round(yest) };
}

/** Without a check-in: an estimate from training data only (soreness predicted by the model + load). Clearly flagged. */
export function estimatedScore(status: RegionStatus, events: LoadEvent[], now: Date): ScoreResult {
  const levels = REGIONS.filter(r => !JOINTS.includes(r)).map(r => status.level[r]).sort((a, b) => b - a);
  const sore = 1 - (0.6 * levels[0] + 0.4 * ((levels[0] + levels[1] + levels[2]) / 3)) / 4;
  const yest = events.filter(e => { const x = (now.getTime() - new Date(e.at).getTime()) / 36e5; return x >= 0 && x < 30; }).reduce((a, e) => a + e.srpe, 0);
  const ac = acuteChronic(events, now);
  const load = Math.max(0, 1 - Math.min(1, (yest / 500) * 0.5 + Math.max(0, (ac.acwr ?? 1) - 1.3) * 1.2));
  const parts = [{ key: 'soreness', value: sore, weight: 0.6 }, { key: 'load', value: load, weight: 0.4 }];
  let score = Math.round((sore * 0.6 + load * 0.4) * 100); const raw = score; let cappedBy: ScoreResult['cappedBy'];
  if (status.headImpact && score > 24) { score = 24; cappedBy = 'head'; }
  else if (Object.values(status.pain).some(c => c?.some(x => x !== 'joint')) && score > 49) { score = 49; cappedBy = 'serious'; }
  return { score, raw, band: bandOf(score), parts, cappedBy, acwr: ac.acwr, yesterdayLoad: Math.round(yest), estimated: true };
}

// ───────────────────────── learning ─────────────────────────
/** Updates the personal model after a check-in: regions that are sorer than predicted recover slower for this user. */
export function learn(model: RecoveryModel, check: RecoveryCheckin, events: LoadEvent[]): RecoveryModel {
  const now = new Date(check.at), next: RecoveryModel = { regionFactor: { ...model.regionFactor }, exerciseSoreness: { ...model.exerciseSoreness }, samples: model.samples + 1, updatedAt: check.at };
  const recent = events.filter(e => { const h = (now.getTime() - new Date(e.at).getTime()) / 36e5; return h > 6 && h < 72; });
  if (!recent.length) return { ...model, updatedAt: check.at };
  const pred = predictedFatigue(events, now, model);
  for (const r of REGIONS) {
    const trained = recent.some(e => (e.regions[r] ?? 0) >= 1);
    if (!trained || JOINTS.includes(r)) continue;
    const rep = check.body[r]?.level ?? 0;
    const ratio = Math.max(0.5, Math.min(2, (rep + 0.5) / (pred[r] + 0.5)));
    const cur = next.regionFactor[r] ?? 1;
    next.regionFactor[r] = Math.round(Math.max(0.6, Math.min(1.8, cur * 0.75 + cur * ratio * 0.25)) * 100) / 100;
  }
  // exercises from the most recent session vs. soreness in their main regions
  const last = [...recent].reverse().find(e => e.exercises.length);
  for (const id of last?.exercises ?? []) {
    const w = exerciseRegions(id); const main = (Object.keys(w) as Region[]).filter(r => w[r]! >= 0.9 && !JOINTS.includes(r));
    if (!main.length) continue;
    const rep = Math.max(...main.map(r => check.body[r]?.level ?? 0));
    const cur = next.exerciseSoreness[id] ?? { n: 0, avg: 0 };
    next.exerciseSoreness[id] = { n: cur.n + 1, avg: Math.round((cur.n ? cur.avg * 0.7 + rep * 0.3 : rep) * 100) / 100 };
  }
  return next;
}

export interface Insight { key: string; params?: Record<string, string | number> }
/** Patterns the app has learned. Only reported when there is enough data; otherwise says so honestly. */
export function insights(model: RecoveryModel, checkins: RecoveryCheckin[], evals: TrainingEvaluation[], events: LoadEvent[]): Insight[] {
  const out: Insight[] = [];
  const sore = Object.entries(model.exerciseSoreness).filter(([, v]) => v.n >= 2 && v.avg >= 2).sort((a, b) => b[1].avg - a[1].avg).slice(0, 3);
  if (sore.length) out.push({ key: 'rc.ins.sore_ex', params: { ex: sore.map(([id]) => id).join(','), n: sore.length } });
  const slow = (Object.entries(model.regionFactor) as [Region, number][]).filter(([, f]) => f >= 1.2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (slow.length) out.push({ key: 'rc.ins.slow', params: { regions: slow.map(([r]) => r).join(',') } });
  const fast = (Object.entries(model.regionFactor) as [Region, number][]).filter(([, f]) => f <= 0.85).slice(0, 3);
  if (fast.length) out.push({ key: 'rc.ins.fast', params: { regions: fast.map(([r]) => r).join(',') } });
  const byDate = new Map(checkins.filter(c => c.score != null).map(c => [c.date, c]));
  const daily = dailyLoad(events);
  const after = (pred: (eff: number) => boolean) => [...daily].filter(([, v]) => pred(v.effort)).map(([d]) => byDate.get(nextDay(d))?.score).filter((x): x is number => x != null);
  const hard = after(e => e >= 4), easy = after(e => e <= 3);
  if (hard.length >= 3 && easy.length >= 3) out.push({ key: 'rc.ins.heavy', params: { hard: avg(hard), easy: avg(easy) } });
  const pairs = checkins.map(c => ({ sleep: c.sleepQuality, ev: evals.find(e => e.at.slice(0, 10) === c.date) })).filter(x => x.ev);
  if (pairs.length >= 5) {
    const good = pairs.filter(x => x.sleep >= 4).map(x => x.ev!.energyLeft), bad = pairs.filter(x => x.sleep <= 2).map(x => x.ev!.energyLeft);
    if (good.length >= 2 && bad.length >= 2) out.push({ key: 'rc.ins.sleep', params: { good: avg(good, 1), bad: avg(bad, 1) } });
  }
  const effortVsNext = evals.filter(e => e.effort >= 4).length, total = evals.length;
  if (total >= 6) out.push({ key: 'rc.ins.intensity', params: { pct: Math.round((effortVsNext / total) * 100) } });
  const overload = [...daily.keys()].filter(d => (daily.get(d)?.effort ?? 0) >= 4 && (daily.get(nextDay(d))?.effort ?? 0) >= 4 && (byDate.get(nextDay(nextDay(d)))?.score ?? 100) < 50).length;
  if (overload >= 2) out.push({ key: 'rc.ins.overload', params: { n: overload } });
  if (!out.length) out.push({ key: 'rc.ins.none', params: { n: model.samples } });
  return out;
}
const avg = (xs: number[], d = 0) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10 ** d) / 10 ** d;
const nextDay = (iso: string) => { const t = new Date(iso + 'T12:00:00'); t.setDate(t.getDate() + 1); return dayKey(t); };

// ───────────────────────── helpers ─────────────────────────
export const REGION_PARTS: Record<Region, BodyPart[]> = {
  chest: ['chest'], shoulders: ['shoulders'], biceps: ['arms'], triceps: ['arms'], forearms: ['arms', 'wrists'], wrists: ['wrists'], upper_back: ['upper_back'], lower_back: ['lower_back'],
  abs: ['core'], obliques: ['core'], hips: ['hips'], glutes: ['glutes'], quads: ['quads'], hamstrings: ['hamstrings'], calves: ['calves'], neck: ['neck'], knees: ['knees'], ankles: ['ankles'], groin: ['groin'],
};
export const LEGS: Region[] = ['quads', 'hamstrings', 'glutes', 'calves', 'hips', 'groin'];
export const AREAS: Record<string, Region[]> = {
  legs: LEGS, push: ['chest', 'shoulders', 'triceps'], back: ['upper_back', 'lower_back'], arms: ['biceps', 'triceps', 'forearms'], core: ['abs', 'obliques'],
};
/** Name the body area that is the main problem, for explanations ("je benen", "je borst en schouders"). */
export function areaOf(regions: Region[]): string {
  const hit = Object.entries(AREAS).map(([k, rs]) => [k, rs.filter(r => regions.includes(r)).length] as const).sort((a, b) => b[1] - a[1])[0];
  return hit && hit[1] >= 2 ? hit[0] : regions[0] ?? 'legs';
}
export function dayRegionLoad(exs: Prescription[]): Partial<Record<Region, number>> {
  const out: Partial<Record<Region, number>> = {};
  for (const p of exs) { const w = exerciseRegions(p.exerciseId); (Object.keys(w) as Region[]).forEach(r => (out[r] = (out[r] ?? 0) + w[r]! * p.sets * (p.rpe / 8))); }
  return out;
}
export const dayExercisesOf = (d: WorkoutDay) => d.exercises;
export type { Note };
