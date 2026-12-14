// Sport integration: how other sports shape gym scheduling, volume and exercise emphasis.
import { CATALOG } from './performance/catalog';
import type { Muscle, Pattern, Profile, SportCommitment, SportId, Weekday } from './types';

interface SportProfile {
  emphasis: Muscle[];      // muscles that support performance / resilience in the sport
  patterns: Pattern[];     // movement patterns worth an extra accessory slot
  legLoad: 0 | 1 | 2;      // how much the sport itself fatigues the legs
  upperLoad: 0 | 1 | 2;    // ... and the upper body
}

// Derived from the 50-sport catalog (performance/catalog.ts) — one source of truth.
export const SPORTS: Record<SportId, SportProfile> = {
  ...Object.fromEntries(CATALOG.map(s => [s.id, { emphasis: s.muscles, patterns: s.patterns, legLoad: s.legLoad, upperLoad: s.upperLoad }])),
  other: { emphasis: [], patterns: ['core'], legLoad: 1, upperLoad: 1 },
};
export const SPORT_IDS = Object.keys(SPORTS) as SportId[];
const sportProfile = (id: SportId): SportProfile => SPORTS[id] ?? SPORTS.other;

const LOAD = { light: 1, moderate: 2, hard: 3 } as const;
export const sportsOf = (p: Profile): SportCommitment[] => p.sports ?? [];
export const mainSport = (p: Profile) => sportsOf(p).find(s => s.main) ?? sportsOf(p)[0];

/** Sport load (0 = none) on each weekday. */
export function sportLoadByDay(p: Profile): number[] {
  const load = [0, 0, 0, 0, 0, 0, 0];
  for (const s of sportsOf(p)) for (const d of s.days) load[d] += LOAD[s.intensity];
  return load;
}
export const sportsOnDay = (p: Profile, d: Weekday) => sportsOf(p).filter(s => s.days.includes(d));

/** Weekly sport stress in "hard-session equivalents". */
export function weeklySportStress(p: Profile) {
  return sportsOf(p).reduce((a, s) => a + s.days.length * (s.intensity === 'hard' ? 1 : s.intensity === 'moderate' ? 0.6 : 0.3), 0);
}

/** Muscle emphasis weights: main sport counts fully, other sports half. */
export function sportEmphasis(p: Profile): Map<Muscle, number> {
  const m = new Map<Muscle, number>();
  for (const s of sportsOf(p)) sportProfile(s.sport).emphasis.forEach((mu, i) => m.set(mu, (m.get(mu) ?? 0) + (s.main ? 1 : 0.5) * (1 - i * 0.15)));
  return m;
}
