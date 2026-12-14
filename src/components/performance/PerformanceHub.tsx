'use client';
// Sports Performance hub: overview, athlete profile, plan, dashboard, testing, competitions, recovery, drills and exercise library.
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { EXERCISES, getExercise } from '@/lib/engine/exercises';
import { athleteOf, relevance, sportExercises, targetQualities, whyQualities } from '@/lib/engine/performance/athlete';
import { fitsSport, sportDef } from '@/lib/engine/performance/catalog';
import { QUALITY_GROUPS, type QualityGroup } from '@/lib/engine/performance/qualities';
import { axisScores, recoveryStatus } from '@/lib/engine/performance/tests';
import { computePRs, sessionVolume } from '@/lib/engine/progression';
import { checkExercise } from '@/lib/engine/safety';
import type { Exercise, Prescription, WorkoutDay } from '@/lib/engine/types';
import { dateFor, programStart } from '@/lib/dates';
import { useApp } from '@/lib/store/app-store';
import { Calendar, ChevronLeft, Moon, Play, Plus, Search, Trash2, Trophy, Zap } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, H1, Segmented, cx, inputCls } from '@/ui/primitives';
import { ExerciseSheet } from '../exercise/ExerciseDetail';
import { AthleteForm } from './AthleteForm';
import { DrillsPanel } from './Drills';
import { Radar } from './Radar';
import { TestsPanel } from './TestsPanel';

type Tab = 'home' | 'profile' | 'plan' | 'dashboard' | 'tests' | 'calendar' | 'recovery' | 'drills' | 'library';
const TABS: Tab[] = ['home', 'profile', 'plan', 'dashboard', 'tests', 'calendar', 'recovery', 'drills', 'library'];

export function PerformanceHub({ open, inline, onClose, onStartDay, goCoach, goTraining, toast }: {
  open: boolean; inline?: boolean; onClose: () => void; onStartDay: (d: WorkoutDay) => void; goCoach: () => void; goTraining: () => void; toast: (m: string) => void;
}) {
  const { t, state } = useApp();
  const athlete = state.profile ? athleteOf(state.profile) : null;
  const [tab, setTab] = useState<Tab>(athlete ? 'home' : 'profile');
  if (!inline && (!open || typeof document === 'undefined')) return null;
  const active = athlete ? tab : 'profile';
  const body = (
      <div className={inline ? 'pt-2' : 'max-w-[520px] mx-auto px-5 pt-[max(env(safe-area-inset-top),14px)] pb-16'}>
        <div className="flex items-center gap-3 mb-4">
          {!inline && <button onClick={onClose} aria-label={t('perf.back')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><ChevronLeft size={20} /></button>}
          <div><Eyebrow>{athlete ? t(`sport.${athlete.primarySport}`) : t('perf.sub')}</Eyebrow><div className="font-display uppercase font-bold text-2xl leading-none mt-1">{t('perf.title')}</div></div>
        </div>
        {athlete && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-4 sticky top-0 z-10 bg-ink/95 backdrop-blur pt-1">
            {TABS.map(x => <Chip key={x} active={active === x} onClick={() => setTab(x)} className="shrink-0">{t(`perf.tab.${x}`)}</Chip>)}
            <Chip onClick={() => { onClose(); goCoach(); }} className="shrink-0">AI Coach</Chip>
          </div>
        )}
        {active === 'home' && <HomePanel go={setTab} onStartDay={d => { onClose(); onStartDay(d); }} goTraining={() => { onClose(); goTraining(); }} />}
        {active === 'profile' && <AthleteForm onSaved={() => { toast(t('perf.saved')); setTab('home'); }} />}
        {active === 'plan' && <PlanPanel onStartDay={d => { onClose(); onStartDay(d); }} goTraining={() => { onClose(); goTraining(); }} />}
        {active === 'dashboard' && <DashboardPanel />}
        {active === 'tests' && <TestsPanel />}
        {active === 'calendar' && <CalendarPanel toast={toast} />}
        {active === 'recovery' && <RecoveryPanel toast={toast} />}
        {active === 'drills' && <DrillsPanel sport={athlete?.primarySport} />}
        {active === 'library' && <LibraryPanel />}
      </div>
  );
  if (inline) return body;
  return createPortal(
    <div className="fixed inset-0 z-40 bg-ink overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label={t('perf.title')}>{body}</div>,
    document.body,
  );
}

const DAY = 864e5;
const daysUntil = (iso: string) => Math.ceil((new Date(iso + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / DAY);

function currentPhase(prog: ReturnType<typeof useApp>['state']['program'], week: number) {
  return prog?.phases?.find(s => week >= s.from && week <= s.to)?.phase;
}

// ───────── Overview ─────────
function HomePanel({ go, onStartDay, goTraining }: { go: (t: Tab) => void; onStartDay: (d: WorkoutDay) => void; goTraining: () => void }) {
  const { t, locale, state, today, currentWeek, activeSession } = useApp();
  const a = athleteOf(state.profile!)!;
  const sp = sportDef(a.primarySport)!;
  const phase = currentPhase(state.program, currentWeek);
  const W = targetQualities(a);
  const top = [...W.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([q]) => q);
  const next = a.competitions.filter(c => daysUntil(c.date) >= 0).sort((x, y) => x.date.localeCompare(y.date))[0];
  const rec = recoveryStatus(state.tests ?? [], state.sessions);
  const roles = (sp.roles ?? []).map(g => g.options.find(o => o.id === a.roles[g.id])?.name[locale]).filter(Boolean).join(' · ');
  return (
    <div className="space-y-4">
      <Card className="p-5 bg-[radial-gradient(120%_120%_at_100%_0%,rgba(142,209,252,0.18),transparent_60%)]">
        <Eyebrow>{t(`lvl.${a.level}`)}{roles && ` · ${roles}`}</Eyebrow>
        <H1 className="mt-2">{sp.name[locale]}</H1>
        <div className="flex flex-wrap gap-1.5 mt-3">{top.map(q => <span key={q} className="text-[11.5px] px-2.5 py-1 rounded-full bg-lime/15 text-lime">{t(`q.${q}`)}</span>)}</div>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4" onClick={() => go('plan')}>
          <Eyebrow>{t('perf.phase_now')}</Eyebrow>
          <div className="font-display uppercase font-bold text-2xl mt-1">{phase ? t(`phase.${phase}`) : '–'}</div>
          <div className="text-[12px] text-mute">{t('perf.week_of', { w: currentWeek, n: state.program?.weeks ?? 0 })}</div>
        </Card>
        <Card className="p-4" onClick={() => go('calendar')}>
          <Eyebrow>{t('perf.next_comp')}</Eyebrow>
          {next ? <><div className="font-display uppercase font-bold text-2xl mt-1 truncate">{next.name}</div><div className="text-[12px] text-mute">{t('perf.days_to', { n: daysUntil(next.date) })}</div></>
            : <div className="text-[13px] text-white/60 mt-2">{t('perf.no_comp')}</div>}
        </Card>
        <Card className="p-4 col-span-2" onClick={() => go('recovery')}>
          <div className="flex items-center justify-between"><Eyebrow>{t('perf.recovery_status')}</Eyebrow><Moon size={15} className="text-lime" /></div>
          <div className="text-[15px] font-semibold mt-1">{rec ? `${t(`perf.rec.${rec.level}`)} · ${rec.value}/100` : t('perf.rec.none')}</div>
        </Card>
      </div>
      <Card className="p-5">
        <Eyebrow>{t('perf.today')}</Eyebrow>
        {today ? (
          <>
            <div className="font-display uppercase font-bold text-2xl mt-1">{t(today.title)}{today.flag && <span className="ml-2 text-[10px] font-sans px-1.5 py-0.5 rounded bg-lime/15 text-lime align-middle">{t(`flag.${today.flag}`)}</span>}</div>
            <div className="text-[12px] text-mute">{today.estMinutes} {t('common.min')} · {t('home.exercises', { n: today.exercises.length })}</div>
            <Blocks day={today} />
            {!activeSession && <Button className="w-full mt-4" onClick={() => onStartDay(today)}><Play size={15} fill="currentColor" />{t('perf.start')}</Button>}
          </>
        ) : <p className="text-[14px] text-white/70 mt-1">{t('perf.rest_today')}</p>}
        <Button variant="ghost" className="w-full mt-2" onClick={goTraining}>{t('perf.go_training')}</Button>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {(['dashboard', 'tests', 'drills', 'library'] as Tab[]).map(x => (
          <Card key={x} className="p-4" onClick={() => go(x)}><Zap size={16} className="text-lime mb-2" /><div className="font-semibold text-[14px]">{t(`perf.tab.${x}`)}</div></Card>
        ))}
      </div>
      <Button variant="outline" className="w-full" onClick={() => go('profile')}>{t('perf.tab.profile')}</Button>
    </div>
  );
}

function Blocks({ day }: { day: WorkoutDay }) {
  const { t, locale } = useApp();
  const groups = new Map<string, Prescription[]>();
  day.exercises.forEach(e => { const b = e.block ?? 'strength'; groups.set(b, [...(groups.get(b) ?? []), e]); });
  return (
    <div className="mt-3 space-y-2">
      {[...groups.entries()].map(([b, exs]) => (
        <div key={b} className="text-[12.5px]"><span className="text-lime font-semibold">{t(`block.${b}`)}</span>
          <span className="text-white/70"> · {exs.map(e => getExercise(e.exerciseId)?.name[locale]).join(', ')}</span></div>
      ))}
    </div>
  );
}

// ───────── Plan (periodisation timeline) ─────────
const PHASE_COLOR: Record<string, string> = { base: '#3c6e8f', strength: '#5aa6d6', power: '#8ED1FC', specific: '#b9e3ff', maintenance: '#4b8a7a', taper: '#ffd166', competition: '#ff8a5c', recovery: '#6ee7a0', deload: '#55606a' };
function PlanPanel({ onStartDay, goTraining }: { onStartDay: (d: WorkoutDay) => void; goTraining: () => void }) {
  const { t, locale, state, currentWeek } = useApp();
  const prog = state.program!;
  const a = athleteOf(state.profile!)!;
  const start = programStart(prog);
  const spans = prog.phases ?? [];
  const [week, setWeek] = useState(currentWeek);
  const days = prog.days.filter(d => d.week === week);
  const comps = a.competitions.map(c => ({ ...c, wk: Math.floor((new Date(c.date + 'T00:00:00').getTime() - start.getTime()) / (7 * DAY)) + 1 })).filter(c => c.wk >= 1 && c.wk <= prog.weeks);
  return (
    <div className="space-y-5">
      <Card className="p-5">
        <Eyebrow className="mb-3">{t('train.phase')} · {prog.weeks} {t('common.week').toLowerCase()}</Eyebrow>
        <div className="flex h-9 rounded-xl overflow-hidden">
          {spans.map((s, i) => <button key={i} onClick={() => setWeek(s.from)} title={t(`phase.${s.phase}`)} style={{ flex: s.to - s.from + 1, background: PHASE_COLOR[s.phase] ?? '#444' }} className="h-full border-r border-ink/60" />)}
        </div>
        <div className="relative h-4 mt-1">
          <div className="absolute -top-1 w-0.5 h-4 bg-white" style={{ left: `${((currentWeek - 0.5) / prog.weeks) * 100}%` }} />
          {comps.map(c => <Trophy key={c.id} size={13} className="absolute top-0 -ml-1.5 text-[#ffd166]" style={{ left: `${((c.wk - 0.5) / prog.weeks) * 100}%` }} />)}
        </div>
        <div className="mt-3 space-y-1.5">{spans.map((s, i) => (
          <div key={i} className="flex gap-2 text-[12.5px]"><span className="size-3 rounded-sm mt-1 shrink-0" style={{ background: PHASE_COLOR[s.phase] }} />
            <span><b>{t(`phase.${s.phase}`)}</b> <span className="text-mute">({t('common.week').slice(0, 1)}{s.from}{s.to > s.from ? `–${s.to}` : ''})</span> — <span className="text-white/70">{t(`phase_d.${s.phase}`)}</span></span></div>
        ))}</div>
      </Card>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
        {Array.from({ length: prog.weeks }, (_, i) => i + 1).map(w => (
          <button key={w} onClick={() => setWeek(w)} className={cx('shrink-0 h-9 min-w-11 px-3 rounded-full text-[13px] font-semibold border', week === w ? 'bg-white text-ink border-white' : 'border-line text-white/70', w === currentWeek && week !== w && 'border-lime/60')}>{t('common.week').slice(0, 1)}{w}</button>
        ))}
      </div>
      {days.length === 0 && <p className="text-[13px] text-mute">—</p>}
      {days.map(d => (
        <Card key={d.id} className="p-4">
          <div className="flex items-center justify-between">
            <div><div className="text-[11px] uppercase text-mute font-semibold">{dateFor(prog, d.week, d.weekday).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              <div className="font-display uppercase font-bold text-xl">{t(d.title)} {d.flag && <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-lime/15 text-lime align-middle">{t(`flag.${d.flag}`)}</span>}</div></div>
            <span className="text-[12px] text-mute">{d.estMinutes} {t('common.min')}</span>
          </div>
          <Blocks day={d} />
          {d.week === currentWeek && <Button size="sm" variant="soft" className="mt-3" onClick={() => onStartDay(d)}><Play size={13} />{t('perf.start')}</Button>}
        </Card>
      ))}
      <Button variant="outline" className="w-full" onClick={goTraining}>{t('perf.go_training')}</Button>
    </div>
  );
}

// ───────── Dashboard ─────────
function DashboardPanel() {
  const { t, locale, state } = useApp();
  const [how, setHow] = useState(false);
  const scores = axisScores(state.tests ?? [], state.sessions, state.profile!);
  const fin = state.sessions.filter(s => s.status === 'finished');
  const now = Date.now();
  const inDays = (n: number, off = 0) => fin.filter(s => { const d = now - new Date(s.startedAt).getTime(); return d >= off * DAY && d < (off + n) * DAY; });
  const planned4 = Math.max(1, (state.profile!.daysPerWeek) * 4);
  const consistency = Math.min(100, Math.round((inDays(28).length / planned4) * 100));
  const vol = (ss: typeof fin) => Math.round(ss.reduce((a, s) => a + sessionVolume(s), 0));
  const wkNow = vol(inDays(7)), wkPrev = vol(inDays(7, 7)), moNow = vol(inDays(28)), moPrev = vol(inDays(28, 28));
  const pct = (a: number, b: number) => (b > 0 ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)} %` : '–');
  const prs = computePRs(fin).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  const weak = scores.filter(s => s.score != null).sort((a, b) => a.score! - b.score!).slice(0, 3);
  const rec = recoveryStatus(state.tests ?? [], state.sessions);
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center justify-between mb-2"><Eyebrow>{t('perf.radar')}</Eyebrow><button className="text-[12px] text-lime underline underline-offset-4" onClick={() => setHow(h => !h)}>{t('perf.radar_how')}</button></div>
        {how && <p className="text-[12.5px] text-white/75 leading-relaxed mb-3">{t('perf.radar_explain')}</p>}
        <Radar scores={scores} t={t} />
        <div className="grid grid-cols-1 gap-y-1 mt-3 text-[12px]">
          {scores.map(s => <div key={s.axis} className="flex justify-between gap-3"><span className="text-white/75">{t(`axis.${s.axis}`)}</span><span className="text-mute">{t(`perf.basis.${s.basis}`, { n: s.n })}</span></div>)}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4"><Eyebrow>{t('perf.consistency')}</Eyebrow><div className="font-display text-3xl font-bold mt-1">{consistency}%</div><div className="text-[11.5px] text-mute">{inDays(28).length}/{planned4}</div></Card>
        <Card className="p-4"><Eyebrow>{t('perf.recovery_status')}</Eyebrow><div className="text-[14px] font-semibold mt-2">{rec ? t(`perf.rec.${rec.level}`) : t('perf.rec.none')}</div></Card>
        <Card className="p-4"><Eyebrow>{t('perf.weekly')}</Eyebrow><div className="font-display text-2xl font-bold mt-1">{wkNow.toLocaleString(locale)} kg</div><div className="text-[11.5px] text-mute">{pct(wkNow, wkPrev)}</div></Card>
        <Card className="p-4"><Eyebrow>{t('perf.monthly')}</Eyebrow><div className="font-display text-2xl font-bold mt-1">{moNow.toLocaleString(locale)} kg</div><div className="text-[11.5px] text-mute">{pct(moNow, moPrev)}</div></Card>
      </div>
      <Card className="p-5">
        <Eyebrow className="mb-2">{t('perf.improve')}</Eyebrow>
        {weak.length ? <ul className="space-y-1 text-[13.5px]">{weak.map(w => <li key={w.axis}>• {t(`axis.${w.axis}`)} — {w.score}/100</li>)}</ul> : <p className="text-[13px] text-mute">{t('perf.improve_none')}</p>}
      </Card>
      <Card className="p-5">
        <Eyebrow className="mb-2">{t('perf.prs')}</Eyebrow>
        {prs.length ? <ul className="space-y-1.5 text-[13.5px]">{prs.map(p => <li key={p.exerciseId} className="flex justify-between"><span>{getExercise(p.exerciseId)?.name[locale]}</span><span className="text-lime font-semibold">{p.kg} kg × {p.reps}</span></li>)}</ul> : <p className="text-[13px] text-mute">–</p>}
      </Card>
    </div>
  );
}

// ───────── Competition calendar ─────────
function CalendarPanel({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, updateProfile } = useApp();
  const p = state.profile!;
  const a = athleteOf(p)!;
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [prio, setPrio] = useState<'A' | 'B' | 'C'>('A');
  const [dirty, setDirty] = useState(false);
  const save = async (comps: typeof a.competitions, regen: boolean) => {
    await updateProfile({ ...p, athlete: { ...a, competitions: comps } }, regen);
    if (regen) { toast(t('perf.saved')); setDirty(false); } else setDirty(true);
  };
  const sorted = [...a.competitions].sort((x, y) => x.date.localeCompare(y.date));
  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <Eyebrow>{t('perf.comp_add')}</Eyebrow>
        <input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder={t('perf.comp_name')} className={inputCls} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputCls} aria-label={t('perf.comp_date')} />
        <Segmented value={prio} onChange={setPrio} options={(['A', 'B', 'C'] as const).map(v => ({ value: v, label: v }))} />
        <p className="text-[12px] text-mute">{t(`perf.prio.${prio}`)} · {t('perf.comp_hint')}</p>
        <Button className="w-full" disabled={!name.trim() || !date} onClick={async () => { await save([...a.competitions, { id: crypto.randomUUID(), name: name.trim(), date, priority: prio }], false); setName(''); setDate(''); }}><Plus size={15} />{t('perf.comp_add')}</Button>
      </Card>
      {dirty && <Button size="lg" className="w-full" onClick={() => save(a.competitions, true)}><Calendar size={15} />{t('perf.comp_apply')}</Button>}
      <div className="space-y-2">
        {sorted.map(c => {
          const n = daysUntil(c.date);
          return (
            <Card key={c.id} className={cx('p-4 flex items-center gap-3', n < 0 && 'opacity-50')}>
              <Trophy size={18} className="text-[#ffd166] shrink-0" />
              <div className="flex-1"><div className="font-semibold">{c.name} <span className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 ml-1">{c.priority}</span></div>
                <div className="text-[12px] text-mute">{new Date(c.date + 'T00:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { dateStyle: 'medium' })} · {n >= 0 ? t('perf.days_to', { n }) : t('perf.comp_past')}</div></div>
              <button aria-label="delete" onClick={() => save(a.competitions.filter(x => x.id !== c.id), false)} className="size-9 grid place-items-center rounded-full text-white/40"><Trash2 size={15} /></button>
            </Card>
          );
        })}
        {!sorted.length && <p className="text-[13px] text-mute">{t('perf.no_comp')}</p>}
      </div>
    </div>
  );
}

// ───────── Recovery center ─────────
function RecoveryPanel({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, checkin, applyProposal } = useApp();
  const a = athleteOf(state.profile!)!;
  const [sleep, setSleep] = useState(a.sleep as number);
  const [fatigue, setFatigue] = useState(a.fatigue as number);
  const [recovery, setRecovery] = useState(3);
  const [sheet, setSheet] = useState<Exercise | null>(null);
  const rec = recoveryStatus(state.tests ?? [], state.sessions);
  const W = targetQualities(a);
  const session = EXERCISES.filter(e => (e.pattern === 'mobility' || e.pattern === 'balance') && checkExercise(e, state.profile!).ok && fitsSport(e.id, [a.primarySport]))
    .sort((x, y) => relevance(y, W) - relevance(x, W)).slice(0, 5);
  const scale = (v: number, set: (n: number) => void) => <Segmented value={v} onChange={set} options={[1, 2, 3, 4, 5].map(n => ({ value: n, label: String(n) }))} />;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <Eyebrow>{t('perf.recovery_status')}</Eyebrow>
        <div className="font-display uppercase font-bold text-2xl mt-1">{rec ? t(`perf.rec.${rec.level}`) : t('perf.rec.none')}</div>
        {rec && <p className="text-[13.5px] text-white/75 mt-1">{t(`perf.recovery_advice.${rec.level}`)}</p>}
      </Card>
      <Card className="p-5 space-y-3">
        <Eyebrow>{t('perf.checkin')}</Eyebrow>
        <div><div className="text-[13px] mb-1.5">{t('perf.sleep')}</div>{scale(sleep, setSleep)}</div>
        <div><div className="text-[13px] mb-1.5">{t('perf.fatigue')}</div>{scale(fatigue, setFatigue)}</div>
        <div><div className="text-[13px] mb-1.5">{t('perf.recovery_rating')}</div>{scale(recovery, setRecovery)}</div>
        <Button className="w-full" onClick={async () => { await checkin({ sleep, fatigue, recovery }); toast('✓'); }}>{t('perf.save_checkin')}</Button>
      </Card>
      <Card className="p-5">
        <Eyebrow className="mb-2">{t('perf.recovery_session')}</Eyebrow>
        <div className="divide-y divide-line">{session.map(e => (
          <button key={e.id} onClick={() => setSheet(e)} className="w-full text-left py-2.5 flex justify-between"><span className="text-[14px]">{e.name[locale]}</span><span className="text-[12px] text-mute">{whyQualities(e, W).map(q => t(`q.${q}`)).join(', ')}</span></button>
        ))}</div>
        <Button variant="soft" className="w-full mt-3" onClick={async () => {
          await applyProposal({ actions: [{ type: 'mode', mode: 'recovery', on: true }], reasons: [{ key: 'coach.mode_why', params: { sport: a.primarySport } }], summary: { key: 'coach.mode_on_summary', params: { mode: 'recovery' } } }, 'rules');
          toast(t('perf.saved'));
        }}><Moon size={15} />{t('perf.recovery_week')}</Button>
      </Card>
      <Card className="p-5">
        <Eyebrow className="mb-2">{t('perf.recovery_tips')}</Eyebrow>
        <ul className="space-y-1.5 text-[13.5px] text-white/80">{[1, 2, 3, 4].map(i => <li key={i}>• {t(`perf.tip${i}`)}</li>)}</ul>
      </Card>
      <ExerciseSheet ex={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}

// ───────── Exercise library (sport-aware) ─────────
function LibraryPanel() {
  const { t, locale, state } = useApp();
  const a = athleteOf(state.profile!)!;
  const W = useMemo(() => targetQualities(a), [a]);
  const [mine, setMine] = useState(true);
  const [g, setG] = useState<QualityGroup | null>(null);
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState<Exercise | null>(null);
  const mineSet = useMemo(() => new Set([...sportExercises(a.primarySport, EXERCISES), ...(a.secondarySport ? sportExercises(a.secondarySport, EXERCISES) : [])].map(e => e.id)), [a]);
  const list = useMemo(() => EXERCISES
    .filter(e => !mine || mineSet.has(e.id))
    .filter(e => !g || [...e.qualities, ...e.qualities2].some(x => (QUALITY_GROUPS[g] as readonly string[]).includes(x)))
    .filter(e => !q || e.name[locale].toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => relevance(y, W) - relevance(x, W)), [mine, g, q, W, mineSet, locale]);
  return (
    <div className="space-y-3">
      <Segmented value={mine ? 1 : 0} onChange={v => setMine(v === 1)} options={[{ value: 1, label: t('perf.lib_sport') }, { value: 0, label: t('perf.lib_all') }]} />
      <div className="relative"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('lib.search')} className={cx(inputCls, 'pl-10')} /></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
        <Chip active={!g} onClick={() => setG(null)} className="shrink-0">{t('lib.all')}</Chip>
        {(Object.keys(QUALITY_GROUPS) as QualityGroup[]).map(x => <Chip key={x} active={g === x} onClick={() => setG(x)} className="shrink-0">{t(`qg.${x}`)}</Chip>)}
      </div>
      <div className="text-[12px] text-mute">{t('perf.lib_count', { n: list.length })}</div>
      <div className="divide-y divide-line">{list.map(e => {
        const ok = checkExercise(e, state.profile!).ok;
        return (
          <button key={e.id} onClick={() => setSheet(e)} className="w-full text-left py-3">
            <div className={cx('text-[14.5px] font-medium', !ok && 'text-white/40')}>{e.name[locale]}</div>
            <div className="text-[12px] text-mute">{[...e.qualities].slice(0, 2).map(x => t(`q.${x}`)).join(' · ')} · {e.equipment.map(x => t(`eq.${x}`)).join(', ')}</div>
          </button>
        );
      })}</div>
      <ExerciseSheet ex={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}
