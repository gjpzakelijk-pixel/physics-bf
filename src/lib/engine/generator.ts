// Rule-based, deterministic workout generator. Same profile + seed => same program.
// Live AI (when configured) may only *propose* edits; they are re-validated by safety.ts.
import { ATHLETIC_TIMED, EXERCISES, getExercise } from './exercises';
import { athleteOf, readiness, relevance, targetQualities, whyQualities } from './performance/athlete';
import { blockDose, orderBlocks, performanceBlocks, periodize, warmupMobility } from './performance/layer';
import { dateOfDay, dayFlag, planPhases, spans } from './performance/periodization';
import { fitsSport, sportDef } from './performance/catalog';
import type { Quality } from './performance/qualities';
import { allowedExercises, volumeCaps } from './safety';
import { SPORTS, mainSport, sportEmphasis, sportLoadByDay, sportsOf, weeklySportStress } from './sports';
import type {
  Emphasis, Exercise, Goal, Muscle, Note, Pattern, Prescription, Profile, Program, Split, Style, Weekday, WorkoutDay,
} from './types';

// ───────────────────────── helpers ─────────────────────────
export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const uid = (seed: number, s: string) => `${s}-${(hash(s + seed) % 1e9).toString(36)}`;

// ───────────────────────── split & style ─────────────────────────
export function chooseStyle(p: Profile): Style {
  const g = p.primaryGoal;
  if (g === 'strength') return 'strength';
  if (g === 'athletic') return 'athletic';
  if (g === 'mobility') return mainSport(p) ? 'athletic' : 'functional';
  if (mainSport(p) && (g === 'maintain' || g === 'endurance')) return 'athletic';
  if (g === 'endurance' || g === 'fat_loss') return p.goals.includes('muscle') || p.goals.includes('recomp') ? 'hypertrophy' : 'conditioning';
  return 'hypertrophy'; // muscle, weight_gain, recomp, maintain
}

export function chooseSplit(p: Profile, days: number): Split {
  if (days <= 3) return 'full_body';
  if (days === 4) return 'upper_lower';
  if (p.experience === 'beginner') return 'upper_lower';
  return 'push_pull_legs';
}

// ───────────────────────── templates ─────────────────────────
interface Slot { patterns: Pattern[]; muscle?: Muscle; role: 'main' | 'secondary' | 'accessory' }
const S = (role: Slot['role'], patterns: Pattern[], muscle?: Muscle): Slot => ({ role, patterns, muscle });

const T: Record<string, { title: string; focus: Muscle[]; slots: Slot[] }> = {
  fbA: { title: 'day.full_a', focus: ['quads', 'chest', 'back'], slots: [
    S('main', ['squat', 'lunge']), S('main', ['horizontal_push']), S('secondary', ['horizontal_pull']),
    S('secondary', ['hinge']), S('accessory', ['isolation_shoulder', 'vertical_push']), S('accessory', ['core'])] },
  fbB: { title: 'day.full_b', focus: ['hamstrings', 'back', 'shoulders'], slots: [
    S('main', ['hinge']), S('main', ['vertical_pull', 'horizontal_pull']), S('secondary', ['vertical_push', 'horizontal_push']),
    S('secondary', ['lunge', 'squat']), S('accessory', ['isolation_arm'], 'biceps'), S('accessory', ['core', 'carry'])] },
  fbC: { title: 'day.full_c', focus: ['glutes', 'chest', 'back'], slots: [
    S('main', ['lunge', 'squat']), S('main', ['horizontal_pull']), S('secondary', ['horizontal_push']),
    S('secondary', ['hinge']), S('accessory', ['isolation_arm'], 'triceps'), S('accessory', ['calf', 'core'])] },
  upper: { title: 'day.upper', focus: ['chest', 'back', 'shoulders'], slots: [
    S('main', ['horizontal_push']), S('main', ['horizontal_pull']), S('secondary', ['vertical_push', 'horizontal_push']),
    S('secondary', ['vertical_pull', 'horizontal_pull']), S('accessory', ['isolation_shoulder']),
    S('accessory', ['isolation_arm'], 'biceps'), S('accessory', ['isolation_arm'], 'triceps')] },
  lower: { title: 'day.lower', focus: ['quads', 'hamstrings', 'glutes'], slots: [
    S('main', ['squat']), S('main', ['hinge']), S('secondary', ['lunge']), S('accessory', ['isolation_leg'], 'hamstrings'),
    S('accessory', ['calf']), S('accessory', ['core'])] },
  push: { title: 'day.push', focus: ['chest', 'shoulders', 'triceps'], slots: [
    S('main', ['horizontal_push']), S('main', ['vertical_push', 'horizontal_push']), S('secondary', ['horizontal_push']),
    S('accessory', ['isolation_shoulder']), S('accessory', ['isolation_arm'], 'triceps')] },
  pull: { title: 'day.pull', focus: ['back', 'biceps'], slots: [
    S('main', ['vertical_pull', 'horizontal_pull']), S('main', ['horizontal_pull']), S('secondary', ['horizontal_pull', 'vertical_pull']),
    S('accessory', ['isolation_shoulder']), S('accessory', ['isolation_arm'], 'biceps'), S('accessory', ['carry', 'core'])] },
  legs: { title: 'day.legs', focus: ['quads', 'hamstrings', 'glutes', 'calves'], slots: [
    S('main', ['squat']), S('main', ['hinge']), S('secondary', ['lunge']), S('accessory', ['isolation_leg'], 'quads'),
    S('accessory', ['isolation_leg', 'hinge'], 'hamstrings'), S('accessory', ['calf'])] },
};

function rotation(split: Split, days: number): string[] {
  if (split === 'full_body') return ['fbA', 'fbB', 'fbC'].slice(0, Math.max(1, days)).concat(days > 3 ? ['fbA'] : []).slice(0, days);
  if (split === 'upper_lower') return ['upper', 'lower', 'upper', 'lower', 'upper', 'lower'].slice(0, days);
  return ['push', 'pull', 'legs', 'upper', 'lower', 'push'].slice(0, days === 6 ? 6 : days).map((k, i) => (days === 6 ? ['push', 'pull', 'legs'][i % 3] : k));
}

// ───────────────────────── scheduling ─────────────────────────
const SPREAD: Record<number, Weekday[]> = { 1: [2], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

export function scheduleDays(p: Profile): Weekday[] {
  const want = Math.min(6, Math.max(1, p.daysPerWeek));
  const blocked = new Set(p.restDays);
  const load = sportLoadByDay(p);
  const chosen: Weekday[] = [];
  // Preferred days always win. Remaining days: avoid hard sport days, keep sessions spread out.
  for (const d of p.preferredDays) if (!blocked.has(d) && !chosen.includes(d) && chosen.length < want) chosen.push(d);
  const spread = SPREAD[want];
  while (chosen.length < want) {
    let best: Weekday | null = null, bestScore = -Infinity;
    for (const d of [0, 1, 2, 3, 4, 5, 6] as Weekday[]) {
      if (blocked.has(d) || chosen.includes(d)) continue;
      let s = spread.includes(d) ? 1 : 0;
      s -= load[d] * 1.2;                                  // same day as a sport session
      s -= (load[(d + 1) % 7] >= 3 ? 0.8 : 0);             // day before a hard sport session
      s -= chosen.some(c => Math.abs(c - d) === 1 || Math.abs(c - d) === 6) ? 0.9 : 0; // back-to-back
      if (s > bestScore) { bestScore = s; best = d; }
    }
    if (best === null) break;
    chosen.push(best);
  }
  return chosen.sort((a, b) => a - b);
}

const LEG_HEAVY: Record<string, number> = { lower: 1, legs: 1, fbA: 0.6, fbB: 0.5, fbC: 0.6, upper: 0, push: 0, pull: 0 };
const UPPER_HEAVY: Record<string, number> = { upper: 1, push: 1, pull: 1, fbA: 0.5, fbB: 0.5, fbC: 0.5, lower: 0, legs: 0 };

/** Assign templates to weekdays so leg-heavy gym days avoid leg-heavy sport days (and vice versa). */
function arrangeAroundSports(keys: string[], days: Weekday[], p: Profile): string[] {
  const sports = sportsOf(p);
  if (!sports.length || keys.length < 2) return keys;
  const W = { light: 1, moderate: 2, hard: 3 } as const;
  const around = (d: number, kind: 'leg' | 'upper') => sports.reduce((a, s) => {
    const k = kind === 'leg' ? (SPORTS[s.sport] ?? SPORTS.other).legLoad : (SPORTS[s.sport] ?? SPORTS.other).upperLoad;
    const w = (s.days.includes(d as Weekday) ? 1 : 0) + (s.days.includes(((d + 1) % 7) as Weekday) ? 0.7 : 0) + (s.days.includes(((d + 6) % 7) as Weekday) ? 0.5 : 0);
    return a + k * W[s.intensity] * w;
  }, 0);
  const cost = (perm: string[]) => perm.reduce((a, k, i) => a + (LEG_HEAVY[k] ?? 0) * around(days[i], 'leg') + (UPPER_HEAVY[k] ?? 0) * around(days[i], 'upper')
    + (i > 0 && days[i] - days[i - 1] === 1 && perm[i] === perm[i - 1] ? 3 : 0), 0);
  let best = keys, bestCost = cost(keys);
  const permute = (arr: string[], l: number) => {
    if (l === arr.length) { const c = cost(arr); if (c < bestCost - 1e-9) { bestCost = c; best = [...arr]; } return; }
    for (let i = l; i < arr.length; i++) { [arr[l], arr[i]] = [arr[i], arr[l]]; permute(arr, l + 1); [arr[l], arr[i]] = [arr[i], arr[l]]; }
  };
  permute([...keys], 0);
  return best;
}

// ───────────────────────── selection ─────────────────────────
const PREF_SCORE = { favorite: 6, enjoy: 3, neutral: 0, dislike: -8, never: -1000 } as const;

function score(ex: Exercise, p: Profile, slot: Slot, used: Set<string>, usedWeek: Map<string, number>, seed: number): number {
  let s = PREF_SCORE[p.preferences[ex.id] ?? 'neutral'];
  const W = athleteW(p);
  if (W) { const a = athleteOf(p)!; s += fitsSport(ex.id, [a.primarySport, a.secondarySport]) ? relevance(ex, W) * 2.2 : -50; }   // sport-specific strength choices (e.g. single-leg & hinge work for football)
  const emph = sportEmphasis(p);
  if (emph.size) s += ex.primary.reduce((a, m) => a + (emph.get(m) ?? 0), 0) * 0.8;   // supports the user's sport
  if (used.has(ex.id)) s -= 1000;
  s -= (usedWeek.get(ex.id) ?? 0) * 1.5;                     // variety across the week
  const gym = p.location === 'commercial_gym' || p.location === 'home_gym';
  if (gym && slot.role !== 'accessory' && ex.pattern !== 'core') {
    // In a gym, loadable tools allow precise progression for main lifts.
    if (ex.equipment.every(e => e === 'bodyweight' || e === 'bands')) s -= ex.id.includes('pull_up') || ex.id === 'chin_up' ? 0 : 3;
  }
  s += ex.primary.filter(m => p.priorityMuscles.includes(m)).length * 1.5;
  if (slot.role === 'main') s += ex.compound ? 3 : -3;
  if (p.experience === 'beginner') s += ex.difficulty === 1 ? 2 : ex.difficulty === 3 ? -4 : 0;
  if (p.experience === 'advanced') s += ex.difficulty >= 2 && slot.role === 'main' ? 1.5 : 0;
  if (p.primaryGoal === 'strength' && slot.role === 'main' && ex.equipment.includes('barbell')) s += 2;
  s += slot.patterns.indexOf(ex.pattern) === 0 ? 1 : 0;      // prefer first-listed pattern
  s += (hash(ex.id + seed) % 100) / 1000;                    // deterministic tie-break
  return s;
}

const wCache = new WeakMap<Profile, Map<Quality, number> | null>();
function athleteW(p: Profile) {
  if (!wCache.has(p)) { const a = athleteOf(p); wCache.set(p, a ? targetQualities(a) : null); }
  return wCache.get(p)!;
}

export function pickForSlot(slot: Slot, pool: Exercise[], p: Profile, used: Set<string>, usedWeek: Map<string, number>, seed: number): Exercise | undefined {
  const cands = pool.filter(e => slot.patterns.includes(e.pattern) && (!slot.muscle || e.primary.includes(slot.muscle)));
  const ranked = cands.map(e => [e, score(e, p, slot, used, usedWeek, seed)] as const).filter(([, s]) => s > -500).sort((a, b) => b[1] - a[1]);
  return ranked[0]?.[0];
}

// ───────────────────────── prescriptions ─────────────────────────
interface Dose { sets: number; repsMin: number; repsMax: number; restSec: number; rpe: number }

export function dose(ex: Exercise, role: Slot['role'], style: Style, p: Profile): Dose {
  const exp = p.experience;
  const baseSets = role === 'main' ? (exp === 'beginner' ? 3 : 4) : role === 'secondary' ? 3 : exp === 'advanced' ? 3 : 2;
  let d: Dose;
  switch (style) {
    case 'strength':
      d = role === 'main' ? { sets: baseSets, repsMin: exp === 'beginner' ? 6 : 4, repsMax: exp === 'beginner' ? 8 : 6, restSec: 180, rpe: 7.5 }
        : { sets: baseSets, repsMin: 8, repsMax: 10, restSec: 120, rpe: 7 }; break;
    case 'athletic':
      d = role === 'main' ? { sets: baseSets, repsMin: 4, repsMax: 6, restSec: 150, rpe: 7 } : { sets: baseSets, repsMin: 8, repsMax: 12, restSec: 75, rpe: 7 }; break;
    case 'conditioning':
      d = { sets: baseSets, repsMin: 12, repsMax: 15, restSec: role === 'main' ? 75 : 45, rpe: 7 }; break;
    case 'functional':
      d = { sets: Math.min(baseSets, 3), repsMin: 8, repsMax: 12, restSec: 75, rpe: 6.5 }; break;
    default: // hypertrophy
      d = role === 'main' ? { sets: baseSets, repsMin: 6, repsMax: 10, restSec: 120, rpe: 7.5 }
        : role === 'secondary' ? { sets: baseSets, repsMin: 8, repsMax: 12, restSec: 90, rpe: 7.5 }
        : { sets: baseSets, repsMin: 10, repsMax: 15, restSec: 60, rpe: 8 };
  }
  if (ex.pattern === 'core' || ex.pattern === 'calf') { d.repsMin = Math.max(d.repsMin, 10); d.repsMax = Math.max(d.repsMax, 15); d.restSec = Math.min(d.restSec, 60); }
  if (p.primaryGoal === 'maintain') d.rpe -= 0.5;
  d.rpe = Math.min(d.rpe, volumeCaps(p).maxRpe);
  return d;
}

export const TIMED = new Set(['plank', 'side_plank', 'farmer_carry', 'kb_carry_march', 'interval_run', 'mountain_climber',
  'bike_intervals', 'rower_intervals', 'brisk_walk', 'jump_rope', 'shadow_boxing',
  'heavy_bag_rounds', 'slip_roll_drill', 'band_punches', 'ladder_in_out', 'ladder_lateral_shuffle', 'boxer_footwork', 'lateral_shuffle', 'skater_hops',
  ...ATHLETIC_TIMED]);
/** Work given in seconds instead of reps (holds, carries and cardio). */
export function timedDose(id: string, d: Dose): Dose {
  if (!TIMED.has(id)) return d;
  switch (id) {
    case 'interval_run': return { ...d, sets: 6, repsMin: 30, repsMax: 45, restSec: 90 };
    case 'bike_intervals': case 'rower_intervals': return { ...d, sets: 6, repsMin: 30, repsMax: 45, restSec: 75, rpe: Math.min(d.rpe, 8) };
    case 'brisk_walk': return { ...d, sets: 1, repsMin: 600, repsMax: 1200, restSec: 0, rpe: 5 };   // 10–20 min easy (zone 2)
    case 'jump_rope': return { ...d, sets: 4, repsMin: 60, repsMax: 90, restSec: 45 };
    case 'shadow_boxing': return { ...d, sets: 3, repsMin: 120, repsMax: 180, restSec: 60 };   // boxing-style rounds
    case 'mountain_climber': return { ...d, sets: 5, repsMin: 30, repsMax: 40, restSec: 30 };
    case 'heavy_bag_rounds': case 'slip_roll_drill': return { ...d, sets: 3, repsMin: 120, repsMax: 180, restSec: 60, rpe: 7 };   // rounds
    case 'band_punches': return { ...d, sets: 3, repsMin: 30, repsMax: 45, restSec: 45 };
    case 'ladder_in_out': case 'ladder_lateral_shuffle': case 'boxer_footwork': case 'lateral_shuffle': case 'skater_hops':
      return { ...d, sets: 4, repsMin: 20, repsMax: 30, restSec: 45, rpe: 7 };
    default: return { ...d, repsMin: 25, repsMax: 45, restSec: Math.min(d.restSec, 60) };
  }
}
export const isCardio = (id: string) => getExercise(id)?.pattern === 'conditioning';

// ───────────────────────── emphasis (power / boxing / footwork) ─────────────────────────
const EMPH_MATCH: Record<Emphasis, (e: Exercise) => boolean> = {
  power: e => e.pattern === 'power',
  boxing: e => e.pattern === 'skill' || e.id === 'shadow_boxing',
  footwork: e => e.pattern === 'agility' || e.id === 'jump_rope',
};
export const emphasisPool = (pool: Exercise[], q: Emphasis) => pool.filter(EMPH_MATCH[q]);
export const isEmphasis = (id: string, q?: Emphasis) => { const e = getExercise(id); if (!e) return false; return q ? EMPH_MATCH[q](e) : (Object.keys(EMPH_MATCH) as Emphasis[]).some(k => EMPH_MATCH[k](e)); };
/** Explosive and footwork drills go first (fresh nervous system), boxing technique after the main lifts. */
export function orderEmphasis(exs: Prescription[]) {
  const first = exs.filter(e => isEmphasis(e.exerciseId, 'footwork')).concat(exs.filter(e => isEmphasis(e.exerciseId, 'power')));
  const rest = exs.filter(e => !first.includes(e));
  exs.splice(0, exs.length, ...first, ...rest);
}
export function emphasisDose(ex: Exercise, p: Profile): Dose {
  if (ex.pattern === 'power') return { sets: p.experience === 'beginner' ? 3 : 4, repsMin: ex.equipment.includes('medball') ? 5 : 3, repsMax: ex.equipment.includes('medball') ? 8 : 5, restSec: 90, rpe: 7 };
  return timedDose(ex.id, { sets: 3, repsMin: 30, repsMax: 45, restSec: 45, rpe: 7 });
}
/** Prefer real cardio blocks (timed: bike/rower/walk/rope/shadow boxing/intervals) over rep-based jumps. */
export const cardioPool = (pool: Exercise[]) => { const c = pool.filter(e => e.pattern === 'conditioning' && TIMED.has(e.id)); return c.length ? c : pool; };

// ───────────────────────── duration ─────────────────────────
export function estimateMinutes(exs: Prescription[], warmupMin = 7, cooldownMin = 4): number {
  let sec = (warmupMin + cooldownMin) * 60;
  for (const e of exs) {
    const work = e.timed ? (e.repsMin + e.repsMax) / 2 : ((e.repsMin + e.repsMax) / 2) * 3.5 + 10;
    sec += e.sets * work + Math.max(0, e.sets - 1) * e.restSec + 75; // 75s setup/transition
  }
  return Math.round(sec / 60);
}

// ───────────────────────── main ─────────────────────────
export interface GenerateOptions { seed?: number; weeks?: number; now?: string }

export function generateProgram(p: Profile, opts: GenerateOptions = {}): Program {
  const seed = opts.seed ?? hash(JSON.stringify([p.goals, p.primaryGoal, p.equipment, p.location, p.daysPerWeek, p.experience]));
  const A = athleteOf(p);
  const W = A ? targetQualities(A) : null;
  const weeks = opts.weeks ?? (A ? Math.min(52, Math.max(4, A.programWeeks)) : 4);
  const rationale: Note[] = [];
  const weekdays = scheduleDays(p);
  const nDays = weekdays.length;
  if (nDays < p.daysPerWeek) rationale.push({ key: 'why.fewer_days', params: { n: nDays } });

  const style = chooseStyle(p);
  const split = chooseSplit(p, nDays);
  rationale.push({ key: `why.split.${split}`, params: { n: nDays } });
  rationale.push({ key: `why.style.${style}`, params: { goal: p.primaryGoal } });

  const pool = allowedExercises(p);
  const excludedCount = EXERCISES.length - pool.length;
  if (p.restrictions.length) rationale.push({ key: 'why.restrictions', params: { n: excludedCount } });
  if (p.priorityMuscles.length) rationale.push({ key: 'why.priority', params: { muscles: p.priorityMuscles.join(',') } });

  const caps = volumeCaps(p);
  const usedWeek = new Map<string, number>();
  const conditioningGoal = (['fat_loss', 'endurance', 'athletic'] as Goal[]).some(g => p.goals.includes(g));
  const keys = arrangeAroundSports(rotation(split, nDays), weekdays, p);
  const main = mainSport(p);
  const stress = weeklySportStress(p);
  if (main) rationale.push({ key: 'why.sport.main', params: { sport: main.sport, n: main.days.length } });
  if (sportsOf(p).length) rationale.push({ key: 'why.sport.schedule' });
  let limited = false;

  // Build week-1 template days
  const base: Omit<WorkoutDay, 'id' | 'week'>[] = keys.map((k, i) => {
    const tpl = T[k];
    const used = new Set<string>();
    const exs: Prescription[] = [];
    const slots = [...tpl.slots];
    // Priority muscles: add a targeted accessory slot when the day doesn't already cover them well.
    for (const m of p.priorityMuscles.slice(0, 2)) {
      const pats: Pattern[] = m === 'biceps' || m === 'triceps' || m === 'forearms' ? ['isolation_arm'] : m === 'shoulders' ? ['isolation_shoulder', 'vertical_push']
        : m === 'calves' ? ['calf'] : m === 'abs' ? ['core'] : m === 'quads' || m === 'hamstrings' ? ['isolation_leg', 'lunge', 'hinge']
        : m === 'glutes' ? ['hinge', 'lunge'] : m === 'chest' ? ['horizontal_push'] : ['horizontal_pull', 'vertical_pull'];
      slots.push(S('accessory', pats, m));
    }
    // Sport-specific support work (e.g. anti-rotation core and pulling for boxers).
    if (main) { const pats = (SPORTS[main.sport] ?? SPORTS.other).patterns; slots.push(S('accessory', [pats[i % pats.length], ...pats])); }
    // The sport already provides conditioning when practised regularly — no extra finishers then.
    const cardioPref = p.cardio ?? 'normal';
    if (cardioPref === 'more') slots.push(S('accessory', ['conditioning']));
    else if (cardioPref === 'normal' && conditioningGoal && style !== 'strength' && stress < 1.5) slots.push(S('accessory', ['conditioning', 'carry']));

    for (const slot of slots) {
      const src = p.cardio === 'more' && slot.patterns.length === 1 && slot.patterns[0] === 'conditioning' ? cardioPool(pool) : pool;
      const ex = pickForSlot(slot, src, p, used, usedWeek, seed + i);
      if (!ex) continue;
      used.add(ex.id);
      usedWeek.set(ex.id, (usedWeek.get(ex.id) ?? 0) + 1);
      const d = timedDose(ex.id, dose(ex, slot.role, style, p));
      const priority = ex.primary.some(m => p.priorityMuscles.includes(m));
      exs.push({ exerciseId: ex.id, sets: Math.min(caps.maxSetsPerExercise, d.sets + (priority && slot.role !== 'main' ? 1 : 0)),
        repsMin: d.repsMin, repsMax: d.repsMax, restSec: d.restSec, rpe: d.rpe, timed: TIMED.has(ex.id) || undefined, priority: priority || undefined });
    }
    // Extra qualities the user asked for (power / boxing technique / footwork & coordination).
    for (const q of p.emphasis ?? []) {
      const ex = pickForSlot({ role: 'accessory', patterns: ['power', 'skill', 'agility', 'conditioning'] }, emphasisPool(pool, q), p, used, usedWeek, seed + i + 7);
      if (!ex) continue;
      used.add(ex.id); usedWeek.set(ex.id, (usedWeek.get(ex.id) ?? 0) + 1);
      const d = emphasisDose(ex, p);
      exs.push({ exerciseId: ex.id, sets: d.sets, repsMin: d.repsMin, repsMax: d.repsMax, restSec: d.restSec, rpe: d.rpe, timed: TIMED.has(ex.id) || undefined, priority: true });
    }
    // Sports Performance: reaction/coordination → speed/power → strength → sport-specific → conditioning.
    let mob: string[] = [];
    if (A && W) {
      exs.forEach(e => { e.block = e.block ?? 'strength'; const ex = getExercise(e.exerciseId)!; const w = whyQualities(ex, W); if (w.length) e.why = w; });
      const ctx = { p, a: A, W, pool, used, usedWeek, seed: seed + i, timed: TIMED };
      const main = mainSport(p);
      exs.push(...performanceBlocks(ctx, i, keys.length, main ? main.days.length : 0));
      mob = warmupMobility(ctx);
    }
    if (p.cardio === 'more') exs.forEach(e => { if (isCardio(e.exerciseId)) e.sets = Math.max(e.sets, TIMED.has(e.exerciseId) ? e.sets : 3); });
    // Very restricted profiles: fill with any remaining safe exercise rather than leaving a near-empty day.
    if (exs.length < 3) {
      limited = true;
      for (const ex of pool) {
        if (exs.length >= 4) break;
        if (used.has(ex.id)) continue;
        used.add(ex.id);
        const d = timedDose(ex.id, dose(ex, 'accessory', style, p));
        exs.push({ exerciseId: ex.id, sets: d.sets, repsMin: d.repsMin, repsMax: d.repsMax, restSec: d.restSec, rpe: d.rpe, timed: TIMED.has(ex.id) || undefined });
      }
    }
    fitToTime(exs, p.minutesPerWorkout, e => isEmphasis(e.exerciseId) || (p.cardio === 'more' && isCardio(e.exerciseId)) || (!!e.block && e.block !== 'strength'));
    if (A) orderBlocks(exs); else orderEmphasis(exs);
    return {
      weekday: weekdays[i], title: tpl.title, focus: tpl.focus,
      warmup: A ? ['wu.general', ...mob.map(id => `wu.ex.${id}`), 'wu.activation', style === 'strength' || style === 'athletic' ? 'wu.ramp_heavy' : 'wu.ramp'] : warmupFor(tpl.focus, style),
      exercises: exs, cooldown: cooldownFor(tpl.focus),
      estMinutes: estimateMinutes(exs),
    };
  });

  if (limited) rationale.push({ key: 'why.limited' });
  for (const q of p.emphasis ?? []) rationale.push({ key: `why.emph.${q}` });
  if (p.cardio === 'more') rationale.push({ key: 'why.cardio.more' });
  else if (p.cardio === 'less') rationale.push({ key: 'why.cardio.less' });
  else if (stress >= 1.5 && conditioningGoal) rationale.push({ key: 'why.sport.conditioning' });
  // Recovery budget: lots of sport → less gym volume, so the user arrives fresh at sport sessions.
  if (stress >= 2.5) {
    base.forEach(d => d.exercises.forEach((e, i) => { if (i >= 2 && e.sets > 2) e.sets--; if (stress >= 4 && i < 2 && e.sets > 3) e.sets--; e.rpe = Math.max(6, e.rpe - 0.5); }));
    rationale.push({ key: 'why.sport.volume', params: { n: Math.round(stress) } });
  }
  const load = sportLoadByDay(p);
  base.forEach(d => { if (load[d.weekday] >= 3) d.exercises.forEach(e => { e.rpe = Math.max(6, e.rpe - 0.5); }); });
  if (base.some(d => load[d.weekday] >= 3)) rationale.push({ key: 'why.sport.sameday' });
  enforceWeeklyCaps(base.map(d => d.exercises), caps.weeklySetsPerMuscle, p.priorityMuscles);
  base.forEach(d => (d.estMinutes = estimateMinutes(d.exercises)));
  rationale.push({ key: 'why.duration', params: { min: p.minutesPerWorkout } });
  rationale.push({ key: p.experience === 'beginner' ? 'why.progression.beginner' : 'why.progression.std' });
  if (!A) rationale.push({ key: 'why.deload' });

  if (A && W) return expandAthlete(p, A, W, base, { seed, weeks, split, style, rationale, now: opts.now, caps });

  // Expand into a multi-week mesocycle: conservative progression + week-4 deload.
  const days: WorkoutDay[] = [];
  for (let w = 1; w <= weeks; w++) {
    for (const d of base) {
      const deload = w % 4 === 0;
      const exercises = d.exercises.map(e => progressWeek(e, w, deload, p));
      days.push({ ...d, id: uid(seed, `w${w}-${d.weekday}`), week: w, exercises, deload: deload || undefined, estMinutes: estimateMinutes(exercises) });
    }
  }

  return { id: uid(seed, 'prog' + (opts.now ?? '')), createdAt: opts.now ?? new Date().toISOString(), split, style, weeks, seed, days, rationale, version: 1, adjustments: [] };
}

/** Plan start: programs created Thu–Sun start the following Monday (same rule as lib/dates.ts). */
function planStart(nowIso: string) {
  const c = new Date(nowIso); const m = new Date(c); m.setHours(0, 0, 0, 0);
  const wd = (m.getDay() + 6) % 7; m.setDate(m.getDate() - wd);
  if (wd >= 3) m.setDate(m.getDate() + 7);
  return m;
}

function expandAthlete(p: Profile, A: NonNullable<ReturnType<typeof athleteOf>>, W: Map<Quality, number>, base: Omit<WorkoutDay, 'id' | 'week'>[],
  o: { seed: number; weeks: number; split: Split; style: Style; rationale: Note[]; now?: string; caps: ReturnType<typeof volumeCaps> }): Program {
  const createdAt = o.now ?? new Date().toISOString();
  const start = planStart(createdAt);
  const beginner = p.experience === 'beginner';
  const phases = planPhases(A, o.weeks, start, beginner);
  const r = o.rationale;
  const sp = sportDef(A.primarySport)!;
  const top = [...W.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([q]) => q);
  r.unshift({ key: 'why.perf.sport', params: { sport: A.primarySport, qs: top.join(',') } });
  for (const g of sp.roles ?? []) if (A.roles[g.id]) r.splice(1, 0, { key: 'why.perf.role', params: { role: `${A.primarySport}.${A.roles[g.id]}` } });
  r.push({ key: 'why.perf.order' });
  r.push({ key: 'why.perf.phases', params: { n: o.weeks } });
  if (beginner) r.push({ key: 'why.perf.beginner' });
  const ready = readiness(A);
  if (ready < -0.4) r.push({ key: 'why.perf.readiness' });
  for (const c of A.competitions) if (c.priority !== 'C') r.push({ key: 'why.perf.taper', params: { name: c.name, date: c.date } });
  if (A.matchDays.length) r.push({ key: 'why.perf.matchday' });

  const impactOf = (id: string) => getExercise(id)?.impact ?? 0;
  const days: WorkoutDay[] = [];
  for (let w = 1; w <= o.weeks; w++) {
    const phase = phases[w - 1];
    for (const d of base) {
      const date = dateOfDay(start, w, d.weekday);
      const flag = dayFlag(A, date, d.weekday);
      if (flag === 'skip') continue;
      let src = d.exercises;
      if (flag === 'priming') { const firstStrength = src.find(e => e.block === 'strength'); src = src.filter(e => e.block === 'reaction' || e.block === 'power' || e === firstStrength); }
      let exercises = src.map(e => ({ ...e, sets: Math.min(e.sets, o.caps.maxSetsPerExercise) })).map(e => periodize(progressWeek({ ...e }, ((w - 1) % 4) + 1, false, p), phase, flag, p, o.caps.maxRpe, impactOf)).filter((x): x is Prescription => !!x);
      // Low readiness (poor sleep / high fatigue / high load): one set less on everything but the first lift.
      if (ready < -0.4) exercises = exercises.map((e, k) => (k > 0 && e.sets > 2 ? { ...e, sets: e.sets - 1 } : e));
      exercises = exercises.map(e => ({ ...e, sets: Math.min(e.sets, o.caps.maxSetsPerExercise) }));
      if (!exercises.length) continue;
      days.push({ ...d, id: uid(o.seed, `w${w}-${d.weekday}`), week: w, exercises, phase, flag, deload: phase === 'deload' || undefined, estMinutes: estimateMinutes(exercises) });
    }
  }
  return { id: uid(o.seed, 'prog' + (o.now ?? '')), createdAt, split: o.split, style: o.style, weeks: o.weeks, seed: o.seed, days, rationale: r, version: 1, adjustments: [], phases: spans(phases) };
}

export function progressWeek(e: Prescription, w: number, deload: boolean, p: Profile): Prescription {
  if (deload) return { ...e, sets: Math.max(1, Math.round(e.sets * 0.6)), rpe: Math.max(5, e.rpe - 1.5), note: 'note.deload' };
  const step = (w - 1) % 4; // 0,1,2
  const maxRpe = volumeCaps(p).maxRpe;
  return { ...e, rpe: Math.min(maxRpe, e.rpe + step * 0.5) };
}

export function fitToTime(exs: Prescription[], budget: number, protect: (e: Prescription) => boolean = () => false) {
  // Trim: reduce accessory sets, then drop the last non-main, non-protected exercise.
  let guard = 40;
  while (estimateMinutes(exs) > budget && guard-- > 0) {
    const reducible = [...exs].reverse().find((e, idx) => e.sets > 2 && idx < exs.length - 2 && !protect(e));
    if (reducible) { reducible.sets -= 1; continue; }
    let drop = -1;
    for (let i = exs.length - 1; i >= 2; i--) if (!protect(exs[i])) { drop = i; break; }
    if (exs.length > 3 && drop >= 0) { exs.splice(drop, 1); continue; }
    const any = [...exs].reverse().find(e => e.sets > 1);
    if (any) { any.sets -= 1; continue; }
    break;
  }
}

function enforceWeeklyCaps(daysEx: Prescription[][], cap: number, priority: Muscle[] = []) {
  // Fractional counting: first listed primary muscle = 1 set, other primaries = 0.5.
  const counted = (e: Prescription) => !e.block || e.block === 'strength' || e.block === 'sport';
  const count = () => {
    const m = new Map<Muscle, number>();
    // Speed/power/reaction/conditioning/mobility blocks have their own low-volume doses and are not hypertrophy volume.
    daysEx.flat().filter(counted).forEach(e => getExercise(e.exerciseId)!.primary.forEach((mu, i) => m.set(mu, (m.get(mu) ?? 0) + e.sets * (i === 0 ? 1 : 0.5))));
    return m;
  };
  let guard = 200;
  for (let c = count(); guard-- > 0; c = count()) {
    const over = [...c.entries()].find(([mu, n]) => n > cap + (priority.includes(mu) ? 6 : 0));
    if (!over) break;
    // Trim accessories first (index >= 2 in each day), main lifts last.
    const tagged = daysEx.flatMap(d => { const mains = d.filter(e => !e.block || e.block === 'strength').slice(0, 2); return d.map(e => ({ e, main: mains.includes(e) })); });
    const hits = tagged.filter(x => counted(x.e) && getExercise(x.e.exerciseId)!.primary.includes(over[0]) && x.e.sets > 2);
    const target = (hits.filter(x => !x.main).sort((a, b) => b.e.sets - a.e.sets)[0] ?? hits.sort((a, b) => b.e.sets - a.e.sets)[0])?.e;
    if (!target) break;
    target.sets -= 1;
  }
}

function warmupFor(focus: Muscle[], style: Style): string[] {
  const upper = focus.some(m => ['chest', 'back', 'shoulders', 'biceps', 'triceps'].includes(m));
  const lower = focus.some(m => ['quads', 'hamstrings', 'glutes', 'calves'].includes(m));
  const w = ['wu.cardio'];
  if (upper) w.push('wu.shoulders');
  if (lower) w.push('wu.hips');
  w.push(style === 'strength' || style === 'athletic' ? 'wu.ramp_heavy' : 'wu.ramp');
  return w;
}
function cooldownFor(focus: Muscle[]): string[] {
  const lower = focus.some(m => ['quads', 'hamstrings', 'glutes', 'calves'].includes(m));
  return ['cd.walk', lower ? 'cd.stretch_lower' : 'cd.stretch_upper', 'cd.breathe'];
}
