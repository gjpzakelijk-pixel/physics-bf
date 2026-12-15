// Personal nutrition preferences for Physics BF (individual use). Every category is a list, so selections never replace
// each other. Hard rules (allergies, intolerances, styles, religious requirements, avoid-list) are enforced on every
// food; soft wishes (likes, budget, speed, variety …) only steer the choice.
import { FOOD, FOODS, type Food, type Kind } from './foods';
import type { Equip, Recipe, Slot } from './recipes';

export type Style = 'regular' | 'vegetarian' | 'vegan' | 'pescatarian' | 'flexitarian' | 'mediterranean' | 'plant_based' | 'custom';
export type Religious = 'halal' | 'kosher' | 'no_pork' | 'no_beef' | 'no_alcohol' | 'other';
export type Need = 'high_protein' | 'low_carb' | 'high_carb' | 'high_fibre' | 'low_fat' | 'low_sugar' | 'low_salt' | 'lactose_free' | 'dairy_free' | 'gluten_free' | 'budget' | 'organic';
export type Allergy = 'milk' | 'lactose' | 'celiac' | 'gluten' | 'peanut' | 'nuts' | 'soy' | 'egg' | 'fish' | 'shellfish' | 'sesame' | 'other';
export type NGoal = 'lose_weight' | 'lower_fat' | 'build_muscle' | 'gain_weight' | 'maintain' | 'stronger' | 'explosive' | 'conditioning' | 'endurance' | 'flexible' | 'mobility' | 'performance' | 'recovery' | 'energy' | 'healthier' | 'body_comp';
export type Pace = 'gradual_loss' | 'moderate_loss' | 'faster_loss' | 'gradual_muscle' | 'gain' | 'recomp' | 'maintain';
export type Lifestyle = 'quick' | 'cheap' | 'mealprep' | 'few_ingredients' | 'portable' | 'night_shift' | 'irregular' | 'elaborate' | 'family' | 'variety' | 'same_breakfast' | 'same_lunch';

export const STYLES: Style[] = ['regular', 'vegetarian', 'vegan', 'pescatarian', 'flexitarian', 'mediterranean', 'plant_based', 'custom'];
export const RELIGIOUS: Religious[] = ['halal', 'kosher', 'no_pork', 'no_beef', 'no_alcohol', 'other'];
export const NEEDS: Need[] = ['high_protein', 'low_carb', 'high_carb', 'high_fibre', 'low_fat', 'low_sugar', 'low_salt', 'lactose_free', 'dairy_free', 'gluten_free', 'budget', 'organic'];
export const ALLERGIES: Allergy[] = ['milk', 'lactose', 'celiac', 'gluten', 'peanut', 'nuts', 'soy', 'egg', 'fish', 'shellfish', 'sesame', 'other'];
export const NGOALS: NGoal[] = ['lose_weight', 'lower_fat', 'build_muscle', 'gain_weight', 'maintain', 'stronger', 'explosive', 'conditioning', 'endurance', 'flexible', 'mobility', 'performance', 'recovery', 'energy', 'healthier', 'body_comp'];
export const PACES: Pace[] = ['gradual_loss', 'moderate_loss', 'faster_loss', 'gradual_muscle', 'gain', 'recomp', 'maintain'];
export const LIFESTYLE: Lifestyle[] = ['quick', 'cheap', 'mealprep', 'few_ingredients', 'portable', 'night_shift', 'irregular', 'elaborate', 'family', 'variety', 'same_breakfast', 'same_lunch'];
export const EQUIPMENT: Equip[] = ['stove', 'oven', 'microwave', 'blender'];

export interface NutritionPrefs {
  version: 2;
  sex: 'man' | 'vrouw' | 'onbekend';
  goals: NGoal[]; priority?: NGoal; pace: Pace; endDate?: string; targetWeightKg?: number; bodyFat?: number;
  styles: Style[]; customStyle: string; religious: Religious[]; religiousOther: string; needs: Need[];
  allergies: Allergy[]; allergyOther: string[]; likes: string[]; dislikes: string[]; avoid: string[];
  lifestyle: Lifestyle[]; budgetDay?: number; budgetWeek?: number; mainMeals: 2 | 3; snacks: 0 | 1 | 2 | 3; maxPrepMin: number;
  workTimes: string; trainingTime: string; mealTimes: Partial<Record<Slot, string>>; equipment: Equip[]; persons: number; prePost: boolean;
  /** pregnancy, diabetes, kidney disease, (a history of) an eating disorder …: no automatic energy deficit */
  medical: boolean; note: string;
  /** user's answer for incompatible selections: conflict key → which side wins */
  resolved: Record<string, string>;
}
export const defaultPrefs = (): NutritionPrefs => ({
  version: 2, sex: 'onbekend', goals: [], pace: 'maintain', styles: ['regular'], customStyle: '', religious: [], religiousOther: '', needs: [], allergies: [], allergyOther: [],
  likes: [], dislikes: [], avoid: [], lifestyle: [], mainMeals: 3, snacks: 1, maxPrepMin: 30, workTimes: '', trainingTime: '', mealTimes: {}, equipment: ['stove', 'oven', 'microwave'],
  persons: 1, prePost: true, medical: false, note: '', resolved: {},
});

// ───────────────────────── free text → foods ─────────────────────────
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const KINDS = (...k: Kind[]) => FOODS.filter(f => k.includes(f.kind)).map(f => f.id);
const ALLERGEN = (a: string) => FOODS.filter(f => (f.allergens as string[]).includes(a)).map(f => f.id);
/** Common Dutch / English words for groups of foods. */
const SYN: [RegExp, () => string[]][] = [
  [/^(melk|milk)$/, () => ['melk', 'lf_melk']], [/^(zuivel|dairy)$/, () => KINDS('dairy')], [/^(vlees|meat)$/, () => KINDS('meat', 'beef', 'pork')],
  [/^(kip|chicken)$/, () => ['kipfilet', 'kipvlees', 'kippendij']], [/^(rund|rundvlees|beef|biefstuk|gehakt)$/, () => KINDS('beef')], [/^(varken|varkensvlees|pork|spek|ham)$/, () => KINDS('pork')],
  [/^(vis|fish)$/, () => KINDS('fish')], [/^(schaaldier|schaaldieren|garnaal|garnalen|shrimp|shellfish)$/, () => KINDS('shellfish')], [/^(tomaat|tomaten|tomato|tomatoes)$/, () => ['tomaat', 'passata']],
  [/^(ei|eieren|egg|eggs)$/, () => ['ei', 'eiwitten']], [/^(noot|noten|nuts)$/, () => ALLERGEN('noten')], [/^(pinda|pindas|peanut|peanuts)$/, () => ALLERGEN('pinda')], [/^(soja|soy)$/, () => ALLERGEN('soja')],
  [/^(gluten|tarwe|wheat)$/, () => ALLERGEN('gluten')], [/^(brood|bread)$/, () => FOODS.filter(f => f.swap === 'bread').map(f => f.id)], [/^(kaas|cheese)$/, () => ['kaas30', 'feta', 'huttenkase']],
  [/^(yoghurt|yogurt)$/, () => ['skyr', 'sojayoghurt']], [/^(kwark)$/, () => ['kwark', 'lf_kwark']], [/^(bonen|beans)$/, () => ['kidneybonen', 'zwarte_bonen', 'bruine_bonen', 'edamame']],
  [/^(champignon|champignons|paddenstoel|paddenstoelen|mushroom|mushrooms)$/, () => ['champignons']], [/^(aardappel|aardappelen|potato|potatoes)$/, () => ['aardappel']],
  [/^(pasta|spaghetti|macaroni)$/, () => ['pasta', 'gv_pasta']], [/^(rijst|rice)$/, () => ['rijst', 'basmati']], [/^(noedels|noodles)$/, () => ['rijstnoedels']], [/^(kokos|coconut)$/, () => ['kokosmelk', 'kokosdrink']],
  [/^(bes|bessen|berries|blauwe bessen)$/, () => ['blauwe_bessen']], [/^(aardbei|aardbeien|strawberries)$/, () => ['aardbeien']], [/^(sesam|sesame)$/, () => ALLERGEN('sesam')],
  [/^(eiwitpoeder|proteine|protein|whey)$/, () => ['whey', 'erwteiwit']], [/^(honing|honey)$/, () => ['honing']], [/^(kikkererwt|kikkererwten|chickpeas)$/, () => ['kikkererwten', 'hummus']],
];
/** Food ids meant by a free-text tag ("champignons", "kip", "zuivel", "tomaten"). Unknown words match nothing. */
export function tagFoods(tag: string): string[] {
  const t = norm(tag); if (!t) return [];
  const syn = SYN.find(([r]) => r.test(t)); if (syn) return syn[1]();
  const single = t.replace(/(en|s)$/, '');
  return FOODS.filter(f => { const n = norm(f.name); return n === t || n.split(' ').some(w => w === t || w === single || (single.length >= 4 && w.startsWith(single))); }).map(f => f.id);
}
const FILLER = /\b(ik|eet|eten|graag|heel|erg|echt|vind|vindt|lekker|lust|lusten|niet|geen|wil|willen|liever|hou|houd|van|en|of|ook|maar|absoluut|nooit|zeker|beetje|vooral|dat|de|het|een|is|zijn|zoals|bijvoorbeeld|i|like|love|dont|don t|do|not|no|want|avoid|eat|and|or|the|a|allergisch|voor|intolerant|ben|hebben|heb|mag|mij)\b/g;
/** Natural language ("Ik eet graag pasta, eieren en kip") → separate tags ["pasta", "eieren", "kip"]. */
export function parseTags(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/[,;\n.]|\s+(?:en|of|and|or|plus)\s+/).map(x => x.replace(FILLER, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.length >= 2 && x.length <= 40))];
}

// ───────────────────────── hard rules ─────────────────────────
export type BlockReason = 'allergy' | 'intolerance' | 'style' | 'religion' | 'avoid' | 'dislike' | 'need';
const ALLERGY_MAP: Partial<Record<Allergy, string>> = { milk: 'melk', celiac: 'gluten', gluten: 'gluten', peanut: 'pinda', nuts: 'noten', soy: 'soja', egg: 'ei', fish: 'vis', shellfish: 'schaaldieren', sesame: 'sesam' };
export function foodBlock(f: Food, p: NutritionPrefs): BlockReason | null {
  for (const a of p.allergies) { const k = ALLERGY_MAP[a]; if (k && (f.allergens as string[]).includes(k)) return a === 'gluten' || a === 'lactose' ? 'intolerance' : 'allergy'; }
  if (p.allergies.includes('lactose') && f.lactose) return 'intolerance';
  if (p.allergies.includes('shellfish') && f.kind === 'shellfish') return 'allergy';
  if (p.allergyOther.some(t => tagFoods(t).includes(f.id))) return 'allergy';
  const s = new Set(p.styles), plantOnly = s.has('vegan') || s.has('plant_based');
  if (plantOnly && f.kind !== 'plant' && !(s.has('plant_based') && !s.has('vegan') && f.kind === 'honey')) return 'style';
  if (s.has('vegetarian') && ['meat', 'beef', 'pork', 'fish', 'shellfish'].includes(f.kind)) return 'style';
  if (s.has('pescatarian') && ['meat', 'beef', 'pork'].includes(f.kind)) return 'style';
  const r = new Set(p.religious);
  if ((r.has('halal') || r.has('kosher') || r.has('no_pork')) && f.kind === 'pork') return 'religion';
  if (r.has('kosher') && f.kind === 'shellfish') return 'religion';
  if (r.has('no_beef') && f.kind === 'beef') return 'religion';
  const n = new Set(p.needs);
  if (n.has('dairy_free') && f.kind === 'dairy') return 'need';
  if (n.has('lactose_free') && f.lactose) return 'need';
  if (n.has('gluten_free') && f.allergens.includes('gluten')) return 'need';
  if (n.has('low_sugar') && f.swap === 'sweet') return 'need';
  if (n.has('low_salt') && f.salt >= 3) return 'need';
  if (p.avoid.some(t => tagFoods(t).includes(f.id))) return 'avoid';
  if (p.dislikes.some(t => tagFoods(t).includes(f.id)) && !p.resolved[`like:${f.id}`]) return 'dislike';
  return null;
}
export const foodOk = (id: string, p: NutritionPrefs) => { const f = FOOD[id]; return !!f && !foodBlock(f, p); };
/** Recipe-level rules: every ingredient allowed, kosher (no meat with dairy), equipment available. */
export function recipeOk(rec: Recipe, p: NutritionPrefs): boolean {
  if (!rec.items.every(([id]) => foodOk(id, p))) return false;
  if (p.religious.includes('kosher')) { const k = rec.items.map(([id]) => FOOD[id]?.kind); if (k.some(x => x === 'meat' || x === 'beef') && k.includes('dairy')) return false; }
  if (rec.equip.length && !rec.equip.some(e => p.equipment.includes(e))) return false;
  return true;
}

// ───────────────────────── tags that are really true ─────────────────────────
export type MealTag = 'halal' | 'halal_meat' | 'kosher_style' | 'vegetarian' | 'vegan' | 'pescatarian' | 'lactose_free' | 'dairy_free' | 'gluten_free' | 'nut_free' | 'high_protein' | 'high_fibre' | 'low_carb' | 'budget' | 'quick' | 'mealprep';
/** Only tags the meal actually satisfies. Halal/kosher are "suitable" (no pork, alcohol …); certification of meat can't be verified. */
export function mealTags(items: { foodId: string; grams: number }[], rec?: Recipe): MealTag[] {
  const fs = items.map(i => FOOD[i.foodId]).filter(Boolean) as Food[];
  const kinds = new Set(fs.map(f => f.kind)), out: MealTag[] = [];
  const tot = items.reduce((a, i) => { const f = FOOD[i.foodId]; if (!f) return a; const k = i.grams / 100; return { kcal: a.kcal + f.kcal * k, p: a.p + f.p * k, c: a.c + f.c * k, fib: a.fib + f.fiber * k, price: a.price + f.price * k }; }, { kcal: 0, p: 0, c: 0, fib: 0, price: 0 });
  const meat = kinds.has('meat') || kinds.has('beef');
  if (!kinds.has('pork')) out.push(meat ? 'halal_meat' : 'halal');
  if (!kinds.has('pork') && !kinds.has('shellfish') && !(meat && kinds.has('dairy'))) out.push('kosher_style');
  if (fs.every(f => f.kind === 'plant')) out.push('vegan');
  else if (!fs.some(f => ['meat', 'beef', 'pork', 'fish', 'shellfish'].includes(f.kind))) out.push('vegetarian');
  else if (!fs.some(f => ['meat', 'beef', 'pork'].includes(f.kind))) out.push('pescatarian');
  if (!fs.some(f => f.lactose)) out.push('lactose_free');
  if (!kinds.has('dairy')) out.push('dairy_free');
  if (!fs.some(f => f.allergens.includes('gluten'))) out.push('gluten_free');
  if (!fs.some(f => f.allergens.includes('noten') || f.allergens.includes('pinda'))) out.push('nut_free');
  if (tot.kcal > 0 && (tot.p * 4) / tot.kcal >= 0.3 && tot.p >= 25) out.push('high_protein');
  if (tot.fib >= 8) out.push('high_fibre');
  if (tot.kcal > 0 && (tot.c * 4) / tot.kcal <= 0.25) out.push('low_carb');
  if (tot.price <= 2.5) out.push('budget');
  if (rec && rec.minutes <= 10) out.push('quick');
  if (rec?.prep) out.push('mealprep');
  return out;
}

// ───────────────────────── conflicts ─────────────────────────
export interface Conflict { key: string; kind: 'choose' | 'info'; a: string; b: string; options?: string[] }
/** Incompatible selections ("choose": the user decides which wins) and combinations that only need explaining ("info"). */
export function conflicts(p: NutritionPrefs): Conflict[] {
  const out: Conflict[] = [], g = new Set(p.goals), n = new Set(p.needs), s = new Set(p.styles);
  const pair = (key: string, a: string, b: string) => { if (!p.resolved[key]) out.push({ key, kind: 'choose', a, b, options: [a, b] }); };
  if (n.has('low_carb') && n.has('high_carb')) pair('need:carb', 'low_carb', 'high_carb');
  const loss = g.has('lose_weight') || g.has('lower_fat'), gain = g.has('gain_weight');
  if (loss && gain) pair('goal:direction', g.has('lose_weight') ? 'lose_weight' : 'lower_fat', 'gain_weight');
  if (g.has('maintain') && (loss || gain)) pair('goal:maintain', 'maintain', loss ? (g.has('lose_weight') ? 'lose_weight' : 'lower_fat') : 'gain_weight');
  const paceLoss = ['gradual_loss', 'moderate_loss', 'faster_loss'].includes(p.pace), paceGain = ['gradual_muscle', 'gain'].includes(p.pace);
  if ((paceLoss && gain && !loss) || (paceGain && loss && !gain)) pair('pace:goal', `pace.${p.pace}`, gain ? 'gain_weight' : 'lose_weight');
  // a liked food that a hard rule forbids
  const hardOnly: NutritionPrefs = { ...p, dislikes: [], avoid: [] };
  for (const like of p.likes) {
    const ids = tagFoods(like); if (!ids.length) continue;
    const blocked = ids.filter(id => { const f = FOOD[id]; const r = foodBlock(f, hardOnly); return r && r !== 'dislike'; });
    if (blocked.length === ids.length) out.push({ key: `like_blocked:${like}`, kind: 'info', a: like, b: foodBlock(FOOD[ids[0]], hardOnly)! });
  }
  for (const like of p.likes) if (p.dislikes.concat(p.avoid).some(d => tagFoods(d).some(id => tagFoods(like).includes(id)))) pair(`likedis:${like}`, `like:${like}`, `dislike:${like}`);
  if ((s.has('vegan') || s.has('plant_based')) && (s.has('pescatarian') || s.has('vegetarian') || s.has('flexitarian') || s.has('regular'))) out.push({ key: 'style:stricter', kind: 'info', a: s.has('vegan') ? 'vegan' : 'plant_based', b: 'stricter' });
  else if (s.has('vegetarian') && (s.has('pescatarian') || s.has('flexitarian') || s.has('regular'))) out.push({ key: 'style:stricter', kind: 'info', a: 'vegetarian', b: 'stricter' });
  if (loss && (g.has('build_muscle') || g.has('body_comp'))) out.push({ key: 'goal:recomp', kind: 'info', a: 'lose_weight', b: 'build_muscle' });
  if (loss && (g.has('stronger') || g.has('performance') || g.has('explosive'))) out.push({ key: 'goal:perf_deficit', kind: 'info', a: 'lose_weight', b: 'performance' });
  if (gain && (g.has('endurance') || g.has('conditioning'))) out.push({ key: 'goal:gain_endurance', kind: 'info', a: 'gain_weight', b: 'endurance' });
  if (g.has('flexible') || g.has('mobility')) out.push({ key: 'goal:flex', kind: 'info', a: 'flexible', b: 'mobility' });
  return out;
}
/** Applies the user's choices: the losing side of each resolved pair is left out for planning (nothing is deleted). */
export function effectivePrefs(p: NutritionPrefs): NutritionPrefs {
  const r = p.resolved;
  let needs = p.needs, goals = p.goals, likes = p.likes, dislikes = p.dislikes, pace = p.pace;
  if (r['need:carb']) needs = needs.filter(x => x === r['need:carb'] || (x !== 'low_carb' && x !== 'high_carb'));
  if (r['goal:direction']) goals = r['goal:direction'] === 'gain_weight' ? goals.filter(x => x !== 'lose_weight' && x !== 'lower_fat') : goals.filter(x => x !== 'gain_weight');
  if (r['pace:goal']) { if (r['pace:goal'].startsWith('pace.')) goals = goals.filter(x => !(['lose_weight', 'lower_fat', 'gain_weight'] as NGoal[]).includes(x) || (pace.includes('loss') ? x !== 'gain_weight' : x === 'gain_weight')); else pace = 'maintain'; }
  if (r['goal:maintain']) goals = r['goal:maintain'] === 'maintain' ? goals.filter(x => !['lose_weight', 'lower_fat', 'gain_weight'].includes(x)) : goals.filter(x => x !== 'maintain');
  for (const [k, v] of Object.entries(r)) if (k.startsWith('likedis:')) { const tag = k.slice(8); if (v.startsWith('like:')) dislikes = dislikes.filter(d => !tagFoods(d).some(id => tagFoods(tag).includes(id))); else likes = likes.filter(l => l !== tag); }
  return { ...p, needs, goals, likes, dislikes, pace };
}
