'use client';
// Guided warm-up / cool-down / mobility player built on the same drift-free interval engine as the round timer:
// countdown before every exercise, timed holds or reps, automatic left/right switching, sets with rest,
// soft chimes + spoken instructions (device TTS, plays through Bluetooth speakers / AirPods via the OS).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { advance, dueCues, fmtClock, goTo, newCueState, pause, remaining, resume, sessionElapsed, sessionRemaining, progress, startClock, addTime, type Clock, type CueState, type Phase } from '@/lib/activity/interval';
import { buildActivity } from '@/lib/activity/build';
import { workSec, type MobExercise, type Routine } from '@/lib/engine/mobility';
import { useApp } from '@/lib/store/app-store';
import { Check, ChevronLeft, Lock, Pause, Play, SkipForward, Volume2, VolumeX, X } from '@/ui/icons';
import { Button, cx } from '@/ui/primitives';
import * as A from '../activity/timerAudio';
import { LockOverlay } from '../activity/LiveActivity';
import { MobDemo, doseText } from './MobUI';
import { useMobility } from './mobStore';

interface Meta { item: number; set: number; side?: 'L' | 'R'; kind: 'prep' | 'work' | 'switch' | 'setrest' | 'next' }

export function buildPlan(r: Routine, ex: (id: string) => MobExercise | undefined, prefs: { prepSec: number; restSec: number; repSec: number }) {
  const phases: Phase[] = [], meta: Meta[] = [];
  const items = r.items.filter(i => !i.skip && ex(i.exId));
  items.forEach((it, i) => {
    const e = ex(it.exId)!;
    if (i === 0) { phases.push({ kind: 'prep', dur: Math.max(5, prefs.prepSec) }); meta.push({ item: 0, set: 1, kind: 'prep' }); }
    else { phases.push({ kind: 'rest', dur: Math.max(5, prefs.restSec) }); meta.push({ item: i, set: 1, kind: 'next' }); }
    for (let s = 1; s <= it.sets; s++) {
      const sides: ('L' | 'R' | undefined)[] = e.sides ? ['L', 'R'] : [undefined];
      sides.forEach((side, k) => {
        if (k > 0) { phases.push({ kind: 'rest', dur: 5 }); meta.push({ item: i, set: s, side, kind: 'switch' }); }
        phases.push({ kind: 'work', dur: workSec(it, prefs.repSec), round: i + 1, totalRounds: items.length }); meta.push({ item: i, set: s, side, kind: 'work' });
      });
      if (s < it.sets && it.restSec > 0) { phases.push({ kind: 'rest', dur: it.restSec }); meta.push({ item: i, set: s + 1, kind: 'setrest' }); }
    }
  });
  const lastWork = phases.map(p => p.kind).lastIndexOf('work');
  if (lastWork >= 0) phases[lastWork] = { ...phases[lastWork], lastWork: true };
  return { phases, meta, items };
}

export function RoutinePlayer({ routine, dayId, onClose }: { routine: Routine; dayId?: string; onClose: () => void }) {
  const { t, locale, state, saveActivity } = useApp();
  const { mob, save, ex } = useMobility();
  const prefs = mob.prefs;
  const plan = useMemo(() => buildPlan(routine, ex, prefs), [routine]); // eslint-disable-line react-hooks/exhaustive-deps
  const [clock, setClock] = useState<Clock | null>(null);
  const [now, setNow] = useState(Date.now());
  const [muted, setMuted] = useState(false);
  const [locked, setLocked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<{ completed: number; skipped: number; sec: number } | null>(null);
  const cue = useRef<CueState>(newCueState());
  const clockRef = useRef<Clock | null>(null); clockRef.current = clock;
  const skipped = useRef(new Set<number>());
  const finished = useRef(false);
  const wake = useRef<any>(null);

  const start = async () => {
    await A.unlock('soft', false); A.setMuted(false); A.setVolume(state.activitySettings.timer?.volume ?? 0.9);
    const c = startClock(plan.phases, Date.now(), true);
    setClock(c);
    try { wake.current = await (navigator as any).wakeLock?.request('screen'); } catch { /* not allowed */ }
  };

  const nameOf = (i: number) => ex(plan.items[i]?.exId)?.name[locale] ?? '';
  const speak = (txt: string, delay = 0) => { if (prefs.voice) A.say(txt, locale, delay); };
  const fire = (c: Clock) => {
    for (const q of dueCues(c, Date.now(), cue.current, { warn30: false, warn10: false, countWork: false })) {
      const m = plan.meta[q.phase];
      const s = A.soundOf(q.id);
      const isCount = q.id.startsWith('count');
      if (prefs.sounds && s) A.play('soft', s);
      if (q.id === 'start_prep') speak(t('mob.v.ready', { name: nameOf(0) }), 0.6);
      if (q.id === 'start_rest' && m.kind === 'next') speak(t('mob.v.next', { name: nameOf(m.item) }), 0.5);
      if (q.id === 'start_rest' && m.kind === 'switch') speak(t('mob.v.switch'), 0.4);
      if (q.id === 'start_rest' && m.kind === 'setrest') speak(t('mob.v.setrest', { n: m.set }), 0.4);
      if (q.id === 'start_work') {
        const it = plan.items[m.item], e = ex(it.exId)!;
        const side = m.side ? t(m.side === 'L' ? 'mob.v.left' : 'mob.v.right') : '';
        if (m.set === 1 && m.side !== 'R') speak(`${e.name[locale]}. ${side} ${it.sec ? t('mob.v.hold', { s: it.sec }) : t('mob.v.reps', { n: it.reps ?? 10 })}`, 0.9);
        else if (side) speak(side, 0.6);
      }
      if (q.id === 'final') speak(t('mob.v.done'), 1.5);
      if (isCount && !prefs.sounds) speak(t(`tm.v.${q.id}`));
    }
  };

  useEffect(() => {
    if (!clock) return;
    const iv = setInterval(() => {
      const n = Date.now(); const c0 = clockRef.current!; const c = advance(c0, n);
      if (c !== c0) setClock(c);
      fire(c); setNow(n);
      if (c.done && !finished.current) { finished.current = true; finishSession(c, false); }
    }, 100);
    const vis = () => { if (document.visibilityState === 'visible') { (navigator as any).wakeLock?.request('screen').then((w: any) => { wake.current = w; }).catch(() => {}); } };
    const tap = () => { if (A.audioState() !== 'running') A.unlock('soft', false); };
    document.addEventListener('visibilitychange', vis); document.addEventListener('pointerdown', tap, true);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); document.removeEventListener('pointerdown', tap, true); };
  }, [!!clock]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { try { wake.current?.release(); } catch { /* ignore */ } A.release(); }, []);

  const act = (f: (c: Clock, n: number) => Clock) => { const n = Date.now(); const c = f(clockRef.current!, n); clockRef.current = c; setClock(c); fire(c); };
  const firstPhaseOf = (item: number) => plan.meta.findIndex(m => m.item === item);
  const skipExercise = () => act((c, n) => {
    const m = plan.meta[c.idx];
    if (m.kind === 'work' || m.kind === 'switch' || m.kind === 'setrest') skipped.current.add(m.item);
    const nx = firstPhaseOf(m.item + 1);
    return nx < 0 ? { ...c, done: true, doneAt: n } : goTo(c, nx, n);
  });
  const prevExercise = () => act((c, n) => { const m = plan.meta[c.idx]; const target = firstPhaseOf(Math.max(0, m.kind === 'next' || m.kind === 'prep' ? m.item - 1 : m.item)); skipped.current.delete(m.item); return goTo(c, Math.max(0, target), n); });

  async function finishSession(c: Clock, early: boolean) {
    const n = Date.now();
    const curItem = plan.meta[c.idx]?.item ?? plan.items.length;
    const reached = c.done && !early ? plan.items.length : curItem;
    const completed = Math.max(0, reached - [...skipped.current].filter(i => i < reached).length);
    const sec = Math.round(sessionElapsed(c.done ? c : { ...c, done: true, doneAt: n }, n));
    setDone({ completed, skipped: skipped.current.size, sec });
    try { wake.current?.release(); } catch { /* ignore */ }
    if (completed === 0) return;
    const a = buildActivity({ sport: 'mobility', startedAt: new Date(c.startedAt).toISOString(), source: 'app', samples: [], weightKg: state.profile?.weightKg ?? 75, locale, durationSec: sec });
    a.durationSec = sec; a.movingSec = sec;
    a.name = routine.name || t(`mob.phase.${routine.phase}`);
    a.mobility = { phase: routine.phase, routine: routine.name || routine.id, dayId, done: completed, skipped: skipped.current.size, exercises: plan.items.map(i => i.exId) };
    a.calories = Math.round((state.profile?.weightKg ?? 75) * (routine.phase === 'warmup' ? 3.5 : 2.5) * sec / 3600); a.caloriesQuality = 'estimated';
    await saveActivity(a);
    if (!routine.id.startsWith('day_') && !routine.id.startsWith('gen_')) save({ recent: [routine.id, ...mob.recent.filter(x => x !== routine.id)].slice(0, 8), routines: mob.routines.map(r => (r.id === routine.id ? { ...r, lastUsed: new Date().toISOString() } : r)) });
  }

  // ---------------- render
  const total = plan.phases.reduce((a, p) => a + p.dur, 0);
  if (!plan.items.length) return createPortal(<Shell onClose={onClose}><p className="text-white/70">{t('mob.empty_routine')}</p></Shell>, document.body);

  if (done) return createPortal(
    <Shell onClose={onClose}>
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
        <div className="size-16 rounded-full bg-lime text-ink grid place-items-center"><Check size={30} /></div>
        <div className="font-display uppercase font-bold text-3xl">{t('mob.done_title')}</div>
        <p className="text-white/75 text-[14px]">{t('mob.done_sub', { n: done.completed, m: plan.items.length, t: fmtClock(done.sec) })}</p>
        {done.skipped > 0 && <p className="text-[12.5px] text-mute">{t('mob.done_skipped', { n: done.skipped })}</p>}
        {done.completed > 0 && <p className="text-[12.5px] text-mute">{t('mob.done_saved')}</p>}
      </div>
      <Button size="lg" className="w-full" onClick={onClose}>{t('common.done')}</Button>
    </Shell>, document.body);

  if (!clock) return createPortal(
    <Shell onClose={onClose}>
      {routine.name && routine.name !== t(`mob.phase.${routine.phase}`) && <div className="text-[12px] uppercase tracking-[0.14em] text-lime font-bold">{t(`mob.phase.${routine.phase}`)}</div>}
      <div className="font-display uppercase font-bold text-3xl leading-none mt-1">{routine.name || t(`mob.phase.${routine.phase}`)}</div>
      <div className="text-[13px] text-white/70 mt-1">{t('mob.n_ex_min', { n: plan.items.length, m: Math.round(total / 60) })}</div>
      <div className="flex-1 overflow-y-auto my-4 divide-y divide-line">{plan.items.map((it, i) => { const e = ex(it.exId)!; return <div key={it.uid} className="py-2 flex justify-between gap-3 text-[13.5px]"><span>{i + 1}. {e.name[locale]}</span><span className="text-mute shrink-0">{doseText(t, it, e.sides)}</span></div>; })}</div>
      <p className="text-[11.5px] text-mute mb-3">{t('mob.player_note')}</p>
      <Button size="lg" className="w-full h-16 text-lg" onClick={start}><Play size={20} fill="currentColor" />{t('mob.start')}</Button>
    </Shell>, document.body);

  const m = plan.meta[clock.idx] ?? plan.meta[plan.meta.length - 1];
  const it = plan.items[m.item], e = ex(it.exId)!;
  const rem = remaining(clock, now);
  const ph = clock.phases[clock.idx];
  const isWork = ph.kind === 'work';
  const color = isWork ? '#8ED1FC' : m.kind === 'switch' ? '#F5C542' : '#9aa4ad';
  const label = m.kind === 'prep' ? t('mob.get_ready') : m.kind === 'next' ? t('mob.next_up') : m.kind === 'switch' ? t('mob.switch') : m.kind === 'setrest' ? t('mob.set_rest') : '';
  const paused = clock.pausedAt != null;
  const nextItem = plan.items[m.item + 1];
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-ink flex flex-col select-none" role="dialog" aria-modal="true">
      <div className="max-w-[640px] w-full mx-auto flex-1 flex flex-col px-5 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),12px)] min-h-0">
        <div className="flex items-center justify-between text-[12.5px] text-white/70">
          <span>{t('mob.ex_of', { n: m.item + 1, m: plan.items.length })}{it.sets > 1 ? ` · ${t('mob.set_of', { n: m.set, m: it.sets })}` : ''}</span>
          <span className="tabular-nums">{t('tm.remaining')} {fmtClock(sessionRemaining(clock, now))}</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden"><div className="h-full bg-lime rounded-full" style={{ width: `${progress(clock, now) * 100}%` }} /></div>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            {!isWork && <div className="text-[12px] uppercase tracking-[0.14em] font-bold" style={{ color }}>{label}</div>}
            <div className="font-display uppercase font-bold text-[26px] leading-tight">{e.name[locale]}</div>
            <div className="text-[13px] text-white/70">{doseText(t, it, e.sides)}{m.side && <span className="ml-2 px-2 py-0.5 rounded-full bg-lime text-ink text-[11px] font-bold">{t(m.side === 'L' ? 'mob.left' : 'mob.right')}</span>}</div>
          </div>
        </div>
        <MobDemo ex={e} className="mt-3 flex-1 min-h-[180px] max-h-[38vh]" playing={!paused} />
        <div className="text-center font-display font-bold tabular-nums leading-none mt-3" style={{ color, fontSize: 'min(26vw, 22vh, 150px)' }}>{fmtClock(rem).replace(/^0(\d:)/, '$1')}</div>
        {isWork && !it.sec && <p className="text-center text-[12.5px] text-white/60">{t('mob.reps_hint', { n: it.reps ?? 10 })}</p>}
        {isWork && <p className="text-center text-[12.5px] text-white/70 mt-1 line-clamp-2">{e.steps[locale][Math.min(e.steps[locale].length - 1, 1)]}</p>}
        {!isWork && nextItem && m.kind !== 'next' && m.kind !== 'prep' && <p className="text-center text-[12px] text-mute mt-1">{t('mob.then', { name: ex(nextItem.exId)?.name[locale] ?? '' })}</p>}
        <div className="grid grid-cols-5 gap-2 mt-4">
          <Ctl label={t('tm.c.prev')} onClick={prevExercise}><ChevronLeft size={20} /></Ctl>
          <Ctl label="+10 s" onClick={() => act((c, n) => addTime(c, 10, n))}><span className="font-semibold text-[13px]">+10</span></Ctl>
          <button onClick={() => act((c, n) => (c.pausedAt != null ? resume(c, n) : pause(c, n)))} className="h-14 rounded-2xl bg-lime text-ink font-semibold flex items-center justify-center" aria-label={paused ? t('act.resume') : t('act.pause')}>{paused ? <Play size={22} fill="currentColor" /> : <Pause size={22} />}</button>
          <Ctl label={t('mob.skip')} onClick={skipExercise}><SkipForward size={18} /></Ctl>
          <Ctl label={muted ? t('tm.c.unmute') : t('tm.c.mute')} onClick={() => { A.setMuted(!muted); setMuted(!muted); }}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</Ctl>
        </div>
        <div className="flex gap-2 mt-2">
          <button onClick={() => setConfirm(true)} className="flex-1 h-11 rounded-full bg-white/[0.06] border border-line text-[13.5px] text-white/80 inline-flex items-center justify-center gap-1.5"><X size={15} />{t('mob.stop')}</button>
          <button onClick={() => setLocked(true)} aria-label={t('act.lock')} className="h-11 px-4 rounded-full bg-white/[0.06] border border-line"><Lock size={16} /></button>
        </div>
      </div>
      {confirm && <div className="fixed inset-0 z-[65] bg-black/80 grid place-items-center px-8">
        <div className="w-full max-w-[360px] rounded-3xl bg-coal border border-line p-5 space-y-3 text-center">
          <div className="font-display uppercase font-bold text-2xl">{t('mob.stop_q')}</div>
          <Button className="w-full" onClick={() => { setConfirm(false); finished.current = true; finishSession(clockRef.current!, true); }}>{t('mob.stop_save')}</Button>
          <Button variant="ghost" className="w-full" onClick={() => setConfirm(false)}>{t('tm.end_cancel')}</Button>
          <button className="text-[12px] text-red-300" onClick={() => { finished.current = true; onClose(); }}>{t('tm.end_discard')}</button>
        </div>
      </div>}
      {locked && <LockOverlay t={t} onUnlock={() => setLocked(false)} big={[fmtClock(rem), e.name[locale]]} />}
    </div>, document.body);
}

function Shell({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] bg-ink flex flex-col" role="dialog" aria-modal="true">
      <div className="max-w-[640px] w-full mx-auto flex-1 flex flex-col px-5 pt-[max(env(safe-area-inset-top),14px)] pb-[max(env(safe-area-inset-bottom),14px)] min-h-0">
        <div className="flex justify-end"><button onClick={onClose} aria-label="close" className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}
function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className={cx('h-14 rounded-2xl bg-white/[0.07] border border-line flex flex-col items-center justify-center gap-0.5 active:scale-95 transition')}>{children}<span className="text-[9.5px] text-white/55 leading-none">{label}</span></button>;
}
