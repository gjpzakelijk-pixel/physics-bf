'use client';
import { useState } from 'react';
import { FOOD, RECIPE, type NutritionPrefs } from '@/lib/nutrition';
import { emptyMemory } from '@/lib/nutrition';
import { RotateCcw, Trash2 } from '@/ui/icons';
import { Button, Eyebrow, H1, cx } from '@/ui/primitives';
import { ALLERGY_L, GOAL_L, LIFE_L, NEED_L, PACE_L, REL_L, STYLE_L, lab } from './labels';
import { Intake, Note, Warn } from './Intake';
import { Pill, Section, useL } from './NutUI';
import { Today } from './Today';
import { WeekPlan } from './WeekPlan';
import { Shopping } from './Shopping';
import { CoachTab } from './CoachTab';
import { useNutrition } from './useNutrition';
import { AskAiButton } from '../ai/PhysicsAi';

type Sub = 'today' | 'plan' | 'shop' | 'coach' | 'prefs';
export function NutritionHub({ toast }: { toast: (m: string) => void }) {
  const L = useL(); const nu = useNutrition(); const { n, profile } = nu;
  const [sub, setSub] = useState<Sub>('today');
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const regenerate = async (prefs: NutritionPrefs, seed?: number) => {
    const r = nu.generate(prefs, seed);
    if (r.error) { setErr(r.error); await nu.saveNutrition({ prefs }); return; }
    setErr(null); await nu.saveNutrition({ prefs, plan: r.plan! });
  };
  if (!profile) return <p className="text-white/60">{L('Maak eerst je profiel aan.', 'Create your profile first.')}</p>;
  if (!n.prefs || editing) return (
    <div className="space-y-4">
      {!n.prefs && <div><Eyebrow>{L('Voeding', 'Nutrition')}</Eyebrow><H1>{L('Je persoonlijke voedingscoach', 'Your personal nutrition coach')}</H1><p className="text-[14px] text-white/65 mt-2">{L('Een paar vragen, dan maak ik een weekplan dat past bij je doelen, je training, je smaak en al je regels.', 'A few questions, then I\'ll make a week plan that fits your goals, training, taste and all your rules.')}</p></div>}
      <Intake initial={n.prefs} onCancel={n.prefs ? () => setEditing(false) : undefined} onDone={async p => { await regenerate(p); setEditing(false); setSub('plan'); toast(L('Je voedingsplan is klaar', 'Your nutrition plan is ready')); }} />
    </div>
  );
  const SUBS: [Sub, string][] = [['today', L('Vandaag', 'Today')], ['plan', L('Weekplan', 'Week plan')], ['shop', L('Boodschappen', 'Shopping')], ['coach', L('Coach', 'Coach')], ['prefs', L('Voorkeuren', 'Preferences')]];
  return (
    <div className="space-y-5">
      <div><Eyebrow>{L('Voeding', 'Nutrition')}</Eyebrow><H1>{SUBS.find(s => s[0] === sub)![1]}</H1></div>
      <AskAiButton page={L('Voeding', 'Nutrition')} detail={SUBS.find(s => s[0] === sub)![1]} />
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">{SUBS.map(([id, l]) => <button key={id} onClick={() => setSub(id)} className={cx('shrink-0 h-9 px-3.5 rounded-full text-[13px] font-semibold border', sub === id ? 'bg-white text-ink border-white' : 'bg-graphite border-line text-white/70')}>{l}</button>)}</div>
      {err && <Warn>{err}</Warn>}
      {!n.plan && sub !== 'prefs' && sub !== 'coach' ? <div className="space-y-3"><Note>{L('Er is nog geen plan.', 'There is no plan yet.')}</Note><Button onClick={() => regenerate(n.prefs!)}>{L('Maak plan', 'Create plan')}</Button></div> : <>
        {sub === 'today' && <Today toast={toast} goPlan={() => setSub('plan')} goCoach={() => setSub('coach')} />}
        {sub === 'plan' && <>
          <WeekPlan toast={toast} />
          <Section title={L('Over dit plan', 'About this plan')}>
            <ul className="space-y-1.5 text-[13px] text-white/70">{n.plan!.rationale.map((r, i) => <li key={i}>• {r}</li>)}</ul>
            {!!n.plan!.analysis.notes.length && n.plan!.analysis.notes.map((x, i) => <Note key={i}>{x}</Note>)}
            {n.plan!.analysis.safety.map((x, i) => <Warn key={i}>{x}</Warn>)}
          </Section>
          <Section title={L('Vitamines & mineralen', 'Vitamins & minerals')}><ul className="space-y-1.5 text-[13px] text-white/70">{n.plan!.micronutrients.map((r, i) => <li key={i}>• {r}</li>)}</ul></Section>
          <Button variant="soft" className="w-full" onClick={async () => { await regenerate(n.prefs!, Math.floor(Math.random() * 1e6)); toast(L('Nieuw weekplan gemaakt', 'New week plan created')); }}><RotateCcw size={15} />{L('Nieuw weekplan', 'New week plan')}</Button>
          <p className="text-[11px] text-white/40">{L('Algemene voedingsinformatie, geen medisch advies. Bij klachten, medicijnen, zwangerschap of een (vroegere) eetstoornis: overleg met je huisarts of diëtist.', 'General nutrition information, not medical advice. With complaints, medication, pregnancy or a (past) eating disorder: consult your GP or dietitian.')}</p>
        </>}
        {sub === 'shop' && <Shopping toast={toast} />}
      </>}
      {sub === 'coach' && <CoachTab toast={toast} regenerate={p => regenerate(p)} />}
      {sub === 'prefs' && <Prefs onEdit={() => setEditing(true)} toast={toast} regenerate={regenerate} />}
    </div>
  );
}

function Prefs({ onEdit, toast, regenerate }: { onEdit: () => void; toast: (m: string) => void; regenerate: (p: NutritionPrefs) => Promise<void> }) {
  const L = useL(); const nu = useNutrition(); const { n, locale } = nu; const p = n.prefs!; const m = n.memory;
  const row = (title: string, xs: string[]) => <div className="py-2.5 flex justify-between gap-4 text-[13.5px]"><span className="text-white/55 shrink-0">{title}</span><span className="text-right">{xs.length ? xs.join(', ') : '—'}</span></div>;
  const rec = (id: string) => RECIPE[id]?.name ?? id;
  const setMem = (patch: Partial<typeof m>) => nu.saveNutrition({ memory: { ...m, ...patch } });
  const removeTag = async (k: 'likes' | 'dislikes' | 'avoid', v: string) => regenerate({ ...p, [k]: p[k].filter(x => x !== v) });
  return (
    <div className="space-y-6">
      <Section title={L('Mijn voorkeuren', 'My preferences')} right={<button className="text-[12px] text-lime" onClick={onEdit}>{L('Wijzigen', 'Edit')}</button>}>
        <div className="rounded-[20px] bg-graphite border border-line px-3 divide-y divide-line">
          {row(L('Doelen', 'Goals'), [...p.goals.map(g => lab(GOAL_L, g, locale)), lab(PACE_L, p.pace, locale)])}
          {row(L('Stijl', 'Style'), p.styles.map(s => lab(STYLE_L, s, locale)))}
          {row(L('Religie', 'Religion'), p.religious.map(s => lab(REL_L, s, locale)))}
          {row(L('Behoeften', 'Needs'), p.needs.map(s => lab(NEED_L, s, locale)))}
          {row(L('Allergieën', 'Allergies'), [...p.allergies.filter(a => a !== 'other').map(a => lab(ALLERGY_L, a, locale)), ...p.allergyOther])}
          {row(L('Leefstijl', 'Lifestyle'), p.lifestyle.map(s => lab(LIFE_L, s, locale)))}
        </div>
      </Section>
      <Section title={L('Wat de coach onthoudt', 'What the coach remembers')}>
        <p className="text-[12.5px] text-white/55">{L('Alles hieronder kun je bekijken, aanpassen of verwijderen. Het wordt alleen in jouw account bewaard.', 'You can view, change or delete everything below. It is only stored in your account.')}</p>
        {(['likes', 'dislikes', 'avoid'] as const).map(k => <div key={k} className="space-y-1.5"><p className="text-[12.5px] text-white/60">{k === 'likes' ? L('Eet ik graag', 'Likes') : k === 'dislikes' ? L('Lust ik niet', 'Dislikes') : L('Vermijden', 'Avoid')}</p>
          <div className="flex flex-wrap gap-1.5">{p[k].length ? p[k].map(v => <button key={v} onClick={() => removeTag(k, v)} className="h-8 px-3 rounded-full bg-white/[0.07] text-[12.5px]">{v} ×</button>) : <span className="text-[12.5px] text-white/35">—</span>}</div></div>)}
        <Mem title={L('Favoriete gerechten', 'Favourite dishes')} items={m.liked.map(id => [id, rec(id)])} onRemove={id => setMem({ liked: m.liked.filter(x => x !== id) })} />
        <Mem title={L('Nooit meer voorstellen', 'Never suggest')} items={m.banned.map(id => [id, rec(id)])} onRemove={id => setMem({ banned: m.banned.filter(x => x !== id) })} />
        <Mem title={L('Vaak vervangen', 'Often replaced')} items={Object.entries(m.replaced).map(([id, c]) => [id, `${rec(id)} (${c}×)`])} onRemove={id => { const r = { ...m.replaced }; delete r[id]; setMem({ replaced: r }); }} />
        <Mem title={L('In huis (voorraad)', 'In the pantry')} items={m.pantry.map(id => [id, FOOD[id]?.name ?? id])} onRemove={id => setMem({ pantry: m.pantry.filter(x => x !== id) })} />
        {m.kcalAdjust !== 0 && <div className="flex items-center justify-between text-[13px]"><span>{L('Check-in-aanpassing', 'Check-in adjustment')}: {m.kcalAdjust > 0 ? '+' : ''}{m.kcalAdjust} kcal</span><button className="text-lime text-[12px]" onClick={async () => { await setMem({ kcalAdjust: 0 }); await regenerate(p); }}>{L('Terugzetten', 'Reset')}</button></div>}
        {!!m.notes.length && <details className="text-[12.5px] text-white/60"><summary className="cursor-pointer">{L('Notities over vervangingen', 'Notes on replacements')} ({m.notes.length})</summary><ul className="mt-2 space-y-1">{m.notes.map((x, i) => <li key={i}>• {x}</li>)}</ul><button className="mt-2 text-lime" onClick={() => setMem({ notes: [] })}>{L('Notities wissen', 'Clear notes')}</button></details>}
      </Section>
      <Section title={L('Herinneringen in de app', 'In-app reminders')}>
        {(['water', 'checkin'] as const).map(k => <label key={k} className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={n.extras.reminders[k]} onChange={e => nu.saveNutrition({ extras: { ...n.extras, reminders: { ...n.extras.reminders, [k]: e.target.checked } } })} />{k === 'water' ? L('Water (melding in de app als je ’s middags weinig hebt gedronken)', 'Water (in-app notice if you drank little by the afternoon)') : L('Wekelijkse check-in', 'Weekly check-in')}</label>)}
        <p className="text-[11.5px] text-white/40">{L('Dit zijn meldingen binnen de app. Pushmeldingen op je telefoon zijn (nog) niet beschikbaar in de webversie.', 'These are notices inside the app. Push notifications on your phone are not available (yet) in the web version.')}</p>
      </Section>
      <Section title={L('Gegevens', 'Data')}>
        <Button variant="soft" className="w-full" onClick={async () => { if (!confirm(L('Coachgeheugen wissen? Je voorkeuren en logboek blijven bewaard.', 'Clear coach memory? Your preferences and log stay.'))) return; await nu.saveNutrition({ memory: emptyMemory() }); toast(L('Geheugen gewist', 'Memory cleared')); }}><Trash2 size={15} />{L('Coachgeheugen wissen', 'Clear coach memory')}</Button>
        <Button variant="soft" className="w-full" onClick={async () => { if (!confirm(L('Voorkeuren en plan verwijderen? Je logboek blijft bewaard.', 'Delete preferences and plan? Your log stays.'))) return; await nu.saveNutrition({ prefs: null, plan: null, memory: emptyMemory() }); }}><Trash2 size={15} />{L('Voorkeuren en plan verwijderen', 'Delete preferences and plan')}</Button>
        <Pill>{L('Alleen jij hebt toegang tot je voedingsgegevens', 'Only you can access your nutrition data')}</Pill>
      </Section>
    </div>
  );
}
function Mem({ title, items, onRemove }: { title: string; items: [string, string][]; onRemove: (id: string) => void }) {
  const L = useL();
  return <div className="space-y-1.5"><p className="text-[12.5px] text-white/60">{title}</p><div className="flex flex-wrap gap-1.5">{items.length ? items.map(([id, l]) => <button key={id} onClick={() => onRemove(id)} aria-label={`${L('Verwijder', 'Remove')} ${l}`} className="h-8 px-3 rounded-full bg-white/[0.07] text-[12.5px]">{l} ×</button>) : <span className="text-[12.5px] text-white/35">—</span>}</div></div>;
}
