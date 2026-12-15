// Rule-based nutrition coach logic: spoken/typed food parsing, weekly check-in analysis, chat intents and safe
// weight management for combat sports. Pure functions — runs on the device, nothing is sent anywhere.
import { FOOD, FOODS, type Food } from './foods';
import { tagFoods, type Allergy, type NutritionPrefs } from './prefs';
import type { Lang, NutritionPlan } from './index';
import type { Checkin, FoodLog } from './state';

const tx = (lang: Lang) => (nl: string, en: string) => (lang === 'en' ? en : nl);
const NUM: Record<string, number> = { een: 1, één: 1, a: 1, an: 1, one: 1, twee: 2, two: 2, drie: 3, three: 3, vier: 4, four: 4, vijf: 5, five: 5, half: 0.5, halve: 0.5, anderhalf: 1.5 };

export interface ParsedFood { text: string; food: Food; grams: number; guessed: boolean }
/** "200 gram kwark en een banaan" → [{kwark 200 g}, {banaan 120 g}]. Unknown words are returned separately, never guessed. */
export function parseSpokenFood(text: string): { found: ParsedFood[]; unknown: string[] } {
  const parts = text.toLowerCase().replace(/[.!?]/g, '').split(/,|\s+(?:en|and|met|with|plus)\s+/).map(s => s.trim()).filter(Boolean);
  const found: ParsedFood[] = [], unknown: string[] = [];
  for (const part of parts) {
    let rest = part.replace(/^(ik heb|i had|i ate|gegeten|ik at)\s+/, '');
    let grams: number | null = null, count: number | null = null;
    const g = rest.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|grams|ml|milliliter)\b/);
    if (g) { grams = parseFloat(g[1].replace(',', '.')); rest = rest.replace(g[0], ' '); }
    else {
      const n = rest.match(/^(\d+(?:[.,]\d+)?|[a-zéë]+)\s+/);
      if (n) { const v = /^\d/.test(n[1]) ? parseFloat(n[1].replace(',', '.')) : NUM[n[1]]; if (v) { count = v; rest = rest.slice(n[0].length); } }
    }
    rest = rest.replace(/\b(stuks?|stuk|plakjes?|plak|sneetjes?|sneetje|bakje|schaaltje|glas|glazen|kom|bowl|portie|portion)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const ids = tagFoods(rest); const food = ids.length ? FOOD[ids[0]] : FOODS.find(f => f.name.toLowerCase() === rest);
    if (!food) { unknown.push(part); continue; }
    const guessed = grams == null && !(count != null && food.piece);
    const w = grams ?? (count != null ? count * (food.piece ?? 100) : food.piece ?? 100);
    found.push({ text: part, food, grams: Math.round(w), guessed });
  }
  return { found, unknown };
}

/** Trend weight with an exponential moving average (less noise from water and food in the gut). */
export function weightTrend(ms: { at: string; weightKg: number }[], alpha = 0.25): { at: string; raw: number; trend: number }[] {
  const s = [...ms].sort((a, b) => a.at.localeCompare(b.at)); let tr = s[0]?.weightKg ?? 0;
  return s.map((m, i) => { tr = i ? tr + alpha * (m.weightKg - tr) : m.weightKg; return { at: m.at.slice(0, 10), raw: m.weightKg, trend: Math.round(tr * 10) / 10 }; });
}

export interface CheckinAdvice { kcalDelta: number; reason: string; notes: string[] }
/** Weekly check-in: compares the trend with the plan's pace and proposes a small, explained adjustment (or none). */
export function analyseCheckin(c: Checkin, history: Checkin[], ms: { at: string; weightKg: number }[], plan: NutritionPlan | null, lang: Lang = 'nl', today = new Date().toISOString().slice(0, 10)): CheckinAdvice {
  const t = tx(lang), notes: string[] = [];
  const tr = weightTrend(ms.filter(m => m.at.slice(0, 10) >= addDays(today, -28)));
  const span = tr.length >= 2 ? (new Date(tr[tr.length - 1].at).getTime() - new Date(tr[0].at).getTime()) / 6048e5 : 0;
  const perWeek = span >= 1.5 ? (tr[tr.length - 1].trend - tr[0].trend) / span : null;
  const expected = plan?.analysis.weeklyKg ?? 0, dir = plan?.analysis.direction ?? 'maintain', safe = (plan?.analysis.safety.length ?? 0) > 0;
  let kcalDelta = 0, reason = t('Je zit op koers: geen aanpassing nodig.', 'You are on track: no change needed.');
  if (perWeek == null) reason = t('Nog te weinig gewichtsmetingen (minimaal 2 weken) om een trend te zien. Weeg je 2–3 keer per week, ’s ochtends na het toiletbezoek.', 'Not enough weigh-ins yet (at least 2 weeks) to see a trend. Weigh 2–3 times a week, in the morning after the toilet.');
  else if (c.adherence < 70) reason = t(`Je volgde het plan ongeveer ${c.adherence}% van de tijd. Eerst het huidige plan beter volhouden, dan pas aanpassen. Wat maakte het lastig?`, `You followed the plan about ${c.adherence}% of the time. Let's stick to the current plan better first before changing it. What made it hard?`);
  else if ((dir === 'loss' || dir === 'recomp') && !safe) {
    const w = plan ? Math.abs(expected) : 0.4;
    if (perWeek > -w * 0.4 && history.length >= 1) { kcalDelta = -150; reason = t(`Je trendgewicht daalt ${Math.abs(perWeek).toFixed(2)} kg/week, minder dan gepland (${w} kg). Voorstel: 150 kcal per dag minder, vooral uit koolhydraten/vet op rustdagen.`, `Your trend weight drops ${Math.abs(perWeek).toFixed(2)} kg/week, less than planned (${w} kg). Proposal: 150 kcal less per day, mostly from carbs/fat on rest days.`); }
    else if (-perWeek > Math.max(w * 1.6, 0.9)) { kcalDelta = 150; reason = t(`Je valt ${Math.abs(perWeek).toFixed(2)} kg/week af: sneller dan verstandig. Voorstel: 150 kcal per dag extra om spiermassa en energie te sparen.`, `You are losing ${Math.abs(perWeek).toFixed(2)} kg/week: faster than sensible. Proposal: 150 kcal more per day to protect muscle and energy.`); }
  } else if (dir === 'gain') {
    if (perWeek < Math.max(0.05, expected * 0.4) && history.length >= 1) { kcalDelta = 150; reason = t(`Je trendgewicht stijgt nauwelijks (${perWeek.toFixed(2)} kg/week). Voorstel: 150 kcal per dag extra.`, `Your trend weight barely rises (${perWeek.toFixed(2)} kg/week). Proposal: 150 kcal more per day.`); }
    else if (perWeek > expected * 2 + 0.2) { kcalDelta = -100; reason = t('Je komt sneller aan dan gepland; dat is vaker vet dan spier. Voorstel: 100 kcal per dag minder.', 'You are gaining faster than planned; that is more often fat than muscle. Proposal: 100 kcal less per day.'); }
  } else if (Math.abs(perWeek) > 0.35) { kcalDelta = perWeek > 0 ? -100 : 100; reason = t(`Je gewicht verandert ${perWeek.toFixed(2)} kg/week terwijl je doel behouden is. Voorstel: ${kcalDelta > 0 ? '+' : ''}${kcalDelta} kcal per dag.`, `Your weight changes ${perWeek.toFixed(2)} kg/week while your goal is maintenance. Proposal: ${kcalDelta > 0 ? '+' : ''}${kcalDelta} kcal per day.`); }
  if (c.hunger >= 4 && c.energy <= 2 && kcalDelta <= 0) { notes.push(t('Veel honger en weinig energie: kies meer volume (groente, peulvruchten, eiwit) en overweeg een kleiner tekort.', 'Very hungry with low energy: choose more volume (vegetables, legumes, protein) and consider a smaller deficit.')); if (kcalDelta < 0) kcalDelta = 0; }
  if (c.sleep <= 2) notes.push(t('Slecht slapen vergroot honger en verlaagt herstel. Probeer vaste bedtijden en cafeïne vóór 14:00.', 'Poor sleep increases hunger and lowers recovery. Try fixed bedtimes and caffeine before 2 pm.'));
  if (c.training <= 2) notes.push(t('Training voelde zwaar: eet op trainingsdagen een koolhydraatrijke maaltijd 2–3 uur vooraf.', 'Training felt hard: on training days eat a carb-rich meal 2–3 hours before.'));
  if (c.digestion != null && c.digestion <= 2) notes.push(t('Spijsverteringsklachten: verhoog vezels geleidelijk en drink voldoende. Bij aanhoudende klachten: huisarts.', 'Digestive complaints: increase fibre gradually and drink enough. If complaints persist: see your GP.'));
  if (safe && kcalDelta < 0) kcalDelta = 0;
  return { kcalDelta, reason, notes };
}
const addDays = (iso: string, d: number) => { const x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };

// ───────────────────────── chat intents ─────────────────────────
export type ChatAction =
  | { kind: 'add_dislike'; tags: string[] } | { kind: 'add_like'; tags: string[] } | { kind: 'add_allergy'; allergy: Allergy | null; tag: string }
  | { kind: 'lifestyle'; value: 'cheap' | 'quick' | 'mealprep' } | { kind: 'replace'; slot: 'ontbijt' | 'lunch' | 'diner' | 'tussendoor' } | { kind: 'regenerate' };
export interface ChatReply { text: string; action?: ChatAction; permanent?: boolean }
const ALLERGY_WORDS: [RegExp, Allergy][] = [[/pinda/, 'peanut'], [/noot|noten|nuts?/, 'nuts'], [/gluten|coeliakie|celiac/, 'celiac'], [/lactose/, 'lactose'], [/melk|milk|zuivel|dairy/, 'milk'], [/soja|soy/, 'soy'], [/\bei\b|eieren|eggs?/, 'egg'], [/schaal|garnal|shellfish|shrimp/, 'shellfish'], [/\bvis\b|fish/, 'fish'], [/sesam/, 'sesame']];
export function chatReply(msg: string, ctx: { prefs: NutritionPrefs; plan: NutritionPlan | null; todayLogs: FoodLog[]; eaten: { kcal: number; p: number }; target: { kcal: number; p: number } | null; waterMl: number; waterTarget: number; training: boolean }, lang: Lang = 'nl'): ChatReply {
  const t = tx(lang), m = msg.toLowerCase().trim();
  const words = (re: RegExp) => { const x = m.match(re); return x ? x[1].split(/,|\s+(?:en|of|and|or)\s+/).map(s => s.trim()).filter(Boolean) : []; };
  if (/snel afvallen|crash ?di|uitdrog|sauna|zweetpak|laxeer|laxative|overgeven|purge|braken|niet meer eten|stop(pen)? met eten/.test(m))
    return { text: t('Snel gewicht verliezen via uithongeren, uitdrogen, sauna’s of laxeermiddelen is gevaarlijk en dat help ik niet plannen. Een veilig tempo is maximaal ongeveer 1% van je gewicht per week. Als eten of je gewicht je veel zorgen geeft, praat dan met je huisarts; voor steun rond eten kun je ook terecht bij Proud2Bme.', 'Losing weight fast through starving, dehydration, saunas or laxatives is dangerous and I won\'t help plan it. A safe pace is at most about 1% of body weight per week. If food or weight worries you a lot, please talk to your GP.') };
  const allergic = m.match(/allergisch (?:voor|aan)\s+(.+)|allergic to\s+(.+)|(?:intolerant|ik kan niet tegen)\s+(?:voor\s+)?(.+)/);
  if (allergic) { const tag = (allergic[1] ?? allergic[2] ?? allergic[3]).trim(); const a = ALLERGY_WORDS.find(([re]) => re.test(tag))?.[1] ?? null;
    return { text: t(`Wil je “${tag}” vastleggen als allergie/intolerantie? Dan komt het nooit meer in je plan en maak ik een nieuw plan.`, `Do you want to save “${tag}” as an allergy/intolerance? It will never appear in your plan again and I'll make a new plan.`), action: { kind: 'add_allergy', allergy: a, tag }, permanent: true }; }
  const dis = words(/(?:ik lust geen|ik eet geen|ik hou niet van|ik houd niet van|geen zin in|i don'?t like|i don'?t eat|no more)\s+(.+)/);
  if (dis.length) return { text: t(`Zal ik ${dis.join(', ')} toevoegen aan “Lust ik niet”? Dat geldt voor alle toekomstige plannen.`, `Shall I add ${dis.join(', ')} to “Dislikes”? That applies to all future plans.`), action: { kind: 'add_dislike', tags: dis }, permanent: true };
  const like = words(/(?:ik eet graag|ik hou van|ik houd van|ik lust graag|i like|i love)\s+(.+)/);
  if (like.length) return { text: t(`Zal ik ${like.join(', ')} opslaan als favoriet? Ik kies die dan vaker.`, `Shall I save ${like.join(', ')} as favourites? I'll choose them more often.`), action: { kind: 'add_like', tags: like }, permanent: true };
  const slot = /ontbijt|breakfast/.test(m) ? 'ontbijt' : /lunch/.test(m) ? 'lunch' : /diner|avondeten|dinner/.test(m) ? 'diner' : /snack|tussendoor/.test(m) ? 'tussendoor' : null;
  if (slot && /(vervang|ander|wissel|replace|swap|change|iets anders)/.test(m)) return { text: t('Ik laat je een paar alternatieven zien met dezelfde energie. De rest van je plan blijft hetzelfde.', 'Here are a few alternatives with the same energy. The rest of your plan stays the same.'), action: { kind: 'replace', slot } };
  if (/(goedkoper|budget|te duur|cheaper|expensive)/.test(m)) return { text: t('Zal ik je plan voortaan op budget afstemmen (goedkopere eiwitbronnen zoals eieren, kwark, peulvruchten en kip)?', 'Shall I tune your plan for budget from now on (cheaper protein such as eggs, quark, legumes and chicken)?'), action: { kind: 'lifestyle', value: 'cheap' }, permanent: true };
  if (/(sneller|weinig tijd|geen tijd|quick|no time|faster)/.test(m)) return { text: t('Zal ik vaker snelle maaltijden (≤ 10–15 min) kiezen?', 'Shall I choose quick meals (≤ 10–15 min) more often?'), action: { kind: 'lifestyle', value: 'quick' }, permanent: true };
  if (/(meal ?prep|vooruit koken|batch)/.test(m)) return { text: t('Zal ik meal-prep aanzetten? Dan kook je lunch en diner voor twee dagen tegelijk.', 'Shall I turn on meal prep? Then you cook lunch and dinner for two days at once.'), action: { kind: 'lifestyle', value: 'mealprep' }, permanent: true };
  if (/(nieuw plan|opnieuw|regenerate|new plan)/.test(m)) return { text: t('Zal ik een nieuw weekplan maken met je huidige voorkeuren?', 'Shall I make a new week plan with your current preferences?'), action: { kind: 'regenerate' }, permanent: true };
  if (/(hoeveel|nog|over|left|remaining).*(eiwit|protein|kcal|calorie|calorieën|energie)|(eiwit|protein|kcal).*(nog|left|over)/.test(m)) {
    if (!ctx.target) return { text: t('Er is nog geen plan, dus nog geen doel voor vandaag.', 'There is no plan yet, so no target for today.') };
    const k = Math.round(ctx.target.kcal - ctx.eaten.kcal), p = Math.round(ctx.target.p - ctx.eaten.p);
    return { text: t(`Vandaag nog ongeveer ${Math.max(0, k)} kcal en ${Math.max(0, p)} g eiwit${k < 0 ? ` (je zit ${-k} kcal boven je doel — geen probleem, morgen gewoon verder)` : ''}. Gebaseerd op wat je hebt gelogd.`, `About ${Math.max(0, k)} kcal and ${Math.max(0, p)} g protein left today${k < 0 ? ` (you are ${-k} kcal over — no problem, just carry on tomorrow)` : ''}. Based on what you logged.`) };
  }
  if (/(voor|vóór|before|pre).*(train|sport|boks|workout)/.test(m)) return { text: t('1,5–3 uur vooraf: een normale maaltijd met koolhydraten en wat eiwit (bijv. rijst met kip, havermout). 30–60 min vooraf alleen iets kleins en licht verteerbaars: banaan, rijstwafels, een paar dadels. Weinig vet en vezels vlak voor de training.', '1.5–3 hours before: a normal meal with carbs and some protein (e.g. rice with chicken, oats). 30–60 min before only something small and easy to digest: banana, rice cakes, a few dates. Little fat and fibre right before training.') };
  if (/(na|after|post).*(train|sport|boks|workout)/.test(m)) return { text: t('Binnen 1–2 uur na de training: 20–40 g eiwit met koolhydraten, bijv. kwark met banaan en havermout, een eiwitshake met fruit, of een maaltijd met rijst/aardappel en kip, vis of tofu. En drink goed bij.', 'Within 1–2 hours after training: 20–40 g protein with carbs, e.g. quark with banana and oats, a protein shake with fruit, or a meal with rice/potato and chicken, fish or tofu. And rehydrate.') };
  if (/(water|drink|dorst|thirst)/.test(m)) return { text: t(`Vandaag ${(ctx.waterMl / 1000).toFixed(1).replace('.', ',')} van ${(ctx.waterTarget / 1000).toFixed(1).replace('.', ',')} liter.${ctx.training ? ' Op trainingsdagen ongeveer 0,5–0,75 liter extra per uur training.' : ''}`, `Today ${(ctx.waterMl / 1000).toFixed(1)} of ${(ctx.waterTarget / 1000).toFixed(1)} litres.${ctx.training ? ' On training days about 0.5–0.75 litre extra per training hour.' : ''}`) };
  if (/(waarom|why|uitleg|explain)/.test(m) && ctx.plan) return { text: ctx.plan.rationale.slice(0, 4).join(' ') };
  if (/(supplement|vitamine|b12|ijzer|iron|creatine)/.test(m)) return { text: (ctx.plan?.micronutrients ?? []).join(' ') + ' ' + t('Supplementen alleen in overleg met huisarts of (sport)diëtist, zeker bij medicijngebruik of als je jonger dan 18 bent.', 'Supplements only after talking to your GP or (sports) dietitian, especially with medication or if you are under 18.') };
  if (/(zwanger|pregnan|diabet|nier|kidney|eetstoornis|eating disorder|medicijn|medication)/.test(m)) return { text: t('Bij zwangerschap, diabetes, nierziekte, een eetstoornis of medicijngebruik hoort voedingsadvies van je arts of een diëtist. Zet in je voorkeuren “medisch aandachtspunt” aan; dan rekent de app zonder tekort of overschot.', 'For pregnancy, diabetes, kidney disease, an eating disorder or medication, nutrition advice belongs with your doctor or a dietitian. Turn on “medical consideration” in your preferences; the app then uses no deficit or surplus.') };
  return { text: t('Ik kan helpen met: een maaltijd vervangen (“ander diner vandaag”), voorkeuren vastleggen (“ik lust geen champignons”, “ik ben allergisch voor pinda”), budget of snelle maaltijden, wat je nog mag eten vandaag, eten voor of na de training, water en uitleg over je plan.', 'I can help with: replacing a meal (“other dinner today”), saving preferences (“I don\'t like mushrooms”, “I\'m allergic to peanuts”), budget or quick meals, what\'s left today, eating before or after training, water and explaining your plan.') };
}

// ───────────────────────── combat sports: safe weight management ─────────────────────────
export interface FightAdvice { weeks: number; neededKg: number; perWeekPct: number; status: 'ok' | 'tight' | 'unsafe' | 'minor' | 'none'; text: string }
export function fightWeightAdvice(weightKg: number, classKg: number | undefined, fightDate: string | undefined, age: number, today: string, lang: Lang = 'nl'): FightAdvice {
  const t = tx(lang);
  if (!classKg || !fightDate) return { weeks: 0, neededKg: 0, perWeekPct: 0, status: 'none', text: t('Vul je gewichtsklasse en wedstrijddatum in voor een veilig schema.', 'Fill in your weight class and fight date for a safe schedule.') };
  const weeks = Math.max(0, (new Date(fightDate + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 6048e5);
  const neededKg = Math.round((weightKg - classKg) * 10) / 10, perWeekPct = weeks > 0 ? Math.round(((neededKg / weeks) / weightKg) * 1000) / 10 : neededKg > 0 ? 100 : 0;
  if (age < 18) return { weeks, neededKg, perWeekPct, status: 'minor', text: t('Jonger dan 18: geen gewicht “snijden”. Vecht in de klasse die past bij je huidige gewicht en laat gewichtsvragen begeleiden door coach, ouders en een sportarts.', 'Under 18: no weight cutting. Compete in the class that fits your current weight and have weight questions guided by your coach, parents and a sports physician.') };
  if (neededKg <= 0) return { weeks, neededKg, perWeekPct, status: 'ok', text: t('Je zit al op of onder je klasse: eet op onderhoudsniveau en focus op prestatie en herstel.', 'You are already at or below your class: eat at maintenance and focus on performance and recovery.') };
  if (perWeekPct > 1 || neededKg / weightKg > 0.06) return { weeks, neededKg, perWeekPct, status: 'unsafe', text: t(`Je moet ${neededKg} kg kwijt in ${weeks.toFixed(1)} weken (${perWeekPct}% per week). Dat is niet veilig haalbaar zonder uitdroging. Kies een hogere gewichtsklasse of een latere wedstrijd en overleg met een sportdiëtist of sportarts. De app maakt geen plan met uitdrogen, sauna, zweetpakken of laxeermiddelen.`, `You need to lose ${neededKg} kg in ${weeks.toFixed(1)} weeks (${perWeekPct}% per week). That is not safely achievable without dehydration. Choose a higher weight class or a later fight and consult a sports dietitian or sports physician. The app never plans dehydration, saunas, sweat suits or laxatives.`) };
  return { weeks, neededKg, perWeekPct, status: perWeekPct > 0.7 ? 'tight' : 'ok', text: t(`${neededKg} kg in ${weeks.toFixed(1)} weken (${perWeekPct}% per week): ${perWeekPct > 0.7 ? 'krap maar haalbaar met een gelijkmatig tekort' : 'goed haalbaar'}. Plan het tekort over de hele kamp en zorg dat je de laatste week al vrijwel op gewicht bent.`, `${neededKg} kg in ${weeks.toFixed(1)} weeks (${perWeekPct}% per week): ${perWeekPct > 0.7 ? 'tight but achievable with a steady deficit' : 'well achievable'}. Spread the deficit across the whole camp and be practically on weight by the final week.`) };
}
export const FIGHT_PHASE_TEXT = (phase: 'off' | 'camp' | 'fight_week' | 'fight_day' | 'recovery', lang: Lang = 'nl'): string[] => {
  const t = tx(lang);
  return {
    off: [t('Buiten het seizoen: eet op onderhoud of een klein overschot, werk aan kracht en blijf binnen ongeveer 5–8% van je wedstrijdgewicht.', 'Off-season: eat at maintenance or a small surplus, build strength and stay within about 5–8% of fight weight.')],
    camp: [t('Kamp: eiwit 1,8–2,2 g/kg, koolhydraten afgestemd op de trainingen (meer op sparringdagen), een eventueel tekort klein en gelijkmatig.', 'Camp: protein 1.8–2.2 g/kg, carbs matched to training (more on sparring days), any deficit small and steady.'), t('Eet 2–3 uur vóór sparring een koolhydraatrijke maaltijd en binnen 1–2 uur erna eiwit + koolhydraten.', 'Eat a carb-rich meal 2–3 hours before sparring and protein + carbs within 1–2 hours after.')],
    fight_week: [t('Wedstrijdweek: alleen bekende maaltijden, normaal blijven drinken. Je hoort hier al vrijwel op gewicht te zijn.', 'Fight week: only familiar meals, keep drinking normally. You should already be practically on weight.'), t('Iets minder vezels in de laatste 1–2 dagen kan maag-darmgevoel verminderen — alleen als je dit eerder hebt getest, en bij voorkeur onder begeleiding van een sportdiëtist.', 'Slightly less fibre in the last 1–2 days can reduce gut discomfort — only if you tested it before, preferably with a sports dietitian.')],
    fight_day: [t('Na de weging: drink en eet rustig bij met water/ORS en koolhydraatrijke, bekende maaltijden.', 'After weigh-in: rehydrate and refuel calmly with water/ORS and carb-rich, familiar meals.'), t('3–4 uur vóór de partij een maaltijd, 1 uur ervoor eventueel een kleine snack (banaan, rijstwafel). Niets nieuws uitproberen.', 'A meal 3–4 hours before the bout, optionally a small snack 1 hour before (banana, rice cake). Don\'t try anything new.')],
    recovery: [t('Herstel: terug naar onderhoud, ruim eiwit en groente, goed slapen. Geen compenserend “eetfestijn”; gewoon regelmatig eten.', 'Recovery: back to maintenance, plenty of protein and vegetables, good sleep. No compensatory binge; just eat regularly.')],
  }[phase];
};
