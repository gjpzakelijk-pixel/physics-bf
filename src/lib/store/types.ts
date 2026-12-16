import type { CoachAction, Proposal } from '../engine/adapt';
import type { Measurement, Program, Profile, Session } from '../engine/types';
import type { TestResult } from '../engine/performance/tests';
import type { Activity, ActivitySettings, DailyMetric, Goal, PlannedRoute, Sample } from '../activity/types';
import { defaultActivitySettings } from '../activity/types';
import { emptyNutrition, type Checkin, type FoodLog, type NutritionDoc, type NutritionState } from '../nutrition/state';
import { emptyRecovery, type RecoveryData, type RecoveryDoc } from '../engine/recovery/state';
import type { RecoveryCheckin, TrainingEvaluation } from '../engine/recovery/model';

export type Plan = 'free' | 'premium';

export interface Photo { id: string; at: string; url: string; path?: string }
export interface Recommendation { id: string; at: string; source: 'rules' | 'live_ai'; prompt?: string; actions: CoachAction[]; reasons: Proposal['reasons']; status: 'proposed' | 'accepted' | 'rejected' }

export interface AppState {
  profile: Profile | null;
  program: Program | null;
  sessions: Session[];
  measurements: Measurement[];
  photos: Photo[];
  recommendations: Recommendation[];
  /** Athletic test results and readiness check-ins (Sports Performance) */
  tests: TestResult[];
  /** Connected-athlete data: recorded/imported activities, daily health metrics, goals, planned routes, settings & consents */
  activities: Activity[];
  dailyMetrics: DailyMetric[];
  goals: Goal[];
  routes: PlannedRoute[];
  activitySettings: ActivitySettings;
  /** Nutrition coach (owner-only) */
  nutrition: NutritionState;
  /** Adaptive training & recovery (owner-only) */
  recovery: RecoveryData;
  plan: Plan;
  /** ids of sessions that were inserted as development seed data (never mixed up with real data) */
  seedSessionIds: string[];
  pendingAdapt: Proposal | null;
  aiUsage: { week: string; count: number };
}

export const emptyState = (): AppState => ({
  profile: null, program: null, sessions: [], measurements: [], photos: [], recommendations: [], tests: [], activities: [], dailyMetrics: [], goals: [], routes: [], activitySettings: defaultActivitySettings(), nutrition: emptyNutrition(), recovery: emptyRecovery(), plan: 'free',
  seedSessionIds: [], pendingAdapt: null, aiUsage: { week: '', count: 0 },
});

/** Persistence boundary. LocalRepository (browser) and SupabaseRepository (server-backed) implement it. */
export interface Repository {
  readonly kind: 'local' | 'supabase';
  load(): Promise<AppState | null>;
  saveProfile(p: AppState['profile']): Promise<void>;
  saveProgram(p: Program, replaceActive: boolean): Promise<void>;
  saveSession(s: Session): Promise<void>;
  deleteSessions(ids: string[]): Promise<void>;
  saveMeasurement(m: Measurement): Promise<void>;
  savePhoto(dataUrl: string): Promise<Photo>;
  saveRecommendation(r: Recommendation): Promise<void>;
  saveTest(r: TestResult): Promise<void>;
  deleteTest(id: string): Promise<void>;
  saveActivity(a: Activity): Promise<void>;
  deleteActivity(id: string): Promise<void>;
  loadActivitySamples(id: string): Promise<Sample[]>;
  saveMetrics(ms: DailyMetric[]): Promise<void>;
  deleteMetrics(filter: { source?: string; types?: string[] }): Promise<void>;
  saveGoal(g: Goal): Promise<void>;
  deleteGoal(id: string): Promise<void>;
  saveRoute(r: PlannedRoute): Promise<void>;
  deleteRoute(id: string): Promise<void>;
  saveActivitySettings(s: ActivitySettings): Promise<void>;
  saveNutrition(d: NutritionDoc): Promise<void>;
  saveFoodLog(l: FoodLog): Promise<void>;
  deleteFoodLog(id: string): Promise<void>;
  saveCheckin(c: Checkin): Promise<void>;
  saveRecovery(d: RecoveryDoc): Promise<void>;
  saveRecoveryCheckin(c: RecoveryCheckin): Promise<void>;
  saveEvaluation(e: TrainingEvaluation): Promise<void>;
  saveMeta(meta: Pick<AppState, 'seedSessionIds' | 'pendingAdapt' | 'aiUsage' | 'plan'>): Promise<void>;
  exportAll(state: AppState): Promise<Blob>;
  /** Replace all stored data with an imported snapshot (used to move data between devices/addresses). */
  replaceAll(state: AppState): Promise<void>;
  deleteAll(): Promise<void>;
}
