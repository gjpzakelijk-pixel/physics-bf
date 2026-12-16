// Stored recovery data of one user (owner-only).
import type { Note, Weekday, WorkoutDay } from '../types';
import type { AdaptKind } from './adapt';
import { emptyModel, type RecoveryCheckin, type RecoveryModel, type TrainingEvaluation } from './model';
import { emptySports, type SportsData } from '../sport-plan';

/** The proposal for one planned day. The original is always kept, so the user can view or restore it. */
export interface DayOverride {
  dayId: string; date: string; createdAt: string;
  status: 'proposed' | 'accepted' | 'declined' | 'edited';
  kind: AdaptKind; original: WorkoutDay; adapted: WorkoutDay;
  reasons: Note[]; changes: Note[]; warnings: Note[]; mobilityParts: string[];
  swapWith?: { dayId: string; weekday: Weekday };
  score?: number;
}
export interface RecoveryData {
  checkins: RecoveryCheckin[]; evaluations: TrainingEvaluation[];
  overrides: Record<string, DayOverride>; model: RecoveryModel;
  prefs: { dailyCheckin: boolean; autoPropose: boolean };
  /** "Mijn sporten": plans, check-in log and notification prefs */
  sports: SportsData;
}
export const emptyRecovery = (): RecoveryData => ({ checkins: [], evaluations: [], overrides: {}, model: emptyModel(), prefs: { dailyCheckin: true, autoPropose: true }, sports: emptySports() });
export type RecoveryDoc = Pick<RecoveryData, 'overrides' | 'model' | 'prefs' | 'sports'>;
