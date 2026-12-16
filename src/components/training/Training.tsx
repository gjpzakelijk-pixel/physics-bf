'use client';
import { useMemo, useState } from 'react';
import { EXERCISES, getExercise } from '@/lib/engine/exercises';
import { checkExercise } from '@/lib/engine/safety';
import { fmtWork } from '@/lib/format';
import { sportsOnDay } from '@/lib/engine/sports';
import type { Exercise, Muscle, Prescription, WorkoutDay } from '@/lib/engine/types';
import { noteText } from '@/lib/i18n';
import { dateFor } from '@/lib/dates';
import { useApp } from '@/lib/store/app-store';
import { Activity, Calendar, ChevronDown, Clock, Flame, Info, Play, Repeat, Search, Sparkles, Zap } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, H1, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { ExerciseSheet } from '../exercise/ExerciseDetail';
import { PhaseCard } from '../mobility/PhaseCard';
import { ProposalCard } from '../recovery/Proposal';
import { AgendaWeek, PendingSportCard, WeekPlanCard } from '../sports/Sports';
import { AskAiButton } from '../ai/PhysicsAi';
import { recBus } from '../recovery/useRecovery';
import { mobBus } from '../mobility/mobStore';

const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'quads', 'hamstrings', 'glutes', 'calves'];

export function Training({ onStartDay, openPerf }: { onStartDay: (d: WorkoutDay) => void; openPerf?: () => void }) {
  const { t, locale, state, currentWeek, regenerate, activeSession, plannedToday } = useApp();
  const program = state.program!;
  const [week, setWeek] = useState(currentWeek);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ ex: Exercise; rx?: Prescription } | null>(null);
  const [why, setWhy] = useState(false);
  const [lib, setLib] = useState(false);
  const [regen, setRegen] = useState(false);
  const done = new Set(state.sessions.filter(s => s.status === 'finished').map(s => s.dayId));
  const days = program.days.filter(d => d.week === week);

  return (
    <div className="space-y-5">
      <header className="pt-2 flex items-end justify-between">
        <div><Eyebrow>{t(`split.${program.split}`)} · {t(`style.${program.style}`)}</Eyebrow><H1 className="mt-2">{t('train.title')}</H1></div>
      </header>
      <div className="flex gap-2 flex-wrap">
        <Button size="sm" variant="soft" onClick={() => setWhy(true)}><Info size={15} />{t('train.why')}</Button>
        <Button size="sm" variant="soft" onClick={() => setLib(true)}><Search size={15} />{t('train.library')}</Button>
        <Button size="sm" variant="soft" onClick={() => mobBus.open({ kind: 'hub' })}><Sparkles size={15} />{t('mob.btn')}</Button>
        <Button size="sm" variant="soft" onClick={() => recBus.open({ kind: 'dashboard' })}><Activity size={15} />{t('rc.title')}</Button>
        <Button size="sm" variant="soft" onClick={() => recBus.open({ kind: 'core' })}><Flame size={15} />Core</Button>
        <Button size="sm" variant="soft" onClick={() => recBus.open({ kind: 'sports' })}><Calendar size={15} />{t('sp.title')}</Button>
        {openPerf && <Button size="sm" variant="soft" onClick={openPerf}><Zap size={15} />{state.profile?.athlete?.enabled ? t(`sport.${state.profile.athlete.primarySport}`) : 'Performance'}</Button>}
      </div>
      {program.weeks <= 6
        ? <Segmented value={week} onChange={setWeek} options={Array.from({ length: program.weeks }, (_, i) => ({ value: i + 1, label: <span className="flex items-center justify-center gap-1">{t('common.week').slice(0, 1)}{i + 1}{i + 1 === currentWeek && <span className="size-1.5 rounded-full bg-lime" />}</span> }))} />
        : <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">{Array.from({ length: program.weeks }, (_, i) => i + 1).map(w => (
            <button key={w} onClick={() => setWeek(w)} className={cx('shrink-0 h-9 min-w-11 px-3 rounded-full text-[13px] font-semibold border flex items-center gap-1', week === w ? 'bg-white text-ink border-white' : 'border-line text-white/70')}>
              {t('common.week').slice(0, 1)}{w}{w === currentWeek && <span className="size-1.5 rounded-full bg-lime" />}</button>))}</div>}
      <PendingSportCard />
      {plannedToday && <ProposalCard onStart={() => onStartDay(plannedToday)} />}
      {week === currentWeek && <><AgendaWeek /><WeekPlanCard /></>}
      <AskAiButton page="Training" detail={`week ${week}`} />
      {days[0]?.phase && <p className="text-[12.5px] text-white/70 -mt-2"><span className="text-lime font-semibold">{t('train.phase')}: {t(`phase.${days[0].phase}`)}</span> — {t(`phase_d.${days[0].phase}`)}</p>}

      <div className="space-y-3">
        {days.map(d => {
          const isOpen = open === d.id, isDone = done.has(d.id);
          const date = dateFor(program, d.week, d.weekday);
          return (
            <Card key={d.id} className={cx('overflow-hidden', isDone && 'opacity-70')}>
              <button className="w-full text-left p-5 flex items-center gap-4" onClick={() => setOpen(isOpen ? null : d.id)} aria-expanded={isOpen}>
                <div className="w-12 text-center">
                  <div className="text-[10px] uppercase text-mute font-semibold">{t(`wds.${d.weekday}`)}</div>
                  <div className="font-display text-2xl font-bold">{date.getDate()}</div>
                </div>
                <div className="flex-1">
                  <div className="font-display uppercase font-bold text-[22px] leading-none flex items-center gap-2">{t(d.title)}{d.deload && <span className="text-[9px] font-sans font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/10">{t('train.deload')}</span>}{d.flag && <span className="text-[9px] font-sans font-bold tracking-wider px-1.5 py-0.5 rounded bg-lime/15 text-lime">{t(`flag.${d.flag}`)}</span>}{isDone && <span className="text-lime text-base">✓</span>}</div>
                  <div className="text-[12px] text-mute mt-1 flex items-center gap-1.5"><Clock size={12} />{d.estMinutes} {t('common.min')} · {t('home.exercises', { n: d.exercises.length })}
                    {sportsOnDay(state.profile!, d.weekday).map(s => <span key={s.sport} className="ml-1 text-lime">+ {t(`sport.${s.sport}`)}</span>)}</div>
                </div>
                <ChevronDown size={18} className={cx('transition text-mute', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="px-5 pb-5 space-y-4">
                  <PhaseCard day={d} phase="warmup" />
                  <div className="text-[11px] uppercase tracking-wide text-lime font-semibold -mb-2">{t('mob.phase2_label')}</div>
                  <div className="divide-y divide-line rounded-2xl bg-graphite/60 border border-line">
                    {d.exercises.map((e, i) => {
                      const ex = getExercise(e.exerciseId)!;
                      return (
                        <button key={i} className="w-full text-left px-4 py-3 flex items-center gap-3" onClick={() => setSheet({ ex, rx: e })}>
                          <span className="font-display text-mute font-bold w-5">{i + 1}</span>
                          <span className="flex-1">
                            <span className="block text-[14.5px] font-medium">{ex.name[locale]}{e.priority && <span className="ml-1.5 text-lime text-[11px]">★</span>}</span>
                            <span className="block text-[12px] text-mute">{e.block ? <span className="text-lime/90">{t(`block.${e.block}`)} · </span> : null}{ex.primary.map(m => t(`m.${m}`)).join(', ')}</span>
                            {e.why && e.why.length > 0 && state.profile?.athlete?.enabled && <span className="block text-[11.5px] text-white/55">{t('why.ex', { qs: e.why.join(','), sport: state.profile.athlete.primarySport })}</span>}
                          </span>
                          <span className="text-right">
                            <span className="block font-display text-lg font-bold tabular-nums">{fmtWork(e)}</span>
                            <span className="block text-[11px] text-mute">RPE {e.rpe} · {e.restSec}s</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <PhaseCard day={d} phase="cooldown" />
                  {d.deload && <p className="text-[12px] text-mute">{t('note.deload')}</p>}
                  {!isDone && !activeSession && <Button className="w-full" onClick={() => onStartDay(d)}><Play size={16} fill="currentColor" />{t('home.start')}</Button>}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {program.adjustments.length > 0 && (
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3"><Sparkles size={15} className="text-lime" /><Eyebrow>{t('train.history')}</Eyebrow></div>
          <div className="space-y-3">{program.adjustments.slice(0, 5).map((a, i) => (
            <div key={i} className="text-[13px]">
              <div className="text-mute text-[11px]">{new Date(a.at).toLocaleString(locale === 'nl' ? 'nl-NL' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
              <div className="text-white/85">{noteText(t, a.reason)}</div>
              <ul className="text-white/60">{a.changes.map((c, j) => <li key={j}>→ {noteText(t, c)}</li>)}</ul>
            </div>
          ))}</div>
        </Card>
      )}

      <Button variant="outline" className="w-full" onClick={() => setRegen(true)}><Repeat size={15} />{t('train.regenerate')}</Button>

      <Sheet open={why} onClose={() => setWhy(false)} title={t('train.why')}>
        <ul className="space-y-3">{program.rationale.map((n, i) => <li key={i} className="flex gap-3 text-[14px] text-white/85 leading-relaxed"><span className="text-lime">●</span>{noteText(t, n)}</li>)}</ul>
      </Sheet>
      <Sheet open={regen} onClose={() => setRegen(false)} title={t('train.regenerate')}>
        <p className="text-[14px] text-white/80">{t('train.regen_confirm')}</p>
        <div className="flex gap-2 mt-5"><Button className="flex-1" onClick={async () => { await regenerate(); setRegen(false); setWeek(1); }}><Repeat size={15} />{t('common.confirm')}</Button><Button variant="ghost" onClick={() => setRegen(false)}>{t('common.cancel')}</Button></div>
      </Sheet>
      <Library open={lib} onClose={() => setLib(false)} onPick={ex => setSheet({ ex })} />
      <ExerciseSheet ex={sheet?.ex ?? null} rx={sheet?.rx} onClose={() => setSheet(null)} />
    </div>
  );
}


export function Library({ open, onClose, onPick, filter }: { open: boolean; onClose: () => void; onPick: (ex: Exercise) => void; filter?: (e: Exercise) => boolean }) {
  const { t, locale, state } = useApp();
  const [q, setQ] = useState('');
  const [m, setM] = useState<Muscle | null>(null);
  const list = useMemo(() => EXERCISES.filter(e => (!m || e.primary.includes(m)) && (!q || e.name[locale].toLowerCase().includes(q.toLowerCase())) && (!filter || filter(e))), [q, m, locale, filter]);
  return (
    <Sheet open={open} onClose={onClose} title={t('train.library')} full>
      <div className="relative mb-3"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('lib.search')} className={cx(inputCls, 'pl-10')} /></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-3">
        <Chip active={!m} onClick={() => setM(null)} className="shrink-0">{t('lib.all')}</Chip>
        {MUSCLES.map(x => <Chip key={x} active={m === x} onClick={() => setM(x)} className="shrink-0">{t(`m.${x}`)}</Chip>)}
      </div>
      <div className="divide-y divide-line">
        {list.map(e => {
          const ok = state.profile ? checkExercise(e, state.profile).ok : true;
          return (
            <button key={e.id} onClick={() => onPick(e)} className="w-full text-left py-3 flex items-center justify-between gap-3">
              <span><span className={cx('block text-[14.5px] font-medium', !ok && 'text-white/40 line-through')}>{e.name[locale]}</span>
                <span className="block text-[12px] text-mute">{e.primary.map(x => t(`m.${x}`)).join(', ')} · {e.equipment.map(x => t(`eq.${x}`)).join(', ')}</span></span>
              {!ok && <span className="text-[10px] text-[#ff8a8a] shrink-0">{t('ex.blocked')}</span>}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
