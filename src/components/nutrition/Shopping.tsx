'use client';
import { useEffect, useMemo, useState } from 'react';
import { groceryList } from '@/lib/nutrition';
import type { Weekday } from '@/lib/engine/types';
import { Check, Copy } from '@/ui/icons';
import { Button, Chip, Stepper, cx } from '@/ui/primitives';
import { AISLE_EN } from './labels';
import { Pill, Section, useL } from './NutUI';
import { Note, Warn } from './Intake';
import { useNutrition } from './useNutrition';

const DAYS: [string, string][] = [['Ma', 'Mon'], ['Di', 'Tue'], ['Wo', 'Wed'], ['Do', 'Thu'], ['Vr', 'Fri'], ['Za', 'Sat'], ['Zo', 'Sun']];
export function Shopping({ toast }: { toast: (m: string) => void }) {
  const L = useL(); const nu = useNutrition(); const { n, wd, locale } = nu;
  const plan = n.plan!;
  const [days, setDays] = useState<Weekday[]>([0, 1, 2, 3, 4, 5, 6]);
  const [persons, setPersons] = useState(plan.persons);
  const key = `formai:shop:${plan.createdAt}:${plan.seed}`;
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => { try { setChecked(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { setChecked([]); } }, [key]);
  const toggle = (id: string) => setChecked(c => { const v = c.includes(id) ? c.filter(x => x !== id) : [...c, id]; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } return v; });
  const pantry = n.memory.pantry;
  const g = useMemo(() => groceryList(plan, { weekdays: days, persons, pantry, prefs: n.prefs ?? undefined }), [plan, days, persons, pantry, n.prefs]);
  const setPantry = (id: string) => nu.saveNutrition({ memory: { ...n.memory, pantry: pantry.includes(id) ? pantry.filter(x => x !== id) : [...pantry, id] } });
  const budget = n.prefs?.budgetWeek ? (n.prefs.budgetWeek * days.length) / 7 : n.prefs?.budgetDay ? n.prefs.budgetDay * days.length : null;
  const eur = (v: number) => `€${v.toFixed(2).replace('.', locale === 'en' ? '.' : ',')}`;
  const copy = async () => {
    const txt = g.aisles.map(a => `${locale === 'en' ? AISLE_EN[a.aisle] : a.aisle}\n${a.lines.filter(l => !l.inPantry).map(l => `- ${l.name}: ${l.label}`).join('\n')}`).join('\n\n');
    try { await navigator.clipboard.writeText(txt); toast(L('Lijst gekopieerd', 'List copied')); } catch { toast(L('Kopiëren lukt niet in deze browser', 'Copy not available in this browser')); }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        <Chip active={days.length === 7} onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>{L('Hele week', 'Whole week')}</Chip>
        <Chip active={days.length === 1 && days[0] === wd} onClick={() => setDays([wd])}>{L('Vandaag', 'Today')}</Chip>
        {DAYS.map((d, i) => <Chip key={i} active={days.length < 7 && days.includes(i as Weekday)} onClick={() => setDays(x => (x.length === 7 ? [i as Weekday] : x.includes(i as Weekday) ? (x.length > 1 ? x.filter(y => y !== i) : x) : [...x, i as Weekday].sort() as Weekday[]))}>{d[locale === 'en' ? 1 : 0]}</Chip>)}
      </div>
      <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] text-white/70">{L('Personen', 'People')}</span><Stepper value={persons} onChange={setPersons} min={1} max={8} /></div>
      <div className="p-4 rounded-[22px] bg-graphite border border-line space-y-1">
        <div className="flex items-end justify-between"><p className="text-[13px] text-white/60">{L('Geschatte kosten', 'Estimated cost')}</p><p className="font-display text-[26px] font-bold tabular-nums">{eur(g.total)}</p></div>
        <p className="text-[12px] text-white/50">{eur(g.perDay)} {L('per dag', 'per day')}{g.saving > 0.5 ? ` · ${L('tot', 'up to')} ${eur(g.saving)} ${L('goedkoper met de alternatieven hieronder', 'cheaper with the alternatives below')}` : ''}</p>
        {budget != null && <p className={cx('text-[12.5px]', g.total > budget ? 'text-amber-200' : 'text-lime')}>{L('Budget', 'Budget')} {eur(budget)}: {g.total > budget ? L(`${eur(g.total - budget)} erboven`, `${eur(g.total - budget)} over`) : L('binnen budget', 'within budget')}</p>}
      </div>
      {budget != null && g.total > budget && <Warn>{L('Boven budget: kies hieronder de goedkopere alternatieven, of zet “Goedkope maaltijden” aan in je voorkeuren voor een nieuw plan.', 'Over budget: pick the cheaper alternatives below, or turn on “Cheap meals” in your preferences for a new plan.')}</Warn>}
      {g.aisles.map(a => (
        <Section key={a.aisle} title={locale === 'en' ? AISLE_EN[a.aisle] : a.aisle}>
          <ul className="rounded-[20px] bg-graphite border border-line divide-y divide-line">{a.lines.map(l => { const on = checked.includes(l.foodId); return (
            <li key={l.foodId} className={cx('px-3 py-2.5 flex items-center gap-3', (on || l.inPantry) && 'opacity-50')}>
              <button onClick={() => toggle(l.foodId)} aria-pressed={on} aria-label={l.name} className={cx('size-6 shrink-0 rounded-lg border grid place-items-center', on ? 'bg-lime border-lime text-ink' : 'border-white/30')}>{on && <Check size={14} strokeWidth={3} />}</button>
              <div className="flex-1 min-w-0"><p className={cx('text-[14px]', on && 'line-through')}>{l.name}</p>
                <p className="text-[11.5px] text-white/50">{l.label} · ± {eur(l.price)}{l.cheaper && !l.inPantry ? ` · ${L('goedkoper', 'cheaper')}: ${l.cheaper.name} (−${eur(l.cheaper.saving)})` : ''}</p></div>
              <button onClick={() => setPantry(l.foodId)} className={cx('h-7 px-2 rounded-full text-[11px] font-semibold border', l.inPantry ? 'bg-lime/15 text-lime border-lime/40' : 'border-line text-white/50')}>{l.inPantry ? L('In huis', 'Have it') : L('Heb ik', 'Have it?')}</button>
            </li>); })}</ul>
        </Section>
      ))}
      <Button variant="soft" className="w-full" onClick={copy}><Copy size={15} />{L('Kopieer boodschappenlijst', 'Copy shopping list')}</Button>
      <Note>{L('Prijzen zijn grove schattingen van Nederlandse supermarktprijzen per 100 g; verpakkingsgroottes en aanbiedingen verschillen. “In huis” onthoudt de app voor volgende lijsten.', 'Prices are rough estimates of Dutch supermarket prices per 100 g; pack sizes and offers vary. “Have it” is remembered for future lists.')}</Note>
      <Pill>{g.aisles.reduce((a, x) => a + x.lines.length, 0)} {L('producten', 'items')}</Pill>
    </div>
  );
}
