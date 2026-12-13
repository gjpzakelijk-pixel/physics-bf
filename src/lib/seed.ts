// Development seed data: realistic sample history, always tagged via seedSessionIds so it can be
// told apart from and removed without touching real user data.
import type { Measurement, Program, Session } from './engine/types';
import { getExercise } from './engine/exercises';

export function buildSeedHistory(program: Program, startKg: number): { sessions: Session[]; measurements: Measurement[] } {
  const sessions: Session[] = [];
  const measurements: Measurement[] = [];
  const now = Date.now();
  const days = [...program.days.filter(d => d.week === 1)];
  let rand = 7;
  const rnd = () => ((rand = (rand * 9301 + 49297) % 233280) / 233280);
  // 3 weeks back, following the same weekly template
  for (let w = 3; w >= 1; w--) {
    days.forEach((d, i) => {
      const date = new Date(now - (w * 7 - i * 2 + 1) * 864e5); date.setHours(18, 0, 0, 0);
      const t0 = date.getTime();
      const sets = d.exercises.flatMap((e, ei) => {
        const ex = getExercise(e.exerciseId)!;
        const baseKg = ex.equipment.includes('barbell') ? 50 : ex.equipment.includes('machines') || ex.equipment.includes('cables') ? 35 : ex.equipment.includes('dumbbells') || ex.equipment.includes('kettlebells') ? 14 : 0;
        const kg = baseKg ? Math.round((baseKg + (3 - w) * (baseKg > 20 ? 2.5 : 1)) * 2) / 2 : 0;
        return Array.from({ length: e.sets }, (_, si) => ({
          exerciseId: e.exerciseId, setIndex: si, kg, reps: e.timed ? e.repsMin + 5 : Math.min(e.repsMax, e.repsMin + Math.floor(rnd() * 3) + (3 - w)),
          completed: true, at: new Date(t0 + (ei * 6 + si * 2) * 60000).toISOString(),
        }));
      });
      sessions.push({
        id: `seed-${w}-${i}`, dayId: `seed:${d.id}`, startedAt: date.toISOString(), finishedAt: new Date(t0 + d.estMinutes * 60000).toISOString(), pausedMs: 0,
        status: 'finished', exercises: d.exercises, skipped: [], sets,
        feedback: { difficulty: 3, energy: (3 + (i % 2)) as 3 | 4, completedAll: true, discomfort: false, recovery: 4 },
      });
    });
    measurements.push({ at: new Date(now - w * 7 * 864e5).toISOString(), weightKg: Math.round((startKg + w * 0.4) * 10) / 10 });
  }
  return { sessions, measurements };
}
