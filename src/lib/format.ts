import type { Prescription } from './engine/types';
/** "3×8–12", "3×30–45s" or "1×10–20 min" for long cardio blocks. */
export function fmtWork(e: Pick<Prescription, 'sets' | 'repsMin' | 'repsMax' | 'timed'>) {
  if (!e.timed) return `${e.sets}×${e.repsMin}–${e.repsMax}`;
  if (e.repsMin >= 120) return `${e.sets}×${Math.round(e.repsMin / 60)}–${Math.round(e.repsMax / 60)} min`;
  return `${e.sets}×${e.repsMin}–${e.repsMax}s`;
}
export const fmtRange = (min: number, max: number, timed?: boolean) =>
  timed && min >= 120 ? `${Math.round(min / 60)}–${Math.round(max / 60)} min` : `${min}–${max}`;
