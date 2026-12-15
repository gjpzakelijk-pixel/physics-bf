// Stored nutrition data of one user (owner-only). Logged food is a snapshot, so later changes to the food table or
// plan never change what was eaten in the past.
import type { NutritionMemory, NutritionPlan } from './index';
import { emptyMemory } from './index';
import type { NutritionPrefs, Slot } from './index';

export type LogSource = 'plan' | 'search' | 'barcode' | 'photo' | 'voice' | 'manual' | 'recent' | 'favourite';
export interface FoodLog {
  id: string; date: string; at: string; slot: Slot; name: string; source: LogSource;
  kcal: number; p: number; c: number; f: number; fiber?: number; grams?: number;
  planMealId?: string; foodId?: string; barcode?: string; brand?: string;
  /** values are an estimate (photo / voice / unknown portion) rather than from a label or the food table */
  estimated?: boolean;
}
export interface FavFood { id: string; name: string; per100: { kcal: number; p: number; c: number; f: number; fiber?: number }; grams: number; barcode?: string; brand?: string }
export interface Checkin {
  id: string; week: string; at: string; weightKg?: number;
  energy: number; hunger: number; sleep: number; training: number; adherence: number; digestion?: number; note?: string;
  /** what the coach proposed and whether the user accepted it */
  proposal?: { kcalDelta: number; reason: string; accepted?: boolean };
}
export interface BoxingNutrition { enabled: boolean; weightClassKg?: number; fightDate?: string; phase: 'off' | 'camp' | 'fight_week' | 'fight_day' | 'recovery' }
export interface NutritionExtras { favourites: FavFood[]; recent: FavFood[]; boxing: BoxingNutrition; reminders: { water: boolean; meals: boolean; checkin: boolean } }
export interface NutritionState {
  prefs: NutritionPrefs | null; memory: NutritionMemory; plan: NutritionPlan | null;
  /** ml per date */
  water: Record<string, number>; logs: FoodLog[]; checkins: Checkin[]; extras: NutritionExtras;
}
export const emptyExtras = (): NutritionExtras => ({ favourites: [], recent: [], boxing: { enabled: false, phase: 'off' }, reminders: { water: false, meals: false, checkin: true } });
export const emptyNutrition = (): NutritionState => ({ prefs: null, memory: emptyMemory(), plan: null, water: {}, logs: [], checkins: [], extras: emptyExtras() });
/** the single-row part (stored as one record per user) */
export type NutritionDoc = Pick<NutritionState, 'prefs' | 'memory' | 'plan' | 'water' | 'extras'>;
