'use client';
// Central client state. UI talks to this; persistence is delegated to a Repository (local or Supabase).
import type { Checkin, FoodLog, NutritionDoc } from '../nutrition/state';
import type { DayOverride, RecoveryDoc } from '../engine/recovery/state';
import type { RecoveryCheckin, TrainingEvaluation } from '../engine/recovery/model';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { analyzeFeedback, applyActions, type CoachAction, type Proposal } from '../engine/adapt';
import { coachRespond, type CoachReply } from '../engine/coach';
import { generateProgram } from '../engine/generator';
import { computePRs } from '../engine/progression';
import type { Feedback, Note, Preference, Profile, Session, WorkoutDay } from '../engine/types';
import type { TestResult } from '../engine/performance/tests';
import type { Activity, ActivitySettings, DailyMetric, Goal, PlannedRoute } from '../activity/types';
import { isDuplicate } from '../activity/build';
import { timeInZones, zoneModel } from '../activity/hr';
import { dayKey, insights, loadItems, loadTrend, readiness } from '../activity/load';
import { makeT, type Locale, type T } from '../i18n';
import { isoWeek, programStarted, programWeek, todayWeekday } from '../dates';
import { can, FREE_WEEKLY_AI_ADJUSTMENTS } from '../plan';
import { buildSeedHistory } from '../seed';
import type { AppState, Recommendation, Repository } from './types';
import { emptyState } from './types';

export type CoachMode = 'live' | 'simulated';

interface Ctx {
  ready: boolean; state: AppState; t: T; locale: Locale; repoKind: Repository['kind'];
  currentWeek: number; today: WorkoutDay | null; activeSession: Session | null;
  setLocale(l: Locale): void;
  completeOnboarding(p: Profile): Promise<void>;
  updateProfile(p: Profile, regenerate: boolean): Promise<void>;
  regenerate(): Promise<void>;
  setPreference(exId: string, pref: Preference): Promise<void>;
  excludeExercise(exId: string): Promise<void>;
  startSession(day: WorkoutDay): Session;
  saveSession(s: Session): void;
  finishSession(s: Session, fb: Feedback): Promise<{ newPRs: string[] }>;
  discardSession(id: string): Promise<void>;
  applyProposal(p: Proposal, source: Recommendation['source'], prompt?: string): Promise<Note[]>;
  rejectProposal(p: Proposal, source: Recommendation['source'], prompt?: string): Promise<void>;
  dismissAdapt(): void;
  askCoach(text: string): Promise<CoachReply & { mode: CoachMode }>;
  canAdjust(): boolean;
  logWeight(kg: number): Promise<void>;
  addPhoto(dataUrl: string): Promise<void>;
  loadSeed(): Promise<void>;
  clearSeed(): Promise<void>;
  setPlan(p: AppState['plan']): void;
  exportData(): Promise<void>;
  syncError: string | null;
  retrySync(): void;
  loadError: string | null;
  snapshot(): string;
  importSnapshot(text: string): Promise<boolean>;
  deleteData(): Promise<void>;
  addTest(r: { testId: string; value: number; source: TestResult['source']; note?: string; at?: string }): Promise<void>;
  deleteTest(id: string): Promise<void>;
  checkin(c: { sleep: number; fatigue: number; recovery: number; soreness?: number; stress?: number }): Promise<void>;
  saveActivity(a: Activity, opts?: { allowDuplicate?: boolean }): Promise<{ duplicate?: Activity }>;
  deleteActivity(id: string): Promise<void>;
  ensureSamples(id: string): Promise<Activity | undefined>;
  importMetrics(ms: DailyMetric[]): Promise<void>;
  deleteMetrics(f: { source?: string; types?: string[] }): Promise<void>;
  saveGoal(g: Goal): Promise<void>;
  deleteGoal(id: string): Promise<void>;
  saveRoute(r: PlannedRoute): Promise<void>;
  deleteRoute(id: string): Promise<void>;
  setActivitySettings(s: ActivitySettings): Promise<void>;
  /** Nutrition: merge into the stored nutrition record (prefs, memory, plan, water, extras) */
  saveNutrition(patch: Partial<NutritionDoc>): Promise<void>;
  logFood(l: FoodLog): Promise<void>;
  deleteFood(id: string): Promise<void>;
  addWater(date: string, ml: number): Promise<void>;
  saveNutritionCheckin(c: Checkin): Promise<void>;
  /** Recovery: merge into the stored recovery record (overrides with originals, model, prefs) */
  saveRecovery(patch: Partial<RecoveryDoc>): Promise<void>;
  saveRecoveryCheckin(c: RecoveryCheckin): Promise<void>;
  saveEvaluation(e: TrainingEvaluation): Promise<void>;
  /** Accept an adapted day. Swaps change the program (new version, logged); the original stays stored. */
  acceptOverride(o: DayOverride, adapted?: WorkoutDay): Promise<void>;
  /** Back to the original plan for a day (undoes a swap too). */
  restoreOriginal(dayId: string): Promise<void>;
  /** The planned day as originally generated (before any accepted adaptation). */
  plannedToday: WorkoutDay | null;
}

const AppCtx = createContext<Ctx | null>(null);
/** Round-timer sessions (last 28 days) summarised for the coach — measured values only, null when absent. */
function timerSummary(recent: Activity[]): Record<string, number | string | null> {
  const ts = recent.filter(a => a.combat?.planned != null).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const last = ts[ts.length - 1];
  if (!last) return { timer_sessions_28d: 0 };
  const rec = (last.rounds ?? []).filter(r => r.recovery != null).map(r => r.recovery!);
  const inten = (last.rounds ?? []).filter(r => r.intensity != null).map(r => r.intensity!);
  const avg = (x: number[]) => (x.length ? Math.round(x.reduce((a, b) => a + b, 0) / x.length) : null);
  return { timer_sessions_28d: ts.length, last_timer_sport: last.sport, last_timer_type: String(last.combat!.type).slice(0, 40), last_timer_rounds: `${last.combat!.completed ?? 0}/${last.combat!.planned}`,
    last_timer_round_sec: last.combat!.roundSec, last_timer_avg_recovery_bpm: avg(rec), last_timer_avg_intensity_pct: avg(inten), last_timer_rpe: last.rpe ?? null, last_timer_ended_early: last.combat!.endedEarly ? 'yes' : 'no' };
}

export const useApp = () => { const c = useContext(AppCtx); if (!c) throw new Error('useApp outside provider'); return c; };

export function AppProvider({ repo, children, initialLocale = 'en', onSignOut }: { repo: Repository; children: ReactNode; initialLocale?: Locale; onSignOut?: () => void }) {
  const [state, setState] = useState<AppState>(emptyState());
  const [ready, setReady] = useState(false);
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const stateRef = useRef(state); stateRef.current = state;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingSession = useRef<Session | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ── Reliable persistence ─────────────────────────────────────────────
  // Every write goes through one serial queue (no races between e.g. saving a program and a session).
  // A failed write is kept (latest per key) and retried when the app comes back online / to the foreground,
  // and the UI shows a banner, so data is never silently lost.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const failed = useRef(new Map<string, () => Promise<unknown>>());
  const run = useCallback((key: string, job: () => Promise<unknown>) => {
    const p = queue.current.then(job).then(
      () => { failed.current.delete(key); if (!failed.current.size) setSyncError(null); },
      (e: unknown) => { failed.current.set(key, job); setSyncError(e instanceof Error ? e.message : String(e)); console.warn('[physics-bf] save failed', key, e); },
    );
    queue.current = p;
    return p;
  }, []);
  const retrySync = useCallback(() => { const jobs = [...failed.current.entries()]; jobs.forEach(([k, j]) => run(k, j)); }, [run]);
  const NOT_QUEUED = new Set(['load', 'exportAll', 'savePhoto', 'deleteAll', 'replaceAll', 'kind', 'loadActivitySamples']);
  const q = useMemo(() => new Proxy(repo, {
    get(target, prop: string) {
      const v = (target as any)[prop];
      if (typeof v !== 'function') return v;
      if (NOT_QUEUED.has(prop)) return v.bind(target);
      return (...args: any[]) => run(`${prop}:${Array.isArray(args[0]) || prop === 'deleteMetrics' ? Math.random().toString(36).slice(2) : args[0]?.id ?? args[0]?.at ?? (typeof args[0] === 'string' ? args[0] : '')}`, () => v.apply(target, args));
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [repo, run]);
  const flushSession = useCallback(() => {
    clearTimeout(saveTimer.current);
    const s = pendingSession.current; pendingSession.current = null;
    if (s) run(`saveSession:${s.id}`, () => repo.saveSession(s));
  }, [repo, run]);
  // Save immediately when the app is hidden or closed; retry failed saves when it returns or goes online.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'hidden') flushSession(); else if (failed.current.size) retrySync(); };
    const onHide = () => flushSession();
    const onOnline = () => { if (failed.current.size) retrySync(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', onHide); window.addEventListener('online', onOnline);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); window.removeEventListener('online', onOnline); };
  }, [flushSession, retrySync]);

  useEffect(() => {
    repo.load().then(s => {
      if (s) { setState(s); if (s.profile?.locale) setLocaleState(s.profile.locale); }
      else {
        const nav = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('nl') ? 'nl' : initialLocale;
        setLocaleState(nav as Locale);
      }
    }).catch(e => { console.error('[physics-bf] load failed', e); setLoadError(e instanceof Error ? e.message : String(e)); }).finally(() => setReady(true));
  }, [repo, initialLocale]);

  const t = useMemo(() => makeT(locale), [locale]);
  const patch = useCallback((p: Partial<AppState>) => setState(s => ({ ...s, ...p })), []);
  const meta = (s: AppState) => ({ seedSessionIds: s.seedSessionIds, pendingAdapt: s.pendingAdapt, aiUsage: s.aiUsage, plan: s.plan });

  const currentWeek = state.program ? programWeek(state.program) : 1;
  const wd = todayWeekday();
  const plannedToday = state.program && programStarted(state.program) ? state.program.days.find(d => d.week === currentWeek && d.weekday === wd) ?? null : null;
  // An accepted recovery adaptation replaces today's session (same day id, so progress tracking stays correct).
  const ov = plannedToday ? state.recovery.overrides[plannedToday.id] : undefined;
  const today = plannedToday && ov && (ov.status === 'accepted' || ov.status === 'edited') && ov.kind !== 'swap' ? { ...ov.adapted, id: plannedToday.id, weekday: plannedToday.weekday, week: plannedToday.week } : plannedToday;
  const activeSession = state.sessions.find(s => s.status !== 'finished') ?? null;

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    const p = stateRef.current.profile;
    if (p) { const np = { ...p, locale: l }; patch({ profile: np }); q.saveProfile(np); }
  };

  const completeOnboarding = async (p: Profile) => {
    const program = generateProgram(p);
    patch({ profile: p, program });
    await q.saveProfile(p); await q.saveProgram(program, true);
    if (p.weightKg) { const m = { at: new Date().toISOString(), weightKg: p.weightKg }; setState(s => ({ ...s, measurements: [...s.measurements, m] })); await q.saveMeasurement(m); }
  };

  const regenerateWith = async (p: Profile) => {
    const program = generateProgram(p, { seed: Date.now() % 1e9 });
    patch({ program, pendingAdapt: null }); await q.saveProgram(program, true);
  };
  const updateProfile = async (p: Profile, regen: boolean) => {
    patch({ profile: p }); setLocaleState(p.locale); await q.saveProfile(p);
    if (regen) await regenerateWith(p);
  };
  const regenerate = async () => { if (stateRef.current.profile) await regenerateWith(stateRef.current.profile); };

  const setPreference = async (exId: string, pref: Preference) => {
    const p = stateRef.current.profile; if (!p) return;
    const np = { ...p, preferences: { ...p.preferences, [exId]: pref } }; patch({ profile: np }); await q.saveProfile(np);
  };
  const excludeExercise = async (exId: string) => {
    const p = stateRef.current.profile; if (!p) return;
    const np = { ...p, excludedExercises: [...new Set([...p.excludedExercises, exId])] }; patch({ profile: np }); await q.saveProfile(np);
  };

  const startSession = (day: WorkoutDay): Session => {
    const s: Session = { id: crypto.randomUUID(), dayId: day.id, startedAt: new Date().toISOString(), pausedMs: 0, status: 'active', exercises: JSON.parse(JSON.stringify(day.exercises)), skipped: [], sets: [] };
    setState(st => ({ ...st, sessions: [...st.sessions, s] })); q.saveSession(s);
    return s;
  };
  // Autosave: state updates immediately, persistence is debounced.
  const saveSession = (s: Session) => {
    setState(st => ({ ...st, sessions: st.sessions.map(x => (x.id === s.id ? s : x)) }));
    clearTimeout(saveTimer.current);
    pendingSession.current = s;
    saveTimer.current = setTimeout(flushSession, 400);
  };
  const finishSession = async (s: Session, fb: Feedback) => {
    clearTimeout(saveTimer.current); pendingSession.current = null;
    const before = computePRs(stateRef.current.sessions.filter(x => x.status === 'finished'));
    const done: Session = { ...s, status: 'finished', finishedAt: s.finishedAt ?? new Date().toISOString(), feedback: fb };
    const sessions = stateRef.current.sessions.map(x => (x.id === s.id ? done : x));
    const after = computePRs(sessions.filter(x => x.status === 'finished'));
    const newPRs = after.filter(a => { const b = before.find(x => x.exerciseId === a.exerciseId); return !b || a.e1rm > b.e1rm; }).map(a => a.exerciseId);
    const p = stateRef.current.profile!;
    // Adaptive trainer is a premium feature; while payments are off everyone has it.
    const proposal = can(stateRef.current.plan, 'adaptive_coach') ? analyzeFeedback(sessions.filter(x => !stateRef.current.seedSessionIds.includes(x.id)), p) : null;
    const next = { ...stateRef.current, sessions, pendingAdapt: proposal };
    setState(next);
    await q.saveSession(done); await q.saveMeta(meta(next));
    return { newPRs };
  };
  const discardSession = async (id: string) => {
    setState(st => ({ ...st, sessions: st.sessions.filter(s => s.id !== id) })); await q.deleteSessions([id]);
  };

  const canAdjust = () => {
    const st = stateRef.current;
    if (can(st.plan, 'unlimited_adjustments')) return true;
    return st.aiUsage.week !== isoWeek() || st.aiUsage.count < FREE_WEEKLY_AI_ADJUSTMENTS;
  };

  const record = async (p: Proposal, source: Recommendation['source'], status: Recommendation['status'], prompt?: string) => {
    const r: Recommendation = { id: crypto.randomUUID(), at: new Date().toISOString(), source, prompt, actions: p.actions, reasons: p.reasons, status };
    setState(s => ({ ...s, recommendations: [r, ...s.recommendations] })); await q.saveRecommendation(r);
  };

  const applyProposal = async (prop: Proposal, source: Recommendation['source'], prompt?: string) => {
    const st = stateRef.current;
    if (!st.program || !st.profile) return [];
    const { program, profile, changes } = applyActions(st.program, st.profile, prop.actions as CoachAction[], st.sessions, currentWeek, prop.summary);
    const wk = isoWeek();
    const aiUsage = { week: wk, count: (st.aiUsage.week === wk ? st.aiUsage.count : 0) + 1 };
    const next = { ...st, program, profile, aiUsage, pendingAdapt: st.pendingAdapt === prop ? null : st.pendingAdapt };
    setState(next);
    await q.saveProgram(program, true);
    if (JSON.stringify(profile) !== JSON.stringify(st.profile)) await q.saveProfile(profile);
    await q.saveMeta(meta(next));
    await record(prop, source, 'accepted', prompt);
    return changes;
  };
  const rejectProposal = async (prop: Proposal, source: Recommendation['source'], prompt?: string) => { await record(prop, source, 'rejected', prompt); };
  const dismissAdapt = () => { const next = { ...stateRef.current, pendingAdapt: null }; setState(next); q.saveMeta(meta(next)); };

  const askCoach = async (text: string): Promise<CoachReply & { mode: CoachMode }> => {
    const st = stateRef.current;
    const ins = st.profile ? insights(st.activities, st.sessions, st.dailyMetrics, st.goals, st.profile, st.activitySettings) : [];
    const items = st.profile ? loadItems(st.activities, st.sessions, st.profile, st.activitySettings) : [];
    const lt = loadTrend(items); const rd = readiness(st.dailyMetrics, items, (st.profile?.athlete?.competitions ?? []).map(c => c.date));
    const since28 = Date.now() - 28 * 864e5;
    const recent = st.activities.filter(a => new Date(a.startedAt).getTime() > since28);
    const sl = st.dailyMetrics.filter(m => m.type === 'sleep_min').slice(-7);
    const activitySummary = { activities_28d: recent.length, run_km_28d: Math.round(recent.filter(a => a.sport.includes('run')).reduce((x, a) => x + a.distanceM, 0) / 100) / 10,
      ride_km_28d: Math.round(recent.filter(a => /ride|mtb/.test(a.sport)).reduce((x, a) => x + a.distanceM, 0) / 100) / 10, load_acute_7d: lt.acute, load_chronic_weekly: lt.chronic, load_ratio: lt.ratio,
      hard_days_in_row: lt.hardStreak, readiness: rd.score, readiness_advice: rd.advice, sleep_avg_min_7d: sl.length ? Math.round(sl.reduce((x, m) => x + m.value, 0) / sl.length) : null,
      ...timerSummary(recent) };
    const consent = st.activitySettings.consent.aiSummary;
    const ctx = { profile: st.profile!, program: st.program!, sessions: st.sessions.filter(s => s.status === 'finished'), today, currentWeek, todayWeekday: wd, insights: ins, activitySummary };
    // Prefer the server route (live AI when ANTHROPIC_API_KEY is set). Falls back to the local rule engine.
    // Questions about measured data are answered on the device when the user hasn't allowed sharing summaries with the AI.
    if (!consent && /(analyse|analyze|hoe gaat (het|mijn)|vooruitgang|progress|mijn data|my data|gemeten|hartslag|readiness|gereed|herstel ik|belasting|load|hoe sta ik)/i.test(text)) return { ...coachRespond(text, ctx), mode: 'simulated' };
    try {
      if (repo.kind === 'supabase' || (typeof window !== 'undefined' && (window as any).__FORMAI_API__)) {
        const res = await fetch('/api/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: text, locale, context: {
          profile: ctx.profile, program: ctx.program, sessions: ctx.sessions.slice(-12), todayId: today?.id ?? null, currentWeek, todayWeekday: wd,
          ...(consent ? { insights: ins.slice(0, 20), activitySummary } : {}) } }) });
        if (res.ok) return await res.json();
      }
    } catch { /* offline or no API — fall through */ }
    return { ...coachRespond(text, ctx), mode: 'simulated' };
  };

  const logWeight = async (kg: number) => {
    const m = { at: new Date().toISOString(), weightKg: kg };
    const p = stateRef.current.profile ? { ...stateRef.current.profile, weightKg: kg } : null;
    setState(s => ({ ...s, measurements: [...s.measurements, m], profile: p })); await q.saveMeasurement(m); if (p) await q.saveProfile(p);
  };
  const addPhoto = async (dataUrl: string) => { const ph = await repo.savePhoto(dataUrl); setState(s => ({ ...s, photos: [...s.photos, ph] })); };

  const loadSeed = async () => {
    const st = stateRef.current; if (!st.program || !st.profile) return;
    const { sessions, measurements } = buildSeedHistory(st.program, st.profile.weightKg);
    const next = { ...st, sessions: [...sessions, ...st.sessions.filter(s => !s.id.startsWith('seed-'))], measurements: [...measurements, ...st.measurements], seedSessionIds: sessions.map(s => s.id) };
    setState(next);
    for (const s of sessions) await q.saveSession(s);
    for (const m of measurements) await q.saveMeasurement(m);
    await q.saveMeta(meta(next));
  };
  const clearSeed = async () => {
    const st = stateRef.current;
    const next = { ...st, sessions: st.sessions.filter(s => !st.seedSessionIds.includes(s.id)), seedSessionIds: [] };
    setState(next); await q.deleteSessions(st.seedSessionIds); await q.saveMeta(meta(next));
  };
  const setPlan = (plan: AppState['plan']) => { const next = { ...stateRef.current, plan }; setState(next); q.saveMeta(meta(next)); };

  const exportData = async () => {
    const blob = await repo.exportAll(stateRef.current);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `formai-export-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  // Portable snapshot of all user data (incl. photos) for moving between the preview, browsers and devices.
  const snapshot = () => {
    const { pendingAdapt: _p, ...rest } = stateRef.current;
    return JSON.stringify({ app: 'formai', version: 1, exportedAt: new Date().toISOString(), state: rest });
  };
  const importSnapshot = async (text: string) => {
    try {
      const data = JSON.parse(text.trim());
      const s = data?.app === 'formai' ? data.state : null;
      if (!s || !s.profile || !s.program || !Array.isArray(s.program.days) || !Array.isArray(s.sessions)) return false;
      const next: AppState = { ...emptyState(), ...s, pendingAdapt: null };
      await repo.replaceAll(next);
      setState(next);
      if (next.profile?.locale) setLocaleState(next.profile.locale);
      return true;
    } catch { return false; }
  };
  const addTest = async (r: { testId: string; value: number; source: TestResult['source']; note?: string; at?: string }) => {
    const res: TestResult = { id: crypto.randomUUID(), at: r.at ?? new Date().toISOString(), testId: r.testId, value: r.value, source: r.source, note: r.note };
    setState(s => ({ ...s, tests: [...(s.tests ?? []), res] })); await q.saveTest(res);
  };
  const deleteTest = async (id: string) => { setState(s => ({ ...s, tests: (s.tests ?? []).filter(x => x.id !== id) })); await q.deleteTest(id); };
  const checkin = async (c: { sleep: number; fatigue: number; recovery: number; soreness?: number; stress?: number }) => {
    const at = new Date().toISOString();
    const rows: TestResult[] = ([['checkin_sleep', c.sleep], ['checkin_fatigue', c.fatigue], ['checkin_recovery', c.recovery]] as const)
      .map(([testId, value]) => ({ id: crypto.randomUUID(), at, testId, value, source: 'manual' as const }));
    setState(s => ({ ...s, tests: [...(s.tests ?? []), ...rows] }));
    for (const r of rows) await q.saveTest(r);
    // Same check-in as daily metrics (manual), used by the readiness score.
    const day = dayKey(new Date());
    const dm: DailyMetric[] = ([['sleep_quality', c.sleep], ['fatigue', c.fatigue], ['recovery', c.recovery], ['soreness', c.soreness], ['stress', c.stress]] as const)
      .filter(([, v]) => v != null).map(([type, value]) => ({ id: `manual-${day}-${type}`, date: day, type, value: value!, unit: '1-5', source: 'manual', quality: 'manual' }));
    await importMetrics(dm);
    const p = stateRef.current.profile;
    if (p?.athlete) {
      const np = { ...p, athlete: { ...p.athlete, sleep: c.sleep as 1, fatigue: c.fatigue as 1 } };
      patch({ profile: np }); await q.saveProfile(np);
    }
  };
  const saveActivity = async (a: Activity, opts: { allowDuplicate?: boolean } = {}) => {
    const st = stateRef.current;
    const dup = isDuplicate(a, st.activities.filter(x => x.id !== a.id));
    if (dup && !opts.allowDuplicate) return { duplicate: dup };
    let x = a;
    if (a.samples.some(s => s.hr != null) && st.profile) x = { ...a, zoneSec: timeInZones(a.samples, zoneModel(st.activitySettings.hr, st.profile.age)) };
    setState(s => ({ ...s, activities: [x, ...s.activities.filter(y => y.id !== x.id)].sort((p, q2) => q2.startedAt.localeCompare(p.startedAt)) }));
    await q.saveActivity(x);
    return {};
  };
  const deleteActivity = async (id: string) => { setState(s => ({ ...s, activities: s.activities.filter(x => x.id !== id) })); await q.deleteActivity(id); };
  const ensureSamples = async (id: string) => {
    const a = stateRef.current.activities.find(x => x.id === id);
    if (!a || a.samplesLoaded !== false) return a;
    const samples = await repo.loadActivitySamples(id);
    const full = { ...a, samples, samplesLoaded: true };
    setState(s => ({ ...s, activities: s.activities.map(x => (x.id === id ? full : x)) }));
    return full;
  };
  const importMetrics = async (ms: DailyMetric[]) => {
    if (!ms.length) return;
    setState(s => { const m = new Map(s.dailyMetrics.map(x => [x.id, x])); ms.forEach(x => m.set(x.id, x)); return { ...s, dailyMetrics: [...m.values()] }; });
    await q.saveMetrics(ms);
  };
  const deleteMetrics = async (f: { source?: string; types?: string[] }) => {
    setState(s => ({ ...s, dailyMetrics: s.dailyMetrics.filter(m => !((!f.source || m.source === f.source) && (!f.types || f.types.includes(m.type)))) }));
    await q.deleteMetrics(f);
  };
  const upsertList = <K extends 'goals' | 'routes'>(k: K, x: AppState[K][number]) => setState(s => ({ ...s, [k]: [...(s[k] as { id: string }[]).filter(y => y.id !== x.id), x] }));
  const saveGoal = async (g: Goal) => { upsertList('goals', g); await q.saveGoal(g); };
  const deleteGoal = async (id: string) => { setState(s => ({ ...s, goals: s.goals.filter(x => x.id !== id) })); await q.deleteGoal(id); };
  const saveRoute = async (r: PlannedRoute) => { upsertList('routes', r); await q.saveRoute(r); };
  const deleteRoute = async (id: string) => { setState(s => ({ ...s, routes: s.routes.filter(x => x.id !== id) })); await q.deleteRoute(id); };
  const setActivitySettings = async (s2: ActivitySettings) => { setState(s => ({ ...s, activitySettings: s2 })); await q.saveActivitySettings(s2); };
  const nutritionDoc = (n: AppState['nutrition']): NutritionDoc => ({ prefs: n.prefs, memory: n.memory, plan: n.plan, water: n.water, extras: n.extras });
  const saveNutrition = async (p2: Partial<NutritionDoc>) => {
    const next = { ...stateRef.current.nutrition, ...p2 }; stateRef.current = { ...stateRef.current, nutrition: next };
    setState(s => ({ ...s, nutrition: { ...s.nutrition, ...p2 } })); await q.saveNutrition(nutritionDoc(next));
  };
  const logFood = async (l: FoodLog) => { setState(s => ({ ...s, nutrition: { ...s.nutrition, logs: [...s.nutrition.logs.filter(x => x.id !== l.id), l] } })); await q.saveFoodLog(l); };
  const deleteFood = async (id: string) => { setState(s => ({ ...s, nutrition: { ...s.nutrition, logs: s.nutrition.logs.filter(x => x.id !== id) } })); await q.deleteFoodLog(id); };
  const addWater = async (date: string, ml: number) => { const w = stateRef.current.nutrition.water; await saveNutrition({ water: { ...w, [date]: Math.max(0, (w[date] ?? 0) + ml) } }); };
  const saveNutritionCheckin = async (c: Checkin) => { setState(s => ({ ...s, nutrition: { ...s.nutrition, checkins: [...s.nutrition.checkins.filter(x => x.id !== c.id), c] } })); await q.saveCheckin(c); };
  const recoveryDoc = (r: AppState['recovery']): RecoveryDoc => ({ overrides: r.overrides, model: r.model, prefs: r.prefs, sports: r.sports });
  const saveRecovery = async (p2: Partial<RecoveryDoc>) => {
    const next = { ...stateRef.current.recovery, ...p2 }; stateRef.current = { ...stateRef.current, recovery: next };
    setState(s => ({ ...s, recovery: { ...s.recovery, ...p2 } })); await q.saveRecovery(recoveryDoc(next));
  };
  const saveRecoveryCheckin = async (c: RecoveryCheckin) => { setState(s => ({ ...s, recovery: { ...s.recovery, checkins: [...s.recovery.checkins.filter(x => x.id !== c.id), c] } })); stateRef.current = { ...stateRef.current, recovery: { ...stateRef.current.recovery, checkins: [...stateRef.current.recovery.checkins.filter(x => x.id !== c.id), c] } }; await q.saveRecoveryCheckin(c); };
  const saveEvaluation = async (e: TrainingEvaluation) => { setState(s => ({ ...s, recovery: { ...s.recovery, evaluations: [...s.recovery.evaluations.filter(x => x.id !== e.id), e] } })); stateRef.current = { ...stateRef.current, recovery: { ...stateRef.current.recovery, evaluations: [...stateRef.current.recovery.evaluations.filter(x => x.id !== e.id), e] } }; await q.saveEvaluation(e); };
  const swapWeekdays = async (aId: string, bId: string, reason: string) => {
    const st = stateRef.current; if (!st.program) return;
    const prog = structuredClone(st.program); const a = prog.days.find(d => d.id === aId), b = prog.days.find(d => d.id === bId); if (!a || !b) return;
    [a.weekday, b.weekday] = [b.weekday, a.weekday];
    prog.version += 1; prog.adjustments = [...prog.adjustments, { at: new Date().toISOString(), reason: { key: reason }, changes: [{ key: 'rc.adj.swapped', params: { a: a.title, b: b.title } }] }];
    stateRef.current = { ...stateRef.current, program: prog }; setState(s => ({ ...s, program: prog })); await q.saveProgram(prog, true);
  };
  const acceptOverride = async (o: DayOverride, adapted?: WorkoutDay) => {
    const next: DayOverride = { ...o, status: adapted ? 'edited' : 'accepted', adapted: adapted ?? o.adapted };
    if (o.kind === 'swap' && o.swapWith) await swapWeekdays(o.dayId, o.swapWith.dayId, 'rc.adj.swap');
    await saveRecovery({ overrides: { ...stateRef.current.recovery.overrides, [o.dayId]: next } });
  };
  const restoreOriginal = async (dayId: string) => {
    const o = stateRef.current.recovery.overrides[dayId]; if (!o) return;
    if (o.kind === 'swap' && o.swapWith && (o.status === 'accepted' || o.status === 'edited')) await swapWeekdays(o.dayId, o.swapWith.dayId, 'rc.adj.restore');
    await saveRecovery({ overrides: { ...stateRef.current.recovery.overrides, [dayId]: { ...o, status: 'declined' } } });
  };
  const deleteData = async () => { await repo.deleteAll(); setState(emptyState()); onSignOut?.(); };

  const value: Ctx = { ready, state, t, locale, repoKind: repo.kind, currentWeek, today, activeSession, setLocale, completeOnboarding, updateProfile, regenerate,
    setPreference, excludeExercise, startSession, saveSession, finishSession, discardSession, applyProposal, rejectProposal, dismissAdapt, askCoach, canAdjust,
    logWeight, addPhoto, loadSeed, clearSeed, setPlan, exportData, snapshot, importSnapshot, deleteData, syncError, retrySync, loadError, addTest, deleteTest, checkin,
    saveActivity, deleteActivity, ensureSamples, importMetrics, deleteMetrics, saveGoal, deleteGoal, saveRoute, deleteRoute, setActivitySettings,
    saveNutrition, logFood, deleteFood, addWater, saveNutritionCheckin,
    saveRecovery, saveRecoveryCheckin, saveEvaluation, acceptOverride, restoreOriginal, plannedToday };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
