'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { ALLERGIES, EQUIPMENT, LIFESTYLE, NEEDS, NGOALS, PACES, RELIGIOUS, STYLES, analyseGoals, conflicts, defaultPrefs, type Allergy, type Conflict, type NutritionPrefs } from '@/lib/nutrition';
import { AlertTriangle, ChevronLeft, Info } from '@/ui/icons';
import { Button, Field, Segmented, Stepper, cx, inputCls } from '@/ui/primitives';
import { ALLERGY_L, EQUIP_L, GOAL_L, LIFE_L, NEED_L, PACE_L, REL_L, STYLE_L, lab } from './labels';
import { MultiCards, Section, TagInput, useL } from './NutUI';
import { useNutrition } from './useNutrition';

const LIKE_SUGG = ['kip', 'vis', 'eieren', 'rijst', 'pasta', 'aardappel', 'havermout', 'kwark', 'bonen', 'tofu', 'zalm', 'broccoli'];

export function Intake({ initial, onDone, onCancel }: { initial: NutritionPrefs | null; onDone: (p: NutritionPrefs) => void; onCancel?: () => void }) {
  const L = useL(); const { locale, profile, today } = useNutrition();
  const [p, setP] = useState<NutritionPrefs>(() => ({ ...defaultPrefs(), targetWeightKg: profile?.targetWeightKg, ...(initial ?? {}) }));
  const [step, setStep] = useState(0);
  const set = <K extends keyof NutritionPrefs>(k: K, v: NutritionPrefs[K]) => setP(x => ({ ...x, [k]: v }));
  const lb = (m: Record<string, [string, string]>) => (k: string) => lab(m, k, locale);
  const cs = useMemo(() => conflicts(p), [p]);
  const analysis = useMemo(() => (profile ? analyseGoals(profile, p, today, locale) : null), [profile, p, today, locale]);
  const minor = (profile?.age ?? 99) < 18;
  const steps = [L('Doelen', 'Goals'), L('Voedingsstijl', 'Diet style'), L('Allergieën', 'Allergies'), L('Smaak', 'Taste'), L('Leefstijl', 'Lifestyle'), L('Overzicht', 'Overview')];
  const open = cs.filter(c => c.kind === 'choose');

  return (
    <div className="space-y-6 pb-6">
      <div className="flex items-center gap-3">
        {(step > 0 || onCancel) && <button onClick={() => (step ? setStep(step - 1) : onCancel?.())} aria-label={L('Terug', 'Back')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><ChevronLeft size={18} /></button>}
        <div className="flex-1"><p className="text-[12px] text-white/50">{L('Stap', 'Step')} {step + 1}/{steps.length}</p><h2 className="font-display text-[22px] font-bold">{steps[step]}</h2></div>
      </div>
      <div className="flex gap-1">{steps.map((_, i) => <span key={i} className={cx('h-1 flex-1 rounded-full', i <= step ? 'bg-lime' : 'bg-white/10')} />)}</div>

      {step === 0 && <>
        <Section title={L('Wat wil je bereiken? (meerdere mogelijk)', 'What do you want to achieve? (several possible)')}><MultiCards options={NGOALS} value={p.goals} onChange={v => setP(x => ({ ...x, goals: v, priority: v.includes(x.priority!) ? x.priority : v[0] }))} label={lb(GOAL_L)} /></Section>
        {p.goals.length > 1 && <Field label={L('Belangrijkste doel', 'Main goal')}><select className={inputCls} value={p.priority ?? ''} onChange={e => set('priority', e.target.value as NutritionPrefs['priority'])}>{p.goals.map(g => <option key={g} value={g}>{lab(GOAL_L, g, locale)}</option>)}</select></Field>}
        <Section title={L('Tempo', 'Pace')}><MultiCards single options={PACES} value={[p.pace]} onChange={v => set('pace', v[v.length - 1])} label={lb(PACE_L)} /></Section>
        {minor && <Warn>{L('Je bent jonger dan 18: de app rekent zonder energietekort en maakt geen agressieve plannen. Bespreek gewichtsdoelen met ouders, arts of sportdiëtist.', 'You are under 18: the app uses no energy deficit and makes no aggressive plans. Discuss weight goals with parents, a doctor or sports dietitian.')}</Warn>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={L('Streefgewicht (kg)', 'Target weight (kg)')}><input className={inputCls} type="number" inputMode="decimal" value={p.targetWeightKg ?? ''} onChange={e => set('targetWeightKg', e.target.value ? +e.target.value : undefined)} /></Field>
          <Field label={L('Einddatum (optioneel)', 'End date (optional)')}><input className={inputCls} type="date" value={p.endDate ?? ''} min={today} onChange={e => set('endDate', e.target.value || undefined)} /></Field>
          <Field label={L('Vetpercentage (optioneel)', 'Body fat % (optional)')}><input className={inputCls} type="number" inputMode="decimal" value={p.bodyFat ?? ''} onChange={e => set('bodyFat', e.target.value ? +e.target.value : undefined)} /></Field>
          <Field label={L('Geslacht (voor de berekening)', 'Sex (for the calculation)')}><select className={inputCls} value={p.sex} onChange={e => set('sex', e.target.value as NutritionPrefs['sex'])}><option value="onbekend">{L('Zeg ik liever niet', 'Prefer not to say')}</option><option value="man">{L('Man', 'Male')}</option><option value="vrouw">{L('Vrouw', 'Female')}</option></select></Field>
        </div>
        {analysis && (analysis.notes.length > 0 || analysis.safety.length > 0) && <div className="space-y-2">{analysis.safety.map((s, i) => <Warn key={`s${i}`}>{s}</Warn>)}{analysis.notes.map((s, i) => <Note key={i}>{s}</Note>)}</div>}
        <label className="flex gap-3 items-start p-3 rounded-2xl bg-graphite border border-line text-[13.5px]"><input type="checkbox" className="mt-1 size-4 accent-[#8ED1FC]" checked={p.medical} onChange={e => set('medical', e.target.checked)} />
          <span>{L('Medisch aandachtspunt (zwangerschap, borstvoeding, diabetes, nierziekte, (vroegere) eetstoornis, medicijnen die eetlust of gewicht beïnvloeden). Dan rekent de app zonder tekort of overschot en verwijst naar arts of diëtist.', 'Medical consideration (pregnancy, breastfeeding, diabetes, kidney disease, (past) eating disorder, medication affecting appetite or weight). The app then uses no deficit or surplus and refers you to a doctor or dietitian.')}</span></label>
      </>}

      {step === 1 && <>
        <Section title={L('Voedingsstijl (meerdere mogelijk)', 'Diet style (several possible)')}><MultiCards options={STYLES} value={p.styles} onChange={v => set('styles', v)} label={lb(STYLE_L)} /></Section>
        {p.styles.includes('custom') && <input className={inputCls} value={p.customStyle} onChange={e => set('customStyle', e.target.value)} placeholder={L('Beschrijf je eigen voedingsstijl', 'Describe your own style')} />}
        <Section title={L('Religieuze of culturele wensen', 'Religious or cultural needs')}><MultiCards options={RELIGIOUS} value={p.religious} onChange={v => set('religious', v)} label={lb(REL_L)} /></Section>
        {p.religious.includes('other') && <input className={inputCls} value={p.religiousOther} onChange={e => set('religiousOther', e.target.value)} placeholder={L('Welke wens?', 'Which need?')} />}
        {(p.religious.includes('halal') || p.religious.includes('kosher')) && <Note>{L('De app sluit niet-passende ingrediënten uit, maar kan niet controleren of een product gecertificeerd is. Let zelf op het keurmerk.', 'The app excludes unsuitable ingredients but cannot verify certification. Check the label yourself.')}</Note>}
        <Section title={L('Speciale voedingsbehoeften', 'Special nutrition needs')}><MultiCards options={NEEDS} value={p.needs} onChange={v => set('needs', v)} label={lb(NEED_L)} /></Section>
      </>}

      {step === 2 && <>
        <Section title={L('Allergieën en intoleranties — harde regels', 'Allergies and intolerances — hard rules')}><MultiCards options={ALLERGIES} value={p.allergies} onChange={v => set('allergies', v as Allergy[])} label={lb(ALLERGY_L)} /></Section>
        {p.allergies.includes('other') && <Section title={L('Andere allergieën', 'Other allergies')}><TagInput value={p.allergyOther} onChange={v => set('allergyOther', v)} placeholder={L('Bijv. kiwi, selderij, mosterd', 'E.g. kiwi, celery, mustard')} /></Section>}
        <Note>{L('Deze ingrediënten komen nooit in je plan. Lees altijd het etiket (ook “kan sporen bevatten”) en voorkom kruisbesmetting met aparte planken en pannen. Bij een ernstige allergie: volg het advies van je arts of diëtist.', 'These ingredients never appear in your plan. Always read the label (including “may contain traces”) and avoid cross-contamination with separate boards and pans. With a severe allergy: follow your doctor\'s or dietitian\'s advice.')}</Note>
      </>}

      {step === 3 && <>
        <Section title={L('Wat eet je graag?', 'What do you like to eat?')}><TagInput value={p.likes} onChange={v => set('likes', v)} placeholder={L('Typ of spreek in, bijv. “pasta, eieren en kip”', 'Type or speak, e.g. “pasta, eggs and chicken”')} suggestions={LIKE_SUGG} /></Section>
        <Section title={L('Wat lust je niet?', 'What don\'t you like?')}><TagInput value={p.dislikes} onChange={v => set('dislikes', v)} placeholder={L('Bijv. “ik lust geen champignons en tomaten”', 'E.g. “no mushrooms or tomatoes”')} /></Section>
        <Section title={L('Wat wil je vermijden?', 'What do you want to avoid?')}><TagInput value={p.avoid} onChange={v => set('avoid', v)} placeholder={L('Bijv. zuivel, varkensvlees, suiker', 'E.g. dairy, pork, sugar')} /></Section>
        <Note>{L('“Lust ik niet” en “vermijden” komen niet in je plan. Woorden die de app niet kent worden bewaard maar niet geraden.', '“Dislikes” and “avoid” stay out of your plan. Words the app doesn\'t know are kept but never guessed.')}</Note>
      </>}

      {step === 4 && <>
        <Section title={L('Leefstijl (meerdere mogelijk)', 'Lifestyle (several possible)')}><MultiCards options={LIFESTYLE} value={p.lifestyle} onChange={v => set('lifestyle', v)} label={lb(LIFE_L)} /></Section>
        <div className="grid grid-cols-2 gap-3">
          <Field label={L('Hoofdmaaltijden', 'Main meals')}><Segmented value={p.mainMeals} options={[{ value: 2, label: '2' }, { value: 3, label: '3' }]} onChange={v => set('mainMeals', v as 2 | 3)} /></Field>
          <Field label={L('Tussendoortjes', 'Snacks')}><Segmented value={p.snacks} options={[0, 1, 2, 3].map(v => ({ value: v, label: String(v) }))} onChange={v => set('snacks', v as 0 | 1 | 2 | 3)} /></Field>
        </div>
        <Field label={L('Max. bereidingstijd per maaltijd', 'Max. cooking time per meal')}><Stepper value={p.maxPrepMin} onChange={v => set('maxPrepMin', v)} min={5} max={90} step={5} suffix=" min" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={L('Budget per dag (€)', 'Budget per day (€)')}><input className={inputCls} type="number" inputMode="decimal" value={p.budgetDay ?? ''} onChange={e => set('budgetDay', e.target.value ? +e.target.value : undefined)} /></Field>
          <Field label={L('Budget per week (€)', 'Budget per week (€)')}><input className={inputCls} type="number" inputMode="decimal" value={p.budgetWeek ?? ''} onChange={e => set('budgetWeek', e.target.value ? +e.target.value : undefined)} /></Field>
          <Field label={L('Aantal personen', 'Number of people')}><Stepper value={p.persons} onChange={v => set('persons', v)} min={1} max={8} /></Field>
          <Field label={L('Trainingstijd', 'Training time')}><input className={inputCls} type="time" value={p.trainingTime} onChange={e => set('trainingTime', e.target.value)} /></Field>
        </div>
        <Field label={L('Werktijden', 'Working hours')}><input className={inputCls} value={p.workTimes} onChange={e => set('workTimes', e.target.value)} placeholder={L('Bijv. 9–17 of wisselende diensten', 'E.g. 9–5 or shifts')} /></Field>
        <Section title={L('Keukenapparatuur', 'Kitchen equipment')}><MultiCards options={EQUIPMENT} value={p.equipment} onChange={v => set('equipment', v)} label={lb(EQUIP_L)} /></Section>
        <label className="flex gap-3 items-center p-3 rounded-2xl bg-graphite border border-line text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={p.prePost} onChange={e => set('prePost', e.target.checked)} />{L('Maaltijden vóór en na de training op trainingsdagen', 'Pre- and post-workout meals on training days')}</label>
      </>}

      {step === 5 && <>
        {open.length > 0 && <Section title={L('Kies wat voorgaat', 'Choose what comes first')}>
          {open.map(c => <ConflictCard key={c.key} c={c} onPick={v => setP(x => ({ ...x, resolved: { ...x.resolved, [c.key]: v } }))} />)}
        </Section>}
        {cs.filter(c => c.kind === 'info').map(c => <Note key={c.key}>{infoText(c, L, locale)}</Note>)}
        <Section title={L('Samenvatting', 'Summary')}>
          <ul className="text-[13.5px] text-white/80 space-y-1.5">
            <li><b>{L('Doelen', 'Goals')}:</b> {p.goals.map(g => lab(GOAL_L, g, locale)).join(', ') || '—'} · {lab(PACE_L, p.pace, locale)}</li>
            <li><b>{L('Stijl', 'Style')}:</b> {[...p.styles.map(s => lab(STYLE_L, s, locale)), ...p.religious.map(s => lab(REL_L, s, locale)), ...p.needs.map(s => lab(NEED_L, s, locale))].join(', ') || '—'}</li>
            <li><b>{L('Allergieën', 'Allergies')}:</b> {[...p.allergies.filter(a => a !== 'other').map(a => lab(ALLERGY_L, a, locale)), ...p.allergyOther].join(', ') || '—'}</li>
            <li><b>{L('Lust niet / vermijden', 'Dislikes / avoid')}:</b> {[...p.dislikes, ...p.avoid].join(', ') || '—'}</li>
            <li><b>{L('Maaltijden', 'Meals')}:</b> {p.mainMeals} + {p.snacks} · ≤ {p.maxPrepMin} min · {p.persons} {L('pers.', 'ppl')}</li>
          </ul>
        </Section>
      </>}

      <div className="sticky bottom-[96px] pt-2">
        {step < steps.length - 1
          ? <Button className="w-full" onClick={() => setStep(step + 1)}>{L('Verder', 'Next')}</Button>
          : <Button className="w-full" disabled={open.length > 0} onClick={() => onDone(p)}>{open.length ? L('Maak eerst een keuze hierboven', 'Make a choice above first') : L('Maak mijn voedingsplan', 'Create my nutrition plan')}</Button>}
      </div>
    </div>
  );
}

function ConflictCard({ c, onPick }: { c: Conflict; onPick: (v: string) => void }) {
  const L = useL(); const { locale } = useNutrition();
  const name = (v: string) => v.startsWith('pace.') ? lab(PACE_L, v.slice(5), locale) : v.startsWith('like:') ? L(`“${v.slice(5)}” wél eten`, `Do eat “${v.slice(5)}”`) : v.startsWith('dislike:') ? L(`“${v.slice(8)}” níet eten`, `Don't eat “${v.slice(8)}”`) : lab({ ...GOAL_L, ...NEED_L }, v, locale);
  const why = c.key === 'need:carb' ? L('Koolhydraatarm en koolhydraatrijk tegelijk kan niet.', 'Low-carb and high-carb at once is impossible.')
    : c.key.startsWith('goal:') || c.key.startsWith('pace:') ? L('Deze doelen vragen een tegengestelde energiebalans (tekort tegenover overschot).', 'These goals need opposite energy balances (deficit versus surplus).')
    : L('Dit staat zowel bij “eet ik graag” als bij “lust ik niet / vermijden”.', 'This is both in “likes” and in “dislikes / avoid”.');
  return (
    <div className="p-4 rounded-2xl border border-amber-400/40 bg-amber-400/[0.06] space-y-3">
      <p className="text-[13.5px] flex gap-2"><AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />{why} {L('Je keuzes blijven bewaard; je bepaalt alleen wat voor het plan voorgaat.', 'Your selections are kept; you only decide what the plan follows.')}</p>
      <div className="grid grid-cols-2 gap-2">{c.options!.map(o => <Button key={o} variant="soft" size="sm" onClick={() => onPick(o)}>{name(o)}</Button>)}</div>
    </div>
  );
}
function infoText(c: Conflict, L: (a: string, b: string) => string, locale: 'nl' | 'en') {
  if (c.key === 'style:stricter') return L(`Je koos meerdere voedingsstijlen. De strengste regel (${lab(STYLE_L, c.a, locale).toLowerCase()}) geldt voor elke maaltijd, zodat niets botst.`, `You chose several diet styles. The strictest rule (${lab(STYLE_L, c.a, locale).toLowerCase()}) applies to every meal so nothing conflicts.`);
  if (c.key.startsWith('like_blocked:')) return L(`“${c.a}” staat bij je favorieten maar past niet bij je allergieën, stijl of religieuze wensen. Die regels gaan altijd voor; ik kies een passend alternatief.`, `“${c.a}” is in your likes but doesn't fit your allergies, style or religious needs. Those rules always win; I'll pick a suitable alternative.`);
  if (c.key === 'goal:recomp') return L('Afvallen en spier opbouwen tegelijk: klein tekort, veel eiwit en krachttraining. Langzamer zichtbaar op de weegschaal.', 'Losing fat and building muscle at once: a small deficit, high protein and strength training. Slower on the scale.');
  if (c.key === 'goal:perf_deficit') return L('In een tekort kunnen prestaties wat dalen; trainingsdagen krijgen daarom extra koolhydraten.', 'Performance may dip in a deficit; training days therefore get extra carbs.');
  if (c.key === 'goal:gain_endurance') return L('Aankomen en uithoudingsvermogen: veel trainingsvolume vraagt extra energie, eet ruim op trainingsdagen.', 'Gaining weight with endurance: high training volume needs extra energy, eat generously on training days.');
  if (c.key === 'goal:flex') return L('Lenigheid en mobiliteit komen vooral van rekken en mobiliteitswerk; voeding ondersteunt herstel.', 'Flexibility and mobility mostly come from stretching and mobility work; nutrition supports recovery.');
  return c.key;
}
export const Note = ({ children }: { children: ReactNode }) => <p className="text-[13px] text-white/70 flex gap-2 p-3 rounded-2xl bg-white/[0.04] border border-line"><Info size={15} className="shrink-0 mt-0.5 text-lime" />{children}</p>;
export const Warn = ({ children }: { children: ReactNode }) => <p className="text-[13px] text-amber-100 flex gap-2 p-3 rounded-2xl bg-amber-400/[0.07] border border-amber-400/30"><AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-300" />{children}</p>;
