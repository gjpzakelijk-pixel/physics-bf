// Smart exercise replacement: same movement pattern & muscles, filtered by hard safety rules.
import { EXERCISES, getExercise } from './exercises';
import { checkExercise } from './safety';
import type { Equipment, Exercise, Profile, ReplaceReason } from './types';

export interface Alternative { exercise: Exercise; score: number; why: string[] } // why = i18n keys

export function findAlternatives(id: string, p: Profile, reason: ReplaceReason = 'variation', exclude: string[] = [], limit = 4): Alternative[] {
  const orig = getExercise(id);
  if (!orig) return [];
  const origGear: Equipment[] = orig.equipment.filter(e => e !== 'bodyweight' && e !== 'bench');
  const out: Alternative[] = [];
  for (const ex of EXERCISES) {
    if (ex.id === id || exclude.includes(ex.id)) continue;
    if (!checkExercise(ex, p).ok) continue;
    const why: string[] = [];
    let s = 0;
    const primOverlap = ex.primary.filter(m => orig.primary.includes(m)).length;
    if (ex.pattern === orig.pattern) { s += 5; why.push('alt.same_pattern'); }
    if (primOverlap) { s += primOverlap * 3; why.push('alt.same_muscles'); }
    s += ex.secondary.filter(m => orig.secondary.includes(m)).length * 0.5;
    if (s < 3) continue; // not a meaningful substitute
    const pref = p.preferences[ex.id];
    if (pref === 'favorite') { s += 3; why.push('alt.favorite'); } else if (pref === 'enjoy') s += 1.5; else if (pref === 'dislike') s -= 6;
    switch (reason) {
      case 'too_hard': s += ex.difficulty < orig.difficulty ? 3 : ex.difficulty > orig.difficulty ? -5 : 0; if (ex.difficulty < orig.difficulty) why.push('alt.easier'); break;
      case 'too_easy': s += ex.difficulty > orig.difficulty ? 3 : ex.difficulty < orig.difficulty ? -4 : 0; if (ex.difficulty > orig.difficulty) why.push('alt.harder'); break;
      case 'equipment': if (ex.equipment.some(e => origGear.includes(e))) continue; why.push('alt.other_gear'); break;
      case 'discomfort':
        // Prefer supported / lower-skill variants and a different loading tool. Never the same tool+pattern.
        if (ex.pattern === orig.pattern && ex.equipment.join() === orig.equipment.join()) continue;
        s += ex.difficulty < orig.difficulty ? 2 : 0; s += ex.equipment.includes('machines') || ex.equipment.includes('cables') ? 1 : 0;
        why.push('alt.gentler'); break;
      case 'variation': s += ex.equipment.join() !== orig.equipment.join() ? 1 : 0; why.push('alt.variety'); break;
      case 'dislike': break;
    }
    out.push({ exercise: ex, score: s, why });
  }
  return out.sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id)).slice(0, limit);
}

/** Preference changes implied by a replacement reason. Discomfort never auto-excludes: the UI asks. */
export function preferenceUpdate(reason: ReplaceReason, remember: boolean): 'dislike' | 'never' | null {
  if (!remember) return null;
  if (reason === 'dislike') return 'dislike';
  return null;
}
