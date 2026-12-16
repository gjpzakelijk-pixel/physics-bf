// Warm-up, mobility, stretching, cool-down & recovery library — types.
import type { PoseKey, Restriction } from '../types';

export type MobCat = 'warmup' | 'dynamic' | 'static' | 'mobility' | 'cooldown' | 'recovery' | 'foam' | 'activation' | 'flexibility' | 'balance' | 'core';
export type BodyPart = 'neck' | 'shoulders' | 'chest' | 'arms' | 'wrists' | 'upper_back' | 'lower_back' | 'core' | 'hips' | 'groin' | 'glutes' | 'quads' | 'hamstrings' | 'knees' | 'calves' | 'ankles' | 'full_body';
export type MobEquip = 'none' | 'mat' | 'band' | 'foam_roller' | 'jump_rope' | 'wall' | 'bench' | 'stick' | 'ball' | 'step' | 'bar' | 'bike';
export type MobGoal = 'warm' | 'activate' | 'mobility' | 'flexibility' | 'recovery' | 'balance' | 'breathing' | 'power';
export type When = 'pre' | 'post' | 'both';
/** Training types the generator understands. */
export type TrainType = 'boxing' | 'sparring' | 'strength' | 'running' | 'hiit' | 'upper' | 'lower' | 'full' | 'explosive' | 'endurance' | 'recovery' | 'mobility';
export type RoutinePhase = 'warmup' | 'cooldown' | 'mobility';

export interface MobExercise {
  id: string;
  name: { en: string; nl: string };
  cats: MobCat[];
  parts: BodyPart[];
  /** muscle keys, translated via `mm.<key>` */
  muscles: string[];
  goals: MobGoal[];
  equipment: MobEquip[];          // all required ('none' = nothing)
  difficulty: 1 | 2 | 3;
  /** heart-rate / impact intensity, used for warm-up ramping: 1 easy … 3 high (jumps, sprints) */
  intensity: 1 | 2 | 3;
  when: When;
  /** default dose: seconds (hold / interval) or reps */
  sec?: number;
  reps?: number;
  sets: number;
  /** one side at a time → the player switches left/right automatically */
  sides: boolean;
  pose: Exclude<PoseKey, 'none'>;
  contraindications: Restriction[];
  /** training types this is especially good for (generator scoring) */
  tags: TrainType[];
  steps: { en: string[]; nl: string[] };
  mistakes: { en: string[]; nl: string[] };
  /** shared safety keys (`sf.<key>`) + optional exercise-specific notes */
  safety: string[];
  safetyExtra?: { en: string; nl: string };
  purpose: { en: string; nl: string };
  /** user-created exercise */
  custom?: boolean;
}

export interface RoutineItem { uid: string; exId: string; sec?: number; reps?: number; sets: number; restSec: number; skip?: boolean }
export interface Routine {
  id: string; name: string; phase: RoutinePhase; items: RoutineItem[];
  builtIn?: boolean; type?: TrainType; createdAt?: string; lastUsed?: string;
  /** i18n key for a built-in description */
  desc?: string;
}

export interface MobilityData {
  favorites: string[];
  routines: Routine[];                 // user-saved routines
  custom: MobExercise[];               // user-created exercises
  days: Record<string, { warmup?: Routine; cooldown?: Routine }>; // per workout day overrides
  prefs: { restSec: number; prepSec: number; voice: boolean; sounds: boolean; repSec: number };
  recent: string[];                    // routine ids most recently used
}
export const emptyMobility = (): MobilityData => ({ favorites: [], routines: [], custom: [], days: {}, prefs: { restSec: 10, prepSec: 10, voice: true, sounds: true, repSec: 3 }, recent: [] });
