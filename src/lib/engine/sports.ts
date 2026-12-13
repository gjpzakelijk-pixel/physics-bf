// Sport integration: how other sports shape gym scheduling, volume and exercise emphasis.
import type { Muscle, Pattern, Profile, SportCommitment, SportId, Weekday } from './types';

interface SportProfile {
  emphasis: Muscle[];      // muscles that support performance / resilience in the sport
  patterns: Pattern[];     // movement patterns worth an extra accessory slot
  legLoad: 0 | 1 | 2;      // how much the sport itself fatigues the legs
  upperLoad: 0 | 1 | 2;    // ... and the upper body
}

export const SPORTS: Record<SportId, SportProfile> = {
  boxing:     { emphasis: ['back', 'abs', 'shoulders', 'glutes'], patterns: ['core', 'horizontal_pull'], legLoad: 1, upperLoad: 2 },
  kickboxing: { emphasis: ['abs', 'glutes', 'back', 'hamstrings'], patterns: ['core', 'lunge'], legLoad: 2, upperLoad: 2 },
  mma:        { emphasis: ['back', 'abs', 'glutes', 'forearms'], patterns: ['horizontal_pull', 'core', 'carry'], legLoad: 2, upperLoad: 2 },
  football:   { emphasis: ['hamstrings', 'glutes', 'abs', 'calves'], patterns: ['hinge', 'lunge'], legLoad: 2, upperLoad: 0 },
  running:    { emphasis: ['glutes', 'hamstrings', 'calves', 'abs'], patterns: ['lunge', 'calf'], legLoad: 2, upperLoad: 0 },
  cycling:    { emphasis: ['back', 'abs', 'glutes', 'chest'], patterns: ['horizontal_pull', 'core'], legLoad: 2, upperLoad: 0 },
  swimming:   { emphasis: ['back', 'abs', 'glutes', 'shoulders'], patterns: ['horizontal_pull', 'core'], legLoad: 0, upperLoad: 2 },
  tennis:     { emphasis: ['abs', 'shoulders', 'glutes', 'back'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1 },
  padel:      { emphasis: ['abs', 'shoulders', 'glutes', 'back'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1 },
  basketball: { emphasis: ['quads', 'glutes', 'calves', 'abs'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 0 },
  hockey:     { emphasis: ['glutes', 'quads', 'abs', 'hamstrings'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 1 },
  other:      { emphasis: [], patterns: ['core'], legLoad: 1, upperLoad: 1 },
};
export const SPORT_IDS = Object.keys(SPORTS) as SportId[];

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
  for (const s of sportsOf(p)) SPORTS[s.sport].emphasis.forEach((mu, i) => m.set(mu, (m.get(mu) ?? 0) + (s.main ? 1 : 0.5) * (1 - i * 0.15)));
  return m;
}
