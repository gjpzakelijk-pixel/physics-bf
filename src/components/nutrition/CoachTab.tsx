'use client';
import { useMemo, useState } from 'react';
import { mealAlternatives, mealMacros, replaceMeal, type Alternative, type NutritionPrefs } from '@/lib/nutrition';
import { FIGHT_PHASE_TEXT, analyseCheckin, chatReply, fightWeightAdvice, type ChatAction, type CheckinAdvice } from '@/lib/nutrition/coach';
import type { BoxingNutrition, Checkin } from '@/lib/nutrition/state';
import { isoWeek } from '@/lib/dates';
import { Send } from '@/ui/icons';
import { Button, Field, Segmented, cx, inputCls } from '@/ui/primitives';
import { MacroLine, MicButton, Pill, Plate, Section, useL } from './NutUI';
import { Note, Warn } from './Intake';
import { uid, useNutrition } from './useNutrition';

type Msg = { from: 'me' | 'coach'; text: string; action?: ChatAction; permanent?: boolean; alts?: Alternative[]; done?: boolean };
export function CoachTab({ toast, regenerate }: { toast: (m: string) => void; regenerate: (p: NutritionPrefs) => Promise<void> }) {
  const L = useL(); const [view, setView] = useState<'chat' | 'checkin' | 'boxing'>('chat');
  return (
    <div className="space-y-4">
      <Segmented value={view} onChange={setView} options={[{ value: 'chat', label: L('Chat', 'Chat') }, { value: 'checkin', label: L('Check-in', 'Check-in') }, { value: 'boxing', label: L('Vechtsport', 'Combat') }]} />
      {view === 'chat' && <Chat toast={toast} regenerate={regenerate} />}
      {view === 'checkin' && <CheckinView toast={toast} regenerate={regenerate} />}
      {view === 'boxing' && <Boxing />}
    </div>
  );
}

function Chat({ toast, regenerate }: { toast: (m: string) => void; regenerate: (p: NutritionPrefs) => Promise<void> }) {
  const L = useL(); const nu = useNutrition(); const { n, dayPlan, eaten, todayLogs, today, wd, lang } = nu;
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'coach', text: L('Hoi! Vraag me iets over je voeding, of zeg bijvoorbeeld “ander diner vandaag” of “ik lust geen champignons”. Blijvende wijzigingen voer ik pas uit na jouw bevestiging.', 'Hi! Ask me anything about your nutrition, or say e.g. “other dinner today” or “I don\'t like mushrooms”. I only make permanent changes after you confirm.') }]);
  const [text, setText] = useState('');
  const send = (raw: string) => {
    const m = raw.trim(); if (!m || !n.prefs) return; setText('');
    const r = chatReply(m, { prefs: n.prefs, plan: n.plan, todayLogs, eaten, target: dayPlan?.targets ?? null, waterMl: n.water[today] ?? 0, waterTarget: dayPlan?.targets.waterMl ?? 2500, training: !!dayPlan?.training }, lang);
    let alts: Alternative[] | undefined;
    if (r.action?.kind === 'replace' && dayPlan) { const slot = r.action.slot; const meal = dayPlan.meals.find(x => x.slot === slot); alts = meal ? mealAlternatives(meal, n.prefs, { memory: n.memory, lang, text: m, limit: 4 }) : []; if (!meal) r.text = L('Die maaltijd staat vandaag niet in je plan.', 'That meal is not in your plan today.'); }
    setMsgs(x => [...x, { from: 'me', text: m }, { from: 'coach', ...r, alts }]);
  };
  const confirm = async (i: number) => {
    const msg = msgs[i]; const a = msg.action; if (!a || !n.prefs) return;
    const p = n.prefs;
    let next: NutritionPrefs | null = null;
    if (a.kind === 'add_dislike') next = { ...p, dislikes: [...new Set([...p.dislikes, ...a.tags])] };
    if (a.kind === 'add_like') next = { ...p, likes: [...new Set([...p.likes, ...a.tags])] };
    if (a.kind === 'add_allergy') next = a.allergy ? { ...p, allergies: [...new Set([...p.allergies, a.allergy])] } : { ...p, allergies: [...new Set([...p.allergies, 'other' as const])], allergyOther: [...new Set([...p.allergyOther, a.tag])] };
    if (a.kind === 'lifestyle') next = { ...p, lifestyle: [...new Set([...p.lifestyle, a.value])] };
    if (a.kind === 'regenerate') next = p;
    if (next) { await regenerate(next); toast(L('Opgeslagen en nieuw plan gemaakt', 'Saved and new plan created')); }
    setMsgs(x => x.map((y, j) => (j === i ? { ...y, done: true } : y)));
  };
  const pickAlt = async (i: number, alt: Alternative) => {
    if (!n.plan || !dayPlan) return; const meal = dayPlan.meals.find(x => x.slot === (msgs[i].action as { slot: string }).slot)!;
    await nu.saveNutrition({ plan: replaceMeal(n.plan, wd, meal.id, alt.meal) }); toast(L('Maaltijd vervangen', 'Meal replaced'));
    setMsgs(x => x.map((y, j) => (j === i ? { ...y, done: true } : y)));
  };
  return (
    <div className="space-y-3">
      <div className="space-y-2.5">{msgs.map((m, i) => (
        <div key={i} className={cx('max-w-[88%] rounded-[20px] px-3.5 py-2.5 text-[14px] leading-relaxed', m.from === 'me' ? 'ml-auto bg-lime text-ink' : 'bg-graphite border border-line text-white/90')}>
          {m.text}
          {m.permanent && m.action && !m.done && <div className="flex gap-2 mt-2.5"><Button size="sm" onClick={() => confirm(i)}>{L('Ja, opslaan', 'Yes, save')}</Button><Button size="sm" variant="soft" onClick={() => setMsgs(x => x.map((y, j) => (j === i ? { ...y, done: true } : y)))}>{L('Nee', 'No')}</Button></div>}
          {m.alts && !m.done && <div className="mt-2.5 space-y-2">{m.alts.map(a => <button key={a.meal.recipeId} onClick={() => pickAlt(i, a)} className="w-full text-left p-2.5 rounded-2xl bg-ink/60 border border-line flex gap-2.5 items-center"><Plate items={a.meal.items} size={44} label={a.meal.name} /><div className="min-w-0"><p className="text-[13px] font-semibold">{a.meal.name}</p><MacroLine {...mealMacros(a.meal)} small /><div className="flex flex-wrap gap-1 mt-1">{a.why.slice(0, 2).map(w => <Pill key={w} tone="lime">{w}</Pill>)}</div></div></button>)}</div>}
          {m.done && m.action && <p className="text-[11px] mt-1.5 opacity-60">✓ {L('afgehandeld', 'handled')}</p>}
        </div>))}</div>
      <div className="flex gap-2 sticky bottom-[96px]"><input className={inputCls} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send(text)} placeholder={L('Stel een vraag…', 'Ask a question…')} /><MicButton onText={send} /><button onClick={() => send(text)} aria-label={L('Verstuur', 'Send')} className="size-12 shrink-0 rounded-2xl bg-lime text-ink grid place-items-center"><Send size={18} /></button></div>
      <p className="text-[11px] text-white/40">{L('Deze coach werkt met vaste regels op je apparaat; er gaat niets naar een externe AI. Geen medisch advies.', 'This coach uses fixed rules on your device; nothing is sent to an external AI. Not medical advice.')}</p>
    </div>
  );
}

const Scale = ({ label, value, onChange, low, high }: { label: string; value: number; onChange: (v: number) => void; low: string; high: string }) => (
  <div className="space-y-1.5"><p className="text-[13.5px] font-medium">{label}</p>
    <div className="grid grid-cols-5 gap-1.5">{[1, 2, 3, 4, 5].map(v => <button key={v} onClick={() => onChange(v)} className={cx('h-10 rounded-xl border text-[14px] font-semibold', value === v ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line')}>{v}</button>)}</div>
    <div className="flex justify-between text-[10.5px] text-white/40"><span>{low}</span><span>{high}</span></div></div>
);
function CheckinView({ toast, regenerate }: { toast: (m: string) => void; regenerate: (p: NutritionPrefs) => Promise<void> }) {
  const L = useL(); const nu = useNutrition(); const { n, state, lang, today } = nu;
  const [c, setC] = useState<Omit<Checkin, 'id' | 'week' | 'at'>>({ energy: 3, hunger: 3, sleep: 3, training: 3, adherence: 80, digestion: 3 });
  const [kg, setKg] = useState(''); const [res, setRes] = useState<{ ck: Checkin; adv: CheckinAdvice } | null>(null);
  const week = isoWeek();
  const submit = async () => {
    if (+kg > 25) await nu.logWeight(+kg);
    const ms = [...state.measurements, ...(+kg > 25 ? [{ at: new Date().toISOString(), weightKg: +kg }] : [])];
    const ck: Checkin = { ...c, id: uid(), week, at: new Date().toISOString(), weightKg: +kg > 25 ? +kg : undefined };
    const adv = analyseCheckin(ck, n.checkins, ms, n.plan, lang, today);
    ck.proposal = adv.kcalDelta ? { kcalDelta: adv.kcalDelta, reason: adv.reason } : undefined;
    await nu.saveNutritionCheckin(ck); setRes({ ck, adv });
  };
  const accept = async () => {
    if (!res || !n.prefs) return;
    const mem = { ...n.memory, kcalAdjust: Math.max(-300, Math.min(300, n.memory.kcalAdjust + res.adv.kcalDelta)) };
    await nu.saveNutrition({ memory: mem }); await nu.saveNutritionCheckin({ ...res.ck, proposal: { ...res.ck.proposal!, accepted: true } });
    await regenerate(n.prefs); toast(L('Plan aangepast', 'Plan adjusted')); setRes(null);
  };
  const history = [...n.checkins].sort((a, b) => b.week.localeCompare(a.week)).slice(0, 6);
  if (res) return (
    <div className="space-y-4">
      <div className="p-4 rounded-[22px] bg-graphite border border-line space-y-2"><p className="font-semibold">{L('Resultaat', 'Result')}</p><p className="text-[14px] text-white/85">{res.adv.reason}</p>{res.adv.notes.map((x, i) => <p key={i} className="text-[13px] text-white/70">• {x}</p>)}</div>
      {res.adv.kcalDelta ? <div className="grid grid-cols-2 gap-2"><Button onClick={accept}>{L('Akkoord, pas aan', 'OK, adjust')}</Button><Button variant="soft" onClick={() => setRes(null)}>{L('Nee, zo laten', 'No, keep it')}</Button></div> : <Button variant="soft" className="w-full" onClick={() => setRes(null)}>{L('Sluiten', 'Close')}</Button>}
    </div>
  );
  return (
    <div className="space-y-5">
      <Note>{L('Eén keer per week. De coach kijkt naar je trendgewicht (niet één meting), hoe goed je het plan volhield en hoe je je voelt, en stelt hooguit een kleine aanpassing voor die jij goedkeurt.', 'Once a week. The coach looks at your trend weight (not a single weigh-in), how well you followed the plan and how you feel, and proposes at most a small change that you approve.')}</Note>
      <Field label={L('Gewicht vandaag (optioneel, kg)', 'Weight today (optional, kg)')}><input className={inputCls} type="number" inputMode="decimal" step="0.1" value={kg} onChange={e => setKg(e.target.value)} /></Field>
      <Scale label={L('Energie', 'Energy')} value={c.energy} onChange={v => setC(x => ({ ...x, energy: v }))} low={L('laag', 'low')} high={L('hoog', 'high')} />
      <Scale label={L('Honger', 'Hunger')} value={c.hunger} onChange={v => setC(x => ({ ...x, hunger: v }))} low={L('weinig', 'little')} high={L('veel', 'a lot')} />
      <Scale label={L('Slaap', 'Sleep')} value={c.sleep} onChange={v => setC(x => ({ ...x, sleep: v }))} low={L('slecht', 'poor')} high={L('goed', 'good')} />
      <Scale label={L('Trainingen', 'Training')} value={c.training} onChange={v => setC(x => ({ ...x, training: v }))} low={L('zwaar', 'hard')} high={L('sterk', 'strong')} />
      <Scale label={L('Spijsvertering', 'Digestion')} value={c.digestion ?? 3} onChange={v => setC(x => ({ ...x, digestion: v }))} low={L('klachten', 'issues')} high={L('prima', 'fine')} />
      <Field label={`${L('Plan gevolgd', 'Plan followed')}: ${c.adherence}%`}><input type="range" min={0} max={100} step={5} value={c.adherence} onChange={e => setC(x => ({ ...x, adherence: +e.target.value }))} className="w-full accent-[#8ED1FC]" /></Field>
      <Field label={L('Opmerking (optioneel)', 'Note (optional)')}><input className={inputCls} value={c.note ?? ''} onChange={e => setC(x => ({ ...x, note: e.target.value }))} /></Field>
      <Button className="w-full" onClick={submit}>{L('Check-in versturen', 'Submit check-in')}</Button>
      {n.memory.kcalAdjust !== 0 && <p className="text-[12px] text-white/55">{L('Huidige aanpassing', 'Current adjustment')}: {n.memory.kcalAdjust > 0 ? '+' : ''}{n.memory.kcalAdjust} kcal/{L('dag', 'day')}</p>}
      {!!history.length && <Section title={L('Eerdere check-ins', 'Previous check-ins')}>{history.map(h => <div key={h.id} className="p-3 rounded-2xl bg-graphite border border-line text-[12.5px] text-white/70 flex justify-between gap-3"><span>{h.week}{h.weightKg ? ` · ${h.weightKg} kg` : ''} · {h.adherence}%</span><span>{h.proposal ? `${h.proposal.kcalDelta > 0 ? '+' : ''}${h.proposal.kcalDelta} kcal ${h.proposal.accepted ? '✓' : '–'}` : L('geen wijziging', 'no change')}</span></div>)}</Section>}
    </div>
  );
}

function Boxing() {
  const L = useL(); const nu = useNutrition(); const { n, profile, today, lang } = nu;
  const b = n.extras.boxing;
  const set = (p: Partial<BoxingNutrition>) => nu.saveNutrition({ extras: { ...n.extras, boxing: { ...b, ...p } } });
  const weight = nu.state.measurements.length ? [...nu.state.measurements].sort((a, c) => a.at.localeCompare(c.at)).at(-1)!.weightKg : profile?.weightKg ?? 0;
  const adv = useMemo(() => fightWeightAdvice(weight, b.weightClassKg, b.fightDate, profile?.age ?? 30, today, lang), [weight, b.weightClassKg, b.fightDate, profile?.age, today, lang]);
  return (
    <div className="space-y-5">
      <label className="flex gap-3 items-center p-3 rounded-2xl bg-graphite border border-line text-[14px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={b.enabled} onChange={e => set({ enabled: e.target.checked })} />{L('Vechtsport-/boksmodus', 'Combat sports / boxing mode')}</label>
      {b.enabled && <>
        <div className="grid grid-cols-2 gap-3">
          <Field label={L('Gewichtsklasse (kg)', 'Weight class (kg)')}><input className={inputCls} type="number" inputMode="decimal" value={b.weightClassKg ?? ''} onChange={e => set({ weightClassKg: e.target.value ? +e.target.value : undefined })} /></Field>
          <Field label={L('Wedstrijddatum', 'Fight date')}><input className={inputCls} type="date" value={b.fightDate ?? ''} onChange={e => set({ fightDate: e.target.value || undefined })} /></Field>
        </div>
        <p className="text-[12.5px] text-white/55">{L('Huidig gewicht', 'Current weight')}: {weight} kg</p>
        {adv.status === 'unsafe' || adv.status === 'minor' ? <Warn>{adv.text}</Warn> : <Note>{adv.text}</Note>}
        <Field label={L('Fase', 'Phase')}><select className={inputCls} value={b.phase} onChange={e => set({ phase: e.target.value as BoxingNutrition['phase'] })}>
          <option value="off">{L('Buiten seizoen', 'Off-season')}</option><option value="camp">{L('Wedstrijdvoorbereiding (kamp)', 'Fight camp')}</option><option value="fight_week">{L('Wedstrijdweek', 'Fight week')}</option><option value="fight_day">{L('Wedstrijddag', 'Fight day')}</option><option value="recovery">{L('Herstel na wedstrijd', 'Post-fight recovery')}</option></select></Field>
        <Section title={L('Voeding in deze fase', 'Nutrition in this phase')}><ul className="space-y-2">{FIGHT_PHASE_TEXT(b.phase, lang).map((x, i) => <li key={i} className="text-[13.5px] text-white/85">• {x}</li>)}</ul></Section>
        <Warn>{L('Nooit: uitdrogen, sauna of zweetpak om gewicht te maken, laxeermiddelen, overgeven of extreem weinig eten. Voor gewicht maken vlak voor een weging: alleen onder begeleiding van een sportdiëtist of sportarts.', 'Never: dehydration, sauna or sweat suits to make weight, laxatives, vomiting or extremely low intake. For making weight close to a weigh-in: only under supervision of a sports dietitian or sports physician.')}</Warn>
      </>}
    </div>
  );
}
