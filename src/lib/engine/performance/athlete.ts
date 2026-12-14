// Athlete profile + the maths that turns "sport, position, goals, modes" into a weighted list of qualities,
// and scores how relevant each exercise is. Pure, deterministic, unit-tested.
import type { Exercise, Profile, Weekday } from '../types';
import { fitsSport, sportDef, type Energy } from './catalog';
import { GOAL_QUALITIES, MODE_QUALITIES, type Mode, type Quality } from './qualities';

export type AthleteLevel = 'recreational' | 'amateur' | 'competitive' | 'professional';
export interface Competition { id: string; date: string; name: string; priority: 'A' | 'B' | 'C' }
export const PROGRAM_LENGTHS = [4, 6, 8, 12, 16, 24, 52] as const;

export interface AthleteProfile {
  enabled: boolean;
  primarySport: string;
  secondarySport?: string;
  /** role group id -> option id (e.g. position: 'goalkeeper', discipline: 'butterfly') */
  roles: Record<string, string>;
  level: AthleteLevel;
  yearsExperience: number;
  /** weekly match / fight days (e.g. Saturday league games) */
  matchDays: Weekday[];
  competitions: Competition[];
  /** improvement goals, most important first (ids from GOAL_QUALITIES) */
  goals: string[];
  modes: Mode[];
  /** self-reported, 1 = very poor/low … 5 = very good/high */
  sleep: 1 | 2 | 3 | 4 | 5;
  fatigue: 1 | 2 | 3 | 4 | 5;
  load: 1 | 2 | 3 | 4 | 5;
  programWeeks: number;
  /** combat sports: rounds × minutes used by drills and conditioning */
  rounds?: { n: number; min: number };
}

export const athleteOf = (p: Profile): AthleteProfile | null => (p.athlete && p.athlete.enabled && sportDef(p.athlete.primarySport) ? p.athlete : null);

export function defaultAthlete(sport = 'boxing'): AthleteProfile {
  return { enabled: true, primarySport: sport, roles: {}, level: 'amateur', yearsExperience: 1, matchDays: [], competitions: [],
    goals: [], modes: ['all_round'], sleep: 3, fatigue: 3, load: 3, programWeeks: 8, rounds: sportDef(sport)?.rounds };
}

/** Weighted target qualities (0..1). Sport counts most; position/discipline, goals and modes shift the balance. */
export function targetQualities(a: AthleteProfile): Map<Quality, number> {
  const w = new Map<Quality, number>();
  const add = (q: Quality, v: number) => w.set(q, (w.get(q) ?? 0) + v);
  const sp = sportDef(a.primarySport);
  if (sp) {
    for (const [q, v] of Object.entries(sp.q)) add(q as Quality, v!);
    for (const g of sp.roles ?? []) {
      const opt = g.options.find(o => o.id === a.roles[g.id]);
      for (const [q, v] of Object.entries(opt?.q ?? {})) add(q as Quality, v! * 1.2);
    }
  }
  const sec = a.secondarySport ? sportDef(a.secondarySport) : undefined;
  if (sec) for (const [q, v] of Object.entries(sec.q)) add(q as Quality, v! * 0.5);
  a.goals.forEach((g, i) => { const k = Math.max(1, 3 - i * 0.5); for (const q of GOAL_QUALITIES[g] ?? []) add(q, k); });
  for (const m of a.modes) for (const [q, v] of Object.entries(MODE_QUALITIES[m] ?? {})) add(q as Quality, v!);
  const max = Math.max(1, ...w.values());
  for (const [q, v] of w) w.set(q, v / max);
  return w;
}

export function sportEnergy(a: AthleteProfile): Energy {
  const sp = sportDef(a.primarySport);
  for (const g of sp?.roles ?? []) { const o = g.options.find(x => x.id === a.roles[g.id]); if (o?.energy) return o.energy; }
  return sp?.energy ?? 'mixed';
}

/** How well an exercise serves the athlete's targets (0 = unrelated). */
export function relevance(ex: Exercise, W: Map<Quality, number>): number {
  let s = 0;
  ex.qualities.forEach((q, i) => (s += (W.get(q as Quality) ?? 0) * (i === 0 ? 1 : 0.8)));
  ex.qualities2.forEach(q => (s += (W.get(q as Quality) ?? 0) * 0.4));
  return s;
}

/** The (max 2) target qualities an exercise trains, best first — used to explain "why this exercise". */
export function whyQualities(ex: Exercise, W: Map<Quality, number>): Quality[] {
  return [...ex.qualities, ...ex.qualities2].map(q => q as Quality).filter((q, i, a) => a.indexOf(q) === i && (W.get(q) ?? 0) >= 0.25)
    .sort((x, y) => (W.get(y) ?? 0) - (W.get(x) ?? 0)).slice(0, 2);
}

/** Exercises relevant to a sport, independent of the user's equipment: they train a key quality of the sport,
 *  or they are a key movement pattern of the sport for the muscles the sport relies on. Sport-only drills of other sports are excluded. */
export function sportExercises(sportId: string, pool: Exercise[], min = 0.6): Exercise[] {
  const sp = sportDef(sportId);
  const W = targetQualities({ ...defaultAthlete(sportId), modes: [] });
  const keyPattern = (e: Exercise) => !!sp && sp.patterns.includes(e.pattern) && e.primary.some(m => sp.muscles.includes(m));
  return pool.filter(e => fitsSport(e.id, [sportId]))
    .map(e => [e, relevance(e, W) + (keyPattern(e) ? 0.5 : 0)] as const)
    .filter(([e, r]) => r >= min || keyPattern(e)).sort((a, b) => b[1] - a[1]).map(([e]) => e);
}

/** Readiness from self-reported sleep/fatigue/load (1..5). < 0 means: back off. */
export function readiness(a: AthleteProfile): number {
  return (a.sleep - 3) * 0.5 - (a.fatigue - 3) * 0.5 - (a.load - 3) * 0.4;
}
