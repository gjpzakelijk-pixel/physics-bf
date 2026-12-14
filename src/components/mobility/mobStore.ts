'use client';
// Mobility data lives in the user's activity settings (already synced per account; no extra table needed).
// A tiny event bus lets any screen (training, workout, coach) open the hub, the editor or the player.
import { useMemo } from 'react';
import { dayType, defaultMinutes, emptyMobility, generateRoutine, getMob, profileEquipment, type MobilityData, type Routine, type RoutinePhase } from '@/lib/engine/mobility';
import type { WorkoutDay } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';

export type MobOpen =
  | { kind: 'hub'; tab?: string }
  | { kind: 'editor'; routine: Routine; dayId?: string; startAfterSave?: boolean }
  | { kind: 'player'; routine: Routine; dayId?: string }
  | { kind: 'exercise'; id: string };

const listeners = new Set<(o: MobOpen) => void>();
export const mobBus = {
  open(o: MobOpen) { listeners.forEach(l => l(o)); },
  on(l: (o: MobOpen) => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function useMobility() {
  const { state, setActivitySettings } = useApp();
  const st = state.activitySettings;
  const mob: MobilityData = useMemo(() => {
    const e = emptyMobility();
    const m = st.mobility;
    return m ? { ...e, ...m, prefs: { ...e.prefs, ...m.prefs } } : e;
  }, [st.mobility]);
  const save = (patch: Partial<MobilityData>) => setActivitySettings({ ...st, mobility: { ...mob, ...patch } });
  const toggleFav = (id: string) => save({ favorites: mob.favorites.includes(id) ? mob.favorites.filter(x => x !== id) : [...mob.favorites, id] });
  const ex = (id: string) => getMob(id, mob.custom);
  return { mob, save, toggleFav, ex };
}

/** Phase 1 / phase 3 routine of a planned workout day: the user's edited version, else the coach's suggestion. */
export function useDayRoutine(day: WorkoutDay | null | undefined, phase: 'warmup' | 'cooldown', minutesOverride?: number) {
  const { state, t } = useApp();
  const { mob } = useMobility();
  return useMemo(() => {
    if (!day || !state.profile) return null;
    const own = mob.days[day.id]?.[phase];
    if (own && !minutesOverride) return { routine: own, why: [], edited: true };
    const p = state.profile;
    const dt = dayType(day, p);
    const minutes = minutesOverride ?? defaultMinutes(phase, p.minutesPerWorkout, dt.intensity);
    const seed = [...day.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const g = generateRoutine({ phase, type: dt.type, intensity: dt.intensity, minutes, parts: dt.parts, goals: p.goals, restrictions: p.restrictions,
      equipment: profileEquipment(p), favorites: mob.favorites, seed, custom: mob.custom });
    return { routine: { ...g.routine, id: `day_${day.id}_${phase}`, name: t(phase === 'warmup' ? 'mob.phase1' : 'mob.phase3') }, why: g.why, edited: false };
  }, [day?.id, phase, minutesOverride, mob, state.profile, t]);
}

/** Was this phase of this day completed (a saved mobility activity linked to the day)? */
export function usePhaseDone(dayId: string | undefined, phase: RoutinePhase) {
  const { state } = useApp();
  return !!dayId && state.activities.some(a => a.mobility?.dayId === dayId && a.mobility.phase === phase);
}
