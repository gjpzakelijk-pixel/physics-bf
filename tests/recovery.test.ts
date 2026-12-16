import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateProgram } from '../src/lib/engine/generator';
import { getExercise } from '../src/lib/engine/exercises';
import { CORE_META, getMob } from '../src/lib/engine/mobility';
import { POSES } from '../src/components/exercise/poses';
import {
  adaptDay, buildCore, conflictOf, emptyModel, exerciseRegions, insights, learn, loadEvents, predictedFatigue, recommendCore, recoveryScore, regionStatus,
  type BodyReport, type RecoveryCheckin, type Region, type RegionStatus,
} from '../src/lib/engine/recovery';
import type { Profile, Session, WorkoutDay } from '../src/lib/engine/types';

const P: Profile = { name: 'T', age: 30, heightCm: 180, weightKg: 80, targetWeightKg: 80, experience: 'intermediate', activity: 'moderate', goals: ['muscle'], primaryGoal: 'muscle', daysPerWeek: 4, preferredDays: [0, 1, 3, 4], restDays: [], minutesPerWorkout: 60, location: 'commercial_gym', equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '', excludedExercises: [], locale: 'nl', units: 'metric' };
const prog = generateProgram(P, { seed: 7, now: '2026-12-14T08:00:00Z' });
const NOW = new Date('2026-12-16T09:00:00Z'), TODAY = '2026-12-16';
const legLoad = (d: WorkoutDay) => d.exercises.reduce((a, e) => { const w = exerciseRegions(e.exerciseId); return a + (w.quads ?? 0) + (w.hamstrings ?? 0) + (w.glutes ?? 0); }, 0);
const legDays = prog.days.filter(d => d.week === 1).sort((a, b) => legLoad(b) - legLoad(a));
const legDay = legDays[0];
const session = (d: WorkoutDay, at: string, difficulty: 1 | 2 | 3 | 4 | 5): Session => ({
  id: `s-${d.id}-${at}`, dayId: d.id, startedAt: at, finishedAt: new Date(new Date(at).getTime() + 70 * 6e4).toISOString(), pausedMs: 0, status: 'finished', exercises: d.exercises, skipped: [],
  sets: d.exercises.flatMap(e => Array.from({ length: e.sets }, (_, i) => ({ exerciseId: e.exerciseId, setIndex: i, reps: e.repsMax, kg: 40, completed: true, at }))),
  feedback: { difficulty, energy: 2, completedAll: true, discomfort: false, recovery: 2 },
});
const check = (body: BodyReport, o: Partial<RecoveryCheckin> = {}): RecoveryCheckin => ({ id: 'c', date: TODAY, at: NOW.toISOString(), sleepQuality: 4, sleepHours: 7.5, energy: 3, physical: 3, mental: 2, readiness: 3, body, ...o });
const statusFor = (body: BodyReport, sessions: Session[] = [session(legDay, '2026-12-15T17:00:00Z', 5)]) => {
  const ev = loadEvents(sessions, [], []);
  return { ev, st: regionStatus(ev, [check(body)], [], NOW, TODAY) };
};

test('practical example: very heavy leg day yesterday → legs are spared, chest/shoulders/core trained, clearly explained', () => {
  const { ev, st } = statusFor({ quads: { level: 3 }, hamstrings: { level: 2 }, shoulders: { level: 0 }, chest: { level: 0 } });
  const sc = recoveryScore(check({ quads: { level: 3 }, hamstrings: { level: 2 } }), ev, NOW);
  assert.ok(sc.score >= 40, `score ${sc.score}`);
  // the planned session is the leg day again (no other day left this week → no swap possible)
  const lone = { ...prog, days: [legDay] };
  const r = adaptDay({ day: legDay, profile: P, program: lone, sessions: [], status: st, band: sc.band, currentWeek: 1, todayWeekday: legDay.weekday });
  assert.equal(r.kind, 'refocus');
  assert.ok(r.reasons.some(n => n.key === 'rc.why.refocus' && n.params?.area === 'rc.area.legs'));
  assert.ok(r.changes.some(n => n.key === 'rc.chg.legs_active'));
  const regions = (id: string) => exerciseRegions(id);
  for (const e of r.adapted.exercises) assert.ok((regions(e.exerciseId).quads ?? 0) < 0.5 && (regions(e.exerciseId).hamstrings ?? 0) < 0.5, `${e.exerciseId} loads the legs`);
  const pats = r.adapted.exercises.map(e => getExercise(e.exerciseId)!.pattern);
  assert.ok(pats.includes('horizontal_push') && pats.includes('core') && pats.some(x => x === 'vertical_push' || x === 'isolation_shoulder'), pats.join());
  assert.ok(r.mobilityParts.includes('quads') && r.mobilityParts.includes('hamstrings'));
  assert.ok(conflictOf(r.adapted.exercises, st) < 0.1);
  assert.deepEqual(r.original, legDay, 'original kept unchanged');
});

test('swap: when a fresher day is planned later this week, the days are swapped instead', () => {
  const { st } = statusFor({ quads: { level: 3 }, hamstrings: { level: 2 }, glutes: { level: 2 } });
  const today = legDay.weekday;
  const r = adaptDay({ day: legDay, profile: P, program: prog, sessions: [], status: st, band: 'sufficient', currentWeek: 1, todayWeekday: (today === 0 ? 0 : today - 1) as 0 });
  if (r.kind === 'swap') { const other = prog.days.find(d => d.id === r.swapWith!.dayId)!; assert.ok(conflictOf(other.exercises, st) <= 0.15); assert.equal(r.adapted.weekday, legDay.weekday); }
  else assert.equal(r.kind, 'refocus');
});

test('complaints: sharp knee pain blocks every exercise that stresses the knee and advises a professional', () => {
  const { st } = statusFor({ knees: { level: 0, complaints: ['sharp'] } }, []);
  const r = adaptDay({ day: legDay, profile: P, program: { ...prog, days: [legDay] }, sessions: [], status: st, band: 'sufficient', currentWeek: 1, todayWeekday: legDay.weekday });
  assert.ok(r.warnings.some(w => w.key === 'rc.warn.doctor'));
  for (const e of r.adapted.exercises) assert.ok((exerciseRegions(e.exerciseId).knees ?? 0) < 0.25, `${e.exerciseId} stresses the knee`);
  const sc = recoveryScore(check({ knees: { level: 0, complaints: ['sharp'] } }, { sleepQuality: 5, energy: 5, readiness: 5, physical: 1 }), [], NOW);
  assert.equal(sc.score, 39); assert.equal(sc.cappedBy, 'serious');
});

test('bands: rest → rest day, insufficient → active recovery with easy cardio and light core', () => {
  const st: RegionStatus = regionStatus([], [], [], NOW, TODAY);
  const day = prog.days[0];
  assert.equal(adaptDay({ day, profile: P, program: prog, sessions: [], status: st, band: 'rest', currentWeek: 1, todayWeekday: day.weekday }).kind, 'rest');
  const a = adaptDay({ day, profile: P, program: prog, sessions: [], status: st, band: 'insufficient', currentWeek: 1, todayWeekday: day.weekday });
  assert.equal(a.kind, 'active_recovery');
  assert.ok(a.adapted.exercises.every(e => e.rpe <= 5));
  assert.ok(a.adapted.exercises.some(e => getExercise(e.exerciseId)!.pattern === 'conditioning'));
});

test('moderate soreness: exercises get lighter and indirect load (secondary muscles) is budgeted too', () => {
  const push = prog.days.filter(d => d.week === 1).sort((a, b) => b.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).chest ?? 0), 0) - a.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).chest ?? 0), 0))[0];
  const st = regionStatus([], [check({ chest: { level: 2 }, triceps: { level: 2 } })], [], NOW, TODAY);
  const r = adaptDay({ day: push, profile: P, program: { ...prog, days: [push] }, sessions: [], status: st, band: 'good', currentWeek: 1, todayWeekday: push.weekday });
  assert.ok(['adjusted', 'refocus'].includes(r.kind), r.kind);
  const before = push.exercises.reduce((a, e) => a + (exerciseRegions(e.exerciseId).triceps ?? 0) * e.sets, 0);
  const after = r.adapted.exercises.reduce((a, e) => a + (exerciseRegions(e.exerciseId).triceps ?? 0) * e.sets, 0);
  assert.ok(after < before, `triceps load ${after} vs ${before}`);
});

test('fresh body: plan stays as it is', () => {
  const st = regionStatus([], [check({})], [], NOW, TODAY);
  const r = adaptDay({ day: legDay, profile: P, program: prog, sessions: [], status: st, band: 'good', currentWeek: 1, todayWeekday: legDay.weekday });
  assert.equal(r.kind, 'as_planned'); assert.deepEqual(r.adapted.exercises, legDay.exercises);
});

test('recovery score bands and model prediction', () => {
  const great = recoveryScore(check({}, { sleepQuality: 5, sleepHours: 8, energy: 5, physical: 1, mental: 1, readiness: 5 }), [], NOW);
  assert.ok(great.score >= 90 && great.band === 'good');
  const poor = recoveryScore(check({ quads: { level: 4 }, hamstrings: { level: 4 }, glutes: { level: 3 } }, { sleepQuality: 1, sleepHours: 4, energy: 1, physical: 5, mental: 5, readiness: 1 }), [], NOW);
  assert.ok(poor.score < 20 && poor.band === 'rest', `poor ${poor.score}`);
  const ev = loadEvents([session(legDay, '2026-12-15T17:00:00Z', 5)], [], []);
  const f = predictedFatigue(ev, NOW);
  assert.ok(f.quads >= 2 && f.chest <= 0.5, `quads ${f.quads} chest ${f.chest}`);
  assert.ok(predictedFatigue(ev, new Date('2026-12-19T09:00:00Z')).quads < f.quads);
});

test('learning: sorer than predicted → slower recovery factor and exercise soreness remembered', () => {
  const ev = loadEvents([session(legDay, '2026-12-15T17:00:00Z', 3)], [], []);
  const m = learn(emptyModel(), check({ quads: { level: 4 }, hamstrings: { level: 4 }, glutes: { level: 4 } }), ev);
  assert.ok((m.regionFactor.quads ?? 1) > 1);
  assert.ok(Object.values(m.exerciseSoreness).some(v => v.avg >= 3));
  const st = regionStatus(ev, [], [], new Date('2026-12-17T20:00:00Z'), '2026-12-17', m), st0 = regionStatus(ev, [], [], new Date('2026-12-17T20:00:00Z'), '2026-12-17');
  assert.ok(st.level.quads > st0.level.quads);
  assert.ok(insights(m, [], [], ev).length >= 1);
});

test('core library: ≥36 exercises, complete metadata, animations exist, variants are real', () => {
  const ids = Object.keys(CORE_META); assert.ok(ids.length >= 36, `${ids.length}`);
  for (const id of ids) {
    const e = getMob(id)!; const m = CORE_META[id];
    assert.ok(e, id); assert.ok((POSES as Record<string, unknown>)[e.pose], `${id} pose ${e.pose}`);
    assert.ok(e.steps.nl.length >= 2 && e.mistakes.nl.length >= 1 && m.primary.length && m.breathing.nl && m.restSec >= 0, id);
    if (m.easier) assert.ok(getMob(m.easier), `${id} easier ${m.easier}`);
    if (m.harder) assert.ok(getMob(m.harder), `${id} harder ${m.harder}`);
  }
});

test('daily core: adapts to soreness and recent core work, never two heavy ab exercises in a row', () => {
  const st = (abs: number): RegionStatus => { const s = regionStatus([], [], [], NOW, TODAY); s.level.abs = abs; return s; };
  assert.equal(recommendCore({ band: 'good', status: st(3), history: [], today: TODAY, profile: P, trainingToday: false }).kind, 'recovery');
  assert.equal(recommendCore({ band: 'good', status: st(0), history: [{ date: TODAY.replace('16', '15'), kind: 'advanced20' }], today: TODAY, profile: P, trainingToday: false }).kind, 'activation5');
  assert.equal(recommendCore({ band: 'good', status: st(0), history: [{ date: '2026-12-12', kind: 'advanced20' }], today: TODAY, profile: P, trainingToday: false }).kind, 'advanced20');
  const pain = regionStatus([], [check({ lower_back: { level: 1, complaints: ['sharp'] } })], [], NOW, TODAY);
  assert.equal(recommendCore({ band: 'good', status: pain, history: [], today: TODAY, profile: P, trainingToday: false }).kind, 'none');
  for (const k of ['activation5', 'daily10', 'stability15', 'advanced20', 'sport', 'boxing', 'recovery'] as const) {
    const r = buildCore(k, P, TODAY, st(0));
    assert.ok(r.items.length >= 4, `${k}: ${r.items.length}`);
    for (let i = 1; i < r.items.length; i++) assert.ok(!(CORE_META[r.items[i].exId]?.load === 3 && CORE_META[r.items[i - 1].exId]?.load === 3), k);
    if (k === 'activation5' || k === 'recovery') assert.ok(r.items.every(it => (CORE_META[it.exId]?.load ?? 1) === 1), k);
  }
  const sore = buildCore('advanced20', P, TODAY, st(2));
  assert.ok(sore.items.every(it => (CORE_META[it.exId]?.load ?? 1) === 1));
  const home: Profile = { ...P, location: 'home_none', equipment: [] };
  assert.ok(buildCore('sport', home, TODAY, st(0)).items.every(it => !['pallof_press_band', 'medball_rot_throw', 'copenhagen_plank'].includes(it.exId)));
  const days = new Set([0, 1, 2, 3, 4, 5, 6].map(d => buildCore('daily10', P, `2026-12-${10 + d}`, st(0)).items.map(i => i.exId).join()));
  assert.ok(days.size >= 3, 'forms rotate over the week');
});

test('loaded regions: every exercise maps to at least one region; compound lifts load several', () => {
  for (const d of prog.days) for (const e of d.exercises) assert.ok(Object.keys(exerciseRegions(e.exerciseId)).length >= 1, e.exerciseId);
  const sq = exerciseRegions('bb_back_squat') as Record<Region, number>;
  assert.ok(sq.quads >= 1 && sq.glutes > 0 && sq.knees > 0 && sq.lower_back > 0);
});
