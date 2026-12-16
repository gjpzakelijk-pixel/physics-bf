// "Mijn sporten": the user's external sport schedule (recurring or one-off sessions), expanded to concrete
// occurrences in the user's local time, merged into the training agenda and fed into the recovery model.
import type { ActivitySport } from '../activity/types';
import { CATALOG } from './performance/catalog';
import type { Weekday } from './types';

/** Any sport id from the 50-sport catalogue, or 'other' with a custom name. */
export type SportKind = string;
/** Shown first in the picker; every catalogue sport and "other" are available too. */
export const FEATURED_SPORTS = ['boxing', 'football', 'kickboxing', 'mma', 'running', 'tennis', 'basketball', 'swimming', 'cycling'];
export const ALL_SPORTS = [...FEATURED_SPORTS, ...CATALOG.map(c => c.id).filter(id => !FEATURED_SPORTS.includes(id)), 'other'];
export const sportName = (id: string, locale: 'nl' | 'en', custom?: string) => (id === 'other' ? custom || (locale === 'nl' ? 'Andere sport' : 'Other sport') : CATALOG.find(c => c.id === id)?.name[locale] ?? id);
export type SessionType = 'regular' | 'technique' | 'intensive' | 'sparring' | 'match';
export const SESSION_TYPES: SessionType[] = ['regular', 'technique', 'intensive', 'sparring', 'match'];
export type SportLevel = 'recreational' | 'competitive';

export interface SportPlan {
  id: string; sport: SportKind; customName?: string;
  recurring: boolean; weekdays: Weekday[]; date?: string;   // date (YYYY-MM-DD) for a one-off session
  start: string; end: string;                                // local wall time "HH:MM"
  type: SessionType; level: SportLevel; active: boolean; createdAt: string;
  /** per-date changes: cancel one occurrence, move it (other date and/or time) */
  exceptions?: Record<string, { cancelled?: boolean; date?: string; start?: string; end?: string }>;
}
export interface Occurrence {
  key: string; planId: string; date: string; start: string; end: string; minutes: number;
  sport: SportKind; name?: string; type: SessionType; level: SportLevel; moved?: boolean;
}
export type CheckStatus = 'done' | 'longer' | 'shorter' | 'cancelled';
export interface SportLogEntry { status: CheckStatus; minutes: number; at: string; evaluationId?: string; activityId?: string }
export interface SportsData {
  plans: SportPlan[];
  /** check-ins per occurrence key */
  log: Record<string, SportLogEntry>;
  prefs: { tz: string; morningTime: string; morning: boolean; afterSport: boolean };
}
export const emptySports = (): SportsData => ({ plans: [], log: {}, prefs: { tz: 'Europe/Amsterdam', morningTime: '07:30', morning: true, afterSport: true } });

const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
export const durationMin = (start: string, end: string) => { const d = toMin(end) - toMin(start); return d > 0 ? d : d + 1440; };
const iso = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
export const addDaysIso = (date: string, n: number) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/** 0 = Monday */
export const weekdayOf = (date: string): Weekday => (((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7) as Weekday);

/** Concrete sessions between two dates (inclusive), with cancellations and moves applied. */
export function occurrences(plans: SportPlan[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const p of plans) {
    if (!p.active) continue;
    const dates: string[] = [];
    if (p.recurring) { for (let d = addDaysIso(from, -7); d <= addDaysIso(to, 7); d = addDaysIso(d, 1)) if (p.weekdays.includes(weekdayOf(d)) && d >= p.createdAt.slice(0, 10)) dates.push(d); }
    else if (p.date) dates.push(p.date);
    for (const d of dates) {
      const ex = p.exceptions?.[d];
      if (ex?.cancelled) continue;
      const date = ex?.date ?? d, start = ex?.start ?? p.start, end = ex?.end ?? p.end;
      if (date < from || date > to) continue;
      out.push({ key: `${p.id}:${d}`, planId: p.id, date, start, end, minutes: durationMin(start, end), sport: p.sport, name: p.customName, type: p.type, level: p.level, moved: !!ex && (ex.date !== undefined || ex.start !== undefined || ex.end !== undefined) });
    }
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** UTC instant of a local wall time in an IANA zone (no libraries; DST-correct via Intl). */
export function zonedToUtc(date: string, hm: string, tz: string): Date {
  const guess = new Date(`${date}T${hm}:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess);
  const g = (t: string) => Number(parts.find(p => p.type === t)?.value);
  const asLocal = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'));
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}
export const occurrenceEnd = (o: Occurrence, tz: string) => { const s = zonedToUtc(o.date, o.start, tz); return new Date(s.getTime() + o.minutes * 60000); };
export const occurrenceStart = (o: Occurrence, tz: string) => zonedToUtc(o.date, o.start, tz);
/** Local "today" in a zone. */
export const todayIn = (tz: string, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);

/** Sessions that have ended and still need a check-in (newest first, max 3 days back). */
export function pendingCheckins(d: SportsData, now = new Date()): Occurrence[] {
  const today = todayIn(d.prefs.tz, now);
  return occurrences(d.plans, addDaysIso(today, -3), today).filter(o => !d.log[o.key] && occurrenceEnd(o, d.prefs.tz) <= now).reverse();
}

// ───────── load ─────────
const ACT: Record<string, ActivitySport> = { boxing: 'boxing', football: 'football', kickboxing: 'kickboxing', mma: 'mma', muay_thai: 'muay_thai', running: 'run', marathon: 'run', sprinting: 'outdoor_intervals', tennis: 'tennis', padel: 'tennis', basketball: 'basketball', swimming: 'swim_pool', cycling: 'ride', mtb: 'mtb', rowing: 'row', crossfit: 'hiit', hyrox: 'hiit' };
export const activityOf = (sport: string): ActivitySport => ACT[sport] ?? 'other';
/** Typical session RPE by type (used until the user checks in with their own rating). */
export const TYPE_RPE: Record<SessionType, number> = { technique: 4.5, regular: 6, intensive: 7.5, sparring: 8, match: 8.5 };
export const isHard = (o: Pick<Occurrence, 'type'>) => o.type === 'intensive' || o.type === 'sparring' || o.type === 'match';

// ───────── agenda & conflicts ─────────
export interface AgendaItem { date: string; kind: 'sport' | 'gym'; start?: string; end?: string; minutes: number; title: string; occ?: Occurrence; dayId?: string; hard: boolean }
export interface Conflict { date: string; key: 'same_day_hard' | 'hard_streak' | 'before_match' | 'double_session' | 'overlap'; items: string[] }
/** Warns about double sessions, a hard gym day on a hard sport day, heavy work the day before a match and long hard streaks. */
export function agendaConflicts(items: AgendaItem[]): Conflict[] {
  const byDate = new Map<string, AgendaItem[]>();
  items.forEach(i => byDate.set(i.date, [...(byDate.get(i.date) ?? []), i]));
  const out: Conflict[] = [];
  const dates = [...byDate.keys()].sort();
  for (const d of dates) {
    const xs = byDate.get(d)!;
    const sport = xs.filter(x => x.kind === 'sport'), gym = xs.filter(x => x.kind === 'gym');
    for (let i = 0; i < sport.length; i++) for (let j = i + 1; j < sport.length; j++) {
      const a = sport[i], b = sport[j];
      if (a.start && b.start && a.end && b.end && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) out.push({ date: d, key: 'overlap', items: [a.title, b.title] });
    }
    if (gym.length && sport.some(s => s.hard)) out.push({ date: d, key: 'same_day_hard', items: [...gym.map(g => g.title), ...sport.filter(s => s.hard).map(s => s.title)] });
    else if (gym.length && sport.length) out.push({ date: d, key: 'double_session', items: [...gym.map(g => g.title), ...sport.map(s => s.title)] });
    const next = byDate.get(addDaysIso(d, 1)) ?? [];
    if (next.some(x => x.occ?.type === 'match') && xs.some(x => x.hard || x.kind === 'gym')) out.push({ date: d, key: 'before_match', items: xs.map(x => x.title) });
  }
  const hard = dates.filter(d => byDate.get(d)!.some(x => x.hard));
  for (let i = 2; i < hard.length; i++) if (addDaysIso(hard[i - 2], 2) === hard[i] && addDaysIso(hard[i - 1], 1) === hard[i]) out.push({ date: hard[i], key: 'hard_streak', items: [hard[i - 2], hard[i - 1], hard[i]] });
  return out;
}
