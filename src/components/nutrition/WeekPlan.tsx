'use client';
import { useMemo, useState } from 'react';
import { FOOD, RECIPE, SLOT_LABEL, effectivePrefs, foodSwaps, mealAlternatives, mealFiber, mealMacros, mealPrice, mealTags, portion, replaceMeal, type Alternative, type Meal, type MealTag, type ReplaceReason } from '@/lib/nutrition';
import type { Weekday } from '@/lib/engine/types';
import { Check, Clock, Heart, RotateCcw } from '@/ui/icons';
import { Button, Chip, Sheet, cx, inputCls } from '@/ui/primitives';
import { ALLERGEN_L, REASON_L, TAG_L, lab } from './labels';
import { MacroLine, MicButton, MultiCards, Pill, Plate, Section, useL } from './NutUI';
import { Note } from './Intake';
import { useNutrition } from './useNutrition';

const DAYS: [string, string][] = [['Ma', 'Mon'], ['Di', 'Tue'], ['Wo', 'Wed'], ['Do', 'Thu'], ['Vr', 'Fri'], ['Za', 'Sat'], ['Zo', 'Sun']];
const REASONS: ReplaceReason[] = ['dislike', 'expensive', 'too_long', 'missing', 'not_hungry', 'more_protein', 'less_kcal', 'vegetarian', 'other'];

/** Tags the user asked for and this meal really has (only verified tags are shown). */
export function wantedTags(n: ReturnType<typeof useNutrition>['n']): Set<MealTag> {
  const p = n.prefs; if (!p) return new Set();
  const w = new Set<MealTag>();
  if (p.religious.includes('halal')) { w.add('halal'); w.add('halal_meat'); }
  if (p.religious.includes('kosher')) w.add('kosher_style');
  p.styles.forEach(s => { if (s === 'vegan' || s === 'vegetarian' || s === 'pescatarian') w.add(s); });
  p.needs.forEach(x => { if (['lactose_free', 'dairy_free', 'gluten_free', 'high_protein', 'high_fibre', 'low_carb', 'budget'].includes(x)) w.add(x as MealTag); });
  if (p.allergies.includes('lactose')) w.add('lactose_free'); if (p.allergies.includes('milk')) w.add('dairy_free');
  if (p.allergies.includes('celiac') || p.allergies.includes('gluten')) w.add('gluten_free');
  if (p.allergies.includes('nuts') || p.allergies.includes('peanut')) w.add('nut_free');
  if (p.lifestyle.includes('quick')) w.add('quick'); if (p.lifestyle.includes('mealprep')) w.add('mealprep'); if (p.lifestyle.includes('cheap')) w.add('budget');
  return w;
}

export function WeekPlan({ toast }: { toast: (m: string) => void }) {
  const L = useL(); const nu = useNutrition(); const { n, wd, locale } = nu;
  const [day, setDay] = useState<Weekday>(wd);
  const [open, setOpen] = useState<Meal | null>(null);
  const [replace, setReplace] = useState<Meal | null>(null);
  const plan = n.plan!; const d = plan.days.find(x => x.weekday === day) ?? plan.days[0];
  const tot = mealMacros({ items: d.meals.flatMap(m => m.items) });
  const price = d.meals.reduce((a, m) => a + mealPrice(m), 0) * plan.persons;
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">{plan.days.map(x => (
        <button key={x.weekday} onClick={() => setDay(x.weekday)} className={cx('shrink-0 w-12 h-14 rounded-2xl border flex flex-col items-center justify-center text-[12px] font-semibold', day === x.weekday ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/75')}>
          {DAYS[x.weekday][locale === 'en' ? 1 : 0]}<span className={cx('mt-1 size-1.5 rounded-full', x.training ? (day === x.weekday ? 'bg-ink' : 'bg-lime') : 'bg-transparent')} /></button>))}</div>
      <div className="p-4 rounded-[22px] bg-graphite border border-line space-y-1.5">
        <div className="flex items-center justify-between"><p className="text-[13px] font-semibold">{d.training ? L('Trainingsdag', 'Training day') : L('Rustdag', 'Rest day')}</p><Pill>{L('± €', '± €')}{price.toFixed(2).replace('.', locale === 'en' ? '.' : ',')}</Pill></div>
        <MacroLine {...tot} /><p className="text-[11.5px] text-white/50">{L('Doel', 'Target')}: {d.targets.kcal} kcal · {d.targets.p} g {L('eiwit', 'protein')} · {L('vezels', 'fibre')} ≥ {d.targets.fiber} g</p>
      </div>
      {d.meals.map(m => <MealCard key={m.id} m={m} onOpen={() => setOpen(m)} onReplace={() => setReplace(m)} training={d.training} />)}
      <p className="text-[11px] text-white/40">{L('Afbeeldingen zijn illustraties van de ingrediënten, geen foto’s. Voedingswaarden en prijzen zijn schattingen; het etiket is leidend.', 'Images are illustrations of the ingredients, not photos. Nutrition values and prices are estimates; the label is leading.')}</p>
      <MealSheet meal={open} onClose={() => setOpen(null)} training={d.training} onReplace={m => { setOpen(null); setReplace(m); }} />
      <ReplaceSheet meal={replace} day={day} onClose={() => setReplace(null)} toast={toast} />
    </div>
  );
}

function MealCard({ m, onOpen, onReplace, training }: { m: Meal; onOpen: () => void; onReplace: () => void; training: boolean }) {
  const L = useL(); const nu = useNutrition(); const { locale, n } = nu;
  const mm = mealMacros(m), rec = RECIPE[m.recipeId ?? ''];
  const want = wantedTags(n), tags = mealTags(m.items, rec).filter(t => want.has(t));
  const done = nu.todayLogs.some(l => l.planMealId === m.id);
  return (
    <div className="rounded-[22px] bg-graphite border border-line p-3.5 flex gap-3">
      <button onClick={onOpen} aria-label={m.name}><Plate items={m.items} size={78} label={L('Illustratie van ', 'Illustration of ') + m.name} /></button>
      <div className="flex-1 min-w-0 space-y-1.5">
        <p className="text-[11px] uppercase tracking-[0.12em] text-lime/90 font-semibold">{SLOT_LABEL(m.slot, locale)}{training && (m.slot === 'pre' || m.slot === 'post') ? ' · ⚡' : ''}</p>
        <button onClick={onOpen} className="text-left text-[15px] font-semibold leading-snug">{m.name}</button>
        <MacroLine {...mm} small />
        <div className="flex flex-wrap gap-1">{rec && <Pill><Clock size={11} className="mr-1" />{rec.minutes} min</Pill>}{tags.slice(0, 3).map(t => <Pill key={t} tone="lime">{lab(TAG_L, t, locale)}</Pill>)}</div>
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="soft" onClick={onReplace}><RotateCcw size={14} />{L('Vervangen', 'Replace')}</Button>
          {nu.n.plan && nu.dayPlan?.meals.some(x => x.id === m.id) && <Button size="sm" variant={done ? "ghost" : "soft"} disabled={done} onClick={() => nu.logMeal(m)}><Check size={14} />{done ? L('Gegeten', 'Eaten') : L('Gegeten?', 'Eaten?')}</Button>}
        </div>
      </div>
    </div>
  );
}

function MealSheet({ meal, onClose, training, onReplace }: { meal: Meal | null; onClose: () => void; training: boolean; onReplace: (m: Meal) => void }) {
  const L = useL(); const nu = useNutrition(); const { locale, n } = nu;
  if (!meal) return <Sheet open={false} onClose={onClose}><span /></Sheet>;
  const rec = RECIPE[meal.recipeId ?? '']; const mm = mealMacros(meal);
  const allergens = [...new Set(meal.items.flatMap(i => FOOD[i.foodId]?.allergens ?? []))];
  const want = wantedTags(n), tags = mealTags(meal.items, rec);
  const fits = tags.filter(t => want.has(t)).map(t => lab(TAG_L, t, locale));
  const why = [
    fits.length ? L(`Past bij je wensen: ${fits.join(', ')}.`, `Matches your needs: ${fits.join(', ')}.`) : null,
    L(`${Math.round(mm.p)} g eiwit, ${Math.round(mealFiber(meal))} g vezels.`, `${Math.round(mm.p)} g protein, ${Math.round(mealFiber(meal))} g fibre.`),
    meal.slot === 'pre' ? L('Licht verteerbaar met snelle koolhydraten voor energie tijdens de training.', 'Easy to digest with fast carbs for energy during training.') : meal.slot === 'post' ? L('Eiwit en koolhydraten voor herstel na de training.', 'Protein and carbs for recovery after training.') : training ? L('Trainingsdag: porties met wat extra koolhydraten.', 'Training day: portions with some extra carbs.') : null,
    n.prefs?.likes.length && meal.items.some(i => n.prefs!.likes.some(l => l.length > 2 && FOOD[i.foodId].name.toLowerCase().includes(l.toLowerCase().replace(/en$|s$/, '')))) ? L('Bevat iets wat je graag eet.', 'Contains something you like.') : null,
    rec?.prep ? L('Geschikt om vooruit te koken.', 'Good for cooking ahead.') : null,
  ].filter(Boolean) as string[];
  const pr = n.prefs ? effectivePrefs(n.prefs) : null;
  return (
    <Sheet open onClose={onClose} title={meal.name} full>
      <div className="space-y-5 pb-4">
        <div className="flex items-center gap-4"><Plate items={meal.items} size={130} label={L('Illustratie', 'Illustration')} /><div className="space-y-1.5"><MacroLine {...mm} /><p className="text-[12px] text-white/55">{rec ? `${rec.minutes} min · ` : ''}± €{(mealPrice(meal) * (n.plan?.persons ?? 1)).toFixed(2).replace('.', locale === 'en' ? '.' : ',')}{(n.plan?.persons ?? 1) > 1 ? ` (${n.plan!.persons} ${L('pers.', 'ppl')})` : ''}</p><p className="text-[10.5px] text-white/35">{L('Illustratie, geen foto', 'Illustration, not a photo')}</p></div></div>
        <div className="flex flex-wrap gap-1.5">{tags.map(t => <Pill key={t} tone={want.has(t) ? 'lime' : 'default'}>{lab(TAG_L, t, locale)}</Pill>)}</div>
        {tags.includes('halal_meat') && <p className="text-[12px] text-white/55">{L('Halal als je vlees met een halal-keurmerk gebruikt; dat kan de app niet controleren.', 'Halal when you use meat with a halal certification; the app cannot verify that.')}</p>}
        <Section title={L('Waarom dit bij je past', 'Why this fits you')}><ul className="space-y-1 text-[13.5px] text-white/80">{why.map((w, i) => <li key={i}>• {w}</li>)}</ul></Section>
        <Section title={L('Ingrediënten', 'Ingredients')}><ul className="divide-y divide-line">{meal.items.map(i => { const sw = pr ? foodSwaps(i.foodId, pr) : []; return (
          <li key={i.foodId} className="py-2 flex justify-between gap-3 text-[13.5px]"><span>{FOOD[i.foodId]?.name}{sw.length ? <span className="block text-[11.5px] text-white/45">{L('of', 'or')}: {sw.slice(0, 3).map(s => s.name).join(', ')}</span> : null}</span><span className="text-white/60 tabular-nums shrink-0">{portion(i.foodId, i.grams)}</span></li>); })}</ul></Section>
        {rec?.steps ? <Section title={L('Bereiding', 'Method')}><ol className="space-y-2">{rec.steps.map((s, i) => <li key={i} className="flex gap-3 text-[13.5px] text-white/85"><span className="font-display text-lime font-bold">{i + 1}</span>{s}</li>)}</ol></Section>
          : rec && <Section title={L('Bereiding', 'Method')}><p className="text-[13.5px] text-white/85">{rec.how}</p></Section>}
        <Section title={L('Allergenen', 'Allergens')}><p className="text-[13.5px] text-white/80">{allergens.length ? allergens.map(a => lab(ALLERGEN_L, a, locale)).join(', ') : L('Geen van de 9 hoofdallergenen in de ingrediënten.', 'None of the 9 main allergens in the ingredients.')} {L('Controleer altijd het etiket.', 'Always check the label.')}</p></Section>
        {locale === 'en' && <p className="text-[11.5px] text-white/45">Recipe and ingredient names are in Dutch.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="soft" onClick={() => onReplace(meal)}><RotateCcw size={15} />{L('Vervangen', 'Replace')}</Button>
          {rec && <Button variant="soft" onClick={async () => { const liked = n.memory.liked.includes(rec.id); await nu.saveNutrition({ memory: { ...n.memory, liked: liked ? n.memory.liked.filter(x => x !== rec.id) : [...n.memory.liked, rec.id] } }); }}>
            <Heart size={15} fill={n.memory.liked.includes(rec.id) ? 'currentColor' : 'none'} />{n.memory.liked.includes(rec.id) ? L('Favoriet', 'Favourite') : L('Vaker kiezen', 'Choose more')}</Button>}
        </div>
      </div>
    </Sheet>
  );
}

function ReplaceSheet({ meal, day, onClose, toast }: { meal: Meal | null; day: Weekday; onClose: () => void; toast: (m: string) => void }) {
  const L = useL(); const nu = useNutrition(); const { n, locale } = nu;
  const [reasons, setReasons] = useState<ReplaceReason[]>([]), [text, setText] = useState(''), [missing, setMissing] = useState<string[]>([]);
  const [never, setNever] = useState(false);
  const alts: Alternative[] = useMemo(() => meal && n.prefs ? mealAlternatives(meal, n.prefs, { reasons, missing, text, memory: n.memory, lang: locale, limit: 5 }) : [], [meal, n.prefs, reasons, missing, text, n.memory, locale]);
  const close = () => { setReasons([]); setText(''); setMissing([]); setNever(false); onClose(); };
  const pick = async (a: Alternative) => {
    if (!meal || !n.plan) return;
    const rid = meal.recipeId; const mem = { ...n.memory, replaced: rid ? { ...n.memory.replaced, [rid]: (n.memory.replaced[rid] ?? 0) + 1 } : n.memory.replaced, banned: never && rid ? [...new Set([...n.memory.banned, rid])] : n.memory.banned,
      notes: reasons.length || text ? [...n.memory.notes, `${new Date().toISOString().slice(0, 10)}: ${meal.name} → ${a.meal.name} (${[...reasons.map(r => lab(REASON_L, r, locale)), text].filter(Boolean).join(', ')})`].slice(-50) : n.memory.notes };
    await nu.saveNutrition({ plan: replaceMeal(n.plan, day, meal.id, a.meal), memory: mem });
    toast(L('Maaltijd vervangen. De rest van je plan is ongewijzigd.', 'Meal replaced. The rest of your plan is unchanged.')); close();
  };
  return (
    <Sheet open={!!meal} onClose={close} title={L('Maaltijd vervangen', 'Replace meal')} full>
      {meal && <div className="space-y-5 pb-4">
        <p className="text-[13.5px] text-white/70">{meal.name}</p>
        <Section title={L('Waarom? (meerdere mogelijk)', 'Why? (several possible)')}><MultiCards options={REASONS} value={reasons} onChange={setReasons} label={k => lab(REASON_L, k, locale)} /></Section>
        {reasons.includes('missing') && <div className="flex flex-wrap gap-1.5">{meal.items.map(i => <Chip key={i.foodId} active={missing.includes(i.foodId)} onClick={() => setMissing(m => m.includes(i.foodId) ? m.filter(x => x !== i.foodId) : [...m, i.foodId])}>{FOOD[i.foodId].name}</Chip>)}</div>}
        <div className="flex gap-2"><input className={inputCls} value={text} onChange={e => setText(e.target.value)} placeholder={L('Eigen reden, bijv. “zonder kip”', 'Own reason, e.g. “without chicken”')} /><MicButton onText={t2 => setText(t2)} /></div>
        {(reasons.includes('less_kcal') || reasons.includes('not_hungry')) && <Note>{L('Een kleinere maaltijd verlaagt je dagtotaal. Eet je vaker te weinig, bespreek dat dan in de wekelijkse check-in.', 'A smaller meal lowers your daily total. If you often eat too little, mention it in the weekly check-in.')}</Note>}
        {meal.recipeId && <label className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={never} onChange={e => setNever(e.target.checked)} />{L('Dit gerecht nooit meer voorstellen', 'Never suggest this dish again')}</label>}
        <Section title={L('Alternatieven', 'Alternatives')}>
          {alts.map(a => { const mm = mealMacros(a.meal); return (
            <button key={a.meal.recipeId} onClick={() => pick(a)} className="w-full text-left p-3 rounded-2xl bg-graphite border border-line flex gap-3 items-center">
              <Plate items={a.meal.items} size={60} label={a.meal.name} />
              <div className="flex-1 min-w-0 space-y-1"><p className="font-semibold text-[14px]">{a.meal.name}</p><MacroLine {...mm} small />
                <div className="flex flex-wrap gap-1">{a.why.map(w => <Pill key={w} tone="lime">{w}</Pill>)}</div></div>
            </button>); })}
          {!alts.length && <p className="text-[13px] text-white/60">{L('Geen alternatief binnen je regels. Pas je voorkeuren aan of log zelf een maaltijd.', 'No alternative within your rules. Adjust your preferences or log a meal yourself.')}</p>}
        </Section>
        <p className="text-[11.5px] text-white/45">{L('Alleen deze maaltijd verandert; porties worden afgestemd op dezelfde energie.', 'Only this meal changes; portions are matched to the same energy.')}</p>
      </div>}
    </Sheet>
  );
}
