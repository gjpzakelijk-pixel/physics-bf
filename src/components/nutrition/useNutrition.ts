'use client';
import { useMemo } from 'react';
import { generateNutrition, mealMacros, mealFiber, trainingDaysOf, NutritionError, type Lang, type Meal, type NutritionPlan, type NutritionPrefs } from '@/lib/nutrition';
import type { FoodLog } from '@/lib/nutrition/state';
import { todayWeekday } from '@/lib/dates';
import type { Weekday } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';

export const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function useNutrition() {
  const app = useApp();
  const { state, currentWeek, locale } = app;
  const n = state.nutrition, profile = state.profile;
  const today = localIso(), wd = todayWeekday();
  /** training weekdays: this week's program days + regular sports, otherwise spread from the profile */
  const trainingDays = useMemo<Weekday[]>(() => {
    if (!profile) return [];
    const prog = state.program?.days.filter(d => d.week === currentWeek).map(d => d.weekday) ?? [];
    const sports = (profile.sports ?? []).flatMap(s => s.days);
    const set = [...new Set([...prog, ...sports])] as Weekday[];
    return set.length ? set.sort() : trainingDaysOf(profile);
  }, [profile, state.program, currentWeek]);
  const dayPlan = n.plan?.days.find(d => d.weekday === wd) ?? null;
  const todayLogs = useMemo(() => n.logs.filter(l => l.date === today).sort((a, b) => a.at.localeCompare(b.at)), [n.logs, today]);
  const eaten = useMemo(() => todayLogs.reduce((a, l) => ({ kcal: a.kcal + l.kcal, p: a.p + l.p, c: a.c + l.c, f: a.f + l.f, fiber: a.fiber + (l.fiber ?? 0) }), { kcal: 0, p: 0, c: 0, f: 0, fiber: 0 }), [todayLogs]);
  const generate = (prefs: NutritionPrefs, seed?: number): { plan?: NutritionPlan; error?: string } => {
    if (!profile) return { error: 'no_profile' };
    try { return { plan: generateNutrition(profile, prefs, { seed, today, trainingDays, memory: n.memory, lang: locale as Lang }) }; }
    catch (e) { return { error: e instanceof NutritionError ? e.message : String(e) }; }
  };
  const logMeal = async (m: Meal, source: FoodLog['source'] = 'plan', date = today) => {
    const mm = mealMacros(m);
    await app.logFood({ id: uid(), date, at: new Date().toISOString(), slot: m.slot, name: m.name, source, planMealId: source === 'plan' ? m.id : undefined, kcal: Math.round(mm.kcal), p: Math.round(mm.p), c: Math.round(mm.c), f: Math.round(mm.f), fiber: Math.round(mealFiber(m)) });
  };
  return { ...app, n, profile, today, wd, trainingDays, dayPlan, todayLogs, eaten, generate, logMeal, lang: locale as Lang };
}
