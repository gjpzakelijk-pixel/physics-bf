// Warm-up / mobility library + generator tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL_LIBRARY, BODY_PARTS, BUILTIN_ROUTINES, CATS, MOB_LIBRARY, alternatives, allowed, filterMob, generateRoutine, getMob, routineSeconds, type GenInput, type TrainType } from '../src/lib/engine/mobility';
import { POSES } from '../src/components/exercise/poses';

test('library: at least 100 unique, complete, bilingual exercises with real animations', () => {
  assert.ok(MOB_LIBRARY.length >= 100, `only ${MOB_LIBRARY.length}`);
  const ids = new Set(MOB_LIBRARY.map(e => e.id));
  assert.equal(ids.size, MOB_LIBRARY.length, 'duplicate ids');
  for (const e of MOB_LIBRARY) {
    assert.ok(e.name.en && e.name.nl, e.id);
    assert.ok(e.steps.en.length >= 3 && e.steps.en.length === e.steps.nl.length, `${e.id} steps`);
    assert.ok(e.mistakes.en.length >= 1 && e.mistakes.en.length === e.mistakes.nl.length, `${e.id} mistakes`);
    assert.ok(e.purpose.en && e.purpose.nl && e.safety.length, `${e.id} purpose/safety`);
    assert.ok(e.parts.length && e.cats.length && e.goals.length && e.muscles.length, `${e.id} tags`);
    assert.ok((e.sec ?? 0) > 0 || (e.reps ?? 0) > 0, `${e.id} dose`);
    assert.ok(POSES[e.pose], `${e.id} pose ${e.pose} missing`);
    assert.ok(e.cats.every(c => CATS.includes(c)) && e.parts.every(p => BODY_PARTS.includes(p)), e.id);
  }
});

test('every category and every body-part filter has exercises', () => {
  for (const c of CATS) assert.ok(FULL_LIBRARY.some(e => e.cats.includes(c)), `category ${c}`);
  for (const p of BODY_PARTS) assert.ok(filterMob(MOB_LIBRARY, { parts: [p], locale: 'nl' }).length >= 3, `part ${p}`);
  const requested = ['arm_circles', 'shoulder_rolls', 'hip_circles', 'leg_swings_front', 'high_knees', 'jumping_jacks', 'ankle_rotations', 'walking_lunges', 'worlds_greatest', 'thoracic_rotation', 'band_pull_apart', 'shadowboxing_light', 'jump_rope_easy', 'dynamic_hamstring', 'scap_pushups',
    'standing_quad_stretch', 'seated_hamstring_stretch', 'butterfly_stretch', 'hip_flexor_stretch', 'calf_stretch_wall', 'childs_pose', 'cobra_stretch', 'chest_stretch_wall', 'triceps_stretch', 'cross_body_shoulder', 'figure_four', 'pigeon_pose', 'supine_twist', 'foam_quads', 'diaphragmatic_breathing'];
  for (const id of requested) assert.ok(getMob(id), id);
});

test('search, filters and sorting', () => {
  assert.ok(filterMob(MOB_LIBRARY, { q: 'duif', locale: 'nl' }).some(e => e.id === 'pigeon_pose'));
  const noGear = filterMob(MOB_LIBRARY, { equipment: ['none'], locale: 'en' });
  assert.ok(noGear.every(e => e.equipment.every(q => q === 'none')));
  const easy = filterMob(MOB_LIBRARY, { difficulty: [1], when: 'post', locale: 'en' }, 'duration');
  assert.ok(easy.every(e => e.difficulty === 1 && e.when !== 'pre'));
  const fav = filterMob(MOB_LIBRARY, { onlyFav: true, favorites: ['cat_cow'], locale: 'en' });
  assert.deepEqual(fav.map(e => e.id), ['cat_cow']);
});

const base = (o: Partial<GenInput>): GenInput => ({ phase: 'warmup', type: 'boxing', intensity: 2, minutes: 10, restrictions: [], equipment: ['none', 'mat', 'wall', 'band', 'jump_rope', 'foam_roller'], ...o });

test('generator fills the requested time for every type and length (±20%)', () => {
  const types: TrainType[] = ['boxing', 'sparring', 'strength', 'running', 'hiit', 'upper', 'lower', 'full', 'explosive', 'endurance', 'recovery', 'mobility'];
  for (const type of types) for (const phase of ['warmup', 'cooldown'] as const) for (const minutes of [5, 10, 15, 20, 30]) {
    const { routine } = generateRoutine(base({ type, phase, minutes }));
    const sec = routineSeconds(routine);
    assert.ok(sec >= minutes * 60 * 0.75 && sec <= minutes * 60 * 1.2, `${type} ${phase} ${minutes}: ${Math.round(sec / 60)} min`);
    assert.equal(new Set(routine.items.map(i => i.exId)).size, routine.items.length, 'no duplicates');
  }
});

test('warm-up ramps up; boxing warm-up is sport-specific; cool-down ends with breathing', () => {
  const w = generateRoutine(base({ type: 'boxing', minutes: 15 })).routine.items.map(i => getMob(i.exId)!);
  assert.ok(w.every(e => e.when !== 'post'), 'no post-only stretches in a warm-up');
  assert.equal(w[0].id, 'jump_rope_easy');
  assert.equal(w[w.length - 1].id, 'shadowboxing_light');
  const c = generateRoutine(base({ phase: 'cooldown', type: 'sparring', minutes: 10 })).routine.items.map(i => getMob(i.exId)!);
  assert.equal(c[0].id, 'easy_walk');
  assert.ok(c[c.length - 1].goals.includes('breathing'));
  assert.ok(c.every(e => e.when !== 'pre'));
});

test('restrictions and missing equipment are respected and explained', () => {
  const r = generateRoutine(base({ type: 'explosive', intensity: 3, minutes: 15, restrictions: ['no_jumping', 'no_wrist_loading'], equipment: ['none', 'mat', 'wall'] }));
  for (const it of r.routine.items) { const e = getMob(it.exId)!; assert.ok(allowed(e, ['no_jumping', 'no_wrist_loading'], ['none', 'mat', 'wall']), e.id); }
  assert.ok(r.excluded.restriction > 0 && r.excluded.equipment > 0);
  assert.ok(r.why.some(n => n.key === 'mg.why_restr') && r.why.some(n => n.key === 'mg.why_equip'));
});

test('built-in routines (incl. 11 boxing routines) use existing exercises', () => {
  for (const id of ['pre_boxing', 'pre_sparring', 'fight_day', 'shoulder_mob', 'hip_mob_boxing', 'footwork_ankle', 'wrist_forearm', 'post_boxing', 'fighter_stretch', 'active_recovery', 'explosive_prep'])
    assert.ok(BUILTIN_ROUTINES.find(r => r.id === id), id);
  for (const r of BUILTIN_ROUTINES) for (const it of r.items) assert.ok(getMob(it.exId), `${r.id}: ${it.exId}`);
  const alt = alternatives(getMob('pigeon_pose')!, MOB_LIBRARY, [], ['none', 'mat', 'wall']);
  assert.ok(alt.length >= 3 && alt.every(e => e.parts.some(p => getMob('pigeon_pose')!.parts.includes(p))));
});

import { parseMobilityRequest } from '../src/lib/engine/mobility';
test('coach understands warm-up / cool-down requests', () => {
  assert.deepEqual(parseMobilityRequest('Maak een warming-up van 15 min voor sparren'), { phase: 'warmup', type: 'sparring', minutes: 15, intensity: 3 });
  assert.deepEqual(parseMobilityRequest('cooling down after my run, 5 minutes'), { phase: 'cooldown', type: 'running', minutes: 5, intensity: 2 });
  assert.equal(parseMobilityRequest('stretch routine voor mijn heupen')?.phase, 'mobility');
  assert.equal(parseMobilityRequest('hoeveel sets moet ik doen?'), null);
});
