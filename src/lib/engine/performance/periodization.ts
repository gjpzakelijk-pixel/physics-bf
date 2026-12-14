// Periodisation: splits a 4–52 week plan into training phases and handles tapering around competitions.
// Principles: 3:1 loading/deload blocks, general → strength → power → sport-specific progression,
// taper (volume down, intensity kept) before important competitions, recovery afterwards.
import type { Weekday } from '../types';
import type { AthleteProfile } from './athlete';

export type Phase = 'base' | 'strength' | 'power' | 'specific' | 'maintenance' | 'taper' | 'competition' | 'recovery' | 'deload';
export interface PhaseSpan { phase: Phase; from: number; to: number }
export type DayFlag = 'priming' | 'light' | 'post' | 'skip';

const DAY = 864e5;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dateOfDay = (start: Date, week: number, weekday: Weekday) => { const d = new Date(start); d.setDate(d.getDate() + (week - 1) * 7 + weekday); return d; };

/** Week index (1-based) of a calendar date for a plan that starts on `start` (a Monday). */
export function weekOfDate(start: Date, date: string) {
  const d = new Date(date + 'T00:00:00');
  return Math.floor((d.getTime() - start.getTime()) / (7 * DAY)) + 1;
}

export function planPhases(a: AthleteProfile, weeks: number, start: Date, beginner: boolean): Phase[] {
  const ph: Phase[] = Array(weeks).fill('base');
  const modes = new Set(a.modes);
  // In-season: keep qualities, minimise fatigue.
  if (modes.has('in_season')) {
    for (let w = 0; w < weeks; w++) ph[w] = (w + 1) % 4 === 0 ? 'deload' : 'maintenance';
  } else {
    const order: Phase[] = beginner ? ['base', 'strength'] : modes.has('off_season') ? ['base', 'strength', 'power'] : ['base', 'strength', 'power', 'specific'];
    let preferred: Phase | null = modes.has('strength') ? 'strength' : modes.has('power') || modes.has('speed_agility') ? 'power'
      : modes.has('competition') ? 'specific' : modes.has('endurance') || modes.has('hybrid') ? 'base' : null;
    if (beginner && preferred === 'power') preferred = 'strength';
    if (weeks <= 4) {
      ph.fill(preferred ?? (beginner ? 'base' : 'strength'));
    } else {
      // Spread the phases over the plan in 4-week blocks (the last block may be shorter).
      const blocks = Math.ceil(weeks / 4);
      for (let b = 0; b < blocks; b++) {
        const k = Math.min(order.length - 1, Math.floor((b / blocks) * order.length));
        const phase = blocks <= 2 && preferred ? (b === 0 && preferred !== 'base' ? 'base' : preferred) : order[k];
        for (let w = b * 4; w < Math.min(weeks, b * 4 + 4); w++) ph[w] = phase;
      }
    }
    for (let w = 3; w < weeks; w += 4) ph[w] = 'deload';
  }
  if (modes.has('recovery')) { ph[0] = 'recovery'; if (weeks >= 8) ph[1] = 'recovery'; }
  // Competitions: taper before, competition week, recovery after (A = full taper, B = short taper).
  for (const c of a.competitions) {
    const wk = weekOfDate(start, c.date);
    if (wk < 1 || wk > weeks || c.priority === 'C') continue;
    ph[wk - 1] = 'competition';
    if (wk >= 2) ph[wk - 2] = 'taper';
    if (c.priority === 'A' && wk >= 3 && (a.level === 'competitive' || a.level === 'professional') && weeks >= 8) ph[wk - 3] = ph[wk - 3] === 'deload' ? 'taper' : 'specific';
    if (wk < weeks && c.priority === 'A') ph[wk] = 'recovery';
  }
  return ph;
}

export function spans(ph: Phase[]): PhaseSpan[] {
  const out: PhaseSpan[] = [];
  ph.forEach((p, i) => { const last = out[out.length - 1]; if (last && last.phase === p && last.to === i) last.to = i + 1; else out.push({ phase: p, from: i + 1, to: i + 1 }); });
  return out;
}

/** Per-day adjustments around competitions and weekly match days. */
export function dayFlag(a: AthleteProfile, date: Date, weekday: Weekday): DayFlag | undefined {
  const d0 = iso(date);
  for (const c of a.competitions) {
    const diff = Math.round((new Date(c.date + 'T00:00:00').getTime() - new Date(d0 + 'T00:00:00').getTime()) / DAY);
    if (diff === 0) return 'skip';                       // no gym session on competition day
    if (diff === 1) return c.priority === 'C' ? 'light' : 'priming';
    if (diff >= 2 && diff <= 3 && c.priority === 'A') return 'light';
    if (diff === -1 && c.priority !== 'C') return 'post';
  }
  if (a.matchDays.includes(((weekday + 1) % 7) as Weekday)) return 'priming';
  if (a.matchDays.includes(weekday)) return 'light';
  if (a.matchDays.includes(((weekday + 6) % 7) as Weekday)) return 'post';
  return undefined;
}
