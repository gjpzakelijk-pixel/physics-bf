// Sports Performance tests: 50 sports, positions, goals, equipment, combinations, periodisation, tests and coach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXERCISES, EXERCISE_BY_ID, generateProgram, getExercise, isAllowed, applyActions, coachRespond, volumeCaps,
  CATALOG, SPORT_BY_ID, QUALITIES, GOAL_IDS, TESTS, TEST_BY_ID, defaultAthlete, sportExercises, targetQualities, relevance,
  testScore, axisScores, testSuitability, estimates, planPhases, type Profile, type AthleteProfile, type Program, type Session,
} from '../src/lib/engine';
import { makeT } from '../src/lib/i18n';
import { ProfileSchema } from '../src/lib/validation';

const NOW = '2026-12-14T10:00:00Z'; // a Monday → plan starts the same day
const base: Profile = {
  name: 'Atleet', age: 24, heightCm: 180, weightKg: 75, targetWeightKg: 75, experience: 'intermediate', activity: 'very_active',
  goals: ['athletic'], primaryGoal: 'athletic', daysPerWeek: 3, preferredDays: [], restDays: [], minutesPerWorkout: 60,
  location: 'commercial_gym', equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '',
  excludedExercises: [], locale: 'nl', units: 'metric',
};
const ath = (sport: string, o: Partial<AthleteProfile> = {}): AthleteProfile => ({ ...defaultAthlete(sport), ...o });
const P = (sport: string, a: Partial<AthleteProfile> = {}, o: Partial<Profile> = {}): Profile =>
  ({ ...base, ...o, athlete: ath(sport, a), sports: [{ sport, days: [1, 3], intensity: 'hard', main: true }] });

function check(p: Profile): Program {
  const prog = generateProgram(p, { now: NOW });
  const caps = volumeCaps(p);
  assert.ok(prog.days.length > 0, 'has days');
  for (const d of prog.days) {
    for (const e of d.exercises) {
      const ex = getExercise(e.exerciseId);
      assert.ok(ex, `exists: ${e.exerciseId}`);
      assert.ok(isAllowed(e.exerciseId, p), `allowed: ${e.exerciseId} (${p.athlete?.primarySport})`);
      assert.ok(e.sets >= 1 && e.sets <= caps.maxSetsPerExercise, `sets ${e.exerciseId}: ${e.sets}`);
      assert.ok(e.repsMin <= e.repsMax && e.rpe <= caps.maxRpe, `reps/rpe ${e.exerciseId}`);
      if (p.experience === 'beginner' && e.block && e.block !== 'strength') assert.ok(ex!.impact <= 1, `beginner impact ${e.exerciseId}`);
    }
    if (!d.deload && !d.phase?.match(/taper|competition|recovery/)) assert.ok(d.estMinutes <= p.minutesPerWorkout + 10, `${p.athlete?.primarySport} ${d.title} w${d.week}: ${d.estMinutes} min`);
  }
  return prog;
}
const ids = (prog: Program, week = 1) => prog.days.filter(d => d.week === week).flatMap(d => d.exercises.map(e => e.exerciseId));

test('catalog: 50 sports with valid qualities, roles and tests', () => {
  assert.equal(CATALOG.length, 50);
  assert.equal(new Set(CATALOG.map(s => s.id)).size, 50);
  for (const s of CATALOG) {
    for (const q of Object.keys(s.q)) assert.ok(QUALITIES.includes(q as any), `${s.id}: ${q}`);
    for (const g of s.roles ?? []) for (const o of g.options) for (const q of Object.keys(o.q ?? {})) assert.ok(QUALITIES.includes(q as any), `${s.id}.${o.id}: ${q}`);
    for (const t of s.tests ?? []) assert.ok(TEST_BY_ID[t], `${s.id}: test ${t}`);
  }
});

test('exercise database: 200+ real exercises with athletic metadata and valid links', () => {
  assert.ok(EXERCISES.length >= 200, `${EXERCISES.length}`);
  for (const e of EXERCISES) {
    assert.ok(e.qualities.length >= 1, `${e.id} has qualities`);
    for (const q of [...e.qualities, ...e.qualities2]) assert.ok(QUALITIES.includes(q as any), `${e.id}: ${q}`);
    for (const r of [...e.regressions, ...e.progressions]) assert.ok(EXERCISE_BY_ID[r], `${e.id} -> ${r}`);
    assert.ok(e.safety.includes('safe.pain'));
  }
});

test('every sport has at least 30 relevant exercises', () => {
  for (const s of CATALOG) {
    const n = sportExercises(s.id, EXERCISES).length;
    assert.ok(n >= 30, `${s.id}: ${n}`);
  }
});

test('all 50 sports generate safe programs (gym, beginner bodyweight, advanced)', () => {
  for (const s of CATALOG) {
    check(P(s.id));
    check(P(s.id, { level: 'recreational' }, { experience: 'beginner', location: 'home_none', equipment: [] }));
    check(P(s.id, { level: 'competitive', modes: ['power', 'speed_agility'] }, { experience: 'advanced', daysPerWeek: 4, minutesPerWorkout: 75 }));
  }
});

test('programs differ by sport, position and goals', () => {
  const box = ids(check(P('boxing'))), run = ids(check(P('marathon'))), swim = ids(check(P('swimming')));
  assert.notDeepEqual(box, run); assert.notDeepEqual(box, swim); assert.notDeepEqual(run, swim);
  const gk = ids(check(P('football', { roles: { position: 'goalkeeper' } })));
  const mid = ids(check(P('football', { roles: { position: 'midfielder' } })));
  assert.notDeepEqual(gk, mid);
  const strong = ids(check(P('basketball', { goals: ['strength'] }))), agile = ids(check(P('basketball', { goals: ['agility', 'reaction'] })));
  assert.notDeepEqual(strong, agile);
  // Sport-specific technique drills never leak into other sports
  assert.ok(!ids(check(P('football')), 1).some(id => ['heavy_bag_rounds', 'slip_roll_drill', 'cable_punch'].includes(id)));
});

test('session order: reaction/coordination and power come before strength; conditioning after', () => {
  const prog = check(P('boxing', { goals: ['power', 'reaction'] }));
  for (const d of prog.days.filter(x => x.week === 1)) {
    const order = d.exercises.map(e => e.block ?? 'strength');
    const firstStrength = order.indexOf('strength');
    order.forEach((b, i) => { if (b === 'reaction' || b === 'power') assert.ok(i < firstStrength, `${b} before strength`); if (b === 'conditioning') assert.ok(i > firstStrength); });
    assert.ok(d.warmup.some(w => w.startsWith('wu.ex.')), 'dynamic mobility in warm-up');
  }
});

test('beginners: no high-impact plyometrics or max-effort tests by default', () => {
  const prog = check(P('basketball', { modes: ['power'] }, { experience: 'beginner' }));
  assert.ok(!ids(prog).some(id => ['depth_jump', 'flying_sprint'].includes(id)));
  const p = P('football', {}, { experience: 'beginner' });
  assert.equal(testSuitability(TEST_BY_ID.cooper, p).ok, false);
  assert.equal(testSuitability(TEST_BY_ID.reaction_tap, p).ok, true);
});

test('restrictions are hard constraints for athletes too', () => {
  const p = P('volleyball', { modes: ['power'] }, { restrictions: ['no_jumping', 'no_running'] });
  const prog = check(p);
  for (const id of ids(prog)) { const e = getExercise(id)!; assert.ok(!e.contraindications.includes('no_jumping') && !e.contraindications.includes('no_running'), id); }
});

test('limited equipment (bodyweight only) still produces full sport sessions', () => {
  const prog = check(P('tennis', {}, { location: 'home_none', equipment: [] }));
  for (const d of prog.days.filter(x => x.week === 1)) assert.ok(d.exercises.length >= 4, `${d.title}: ${d.exercises.length}`);
});

test('sport combinations: one integrated plan that avoids sport days', () => {
  const p: Profile = { ...P('hyrox', { secondarySport: 'powerlifting', modes: ['hybrid'] }), sports: [{ sport: 'hyrox', days: [1, 3], intensity: 'hard', main: true }, { sport: 'running', days: [5], intensity: 'moderate' }] };
  const prog = check(p);
  const wds = new Set(prog.days.filter(d => d.week === 1).map(d => d.weekday));
  assert.ok(![1, 3].some(d => wds.has(d as 0)), `gym days ${[...wds]} avoid hard sport days`);
  for (const pair of [['boxing', 'powerlifting'], ['football', 'bodybuilding'], ['cycling', 'swimming'], ['running', 'bodybuilding'], ['mma', 'weightlifting']]) check(P(pair[0], { secondarySport: pair[1] }));
});

test('periodisation: 4–52 weeks, deloads, phases', () => {
  for (const w of [4, 6, 8, 12, 16, 24, 52]) {
    const prog = check(P('rugby', { programWeeks: w }));
    assert.equal(prog.weeks, w);
    assert.equal(Math.max(...prog.days.map(d => d.week)), w);
    if (w >= 8) assert.ok(prog.phases!.some(s => s.phase === 'deload'));
    if (w >= 12) assert.ok(new Set(prog.phases!.map(s => s.phase)).size >= 3, `${w} weeks: ${prog.phases!.map(s => s.phase)}`);
  }
  const ph = planPhases(ath('football', { modes: ['in_season'] }), 8, new Date(NOW), false);
  assert.ok(ph.every(p => p === 'maintenance' || p === 'deload'));
});

test('competition: taper before, no gym on the day, recovery after; light/priming days around it', () => {
  const p = P('boxing', { programWeeks: 8, level: 'competitive', competitions: [{ id: 'c1', date: '2027-01-23', name: 'NK', priority: 'A' }] });
  const prog = check(p);
  // 2027-01-23 is a Saturday in week 6 of a plan starting Mon 2026-12-14
  const phaseOf = (w: number) => prog.phases!.find(s => w >= s.from && w <= s.to)!.phase;
  assert.equal(phaseOf(6), 'competition'); assert.equal(phaseOf(5), 'taper'); assert.equal(phaseOf(7), 'recovery');
  assert.ok(!prog.days.some(d => d.week === 6 && d.weekday === 5), 'no session on competition day');
  const w6 = prog.days.filter(d => d.week === 6);
  const w2 = prog.days.filter(d => d.week === 2);
  const vol = (ds: typeof w6) => ds.reduce((a, d) => a + d.exercises.reduce((b, e) => b + e.sets, 0), 0) / Math.max(1, ds.length);
  assert.ok(vol(w6) < vol(w2) * 0.75, `taper volume ${vol(w6)} vs ${vol(w2)}`);
  const fri = prog.days.find(d => d.week === 6 && d.weekday === 4);
  if (fri) { assert.equal(fri.flag, 'priming'); assert.ok(fri.exercises.every(e => e.sets <= 2 && e.rpe <= 6.5)); }
});

test('weekly match days: day before is priming, no high-impact', () => {
  const prog = check(P('football', { matchDays: [5] }, { preferredDays: [0, 2, 4] }));
  const fri = prog.days.find(d => d.week === 1 && d.weekday === 4)!;
  assert.equal(fri.flag, 'priming');
  assert.ok(fri.exercises.every(e => getExercise(e.exerciseId)!.impact < 3 && e.sets <= 2));
});

test('low readiness reduces volume', () => {
  const a = check(P('crossfit')), b = check(P('crossfit', { sleep: 1, fatigue: 5, load: 5 }));
  const sets = (pr: Program) => pr.days.filter(d => d.week === 1).reduce((x, d) => x + d.exercises.reduce((y, e) => y + e.sets, 0), 0);
  assert.ok(sets(b) < sets(a));
  assert.ok(b.rationale.some(n => n.key === 'why.perf.readiness'));
});

test('every exercise in an athlete plan carries an explanation', () => {
  const prog = check(P('tennis'));
  const t = makeT('nl');
  for (const n of prog.rationale) assert.ok(!t(n.key, n.params).includes('{'), n.key);
  const nonStrength = prog.days.flatMap(d => d.exercises).filter(e => e.block && e.block !== 'strength');
  assert.ok(nonStrength.length && nonStrength.every(e => (e.why ?? []).length > 0));
});

test('coach: training modes, why-questions, competitions and concussion safety', () => {
  const p = P('football', { roles: { position: 'forward' } });
  const program = generateProgram(p, { now: NOW });
  const ctx = { profile: p, program, sessions: [] as Session[], today: program.days[0], currentWeek: 1, todayWeekday: program.days[0].weekday };
  assert.deepEqual(coachRespond('Ik wil sneller worden', ctx).proposal?.actions[0], { type: 'mode', mode: 'speed_agility', on: true });
  assert.deepEqual(coachRespond('meer mobiliteit graag', ctx).proposal?.actions[0], { type: 'mode', mode: 'mobility', on: true });
  const ex = program.days[0].exercises.find(e => e.block === 'power')!;
  const why = coachRespond(`Waarom staat ${getExercise(ex.exerciseId)!.name.nl} in mijn schema?`, ctx);
  assert.match(why.notes[0].key, /coach\.perf\.why/);
  assert.equal(coachRespond('ik heb zaterdag een wedstrijd', ctx).notes[0].key, 'coach.perf.competition');
  assert.equal(coachRespond('ik ben duizelig na een klap tegen mijn hoofd', ctx).notes[0].key, 'coach.concussion');
  // Applying a mode rebuilds future weeks and keeps the same dates
  const done: Session = { id: 's', dayId: program.days[0].id, startedAt: NOW, pausedMs: 0, status: 'finished', exercises: program.days[0].exercises, skipped: [], sets: [] };
  const r = applyActions(program, p, [{ type: 'mode', mode: 'speed_agility', on: true }], [done], 1, { key: 'x' });
  assert.ok(r.profile.athlete!.modes.includes('speed_agility'));
  assert.deepEqual(r.program.days.find(d => d.id === program.days[0].id)!.exercises, JSON.parse(JSON.stringify(program.days[0].exercises)), 'completed day untouched');
  assert.equal(r.program.weeks, program.weeks);
});

test('testing: self-referenced scores, estimates and radar', () => {
  const mk = (testId: string, value: number, at: string) => ({ id: at + testId, testId, value, at, source: 'manual' as const });
  assert.equal(testScore(TEST_BY_ID.vertical_jump, [mk('vertical_jump', 40, '2026-01-01')]), 50);
  assert.equal(testScore(TEST_BY_ID.vertical_jump, [mk('vertical_jump', 40, '2026-01-01'), mk('vertical_jump', 44, '2026-02-01')]), 75);
  assert.equal(testScore(TEST_BY_ID.sprint_10, [mk('sprint_10', 2.0, '2026-01-01'), mk('sprint_10', 1.9, '2026-02-01')]), 63);
  const est = estimates(mk('cooper', 2800, '2026-01-01'), 25)!;
  assert.equal(est.value, 51.3);
  const s = axisScores([mk('vertical_jump', 40, '2026-01-01')], [], base);
  assert.equal(s.find(a => a.axis === 'explosiveness')!.score, 50);
  assert.equal(s.find(a => a.axis === 'speed')!.score, null, 'no data → no score');
  assert.ok(TESTS.length >= 20);
});

test('validation accepts athlete profiles and all 50 sports', () => {
  for (const s of CATALOG) {
    const p = P(s.id, { goals: GOAL_IDS.slice(0, 3), competitions: [{ id: 'x', date: '2027-03-01', name: 'Cup', priority: 'B' }] });
    const r = ProfileSchema.safeParse(p);
    assert.ok(r.success, `${s.id}: ${!r.success && JSON.stringify(r.error.issues[0])}`);
  }
  assert.ok(SPORT_BY_ID.boxing && relevance(getExercise('med_ball_rotational_throw')!, targetQualities(ath('boxing'))) > relevance(getExercise('leg_extension')!, targetQualities(ath('boxing'))));
});

test('every exercise has an animation (no placeholders left)', async () => {
  const { POSES } = await import('../src/components/exercise/poses');
  for (const e of EXERCISES) assert.ok(e.demo.pose !== 'none' && (POSES as any)[e.demo.pose], `${e.id}: ${e.demo.pose}`);
  for (const [k, d] of Object.entries(POSES as any)) for (const j of [(d as any).a, (d as any).b]) assert.ok(typeof j.ua === 'number' && typeof j.fa === 'number' && typeof j.t === 'number', `${k} complete joints`);
});
