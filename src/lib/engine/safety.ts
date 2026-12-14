// Deterministic safety rules. These run on EVERY candidate exercise, whether it came from the
// rule-based generator, a replacement request or a live-AI proposal. AI output can never bypass them.
import { EXERCISES, getExercise } from './exercises';
import type { Equipment, Exercise, Profile } from './types';

/** Equipment the user effectively has. Bodyweight is always available; a bench is assumed in gyms. */
export function availableEquipment(p: Pick<Profile, 'equipment' | 'location'>): Set<Equipment> {
  const s = new Set<Equipment>(p.equipment);
  s.add('bodyweight');
  if (p.location === 'commercial_gym') {
    (['dumbbells', 'barbell', 'cables', 'machines', 'pullup_bar', 'bench', 'kettlebells', 'bands', 'medball', 'plyo_box', 'trap_bar', 'treadmill', 'bike', 'rower'] as Equipment[]).forEach(e => s.add(e));
  }
  if (p.location === 'home_gym' && (s.has('dumbbells') || s.has('barbell'))) s.add('bench');
  return s;
}

export type BlockReason = 'unknown_exercise' | 'restriction' | 'excluded' | 'never' | 'equipment';

export function checkExercise(ex: Exercise | undefined, p: Profile): { ok: true } | { ok: false; reason: BlockReason } {
  if (!ex) return { ok: false, reason: 'unknown_exercise' };
  if (ex.contraindications.some(c => p.restrictions.includes(c))) return { ok: false, reason: 'restriction' };
  if (p.excludedExercises.includes(ex.id)) return { ok: false, reason: 'excluded' };
  if (p.preferences[ex.id] === 'never') return { ok: false, reason: 'never' };
  const eq = availableEquipment(p);
  if (!ex.equipment.every(e => eq.has(e))) return { ok: false, reason: 'equipment' };
  return { ok: true };
}

export const isAllowed = (id: string, p: Profile) => checkExercise(getExercise(id), p).ok;
export const allowedExercises = (p: Profile) => EXERCISES.filter(e => checkExercise(e, p).ok);

/** Hard upper bounds that protect beginners and limited-recovery users. */
export function volumeCaps(p: Profile) {
  const base = p.experience === 'beginner' ? 12 : p.experience === 'intermediate' ? 18 : 22;
  return { weeklySetsPerMuscle: base, maxSetsPerExercise: p.experience === 'beginner' ? 3 : 5, maxRpe: p.experience === 'beginner' ? 8 : 9 };
}

/** Phrases that indicate pain / possible injury. Used by workout mode and the coach. */
const PAIN = /\b(pain|hurt|hurts|injur|sharp|numb|tingl|swollen|pijn|doet zeer|blessure|geblesseerd|stekend|tintel|gevoelloos|gezwollen|chest pain|dizzy|duizelig|flauw)\w*/i;
export const mentionsPain = (text: string) => PAIN.test(text);
const RED_FLAG = /\b(chest pain|pijn op de borst|faint|flauwvallen|can'?t breathe|kan niet ademen|kortademig|short of breath)\b/i;
export const isRedFlag = (text: string) => RED_FLAG.test(text);
