// Adaptive trainer: turns feedback and explicit requests into *proposed* program changes.
// Every proposal is explainable (Note[]) and is applied only after the user confirms.
import { getExercise } from './exercises';
import { estimateMinutes, pickForSlot, dose, chooseStyle, timedDose, TIMED, fitToTime, isCardio, cardioPool, emphasisPool, emphasisDose, isEmphasis, orderEmphasis } from './generator';
import { allowedExercises, isAllowed, volumeCaps } from './safety';
import { generateProgram } from './generator';
import type { Mode } from './performance/qualities';
import type { Emphasis, Muscle, Note, Pattern, Prescription, Profile, Program, Session, Weekday, WorkoutDay } from './types';

export type CoachAction =
  | { type: 'shorten'; minutes: number; dayId?: string }
  | { type: 'easier'; dayId?: string }
  | { type: 'harder' }
  | { type: 'focus'; muscle: Muscle }
  | { type: 'reschedule'; missedDayId: string; toWeekday: Weekday }
  | { type: 'replace'; dayId?: string; exerciseId: string; withId: string }
  | { type: 'reduce_volume' }
  | { type: 'increase_reps' }
  | { type: 'cardio'; level: 'more' | 'less' }
  | { type: 'emphasis'; quality: Emphasis; on: boolean }
  | { type: 'mode'; mode: Mode; on: boolean };

export interface Proposal { actions: CoachAction[]; reasons: Note[]; summary: Note }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Days that have not happened yet (current week onward, excluding finished sessions). */
export function upcomingDays(prog: Program, sessions: Session[], currentWeek: number): WorkoutDay[] {
  const done = new Set(sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  return prog.days.filter(d => d.week >= currentWeek && !done.has(d.id));
}

// ───────────────────────── feedback → proposal ─────────────────────────
export function analyzeFeedback(sessions: Session[], p: Profile): Proposal | null {
  const recent = sessions.filter(s => s.status === 'finished' && s.feedback).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 3);
  if (!recent.length) return null;
  const fb = recent.map(s => s.feedback!);
  const avg = (k: 'difficulty' | 'energy' | 'recovery') => fb.reduce((a, f) => a + f[k], 0) / fb.length;
  const reasons: Note[] = [];
  const actions: CoachAction[] = [];

  if (fb[0].discomfort) reasons.push({ key: 'adapt.discomfort' }); // never auto-changes load; asks user to replace

  if (recent.length >= 2 && (avg('difficulty') >= 4.5 || avg('recovery') <= 2)) {
    actions.push({ type: 'reduce_volume' });
    reasons.push({ key: 'adapt.too_hard', params: { d: avg('difficulty').toFixed(1), r: avg('recovery').toFixed(1) } });
  }
  const poorSleep = fb.slice(0, 2).filter(f => (f.sleep ?? 3) <= 2).length;
  if (poorSleep >= 2 && !actions.some(a => a.type === 'reduce_volume')) {
    actions.push({ type: 'reduce_volume' });
    reasons.push({ key: 'adapt.sleep' });
  }
  if (fb[0].competitionSoon) reasons.push({ key: 'adapt.competition' });
  const incomplete = fb.filter(f => !f.completedAll).length;
  if (incomplete >= 2) {
    actions.push({ type: 'shorten', minutes: Math.max(20, p.minutesPerWorkout - 10) });
    reasons.push({ key: 'adapt.incomplete', params: { n: incomplete } });
  }
  if (recent.length >= 2 && avg('energy') <= 2 && !actions.length) {
    actions.push({ type: 'easier' });
    reasons.push({ key: 'adapt.low_energy' });
  }
  // Increase only with sustained evidence: easy, well recovered, complete, no discomfort — over 3 sessions.
  if (recent.length >= 3 && fb.every(f => f.difficulty <= 2 && f.recovery >= 4 && f.completedAll && !f.discomfort)) {
    actions.push({ type: 'increase_reps' });
    reasons.push({ key: 'adapt.too_easy' });
  }
  if (!actions.length && !reasons.length) return null;
  return { actions, reasons, summary: { key: actions.length ? 'adapt.summary' : 'adapt.summary_none' } };
}

// ───────────────────────── apply ─────────────────────────
export function applyActions(prog: Program, p: Profile, actions: CoachAction[], sessions: Session[], currentWeek: number, reason: Note): { program: Program; profile: Profile; changes: Note[] } {
  const next = clone(prog);
  let profile = clone(p);
  const changes: Note[] = [];
  const done = new Set(sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  const future = next.days.filter(d => d.week >= currentWeek && !done.has(d.id));
  const caps = volumeCaps(p);
  const target = (dayId?: string) => (dayId ? future.filter(d => d.id === dayId) : future);

  for (const a of actions) {
    switch (a.type) {
      case 'shorten': {
        for (const d of target(a.dayId)) {
          let g = 30;
          while (estimateMinutes(d.exercises) > a.minutes && g-- > 0) {
            const acc = [...d.exercises].reverse().find(e => e.sets > 2);
            if (acc && d.exercises.length <= 4) { acc.sets--; continue; }
            if (d.exercises.length > 3) { d.exercises.pop(); continue; }
            const any = [...d.exercises].reverse().find(e => e.sets > 1);
            if (any) any.sets--; else break;
          }
          d.estMinutes = estimateMinutes(d.exercises);
        }
        if (!a.dayId) profile.minutesPerWorkout = a.minutes;
        changes.push({ key: a.dayId ? 'chg.shorten_day' : 'chg.shorten', params: { min: a.minutes } });
        break;
      }
      case 'easier':
        for (const d of target(a.dayId)) d.exercises.forEach(e => { e.rpe = Math.max(5, e.rpe - 1); if (e.sets > 2) e.sets--; });
        target(a.dayId).forEach(d => (d.estMinutes = estimateMinutes(d.exercises)));
        changes.push({ key: a.dayId ? 'chg.easier_day' : 'chg.easier' });
        break;
      case 'reduce_volume':
        future.forEach(d => { d.exercises.forEach((e, i) => { if (i >= 2 && e.sets > 2) e.sets--; e.rpe = Math.max(5, e.rpe - 0.5); }); d.estMinutes = estimateMinutes(d.exercises); });
        changes.push({ key: 'chg.reduce_volume' });
        break;
      case 'harder': case 'increase_reps':
        future.forEach(d => d.exercises.forEach((e, i) => {
          if (i >= 2 && !e.timed) { e.repsMin += 1; e.repsMax += 1; }
          e.rpe = Math.min(caps.maxRpe, e.rpe + (a.type === 'harder' ? 0.5 : 0));
        }));
        changes.push({ key: a.type === 'harder' ? 'chg.harder' : 'chg.more_reps' });
        break;
      case 'focus': {
        if (!profile.priorityMuscles.includes(a.muscle)) profile.priorityMuscles = [...profile.priorityMuscles, a.muscle];
        const pats: Pattern[] = a.muscle === 'shoulders' ? ['isolation_shoulder', 'vertical_push'] : ['biceps', 'triceps', 'forearms'].includes(a.muscle) ? ['isolation_arm']
          : a.muscle === 'calves' ? ['calf'] : a.muscle === 'abs' ? ['core'] : ['glutes', 'hamstrings', 'quads'].includes(a.muscle) ? ['isolation_leg', 'hinge', 'lunge']
          : a.muscle === 'chest' ? ['horizontal_push'] : ['horizontal_pull', 'vertical_pull'];
        const pool = allowedExercises(profile);
        let added = 0;
        const perWeek = new Map<number, number>();
        for (const d of future) {
          if ((perWeek.get(d.week) ?? 0) >= 2) continue; // at most 2 extra slots per week
          const used = new Set(d.exercises.map(e => e.exerciseId));
          const ex = pickForSlot({ role: 'accessory', patterns: pats, muscle: a.muscle }, pool, profile, used, new Map(), next.seed);
          if (!ex) continue;
          const ds = dose(ex, 'accessory', chooseStyle(profile), profile);
          d.exercises.push({ exerciseId: ex.id, sets: 3, repsMin: ds.repsMin, repsMax: ds.repsMax, restSec: ds.restSec, rpe: ds.rpe, priority: true });
          d.estMinutes = estimateMinutes(d.exercises);
          perWeek.set(d.week, (perWeek.get(d.week) ?? 0) + 1); added++;
        }
        changes.push({ key: added ? 'chg.focus' : 'chg.focus_none', params: { muscle: a.muscle } });
        break;
      }
      case 'reschedule': {
        const missed = next.days.find(d => d.id === a.missedDayId);
        if (!missed) break;
        const clash = next.days.find(d => d.week === missed.week && d.weekday === a.toWeekday && d.id !== missed.id);
        if (clash) { changes.push({ key: 'chg.reschedule_clash' }); break; }
        missed.weekday = a.toWeekday;
        next.days.sort((x, y) => x.week - y.week || x.weekday - y.weekday);
        changes.push({ key: 'chg.reschedule', params: { day: a.toWeekday } });
        break;
      }
      case 'mode': {
        // Sports Performance training mode: rebuild the upcoming weeks with the same seed/start date (dates and history stay intact).
        if (!profile.athlete?.enabled) { changes.push({ key: 'chg.mode_no_athlete' }); break; }
        const set = new Set(profile.athlete.modes);
        if (a.on) set.add(a.mode); else set.delete(a.mode);
        if (!set.size) set.add('all_round');
        profile.athlete = { ...profile.athlete, modes: [...set] };
        const regen = generateProgram(profile, { seed: next.seed, now: next.createdAt });
        const keep = next.days.filter(d => d.week < currentWeek || done.has(d.id));
        const keepIds = new Set(keep.map(d => d.id));
        next.days = [...keep, ...regen.days.filter(d => d.week >= currentWeek && !keepIds.has(d.id))].sort((x, y) => x.week - y.week || x.weekday - y.weekday);
        next.phases = regen.phases; next.weeks = regen.weeks; next.rationale = regen.rationale;
        future.splice(0, future.length);
        changes.push({ key: a.on ? 'chg.mode_on' : 'chg.mode_off', params: { mode: a.mode } });
        break;
      }
      case 'cardio': {
        profile.cardio = a.level;
        if (a.level === 'less') {
          let removed = 0;
          future.forEach(d => { const before = d.exercises.length; d.exercises = d.exercises.filter(e => !isCardio(e.exerciseId)); removed += before - d.exercises.length; d.estMinutes = estimateMinutes(d.exercises); });
          changes.push({ key: 'chg.cardio_less', params: { n: removed } });
          break;
        }
        const pool = cardioPool(allowedExercises(profile));
        const usedWeek = new Map<string, number>();
        let added = 0;
        future.forEach((d, i) => {
          const existing = d.exercises.filter(e => isCardio(e.exerciseId));
          if (existing.length) existing.forEach(e => { if (!TIMED.has(e.exerciseId) || e.sets > 1) e.sets = Math.min(e.sets + 1, 8); else { e.repsMin = Math.min(e.repsMin + 300, 1800); e.repsMax = Math.min(e.repsMax + 300, 2400); } });
          else {
            const used = new Set(d.exercises.map(e => e.exerciseId));
            const ex = pickForSlot({ role: 'accessory', patterns: ['conditioning'] }, pool, profile, used, usedWeek, next.seed + i);
            if (!ex) return;
            usedWeek.set(ex.id, (usedWeek.get(ex.id) ?? 0) + 1);
            const ds = timedDose(ex.id, dose(ex, 'accessory', chooseStyle(profile), profile));
            d.exercises.push({ exerciseId: ex.id, sets: ds.sets, repsMin: ds.repsMin, repsMax: ds.repsMax, restSec: ds.restSec, rpe: ds.rpe, timed: TIMED.has(ex.id) || undefined });
            added++;
          }
          fitToTime(d.exercises, profile.minutesPerWorkout, e => isCardio(e.exerciseId));
          d.estMinutes = estimateMinutes(d.exercises);
        });
        changes.push({ key: added || future.length ? 'chg.cardio_more' : 'chg.cardio_none', params: { n: added } });
        break;
      }
      case 'emphasis': {
        const set = new Set(profile.emphasis ?? []);
        if (a.on) set.add(a.quality); else set.delete(a.quality);
        profile.emphasis = [...set];
        if (!a.on) {
          future.forEach(d => { d.exercises = d.exercises.filter(e => !isEmphasis(e.exerciseId, a.quality)); d.estMinutes = estimateMinutes(d.exercises); });
          changes.push({ key: 'chg.emph_off', params: { q: a.quality } });
          break;
        }
        const pool = emphasisPool(allowedExercises(profile), a.quality);
        const usedWeek = new Map<string, number>();
        let added = 0;
        future.forEach((d, i) => {
          if (d.exercises.some(e => isEmphasis(e.exerciseId, a.quality))) return;
          const used = new Set(d.exercises.map(e => e.exerciseId));
          const ex = pickForSlot({ role: 'accessory', patterns: ['power', 'skill', 'agility', 'conditioning'] }, pool, profile, used, usedWeek, next.seed + i);
          if (!ex) return;
          usedWeek.set(ex.id, (usedWeek.get(ex.id) ?? 0) + 1);
          const ds = emphasisDose(ex, profile);
          d.exercises.push({ exerciseId: ex.id, sets: ds.sets, repsMin: ds.repsMin, repsMax: ds.repsMax, restSec: ds.restSec, rpe: ds.rpe, timed: TIMED.has(ex.id) || undefined, priority: true });
          fitToTime(d.exercises, profile.minutesPerWorkout, e => isEmphasis(e.exerciseId) || (profile.cardio === 'more' && isCardio(e.exerciseId)));
          orderEmphasis(d.exercises);
          d.estMinutes = estimateMinutes(d.exercises);
          added++;
        });
        changes.push({ key: added ? 'chg.emph_on' : 'chg.emph_none', params: { q: a.quality } });
        break;
      }
      case 'replace': {
        if (!isAllowed(a.withId, profile)) { changes.push({ key: 'chg.blocked', params: { id: a.withId } }); break; }
        for (const d of target(a.dayId)) d.exercises.forEach(e => { if (e.exerciseId === a.exerciseId) e.exerciseId = a.withId; });
        changes.push({ key: 'chg.replace', params: { from: a.exerciseId, to: a.withId } });
        break;
      }
    }
  }
  // Final safety pass: anything that violates constraints is removed.
  next.days.forEach(d => { d.exercises = d.exercises.filter((e: Prescription) => getExercise(e.exerciseId) && isAllowed(e.exerciseId, profile)); });
  next.version += 1;
  next.adjustments.unshift({ at: new Date().toISOString(), reason, changes });
  return { program: next, profile, changes };
}
