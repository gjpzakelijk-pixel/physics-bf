// Warm-up / cool-down / mobility engine: library, filters, built-in routines and the coach's routine generator.
// Deterministic and explainable: every choice is driven by training type, intensity, muscles, time, goals,
// restrictions and equipment, and the reasons are returned so the UI can show them.
import type { Equipment, Goal, Note, Restriction, WorkoutDay, Muscle, Profile } from '../types';
import { LIB_A } from './lib-a';
import { LIB_B } from './lib-b';
import { LIB_CORE } from './lib-core';
export { LIB_CORE, CORE_META, CORE_IDS, type CoreMeta, type CoreKind } from './lib-core';
import type { BodyPart, MobCat, MobEquip, MobExercise, Routine, RoutineItem, RoutinePhase, TrainType } from './types';

export * from './types';
export const MOB_LIBRARY: MobExercise[] = [...LIB_A, ...LIB_B];
/** Everything a user can browse and play: the mobility library plus the core library. */
export const FULL_LIBRARY: MobExercise[] = [...MOB_LIBRARY, ...LIB_CORE];
const BY_ID = new Map(FULL_LIBRARY.map(e => [e.id, e]));
export const getMob = (id: string, custom: MobExercise[] = []) => BY_ID.get(id) ?? custom.find(e => e.id === id);

export const BODY_PARTS: BodyPart[] = ['neck', 'shoulders', 'chest', 'arms', 'wrists', 'upper_back', 'lower_back', 'core', 'hips', 'groin', 'glutes', 'quads', 'hamstrings', 'knees', 'calves', 'ankles', 'full_body'];
export const CATS: MobCat[] = ['warmup', 'dynamic', 'static', 'mobility', 'cooldown', 'recovery', 'foam', 'activation', 'flexibility', 'balance', 'core'];
export const MOB_EQUIP: MobEquip[] = ['none', 'mat', 'band', 'foam_roller', 'jump_rope', 'wall', 'bench', 'step', 'ball', 'stick', 'bar', 'bike'];
export const TRAIN_TYPES: TrainType[] = ['boxing', 'sparring', 'strength', 'running', 'hiit', 'upper', 'lower', 'full', 'explosive', 'endurance', 'recovery', 'mobility'];
/** Things almost everyone has at hand. */
const ALWAYS: MobEquip[] = ['none', 'mat', 'wall'];

// ---------------------------------------------------------------- timing

export const itemSides = (it: RoutineItem, ex?: MobExercise) => (ex?.sides ? 2 : 1);
/** Work seconds of one set on one side. */
export const workSec = (it: RoutineItem, repSec = 3) => it.sec ?? Math.max(10, (it.reps ?? 10) * repSec);
/** Total seconds of an item including side switches and rests between sets. */
export function itemSeconds(it: RoutineItem, ex: MobExercise | undefined, repSec = 3, switchSec = 5) {
  const sides = itemSides(it, ex);
  return it.sets * sides * workSec(it, repSec) + (sides - 1) * it.sets * switchSec + Math.max(0, it.sets - 1) * it.restSec;
}
export function routineSeconds(r: Pick<Routine, 'items'>, custom: MobExercise[] = [], repSec = 3, transition = 10) {
  const items = r.items.filter(i => !i.skip);
  return items.reduce((a, it) => a + itemSeconds(it, getMob(it.exId, custom), repSec), 0) + Math.max(0, items.length - 1) * transition;
}

// ---------------------------------------------------------------- filtering & sorting

export interface MobFilter {
  q?: string; parts?: BodyPart[]; cats?: MobCat[]; difficulty?: number[]; goals?: string[]; equipment?: MobEquip[] /* available */;
  maxSec?: number; when?: 'pre' | 'post'; favorites?: string[]; onlyFav?: boolean; locale: 'en' | 'nl';
}
export type MobSort = 'name' | 'difficulty' | 'duration' | 'relevance';
export const defaultDoseSec = (e: MobExercise) => (e.sec ?? (e.reps ?? 10) * 3) * (e.sides ? 2 : 1) * e.sets;

export function filterMob(list: MobExercise[], f: MobFilter, sort: MobSort = 'name'): MobExercise[] {
  const q = f.q?.trim().toLowerCase();
  const out = list.filter(e =>
    (!q || e.name[f.locale].toLowerCase().includes(q) || e.name.en.toLowerCase().includes(q) || e.muscles.some(m => m.includes(q))) &&
    (!f.parts?.length || f.parts.some(p => e.parts.includes(p))) &&
    (!f.cats?.length || f.cats.some(c => e.cats.includes(c))) &&
    (!f.difficulty?.length || f.difficulty.includes(e.difficulty)) &&
    (!f.goals?.length || f.goals.some(g => e.goals.includes(g as never))) &&
    (!f.equipment || e.equipment.every(q2 => f.equipment!.includes(q2) || q2 === 'none')) &&
    (!f.maxSec || defaultDoseSec(e) <= f.maxSec) &&
    (!f.when || e.when === f.when || e.when === 'both') &&
    (!f.onlyFav || (f.favorites ?? []).includes(e.id)));
  const fav = new Set(f.favorites ?? []);
  const cmp: Record<MobSort, (a: MobExercise, b: MobExercise) => number> = {
    name: (a, b) => a.name[f.locale].localeCompare(b.name[f.locale]),
    difficulty: (a, b) => a.difficulty - b.difficulty || a.name[f.locale].localeCompare(b.name[f.locale]),
    duration: (a, b) => defaultDoseSec(a) - defaultDoseSec(b),
    relevance: (a, b) => (+fav.has(b.id) - +fav.has(a.id)) || ((f.parts ?? []).filter(p => b.parts.includes(p)).length - (f.parts ?? []).filter(p => a.parts.includes(p)).length) || a.name[f.locale].localeCompare(b.name[f.locale]),
  };
  return out.sort(cmp[sort]);
}

/** Safe for this person: no contraindicated movement for their restrictions, equipment available. */
export function allowed(e: MobExercise, restrictions: Restriction[], equipment: MobEquip[]) {
  return !e.contraindications.some(r => restrictions.includes(r)) && e.equipment.every(q => q === 'none' || ALWAYS.includes(q) || equipment.includes(q));
}
export function blockedReason(e: MobExercise, restrictions: Restriction[], equipment: MobEquip[]): 'restriction' | 'equipment' | null {
  if (e.contraindications.some(r => restrictions.includes(r))) return 'restriction';
  if (!e.equipment.every(q => q === 'none' || ALWAYS.includes(q) || equipment.includes(q))) return 'equipment';
  return null;
}

/** Similar exercises for "replace": same phase use, overlapping body parts, allowed. */
export function alternatives(e: MobExercise, pool: MobExercise[], restrictions: Restriction[], equipment: MobEquip[], n = 6) {
  return pool.filter(x => x.id !== e.id && allowed(x, restrictions, equipment) && (x.when === e.when || x.when === 'both' || e.when === 'both'))
    .map(x => [x, x.parts.filter(p => e.parts.includes(p)).length * 2 + x.cats.filter(c => e.cats.includes(c)).length + (x.intensity === e.intensity ? 1 : 0)] as const)
    .filter(([, s]) => s >= 2).sort((a, b) => b[1] - a[1]).slice(0, n).map(([x]) => x);
}

// ---------------------------------------------------------------- profile mapping

/** App equipment → mobility equipment the user owns. */
export function profileEquipment(p: Pick<Profile, 'equipment' | 'location'>, extra: MobEquip[] = []): MobEquip[] {
  const m = new Set<MobEquip>(['none', 'mat', 'wall', ...extra]);
  const has = (q: Equipment) => p.equipment.includes(q);
  if (has('bands')) m.add('band');
  if (has('jump_rope')) m.add('jump_rope');
  if (has('bench')) { m.add('bench'); m.add('step'); }
  if (has('plyo_box')) m.add('step');
  if (has('pullup_bar')) m.add('bar');
  if (has('bike') || has('airbike')) m.add('bike');
  if (has('tennis_ball')) m.add('ball');
  if (p.location === 'commercial_gym') ['band', 'foam_roller', 'bench', 'step', 'bar', 'bike', 'stick', 'jump_rope'].forEach(x => m.add(x as MobEquip));
  return [...m];
}
const MUSCLE_PARTS: Record<Muscle, BodyPart[]> = {
  chest: ['chest', 'shoulders'], back: ['upper_back', 'lower_back'], shoulders: ['shoulders'], biceps: ['arms'], triceps: ['arms', 'shoulders'], forearms: ['wrists', 'arms'],
  abs: ['core'], quads: ['quads', 'knees'], hamstrings: ['hamstrings'], glutes: ['glutes', 'hips'], calves: ['calves', 'ankles'],
};
export const partsFromMuscles = (ms: Muscle[]) => [...new Set(ms.flatMap(m => MUSCLE_PARTS[m]))];

/** Body parts each training type loads most. */
export const TYPE_PARTS: Record<TrainType, BodyPart[]> = {
  boxing: ['shoulders', 'upper_back', 'hips', 'ankles', 'wrists', 'core', 'neck', 'calves'],
  sparring: ['shoulders', 'neck', 'hips', 'ankles', 'wrists', 'core', 'upper_back'],
  strength: ['hips', 'glutes', 'quads', 'hamstrings', 'upper_back', 'shoulders', 'core'],
  running: ['hips', 'hamstrings', 'quads', 'calves', 'ankles', 'glutes'],
  hiit: ['full_body', 'hips', 'calves', 'shoulders', 'quads'],
  upper: ['shoulders', 'upper_back', 'chest', 'arms', 'wrists'],
  lower: ['hips', 'glutes', 'quads', 'hamstrings', 'knees', 'ankles', 'calves'],
  full: ['full_body', 'hips', 'shoulders', 'upper_back', 'quads', 'hamstrings'],
  explosive: ['hips', 'ankles', 'calves', 'hamstrings', 'glutes', 'quads'],
  endurance: ['calves', 'hips', 'hamstrings', 'quads', 'lower_back'],
  recovery: ['lower_back', 'hips', 'upper_back', 'hamstrings', 'full_body'],
  mobility: ['hips', 'upper_back', 'shoulders', 'ankles', 'hamstrings', 'groin'],
};

/** Type + intensity of a planned workout day. */
export function dayType(d: WorkoutDay, p: Profile): { type: TrainType; intensity: 1 | 2 | 3; parts: BodyPart[] } {
  const sport = p.athlete?.enabled ? p.athlete.primarySport : undefined;
  const blocks = new Set(d.exercises.map(e => e.block).filter(Boolean));
  const t = d.title;
  let type: TrainType = t.includes('upper') || t.includes('push') || t.includes('pull') ? 'upper' : t.includes('lower') || t.includes('legs') ? 'lower' : 'full';
  if (blocks.has('power') || blocks.has('reaction')) type = 'explosive';
  if (sport && /box|kick|mma|muay|wrestl|judo|bjj/.test(sport) && (blocks.has('sport') || blocks.has('power'))) type = 'boxing';
  const rpe = Math.max(0, ...d.exercises.map(e => e.rpe));
  const intensity = (d.deload ? 1 : rpe >= 8.5 ? 3 : rpe >= 7 ? 2 : 1) as 1 | 2 | 3;
  return { type, intensity, parts: partsFromMuscles(d.focus) };
}
/** Sensible default length: longer sessions and harder days get longer warm-ups. */
export function defaultMinutes(phase: RoutinePhase, minutesPerWorkout: number, intensity: number) {
  if (phase === 'cooldown') return minutesPerWorkout <= 40 ? 5 : 10;
  if (phase === 'mobility') return 15;
  return minutesPerWorkout <= 40 ? 5 : intensity >= 3 || minutesPerWorkout > 75 ? 15 : 10;
}

// ---------------------------------------------------------------- generator

export interface GenInput {
  phase: RoutinePhase; type: TrainType; intensity: 1 | 2 | 3; minutes: number;
  parts?: BodyPart[]; goals?: Goal[]; restrictions: Restriction[]; equipment: MobEquip[];
  favorites?: string[]; exclude?: string[]; seed?: number; custom?: MobExercise[];
}
export interface GenResult { routine: Routine; why: Note[]; excluded: { restriction: number; equipment: number } }

let uidN = 0;
export const itemUid = () => `i${Date.now().toString(36)}${(uidN++).toString(36)}`;
export const toItem = (e: MobExercise, o: Partial<RoutineItem> = {}): RoutineItem => ({ uid: itemUid(), exId: e.id, sec: e.sec, reps: e.sec ? undefined : e.reps, sets: e.sets, restSec: e.sets > 1 ? 15 : 0, ...o });

/** Score how well an exercise fits the request (higher = better). */
function score(e: MobExercise, g: GenInput, parts: BodyPart[], rnd: number) {
  let s = 0;
  if (e.tags.includes(g.type)) s += 4;
  s += e.parts.filter(p => parts.includes(p)).length * 1.5;
  if (e.parts.includes('full_body')) s += 0.5;
  if (g.favorites?.includes(e.id)) s += 2;
  if (g.goals?.includes('mobility') && (e.goals.includes('mobility') || e.goals.includes('flexibility'))) s += 1;
  if (g.goals?.includes('athletic') && e.goals.includes('power')) s += 1;
  if (e.difficulty === 3 && g.intensity === 1) s -= 2;
  return s + rnd;
}
function rng(seed: number) { let x = seed || 1; return () => { x = (x * 16807) % 2147483647; return (x % 1000) / 1000; }; }

/**
 * Builds a warm-up (RAMP: raise → activate & mobilise → potentiate), cool-down (down-regulate → static stretching →
 * breathing) or a stand-alone mobility session that fills the requested minutes.
 */
export function generateRoutine(g: GenInput): GenResult {
  const pool = [...MOB_LIBRARY, ...(g.custom ?? [])].filter(e => !(g.exclude ?? []).includes(e.id));
  const excluded = { restriction: 0, equipment: 0 };
  const ok = pool.filter(e => { const b = blockedReason(e, g.restrictions, g.equipment); if (b) excluded[b]++; return !b; });
  const parts = [...new Set([...(g.parts ?? []), ...TYPE_PARTS[g.type]])];
  const r = rng((g.seed ?? 1) * 7919 + g.minutes * 31 + g.intensity);
  const budget = Math.max(3, g.minutes) * 60;
  const used = new Set<string>();
  const items: RoutineItem[] = [];
  const total = () => routineSeconds({ items });
  const pick = (cands: MobExercise[], secBudget: number, dose: (e: MobExercise) => Partial<RoutineItem> = () => ({}), max = 99) => {
    const ranked = cands.filter(e => !used.has(e.id)).map(e => [e, score(e, g, parts, r() * 1.5)] as const).sort((a, b) => b[1] - a[1]);
    const start = total();
    let n = 0;
    for (const [e] of ranked) {
      if (n >= max) break;
      const it = toItem(e, dose(e));
      const add = itemSeconds(it, e) + (items.length ? 10 : 0);
      if (total() - start + add > secBudget * 1.15 && n > 0) continue;
      if (total() + add > budget * 1.1) continue;
      items.push(it); used.add(e.id); n++;
      if (total() - start >= secBudget) break;
    }
  };
  const has = (e: MobExercise, ...c: MobCat[]) => c.some(x => e.cats.includes(x));
  const why: Note[] = [{ key: `mg.why_${g.phase}`, params: { min: g.minutes } }, { key: `mg.why_t.${g.type}` }, { key: `mg.why_int${g.intensity}` }];

  if (g.phase === 'warmup') {
    const pre = ok.filter(e => e.when !== 'post');
    const combat = g.type === 'boxing' || g.type === 'sparring';
    // 1. Raise: pulse raisers (boxing → rope / shadowboxing; running → jog / skips)
    const PULSE: Record<TrainType, string[]> = {
      boxing: ['jump_rope_easy', 'boxer_shuffle', 'jumping_jacks', 'march_in_place'], sparring: ['jump_rope_easy', 'boxer_shuffle', 'jumping_jacks', 'march_in_place'],
      running: ['easy_jog', 'march_in_place'], endurance: ['easy_jog', 'easy_cycle', 'march_in_place'], hiit: ['jumping_jacks', 'jump_rope_easy', 'march_in_place'],
      explosive: ['easy_jog', 'jump_rope_easy', 'jumping_jacks', 'march_in_place'], recovery: ['easy_cycle', 'march_in_place'], mobility: ['march_in_place', 'easy_cycle'],
      upper: ['jumping_jacks', 'jump_rope_easy', 'march_in_place'], lower: ['easy_cycle', 'jumping_jacks', 'march_in_place'], full: ['jumping_jacks', 'jump_rope_easy', 'march_in_place'], strength: ['easy_cycle', 'jumping_jacks', 'march_in_place'],
    };
    // light days stay low-impact: the last option (marching) is always available
    const order = g.intensity === 1 ? [...PULSE[g.type].filter(id => (getMob(id)?.intensity ?? 3) <= 1 || id === 'easy_cycle'), 'march_in_place'] : PULSE[g.type];
    const raise = order.map(id => pre.find(e => e.id === id)).filter((e): e is MobExercise => !!e);
    const raiseShare = g.intensity >= 3 ? 0.3 : 0.25;
    const r0 = raise[0];
    const cap = r0 ? (r0.id === 'easy_cycle' || r0.id === 'easy_jog' ? 300 : r0.id === 'jump_rope_easy' ? 180 : r0.id === 'jumping_jacks' ? 60 : 120) : 0;
    if (r0) { items.push(toItem(r0, r0.sec ? { sec: Math.max(30, Math.round(Math.min(cap, budget * raiseShare) / 15) * 15) } : {})); used.add(r0.id); }
    // a second, different pulse raiser when the first one is short
    const r1 = raise[1];
    if (r0 && r1 && cap < budget * raiseShare - 30 && r1.id !== 'march_in_place') { items.push(toItem(r1, r1.sec ? { sec: Math.min(r1.sec, 60) } : {})); used.add(r1.id); }
    // 2. Activate & mobilise: dynamic mobility for the parts this session loads + activation
    const mob = pre.filter(e => has(e, 'dynamic', 'mobility') && e.intensity <= 2 && !has(e, 'static'));
    pick(mob, budget * 0.4);
    const act = pre.filter(e => has(e, 'activation') && e.intensity <= 2);
    pick(act, budget * (combat ? 0.12 : 0.18), () => ({ sets: 1 }), 2);
    // 3. Potentiate: sport-specific / higher intensity
    const pot = pre.filter(e => (e.intensity >= 2 && (e.tags.includes(g.type) || (g.type === 'explosive' && e.goals.includes('power')))) || (combat && e.id === 'shadowboxing_light'));
    if (g.intensity >= 2 || combat || g.type === 'explosive') pick(pot.sort((a, b) => a.intensity - b.intensity), budget - total(), () => ({ sets: 1 }), 3);
    // fill any remaining time with more mobility
    if (total() < budget * 0.85) pick(mob, budget - total());
    // order by intensity (gradual ramp), pulse raiser first, shadowboxing / sport-specific last
    const first = items[0];
    items.sort((a, b) => rank(a, first) - rank(b, first));
    why.push({ key: 'mg.why_ramp' });
    if (combat) why.push({ key: 'mg.why_combat' });
  } else if (g.phase === 'cooldown') {
    const post = ok.filter(e => e.when !== 'pre');
    if (g.intensity >= 2 || ['running', 'hiit', 'boxing', 'sparring', 'endurance'].includes(g.type)) {
      const walk = post.find(e => e.id === 'easy_walk');
      if (walk) { items.push(toItem(walk, { sec: g.minutes <= 5 ? 60 : g.intensity >= 3 ? 180 : 120 })); used.add(walk.id); why.push({ key: 'mg.why_walk' }); }
    }
    const breath = post.filter(e => e.goals.includes('breathing'));
    const breathSec = g.minutes <= 5 ? 60 : 90;
    const stretch = post.filter(e => has(e, 'static', 'foam') && !e.goals.includes('breathing'));
    pick(stretch, budget - total() - breathSec - 10, e => (e.sec && has(e, 'static') && g.minutes >= 15 ? { sec: Math.min(60, e.sec + 15) } : {}));
    pick(breath, breathSec, () => ({ sec: breathSec }), 1);
    items.sort((a, b) => crank(a) - crank(b));
    why.push({ key: 'mg.why_cool' });
  } else {
    const any = ok.filter(e => has(e, 'mobility', 'flexibility', 'static', 'foam', 'recovery', 'balance') && e.intensity === 1);
    pick(any, budget * 0.92, e => (e.sec && g.minutes >= 20 ? { sec: Math.min(60, e.sec + 15) } : {}));
    const breath = any.find(e => e.goals.includes('breathing') && !used.has(e.id));
    if (breath && total() < budget - 60) { items.push(toItem(breath, { sec: 60 })); used.add(breath.id); }
    items.sort((a, b) => crank(a) - crank(b));
    why.push({ key: 'mg.why_mob' });
  }
  if (excluded.restriction) why.push({ key: 'mg.why_restr', params: { n: excluded.restriction } });
  if (excluded.equipment) why.push({ key: 'mg.why_equip', params: { n: excluded.equipment } });
  if (g.parts?.length) why.push({ key: 'mg.why_parts', params: { n: g.parts.length } });
  return { routine: { id: `gen_${g.phase}_${g.type}`, name: '', phase: g.phase, type: g.type, items }, why, excluded };

  function rank(it: RoutineItem, first?: RoutineItem) { const e = getMob(it.exId, g.custom)!; return (it === first ? -10 : 0) + e.intensity * 2 + (e.cats.includes('activation') ? 1 : 0) + (e.id === 'shadowboxing_light' ? 20 : 0) + (e.goals.includes('power') ? 3 : 0); }
  function crank(it: RoutineItem) { const e = getMob(it.exId, g.custom)!; return e.id === 'easy_walk' || e.id === 'easy_cycle' ? -5 : e.cats.includes('foam') ? 0 : e.goals.includes('breathing') ? 10 : e.cats.includes('static') ? 2 : 1; }
}

// ---------------------------------------------------------------- built-in routines (boxing + general)

const R = (id: string, phase: RoutinePhase, type: TrainType, list: [string, number?, number?][]): Routine => ({
  id, name: '', phase, type, builtIn: true, desc: `rt.${id}_d`,
  items: list.map(([exId, dose, sets]) => { const e = BY_ID.get(exId)!; const timed = !!e.sec; return { uid: `${id}_${exId}`, exId, sec: timed ? dose ?? e.sec : undefined, reps: timed ? undefined : dose ?? e.reps, sets: sets ?? e.sets, restSec: (sets ?? e.sets) > 1 ? 15 : 0 }; }),
});

export const BUILTIN_ROUTINES: Routine[] = [
  R('pre_boxing', 'warmup', 'boxing', [['jump_rope_easy', 180], ['arm_circles'], ['shoulder_rolls'], ['neck_rotations'], ['thoracic_rotation'], ['hip_circles'], ['hip_gate'], ['worlds_greatest'], ['ankle_rotations'], ['wrist_circles'], ['band_pull_apart', 15, 1], ['boxer_shuffle', 45], ['shadowboxing_light', 120]]),
  R('pre_sparring', 'warmup', 'sparring', [['jump_rope_easy', 180], ['neck_rotations'], ['chin_tucks'], ['arm_circles'], ['thoracic_rotation'], ['worlds_greatest'], ['hip_gate'], ['ankle_rotations'], ['band_external_rotation', 12, 1], ['split_step_drill', 10, 1], ['pogo_hops', 20, 1], ['shadowboxing_light', 180]]),
  R('fight_day', 'warmup', 'boxing', [['march_in_place', 60], ['arm_circles'], ['shoulder_rolls'], ['neck_rotations'], ['thoracic_rotation'], ['hip_circles'], ['worlds_greatest', 3], ['ankle_rotations'], ['wrist_circles'], ['boxer_shuffle', 60], ['pogo_hops', 15, 1], ['shadowboxing_light', 180], ['box_breathing', 60]]),
  R('shoulder_mob', 'mobility', 'boxing', [['shoulder_rolls'], ['arm_circles'], ['shoulder_cars'], ['band_dislocates'], ['wall_slides'], ['band_external_rotation'], ['thread_the_needle'], ['cross_body_shoulder'], ['chest_stretch_wall'], ['foam_thoracic_ext']]),
  R('hip_mob_boxing', 'mobility', 'boxing', [['hip_circles'], ['hip_gate'], ['hip_90_90'], ['cossack_squat'], ['frog_stretch'], ['worlds_greatest'], ['hip_flexor_stretch', 40], ['pigeon_pose', 45], ['figure_four']]),
  R('footwork_ankle', 'warmup', 'boxing', [['ankle_rotations'], ['ankle_knee_to_wall'], ['calf_raises_warm', 15, 1], ['tib_raises', 15, 1], ['pogo_hops', 20], ['line_hops', 20], ['lateral_shuffle', 30], ['boxer_shuffle', 60], ['split_step_drill', 10]]),
  R('wrist_forearm', 'mobility', 'boxing', [['wrist_circles'], ['wrist_rocks'], ['wrist_flexor_stretch'], ['prayer_stretch'], ['dead_hang', 20, 2]]),
  R('post_boxing', 'cooldown', 'boxing', [['easy_walk', 120], ['neck_tilts'], ['cross_body_shoulder'], ['triceps_stretch'], ['chest_stretch_wall'], ['wrist_flexor_stretch'], ['childs_pose', 45], ['hip_flexor_stretch'], ['calf_stretch_wall'], ['recovery_breath_478', 90]]),
  R('fighter_stretch', 'cooldown', 'full', [['childs_pose', 45], ['cobra_stretch', 20, 2], ['thread_the_needle'], ['cross_body_shoulder'], ['chest_stretch_wall'], ['hip_flexor_stretch'], ['pigeon_pose'], ['butterfly_stretch'], ['seated_hamstring_stretch'], ['calf_stretch_wall'], ['supine_twist'], ['diaphragmatic_breathing', 90]]),
  R('active_recovery', 'mobility', 'recovery', [['easy_cycle', 300], ['cat_cow'], ['open_book'], ['hip_90_90'], ['glute_bridge', 12, 1], ['bird_dog', 8, 1], ['foam_quads'], ['foam_upper_back'], ['foam_calves'], ['legs_up_wall', 120], ['diaphragmatic_breathing', 120]]),
  R('explosive_prep', 'warmup', 'explosive', [['march_in_place', 60], ['leg_swings_front'], ['leg_swings_side'], ['worlds_greatest'], ['glute_bridge', 10, 1], ['band_lateral_walk', 12, 1], ['skips', 30], ['high_knees', 20], ['pogo_hops', 20], ['squat_jumps', 4], ['lateral_bounds', 5]]),
  // general
  R('gen_full_warmup', 'warmup', 'full', [['march_in_place', 60], ['jumping_jacks', 40], ['arm_circles'], ['hip_circles'], ['cat_cow'], ['worlds_greatest'], ['leg_swings_front'], ['bodyweight_squat', 10, 1], ['inchworm', 5]]),
  R('gen_run_warmup', 'warmup', 'running', [['easy_jog', 180], ['leg_swings_front'], ['leg_swings_side'], ['walking_lunges', 8], ['dynamic_hamstring'], ['butt_kicks', 20], ['high_knees', 20], ['skips', 30]]),
  R('gen_desk_reset', 'mobility', 'mobility', [['chin_tucks'], ['neck_tilts'], ['shoulder_rolls'], ['wall_slides'], ['thoracic_rotation'], ['hip_flexor_stretch'], ['deep_squat_hold', 40, 1], ['box_breathing', 60]]),
];
export const ALL_ROUTINES = BUILTIN_ROUTINES;
export const routineById = (id: string, mine: Routine[] = []) => BUILTIN_ROUTINES.find(r => r.id === id) ?? mine.find(r => r.id === id);

// ---------------------------------------------------------------- coach requests ("10 min warming-up voor sparren")

export interface MobRequest { phase: RoutinePhase; type: TrainType; minutes: number; intensity: 1 | 2 | 3 }
const TYPE_WORDS: [RegExp, TrainType][] = [
  [/sparr/, 'sparring'], [/box|boks|kickbox|muay|mma|fight|gevecht|wedstrijd/, 'boxing'], [/hard ?loop|run|jog|loop/, 'running'],
  [/hiit|interval|tabata|crossfit|hyrox/, 'hiit'], [/explosi|plyo|sprong|sprint|snelheid|speed|power/, 'explosive'],
  [/bovenlichaam|upper|borst|chest|schouder|shoulder|arm/, 'upper'], [/onderlichaam|lower|been|benen|leg|squat|deadlift/, 'lower'],
  [/kracht|strength|gym|fitness|lift/, 'strength'], [/duur|endurance|conditie|cardio|fiets|bike|cycl/, 'endurance'],
  [/full ?body|hele lichaam|volledig/, 'full'], [/herstel|recovery|rustdag|rest day/, 'recovery'],
];
/** Returns null when the message is not about warming up / cooling down / stretching / mobility. */
export function parseMobilityRequest(text: string): MobRequest | null {
  const s = text.toLowerCase();
  const isWarm = /warm|opwarm|voorbereid|activat/.test(s);
  const isCool = /cool|afkoel|cooling|na de training|after (the )?(workout|training)|nabeh/.test(s);
  const isMob = /mobil|stretch|rek|lenig|flexib|foam|yoga/.test(s);
  if (!isWarm && !isCool && !isMob) return null;
  const phase: RoutinePhase = isWarm ? 'warmup' : isCool ? 'cooldown' : 'mobility';
  const type = TYPE_WORDS.find(([r]) => r.test(s))?.[1] ?? (phase === 'mobility' ? 'mobility' : 'full');
  const m = s.match(/(\d{1,2})\s*(min|minuten|minutes|m\b)/);
  const minutes = m ? Math.min(60, Math.max(3, +m[1])) : phase === 'cooldown' ? 10 : phase === 'mobility' ? 15 : 10;
  const intensity = /zwaar|hard|intens|heavy|wedstrijd|fight|sparr|max/.test(s) ? 3 : /licht|rustig|easy|light|herstel|recovery/.test(s) ? 1 : 2;
  return { phase, type, minutes, intensity };
}
