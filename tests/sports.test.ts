import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateProgram } from '../src/lib/engine/generator';
import { getExercise } from '../src/lib/engine/exercises';
import {
  adaptDay, agendaConflicts, emptyModel, emptySports, estimatedScore, exerciseRegions, loadEvents, occurrences, pendingCheckins, planWeek, recoveryScore, regionStatus,
  sportEvents, zonedToUtc, levelFromScore, type RecoveryCheckin, type SportPlan, type SportsData, type TrainingEvaluation,
} from '../src/lib/engine/recovery';
import type { Profile } from '../src/lib/engine/types';

const P: Profile = { name: 'Guillermo', age: 30, heightCm: 180, weightKg: 80, targetWeightKg: 80, experience: 'intermediate', activity: 'moderate', goals: ['muscle'], primaryGoal: 'muscle', daysPerWeek: 4, preferredDays: [1, 3, 5, 6], restDays: [], minutesPerWorkout: 60, location: 'commercial_gym', equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '', excludedExercises: [], locale: 'nl', units: 'metric' };
const prog = generateProgram(P, { seed: 11, now: '2026-12-14T08:00:00Z' });
const plan = (o: Partial<SportPlan>): SportPlan => ({ id: 'p' + Math.random().toString(36).slice(2, 6), sport: 'boxing', recurring: true, weekdays: [0], start: '19:00', end: '21:00', type: 'intensive', level: 'competitive', active: true, createdAt: '2026-12-01T00:00:00Z', ...o });
const sports = (plans: SportPlan[], log: SportsData['log'] = {}): SportsData => ({ ...emptySports(), plans, log });

test('occurrences: recurring, one-off, cancel, move, several on one day', () => {
  const box = plan({ id: 'box', weekdays: [0, 2], exceptions: { '2026-12-16': { cancelled: true }, '2026-12-21': { date: '2026-12-22', start: '18:00', end: '19:30' } } });
  const spar = plan({ id: 'spar', recurring: false, date: '2026-12-18', start: '19:00', end: '21:00', type: 'sparring' });
  const run = plan({ id: 'run', sport: 'running', weekdays: [0], start: '07:00', end: '07:45', type: 'regular' });
  const o = occurrences([box, spar, run], '2026-12-14', '2026-12-27');
  assert.ok(!o.some(x => x.key === 'box:2026-12-16'), 'cancelled');
  const moved = o.find(x => x.key === 'box:2026-12-21')!; assert.equal(moved.date, '2026-12-22'); assert.equal(moved.minutes, 90); assert.ok(moved.moved);
  assert.equal(o.filter(x => x.date === '2026-12-14').length, 2, 'boxing + run on Monday');
  assert.ok(o.some(x => x.key === 'spar:2026-12-18' && x.type === 'sparring'));
});

test('time zones: Amsterdam wall time → UTC in winter and summer', () => {
  assert.equal(zonedToUtc('2026-12-14', '19:00', 'Europe/Amsterdam').toISOString(), '2026-12-14T18:00:00.000Z');
  assert.equal(zonedToUtc('2026-07-14', '19:00', 'Europe/Amsterdam').toISOString(), '2026-07-14T17:00:00.000Z');
});

test('check-in becomes due when the session has ended, once', () => {
  const d = sports([plan({ id: 'box', weekdays: [0] })]);
  assert.equal(pendingCheckins(d, new Date('2026-12-14T19:30:00Z')).length, 0, 'still training (20:30 local)');
  assert.equal(pendingCheckins(d, new Date('2026-12-14T20:05:00Z'))[0].key, 'box:2026-12-14');
  d.log['box:2026-12-14'] = { status: 'done', minutes: 120, at: '2026-12-14T20:10:00Z' };
  assert.equal(pendingCheckins(d, new Date('2026-12-14T20:20:00Z')).length, 0);
  // not yet checked in → counts as planned load
  const ev = sportEvents(sports([plan({ id: 'b2', weekdays: [0] })]), new Date('2026-12-15T08:00:00Z'));
  assert.equal(ev.length, 1); assert.ok((ev[0].regions.shoulders ?? 0) > 1);
});

test('agenda conflicts: hard sport + gym same day, day before match, overlapping sessions, hard streak', () => {
  const c = agendaConflicts([
    { date: '2026-12-18', kind: 'gym', minutes: 60, title: 'Upper', hard: false },
    { date: '2026-12-18', kind: 'sport', start: '19:00', end: '21:00', minutes: 120, title: 'Sparring', hard: true },
    { date: '2026-12-19', kind: 'sport', start: '10:00', end: '11:30', minutes: 90, title: 'Wedstrijd', hard: true, occ: { type: 'match' } as never },
    { date: '2026-12-17', kind: 'sport', start: '18:00', end: '19:30', minutes: 90, title: 'Boksen', hard: true },
    { date: '2026-12-17', kind: 'sport', start: '19:00', end: '20:00', minutes: 60, title: 'Hardlopen', hard: false },
  ]);
  const keys = c.map(x => x.key);
  assert.ok(keys.includes('same_day_hard') && keys.includes('before_match') && keys.includes('overlap') && keys.includes('hard_streak'), keys.join());
});

const evalFor = (body: TrainingEvaluation['body'], at: string, o: Partial<TrainingEvaluation> = {}): TrainingEvaluation => ({ id: 'e', sessionId: 'sport:x', dayId: '', at, effort: 5, loaded: [], fatigue: 4, energyLeft: 2, body, durationMin: 120, ...o });
const sc = (n: number) => ({ level: levelFromScore(n), score: n });

test('boxer example: 2 h hard boxing, sore shoulders + forearms → shoulder work out, arms reduced, legs/core in, mobility', () => {
  const upper = prog.days.filter(d => d.week === 1).sort((a, b) => b.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).shoulders ?? 0), 0) - a.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).shoulders ?? 0), 0))[0];
  const now = new Date('2026-12-15T07:30:00Z');
  const ev = evalFor({ shoulders: sc(7), forearms: sc(6) }, '2026-12-14T20:10:00Z');
  const status = regionStatus([], [], [ev], now, '2026-12-15');
  const r = adaptDay({ day: upper, profile: P, program: { ...prog, days: [upper] }, sessions: [], status, band: 'good', currentWeek: 1, todayWeekday: upper.weekday });
  assert.notEqual(r.kind, 'as_planned');
  for (const e of r.adapted.exercises) {
    const w = exerciseRegions(e.exerciseId), x = getExercise(e.exerciseId)!;
    assert.ok(!((w.shoulders ?? 0) >= 1 && e.rpe >= 7 && x.pattern !== 'core'), `heavy shoulder work left: ${e.exerciseId}`);
  }
  const armBefore = upper.exercises.reduce((a, e) => a + ((exerciseRegions(e.exerciseId).forearms ?? 0) + (exerciseRegions(e.exerciseId).shoulders ?? 0)) * e.sets, 0);
  const armAfter = r.adapted.exercises.reduce((a, e) => a + ((exerciseRegions(e.exerciseId).forearms ?? 0) + (exerciseRegions(e.exerciseId).shoulders ?? 0)) * e.sets, 0);
  assert.ok(armAfter < armBefore * 0.6, `${armAfter} vs ${armBefore}`);
  assert.ok(r.adapted.exercises.some(e => getExercise(e.exerciseId)!.pattern === 'core'), 'core stability');
  assert.ok(r.mobilityParts.includes('shoulders'));
});

test('football example: sore calves, hamstrings, quads → no jumps/sprints, heavy legs out, more upper body, core', () => {
  const legs = prog.days.filter(d => d.week === 1).sort((a, b) => b.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).quads ?? 0), 0) - a.exercises.reduce((s, e) => s + (exerciseRegions(e.exerciseId).quads ?? 0), 0))[0];
  const now = new Date('2026-12-15T07:30:00Z');
  const status = regionStatus([], [], [evalFor({ calves: sc(6), hamstrings: sc(6), quads: sc(5) }, '2026-12-14T21:00:00Z', { sport: { occKey: 'f', sport: 'football', type: 'intensive' } })], now, '2026-12-15');
  const r = adaptDay({ day: legs, profile: P, program: { ...prog, days: [legs] }, sessions: [], status, band: 'good', currentWeek: 1, todayWeekday: legs.weekday });
  const pats = r.adapted.exercises.map(e => getExercise(e.exerciseId)!.pattern);
  assert.ok(!pats.some(p => p === 'power' || p === 'speed' || p === 'agility'), pats.join());
  for (const e of r.adapted.exercises) { const w = exerciseRegions(e.exerciseId); assert.ok(!((w.quads ?? 0) >= 1 && e.rpe >= 7), e.exerciseId); }
  assert.ok(pats.some(p => p === 'horizontal_push' || p === 'horizontal_pull' || p === 'vertical_pull' || p === 'vertical_push'), 'upper body');
  assert.ok(pats.includes('core'));
});

test('head impact: always rest + medical advice, score capped at 24, even with a perfect check-in', () => {
  const ck: RecoveryCheckin = { id: 'c', date: '2026-12-15', at: '2026-12-15T07:00:00Z', sleepQuality: 5, sleepHours: 8, energy: 5, physical: 1, mental: 1, readiness: 5, body: {}, headImpact: true };
  const s = recoveryScore(ck, [], new Date('2026-12-15T07:00:00Z'));
  assert.equal(s.score, 24); assert.equal(s.cappedBy, 'head'); assert.equal(s.band, 'rest');
  const status = regionStatus([], [ck], [], new Date('2026-12-17T07:00:00Z'), '2026-12-17');
  assert.ok(status.headImpact, 'stays active for days');
  const r = adaptDay({ day: prog.days[0], profile: P, program: prog, sessions: [], status, band: 'excellent', currentWeek: 1, todayWeekday: prog.days[0].weekday });
  assert.equal(r.kind, 'rest'); assert.ok(r.warnings.some(w => w.key === 'rc.warn.head'));
  assert.ok(!regionStatus([], [ck], [], new Date('2026-12-24T07:00:00Z'), '2026-12-24').headImpact);
});

test('day before a match and hard sport on the same day make the gym session lighter and explain why', () => {
  const day = prog.days.find(d => d.week === 1)!;
  const st = regionStatus([], [], [], new Date('2026-12-15T07:00:00Z'), '2026-12-15');
  const r = adaptDay({ day, profile: P, program: prog, sessions: [], status: st, band: 'excellent', currentWeek: 1, todayWeekday: day.weekday, sportTomorrow: [{ sport: 'football', type: 'match', minutes: 90 }] });
  assert.ok(r.reasons.some(n => n.key === 'rc.why.before_match'));
  assert.ok(r.adapted.exercises.every((e, i) => e.rpe <= (day.exercises.find(x => x.exerciseId === e.exerciseId)?.rpe ?? 10)), 'not heavier');
  const r2 = adaptDay({ day, profile: P, program: prog, sessions: [], status: st, band: 'excellent', currentWeek: 1, todayWeekday: day.weekday, sportToday: [{ sport: 'boxing', type: 'sparring', minutes: 120 }] });
  assert.ok(r2.reasons.some(n => n.key === 'rc.why.same_day_sport'));
});

test('week planning: planned boxing on Monday evening changes the rest of the week, not only tomorrow', () => {
  const box = plan({ id: 'box', weekdays: [0, 2, 4], start: '19:00', end: '21:00', type: 'intensive' });
  const now = new Date('2026-12-14T08:00:00Z');
  const weekPlan = planWeek({ program: prog, profile: P, sessions: [], events: [], checkins: [], evals: [], model: emptyModel(), sports: sports([box]), currentWeek: 1, now, today: '2026-12-14', todayWeekday: 0, band: null });
  assert.ok(weekPlan.length >= 3);
  assert.ok(weekPlan.every(d => d.date >= '2026-12-14' && d.date <= '2026-12-20'));
  const sameDay = weekPlan.filter(d => d.sportsToday.length);
  for (const d of sameDay) assert.ok(d.reasons.some(n => n.key === 'rc.why.same_day_sport') || d.kind !== 'as_planned', d.date);
  const est = estimatedScore(regionStatus(loadEvents([], [], []), [], [], now, '2026-12-14'), [], now);
  assert.ok(est.estimated && est.score >= 90);
});
