// Daily Core System: short core sessions that are part of the program and adapt to recovery and recent core load.
// Training forms rotate (stability, rotation, anti-rotation, strength, balance, posture, functional) and heavy
// abdominal work is never scheduled on consecutive days.
import { CORE_META, allowed, getMob, profileEquipment, itemUid, type CoreKind, type MobExercise, type Routine, type RoutineItem } from '../mobility';
import { hash } from '../generator';
import type { Note, Profile } from '../types';
import type { Readiness, RegionStatus } from './model';

export type CoreSession = 'activation5' | 'daily10' | 'stability15' | 'advanced20' | 'sport' | 'boxing' | 'recovery';
export const CORE_SESSIONS: CoreSession[] = ['activation5', 'daily10', 'stability15', 'advanced20', 'sport', 'boxing', 'recovery'];
const SPEC: Record<CoreSession, { min: number; maxLoad: 1 | 2 | 3; n: number; sets: number; kinds: CoreKind[]; heavy: boolean }> = {
  activation5: { min: 5, maxLoad: 1, n: 4, sets: 1, kinds: ['stability', 'anti_rotation', 'posture'], heavy: false },
  daily10: { min: 10, maxLoad: 2, n: 5, sets: 2, kinds: [], heavy: false },
  stability15: { min: 15, maxLoad: 2, n: 6, sets: 2, kinds: ['stability', 'anti_rotation', 'balance', 'posture'], heavy: false },
  advanced20: { min: 20, maxLoad: 3, n: 7, sets: 3, kinds: ['strength', 'rotation', 'stability', 'anti_rotation'], heavy: true },
  sport: { min: 15, maxLoad: 2, n: 6, sets: 2, kinds: ['functional', 'rotation', 'anti_rotation', 'balance'], heavy: false },
  boxing: { min: 15, maxLoad: 2, n: 6, sets: 2, kinds: ['rotation', 'functional', 'stability', 'anti_rotation'], heavy: false },
  recovery: { min: 8, maxLoad: 1, n: 4, sets: 1, kinds: ['stability', 'posture', 'balance'], heavy: false },
};
export const coreLoadOf = (k: CoreSession): 1 | 2 | 3 => (k === 'advanced20' ? 3 : k === 'activation5' || k === 'recovery' ? 1 : 2);
/** Rotating emphasis per date so the same muscles aren't hit the same way every day. */
const ROTATION: CoreKind[][] = [['stability', 'anti_rotation'], ['rotation', 'strength'], ['balance', 'posture', 'stability'], ['anti_rotation', 'functional'], ['strength', 'stability'], ['rotation', 'balance'], ['posture', 'functional', 'anti_rotation']];

export interface CoreHistory { date: string; kind: CoreSession }
export interface CoreAdvice { kind: CoreSession | 'none'; reason: Note; alt: CoreSession[] }
/** Picks today's core session from recovery, abdominal soreness and the last heavy core session. */
export function recommendCore(o: { band: Readiness | null; status: RegionStatus | null; history: CoreHistory[]; today: string; profile: Profile; trainingToday: boolean }): CoreAdvice {
  const abs = Math.max(o.status?.level.abs ?? 0, o.status?.level.obliques ?? 0);
  const backPain = !!(o.status?.pain.lower_back || o.status?.pain.abs || o.status?.pain.obliques);
  const daysSince = (k: (h: CoreHistory) => boolean) => { const h = o.history.filter(k).map(x => x.date).sort().at(-1); return h ? Math.round((new Date(o.today + 'T12:00:00').getTime() - new Date(h + 'T12:00:00').getTime()) / 864e5) : 99; };
  const lastHeavy = daysSince(h => coreLoadOf(h.kind) >= 2), doneToday = o.history.some(h => h.date === o.today);
  const boxer = (o.profile.sports ?? []).some(s => /box|kick|thai|mma/.test(s.sport)) || o.profile.emphasis?.includes('boxing');
  if (backPain) return { kind: 'none', reason: { key: 'rc.core.pain' }, alt: [] };
  if (o.band === 'rest') return { kind: 'recovery', reason: { key: 'rc.core.rest' }, alt: [] };
  if (doneToday) return { kind: 'none', reason: { key: 'rc.core.done' }, alt: ['recovery'] };
  if (o.band === 'light' || abs >= 2.5) return { kind: 'recovery', reason: { key: abs >= 2.5 ? 'rc.core.sore' : 'rc.core.low' }, alt: ['activation5'] };
  if (abs >= 1.5 || lastHeavy <= 1) return { kind: 'activation5', reason: { key: abs >= 1.5 ? 'rc.core.sore_light' : 'rc.core.yesterday' }, alt: ['recovery'] };
  if (o.band === 'adapted') return { kind: 'activation5', reason: { key: 'rc.core.limited' }, alt: ['daily10', 'recovery'] };
  if (o.trainingToday) return { kind: boxer ? 'boxing' : 'daily10', reason: { key: 'rc.core.training_day' }, alt: ['activation5', 'stability15'] };
  const strong = (o.band === 'excellent' || o.band === 'good') && lastHeavy >= 2 && o.profile.experience !== 'beginner';
  return { kind: strong ? 'advanced20' : boxer ? 'boxing' : 'stability15', reason: { key: strong ? 'rc.core.strong' : 'rc.core.free_day' }, alt: ['daily10', 'sport', 'activation5'] };
}

/** Builds a playable core routine (works in the guided player with animations, timer and voice). */
export function buildCore(kind: CoreSession, p: Profile, date: string, status: RegionStatus | null): Routine {
  const spec = SPEC[kind], eq = profileEquipment(p, ['mat']);
  const emph = spec.kinds.length ? spec.kinds : ROTATION[hash(date) % ROTATION.length];
  const abs = Math.max(status?.level.abs ?? 0, status?.level.obliques ?? 0);
  const maxLoad = abs >= 1.5 ? 1 : spec.maxLoad;
  const level = p.experience === 'beginner' ? 2 : 3;
  const cands = Object.keys(CORE_META).map(id => getMob(id)).filter((e): e is MobExercise => !!e)
    .filter(e => allowed(e, p.restrictions, eq) && CORE_META[e.id].load <= maxLoad && e.difficulty <= level)
    .filter(e => kind !== 'boxing' || CORE_META[e.id].boxing || CORE_META[e.id].group === 'stability')
    .filter(e => !(status && e.parts.some(pt => (pt === 'lower_back' && (status.pain.lower_back || status.level.lower_back >= 3)) || (pt === 'shoulders' && status.pain.shoulders) || (pt === 'groin' && status.pain.groin))));
  const score = (e: MobExercise) => {
    const m = CORE_META[e.id];
    return m.kinds.filter(k => emph.includes(k)).length * 3 + (kind === 'sport' && m.sport ? 2 : 0) + (kind === 'boxing' && m.boxing ? 3 : 0)
      + (spec.heavy ? m.load : 0) - (kind === 'recovery' || kind === 'activation5' ? m.load * 2 : 0) + (hash(e.id + date) % 100) / 100;
  };
  const ranked = cands.sort((a, b) => score(b) - score(a));
  const picked: MobExercise[] = [], groups = new Map<string, number>();
  for (const e of ranked) {
    if (picked.length >= spec.n) break;
    const g = CORE_META[e.id].group; if ((groups.get(g) ?? 0) >= Math.ceil(spec.n / 2)) continue;
    // never two heavy abdominal exercises in a row
    if (CORE_META[e.id].load === 3 && picked.at(-1) && CORE_META[picked.at(-1)!.id].load === 3) continue;
    picked.push(e); groups.set(g, (groups.get(g) ?? 0) + 1);
  }
  if (kind === 'recovery') { const br = getMob('diaphragmatic_breathing'); if (br) picked.push(br); }
  const items: RoutineItem[] = picked.map(e => {
    const m = CORE_META[e.id], sets = e.id === 'diaphragmatic_breathing' ? 1 : spec.sets;
    const scale = kind === 'activation5' || kind === 'recovery' ? 0.7 : kind === 'advanced20' ? 1.2 : 1;
    return { uid: itemUid(), exId: e.id, sec: e.sec ? Math.round((e.sec * scale) / 5) * 5 : undefined, reps: e.sec ? undefined : Math.max(4, Math.round((e.reps ?? 10) * scale)), sets, restSec: sets > 1 ? Math.min(m?.restSec ?? 30, kind === 'advanced20' ? 45 : 30) : 0 };
  });
  return { id: `core-${kind}-${date}`, name: `core.${kind}`, phase: 'mobility', items, builtIn: true, type: kind === 'boxing' ? 'boxing' : 'strength', desc: `rc.core.desc.${kind}` };
}
/** Core sessions done, read from the activity log (routine ids start with "core-<kind>-"). */
export function coreHistory(acts: { startedAt: string; mobility?: { routine: string } }[], dayOf: (iso: string) => string): CoreHistory[] {
  return acts.filter(a => a.mobility?.routine.startsWith('core-')).map(a => ({ date: dayOf(a.startedAt), kind: a.mobility!.routine.split('-')[1] as CoreSession })).filter(h => CORE_SESSIONS.includes(h.kind));
}
