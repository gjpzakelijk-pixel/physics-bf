import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLERGIES, FOOD, FOODS, RECIPES, STYLES, analyseGoals, bmr, calcTargets, conflicts, dayMacros, defaultPrefs, effectivePrefs, foodBlock, foodOk, generateNutrition,
  groceryList, mealAlternatives, mealFiber, mealMacros, mealTags, micronutrientNotes, parseTags, planConflicts, replaceMeal, tagFoods, NutritionError, type NutritionPrefs, type Style,
} from '../src/lib/nutrition';
import type { Profile } from '../src/lib/engine';
const base: Profile = { name: 'Test', age: 32, heightCm: 178, weightKg: 80, targetWeightKg: 76, experience: 'intermediate', activity: 'moderate', goals: ['muscle'], primaryGoal: 'muscle', daysPerWeek: 4, preferredDays: [], restDays: [], minutesPerWorkout: 60, location: 'commercial_gym', equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '', excludedExercises: [], locale: 'nl', units: 'metric' };
const pr = (o: Partial<NutritionPrefs> = {}): NutritionPrefs => ({ ...defaultPrefs(), ...o });
const TODAY = '2026-12-15';
const allItems = (plan: ReturnType<typeof generateNutrition>) => plan.days.flatMap(d => d.meals.flatMap(m => m.items));
const kinds = (plan: ReturnType<typeof generateNutrition>) => new Set(allItems(plan).map(i => FOOD[i.foodId].kind));
function check(plan: ReturnType<typeof generateNutrition>, p: NutritionPrefs) {
  assert.equal(plan.days.length, 7);
  assert.deepEqual(planConflicts(plan, p), []);
  for (const d of plan.days) {
    const m = dayMacros(d);
    assert.ok(Math.abs(m.kcal / d.targets.kcal - 1) < 0.09, `energy ${m.kcal} vs ${d.targets.kcal}`);
    assert.ok(m.p / d.targets.p > 0.86, `protein ${m.p} vs ${d.targets.p}`);
    for (const meal of d.meals) { const alts = mealAlternatives(meal, p); assert.ok(alts.length >= 3, `${meal.slot}: ${alts.length} alternatives`); alts.forEach(a => a.meal.items.forEach(i => assert.ok(foodOk(i.foodId, effectivePrefs(p)), i.foodId))); }
  }
}

test('food data: recipes use existing foods, energy matches macros, every food priced and categorised', () => {
  RECIPES.forEach(r => r.items.forEach(([id]) => assert.ok(FOOD[id], `${r.id}: ${id}`)));
  FOODS.filter(f => !['chiazaad', 'lijnzaad'].includes(f.id) /* much fibre, which carries energy too */).forEach(f => { const k = f.p * 4 + f.c * 4 + f.f * 9; assert.ok(Math.abs(k - f.kcal) <= Math.max(16, f.kcal * 0.13), `${f.id}: ${f.kcal} vs ${k}`); });
  FOODS.forEach(f => { assert.ok(f.price > 0, f.id); assert.ok(f.aisle, f.id); });
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
});

test('combo 1: halal + vegetarian + lactose-free + high protein', () => {
  const p = pr({ religious: ['halal'], styles: ['vegetarian'], needs: ['lactose_free', 'high_protein'], allergies: [] });
  const plan = generateNutrition(base, p, { today: TODAY }); check(plan, p);
  const k = kinds(plan); assert.ok(!k.has('meat') && !k.has('pork') && !k.has('beef') && !k.has('fish') && !k.has('shellfish'));
  allItems(plan).forEach(i => assert.ok(!FOOD[i.foodId].lactose, `lactose: ${i.foodId}`));
  assert.ok(plan.targets.p / 80 >= 1.9, `protein ${plan.targets.p}`);
  assert.ok(plan.rationale.some(r => r.includes('Halal')));
  assert.ok(plan.micronutrients.some(r => r.includes('B12')));
  // tags are real: nothing tagged halal/vegetarian/lactose-free that isn't
  plan.days.flatMap(d => d.meals).forEach(m => { const tg = mealTags(m.items); assert.ok(tg.includes('vegetarian') || tg.includes('vegan')); assert.ok(tg.includes('lactose_free')); });
});

test('combo 2: vegan + gluten-free + budget', () => {
  const p = pr({ styles: ['vegan'], needs: ['gluten_free', 'budget'], lifestyle: ['cheap'] });
  const plan = generateNutrition(base, p, { today: TODAY }); check(plan, p);
  allItems(plan).forEach(i => { assert.equal(FOOD[i.foodId].kind, 'plant', i.foodId); assert.ok(!FOOD[i.foodId].allergens.includes('gluten'), i.foodId); });
  const g = groceryList(plan, { prefs: p });
  const pricey = generateNutrition(base, pr({ styles: ['vegan'], needs: ['gluten_free'] }), { today: TODAY });
  assert.ok(g.total <= groceryList(pricey).total + 0.01, `budget ${g.total} vs ${groceryList(pricey).total}`);
  assert.ok(plan.micronutrients.some(r => r.includes('B12')) && plan.micronutrients.some(r => r.includes('Calcium')) && plan.micronutrients.some(r => r.includes('IJzer')));
});

test('combo 3: pescatarian + dairy-free + high fibre', () => {
  const p = pr({ styles: ['pescatarian'], needs: ['dairy_free', 'high_fibre'] });
  const plan = generateNutrition(base, p, { today: TODAY }); check(plan, p);
  const k = kinds(plan); assert.ok(!k.has('meat') && !k.has('beef') && !k.has('pork') && !k.has('dairy'));
  const fib = plan.days.map(d => d.meals.reduce((a, m) => a + mealFiber(m), 0));
  const avgFib = fib.reduce((a, b) => a + b, 0) / 7;
  const plain = generateNutrition(base, pr({ styles: ['pescatarian'], needs: ['dairy_free'] }), { today: TODAY });
  const avgPlain = plain.days.map(d => d.meals.reduce((a, m) => a + mealFiber(m), 0)).reduce((a, b) => a + b, 0) / 7;
  console.log(`fibre high_fibre ${avgFib.toFixed(1)} g vs plain ${avgPlain.toFixed(1)} g, target ${plan.targets.fiber}`);
  assert.ok(avgFib >= avgPlain && plan.targets.fiber >= 35);
});

test('combo 4: lose weight + build muscle + conditioning', () => {
  const p = pr({ goals: ['lose_weight', 'build_muscle', 'conditioning'], pace: 'gradual_loss', sex: 'man' });
  const a = analyseGoals(base, p, TODAY); assert.equal(a.direction, 'recomp');
  assert.ok(a.notes.some(n => n.includes('Afvallen en spier')));
  const c = calcTargets(base, p, { today: TODAY }); assert.ok(c.targets.kcal < bmr(base, 'man') * 1.55); assert.ok(c.targets.p >= 155);
  const plan = generateNutrition(base, p, { today: TODAY, trainingDays: [0, 2, 4] }); check(plan, p);
  const train = plan.days.find(d => d.training)!, rest = plan.days.find(d => !d.training)!;
  assert.ok(train.targets.c > rest.targets.c);
  const weekAvg = plan.days.reduce((s, d) => s + d.targets.c, 0) / 7; assert.ok(Math.abs(weekAvg - plan.targets.c) <= 2, `avg carbs ${weekAvg} vs ${plan.targets.c}`);
  assert.ok(train.meals.some(m => m.slot === 'pre' || m.slot === 'post'));
  assert.deepEqual(conflicts(p).filter(x => x.kind === 'choose'), []);
});

test('combo 5: maintain + stronger + flexible', () => {
  const p = pr({ goals: ['maintain', 'stronger', 'flexible'], pace: 'maintain', sex: 'vrouw' });
  const a = analyseGoals(base, p, TODAY); assert.equal(a.direction, 'maintain'); assert.equal(a.weeklyKg, 0);
  assert.ok(a.notes.some(n => n.includes('Leniger')));
  const c = calcTargets(base, p, { today: TODAY }); assert.ok(Math.abs(c.targets.kcal - bmr(base, 'vrouw') * 1.55) < 15);
  check(generateNutrition(base, p, { today: TODAY }), p);
});

test('combo 6: halal + nut allergy + meal prepping', () => {
  const p = pr({ religious: ['halal'], allergies: ['nuts', 'peanut'], lifestyle: ['mealprep'] });
  const plan = generateNutrition(base, p, { today: TODAY }); check(plan, p);
  allItems(plan).forEach(i => { const f = FOOD[i.foodId]; assert.ok(f.kind !== 'pork'); assert.ok(!f.allergens.includes('noten') && !f.allergens.includes('pinda'), i.foodId); });
  const recipes = plan.days.flatMap(d => d.meals.filter(m => m.slot === 'lunch' || m.slot === 'diner').map(m => m.recipeId!));
  const prep = recipes.filter(id => RECIPES.find(r => r.id === id)!.prep).length;
  assert.ok(prep / recipes.length >= 0.7, `meal prep ${prep}/${recipes.length}`);
  assert.ok(new Set(recipes).size < recipes.length, 'meal prep repeats dishes');
});

test('multi-select styles never overwrite each other: strictest rule wins and is explained', () => {
  const p = pr({ styles: ['vegan', 'pescatarian'] });
  const plan = generateNutrition(base, p, { today: TODAY }); allItems(plan).forEach(i => assert.equal(FOOD[i.foodId].kind, 'plant'));
  assert.ok(conflicts(p).some(c => c.key === 'style:stricter'));
});

test('incompatible choices are reported and the user decides', () => {
  const p = pr({ needs: ['low_carb', 'high_carb'], goals: ['lose_weight', 'gain_weight'] });
  const c = conflicts(p); assert.ok(c.some(x => x.key === 'need:carb')); assert.ok(c.some(x => x.key === 'goal:direction'));
  const chosen = pr({ ...p, resolved: { 'need:carb': 'high_carb', 'goal:direction': 'lose_weight' } });
  assert.deepEqual(conflicts(chosen).filter(x => x.kind === 'choose'), []);
  const e = effectivePrefs(chosen); assert.deepEqual(e.needs, ['high_carb']); assert.deepEqual(e.goals, ['lose_weight']);
  assert.deepEqual(p.needs, ['low_carb', 'high_carb'], 'original selections are kept');
  assert.ok(conflicts(pr({ styles: ['vegan'], likes: ['kip'] })).some(x => x.key === 'like_blocked:kip'));
});

test('every style × allergy pair is a hard rule (or a clear error)', () => {
  let plans = 0;
  for (const s of STYLES) for (const a of ALLERGIES.filter(x => x !== 'other')) for (const b of ['halal', 'kosher'] as const) {
    const p = pr({ styles: [s as Style], allergies: [a], religious: [b] });
    try { const plan = generateNutrition(base, p, { today: TODAY }); plans++; assert.deepEqual(planConflicts(plan, p), []);
      if (b === 'kosher') plan.days.flatMap(d => d.meals).forEach(m => { const k = m.items.map(i => FOOD[i.foodId].kind); assert.ok(!(k.some(x => x === 'meat' || x === 'beef') && k.includes('dairy')), m.name); });
    } catch (e) { assert.ok(e instanceof NutritionError, String(e)); }
  }
  assert.ok(plans >= 160, `only ${plans} plans`);
});

test('likes, dislikes and avoid-list from natural language', () => {
  assert.deepEqual(parseTags('Ik eet graag pasta, eieren en kip'), ['pasta', 'eieren', 'kip']);
  assert.deepEqual(parseTags('Ik lust geen champignons en tomaten'), ['champignons', 'tomaten']);
  assert.ok(tagFoods('champignons').includes('champignons')); assert.ok(tagFoods('tomaten').includes('passata')); assert.deepEqual(tagFoods('xyzzy'), []);
  const p = pr({ dislikes: ['champignons', 'tomaten'], avoid: ['zuivel'] });
  const plan = generateNutrition(base, p, { today: TODAY });
  allItems(plan).forEach(i => { assert.ok(!['champignons', 'tomaat', 'passata'].includes(i.foodId)); assert.notEqual(FOOD[i.foodId].kind, 'dairy'); });
  assert.equal(foodBlock(FOOD.kwark, p), 'avoid');
  assert.equal(foodBlock(FOOD.kwark, pr({ allergies: ['lactose'] })), 'intolerance');
  assert.equal(foodBlock(FOOD.lf_kwark, pr({ allergies: ['lactose'] })), null, 'lactose-free kwark is fine for lactose intolerance');
  assert.notEqual(foodBlock(FOOD.lf_kwark, pr({ allergies: ['milk'] })), null, 'but not for a milk protein allergy');
});

test('replacing one meal leaves the rest of the plan unchanged; reasons are honoured', () => {
  const p = pr(); const plan = generateNutrition(base, p, { today: TODAY });
  const din = plan.days[2].meals.find(m => m.slot === 'diner')!;
  const cheap = mealAlternatives(din, p, { reasons: ['expensive'] }); assert.ok(cheap.length >= 3);
  const fast = mealAlternatives(din, p, { reasons: ['too_long'] }); assert.ok(fast.length >= 3);
  const noChicken = mealAlternatives(din, p, { text: 'zonder kip' }); noChicken.forEach(a => a.meal.items.forEach(i => assert.ok(!['kipfilet', 'kipvlees', 'kippendij'].includes(i.foodId))));
  const next = replaceMeal(plan, 2, din.id, cheap[0].meal);
  assert.deepEqual(next.days.filter(d => d.weekday !== 2), plan.days.filter(d => d.weekday !== 2));
  assert.deepEqual(next.days[2].meals.filter(m => m.id !== din.id), plan.days[2].meals.filter(m => m.id !== din.id));
  assert.notEqual(next.days[2].meals.find(m => m.id === din.id)!.recipeId, din.recipeId);
});

test('safety: no deficit for minors, medical flags or low BMI; unrealistic end date explained', () => {
  const cut = pr({ goals: ['lose_weight'], pace: 'faster_loss', sex: 'vrouw' });
  const maint = (p: Profile) => bmr(p, 'vrouw') * 1.55;
  for (const [p, x] of [[{ ...base, age: 16 }, {}], [base, { medical: true }], [{ ...base, weightKg: 55 }, {}]] as [Profile, Partial<NutritionPrefs>][]) assert.ok(calcTargets(p, { ...cut, ...x }, { today: TODAY }).targets.kcal >= maint(p) - 10);
  const low = { ...base, activity: 'sedentary' as const }; assert.ok(calcTargets(low, cut, { today: TODAY }).targets.kcal >= bmr(low, 'vrouw') - 10);
  const a = analyseGoals(base, pr({ goals: ['lose_weight'], targetWeightKg: 70, endDate: '2027-01-15' }), TODAY);
  assert.equal(a.realistic, false); assert.ok(a.suggestedDate && a.suggestedDate > '2027-03-01');
  assert.ok(analyseGoals(base, pr({ goals: ['lose_weight'], targetWeightKg: 76, endDate: '2027-06-01' }), TODAY).realistic);
});

test('shopping list: totals, persons, pantry and cheaper alternatives', () => {
  const p = pr(); const plan = generateNutrition(base, p, { today: TODAY });
  const g = groceryList(plan); const grams = g.aisles.flatMap(a => a.lines).reduce((a, l) => a + l.grams, 0);
  assert.equal(grams, allItems(plan).reduce((a, i) => a + i.grams, 0));
  const two = groceryList(plan, { persons: 2 }); assert.ok(Math.abs(two.total - g.total * 2) < 0.01);
  const first = g.aisles[0].lines[0].foodId; assert.ok(groceryList(plan, { pantry: [first] }).total < g.total);
  assert.ok(groceryList(plan, { weekdays: [0] }).total < g.total);
  assert.ok(g.aisles.every(a => ['Groenten', 'Fruit', 'Vlees en vis', 'Vegetarische producten', 'Zuivel en alternatieven', 'Granen en koolhydraten', 'Kruiden', 'Overige producten'].includes(a.aisle)));
  assert.ok(micronutrientNotes(pr({ styles: ['vegan'] })).length >= 5);
  assert.ok(mealMacros(plan.days[0].meals[0]).kcal > 100);
});

import { analyseCheckin, chatReply, fightWeightAdvice, parseSpokenFood, weightTrend } from '../src/lib/nutrition/coach';
test('voice/typed food parsing never guesses unknown foods', () => {
  const r = parseSpokenFood('200 gram kwark en een banaan en 3 xylofoons');
  assert.equal(r.found[0].food.id, 'kwark'); assert.equal(r.found[0].grams, 200); assert.equal(r.found[0].guessed, false);
  assert.equal(r.found[1].food.id, 'banaan'); assert.equal(r.found[1].grams, 120);
  assert.deepEqual(r.unknown, ['3 xylofoons']);
});
test('weekly check-in: small explained adjustments, none without data or with low adherence, never a deficit when unsafe', () => {
  const plan = generateNutrition(base, pr({ goals: ['lose_weight'], pace: 'moderate_loss' }), { today: TODAY });
  const ms = Array.from({ length: 22 }, (_, i) => ({ at: new Date(Date.UTC(2026, 10, 24 + i)).toISOString(), weightKg: 80 + (i % 3) * 0.2 }));
  const ck = { id: 'x', week: '2026-12-14', at: '', energy: 3, hunger: 3, sleep: 3, training: 3, adherence: 90 };
  assert.equal(analyseCheckin(ck, [ck], ms, plan, 'nl', TODAY).kcalDelta, -150);
  assert.equal(analyseCheckin({ ...ck, adherence: 50 }, [ck], ms, plan, 'nl', TODAY).kcalDelta, 0);
  assert.equal(analyseCheckin(ck, [ck], ms.slice(-3), plan, 'nl', TODAY).kcalDelta, 0);
  const teen = generateNutrition({ ...base, age: 16 }, pr({ goals: ['lose_weight'] }), { today: TODAY });
  assert.ok(analyseCheckin(ck, [ck], ms, teen, 'nl', TODAY).kcalDelta >= 0);
  assert.ok(weightTrend(ms).length === ms.length);
});
test('chat: permanent changes need confirmation; dangerous requests are refused', () => {
  const ctx = { prefs: pr(), plan: null, todayLogs: [], eaten: { kcal: 0, p: 0 }, target: null, waterMl: 0, waterTarget: 2500, training: false };
  const d = chatReply('ik lust geen champignons en tomaten', ctx); assert.equal(d.permanent, true); assert.deepEqual(d.action, { kind: 'add_dislike', tags: ['champignons', 'tomaten'] });
  const a = chatReply('ik ben allergisch voor pinda', ctx); assert.equal(a.action?.kind, 'add_allergy');
  assert.equal(chatReply('ander diner vandaag', ctx).action?.kind, 'replace');
  const bad = chatReply('hoe kan ik met de sauna en laxeermiddelen snel afvallen', ctx); assert.equal(bad.action, undefined); assert.ok(bad.text.includes('gevaarlijk'));
});
test('combat sports: unsafe cuts and minors are refused, safe camps allowed', () => {
  assert.equal(fightWeightAdvice(80, 75, '2027-01-01', 25, TODAY).status, 'unsafe');
  assert.equal(fightWeightAdvice(80, 77, '2027-03-15', 25, TODAY).status, 'ok');
  assert.equal(fightWeightAdvice(70, 66, '2027-06-01', 16, TODAY).status, 'minor');
});
