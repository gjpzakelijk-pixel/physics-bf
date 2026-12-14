'use client';
// Athlete profile: sport (50), position/discipline, level, schedule, goals with priority, modes, readiness and plan length.
import { useMemo, useState } from 'react';
import { CATALOG, sportDef, type SportCategory } from '@/lib/engine/performance/catalog';
import { defaultAthlete, PROGRAM_LENGTHS, type AthleteLevel, type AthleteProfile } from '@/lib/engine/performance/athlete';
import { GOAL_IDS, MODES, type Mode } from '@/lib/engine/performance/qualities';
import type { Profile, SportIntensity, Weekday } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { Check, Search } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Segmented, Stepper, cx, inputCls } from '@/ui/primitives';

const CATS: SportCategory[] = ['combat', 'team', 'racket', 'endurance', 'strength', 'board', 'other'];
const CAT_L: Record<SportCategory, { en: string; nl: string }> = {
  combat: { en: 'Combat', nl: 'Vechtsport' }, team: { en: 'Team sports', nl: 'Teamsport' }, racket: { en: 'Racket', nl: 'Racketsport' },
  endurance: { en: 'Endurance', nl: 'Duursport' }, strength: { en: 'Strength & gym', nl: 'Kracht & gym' }, board: { en: 'Board & snow', nl: 'Board & sneeuw' }, other: { en: 'Other', nl: 'Overig' },
};
const WD: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export function AthleteForm({ onSaved }: { onSaved: () => void }) {
  const { t, locale, state, updateProfile } = useApp();
  const p = state.profile!;
  const init = p.athlete ?? defaultAthlete(p.sports?.find(s => s.main)?.sport && sportDef(p.sports.find(s => s.main)!.sport) ? p.sports.find(s => s.main)!.sport : 'boxing');
  const [a, setA] = useState<AthleteProfile>({ ...init, enabled: true });
  const mainCommit = p.sports?.find(s => s.sport === a.primarySport) ?? p.sports?.find(s => s.main);
  const [sportDays, setSportDays] = useState<Weekday[]>(mainCommit?.days ?? []);
  const [intensity, setIntensity] = useState<SportIntensity>(mainCommit?.intensity ?? 'hard');
  const [gymDays, setGymDays] = useState(p.daysPerWeek);
  const [minutes, setMinutes] = useState(p.minutesPerWorkout);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const sp = sportDef(a.primarySport)!;
  const set = <K extends keyof AthleteProfile>(k: K, v: AthleteProfile[K]) => setA(x => ({ ...x, [k]: v }));
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const filtered = useMemo(() => CATALOG.filter(s => !q || s.name.nl.toLowerCase().includes(q.toLowerCase()) || s.name.en.toLowerCase().includes(q.toLowerCase())), [q]);

  const save = async (enabled = true) => {
    setBusy(true);
    const others = (p.sports ?? []).filter(s => s.sport !== a.primarySport).map(s => ({ ...s, main: false }));
    const np: Profile = {
      ...p, daysPerWeek: gymDays, minutesPerWorkout: minutes,
      athlete: { ...a, enabled, rounds: sp.rounds ? a.rounds ?? sp.rounds : undefined },
      sports: enabled && sportDays.length ? [{ sport: a.primarySport, days: sportDays, intensity, main: true }, ...others] : p.sports,
    };
    await updateProfile(np, true);
    setBusy(false); onSaved();
  };

  return (
    <div className="space-y-6">
      <section>
        <Eyebrow className="mb-2">{t('perf.choose_sport')}</Eyebrow>
        <div className="relative mb-3"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('perf.search_sport')} className={cx(inputCls, 'pl-10')} /></div>
        <div className="max-h-[280px] overflow-y-auto rounded-2xl border border-line divide-y divide-line">
          {CATS.map(c => {
            const list = filtered.filter(s => s.cat === c);
            if (!list.length) return null;
            return (
              <div key={c} className="p-3">
                <div className="text-[11px] uppercase tracking-wider text-mute mb-2">{CAT_L[c][locale]}</div>
                <div className="flex flex-wrap gap-2">{list.map(s => <Chip key={s.id} active={a.primarySport === s.id} onClick={() => setA(x => ({ ...x, primarySport: s.id, roles: {}, rounds: s.rounds }))}>{s.name[locale]}</Chip>)}</div>
              </div>
            );
          })}
        </div>
      </section>

      {(sp.roles ?? []).map(g => (
        <section key={g.id}>
          <Eyebrow className="mb-2">{g.name[locale]}</Eyebrow>
          <div className="flex flex-wrap gap-2">{g.options.map(o => <Chip key={o.id} active={a.roles[g.id] === o.id} onClick={() => set('roles', { ...a.roles, [g.id]: a.roles[g.id] === o.id ? '' : o.id })}>{o.name[locale]}</Chip>)}</div>
        </section>
      ))}

      {sp.rounds && (
        <section className="grid grid-cols-2 gap-3">
          <div><Eyebrow className="mb-2">{locale === 'nl' ? 'Rondes' : 'Rounds'}</Eyebrow><Stepper value={a.rounds?.n ?? sp.rounds.n} min={1} max={15} onChange={v => set('rounds', { n: v, min: a.rounds?.min ?? sp.rounds!.min })} /></div>
          <div><Eyebrow className="mb-2">{locale === 'nl' ? 'Minuten per ronde' : 'Minutes per round'}</Eyebrow><Stepper value={a.rounds?.min ?? sp.rounds.min} min={1} max={5} onChange={v => set('rounds', { n: a.rounds?.n ?? sp.rounds!.n, min: v })} /></div>
        </section>
      )}

      <section>
        <Eyebrow className="mb-2">{t('perf.secondary')}</Eyebrow>
        <select value={a.secondarySport ?? ''} onChange={e => set('secondarySport', e.target.value || undefined)} className={inputCls}>
          <option value="">{t('perf.none')}</option>
          {CATALOG.filter(s => s.id !== a.primarySport).map(s => <option key={s.id} value={s.id}>{s.name[locale]}</option>)}
        </select>
      </section>

      <section>
        <Eyebrow className="mb-2">{t('perf.level')}</Eyebrow>
        <div className="flex flex-wrap gap-2">{(['recreational', 'amateur', 'competitive', 'professional'] as AthleteLevel[]).map(l => <Chip key={l} active={a.level === l} onClick={() => set('level', l)}>{t(`lvl.${l}`)}</Chip>)}</div>
        <div className="mt-3"><Eyebrow className="mb-2">{t('perf.years')}</Eyebrow><Stepper value={a.yearsExperience} min={0} max={40} onChange={v => set('yearsExperience', v)} /></div>
      </section>

      <section>
        <Eyebrow className="mb-2">{t('perf.sport_days')}</Eyebrow>
        <div className="flex gap-1.5">{WD.map(d => <DayBtn key={d} on={sportDays.includes(d)} label={t(`wds.${d}`)} onClick={() => setSportDays(toggleIn(sportDays, d))} />)}</div>
        <div className="mt-3"><Eyebrow className="mb-2">{t('perf.sport_intensity')}</Eyebrow>
          <Segmented value={intensity} onChange={setIntensity} options={(['light', 'moderate', 'hard'] as SportIntensity[]).map(v => ({ value: v, label: t(`int.${v}`) }))} /></div>
        <div className="mt-3"><Eyebrow className="mb-2">{t('perf.match_days')}</Eyebrow>
          <div className="flex gap-1.5">{WD.map(d => <DayBtn key={d} on={a.matchDays.includes(d)} label={t(`wds.${d}`)} onClick={() => set('matchDays', toggleIn(a.matchDays, d))} />)}</div></div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div><Eyebrow className="mb-2">{t('perf.gym_days')}</Eyebrow><Stepper value={gymDays} min={1} max={6} onChange={setGymDays} /></div>
        <div><Eyebrow className="mb-2">{t('perf.minutes')}</Eyebrow><Stepper value={minutes} min={30} max={120} step={5} onChange={setMinutes} /></div>
      </section>

      <section>
        <Eyebrow className="mb-1">{t('perf.goals')}</Eyebrow>
        <p className="text-[12px] text-mute mb-2">{t('perf.goals_sub')}</p>
        <div className="flex flex-wrap gap-2">{GOAL_IDS.map(g => {
          const i = a.goals.indexOf(g);
          return <Chip key={g} active={i >= 0} onClick={() => set('goals', toggleIn(a.goals, g))} icon={i >= 0 ? <span className="size-5 rounded-full bg-ink text-lime text-[11px] font-bold grid place-items-center">{i + 1}</span> : undefined}>{t(`pg.${g}`)}</Chip>;
        })}</div>
      </section>

      <section>
        <Eyebrow className="mb-2">{t('perf.modes')}</Eyebrow>
        <div className="flex flex-wrap gap-2">{MODES.map(m => <Chip key={m} active={a.modes.includes(m)} onClick={() => set('modes', toggleIn<Mode>(a.modes, m))}>{t(`mode.${m}`)}</Chip>)}</div>
      </section>

      <section className="space-y-3">
        <Eyebrow>{t('perf.readiness')}</Eyebrow>
        {(['sleep', 'fatigue', 'load'] as const).map(k => (
          <div key={k}><div className="text-[13px] text-white/75 mb-1.5">{t(`perf.${k}`)} <span className="text-mute">(1 = {k === 'sleep' ? (locale === 'nl' ? 'slecht' : 'poor') : (locale === 'nl' ? 'laag' : 'low')}, 5 = {k === 'sleep' ? (locale === 'nl' ? 'heel goed' : 'very good') : (locale === 'nl' ? 'hoog' : 'high')})</span></div>
            <Segmented value={a[k]} onChange={v => set(k, v)} options={[1, 2, 3, 4, 5].map(v => ({ value: v as 1, label: String(v) }))} /></div>
        ))}
      </section>

      <section>
        <Eyebrow className="mb-2">{t('perf.weeks')}</Eyebrow>
        <div className="flex flex-wrap gap-2">{PROGRAM_LENGTHS.map(w => <Chip key={w} active={a.programWeeks === w} onClick={() => set('programWeeks', w)}>{t('perf.weeks_n', { n: w })}</Chip>)}</div>
      </section>

      <Card className="p-4 text-[12.5px] text-white/70">{t('ob.limits.disclaimer')} {locale === 'nl' ? 'Je beperkingen en oefenvoorkeuren beheer je via Profiel → Bewerken.' : 'Manage limitations and exercise preferences via Profile → Edit.'}</Card>
      <Button size="lg" className="w-full" disabled={busy} onClick={() => save(true)}><Check size={16} />{t('perf.save_generate')}</Button>
      {p.athlete?.enabled && <Button variant="ghost" className="w-full" disabled={busy} onClick={() => save(false)}>{t('perf.disable')}</Button>}
    </div>
  );
}

function DayBtn({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={cx('flex-1 h-11 rounded-xl text-[12px] font-semibold border transition', on ? 'bg-lime text-ink border-lime' : 'bg-graphite/60 border-line text-white/75')}>{label}</button>;
}
