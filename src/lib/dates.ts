import type { Program, Weekday } from './engine/types';

export const todayWeekday = (d = new Date()): Weekday => (((d.getDay() + 6) % 7) as Weekday);
export function mondayOf(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - todayWeekday(x)); return x; }
export function isoWeek(d = new Date()) { const m = mondayOf(d); return m.toISOString().slice(0, 10); }

/** Programs created Thu–Sun start the following Monday, so nobody begins with "missed" workouts. */
export function programStart(p: Program) {
  const c = new Date(p.createdAt); const m = mondayOf(c);
  if (todayWeekday(c) >= 3) m.setDate(m.getDate() + 7);
  return m;
}
/** 1-based program week for a date; can exceed program.weeks when the block is over (0 = not started). */
export function programWeekRaw(p: Program, now = new Date()) {
  const start = programStart(p);
  return Math.floor((mondayOf(now).getTime() - start.getTime()) / (7 * 864e5)) + 1;
}
export const programWeek = (p: Program, now = new Date()) => Math.min(p.weeks, Math.max(1, programWeekRaw(p, now)));
export const programStarted = (p: Program, now = new Date()) => programWeekRaw(p, now) >= 1;
export function dateFor(p: Program, week: number, weekday: Weekday) {
  const d = programStart(p); d.setDate(d.getDate() + (week - 1) * 7 + weekday); return d;
}
export const fmtDuration = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
