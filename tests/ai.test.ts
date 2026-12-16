// Physics AI: server-side validation of model proposals and the fixed safety rules (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateProgram } from '../src/lib/engine/generator';
import { allowedExercises } from '../src/lib/engine/safety';
import type { Profile } from '../src/lib/engine/types';
import { SnapshotSchema, type AiSnapshot } from '../src/lib/ai/context';
import { runTool, TOOLS, type ToolCtx } from '../src/lib/ai/tools';
import { costUsd } from '../src/lib/ai/cost';

const P: Profile = { name: 'Guillermo Test', age: 30, heightCm: 180, weightKg: 80, targetWeightKg: 78, experience: 'intermediate', activity: 'moderate', goals: ['muscle'], primaryGoal: 'muscle', daysPerWeek: 4, preferredDays: [1, 3, 5, 6], restDays: [], minutesPerWorkout: 60, location: 'home_gym', equipment: ['dumbbells', 'bench'], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '', excludedExercises: [], locale: 'nl', units: 'metric' };
const prog = generateProgram(P, { seed: 3, now: '2026-12-14T08:00:00Z' });
const snap: AiSnapshot = { locale: 'nl', today: '2026-12-16', weekday: 2, profile: P, program: null, training: { sessions: [{ date: '2026-12-15', title: 'Push', minutes: 55, effort: 4, completedAll: true }], prs: [] },
  recovery: { score: 62, band: 'adapted', estimated: false, checkinToday: null, sore: [{ region: 'shoulders', level: 3 }], pain: [], headImpact: false, evaluations: [] },
  sports: { plans: [], next7: [], recent: [] }, nutrition: null, body: { weights: [], targetKg: 78 }, heart: null };
const ctx = (flags = { pain: false, headImpact: false }): ToolCtx => ({ snap, profile: P, program: prog, memory: [], flags, proposals: [], memorySaved: [], saveMemory: async () => {} });
const day = prog.days.find(d => d.week === 1 && d.exercises.length >= 3)!;

test('snapshot schema accepts the app snapshot and every tool has a strict JSON schema', () => {
  assert.ok(SnapshotSchema.safeParse(snap).success);
  for (const t of TOOLS) { assert.equal(t.strict, true); assert.equal((t.parameters as { additionalProperties: boolean }).additionalProperties, false); assert.deepEqual([...(t.parameters as { required: string[] }).required].sort(), Object.keys((t.parameters as { properties: object }).properties).sort(), `${t.name}: strict mode needs every property required`); }
});

test('replace: only exercises that exist AND are allowed for this user', async () => {
  const c = ctx();
  const notAllowed = await runTool('propose_program_change', JSON.stringify({ summary: 's', reason: 'r', actions_json: JSON.stringify([{ type: 'replace', dayId: day.id, exerciseId: day.exercises[0].exerciseId, withId: 'invented_super_move' }]) }), c);
  assert.match(notAllowed, /error/); assert.equal(c.proposals.length, 0);
  const ok = allowedExercises(P).find(e => e.id !== day.exercises[0].exerciseId)!;
  await runTool('propose_program_change', JSON.stringify({ summary: 's', reason: 'r', actions_json: JSON.stringify([{ type: 'replace', dayId: day.id, exerciseId: day.exercises[0].exerciseId, withId: ok.id }]) }), c);
  assert.equal(c.proposals.length, 1);
});

test('safety: no harder training with pain; head impact → only a rest day', async () => {
  const pain = ctx({ pain: true, headImpact: false });
  const r = await runTool('propose_program_change', JSON.stringify({ summary: 's', reason: 'r', actions_json: JSON.stringify([{ type: 'harder' }]) }), pain);
  assert.match(r, /safety rule/); assert.equal(pain.proposals.length, 0);
  const head = ctx({ pain: false, headImpact: true });
  const lighter = await runTool('propose_day_adjustment', JSON.stringify({ day_id: day.id, intensity: 'lighter', minutes: null, remove_exercise_ids: [], replace: [], rest_day: false, summary: 's', reason: 'r' }), head);
  assert.match(lighter, /head-impact/);
  await runTool('propose_day_adjustment', JSON.stringify({ day_id: day.id, intensity: 'same', minutes: null, remove_exercise_ids: [], replace: [], rest_day: true, summary: 'rust', reason: 'r' }), head);
  assert.equal(head.proposals.length, 1); assert.equal((head.proposals[0] as { restDay: boolean }).restDay, true);
});

test('day adjustment: time limit respected, unknown day rejected, original kept', async () => {
  const c = ctx();
  assert.match(await runTool('propose_day_adjustment', JSON.stringify({ day_id: 'nope', intensity: 'same', minutes: null, remove_exercise_ids: [], replace: [], rest_day: false, summary: 's', reason: 'r' }), c), /unknown day_id/);
  const res = JSON.parse(await runTool('propose_day_adjustment', JSON.stringify({ day_id: day.id, intensity: 'lighter', minutes: 30, remove_exercise_ids: [], replace: [], rest_day: false, summary: 's', reason: 'r' }), c));
  assert.ok(res.estMinutes <= 33, `fits in 30 min (+rounding): ${res.estMinutes}`);
  const p = c.proposals[0] as { original: typeof day; adapted: typeof day };
  assert.deepEqual(p.original, day, 'original day unchanged'); assert.ok(p.adapted.exercises.every(e => e.rpe <= day.exercises.find(x => x.exerciseId === e.exerciseId)!.rpe));
});

test('sport session + nutrition + memory validation', async () => {
  const c = ctx();
  assert.match(await runTool('propose_sport_session', JSON.stringify({ sport: 'quidditch', custom_name: null, recurring: true, weekdays: [1], date: null, start: '19:00', end: '20:30', type: 'regular', level: 'recreational', summary: 's', reason: 'r' }), c), /unknown sport/);
  assert.match(await runTool('propose_sport_session', JSON.stringify({ sport: 'boxing', custom_name: null, recurring: true, weekdays: [], date: null, start: '19:00', end: '20:30', type: 'regular', level: 'recreational', summary: 's', reason: 'r' }), c), /weekdays required/);
  await runTool('propose_sport_session', JSON.stringify({ sport: 'boxing', custom_name: null, recurring: true, weekdays: [1, 3], date: null, start: '19:00', end: '20:30', type: 'sparring', level: 'competitive', summary: 's', reason: 'r' }), c);
  assert.equal(c.proposals.length, 1);
  assert.match(await runTool('propose_nutrition_update', JSON.stringify({ kcal_delta: 200, regenerate: true, summary: 's', reason: 'r' }), c), /no nutrition profile/);
  await runTool('save_memory', JSON.stringify({ category: 'goal', fact: 'Wedstrijd op 14 maart' }), c);
  await runTool('save_memory', JSON.stringify({ category: 'goal', fact: 'wedstrijd op 14 maart' }), c);
  assert.equal(c.memorySaved.length, 1, 'no duplicate memories');
});

test('context: only own data, missing data is reported instead of invented', async () => {
  const c = ctx();
  const h = JSON.parse(await runTool('get_user_context', JSON.stringify({ section: 'heart' }), c));
  assert.match(h.note, /not available/);
  const p = JSON.parse(await runTool('get_user_context', JSON.stringify({ section: 'profile' }), c));
  assert.equal(p.name, 'Guillermo'); assert.equal(p.email, undefined);
});

test('cost estimate per model', () => {
  assert.equal(+costUsd('openai/gpt-5.4-mini', 1_000_000, 0).toFixed(2), 0.75);
  assert.equal(+costUsd('gpt-5.4', 0, 1_000_000).toFixed(2), 15);
});
