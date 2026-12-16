'use client';
import { sportName } from '@/lib/engine/sport-plan';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { adaptDay, addDaysIso, coreHistory, estimatedScore, insights, learn, loadEvents, occurrences, pendingCheckins, planWeek, recommendCore, recoveryScore, regionStatus, sportEvents, type AdaptResult, type DayOverride, type RecoveryCheckin, type SportsData, type TrainingEvaluation } from '@/lib/engine/recovery';
import { getExercise } from '@/lib/engine/exercises';
import type { Note, WorkoutDay } from '@/lib/engine/types';
import { todayWeekday } from '@/lib/dates';
import { useApp } from '@/lib/store/app-store';

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// ── open sheets from anywhere (home, training, workout) ──
export type RecOpen = { kind: 'checkin'; then?: () => void } | { kind: 'dashboard' } | { kind: 'proposal'; then?: () => void } | { kind: 'core' } | { kind: 'core_ex'; id: string } | { kind: 'sports' } | { kind: 'sport_checkin'; key: string } | null;
let cur: RecOpen = null; const subs = new Set<() => void>();
export const recBus = { open: (o: RecOpen) => { cur = o; subs.forEach(f => f()); }, close: () => { cur = null; subs.forEach(f => f()); }, get: () => cur };
export const useRecBus = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => cur, () => null);

/** Renders an engine note in the user's language (regions, exercises, days and areas are translated too). */
export function useRcText() {
  const { t, locale } = useApp();
  return (n: Note) => {
    let s = t(n.key);
    for (const [k, v] of Object.entries(n.params ?? {})) {
      const val = String(v);
      const out = k === 'ex' || k === 'ex2' ? val.split(',').map(id => getExercise(id)?.name[locale] ?? id).join(', ')
        : k === 'region' || k === 'regions' || k === 'focus' ? val.split(',').filter(Boolean).map(r => t(`rc.r.${r}`).toLowerCase()).join(', ')
        : k === 'area' ? t(val) : k === 'title' || k === 'a' || k === 'b' ? t(val) : k === 'wd' ? t(`wd.${val}`).toLowerCase() : k === 'sport' ? sportName(val, locale).toLowerCase() : val;
      s = s.split(`{${k}}`).join(out);
    }
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
}

export function useRecovery() {
  const app = useApp();
  const { state, currentWeek, plannedToday } = app;
  const rec = state.recovery;
  const today = localDay();
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick(x => x + 1), 60000); const v = () => document.visibilityState === 'visible' && setTick(x => x + 1); document.addEventListener('visibilitychange', v); return () => { clearInterval(id); document.removeEventListener('visibilitychange', v); }; }, []);
  const now = useMemo(() => new Date(), [rec.checkins.length, rec.evaluations.length, state.sessions.length, rec.sports, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const sports = rec.sports;
  const sportByActivity = useMemo(() => { const m: Record<string, string> = {}; Object.entries(sports.log).forEach(([k, v]) => { const pl = sports.plans.find(p => p.id === k.split(':')[0]); if (v.activityId && pl) m[v.activityId] = pl.sport; }); return m; }, [sports]);
  const events = useMemo(() => [...loadEvents(state.sessions, state.activities, rec.evaluations, sportByActivity), ...sportEvents(sports, now)].sort((a, b) => a.at.localeCompare(b.at)), [state.sessions, state.activities, rec.evaluations, sportByActivity, sports, now]);
  const occ = useMemo(() => occurrences(sports.plans, addDaysIso(today, -7), addDaysIso(today, 14)), [sports.plans, today]);
  const sportCtx = (date: string) => ({ sportToday: occ.filter(o => o.date === date && !(sports.log[o.key]?.status === 'cancelled')).map(o => ({ sport: o.sport, type: o.type, minutes: o.minutes })), sportTomorrow: occ.filter(o => o.date === addDaysIso(date, 1)).map(o => ({ sport: o.sport, type: o.type, minutes: o.minutes })) });
  const pending = useMemo(() => pendingCheckins(sports, now), [sports, now]);
  const checkin = useMemo(() => rec.checkins.filter(c => c.date === today).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null, [rec.checkins, today]);
  const status = useMemo(() => regionStatus(events, rec.checkins, rec.evaluations, now, today, rec.model), [events, rec.checkins, rec.evaluations, now, today, rec.model]);
  const score = useMemo(() => (checkin ? recoveryScore(checkin, events, now) : null), [checkin, events, now]);
  /** without a check-in: estimate from training data only (shown with a clear note) */
  const estimate = useMemo(() => (checkin ? null : estimatedScore(status, events, now)), [checkin, status, events, now]);
  const doneToday = !!plannedToday && state.sessions.some(s => s.status === 'finished' && s.dayId === plannedToday.id);
  const override: DayOverride | null = useMemo(() => {
    if (!plannedToday) return null;
    return rec.overrides[plannedToday.id] ?? Object.values(rec.overrides).find(o => o.swapWith?.dayId === plannedToday.id && o.date === today && o.status !== 'declined') ?? null;
  }, [rec.overrides, plannedToday, today]);
  const proposal: AdaptResult | null = useMemo(() => {
    if (!plannedToday || !state.profile || !state.program || doneToday) return null;
    return adaptDay({ day: plannedToday, profile: state.profile, program: state.program, sessions: state.sessions, status, band: score?.band ?? (status.headImpact ? 'rest' : null), currentWeek, todayWeekday: todayWeekday(), ...sportCtx(today) });
  }, [plannedToday, state.profile, state.program, state.sessions, status, score, currentWeek, doneToday, occ]); // eslint-disable-line react-hooks/exhaustive-deps
  /** remaining days of this week (today included) with the full sport agenda */
  const week = useMemo(() => (state.profile && state.program ? planWeek({ program: state.program, profile: state.profile, sessions: state.sessions, events, checkins: rec.checkins, evals: rec.evaluations, model: rec.model, sports, currentWeek, now, today, todayWeekday: todayWeekday(), band: score?.band ?? null }) : []), [state.profile, state.program, state.sessions, events, rec.checkins, rec.evaluations, rec.model, sports, currentWeek, now, today, score]);
  const history = useMemo(() => coreHistory(state.activities, iso => localDay(new Date(iso))), [state.activities]);
  const core = useMemo(() => state.profile ? recommendCore({ band: score?.band ?? null, status, history, today, profile: state.profile, trainingToday: !!plannedToday && !doneToday }) : null, [score, status, history, today, state.profile, plannedToday, doneToday]);
  const ins = useMemo(() => insights(rec.model, rec.checkins, rec.evaluations, events), [rec.model, rec.checkins, rec.evaluations, events]);

  /** Saves a check-in, updates what the app learned and stores a fresh proposal for today (status 'proposed'). */
  const saveCheckin = async (c: RecoveryCheckin) => {
    const sc = recoveryScore(c, events, new Date(c.at));
    const ck = { ...c, score: sc.score };
    await app.saveRecoveryCheckin(ck);
    const model = learn(rec.model, ck, events);
    const st = regionStatus(events, [...rec.checkins, ck], rec.evaluations, new Date(c.at), today, model);
    const patch: Parameters<typeof app.saveRecovery>[0] = { model };
    if (plannedToday && state.profile && state.program && !doneToday) {
      const prev = rec.overrides[plannedToday.id];
      if (!prev || prev.status === 'proposed') {
        const r = adaptDay({ day: plannedToday, profile: state.profile, program: state.program, sessions: state.sessions, status: st, band: sc.band, currentWeek, todayWeekday: todayWeekday(), ...sportCtx(today) });
        patch.overrides = { ...rec.overrides, [plannedToday.id]: toOverride(r, plannedToday, today, sc.score) };
      }
    }
    await app.saveRecovery(patch);
    return sc;
  };
  const saveEvaluation = (e: TrainingEvaluation) => app.saveEvaluation(e);
  const saveSports = (d: SportsData) => app.saveRecovery({ sports: d });
  return { ...app, rec, today, now, events, checkin, status, score, estimate, proposal, override, core, history, insights: ins, saveCheckin, saveEvaluation, doneToday, sports, occ, pending, week, saveSports };
}
export function toOverride(r: AdaptResult, day: WorkoutDay, date: string, score?: number): DayOverride {
  return { dayId: day.id, date, createdAt: new Date().toISOString(), status: 'proposed', kind: r.kind, original: r.original, adapted: r.adapted, reasons: r.reasons, changes: r.changes, warnings: r.warnings, mobilityParts: r.mobilityParts, swapWith: r.swapWith, score };
}
