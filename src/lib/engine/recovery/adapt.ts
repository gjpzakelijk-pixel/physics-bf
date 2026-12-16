// Adaptive Training Engine: decides which session fits the body today. It looks at the whole body (every exercise
// loads several regions), never just swaps one exercise. Every change is explained; nothing is applied until the
// user accepts. Complaints (joint pain, sharp pain, possible injury, swelling) block the region and lead to rest /
// professional advice, never to "training through the pain".
import { EXERCISES, getExercise } from '../exercises';
import { chooseStyle, dose, estimateMinutes, fitToTime, hash, pickForSlot, timedDose, TIMED } from '../generator';
import { findAlternatives } from '../replace';
import { allowedExercises, volumeCaps } from '../safety';
import type { Exercise, Note, Pattern, Prescription, Profile, Program, Session, Weekday, WorkoutDay } from '../types';
import { AREAS, JOINTS, LEGS, REGIONS, REGION_PARTS, areaOf, dayRegionLoad, exerciseRegions, regionStatus, sportRegions, type LoadEvent, type RecoveryCheckin, type RecoveryModel, type Region, type RegionStatus, type Readiness, type TrainingEvaluation } from './model';
import { addDaysIso, occurrences, occurrenceEnd, occurrenceStart, TYPE_RPE, type Occurrence, type SportsData } from '../sport-plan';

export type AdaptKind = 'as_planned' | 'adjusted' | 'refocus' | 'swap' | 'active_recovery' | 'rest';
export interface AdaptResult {
  kind: AdaptKind; original: WorkoutDay; adapted: WorkoutDay;
  reasons: Note[]; changes: Note[]; warnings: Note[];
  /** body parts that get mobility / recovery work today */
  mobilityParts: string[];
  /** another day of this week to swap with (kind 'swap') */
  swapWith?: { dayId: string; weekday: Weekday };
  /** share of the planned load on fatigued regions (0–1) */
  conflict: number; blocked: Region[]; sore: Region[];
}
export interface AdaptInput {
  day: WorkoutDay; profile: Profile; program: Program; sessions: Session[]; status: RegionStatus;
  band: Readiness | null; currentWeek: number; todayWeekday: Weekday; minutes?: number; seed?: number;
  /** external sport sessions on the same day and the next day (from "Mijn sporten") */
  sportToday?: { sport: string; type: string; minutes: number }[]; sportTomorrow?: { sport: string; type: string; minutes: number }[];
}
const clone = <T,>(x: T): T => structuredClone(x);
const W_MAIN = 0.5;
/** jumps, sprints and agility: avoided when legs, knees or ankles are sore */
const IMPACT = new Set<Pattern>(['power', 'speed', 'agility']);

/** Regions an exercise loads substantially (weight ≥ 0.5) or that carry joint stress (≥ 0.3). */
const mainRegions = (id: string) => { const w = exerciseRegions(id); return (Object.keys(w) as Region[]).filter(r => w[r]! >= (JOINTS.includes(r) ? 0.3 : W_MAIN)); };
const worstLevel = (id: string, s: RegionStatus) => Math.max(0, ...mainRegions(id).filter(r => !JOINTS.includes(r)).map(r => s.level[r]));
const hitsPain = (id: string, s: RegionStatus) => { const w = exerciseRegions(id); return (Object.keys(s.pain) as Region[]).some(r => (w[r] ?? 0) >= 0.25); };
/** Exercise is fine for today: no complaint region touched and main regions at most light soreness. */
const freshEnough = (e: Exercise, s: RegionStatus, max = 1) => !hitsPain(e.id, s) && mainRegions(e.id).every(r => JOINTS.includes(r) ? s.level[r] <= 1.5 : s.level[r] <= max + 0.4);

export function conflictOf(exs: Prescription[], s: RegionStatus) {
  const load = dayRegionLoad(exs); let total = 0, bad = 0;
  (Object.keys(load) as Region[]).forEach(r => { if (JOINTS.includes(r)) return; total += load[r]!; bad += load[r]! * Math.max(0, Math.min(1, (s.level[r] - 1) / 2)); });
  return total ? bad / total : 0;
}

export function adaptDay(i: AdaptInput): AdaptResult {
  const { day, profile: p, status: s } = i;
  const original = clone(day), reasons: Note[] = [], changes: Note[] = [], warnings: Note[] = [];
  const sore = REGIONS.filter(r => !JOINTS.includes(r) && s.level[r] >= 1.5).sort((a, b) => s.level[b] - s.level[a]);
  const blocked = Object.keys(s.pain) as Region[];
  const conflict = conflictOf(day.exercises, s);
  const parts = [...new Set([...sore, ...blocked].flatMap(r => REGION_PARTS[r]))];
  const base = { original, reasons, changes, warnings, mobilityParts: parts, conflict, blocked, sore };
  const serious = blocked.some(r => s.pain[r]!.some(c => c !== 'joint'));
  if (blocked.length) {
    warnings.push({ key: serious ? 'rc.warn.serious' : 'rc.warn.joint', params: { regions: blocked.join(',') } });
    if (serious) warnings.push({ key: 'rc.warn.doctor' });
  }
  const minutes = i.minutes ?? p.minutesPerWorkout;
  // Fixed safety rule: head-impact symptoms → no training at all and professional assessment. Nothing overrides this.
  if (s.headImpact) {
    warnings.unshift({ key: 'rc.warn.head' });
    reasons.push({ key: 'rc.why.head' });
    return { ...base, kind: 'rest', adapted: { ...clone(day), exercises: [], estMinutes: 0, flag: 'rc.rest' } };
  }
  const hardType = (t: string) => t === 'intensive' || t === 'sparring' || t === 'match';
  const matchTomorrow = (i.sportTomorrow ?? []).some(x => x.type === 'match');
  const hardToday = (i.sportToday ?? []).some(x => hardType(x.type));
  let band = i.band;
  if ((matchTomorrow || hardToday) && (band === 'excellent' || band === 'good' || band === null)) band = 'adapted';
  if (matchTomorrow) reasons.push({ key: 'rc.why.before_match' });
  else if (hardToday) reasons.push({ key: 'rc.why.same_day_sport', params: { sport: (i.sportToday ?? []).find(x => hardType(x.type))!.sport } });
  else if ((i.sportToday ?? []).length) changes.push({ key: 'rc.chg.sport_today', params: { sport: i.sportToday![0].sport } });

  // 1. Full rest or active recovery when the body (or a serious complaint) asks for it
  if (band === 'rest' || (serious && blocked.length >= 2)) {
    reasons.push({ key: band === 'rest' ? 'rc.why.rest' : 'rc.why.rest_pain' });
    return { ...base, kind: 'rest', adapted: { ...clone(day), exercises: [], estMinutes: 0, flag: 'rc.rest' } };
  }
  if (band === 'light') {
    reasons.push({ key: 'rc.why.active', params: { area: sore.length ? `rc.area.${areaOf(sore)}` : 'rc.area.body' } });
    const exs = activeRecovery(p, s, minutes);
    changes.push({ key: 'rc.chg.active' });
    return { ...base, kind: 'active_recovery', adapted: { ...clone(day), exercises: exs, estMinutes: estimateMinutes(exs, 5, 8), flag: 'rc.active' } };
  }

  // 2. A large share of the plan hits sore regions → swap with a fresher day, or train other regions today
  const heavyHits = day.exercises.filter(e => hitsPain(e.exerciseId, s) || worstLevel(e.exerciseId, s) >= 2).length;
  if (conflict >= 0.35 || heavyHits >= Math.ceil(day.exercises.length / 2)) {
    const area = areaOf(sore.length ? sore : blocked);
    const done = new Set(i.sessions.filter(x => x.status === 'finished').map(x => x.dayId));
    const later = i.program.days.filter(d => d.week === i.currentWeek && d.weekday > i.todayWeekday && !done.has(d.id) && d.id !== day.id)
      .map(d => ({ d, c: conflictOf(d.exercises, s), pain: d.exercises.filter(e => hitsPain(e.exerciseId, s)).length }))
      .filter(x => x.c <= 0.15 && !x.pain).sort((a, b) => a.c - b.c || a.d.weekday - b.d.weekday);
    if (later[0] && band !== 'adapted') {
      const other = later[0].d;
      reasons.push({ key: 'rc.why.swap', params: { area: `rc.area.${area}`, title: other.title, wd: other.weekday } });
      changes.push({ key: 'rc.chg.swap', params: { title: other.title, wd: other.weekday } });
      const adapted = clone(other); adapted.weekday = day.weekday;
      return { ...base, kind: 'swap', adapted, swapWith: { dayId: other.id, weekday: other.weekday } };
    }
    const rf = refocus(p, day, s, minutes, i.seed ?? hash(day.id));
    if (rf.length >= 3) {
      reasons.push({ key: 'rc.why.refocus', params: { area: `rc.area.${area}` } });
      changes.push({ key: 'rc.chg.refocus', params: { focus: focusText(rf) } });
      if (sore.some(r => LEGS.includes(r)) && !blocked.some(r => LEGS.includes(r) || r === 'knees' || r === 'ankles')) changes.push({ key: 'rc.chg.legs_active' });
      if (band === 'adapted') lighten(rf, changes, true);
      fitToTime(rf, minutes);
      return { ...base, kind: 'refocus', adapted: { ...clone(day), exercises: rf, estMinutes: estimateMinutes(rf), focus: [], flag: 'rc.refocus' } };
    }
    // nothing fresh to train → active recovery is the honest answer
    reasons.push({ key: 'rc.why.active', params: { area: `rc.area.${area}` } });
    const ar = activeRecovery(p, s, minutes); changes.push({ key: 'rc.chg.active' });
    return { ...base, kind: 'active_recovery', adapted: { ...clone(day), exercises: ar, estMinutes: estimateMinutes(ar, 5, 8), flag: 'rc.active' } };
  }

  // 3. Small adjustments: replace / lighten individual exercises, then check the load of every sore region
  const exs = clone(day.exercises);
  const used = new Set(exs.map(e => e.exerciseId));
  for (let k = 0; k < exs.length; k++) {
    const e = exs[k], ex = getExercise(e.exerciseId); if (!ex) continue;
    const legsSore = LEGS.some(r => s.level[r] >= 1.5) || s.level.knees >= 1 || s.level.ankles >= 1;
    const impact = legsSore && (IMPACT.has(ex.pattern) || (matchTomorrow && (ex.pattern === 'squat' || ex.pattern === 'hinge' || ex.pattern === 'lunge') && e.rpe >= 7));
    const worst = Math.max(worstLevel(e.exerciseId, s), impact ? 3 : 0), pain = hitsPain(e.exerciseId, s);
    if (pain || worst >= 3) {
      const okAlt = (x: Exercise) => freshEnough(x, s, 1) && !(legsSore && IMPACT.has(x.pattern));
      const alt = findAlternatives(e.exerciseId, p, pain ? 'discomfort' : 'variation', [...used], 12).find(a => okAlt(a.exercise))
        ?? EXERCISES.filter(x => x.pattern === ex.pattern && !used.has(x.id) && allowedIds(p).has(x.id) && okAlt(x))[0];
      if (alt) {
        const nx = 'exercise' in alt ? alt.exercise : alt;
        changes.push({ key: pain ? 'rc.chg.replace_pain' : 'rc.chg.replace', params: { ex: e.exerciseId, ex2: nx.id } });
        exs[k] = { ...e, exerciseId: nx.id, suggestedKg: undefined, note: 'rc.note.replaced', ...(TIMED.has(nx.id) ? { timed: true, ...pickTimed(nx.id, e) } : { timed: undefined }) };
        used.add(nx.id);
      } else { changes.push({ key: 'rc.chg.remove', params: { ex: e.exerciseId } }); exs.splice(k, 1); k--; }
    } else if (worst >= 2) {
      e.sets = Math.max(2, e.sets - 1); e.rpe = Math.max(5, e.rpe - 1); e.restSec += 30;
      if (e.suggestedKg) e.suggestedKg = Math.round(e.suggestedKg * 0.9 * 2) / 2;
      e.note = 'rc.note.lighter'; changes.push({ key: 'rc.chg.lighter', params: { ex: e.exerciseId } });
    } else if (worst >= 1.5) { e.rpe = Math.max(5, e.rpe - 0.5); e.restSec += 15; }
  }
  // indirect load: every sore region gets a budget for the whole session, counting secondary work too
  const before = dayRegionLoad(day.exercises);
  for (const r of sore) {
    const budget = (before[r] ?? 0) * Math.max(0.25, 1 - (s.level[r] - 1) / 3);
    let guard = 30;
    while ((dayRegionLoad(exs)[r] ?? 0) > budget + 0.01 && guard-- > 0) {
      const cands = exs.map((e, idx) => ({ e, idx, w: exerciseRegions(e.exerciseId)[r] ?? 0 })).filter(x => x.w > 0).sort((a, b) => b.w - a.w);
      const c = cands.find(x => x.e.sets > 1); if (!c) break;
      c.e.sets--; if (!changes.some(n => n.key === 'rc.chg.indirect' && n.params?.region === r)) changes.push({ key: 'rc.chg.indirect', params: { region: r } });
    }
  }
  if (band === 'adapted') lighten(exs, changes, false);
  // after changes: light core stability and mobility support recovery (when the trunk itself is fine)
  if (changes.length && !exs.some(e => getExercise(e.exerciseId)?.pattern === 'core') && s.level.abs < 1.5 && !s.pain.lower_back) {
    const c = ['dead_bug', 'bird_dog', 'side_plank', 'plank'].find(id => allowedIds(p).has(id) && !hitsPain(id, s));
    if (c) { exs.push({ exerciseId: c, sets: 2, repsMin: TIMED.has(c) ? 20 : 6, repsMax: TIMED.has(c) ? 30 : 8, restSec: 45, rpe: 5, timed: TIMED.has(c) || undefined, note: 'rc.note.core' }); changes.push({ key: 'rc.chg.core', params: { ex: c } }); }
  }
  if (exs.length < 3) {
    const extra = refocus(p, day, s, minutes, i.seed ?? hash(day.id)).filter(e => !exs.some(x => x.exerciseId === e.exerciseId)).slice(0, 3 - exs.length);
    if (extra.length) { exs.push(...extra); changes.push({ key: 'rc.chg.added', params: { n: extra.length } }); }
  }
  if (!changes.length) {
    reasons.push({ key: band === 'excellent' ? 'rc.why.good' : band === 'good' ? 'rc.why.ok' : 'rc.why.model_ok' });
    return { ...base, kind: 'as_planned', adapted: clone(day) };
  }
  fitToTime(exs, minutes);
  reasons.push({ key: sore.length ? 'rc.why.adjusted' : 'rc.why.adjusted_band', params: { area: `rc.area.${areaOf(sore.length ? sore : blocked)}` } });
  return { ...base, kind: 'adjusted', adapted: { ...clone(day), exercises: exs, estMinutes: estimateMinutes(exs), flag: 'rc.adjusted' } };
}

const allowedCache = new WeakMap<Profile, Set<string>>();
const allowedIds = (p: Profile) => { if (!allowedCache.has(p)) allowedCache.set(p, new Set(allowedExercises(p).map(e => e.id))); return allowedCache.get(p)!; };
function pickTimed(id: string, e: Prescription) { const d = timedDose(id, { sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, restSec: e.restSec, rpe: e.rpe }); return { repsMin: d.repsMin, repsMax: d.repsMax, restSec: d.restSec }; }
function lighten(exs: Prescription[], changes: Note[], already: boolean) {
  exs.forEach((e, i) => { e.rpe = Math.max(5, e.rpe - 1); if (i >= 2 && e.sets > 2) e.sets--; e.restSec += 30; });
  if (!already || !changes.some(c => c.key === 'rc.chg.band')) changes.push({ key: 'rc.chg.band' });
}

/** Builds today's session from regions that are recovered (e.g. chest, shoulders and core after a hard leg day). */
export function refocus(p: Profile, day: WorkoutDay, s: RegionStatus, minutes: number, seed: number): Prescription[] {
  const legsSore = LEGS.some(r => s.level[r] >= 1.5) || s.level.knees >= 1 || s.level.ankles >= 1;
  const pool = allowedExercises(p).filter(e => freshEnough(e, s, 1) && e.pattern !== 'mobility' && !(legsSore && IMPACT.has(e.pattern)));
  const style = chooseStyle(p), used = new Set<string>(), week = new Map<string, number>(), out: Prescription[] = [];
  const fresh = (rs: Region[]) => rs.every(r => s.level[r] <= 1.4 && !s.pain[r]);
  const plan: { role: 'main' | 'secondary' | 'accessory'; patterns: Pattern[]; ok: boolean }[] = [
    { role: 'main', patterns: ['horizontal_push'], ok: fresh(['chest']) },
    { role: 'main', patterns: ['horizontal_pull', 'vertical_pull'], ok: fresh(['upper_back']) },
    { role: 'secondary', patterns: ['vertical_push', 'isolation_shoulder'], ok: fresh(['shoulders']) },
    { role: 'main', patterns: ['squat', 'lunge'], ok: fresh(['quads', 'glutes']) && s.level.knees <= 1 },
    { role: 'secondary', patterns: ['hinge'], ok: fresh(['hamstrings', 'lower_back', 'glutes']) },
    { role: 'accessory', patterns: ['isolation_shoulder'], ok: fresh(['shoulders']) },
    { role: 'accessory', patterns: ['isolation_arm'], ok: fresh(['biceps', 'triceps']) },
    { role: 'accessory', patterns: ['core'], ok: fresh(['abs']) && !s.pain.lower_back },
    { role: 'accessory', patterns: ['core'], ok: fresh(['abs', 'obliques']) && !s.pain.lower_back },
  ];
  const target = Math.max(4, Math.min(6, day.exercises.length));
  for (const slot of plan) {
    if (out.length >= target + 1) break;
    if (!slot.ok) continue;
    const slotPool = slot.patterns.includes('core') ? pool.filter(e => e.primary.includes('abs')) : pool;
    const ex = pickForSlot({ role: slot.role, patterns: slot.patterns }, slotPool, p, used, week, seed); if (!ex) continue;
    used.add(ex.id);
    let d = dose(ex, slot.role, style, p); d = timedDose(ex.id, d);
    out.push({ exerciseId: ex.id, sets: d.sets, repsMin: d.repsMin, repsMax: d.repsMax, restSec: d.restSec, rpe: Math.min(d.rpe, volumeCaps(p).maxRpe), timed: TIMED.has(ex.id) || undefined, note: 'rc.note.refocus' });
  }
  fitToTime(out, minutes, e => getExercise(e.exerciseId)?.pattern === 'core');
  return out;
}
/** Low-intensity session: easy cardio that avoids sore / painful regions, plus light core stability. */
export function activeRecovery(p: Profile, s: RegionStatus, minutes: number): Prescription[] {
  const ok = allowedIds(p);
  const cardio = ['brisk_walk', 'bike_intervals', 'rower_intervals'].filter(id => ok.has(id) && !hitsPain(id, s));
  const out: Prescription[] = [];
  if (cardio[0]) out.push({ exerciseId: cardio[0], sets: 1, repsMin: Math.min(1200, Math.max(600, (minutes - 15) * 60)), repsMax: Math.min(1500, Math.max(900, (minutes - 10) * 60)), restSec: 0, rpe: 4, timed: true, note: 'rc.note.easy' });
  for (const id of ['dead_bug', 'bird_dog', 'plank', 'side_plank']) {
    if (out.length >= 3) break;
    if (ok.has(id) && !hitsPain(id, s) && s.level.abs <= 2) out.push({ exerciseId: id, sets: 2, repsMin: TIMED.has(id) ? 20 : 6, repsMax: TIMED.has(id) ? 30 : 8, restSec: 45, rpe: 5, timed: TIMED.has(id) || undefined, note: 'rc.note.easy' });
  }
  return out;
}
function focusText(exs: Prescription[]): string {
  const rs = new Set<string>();
  exs.forEach(e => { const w = exerciseRegions(e.exerciseId); (Object.keys(w) as Region[]).filter(r => w[r]! >= 1 && !JOINTS.includes(r)).forEach(r => rs.add(r)); });
  return [...rs].slice(0, 4).join(',');
}
export { AREAS };
/** Exercises that are fine to add today (manual editing): no complaint region, recovered main regions. */
export const freshExercises = (p: Profile, s: RegionStatus) => allowedExercises(p).filter(e => freshEnough(e, s, 1) && e.pattern !== 'mobility');
/** True when the original session would load regions with heavy soreness or complaints (show a warning). */
export const unsafeOriginal = (exs: Prescription[], s: RegionStatus) => ({ pain: exs.some(e => hitsPain(e.exerciseId, s)), heavy: exs.some(e => worstLevel(e.exerciseId, s) >= 3) });

// ───────────────────────── week planning ─────────────────────────

export interface WeekPlanInput {
  program: Program; profile: Profile; sessions: Session[]; events: LoadEvent[]; checkins: RecoveryCheckin[]; evals: TrainingEvaluation[];
  model: RecoveryModel; sports: SportsData; currentWeek: number; now: Date; today: string; todayWeekday: Weekday; band: Readiness | null;
}
export interface DayPlan extends AdaptResult { dayId: string; date: string; sportsToday: Occurrence[]; sportsTomorrow: Occurrence[] }
const occEvent = (o: Occurrence, tz: string): LoadEvent => {
  const rpe = TYPE_RPE[o.type], regions: Partial<Record<Region, number>> = {};
  sportRegions(o.sport).forEach(([r, v]) => (regions[r] = v * (o.minutes / 12) * (rpe / 7)));
  return { at: occurrenceStart(o, tz).toISOString(), regions, srpe: o.minutes * rpe, effort: Math.round(rpe / 2), minutes: o.minutes, title: o.sport, exercises: [] };
};
/**
 * Looks at today and every remaining training day this week with the full agenda (gym days, planned sport sessions,
 * matches) and the body status expected on that morning. Returns a plan per day; days that stay as planned have kind 'as_planned'.
 */
export function planWeek(i: WeekPlanInput): DayPlan[] {
  const tz = i.sports.prefs.tz, done = new Set(i.sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  const end = addDaysIso(i.today, 6 - i.todayWeekday + 1);
  const occ = occurrences(i.sports.plans, i.today, end);
  const days = i.program.days.filter(d => d.week === i.currentWeek && d.weekday >= i.todayWeekday && !done.has(d.id)).sort((a, b) => a.weekday - b.weekday);
  return days.map(d => {
    const date = addDaysIso(i.today, d.weekday - i.todayWeekday);
    const morning = new Date(new Date(date + 'T07:00:00Z').getTime());
    const isToday = date === i.today;
    // future load: planned sport sessions that end before this day's morning (and after now)
    const future = occ.filter(o => !i.sports.log[o.key] && occurrenceEnd(o, tz) > i.now && occurrenceEnd(o, tz) <= morning).map(o => occEvent(o, tz));
    const status = regionStatus([...i.events, ...future], i.checkins, i.evals, isToday ? i.now : morning, isToday ? i.today : date, i.model);
    const sportsToday = occ.filter(o => o.date === date), sportsTomorrow = occ.filter(o => o.date === addDaysIso(date, 1));
    const r = adaptDay({
      day: d, profile: i.profile, program: i.program, sessions: i.sessions, status, band: isToday ? i.band : null, currentWeek: i.currentWeek, todayWeekday: d.weekday,
      sportToday: sportsToday.map(o => ({ sport: o.sport, type: o.type, minutes: o.minutes })), sportTomorrow: sportsTomorrow.map(o => ({ sport: o.sport, type: o.type, minutes: o.minutes })),
    });
    return { ...r, dayId: d.id, date, sportsToday, sportsTomorrow };
  });
}
