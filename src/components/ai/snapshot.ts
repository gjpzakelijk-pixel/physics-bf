'use client';
// Builds the (already minimised) data snapshot the AI may read. Raw GPS tracks, photos, set-by-set logs and
// samples are never included; the server hands sections to the model only when the model asks for them.
import type { AiSnapshot } from '@/lib/ai/context';
import { getExercise } from '@/lib/engine/exercises';
import { sportName } from '@/lib/engine/sport-plan';
import type { Session, WorkoutDay } from '@/lib/engine/types';
import type { AppState } from '@/lib/store/types';
import type { useRecovery } from '../recovery/useRecovery';

type Rec = ReturnType<typeof useRecovery>;
const day = (iso: string) => iso.slice(0, 10);
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function buildSnapshot(state: AppState, r: Rec, page?: { name: string; detail?: string }): { snapshot: AiSnapshot; programDays: WorkoutDay[] } {
  const loc = r.locale as 'nl' | 'en', p = state.profile!, prog = state.program;
  const days = prog ? prog.days.filter(d => d.week === r.currentWeek) : [];
  const done = new Set(state.sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  const sessions = state.sessions.filter(s => s.status === 'finished').sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 40);
  const titleOf = (s: Session) => { const d = prog?.days.find(x => x.id === s.dayId); return d ? r.t(d.title) : 'Workout'; };
  const best: Record<string, { kg: number; reps: number; date: string; e: number }> = {};
  for (const s of state.sessions) for (const x of s.sets) if (x.completed && x.kg > 0) { const e = x.kg * (1 + x.reps / 30); if (!best[x.exerciseId] || e > best[x.exerciseId].e) best[x.exerciseId] = { kg: x.kg, reps: x.reps, date: day(x.at), e }; }
  const prs = Object.entries(best).sort((a, b) => b[1].date.localeCompare(a[1].date)).slice(0, 20).map(([id, v]) => ({ exercise: getExercise(id)?.name[loc] ?? id, kg: v.kg, reps: v.reps, date: v.date }));
  const ck = r.checkin, sc = r.score ?? r.estimate;
  const sore = Object.entries(r.status.level).filter(([, v]) => v >= 1).map(([region, level]) => ({ region, level: Math.round(level * 10) / 10 }));
  const pain = Object.entries(r.status.pain).filter(([, v]) => v && v.length).map(([region, c]) => ({ region, complaints: c as string[] }));
  const evals = [...r.rec.evaluations].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14).map(e => ({ date: day(e.at), kind: e.sport ? sportName(e.sport.sport, loc) : 'gym', effort: e.effort, feeling: e.feeling ?? null, complaints: e.complaints ?? [], note: e.note?.slice(0, 300) }));
  const sp = r.sports;
  const n = state.nutrition, pr = n.prefs;
  const eaten = n.logs.filter(l => l.date === r.today).reduce((a, l) => ({ kcal: a.kcal + l.kcal, p: a.p + l.p, c: a.c + l.c, f: a.f + l.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  const tgt = n.plan?.days.find(d => d.weekday === ((new Date().getDay() + 6) % 7))?.targets;
  const rhr = state.dailyMetrics.filter(m => m.type === 'resting_hr').sort((a, b) => b.date.localeCompare(a.date))[0]?.value ?? null;
  const hrActs = state.activities.filter(a => a.avgHr).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 10).map(a => ({ date: day(a.startedAt), sport: a.sport, avgHr: Math.round(a.avgHr!) }));
  const snapshot: AiSnapshot = {
    locale: loc, today: r.today, weekday: (new Date().getDay() + 6) % 7, tz: sp.prefs.tz, page,
    profile: p,
    program: prog ? { currentWeek: r.currentWeek, days: days.map(d => ({ id: d.id, weekday: d.weekday, title: r.t(d.title).slice(0, 80), done: done.has(d.id), minutes: d.estMinutes, exercises: d.exercises.slice(0, 14).map(e => ({ id: e.exerciseId, name: getExercise(e.exerciseId)?.name[loc] ?? e.exerciseId, sets: e.sets, reps: (e.timed ? `${e.repsMin}-${e.repsMax}s` : `${e.repsMin}-${e.repsMax}`), rpe: e.rpe, kg: e.suggestedKg })) })) } : null,
    training: { sessions: sessions.map(s => ({ date: day(s.startedAt), title: titleOf(s).slice(0, 80), minutes: s.finishedAt ? Math.round((Date.parse(s.finishedAt) - Date.parse(s.startedAt) - s.pausedMs) / 60000) : 0, effort: s.feedback?.difficulty ?? null, completedAll: s.feedback?.completedAll ?? null })), prs },
    recovery: { score: sc?.score ?? null, band: sc?.band ?? null, estimated: !r.score, checkinToday: ck ? { sleepQuality: ck.sleepQuality, sleepHours: ck.sleepHours, energy: ck.energy, physical: ck.physical, mental: ck.mental, readiness: ck.readiness, note: ck.note?.slice(0, 300) ?? null } : null, sore, pain, headImpact: !!r.status.headImpact, evaluations: evals },
    sports: { plans: sp.plans.slice(0, 20).map(x => ({ id: x.id, sport: sportName(x.sport, loc, x.customName), days: x.recurring ? x.weekdays.map(w => WD[w]).join(',') : x.date ?? '', time: `${x.start}-${x.end}`, type: x.type, level: x.level, active: x.active })),
      next7: r.occ.filter(o => o.date >= r.today).slice(0, 30).map(o => ({ date: o.date, sport: sportName(o.sport, loc, o.name), time: `${o.start}-${o.end}`, type: o.type })),
      recent: Object.entries(sp.log).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, 20).map(([k, v]) => { const pl = sp.plans.find(x => x.id === k.split(':')[0]); return { date: k.split(':')[1] ?? day(v.at), sport: pl ? sportName(pl.sport, loc, pl.customName) : '?', status: v.status, minutes: v.minutes }; }) },
    nutrition: pr ? { hasPlan: !!n.plan, styles: pr.styles.slice(0, 10), allergies: [...pr.allergies, ...pr.allergyOther].slice(0, 15), goals: pr.goals.slice(0, 10), targets: tgt ? { kcal: Math.round(tgt.kcal), protein: Math.round(tgt.p), carbs: Math.round(tgt.c), fat: Math.round(tgt.f) } : null, eatenToday: n.logs.some(l => l.date === r.today) ? { kcal: Math.round(eaten.kcal), protein: Math.round(eaten.p), carbs: Math.round(eaten.c), fat: Math.round(eaten.f) } : null, likes: pr.likes.slice(0, 20), dislikes: pr.dislikes.slice(0, 20) } : null,
    body: { weights: [...state.measurements].sort((a, b) => a.at.localeCompare(b.at)).slice(-20).map(m => ({ date: day(m.at), kg: m.weightKg })), targetKg: p.targetWeightKg ?? null },
    heart: rhr != null || hrActs.length ? { restingHr: rhr, recentAvgHr: hrActs } : null,
  };
  return { snapshot, programDays: days };
}
