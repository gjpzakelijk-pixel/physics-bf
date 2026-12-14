// Training load across all sports (sRPE, HR-TRIMP), acute/chronic trends, readiness (0–100) and coaching insights.
// Load is supportive information only — never presented as an injury predictor.
import type { Profile, Session } from '../engine/types';
import { getExercise } from '../engine/exercises';
import { computePRs } from '../engine/progression';
import type { Note } from '../engine/types';
import { edwardsTrimp, timeInZones, zoneModel } from './hr';
import type { Activity, ActivitySettings, DailyMetric, Goal } from './types';
import { isCombat, isRide, isRun } from './types';

const DAY = 864e5;
export const dayKey = (d: Date | string) => { const x = typeof d === 'string' ? new Date(d) : d; return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export interface LoadItem { date: string; load: number; method: 'hr' | 'srpe' | 'estimated'; kind: 'gym' | 'activity'; sport: string; legs: number; upper: number; minutes: number; hard: boolean }

const SPORT_INTENSITY: Record<string, number> = { run: 6, trail_run: 6, walk: 2.5, hike: 3.5, ride: 5, mtb: 6, indoor_ride: 5, outdoor_intervals: 8, swim_pool: 5, swim_open: 5, boxing: 7, kickboxing: 7, mma: 7, gym: 6, row: 6, other: 4 };
const LEGS: Record<string, number> = { run: 1, trail_run: 1, walk: 0.3, hike: 0.6, ride: 0.9, mtb: 0.9, indoor_ride: 0.9, outdoor_intervals: 1, swim_pool: 0.2, swim_open: 0.2, boxing: 0.5, kickboxing: 0.8, mma: 0.7, row: 0.6, gym: 0.5, other: 0.4 };

export function activityLoad(a: Activity, p: Profile, s: ActivitySettings): LoadItem {
  const minutes = a.movingSec / 60 || a.durationSec / 60;
  let load: number, method: LoadItem['method'];
  const hasHr = a.samples.filter(x => x.hr != null).length > 30;
  if (hasHr || a.zoneSec) { load = edwardsTrimp(hasHr ? timeInZones(a.samples, zoneModel(s.hr, p.age)) : a.zoneSec!) * 1.2; method = 'hr'; }      // Edwards TRIMP scaled to sRPE range
  else if (a.rpe) { load = a.rpe * minutes; method = 'srpe'; }
  else { load = (SPORT_INTENSITY[a.sport] ?? 4) * minutes * 0.8; method = 'estimated'; }
  const rpeLike = minutes > 0 ? load / minutes : 0;
  return { date: dayKey(a.startedAt), load: Math.round(load), method, kind: 'activity', sport: a.sport, legs: LEGS[a.sport] ?? 0.4, upper: isCombat(a.sport) || a.sport === 'row' || a.sport === 'swim_pool' ? 0.8 : 0.1, minutes: Math.round(minutes), hard: rpeLike >= 6.5 };
}

export function gymLoad(ss: Session): LoadItem | null {
  if (ss.status !== 'finished' || !ss.finishedAt) return null;
  const minutes = Math.max(10, (new Date(ss.finishedAt).getTime() - new Date(ss.startedAt).getTime() - ss.pausedMs) / 60000);
  const rpe = ss.feedback ? Math.min(10, ss.feedback.difficulty * 2) : 6;
  const lower = ss.exercises.filter(e => getExercise(e.exerciseId)?.primary.some(m => ['quads', 'hamstrings', 'glutes', 'calves'].includes(m))).length / Math.max(1, ss.exercises.length);
  return { date: dayKey(ss.startedAt), load: Math.round(rpe * Math.min(minutes, 150)), method: ss.feedback ? 'srpe' : 'estimated', kind: 'gym', sport: 'gym', legs: lower, upper: 1 - lower, minutes: Math.round(minutes), hard: rpe >= 7 };
}

export function loadItems(activities: Activity[], sessions: Session[], p: Profile, s: ActivitySettings): LoadItem[] {
  return [...activities.map(a => activityLoad(a, p, s)), ...sessions.map(gymLoad).filter((x): x is LoadItem => !!x)].sort((a, b) => a.date.localeCompare(b.date));
}

export function dailyLoad(items: LoadItem[], days: number, now = new Date()): { date: string; load: number }[] {
  const out: { date: string; load: number }[] = [];
  for (let i = days - 1; i >= 0; i--) { const d = dayKey(new Date(now.getTime() - i * DAY)); out.push({ date: d, load: items.filter(x => x.date === d).reduce((a, x) => a + x.load, 0) }); }
  return out;
}

/** Acute (7 d) vs chronic (28 d, weekly average) load. Ratio only when ≥ 3 weeks of history exist. */
export function loadTrend(items: LoadItem[], now = new Date()) {
  const d28 = dailyLoad(items, 28, now);
  const acute = d28.slice(-7).reduce((a, x) => a + x.load, 0);
  const chronic = d28.reduce((a, x) => a + x.load, 0) / 4;
  const first = items[0] ? new Date(items[0].date).getTime() : now.getTime();
  const enough = (now.getTime() - first) / DAY >= 21;
  let hardStreak = 0;
  for (let i = 0; i < 7; i++) { const d = dayKey(new Date(now.getTime() - i * DAY)); if (items.some(x => x.date === d && x.hard)) hardStreak++; else if (i > 0) break; }
  const legs7 = items.filter(x => (now.getTime() - new Date(x.date).getTime()) / DAY < 7).reduce((a, x) => a + x.load * x.legs, 0);
  return { acute: Math.round(acute), chronic: Math.round(chronic), ratio: enough && chronic > 0 ? Math.round((acute / chronic) * 100) / 100 : null, hardStreak, legs7: Math.round(legs7) };
}

// ───────────────────────── readiness ─────────────────────────
export interface ReadinessPart { key: 'rhr' | 'hrv' | 'sleep' | 'consistency' | 'load' | 'subjective'; score: number; detail: Record<string, string | number> }
export interface Readiness { score: number | null; parts: ReadinessPart[]; missing: ReadinessPart['key'][]; advice: 'normal' | 'watch' | 'reduce' | 'light' | 'rest' | null; competitionSoon?: boolean }

const latest = (m: DailyMetric[], type: DailyMetric['type'], date: string) => m.filter(x => x.type === type && x.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
function baseline(m: DailyMetric[], type: DailyMetric['type'], before: string, days = 28) {
  const from = dayKey(new Date(new Date(before).getTime() - days * DAY));
  const v = m.filter(x => x.type === type && x.date < before && x.date >= from).map(x => x.value);
  if (v.length < 5) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
  return { mean, sd, n: v.length };
}
const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

export function readiness(metrics: DailyMetric[], items: LoadItem[], competitionDates: string[] = [], now = new Date()): Readiness {
  const today = dayKey(now), yesterday = dayKey(new Date(now.getTime() - DAY));
  const parts: ReadinessPart[] = [];
  const fresh = (x?: DailyMetric) => x && x.date >= yesterday;
  const rhr = latest(metrics, 'resting_hr', today), bR = baseline(metrics, 'resting_hr', today);
  if (fresh(rhr) && bR) parts.push({ key: 'rhr', score: clamp(70 - ((rhr!.value - bR.mean) / bR.sd) * 18), detail: { v: Math.round(rhr!.value), base: Math.round(bR.mean) } });
  const hrv = latest(metrics, 'hrv', today), bH = baseline(metrics, 'hrv', today);
  if (fresh(hrv) && bH) parts.push({ key: 'hrv', score: clamp(70 + ((hrv!.value - bH.mean) / bH.sd) * 18), detail: { v: Math.round(hrv!.value), base: Math.round(bH.mean) } });
  const sl = latest(metrics, 'sleep_min', today), bS = baseline(metrics, 'sleep_min', today);
  if (fresh(sl)) parts.push({ key: 'sleep', score: clamp(Math.min(sl!.value / 480, 1.05) * 90 - (bS && sl!.value < bS.mean - 45 ? 15 : 0)), detail: { v: Math.round(sl!.value), base: bS ? Math.round(bS.mean) : '–' } });
  const beds = metrics.filter(x => x.type === 'bedtime' && x.date > dayKey(new Date(now.getTime() - 8 * DAY))).map(x => x.value);
  if (beds.length >= 4) { const m = beds.reduce((a, b) => a + b, 0) / beds.length; const sd = Math.sqrt(beds.reduce((a, b) => a + (b - m) ** 2, 0) / beds.length); parts.push({ key: 'consistency', score: clamp(100 - sd * 0.8), detail: { sd: Math.round(sd) } }); }
  const lt = loadTrend(items, now);
  if (lt.ratio != null) parts.push({ key: 'load', score: clamp(lt.ratio <= 1.3 ? 85 - Math.max(0, 0.8 - lt.ratio) * 40 : 85 - (lt.ratio - 1.3) * 120 - lt.hardStreak * 5), detail: { ratio: lt.ratio, streak: lt.hardStreak } });
  const subj = ['recovery', 'fatigue', 'soreness', 'stress'].map(t => metrics.find(x => x.type === t && x.date >= yesterday)).filter(Boolean) as DailyMetric[];
  if (subj.length) {
    const s = subj.map(x => (x.type === 'recovery' ? x.value : 6 - x.value)).reduce((a, b) => a + b, 0) / subj.length; // 1..5, higher better
    parts.push({ key: 'subjective', score: clamp(((s - 1) / 4) * 100), detail: { n: subj.length } });
  }
  const all: ReadinessPart['key'][] = ['rhr', 'hrv', 'sleep', 'consistency', 'load', 'subjective'];
  const missing = all.filter(k => !parts.some(p => p.key === k));
  const W: Record<string, number> = { rhr: 1, hrv: 1.2, sleep: 1.2, consistency: 0.5, load: 1, subjective: 1.2 };
  const competitionSoon = competitionDates.some(d => { const x = (new Date(d + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / DAY; return x >= 0 && x <= 3; });
  if (parts.length < 3) return { score: null, parts, missing, advice: null, competitionSoon };
  const score = clamp(parts.reduce((a, p) => a + p.score * W[p.key], 0) / parts.reduce((a, p) => a + W[p.key], 0));
  const advice = score >= 75 ? 'normal' : score >= 60 ? 'watch' : score >= 45 ? 'reduce' : score >= 30 ? 'light' : 'rest';
  return { score, parts, missing, advice, competitionSoon };
}

// ───────────────────────── insights for the coach (only from real measurements) ─────────────────────────
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export function insights(activities: Activity[], sessions: Session[], metrics: DailyMetric[], goals: Goal[], p: Profile, s: ActivitySettings, now = new Date()): Note[] {
  const out: Note[] = [];
  const recent = (days: number) => activities.filter(a => (now.getTime() - new Date(a.startedAt).getTime()) / DAY <= days);
  // 1. Aerobic efficiency: similar-pace runs with HR, last 3 vs the 3 before.
  const runs = activities.filter(a => isRun(a.sport) && a.avgHr && a.distanceM > 2000 && a.movingSec > 0).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  if (runs.length >= 6) {
    const pace = (a: Activity) => a.movingSec / (a.distanceM / 1000);
    const last = runs.slice(-3), prev = runs.slice(-6, -3);
    const pl = avg(last.map(pace)), pp = avg(prev.map(pace));
    if (Math.abs(pl - pp) / pp <= 0.05) {
      const dh = avg(last.map(a => a.avgHr!)) - avg(prev.map(a => a.avgHr!));
      if (dh <= -3) out.push({ key: 'ins.aerobic_up', params: { bpm: Math.round(-dh) } });
      else if (dh >= 4) out.push({ key: 'ins.aerobic_down', params: { bpm: Math.round(dh) } });
    }
  }
  // 2. Combat: HR recovery between rounds, last 30 days vs the 30 before.
  const rec = (from: number, to: number) => activities.filter(a => a.rounds?.length && (now.getTime() - new Date(a.startedAt).getTime()) / DAY > from && (now.getTime() - new Date(a.startedAt).getTime()) / DAY <= to)
    .flatMap(a => a.rounds!.map(r => r.recovery).filter((x): x is number => x != null));
  const r1 = rec(0, 30), r0 = rec(30, 60);
  if (r1.length >= 4 && r0.length >= 4) { const d = avg(r1) - avg(r0); if (Math.abs(d) >= 3) out.push({ key: d > 0 ? 'ins.combat_up' : 'ins.combat_down', params: { bpm: Math.round(Math.abs(d)) } }); }
  // 3. Cycling power (only with a real power meter).
  const rides = activities.filter(a => isRide(a.sport) && a.avgPwr && a.source !== 'manual').sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  if (rides.length >= 6) { const d = avg(rides.slice(-3).map(a => a.avgPwr!)) / avg(rides.slice(-6, -3).map(a => a.avgPwr!)) - 1; if (Math.abs(d) >= 0.04) out.push({ key: d > 0 ? 'ins.power_up' : 'ins.power_down', params: { pct: Math.round(Math.abs(d) * 100) } }); }
  // 4. Hard days in a row + less sleep than usual → lighter session.
  const items = loadItems(activities, sessions, p, s);
  const lt = loadTrend(items, now);
  const sleep = metrics.filter(m => m.type === 'sleep_min').sort((a, b) => b.date.localeCompare(a.date));
  const sb = sleep.length >= 6 ? avg(sleep.slice(1, 15).map(x => x.value)) : null;
  const sleptLess = sb != null && sleep[0] && sleep[0].date >= dayKey(new Date(now.getTime() - DAY)) && sleep[0].value < sb - 45;
  if (lt.hardStreak >= 3 && sleptLess) out.push({ key: 'ins.hard_and_tired', params: { n: lt.hardStreak } });
  else if (lt.hardStreak >= 3) out.push({ key: 'ins.hard_streak', params: { n: lt.hardStreak } });
  else if (sleptLess) out.push({ key: 'ins.sleep_less', params: { min: Math.round(sb! - sleep[0].value) } });
  if (lt.ratio != null && lt.ratio > 1.5) out.push({ key: 'ins.load_spike', params: { r: String(lt.ratio).replace('.', ',') } });
  // 5. Strength progress (estimated 1RM, logged sets).
  const fin = sessions.filter(x => x.status === 'finished');
  const old = computePRs(fin.filter(x => (now.getTime() - new Date(x.startedAt).getTime()) / DAY > 28));
  const nowPr = computePRs(fin);
  const up = nowPr.filter(n => { const o = old.find(x => x.exerciseId === n.exerciseId); return o && n.e1rm >= o.e1rm * 1.03; });
  if (up.length) out.push({ key: 'ins.strength_up', params: { ex: up.slice(0, 2).map(x => x.exerciseId).join(','), n: up.length } });
  // 6. Weekly goals.
  for (const g of goals.filter(x => !x.done)) {
    if (g.type === 'run_weekly_km') { const km = recent(7).filter(a => isRun(a.sport)).reduce((a, x) => a + x.distanceM, 0) / 1000; if (km < g.target * 0.7 && now.getDay() >= 4) out.push({ key: 'ins.goal_km_behind', params: { km: km.toFixed(1).replace('.', ','), target: g.target } }); }
    if (g.type === 'sessions_per_week') { const n = recent(7).length + fin.filter(x => (now.getTime() - new Date(x.startedAt).getTime()) / DAY <= 7).length; if (n < g.target && now.getDay() >= 4) out.push({ key: 'ins.goal_sessions_behind', params: { n, target: g.target } }); }
  }
  return out;
}

/** Personal records across activities (only PR-eligible = good GPS or device distance). */
export function personalRecords(activities: Activity[], bestOf: (a: Activity) => Record<string, number>) {
  const out: Record<string, { sec: number; id: string; at: string }> = {};
  for (const a of activities) {
    if (!isRun(a.sport) || !a.quality.prEligible) continue;
    for (const [d, sec] of Object.entries(bestOf(a))) if (!out[d] || sec < out[d].sec) out[d] = { sec, id: a.id, at: a.startedAt };
  }
  return out;
}
