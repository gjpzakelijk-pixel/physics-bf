// Conservative progressive overload. Weight suggestions depend on performance AND feedback —
// completing a workout alone never increases load.
import { getExercise } from './exercises';
import type { Note, PR, Prescription, Session, SetLog } from './types';

export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : Math.round(kg * (1 + reps / 30) * 10) / 10);

export function increment(exId: string): number {
  const ex = getExercise(exId);
  if (!ex) return 0;
  if (ex.equipment.includes('barbell')) return ex.pattern === 'squat' || ex.pattern === 'hinge' ? 5 : 2.5;
  if (ex.equipment.includes('machines') || ex.equipment.includes('cables')) return 2.5;
  if (ex.equipment.includes('dumbbells') || ex.equipment.includes('kettlebells')) return 2;
  return 0; // bodyweight / bands progress via reps
}

export function lastPerformance(exId: string, sessions: Session[]): { session: Session; sets: SetLog[] } | undefined {
  const done = sessions.filter(s => s.status === 'finished').sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const s of done) {
    const sets = s.sets.filter(x => x.exerciseId === exId && x.completed);
    if (sets.length) return { session: s, sets };
  }
  return undefined;
}

export interface Suggestion { kg?: number; repsTarget: number; note: Note }

export function suggest(rx: Prescription, sessions: Session[]): Suggestion {
  const last = lastPerformance(rx.exerciseId, sessions);
  if (!last) return { repsTarget: rx.repsMin, note: { key: 'prog.first_time' } };
  const top = last.sets.reduce((a, b) => (b.kg > a.kg ? b : a));
  const fb = last.session.feedback;
  const hitTop = last.sets.length >= rx.sets && last.sets.every(s => s.reps >= rx.repsMax);
  const missed = last.sets.some(s => s.reps < rx.repsMin);
  const inc = increment(rx.exerciseId);
  const hard = fb ? fb.difficulty >= 5 || fb.recovery <= 2 || fb.discomfort : false;

  if (fb?.discomfort) return { kg: top.kg, repsTarget: rx.repsMin, note: { key: 'prog.hold_discomfort' } };
  if (missed) {
    const kg = inc ? Math.max(0, Math.round((top.kg * 0.9) / inc) * inc) : top.kg;
    return { kg, repsTarget: rx.repsMin, note: { key: 'prog.reduce', params: { kg } } };
  }
  if (hitTop && !hard && (fb ? fb.difficulty <= 4 : false)) {
    if (inc) return { kg: top.kg + inc, repsTarget: rx.repsMin, note: { key: 'prog.increase', params: { inc } } };
    return { kg: top.kg, repsTarget: Math.min(rx.repsMax + 2, top.reps + 1), note: { key: 'prog.more_reps' } };
  }
  if (hitTop && !fb) return { kg: top.kg, repsTarget: rx.repsMax, note: { key: 'prog.need_feedback' } };
  return { kg: top.kg, repsTarget: Math.min(rx.repsMax, Math.max(rx.repsMin, top.reps + 1)), note: { key: 'prog.hold' } };
}

export function computePRs(sessions: Session[]): PR[] {
  const best = new Map<string, PR>();
  for (const s of sessions) for (const x of s.sets) {
    if (!x.completed || x.kg <= 0) continue;
    const v = e1rm(x.kg, x.reps);
    const cur = best.get(x.exerciseId);
    if (!cur || v > cur.e1rm) best.set(x.exerciseId, { exerciseId: x.exerciseId, kg: x.kg, reps: x.reps, e1rm: v, at: x.at });
  }
  return [...best.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export const sessionVolume = (s: Session) => s.sets.filter(x => x.completed).reduce((a, x) => a + x.kg * x.reps, 0);
