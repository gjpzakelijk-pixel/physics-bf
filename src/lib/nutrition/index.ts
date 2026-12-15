// Nutrition engine — reused from Physics BF Pro (targets, portion fitting, day balancing, variety scoring, grocery list)
// and extended for Physics BF: multi-select preferences, several goals, pace/end date, training-day periodisation,
// verified meal tags, alternatives with reasons, prices and shopping categories. Deterministic, no React, no network.
import type { Profile, Weekday } from '../engine/types';
import { hash } from '../engine/generator';
import { AISLES, ALLERGENS, FOOD, FOODS, type Aisle, type Allergen, type Food } from './foods';
import { RECIPE, RECIPES, type Recipe, type Role, type Slot } from './recipes';
import { conflicts, effectivePrefs, foodBlock, foodOk, mealTags, recipeOk, tagFoods, type MealTag, type NGoal, type NutritionPrefs } from './prefs';
export * from './prefs';
export { AISLES, ALLERGENS, FOOD, FOODS, RECIPE, RECIPES };
export type { Aisle, Allergen, Food, Recipe, Slot, Role };

export type Lang = 'nl' | 'en';
const tx = (lang: Lang) => (nl: string, en: string) => (lang === 'en' ? en : nl);
export interface Macros { kcal: number; p: number; c: number; f: number }
export interface DayTargets extends Macros { fiber: number; waterMl: number; training: boolean }
export interface MealItem { foodId: string; grams: number; role: Role }
export interface Meal { id: string; slot: Slot; name: string; recipeId?: string; items: MealItem[]; note?: string; custom?: boolean }
export interface NutritionDay { weekday: Weekday; training: boolean; meals: Meal[]; targets: DayTargets }
export interface GoalAnalysis {
  direction: 'loss' | 'gain' | 'recomp' | 'maintain'; weeklyKg: number; realistic: boolean; requiredWeeklyKg?: number; suggestedDate?: string;
  primary: NGoal | null; notes: string[]; safety: string[];
}
export interface NutritionPlan {
  version: 2; createdAt: string; seed: number; persons: number;
  targets: DayTargets; days: NutritionDay[]; rationale: string[]; micronutrients: string[]; analysis: GoalAnalysis;
}
/** What the coach remembers between plans (always visible and editable in the app). */
export interface NutritionMemory { liked: string[]; banned: string[]; replaced: Record<string, number>; pantry: string[]; notes: string[]; /** accepted check-in adjustments (kcal/day), capped at ±300 */ kcalAdjust: number }
export const emptyMemory = (): NutritionMemory => ({ liked: [], banned: [], replaced: {}, pantry: [], notes: [], kcalAdjust: 0 });

const r0 = Math.round, r1 = (n: number) => Math.round(n * 10) / 10;
const Z: Macros = { kcal: 0, p: 0, c: 0, f: 0 };
export const sum = (xs: Macros[]): Macros => xs.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { ...Z });
export const itemMacros = (i: { foodId: string; grams: number }): Macros => { const f = FOOD[i.foodId]; const k = f ? i.grams / 100 : 0; return f ? { kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k } : { ...Z }; };
export const mealMacros = (m: Pick<Meal, 'items'>) => sum(m.items.map(itemMacros));
export const dayMacros = (d: Pick<NutritionDay, 'meals'>) => sum(d.meals.map(mealMacros));
export const rounded = (m: Macros): Macros => ({ kcal: r0(m.kcal), p: r0(m.p), c: r0(m.c), f: r0(m.f) });
export const mealFiber = (m: Pick<Meal, 'items'>) => m.items.reduce((a, i) => a + (FOOD[i.foodId]?.fiber ?? 0) * i.grams / 100, 0);
export const mealPrice = (m: Pick<Meal, 'items'>) => m.items.reduce((a, i) => a + (FOOD[i.foodId]?.price ?? 0) * i.grams / 100, 0);
export const kcalOf = (m: Pick<Macros, 'p' | 'c' | 'f'>) => r0(m.p * 4 + m.c * 4 + m.f * 9);

// ───────────────────────── goals, pace, safety ─────────────────────────
const ACTIVITY = { sedentary: 1.3, light: 1.42, moderate: 1.55, very_active: 1.72 } as const;
/** fraction of body weight per week */
const PACE_RATE: Record<NutritionPrefs['pace'], number> = { gradual_loss: -0.004, moderate_loss: -0.0065, faster_loss: -0.009, gradual_muscle: 0.0025, gain: 0.005, recomp: 0, maintain: 0 };
const LOSS: NGoal[] = ['lose_weight', 'lower_fat'];
const fromProfileGoal: Record<string, NGoal> = { fat_loss: 'lose_weight', recomp: 'body_comp', muscle: 'build_muscle', weight_gain: 'gain_weight', strength: 'stronger', endurance: 'endurance', athletic: 'performance', mobility: 'flexible', maintain: 'maintain' };

/** Mifflin-St Jeor. Without a known sex the midpoint of both constants is used. */
export function bmr(p: Pick<Profile, 'age' | 'heightCm' | 'weightKg'>, sex: NutritionPrefs['sex']) {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (sex === 'man' ? 5 : sex === 'vrouw' ? -161 : -78);
}
const addDays = (iso: string, d: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + Math.round(d)); return t.toISOString().slice(0, 10); };

/** Direction, pace and whether the end date is realistic — explained, never silently changed. */
export function analyseGoals(p: Profile, raw: NutritionPrefs, today: string, lang: Lang = 'nl'): GoalAnalysis {
  const t = tx(lang), pr = effectivePrefs(raw);
  const goals = pr.goals.length ? pr.goals : [fromProfileGoal[p.primaryGoal] ?? 'maintain'];
  const g = new Set(goals), notes: string[] = [], safety: string[] = [];
  const wantsLoss = LOSS.some(x => g.has(x)) || pr.pace.includes('loss'), wantsGain = g.has('gain_weight') || pr.pace === 'gain' || pr.pace === 'gradual_muscle';
  const muscle = g.has('build_muscle') || g.has('body_comp');
  let direction: GoalAnalysis['direction'] = wantsLoss && !wantsGain ? (muscle && pr.pace !== 'faster_loss' && pr.pace !== 'moderate_loss' ? 'recomp' : 'loss') : wantsGain && !wantsLoss ? 'gain' : muscle && !g.has('maintain') ? 'gain' : 'maintain';
  if (pr.pace === 'recomp') direction = 'recomp';
  let rate = direction === 'loss' ? (PACE_RATE[pr.pace] < 0 ? PACE_RATE[pr.pace] : -0.005) : direction === 'gain' ? (PACE_RATE[pr.pace] > 0 ? PACE_RATE[pr.pace] : 0.0025) : direction === 'recomp' ? -0.002 : 0;
  const bmi = p.weightKg / (p.heightCm / 100) ** 2;
  if (p.age < 18) { if (rate < 0) rate = 0; if (rate > 0.0025) rate = 0.0025; safety.push(t('Jonger dan 18: geen energietekort en geen agressieve plannen. Bespreek gewichtsdoelen met ouders, arts of een sportdiëtist.', 'Under 18: no energy deficit and no aggressive plans. Discuss weight goals with parents, a doctor or a sports dietitian.')); }
  if (pr.medical) { rate = 0; safety.push(t('Medisch aandachtspunt (bijv. zwangerschap, diabetes, nierziekte of eetstoornis): het plan rekent zonder tekort of overschot. Laat doelen begeleiden door een arts of diëtist.', 'Medical consideration (e.g. pregnancy, diabetes, kidney disease or an eating disorder): the plan uses no deficit or surplus. Have goals guided by a doctor or dietitian.')); }
  if (rate < 0 && bmi < 20) { rate = 0; safety.push(t('Je BMI is laag: de app rekent geen energietekort.', 'Your BMI is low: the app does not use an energy deficit.')); }
  const out: GoalAnalysis = { direction, weeklyKg: Math.round(rate * p.weightKg * 100) / 100, realistic: true, primary: pr.priority && goals.includes(pr.priority) ? pr.priority : goals[0] ?? null, notes, safety };
  const target = pr.targetWeightKg ?? p.targetWeightKg;
  if (pr.endDate && target && Math.abs(target - p.weightKg) >= 0.5) {
    const weeks = (new Date(pr.endDate + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 6048e5;
    const need = (target - p.weightKg) / Math.max(weeks, 0.01);
    out.requiredWeeklyKg = Math.round(need * 100) / 100;
    const maxLoss = p.weightKg * 0.01, maxGain = p.weightKg * 0.005;
    if (weeks <= 0) { out.realistic = false; notes.push(t('De einddatum ligt in het verleden.', 'The end date is in the past.')); }
    else if ((need < 0 && -need > maxLoss) || (need > 0 && need > maxGain)) {
      out.realistic = false;
      const safeRate = need < 0 ? p.weightKg * 0.0075 : p.weightKg * 0.004;
      out.suggestedDate = addDays(today, (Math.abs(target - p.weightKg) / safeRate) * 7);
      notes.push(t(`Je doel vraagt ${Math.abs(out.requiredWeeklyKg)} kg per week. Dat is sneller dan verantwoord (${need < 0 ? 'max. ongeveer 1% van je gewicht per week afvallen' : 'max. ongeveer 0,5% per week aankomen, anders vooral vet'}). Een haalbare datum is rond ${out.suggestedDate}. Het plan rekent met een veilig tempo.`,
        `Your goal needs ${Math.abs(out.requiredWeeklyKg)} kg per week. That is faster than responsible (${need < 0 ? 'max. about 1% of body weight lost per week' : 'max. about 0.5% gained per week, otherwise mostly fat'}). A realistic date is around ${out.suggestedDate}. The plan uses a safe pace.`));
    } else notes.push(t(`Je doel vraagt ongeveer ${Math.abs(out.requiredWeeklyKg)} kg per week: haalbaar.`, `Your goal needs about ${Math.abs(out.requiredWeeklyKg)} kg per week: achievable.`));
  }
  if (direction === 'recomp' || (LOSS.some(x => g.has(x)) && muscle)) notes.push(t('Afvallen en spier opbouwen tegelijk kan, vooral bij beginners of na een pauze: een klein tekort, veel eiwit en zwaar krachttrainen. Verwacht langzamere vooruitgang op de weegschaal dan bij alleen afvallen.', 'Losing fat and building muscle at once is possible, especially for beginners or after a break: a small deficit, high protein and heavy strength training. Expect slower scale progress than with fat loss alone.'));
  if (rate < 0 && (g.has('stronger') || g.has('performance') || g.has('explosive') || g.has('conditioning'))) notes.push(t('In een tekort kunnen prestaties tijdelijk wat dalen. Daarom krijg je op trainingsdagen meer koolhydraten.', 'Performance can dip a little in a deficit. That is why training days get more carbohydrates.'));
  if (g.has('flexible') || g.has('mobility')) notes.push(t('Leniger worden hangt vooral af van rekken en mobiliteit, niet van voeding. De voeding ondersteunt herstel.', 'Flexibility mostly depends on stretching and mobility work, not nutrition. Nutrition supports recovery.'));
  if (g.has('maintain') && (g.has('stronger') || g.has('flexible'))) notes.push(t('Gewicht behouden en sterker worden: energie op onderhoudsniveau met voldoende eiwit; kleine schommelingen op de weegschaal zijn normaal.', 'Maintain weight and get stronger: energy at maintenance with enough protein; small scale fluctuations are normal.'));
  return out;
}

/** Average daily targets plus training/rest-day versions (weekly average stays the same: no double counting). */
export function calcTargets(p: Profile, raw: NutritionPrefs, opts: { today?: string; trainingDays?: Weekday[]; lang?: Lang; adjust?: number } = {}) {
  const t = tx(opts.lang ?? 'nl'), pr = effectivePrefs(raw), why: string[] = [];
  const a = analyseGoals(p, raw, opts.today ?? new Date().toISOString().slice(0, 10), opts.lang);
  const base = bmr(p, pr.sex), tdee = base * ACTIVITY[p.activity];
  why.push(t(`Rustverbruik circa ${r0(base)} kcal (Mifflin-St Jeor), met activiteit circa ${r0(tdee)} kcal per dag.`, `Resting energy about ${r0(base)} kcal (Mifflin-St Jeor), about ${r0(tdee)} kcal per day with activity.`));
  if (pr.sex === 'onbekend') why.push(t('Geslacht is niet ingevuld; er is met het gemiddelde gerekend.', 'Sex not filled in; the average was used.'));
  let delta = (a.weeklyKg * 7700) / 7;
  delta = Math.max(-tdee * 0.25, Math.min(tdee * 0.15, delta));
  if (delta) why.push(t(`${delta > 0 ? 'Overschot' : 'Tekort'} van circa ${Math.abs(r0(delta))} kcal per dag (${String(Math.abs(a.weeklyKg)).replace('.', ',')} kg per week).`, `${delta > 0 ? 'Surplus' : 'Deficit'} of about ${Math.abs(r0(delta))} kcal per day (${Math.abs(a.weeklyKg)} kg per week).`));
  const adj = Math.max(-300, Math.min(300, opts.adjust ?? 0));
  if (adj && !(adj < 0 && a.safety.length)) { delta += adj; why.push(t(`Aanpassing uit je wekelijkse check-in: ${adj > 0 ? '+' : ''}${adj} kcal per dag.`, `Adjustment from your weekly check-in: ${adj > 0 ? '+' : ''}${adj} kcal per day.`)); }
  const floor = Math.max(base, pr.sex === 'man' ? 1500 : 1200);
  let kcal = tdee + delta;
  if (kcal < floor) { kcal = floor; why.push(t('Ondergrens toegepast: het plan komt niet onder je rustverbruik.', 'Floor applied: the plan never goes below your resting energy.')); }
  const g = new Set(pr.goals.length ? pr.goals : [fromProfileGoal[p.primaryGoal] ?? 'maintain']), n = new Set(pr.needs);
  const plant = pr.styles.includes('vegan') || pr.styles.includes('plant_based');
  let perKg = a.direction === 'loss' || a.direction === 'recomp' ? 2 : g.has('build_muscle') || g.has('stronger') || g.has('gain_weight') || g.has('body_comp') || g.has('explosive') ? 1.8 : g.has('endurance') || g.has('conditioning') || g.has('performance') ? 1.6 : 1.5;
  if (n.has('high_protein')) perKg = Math.min(2.3, perKg + 0.2);
  if (plant) perKg += 0.1;
  if (p.age < 18) perKg = Math.min(perKg, 1.6);
  const ref = Math.min(p.weightKg, 27 * (p.heightCm / 100) ** 2);
  const prot = Math.min(ref * perKg, (kcal * 0.35) / 4);
  let fatShare = n.has('low_fat') ? 0.22 : n.has('low_carb') ? 0.42 : n.has('high_carb') ? 0.22 : 0.28;
  let fat = Math.max((kcal * fatShare) / 9, ref * (n.has('low_fat') ? 0.6 : 0.7));
  let carbs = Math.max(0, (kcal - prot * 4 - fat * 9) / 4);
  if (n.has('low_carb') && carbs * 4 > kcal * 0.25) { carbs = (kcal * 0.25) / 4; fat = (kcal - prot * 4 - carbs * 4) / 9; }
  fatShare = (fat * 9) / kcal;
  why.push(t(`Eiwit ${r1(prot / ref)} g per kg referentiegewicht, vet ${r0(fatShare * 100)}% van de energie, de rest koolhydraten.`, `Protein ${r1(prot / ref)} g per kg reference weight, fat ${r0(fatShare * 100)}% of energy, carbs the rest.`));
  const fiber = Math.max(n.has('high_fibre') ? 35 : pr.sex === 'vrouw' ? 25 : 30, (kcal / 1000) * 14);
  const water = p.weightKg * 35;
  const avg: DayTargets = { kcal: r0(kcal / 10) * 10, p: r0(prot), c: r0(carbs), f: r0(fat), fiber: r0(fiber), waterMl: r0(water / 50) * 50, training: false };
  // periodisation: carbs shift from rest days to training days, weekly average unchanged
  const td = opts.trainingDays ?? [], nT = td.length, nR = 7 - nT;
  const shift = nT && nR && !n.has('low_carb') ? Math.min(avg.c * 0.25, (avg.kcal * 0.08) / 4) : 0;
  const day = (training: boolean): DayTargets => {
    const dc = shift ? (training ? (shift * nR) / 7 : -(shift * nT) / 7) : 0;
    return { ...avg, c: r0(avg.c + dc), kcal: r0((avg.kcal + dc * 4) / 10) * 10, waterMl: avg.waterMl + (training ? 600 : 0), training };
  };
  if (shift) why.push(t(`Trainingsdagen krijgen circa ${r0((shift * nR) / 7)} g extra koolhydraten, rustdagen circa ${r0((shift * nT) / 7)} g minder; het weekgemiddelde blijft gelijk.`, `Training days get about ${r0((shift * nR) / 7)} g extra carbs, rest days about ${r0((shift * nT) / 7)} g less; the weekly average stays the same.`));
  why.push(t(`Vezels minimaal ${avg.fiber} g, water circa ${(avg.waterMl / 1000).toFixed(1).replace('.', ',')} liter (plus ongeveer 0,5–0,75 liter per trainingsuur).`, `Fibre at least ${avg.fiber} g, water about ${(avg.waterMl / 1000).toFixed(1)} litres (plus about 0.5–0.75 litre per training hour).`));
  return { targets: avg, day, rationale: why, analysis: a };
}

// ───────────────────────── portions & meal structure ─────────────────────────
/** Scales the protein, carb and fat ingredients of one meal so that it approaches the targets (Pro algorithm). */
export function fitMeal(items: MealItem[], goal: Macros): MealItem[] {
  const k: Record<Role, number> = { p: 1, c: 1, f: 1, v: 1 };
  const tot = () => sum(items.map(i => { const m = itemMacros(i); const s = k[i.role]; return { kcal: m.kcal * s, p: m.p * s, c: m.c * s, f: m.f * s }; }));
  const part = (role: Role, key: 'p' | 'c' | 'f') => sum(items.filter(i => i.role === role).map(itemMacros))[key] * k[role];
  const clamp = (n: number) => Math.min(2.6, Math.max(0.35, n));
  for (let n = 0; n < 12; n++) for (const key of ['p', 'f', 'c'] as const) {
    const own = part(key, key); if (own <= 0) continue;
    k[key] = clamp(k[key] * Math.max(0.2, (goal[key] - (tot()[key] - own)) / own));
  }
  return items.map(i => { const f = FOOD[i.foodId]; const g = i.grams * k[i.role]; return { ...i, grams: i.role === 'v' ? i.grams : Math.max(f.step, Math.round(g / f.step) * f.step) }; });
}
export const mealFromRecipe = (rec: Recipe, slot: Slot, id: string): Meal => ({ id, slot, name: rec.name, recipeId: rec.id, items: rec.items.map(([foodId, grams, role]) => ({ foodId, grams, role })) });

/** Slots of one day with their share of energy. Snacks turn into pre/post-workout meals on training days. */
export function daySlots(pr: NutritionPrefs, training: boolean): [Slot, number][] {
  const main: Slot[] = pr.mainMeals === 2 ? ['lunch', 'diner'] : ['ontbijt', 'lunch', 'diner'];
  const snacks: Slot[] = Array.from({ length: pr.snacks }, () => 'tussendoor' as Slot);
  if (training && pr.prePost) { if (snacks.length >= 1) snacks[0] = 'pre'; if (snacks.length >= 2) snacks[1] = 'post'; }
  const order: Slot[] = [];
  if (main[0] === 'ontbijt') order.push('ontbijt');
  if (snacks.length >= 3) order.push(snacks[2]);
  order.push('lunch');
  if (snacks[0]) order.push(snacks[0]);
  order.push('diner');
  if (snacks[1]) order.push(snacks[1]);
  const w = (s: Slot) => (s === 'tussendoor' || s === 'pre' || s === 'post' ? 0.45 : s === 'ontbijt' ? 0.85 : 1);
  const total = order.reduce((a, s) => a + w(s), 0);
  return order.map(s => [s, w(s) / total]);
}
export const SLOT_ORDER: Slot[] = ['ontbijt', 'tussendoor', 'lunch', 'pre', 'diner', 'post'];

function balanceDay(meals: Meal[], t: Macros): Meal[] {
  // Pro: small corrections after rounding: fat and carbs first (energy), never at the expense of protein.
  const out = meals.map(m => ({ ...m, items: m.items.map(i => ({ ...i })) }));
  for (let n = 0; n < 200; n++) {
    const now = sum(out.map(mealMacros)); const dP = t.p - now.p, dK = t.kcal - now.kcal;
    if (Math.abs(dK) <= t.kcal * 0.025 && dP < t.p * 0.06) break;
    const role: Role = dP > t.p * 0.06 ? 'p' : now.f * 9 / Math.max(1, now.kcal) < 0.27 && dK > 0 && t.f * 9 / t.kcal >= 0.27 ? 'f' : dK < 0 && now.f > t.f * 1.15 ? 'f' : 'c';
    const up = role === 'p' ? true : dK > 0;
    const cands = out.flatMap((m, mi) => m.items.map((i, ii) => ({ mi, ii, i }))).filter(x => x.i.role === role).filter(x => {
      const b = RECIPE[out[x.mi].recipeId ?? '']?.items.find(([id]) => id === x.i.foodId)?.[1] ?? x.i.grams;
      return up ? x.i.grams + FOOD[x.i.foodId].step <= b * 3.2 : x.i.grams - FOOD[x.i.foodId].step >= Math.max(FOOD[x.i.foodId].step, b * 0.3);
    });
    if (!cands.length) { if (role === 'c') { const f = out.flatMap(m => m.items).find(i => i.role === 'f'); if (!f || !up) break; f.grams += FOOD[f.foodId].step; continue; } const alt = out.flatMap(m => m.items).find(i => i.role === 'c'); if (!alt) break; alt.grams = Math.max(FOOD[alt.foodId].step, alt.grams + (up ? 1 : -1) * FOOD[alt.foodId].step); continue; }
    const pick = cands[n % cands.length]; out[pick.mi].items[pick.ii].grams += (up ? 1 : -1) * FOOD[pick.i.foodId].step;
  }
  return out;
}

// ───────────────────────── recipe choice ─────────────────────────
export class NutritionError extends Error { constructor(msg: string, public slot?: Slot) { super(msg); } }
const recipeFoods = (r: Recipe) => r.items.map(([id]) => id);
export function recipePool(slot: Slot, pr: NutritionPrefs, mem: NutritionMemory = emptyMemory()): Recipe[] {
  const ok = RECIPES.filter(x => x.slots.includes(slot) && recipeOk(x, pr) && !mem.banned.includes(x.id));
  const fast = ok.filter(x => x.minutes <= pr.maxPrepMin);
  const fallback = slot === 'pre' || slot === 'post' ? RECIPES.filter(x => x.slots.includes('tussendoor') && recipeOk(x, pr) && !mem.banned.includes(x.id)) : [];
  return fast.length ? fast : ok.length ? ok : fallback;
}
function softScore(x: Recipe, pr: NutritionPrefs, mem: NutritionMemory, goal: Macros, slot: Slot): number {
  const L = new Set(pr.lifestyle), likes = new Set(pr.likes.flatMap(tagFoods)), foods = recipeFoods(x);
  const fitted = fitMeal(mealFromRecipe(x, slot, '').items, goal), m = mealMacros({ items: fitted });
  let s = (Math.abs(m.kcal - goal.kcal) / Math.max(goal.kcal, 1)) * 60 + (Math.abs(m.p - goal.p) / Math.max(goal.p, 1)) * 40;
  if (foods.some(id => likes.has(id))) s -= 9;
  if (mem.liked.includes(x.id)) s -= 7;
  s += (mem.replaced[x.id] ?? 0) * 4;
  const price = mealPrice({ items: fitted });
  if (L.has('cheap') || pr.needs.includes('budget')) s += price * 4;
  if (pr.budgetDay) s += Math.max(0, price - pr.budgetDay / 4) * 6;
  if (L.has('quick')) s += Math.max(0, x.minutes - 12) * 0.6;
  if (L.has('mealprep') && x.prep) s -= 6;
  if (L.has('portable') && x.portable) s -= 4;
  if (L.has('family') && x.family) s -= 4;
  if (L.has('few_ingredients')) s += Math.max(0, x.items.length - 4) * 2;
  if (L.has('elaborate')) s -= Math.min(6, x.minutes / 6);
  if (pr.needs.includes('high_fibre')) s -= Math.min(10, mealFiber({ items: fitted }));
  if (pr.needs.includes('low_carb')) s += (m.c * 4 / Math.max(m.kcal, 1)) * 20;
  if (pr.styles.includes('mediterranean')) s -= foods.some(id => ['olijfolie', 'zalm', 'kikkererwten', 'linzen', 'tomaat', 'feta', 'makreel', 'sardines'].includes(id)) ? 4 : 0;
  if (pr.styles.includes('flexitarian') || pr.styles.includes('plant_based')) s -= foods.every(id => FOOD[id].kind === 'plant' || FOOD[id].kind === 'egg' || FOOD[id].kind === 'dairy') ? 4 : 0;
  return s;
}

export interface GenerateOpts { seed?: number; today?: string; trainingDays?: Weekday[]; memory?: NutritionMemory; lang?: Lang; days?: Weekday[] }
export function generateNutrition(p: Profile, raw: NutritionPrefs, opts: GenerateOpts = {}): NutritionPlan {
  const pr = effectivePrefs(raw), mem = opts.memory ?? emptyMemory(), t = tx(opts.lang ?? 'nl');
  const trainingDays = opts.trainingDays ?? trainingDaysOf(p);
  const calc = calcTargets(p, raw, { today: opts.today, trainingDays, lang: opts.lang, adjust: mem.kcalAdjust });
  const seed = opts.seed ?? hash(`${p.name}${p.weightKg}${pr.styles.join()}${pr.allergies.join()}`) % 1e6;
  const L = new Set(pr.lifestyle);
  for (const s of new Set([...daySlots(pr, true), ...daySlots(pr, false)].map(([s]) => s)))
    if (!recipePool(s, pr, mem).length) throw new NutritionError(t(`Geen geschikt recept voor ${SLOT_NL[s]} binnen deze voorkeuren. Voeg een eigen maaltijd toe of pas de voorkeuren aan.`, `No suitable recipe for ${SLOT_EN[s]} within these preferences. Add your own meal or adjust the preferences.`), s);
  const used = new Map<string, number>(); let prevDay = new Set<string>(); const fixed = new Map<Slot, string>(), batchPrev = new Map<Slot, string>();
  const days: NutritionDay[] = (opts.days ?? ([0, 1, 2, 3, 4, 5, 6] as Weekday[])).map(weekday => {
    const training = trainingDays.includes(weekday), target = calc.day(training), today = new Set<string>();
    let meals = daySlots(pr, training).map(([slot, share], i) => {
      const goal = { kcal: target.kcal * share, p: target.p * share, c: target.c * share, f: target.f * share };
      const same = (slot === 'ontbijt' && L.has('same_breakfast')) || (slot === 'lunch' && L.has('same_lunch'));
      const pool = recipePool(slot, pr, mem);
      let rec = same && fixed.has(slot) ? RECIPE[fixed.get(slot)!] : undefined;
      // meal prep: cook lunch and dinner once for two days (batch), as long as the dish fits this slot's pool
      const batch = L.has('mealprep') && (slot === 'lunch' || slot === 'diner') && weekday % 2 === 1 ? batchPrev.get(slot) : undefined;
      if (!rec && batch && pool.some(x => x.id === batch)) rec = RECIPE[batch];
      if (!rec) {
        const rep = L.has('variety') ? 22 : L.has('mealprep') ? 6 : 14;
        const score = (x: Recipe) => (used.get(x.id) ?? 0) * rep + (today.has(x.id) ? 60 : 0) + (prevDay.has(x.id) && !L.has('mealprep') ? 12 : 0) + softScore(x, pr, mem, goal, slot) + (hash(`${x.id}${seed}${weekday}${i}`) % 100) / 12;
        rec = [...pool].sort((a, b) => score(a) - score(b))[0];
        if (same) fixed.set(slot, rec.id);
      }
      batchPrev.set(slot, rec.id);
      used.set(rec.id, (used.get(rec.id) ?? 0) + 1); today.add(rec.id);
      const meal = mealFromRecipe(rec, slot, `m${weekday}-${i}-${seed}`);
      return { ...meal, items: fitMeal(meal.items, goal) };
    });
    meals = balanceDay(meals, target); prevDay = today;
    return { weekday, training, meals, targets: target };
  });
  const rationale = [...calc.rationale];
  if (pr.allergies.length || pr.allergyOther.length) rationale.push(t('Allergieën en intoleranties zijn harde regels: die ingrediënten komen nooit in je plan. Controleer altijd het etiket, ook op “kan sporen bevatten”, en let op kruisbesmetting bij het koken.', 'Allergies and intolerances are hard rules: those ingredients never appear in your plan. Always check the label, including “may contain traces”, and watch for cross-contamination when cooking.'));
  if (pr.religious.includes('halal')) rationale.push(t('Halal: geen varkensvlees of alcohol in de recepten. Of vlees halal geslacht is, kan de app niet controleren: kies vlees met een betrouwbaar halal-keurmerk en let op gelatine en E-nummers.', 'Halal: no pork or alcohol in the recipes. The app cannot verify whether meat is halal slaughtered: choose meat with a trusted halal certification and check gelatine and E-numbers.'));
  if (pr.religious.includes('kosher')) rationale.push(t('Koosjer: geen varken of schaaldieren en geen vlees met zuivel in één maaltijd. Certificering (hechsjer) kan de app niet controleren.', 'Kosher: no pork or shellfish and no meat with dairy in one meal. The app cannot verify certification (hechsher).'));
  if (pr.allergies.includes('celiac')) rationale.push(t('Coeliakie: gebruik aparte plank, pan en broodrooster en kies havermout met het glutenvrij-logo.', 'Coeliac disease: use a separate board, pan and toaster, and choose oats labelled gluten-free.'));
  const plan: NutritionPlan = { version: 2, createdAt: opts.today ?? new Date().toISOString().slice(0, 10), seed, persons: Math.max(1, pr.persons), targets: calc.targets, days, rationale, micronutrients: micronutrientNotes(pr, opts.lang), analysis: calc.analysis };
  return plan;
}
const SLOT_NL: Record<Slot, string> = { ontbijt: 'ontbijt', lunch: 'lunch', diner: 'diner', tussendoor: 'tussendoortje', pre: 'maaltijd vóór de training', post: 'maaltijd na de training' };
const SLOT_EN: Record<Slot, string> = { ontbijt: 'breakfast', lunch: 'lunch', diner: 'dinner', tussendoor: 'snack', pre: 'pre-workout meal', post: 'post-workout meal' };
export const SLOT_LABEL = (s: Slot, lang: Lang = 'nl') => { const v = (lang === 'en' ? SLOT_EN : SLOT_NL)[s]; return v[0].toUpperCase() + v.slice(1); };
/** Training weekdays from the training profile (preferred days, otherwise spread over the week). */
export function trainingDaysOf(p: Profile): Weekday[] {
  const n = Math.max(0, Math.min(6, p.daysPerWeek || 0));
  const pref = (p.preferredDays ?? []).filter(d => !(p.restDays ?? []).includes(d)).slice(0, n);
  if (pref.length >= n) return pref;
  const spread: Weekday[][] = [[], [2], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]];
  return [...new Set([...pref, ...spread[n]])].slice(0, n) as Weekday[];
}

// ───────────────────────── micronutrients (rule-based, honest) ─────────────────────────
export function micronutrientNotes(pr: NutritionPrefs, lang: Lang = 'nl'): string[] {
  const t = tx(lang), s = new Set(pr.styles), out: string[] = [];
  const vegan = s.has('vegan'), veg = vegan || s.has('vegetarian'), noDairy = vegan || pr.needs.includes('dairy_free') || pr.allergies.includes('milk');
  const noFish = veg || pr.allergies.includes('fish');
  if (vegan) out.push(t('Vitamine B12: zit vrijwel alleen in dierlijke producten. Bij veganistisch eten is een supplement nodig (bespreek de dosis met huisarts of diëtist).', 'Vitamin B12: found almost only in animal foods. A supplement is needed on a vegan diet (discuss the dose with your GP or dietitian).'));
  else if (veg) out.push(t('Vitamine B12: haal je uit zuivel en eieren; eet die dagelijks of overleg over een supplement.', 'Vitamin B12: comes from dairy and eggs; eat them daily or discuss a supplement.'));
  if (veg) out.push(t('IJzer: peulvruchten, tofu, volkoren en groene groenten. Combineer met vitamine C (paprika, kiwi, citrus) en drink thee of koffie niet bij de maaltijd.', 'Iron: legumes, tofu, whole grains and leafy greens. Combine with vitamin C (pepper, kiwi, citrus) and avoid tea or coffee with meals.'));
  if (noDairy) out.push(t('Calcium: kies plantaardige drinks en yoghurt met toegevoegd calcium, en eet tofu, groene groenten en peulvruchten.', 'Calcium: choose plant drinks and yoghurt with added calcium, and eat tofu, leafy greens and legumes.'));
  if (noFish) out.push(t('Omega-3: lijnzaad, chiazaad en walnoten (als je geen notenallergie hebt) leveren ALA; een algenoliesupplement levert EPA/DHA.', 'Omega-3: flaxseed, chia seeds and walnuts (if you have no nut allergy) provide ALA; an algae-oil supplement provides EPA/DHA.'));
  if (vegan) out.push(t('Jodium: gebruik brood met jodiumhoudend bakkerszout of gejodeerd zout.', 'Iodine: use bread made with iodised salt or iodised table salt.'));
  out.push(t('Vitamine D: in Nederland wordt in de wintermaanden vaak een supplement geadviseerd; bespreek dit met je huisarts.', 'Vitamin D: a supplement is often advised in the Dutch winter months; discuss it with your GP.'));
  return out;
}

// ───────────────────────── alternatives & replacing ─────────────────────────
export type ReplaceReason = 'dislike' | 'expensive' | 'too_long' | 'missing' | 'not_hungry' | 'more_protein' | 'less_kcal' | 'vegetarian' | 'other';
export interface Alternative { meal: Meal; why: string[]; tags: MealTag[] }
/** At least three alternatives where possible, portioned to the same energy and macros, each with a reason. */
export function mealAlternatives(meal: Meal, raw: NutritionPrefs, o: { reasons?: ReplaceReason[]; missing?: string[]; memory?: NutritionMemory; limit?: number; lang?: Lang; text?: string } = {}): Alternative[] {
  const pr = effectivePrefs(raw), mem = o.memory ?? emptyMemory(), t = tx(o.lang ?? 'nl'), reasons = new Set(o.reasons ?? []);
  const base = mealMacros(meal), cur = RECIPE[meal.recipeId ?? ''], curPrice = mealPrice(meal);
  const goal = { ...base };
  if (reasons.has('more_protein')) goal.p = base.p * 1.3;
  if (reasons.has('not_hungry') || reasons.has('less_kcal')) { const k = reasons.has('less_kcal') ? 0.85 : 0.9; goal.kcal *= k; goal.c *= k; goal.f *= k; }
  const textFoods = o.text ? (o.text.match(/(geen|zonder|no|without)\s+([a-zà-ÿ ]+)/gi) ?? []).flatMap(x => tagFoods(x.replace(/^(geen|zonder|no|without)\s+/i, ''))) : [];
  const missing = new Set([...(o.missing ?? []), ...textFoods]);
  const mainProt = meal.items.filter(i => i.role === 'p').map(i => i.foodId);
  const pool = RECIPES.filter(x => x.id !== meal.recipeId && (x.slots.includes(meal.slot) || ((meal.slot === 'pre' || meal.slot === 'post') && x.slots.includes('tussendoor'))) && recipeOk(x, pr) && !mem.banned.includes(x.id));
  const build = (x: Recipe) => { const m = mealFromRecipe(x, meal.slot, meal.id); return { ...m, items: fitMeal(m.items, goal) }; };
  const strict = (x: Recipe, m: Meal) => {
    if (recipeFoods(x).some(id => missing.has(id))) return false;
    if (reasons.has('dislike') && recipeFoods(x).some(id => mainProt.includes(id))) return false;
    if (reasons.has('expensive') && mealPrice(m) > curPrice * 0.9) return false;
    if (reasons.has('too_long') && cur && x.minutes >= cur.minutes) return false;
    if (reasons.has('vegetarian') && !mealTags(m.items).some(tg => tg === 'vegetarian' || tg === 'vegan')) return false;
    if (reasons.has('more_protein') && mealMacros(m).p < base.p * 1.1) return false;
    return true;
  };
  const scored = pool.map(x => ({ x, m: build(x) })).map(o2 => ({ ...o2, s: Math.abs(mealMacros(o2.m).kcal - goal.kcal) / Math.max(goal.kcal, 1) * 50 + (mem.replaced[o2.x.id] ?? 0) * 3 - (mem.liked.includes(o2.x.id) ? 5 : 0) + (reasons.has('expensive') ? mealPrice(o2.m) * 5 : 0) + (reasons.has('too_long') ? o2.x.minutes / 3 : 0) }))
    .sort((a, b) => a.s - b.s);
  const limit = o.limit ?? 4;
  let pick = scored.filter(z => strict(z.x, z.m)).slice(0, limit);
  const relaxed = pick.length < 3;
  if (relaxed) pick = [...pick, ...scored.filter(z => !pick.includes(z) && !recipeFoods(z.x).some(id => missing.has(id)))].slice(0, Math.max(3, pick.length));
  return pick.map(({ x, m }) => {
    const mm = mealMacros(m), why: string[] = [], price = mealPrice(m);
    if (price < curPrice - 0.2) why.push(t(`€${(curPrice - price).toFixed(2).replace('.', ',')} goedkoper`, `€${(curPrice - price).toFixed(2)} cheaper`));
    if (cur && x.minutes < cur.minutes) why.push(t(`${cur.minutes - x.minutes} min sneller`, `${cur.minutes - x.minutes} min faster`));
    if (mm.p > base.p + 4) why.push(t(`+${r0(mm.p - base.p)} g eiwit`, `+${r0(mm.p - base.p)} g protein`));
    if (mm.kcal < base.kcal - 40) why.push(t(`${r0(base.kcal - mm.kcal)} kcal minder`, `${r0(base.kcal - mm.kcal)} kcal less`));
    if (Math.abs(mm.kcal - base.kcal) <= base.kcal * 0.06 && !reasons.has('less_kcal') && !reasons.has('not_hungry')) why.push(t('zelfde energie en macro’s', 'same energy and macros'));
    if (x.prep) why.push(t('geschikt voor meal prep', 'good for meal prep'));
    if (relaxed && !strict(x, m)) why.push(t('benadert je wens (geen exacte match beschikbaar)', 'close to your wish (no exact match available)'));
    return { meal: { ...m, name: x.name }, why, tags: mealTags(m.items, x) };
  });
}
/** Ingredient-level swaps from the same group (e.g. kip → kalkoen/tofu) that respect every rule, cheapest first. */
export function foodSwaps(foodId: string, raw: NutritionPrefs): Food[] {
  const pr = effectivePrefs(raw), f = FOOD[foodId]; if (!f) return [];
  return FOODS.filter(x => x.id !== f.id && x.swap === f.swap && !foodBlock(x, pr)).sort((a, b) => a.price - b.price).slice(0, 5);
}
/** Replaces one meal in a plan without touching anything else. */
export function replaceMeal(plan: NutritionPlan, weekday: Weekday, mealId: string, next: Meal): NutritionPlan {
  return { ...plan, days: plan.days.map(d => d.weekday !== weekday ? d : { ...d, meals: d.meals.map(m => (m.id === mealId ? { ...next, id: m.id, slot: m.slot } : m)) }) };
}
export const planConflicts = (plan: NutritionPlan, raw: NutritionPrefs) => { const pr = effectivePrefs(raw); return [...new Set(plan.days.flatMap(d => d.meals.flatMap(m => m.items.map(i => i.foodId))).filter(id => !foodOk(id, pr)))]; };
export const conflictsOf = conflicts;

// ───────────────────────── shopping list ─────────────────────────
export interface GroceryLine { foodId: string; name: string; grams: number; label: string; price: number; cheaper?: { foodId: string; name: string; saving: number }; inPantry: boolean }
export const portion = (foodId: string, grams: number) => { const f = FOOD[foodId]; if (f?.piece && Math.abs(grams / f.piece - Math.round((grams / f.piece) * 2) / 2) < 0.02) { const n = Math.round((grams / f.piece) * 2) / 2; return `${String(n).replace('.5', '½').replace(/^0½/, '½')} ${n <= 1 ? 'stuk' : 'stuks'} (${grams} g)`; } return grams >= 1000 ? `${r1(grams / 1000).toLocaleString('nl-NL')} kg` : `${r0(grams)} g`; };
export function groceryList(plan: NutritionPlan, o: { weekdays?: Weekday[]; persons?: number; pantry?: string[]; prefs?: NutritionPrefs } = {}) {
  const days = o.weekdays ?? [0, 1, 2, 3, 4, 5, 6], persons = Math.max(1, o.persons ?? plan.persons ?? 1), pantry = new Set(o.pantry ?? []);
  const m = new Map<string, number>();
  plan.days.filter(d => days.includes(d.weekday)).forEach(d => d.meals.forEach(x => x.items.forEach(i => m.set(i.foodId, (m.get(i.foodId) ?? 0) + i.grams * persons))));
  const pr = o.prefs ? effectivePrefs(o.prefs) : undefined;
  const aisles = AISLES.map(aisle => ({ aisle, lines: [...m].filter(([id]) => FOOD[id]?.aisle === aisle).map(([id, g]): GroceryLine => {
    const f = FOOD[id], price = (f.price * g) / 100;
    const alt = pr ? FOODS.filter(x => x.id !== id && x.swap === f.swap && x.price <= f.price * 0.8 && !foodBlock(x, pr) && Math.abs(x.p - f.p) <= Math.max(4, f.p * 0.35)).sort((a, b) => a.price - b.price)[0] : undefined;
    return { foodId: id, name: f.name, grams: g, label: portion(id, g), price, inPantry: pantry.has(id), cheaper: alt ? { foodId: alt.id, name: alt.name, saving: ((f.price - alt.price) * g) / 100 } : undefined };
  }).sort((a, b) => a.name.localeCompare(b.name, 'nl')) })).filter(x => x.lines.length);
  const all = aisles.flatMap(a => a.lines), total = all.filter(l => !l.inPantry).reduce((a, l) => a + l.price, 0);
  return { aisles, total, perDay: total / Math.max(1, days.length), saving: all.filter(l => !l.inPantry).reduce((a, l) => a + (l.cheaper?.saving ?? 0), 0) };
}

