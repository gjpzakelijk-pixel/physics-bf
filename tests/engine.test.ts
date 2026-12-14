// Run: npm test   (node --test with tsx)
import { isEmphasis } from '../src/lib/engine/generator';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXERCISES, generateProgram, getExercise, isAllowed, findAlternatives, analyzeFeedback, applyActions, suggest, coachRespond,
  volumeCaps, type Profile, type Goal, type Location, type Equipment, type Session, type Restriction,
} from '../src/lib/engine';

const base: Profile = {
  name: 'Test', age: 30, heightCm: 180, weightKg: 80, targetWeightKg: 76, experience: 'intermediate', activity: 'moderate',
  goals: ['muscle'], primaryGoal: 'muscle', daysPerWeek: 4, preferredDays: [], restDays: [], minutesPerWorkout: 60,
  location: 'commercial_gym', equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '',
  excludedExercises: [], locale: 'en', units: 'metric',
};
const P = (o: Partial<Profile>): Profile => ({ ...base, ...o });

function assertSafe(p: Profile) {
  const prog = generateProgram(p, { now: '2026-01-01T00:00:00Z' });
  assert.ok(prog.days.length > 0, 'program has days');
  for (const d of prog.days) {
    assert.ok(d.exercises.length >= 2, `day ${d.title} w${d.week} has exercises`);
    for (const e of d.exercises) {
      const ex = getExercise(e.exerciseId);
      assert.ok(ex, `exercise ${e.exerciseId} exists in DB (never invented)`);
      assert.ok(isAllowed(e.exerciseId, p), `${e.exerciseId} allowed for profile`);
      assert.ok(e.sets >= 1 && e.sets <= volumeCaps(p).maxSetsPerExercise);
      assert.ok(e.repsMin <= e.repsMax && e.rpe <= volumeCaps(p).maxRpe);
    }
    if (!d.deload) assert.ok(d.estMinutes <= p.minutesPerWorkout + 6, `day ${d.title} ${d.estMinutes}min within ${p.minutesPerWorkout}`);
  }
  return prog;
}

test('database integrity: unique ids, bilingual content, demos', () => {
  const ids = new Set(EXERCISES.map(e => e.id));
  assert.equal(ids.size, EXERCISES.length);
  for (const e of EXERCISES) {
    assert.ok(e.name.en && e.name.nl && e.instructions.en.length === e.instructions.nl.length, e.id);
    assert.ok(e.mistakes.en.length && e.mistakes.nl.length && e.breathing.nl, e.id);
    assert.ok(e.demo.pose, e.id);
  }
});

const goals: Goal[] = ['fat_loss', 'muscle', 'weight_gain', 'strength', 'endurance', 'athletic', 'mobility', 'maintain', 'recomp'];
for (const g of goals) for (const days of [2, 3, 4, 5, 6]) {
  test(`goal ${g}, ${days} days/week`, () => {
    const prog = assertSafe(P({ goals: [g], primaryGoal: g, daysPerWeek: days }));
    assert.equal(new Set(prog.days.filter(d => d.week === 1).map(d => d.weekday)).size, days);
  });
}

const locs: [Location, Equipment[]][] = [['home_none', []], ['outdoor', ['pullup_bar']], ['home_gym', ['dumbbells']], ['home_gym', ['bands', 'kettlebells']], ['commercial_gym', []]];
for (const [location, equipment] of locs) for (const experience of ['beginner', 'advanced'] as const) {
  test(`equipment ${location} [${equipment}] ${experience}`, () => {
    const p = P({ location, equipment, experience });
    const prog = assertSafe(p);
    if (location === 'home_none') for (const d of prog.days) for (const e of d.exercises) assert.deepEqual(getExercise(e.exerciseId)!.equipment, ['bodyweight']);
  });
}

test('restrictions are hard constraints', () => {
  const all: Restriction[] = ['no_overhead', 'no_spinal_loading', 'no_deep_knee_flexion', 'no_jumping', 'no_wrist_loading', 'no_hip_hinge_loaded', 'no_running', 'no_grip_heavy', 'no_lying_flat'];
  for (const r of all) {
    const p = P({ restrictions: [r], goals: ['fat_loss', 'muscle'], primaryGoal: 'fat_loss' });
    const prog = assertSafe(p);
    for (const d of prog.days) for (const e of d.exercises) assert.ok(!getExercise(e.exerciseId)!.contraindications.includes(r), `${e.exerciseId} violates ${r}`);
  }
  assertSafe(P({ restrictions: all, location: 'home_none' }));
});

test('excluded & never exercises do not appear; disliked squat gets alternatives', () => {
  const p = P({ excludedExercises: ['bb_bench_press'], preferences: { bb_back_squat: 'never', bb_deadlift: 'dislike', db_rdl: 'favorite' } });
  const prog = assertSafe(p);
  const ids = prog.days.flatMap(d => d.exercises.map(e => e.exerciseId));
  assert.ok(!ids.includes('bb_bench_press') && !ids.includes('bb_back_squat'));
  assert.ok(ids.includes('db_rdl'), 'favorite is used');
  const alts = findAlternatives('bb_back_squat', P({}), 'dislike').map(a => a.exercise.id);
  assert.ok(alts.some(a => ['leg_press', 'goblet_squat', 'split_squat', 'bulgarian_split_squat', 'kb_goblet_squat'].includes(a)), alts.join());
});

test('replacement respects equipment reason and restrictions', () => {
  const p = P({ restrictions: ['no_deep_knee_flexion'] });
  for (const a of findAlternatives('leg_press', p, 'equipment')) {
    assert.ok(!a.exercise.equipment.includes('machines'));
    assert.ok(!a.exercise.contraindications.includes('no_deep_knee_flexion'));
  }
});

test('priority muscles get extra work', () => {
  const plain = generateProgram(P({ daysPerWeek: 3 }), { now: 'x' });
  const prio = generateProgram(P({ daysPerWeek: 3, priorityMuscles: ['shoulders'] }), { now: 'x' });
  const count = (pr: typeof plain) => pr.days.filter(d => d.week === 1).flatMap(d => d.exercises).filter(e => getExercise(e.exerciseId)!.primary.includes('shoulders')).reduce((a, e) => a + e.sets, 0);
  assert.ok(count(prio) > count(plain), `${count(prio)} > ${count(plain)}`);
});

test('deterministic & deload week', () => {
  const a = generateProgram(base, { now: 'x' }); const b = generateProgram(base, { now: 'x' });
  assert.deepEqual(a.days, b.days);
  const w1 = a.days.find(d => d.week === 1)!; const w4 = a.days.find(d => d.week === 4 && d.weekday === w1.weekday)!;
  assert.ok(w4.deload && w4.exercises[0].sets < w1.exercises[0].sets);
});

const mkSession = (id: string, fb: Session['feedback'], reps = 10, kg = 50): Session => ({
  id, dayId: id, startedAt: `2026-01-0${id}T10:00:00Z`, finishedAt: `2026-01-0${id}T11:00:00Z`, pausedMs: 0, status: 'finished', exercises: [], skipped: [],
  sets: [0, 1, 2].map(i => ({ exerciseId: 'db_bench_press', setIndex: i, reps, kg, completed: true, at: `2026-01-0${id}T10:1${i}:00Z` })), feedback: fb,
});

test('progression is conservative', () => {
  const rx = { exerciseId: 'db_bench_press', sets: 3, repsMin: 8, repsMax: 10, restSec: 90, rpe: 7.5 };
  // Completed but no feedback -> no increase
  assert.equal(suggest(rx, [mkSession('1', undefined)]).kg, 50);
  // Completed, hit top, felt ok -> small increase
  assert.equal(suggest(rx, [mkSession('1', { difficulty: 3, energy: 3, completedAll: true, discomfort: false, recovery: 4 })]).kg, 52);
  // Hit top but very hard / poorly recovered -> hold
  assert.equal(suggest(rx, [mkSession('1', { difficulty: 5, energy: 2, completedAll: true, discomfort: false, recovery: 2 })]).kg, 50);
  // Discomfort -> hold, never push
  assert.equal(suggest(rx, [mkSession('1', { difficulty: 2, energy: 4, completedAll: true, discomfort: true, recovery: 4 })]).kg, 50);
  // Missed reps -> reduce
  assert.ok(suggest(rx, [mkSession('1', { difficulty: 4, energy: 3, completedAll: true, discomfort: false, recovery: 3 }, 6)]).kg! < 50);
});

test('feedback adaptation reduces volume when too hard and explains why', () => {
  const s = ['1', '2'].map(id => mkSession(id, { difficulty: 5, energy: 2, completedAll: true, discomfort: false, recovery: 1 }));
  const prop = analyzeFeedback(s, base)!;
  assert.ok(prop.actions.some(a => a.type === 'reduce_volume') && prop.reasons.length);
  const prog = generateProgram(base, { now: 'x' });
  const before = prog.days.reduce((a, d) => a + d.exercises.reduce((b, e) => b + e.sets, 0), 0);
  const { program } = applyActions(prog, base, prop.actions, [], 1, prop.summary);
  const after = program.days.reduce((a, d) => a + d.exercises.reduce((b, e) => b + e.sets, 0), 0);
  assert.ok(after < before && program.version === 2 && program.adjustments.length === 1);
});

test('coach proposes actions and handles pain safely', () => {
  const program = generateProgram(base, { now: 'x' });
  const ctx = { profile: base, program, sessions: [], today: program.days[0], currentWeek: 1, todayWeekday: program.days[0].weekday };
  assert.equal(coachRespond('Can I train for only 30 minutes today?', ctx).proposal?.actions[0].type, 'shorten');
  assert.equal(coachRespond('Kun je meer focussen op mijn schouders?', ctx).proposal?.actions[0].type, 'focus');
  assert.equal(coachRespond('my knee hurts during squats', ctx).proposal, undefined);
  assert.equal(coachRespond('I have chest pain', ctx).notes[0].key, 'coach.red_flag');
  const { program: p2, profile } = applyActions(program, base, coachRespond('focus more on shoulders', ctx).proposal!.actions, [], 1, { key: 'x' });
  assert.ok(profile.priorityMuscles.includes('shoulders') && p2.version === 2);
  // AI/coach cannot introduce forbidden exercise
  const restricted = P({ restrictions: ['no_overhead'] });
  const r = applyActions(program, restricted, [{ type: 'replace', exerciseId: program.days[0].exercises[0].exerciseId, withId: 'bb_overhead_press' }], [], 1, { key: 'x' });
  assert.ok(r.program.days.every(d => d.exercises.every(e => e.exerciseId !== 'bb_overhead_press')));
});

test('sports: gym days avoid hard sport days, emphasis and rationale', () => {
  const boxer = P({ daysPerWeek: 3, goals: ['athletic', 'muscle'], primaryGoal: 'athletic',
    sports: [{ sport: 'boxing', days: [0, 2, 4], intensity: 'hard', main: true }] });
  const prog = assertSafe(boxer);
  const w1 = prog.days.filter(d => d.week === 1);
  assert.deepEqual(w1.map(d => d.weekday).filter(d => [0, 2, 4].includes(d)), [], `gym on boxing days: ${w1.map(d => d.weekday)}`);
  assert.equal(prog.style, 'athletic');
  assert.ok(prog.rationale.some(r => r.key === 'why.sport.main'));
  assert.ok(w1.flatMap(d => d.exercises).some(e => getExercise(e.exerciseId)!.pattern === 'core'), 'core work for boxer');
  // preferred days still win, even on a sport day — but intensity is lowered there
  const pref = assertSafe({ ...boxer, preferredDays: [0] });
  const mon = pref.days.find(d => d.week === 1 && d.weekday === 0)!;
  assert.ok(mon && pref.rationale.some(r => r.key === 'why.sport.sameday'));
});

test('sports: heavy sport load reduces gym volume; restrictions still hard rules', () => {
  const runner = P({ daysPerWeek: 4, goals: ['fat_loss'], primaryGoal: 'fat_loss', restrictions: ['no_jumping'],
    sports: [{ sport: 'running', days: [1, 3, 5, 6], intensity: 'hard', main: true }, { sport: 'football', days: [2], intensity: 'moderate' }] });
  const prog = assertSafe(runner);
  const plain = generateProgram({ ...runner, sports: [] }, { now: 'x' });
  const sets = (pr: typeof prog) => pr.days.filter(d => d.week === 1).reduce((a, d) => a + d.exercises.reduce((b, e) => b + e.sets, 0), 0);
  assert.ok(sets(prog) < sets(plain), `${sets(prog)} < ${sets(plain)}`);
  assert.ok(prog.days.every(d => d.exercises.every(e => getExercise(e.exerciseId)!.pattern !== 'conditioning')), 'no extra conditioning for a runner');
  assert.ok(prog.rationale.some(r => r.key === 'why.sport.volume'));
});

test('cardio: "more" adds conditioning to every day within time; "less" removes it; restrictions respected', () => {
  const p = P({ daysPerWeek: 3, cardio: 'more', restrictions: ['no_jumping', 'no_running'] });
  const prog = assertSafe(p);
  for (const d of prog.days) assert.ok(d.exercises.some(e => getExercise(e.exerciseId)!.pattern === 'conditioning'), `cardio on ${d.title} w${d.week}`);
  for (const d of prog.days) for (const e of d.exercises) assert.ok(!['jump_rope', 'interval_run', 'burpee', 'jump_squat'].includes(e.exerciseId));
  const none = generateProgram(P({ daysPerWeek: 3, cardio: 'less', goals: ['fat_loss'], primaryGoal: 'fat_loss' }), { now: 'x' });
  assert.ok(none.days.every(d => d.exercises.every(e => getExercise(e.exerciseId)!.pattern !== 'conditioning')));
});

test('coach: "more cardio" request becomes a cardio proposal that updates the program', () => {
  const program = generateProgram(base, { now: 'x' });
  const ctx = { profile: base, program, sessions: [], today: program.days[0], currentWeek: 1, todayWeekday: program.days[0].weekday };
  const reply = coachRespond('Ik wil meer cardio doen', ctx);
  assert.equal(reply.proposal?.actions[0].type, 'cardio');
  const { program: p2, profile } = applyActions(program, base, reply.proposal!.actions, [], 1, { key: 'x' });
  assert.equal(profile.cardio, 'more');
  assert.ok(p2.days.every(d => d.exercises.some(e => getExercise(e.exerciseId)!.pattern === 'conditioning')));
  assert.ok(p2.days.filter(d => !d.deload).every(d => d.estMinutes <= base.minutesPerWorkout + 8), 'stays within time');
  const less = applyActions(p2, profile, [{ type: 'cardio', level: 'less' }], [], 1, { key: 'x' });
  assert.ok(less.program.days.every(d => d.exercises.every(e => getExercise(e.exerciseId)!.pattern !== 'conditioning')));
  assert.equal(coachRespond('wat betekent RPE?', ctx).notes[0].key, 'coach.k.rpe');
  assert.equal(coachRespond('how much protein should I eat', ctx).notes[0].key, 'coach.k.nutrition');
});

test('emphasis: power/boxing/footwork drills are added, ordered and respect restrictions', () => {
  const boxer = P({ daysPerWeek: 3, emphasis: ['power', 'boxing', 'footwork'], equipment: [], location: 'commercial_gym',
    sports: [{ sport: 'boxing', days: [0, 2, 4], intensity: 'hard', main: true }] });
  const prog = assertSafe(boxer);
  for (const d of prog.days.filter(x => x.week === 1)) {
    const ids = d.exercises.map(e => e.exerciseId);
    for (const q of ['power', 'boxing', 'footwork'] as const) assert.ok(ids.some(id => isEmphasis(id, q)), `${q} on ${d.title}: ${ids}`);
    assert.ok(isEmphasis(ids[0], 'footwork'), 'footwork first'); assert.ok(isEmphasis(ids[1], 'power'), 'power second');
  }
  const noJump = assertSafe({ ...boxer, restrictions: ['no_jumping', 'no_wrist_loading'] });
  for (const d of noJump.days) for (const e of d.exercises) assert.ok(!['box_jump', 'broad_jump', 'skater_hops', 'heavy_bag_rounds', 'plyo_push_up'].includes(e.exerciseId));
});

test('coach understands explosiveness, boxing and footwork requests (NL/EN) and applies them', () => {
  const program = generateProgram(base, { now: 'x' });
  const ctx = { profile: base, program, sessions: [], today: program.days[0], currentWeek: 1, todayWeekday: program.days[0].weekday };
  const q = (s: string) => (coachRespond(s, ctx).proposal?.actions[0] as any);
  assert.deepEqual(q('Ik wil meer explosiviteit trainen'), { type: 'emphasis', quality: 'power', on: true });
  assert.deepEqual(q('ik wil meer box-gerelateerde oefeningen doen'), { type: 'emphasis', quality: 'boxing', on: true });
  assert.deepEqual(q('meer voetenwerk, loopladder en coördinatie'), { type: 'emphasis', quality: 'footwork', on: true });
  assert.deepEqual(q('geen loopladder meer'), { type: 'emphasis', quality: 'footwork', on: false });
  const r = applyActions(program, base, [{ type: 'emphasis', quality: 'power', on: true }], [], 1, { key: 'x' });
  assert.ok(r.profile.emphasis?.includes('power'));
  assert.ok(r.program.days.every(d => getExercise(d.exercises[0].exerciseId)!.pattern === 'power'));
  assert.ok(r.program.days.filter(d => !d.deload).every(d => d.estMinutes <= base.minutesPerWorkout + 8));
});
