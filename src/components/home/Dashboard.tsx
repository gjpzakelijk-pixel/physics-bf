'use client';
import { useState } from 'react';
import { getExercise } from '@/lib/engine/exercises';
import { computePRs } from '@/lib/engine/progression';
import { sportsOnDay } from '@/lib/engine/sports';
import type { Proposal } from '@/lib/engine/adapt';
import { noteText } from '@/lib/i18n';
import { dateFor, isoWeek, programStarted, programWeekRaw, todayWeekday } from '@/lib/dates';
import { useApp } from '@/lib/store/app-store';
import { mobBus } from '../mobility/mobStore';
import { RecoveryHomeCard } from '../recovery/Dashboard';
import { ProposalCard } from '../recovery/Proposal';
import { PendingSportCard, SportsEntryCard, WeekPlanCard } from '../sports/Sports';
import { AskAiButton } from '../ai/PhysicsAi';
import { CoreCard } from '../recovery/CoreModule';
import { motion } from '@/ui/motion';
import { Clock, Dumbbell, Flame, Moon, Play, Sparkles, Trophy, Check, ChevronRight, Zap } from '@/ui/icons';
import { Bar, Button, Card, Eyebrow, H1, Ring, Stat, cx } from '@/ui/primitives';

export function streakWeeks(sessions: { startedAt: string; status: string }[]) {
  const weeks = new Set(sessions.filter(s => s.status === 'finished').map(s => isoWeek(new Date(s.startedAt))));
  let n = 0; const d = new Date();
  if (!weeks.has(isoWeek(d))) d.setDate(d.getDate() - 7); // current week not yet started doesn't break the streak
  while (weeks.has(isoWeek(d))) { n++; d.setDate(d.getDate() - 7); }
  return n;
}

export function AdaptCard({ proposal, onDone }: { proposal: Proposal; onDone?: (msg: string) => void }) {
  const { t, applyProposal, dismissAdapt } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="p-5 border-lime/30 bg-[linear-gradient(135deg,rgba(142,209,252,0.09),transparent_60%)]">
        <div className="flex items-center gap-2 text-lime text-[12px] font-bold uppercase tracking-[0.16em]"><Sparkles size={14} />{t('adapt.title')}</div>
        <p className="text-[14.5px] mt-2 text-white/90">{noteText(t, proposal.summary)}</p>
        <ul className="mt-3 space-y-2">{proposal.reasons.map((r, i) => <li key={i} className="text-[13px] text-white/70 leading-relaxed">• {noteText(t, r)}</li>)}</ul>
        <div className="flex gap-2 mt-4">
          {proposal.actions.length > 0 && <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); const ch = await applyProposal(proposal, 'rules'); onDone?.(ch.map(c => noteText(t, c)).join(' · ')); }}>{t('adapt.accept')}</Button>}
          <Button size="sm" variant="ghost" onClick={dismissAdapt}>{t('adapt.dismiss')}</Button>
        </div>
      </Card>
    </motion.div>
  );
}

export function Dashboard({ onStart, goTraining, toast, openPerf, openActs }: { onStart: () => void; goTraining: () => void; toast: (m: string) => void; openPerf?: () => void; openActs?: () => void }) {
  const { t, locale, state, today, currentWeek, activeSession } = useApp();
  const { profile, program, sessions } = state;
  if (!profile || !program) return null;
  const hour = new Date().getHours();
  const greet = hour < 12 ? t('home.morning') : hour < 18 ? t('home.afternoon') : t('home.evening');
  const wd = todayWeekday();
  const finished = sessions.filter(s => s.status === 'finished');
  const doneIds = new Set(finished.map(s => s.dayId));
  const weekDays = program.days.filter(d => d.week === currentWeek);
  const doneThisWeek = weekDays.filter(d => doneIds.has(d.id)).length;
  const todayDone = today && doneIds.has(today.id);
  const started = programStarted(program);
  const nextDay = !started ? weekDays[0] : weekDays.find(d => d.weekday > wd && !doneIds.has(d.id)) ?? program.days.find(d => d.week === currentWeek + 1);
  const prs = computePRs(finished).slice(0, 3);
  const restNext = ([1, 2, 3, 4, 5, 6, 7] as number[]).map(o => (wd + o) % 7).find(d => !weekDays.some(x => x.weekday === d) && sportsOnDay(profile, d as 0).length === 0);
  const blockOver = programWeekRaw(program) > program.weeks;
  const hero = today && !todayDone && today.exercises.length ? today : null;
  const sportToday = sportsOnDay(profile, wd)[0];
  const totalMin = hero?.estMinutes ?? 0;
  const lastW = state.measurements.at(-1)?.weightKg ?? profile.weightKg;

  return (
    <div className="space-y-5">
      <header className="pt-2">
        <Eyebrow>{new Date().toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</Eyebrow>
        <H1 className="mt-2 text-[46px]">{greet},{'\n'}<span className="text-lime">{profile.name}</span></H1>
      </header>

      <PendingSportCard />
      <RecoveryHomeCard />
      <ProposalCard onStart={onStart} />
      <WeekPlanCard />
      <SportsEntryCard />
      <AskAiButton page="Home" detail={locale === 'nl' ? 'dagoverzicht: training, herstel, sporten' : 'daily overview: training, recovery, sports'} />
      {state.pendingAdapt && <AdaptCard proposal={state.pendingAdapt} onDone={toast} />}
      {openActs && (
        <Card onClick={openActs} className="p-5 flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-graphite border border-lime/40 text-lime grid place-items-center shrink-0"><Play size={20} fill="currentColor" /></div>
          <div className="flex-1">
            <div className="font-display uppercase font-bold text-xl leading-none">{t('act.hub_title')}</div>
            <div className="text-[12.5px] text-white/65 mt-1">{t('act.home_sub')}</div>
          </div>
          <ChevronRight size={18} className="text-mute" />
        </Card>
      )}
      <Card onClick={() => mobBus.open({ kind: 'hub' })} className="p-5 flex items-center gap-4">
        <div className="size-12 rounded-2xl bg-graphite border border-lime/40 text-lime grid place-items-center shrink-0"><Sparkles size={20} /></div>
        <div className="flex-1">
          <div className="font-display uppercase font-bold text-xl leading-none">{t('mob.hub_title')}</div>
          <div className="text-[12.5px] text-white/65 mt-1">{t('mob.home_sub')}</div>
        </div>
        <ChevronRight size={18} className="text-mute" />
      </Card>
      {openPerf && (
        <Card onClick={openPerf} className="p-5 flex items-center gap-4 bg-[radial-gradient(120%_140%_at_100%_0%,rgba(142,209,252,0.2),transparent_60%)]">
          <div className="size-12 rounded-2xl bg-lime text-ink grid place-items-center shrink-0"><Zap size={22} /></div>
          <div className="flex-1">
            <div className="font-display uppercase font-bold text-xl leading-none">{t('perf.title')}</div>
            <div className="text-[12.5px] text-white/65 mt-1">{profile.athlete?.enabled ? `${t(`sport.${profile.athlete.primarySport}`)} · ${t('perf.open')}` : t('perf.cta_sub')}</div>
          </div>
          <ChevronRight size={18} className="text-mute" />
        </Card>
      )}
      {blockOver && <Card className="p-4 text-[13px] text-white/80" onClick={goTraining}>✓ {t('train.regenerate')} →</Card>}

      {/* Today */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <div className="relative overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(140%_120%_at_100%_0%,#0c2636_0%,#121212_45%,#0f0f0f_100%)] p-6">
          <div className="absolute -right-10 -top-10 size-48 rounded-full bg-lime/10 blur-3xl" />
          <div className="flex items-center justify-between">
            <Eyebrow className="text-lime">{t('home.today')} · {t('train.week', { n: currentWeek })}</Eyebrow>
            {hero?.deload && <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-white/10">{t('train.deload')}</span>}
          </div>
          {activeSession ? <>
            <div className="font-display uppercase font-bold text-[40px] leading-none mt-3">{t(program.days.find(d => d.id === activeSession.dayId)?.title ?? 'day.full_a')}</div>
            <Button size="lg" className="w-full mt-6" onClick={onStart}><Play size={18} fill="currentColor" />{t('home.resume')}</Button>
          </> : hero ? <>
            <div className="font-display uppercase font-bold text-[44px] leading-[0.9] mt-3">{t(hero.title)}</div>
            <div className="flex gap-4 mt-3 text-[13px] text-white/70">
              <span className="flex items-center gap-1.5"><Clock size={14} />{totalMin} {t('common.min')}</span>
              <span className="flex items-center gap-1.5"><Dumbbell size={14} />{t('home.exercises', { n: hero.exercises.length })}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-4">{hero.exercises.slice(0, 4).map(e => <span key={e.exerciseId} className="text-[12px] px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10">{getExercise(e.exerciseId)?.name[locale]}</span>)}
              {hero.exercises.length > 4 && <span className="text-[12px] px-2.5 py-1 text-mute">+{hero.exercises.length - 4}</span>}</div>
            <Button size="lg" className="w-full mt-6" onClick={onStart}><Play size={18} fill="currentColor" />{t('home.start')}</Button>
          </> : <>
            <div className="font-display uppercase font-bold text-[44px] leading-[0.9] mt-3 flex items-center gap-3">{todayDone ? <><Check className="text-lime" size={36} />{t('common.done')}</> : sportToday ? <><Flame size={32} className="text-lime" />{t('home.sport_today', { sport: sportToday.sport })}</> : <><Moon size={32} className="text-white/60" />{t('home.rest_today')}</>}</div>
            <p className="text-[14px] text-white/70 mt-2">{todayDone ? t('home.done_today') : sportToday ? t('home.sport_sub') : t('home.rest_sub')}</p>
            {nextDay && <button onClick={goTraining} className="mt-5 w-full flex items-center justify-between rounded-2xl bg-white/[0.05] border border-white/10 px-4 py-3 text-left">
              <span><span className="block text-[11px] uppercase tracking-wider text-mute">{t('home.next')}</span><span className="font-semibold">{t(nextDay.title)} · {t(`wd.${nextDay.weekday}`)}</span></span><ChevronRight size={18} />
            </button>}
          </>}
        </div>
      </motion.div>

      <CoreCard />

      {/* Week strip */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <Eyebrow>{t('home.week')}</Eyebrow>
          <span className="text-[12px] text-mute">{t('home.of', { a: doneThisWeek, b: weekDays.length })}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {[0, 1, 2, 3, 4, 5, 6].map(d => {
            const day = weekDays.find(x => x.weekday === d);
            const done = day && doneIds.has(day.id), isToday = started && d === wd;
            const date = dateFor(program, currentWeek, d as 0);
            return (
              <div key={d} className={cx('rounded-2xl py-2.5 flex flex-col items-center gap-1.5 border', isToday ? 'border-lime/60' : 'border-transparent', day ? 'bg-graphite' : 'bg-transparent')}>
                <span className={cx('text-[10px] uppercase font-semibold', isToday ? 'text-lime' : 'text-mute')}>{t(`wds.${d}`)}</span>
                <span className="font-display text-lg font-bold leading-none">{date.getDate()}</span>
                <span className={cx('size-1.5 rounded-full', done ? 'bg-lime' : day ? 'bg-white/40' : 'bg-transparent')} />
                {sportsOnDay(profile, d as 0).length > 0 && <span className="text-[8.5px] font-bold uppercase tracking-wide text-lime/90 leading-none">{t(`sport.${sportsOnDay(profile, d as 0)[0].sport}`).slice(0, 3)}</span>}
              </div>
            );
          })}
        </div>
        <Bar value={weekDays.length ? doneThisWeek / weekDays.length : 0} className="mt-4" />
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-5"><div className="flex items-start justify-between"><Stat label={t('home.streak')} value={streakWeeks(sessions)} accent /><Flame className="text-lime" size={20} /></div></Card>
        <Card className="p-5"><Stat label={t('home.completed')} value={finished.length} /></Card>
        <Card className="p-5 col-span-2">
          <div className="flex items-center justify-between">
            <Stat label={t('home.weight')} value={<>{lastW}<span className="text-base text-mute font-sans ml-1">kg</span></>} sub={`${t('home.target')}: ${profile.targetWeightKg} kg`} />
            <Ring value={goalProgress(state.measurements[0]?.weightKg ?? profile.weightKg, lastW, profile.targetWeightKg)} size={72}>
              <span className="text-[12px] font-bold">{Math.round(goalProgress(state.measurements[0]?.weightKg ?? profile.weightKg, lastW, profile.targetWeightKg) * 100)}%</span>
            </Ring>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3"><Trophy size={16} className="text-lime" /><Eyebrow>{t('home.prs')}</Eyebrow></div>
        {prs.length ? <div className="divide-y divide-line">{prs.map(pr => (
          <div key={pr.exerciseId} className="flex items-center justify-between py-2.5">
            <span className="text-[14px]">{getExercise(pr.exerciseId)?.name[locale]}</span>
            <span className="font-display text-xl font-bold tabular-nums">{pr.kg}<span className="text-[12px] text-mute font-sans"> kg × {pr.reps}</span></span>
          </div>
        ))}</div> : <p className="text-[13px] text-mute">{t('home.no_prs')}</p>}
      </Card>

      {restNext !== undefined && <Card className="p-5 flex items-center justify-between">
        <div><Eyebrow>{t('home.next_rest')}</Eyebrow><div className="font-display uppercase text-2xl font-bold mt-1">{t(`wd.${restNext}`)}</div></div>
        <Moon className="text-white/40" />
      </Card>}
    </div>
  );
}

export function goalProgress(start: number, current: number, target: number) {
  if (start === target) return Math.abs(current - target) < 0.5 ? 1 : 0;
  return Math.max(0, Math.min(1, (start - current) / (start - target)));
}
