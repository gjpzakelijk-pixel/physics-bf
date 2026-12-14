// Sports-performance layer on top of the strength template: adds reaction/coordination, speed/power,
// sport-specific and conditioning blocks, orders the session correctly and applies phase/taper rules.
import type { Exercise, Prescription, Profile } from '../types';
import { relevance, sportEnergy, whyQualities, type AthleteProfile } from './athlete';
import type { DayFlag, Phase } from './periodization';
import type { Quality } from './qualities';
import { fitsSport } from './catalog';

export type Block = 'reaction' | 'power' | 'strength' | 'sport' | 'conditioning' | 'mobility';
const ORDER: Block[] = ['reaction', 'power', 'strength', 'sport', 'conditioning', 'mobility'];

const sumW = (W: Map<Quality, number>, qs: Quality[]) => Math.max(...qs.map(q => W.get(q) ?? 0));
const REACT_Q: Quality[] = ['reaction', 'eye_hand', 'eye_foot', 'footwork', 'agility', 'limb_coordination', 'dynamic_balance', 'rhythm', 'change_of_direction', 'lateral_speed', 'static_balance', 'proprioception'];
const POWER_Q: Quality[] = ['explosive_power', 'jump', 'rfd', 'rotational_power', 'reactive_strength', 'acceleration', 'max_speed', 'force_velocity'];
const MOB_Q: Quality[] = ['hip_mobility', 'ankle_mobility', 'shoulder_mobility', 'tspine_mobility'];

export const maxImpact = (p: Profile) => (p.experience === 'beginner' ? 1 : p.experience === 'intermediate' ? 2 : 3);

interface Ctx { p: Profile; a: AthleteProfile; W: Map<Quality, number>; pool: Exercise[]; used: Set<string>; usedWeek: Map<string, number>; seed: number; timed: Set<string> }

function pick(c: Ctx, filter: (e: Exercise) => boolean, salt: number): Exercise | undefined {
  const cap = maxImpact(c.p);
  const ranked = c.pool.filter(e => !c.used.has(e.id) && fitsSport(e.id, [c.a.primarySport, c.a.secondarySport]) && e.impact <= cap && (c.p.experience !== 'beginner' || e.difficulty <= 2) && filter(e))
    .map(e => [e, relevance(e, c.W) - (c.usedWeek.get(e.id) ?? 0) * 0.9 + ((c.seed * 31 + salt * 7 + e.id.length * 13) % 17) / 400
      + (c.p.preferences[e.id] === 'favorite' ? 0.6 : c.p.preferences[e.id] === 'enjoy' ? 0.3 : c.p.preferences[e.id] === 'dislike' ? -1 : 0)] as const)
    .sort((x, y) => y[1] - x[1]);
  const ex = ranked[0]?.[0];
  if (ex) { c.used.add(ex.id); c.usedWeek.set(ex.id, (c.usedWeek.get(ex.id) ?? 0) + 1); }
  return ex;
}

export function blockDose(ex: Exercise, block: Block, p: Profile, timed: Set<string>): Omit<Prescription, 'exerciseId'> {
  const beginner = p.experience === 'beginner';
  const T = timed.has(ex.id) || undefined;
  switch (block) {
    case 'reaction':
      if (ex.pattern === 'balance') return { sets: 2, repsMin: 30, repsMax: 45, restSec: 30, rpe: 5, timed: true };
      if (T) return { sets: 3, repsMin: 20, repsMax: 30, restSec: 45, rpe: 6, timed: true };
      return { sets: 3, repsMin: 2, repsMax: 3, restSec: 75, rpe: 7 };
    case 'power':
      if (ex.pattern === 'speed') return { sets: 2, repsMin: beginner ? 2 : 3, repsMax: beginner ? 3 : 4, restSec: 120, rpe: 7 };
      if (T) return { sets: 3, repsMin: 10, repsMax: 20, restSec: 60, rpe: 7, timed: true };
      if (ex.equipment.includes('medball') || ex.equipment.includes('barbell') || ex.equipment.includes('dumbbells')) return { sets: beginner ? 3 : 4, repsMin: 3, repsMax: 5, restSec: 90, rpe: 7 };
      return { sets: beginner ? 2 : 3, repsMin: ex.impact >= 3 ? 3 : 4, repsMax: ex.impact >= 3 ? 4 : 6, restSec: 90, rpe: 7 };
    case 'mobility':
      return T ? { sets: 2, repsMin: 30, repsMax: 45, restSec: 15, rpe: 4, timed: true } : { sets: 2, repsMin: 6, repsMax: 10, restSec: 20, rpe: 4 };
    case 'conditioning':
      return condDose(ex.id, T);
    default: // sport-specific accessory
      if (T) return { sets: 3, repsMin: 20, repsMax: 40, restSec: 45, rpe: 7, timed: true };
      return { sets: beginner ? 2 : 3, repsMin: 8, repsMax: 12, restSec: 60, rpe: 7 };
  }
}

function condDose(id: string, T?: true): Omit<Prescription, 'exerciseId'> {
  const t = (sets: number, a: number, b: number, rest: number, rpe = 7) => ({ sets, repsMin: a, repsMax: b, restSec: rest, rpe, timed: true as const });
  switch (id) {
    case 'zone2_bike': case 'rower_zone2': case 'brisk_walk': return t(1, 900, 1500, 0, 5);
    case 'zone2_run': return t(1, 1200, 1800, 0, 5);
    case 'tempo_run': return t(1, 900, 1200, 0, 7);
    case 'threshold_bike': return t(3, 360, 480, 180, 7);
    case 'vo2_intervals': return t(4, 240, 240, 180, 8.5);
    case 'cadence_drill': return t(4, 30, 30, 120, 6);
    case 'airbike_sprints': return t(6, 15, 20, 90, 9);
    case 'skierg_intervals': return t(6, 60, 60, 60, 8);
    case 'treadmill_incline_intervals': return t(8, 60, 60, 60, 7);
    case 'shadow_boxing': case 'shadow_kickboxing': case 'heavy_bag_rounds': return t(3, 120, 180, 60, 7);
    case 'repeated_sprints': return { sets: 2, repsMin: 6, repsMax: 6, restSec: 180, rpe: 8 };
    case 'sled_drag_backward': case 'sled_push': return { sets: 4, repsMin: 1, repsMax: 1, restSec: 90, rpe: 7 };
    default: return T ? t(4, 30, 45, 60) : { sets: 3, repsMin: 10, repsMax: 15, restSec: 60, rpe: 7 };
  }
}

/** Builds the extra blocks for one gym day. */
export function performanceBlocks(c: Ctx, dayIndex: number, nDays: number, sportSessionsPerWeek: number): Prescription[] {
  const out: Prescription[] = [];
  const add = (ex: Exercise | undefined, block: Block) => {
    if (!ex) return;
    const why = whyQualities(ex, c.W);
    out.push({ exerciseId: ex.id, ...blockDose(ex, block, c.p, c.timed), block, why: why.length ? why : ex.qualities.slice(0, 1) });
  };
  const wReact = sumW(c.W, REACT_Q), wPower = sumW(c.W, POWER_Q);
  if (wReact >= 0.45) add(pick(c, e => ['reaction', 'agility', 'balance'].includes(e.pattern) || (e.pattern === 'skill' && e.qualities.includes('reaction')), 1 + dayIndex), 'reaction');
  if (wPower >= 0.4) {
    const speedFirst = (c.W.get('acceleration') ?? 0) + (c.W.get('max_speed') ?? 0) > (c.W.get('explosive_power') ?? 0) + (c.W.get('jump') ?? 0);
    const wantSpeed = speedFirst ? dayIndex % 2 === 0 : dayIndex % 3 === 2;
    add(pick(c, e => (wantSpeed ? e.pattern === 'speed' : e.pattern === 'power'), 2 + dayIndex) ?? pick(c, e => e.pattern === 'power' || e.pattern === 'speed', 3 + dayIndex), 'power');
  }
  // Sport-specific accessory: the most relevant remaining non-conditioning exercise.
  add(pick(c, e => !['conditioning', 'speed', 'power', 'reaction', 'mobility', 'agility', 'balance'].includes(e.pattern) && relevance(e, c.W) >= 0.9, 4 + dayIndex), 'sport');
  if (c.p.minutesPerWorkout >= 75) add(pick(c, e => ['core', 'carry', 'skill', 'balance', 'isolation_shoulder', 'lunge'].includes(e.pattern) && relevance(e, c.W) >= 0.8, 5 + dayIndex), 'sport');
  // Conditioning dose depends on the sport's energy system and how much the sport itself already provides.
  const energy = sportEnergy(c.a);
  const modes = new Set(c.a.modes);
  const endurance = modes.has('endurance') || modes.has('hybrid');
  let cond = endurance ? true : energy === 'aerobic' ? dayIndex % 2 === 1 || nDays <= 2 : energy === 'mixed' ? dayIndex % 2 === 0 : energy === 'alactic' ? modes.has('speed_agility') && dayIndex === nDays - 1 : false;
  if (!endurance && sportSessionsPerWeek >= 4 && dayIndex !== nDays - 1) cond = false;
  if (cond) {
    const want: Quality[] = energy === 'aerobic' ? ['aerobic_capacity', 'threshold', 'aerobic_power'] : energy === 'alactic' ? ['repeated_sprint', 'sprint_endurance'] : ['anaerobic_capacity', 'aerobic_power', 'repeated_sprint', 'work_capacity'];
    add(pick(c, e => e.pattern === 'conditioning' && e.qualities.some(q => want.includes(q as Quality)), 6 + dayIndex), 'conditioning');
  }
  if (modes.has('mobility') || sumW(c.W, MOB_Q) >= 0.8) add(pick(c, e => e.pattern === 'mobility', 7 + dayIndex), 'mobility');
  return out;
}

/** Two sport-relevant mobility drills for the dynamic warm-up. */
export function warmupMobility(c: Ctx): string[] {
  return c.pool.filter(e => e.pattern === 'mobility' && fitsSport(e.id, [c.a.primarySport, c.a.secondarySport])).map(e => [e, relevance(e, c.W) + ((c.seed + e.id.length) % 7) / 50] as const)
    .sort((x, y) => y[1] - x[1]).slice(0, 2).map(([e]) => e.id);
}

export function orderBlocks(exs: Prescription[]) {
  const rank = (e: Prescription) => ORDER.indexOf(e.block ?? 'strength');
  const sorted = exs.map((e, i) => [e, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([e]) => e);
  exs.splice(0, exs.length, ...sorted);
}

/** Phase and taper rules applied per week/day. Returns null when the session should be dropped. */
export function periodize(e: Prescription, phase: Phase, flag: DayFlag | undefined, p: Profile, maxRpe: number, impactOf: (id: string) => number): Prescription | null {
  let x: Prescription = { ...e };
  const block = x.block ?? 'strength';
  const scale = (k: number) => { x.sets = Math.max(1, Math.round(x.sets * k)); };
  switch (phase) {
    case 'base':
      if (block === 'strength' && !x.timed) { x.repsMin += 2; x.repsMax += 2; x.rpe = Math.min(x.rpe, 7.5); }
      break;
    case 'strength':
      if (block === 'strength' && !x.timed && x.repsMax <= 10) { x.repsMin = p.experience === 'beginner' ? 6 : 4; x.repsMax = p.experience === 'beginner' ? 8 : 6; x.restSec = Math.max(x.restSec, 150); x.rpe = Math.min(maxRpe, Math.max(x.rpe, 7.5)); }
      break;
    case 'power':
      if (block === 'power') x.sets += 1;
      if (block === 'strength' && !x.timed) { x.sets = Math.max(2, x.sets - 1); if (x.repsMax <= 10) { x.repsMin = 3; x.repsMax = 5; } }
      break;
    case 'specific':
      if (block === 'sport' || block === 'conditioning') x.sets += 1;
      if (block === 'strength') x.sets = Math.max(2, x.sets - 1);
      break;
    case 'maintenance':
      if (block === 'strength') { x.sets = Math.min(x.sets, 2); x.rpe = Math.min(x.rpe, 7.5); }
      if (block === 'conditioning') { scale(0.7); x.rpe = Math.min(x.rpe, 7); }
      break;
    case 'taper':
      scale(0.6); x.rpe = Math.min(x.rpe, 7); x.note = 'note.taper';
      break;
    case 'competition':
      scale(0.5); x.rpe = Math.min(x.rpe, 6.5); x.note = 'note.competition';
      if (block === 'conditioning') return null;
      break;
    case 'recovery':
      scale(0.5); x.rpe = Math.min(x.rpe, 6); x.note = 'note.recovery';
      if (impactOf(x.exerciseId) >= 2 || block === 'power') return null;
      if (block === 'conditioning' && x.rpe > 6) x.rpe = 5;
      break;
    case 'deload':
      scale(0.6); x.rpe = Math.max(5, x.rpe - 1.5); x.note = 'note.deload';
      break;
  }
  if (flag === 'priming') {
    // The generator keeps only the reaction/power blocks and the first main lift on priming days.
    x.sets = Math.min(x.sets, 2); x.rpe = Math.min(x.rpe, 6.5); x.note = 'note.priming';
    if (impactOf(x.exerciseId) >= 3 || block === 'conditioning') return null;
  } else if (flag === 'light') {
    scale(0.6); x.rpe = Math.min(x.rpe, 6.5); x.note = 'note.light';
    if (impactOf(x.exerciseId) >= 2 || block === 'conditioning') return null;
  } else if (flag === 'post') {
    x.rpe = Math.max(5, x.rpe - 1); x.note = 'note.post';
    if (impactOf(x.exerciseId) >= 2) return null;
  }
  x.rpe = Math.min(maxRpe, Math.round(x.rpe * 2) / 2);
  return x;
}
