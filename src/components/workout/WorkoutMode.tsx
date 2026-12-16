'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getExercise } from '@/lib/engine/exercises';
import { lastPerformance, suggest, sessionVolume } from '@/lib/engine/progression';
import { isAllowed } from '@/lib/engine/safety';
import type { Exercise, Feedback, Prescription, ReplaceReason, Session } from '@/lib/engine/types';
import { noteText } from '@/lib/i18n';
import { fmtRange } from '@/lib/format';
import { fmtDuration } from '@/lib/dates';
import { useApp } from '@/lib/store/app-store';
import { AnimatePresence, motion } from '@/ui/motion';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Info, Pause, Play, Plus, Repeat, SkipForward, Trophy, X } from '@/ui/icons';
import { Bar, Button, Eyebrow, Sheet, Stat, Stepper, cx } from '@/ui/primitives';
import { ExerciseDemo } from '../exercise/ExerciseDemo';
import { ExerciseInfo } from '../exercise/ExerciseDetail';
import { Library } from '../training/Training';
import { EvaluationSheet } from '../recovery/Sheets';
import type { TrainingEvaluation } from '@/lib/engine/recovery';
import { ReplaceSheet } from './ReplaceSheet';
import { PhaseCard } from '../mobility/PhaseCard';
import { usePhaseDone } from '../mobility/mobStore';

export function WorkoutMode({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const { t, locale, state, saveSession, finishSession, setPreference, excludeExercise, applyProposal, discardSession, saveEvaluation } = useApp();
  const session = state.sessions.find(s => s.id === sessionId);
  const history = useMemo(() => state.sessions.filter(s => s.status === 'finished' && s.id !== sessionId), [state.sessions, sessionId]);
  const [idx, setIdx] = useState(0);
  const [kg, setKg] = useState(0);
  const [reps, setReps] = useState(10);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [pausedAt, setPausedAt] = useState<number | null>(session?.status === 'paused' ? Date.now() : null);
  const [details, setDetails] = useState(false);
  const [replace, setReplace] = useState<{ reason?: ReplaceReason } | null>(null);
  const [adding, setAdding] = useState(false);
  const [pain, setPain] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [summary, setSummary] = useState<{ newPRs: string[]; s: Session } | null>(null);
  const restLeftRef = useRef<number>(0);
  const planDay = state.program?.days.find(d => d.id === session?.dayId);
  const warmDone = usePhaseDone(planDay?.id, 'warmup');

  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);

  const ex = session?.exercises[idx];
  const exDef = ex ? getExercise(ex.exerciseId) : undefined;
  const setsDone = (s: Session, i: number) => s.sets.filter(x => x.exerciseId === s.exercises[i].exerciseId && x.completed).length;
  const doneCount = session && ex ? setsDone(session, idx) : 0;
  const sugg = useMemo(() => (ex ? suggest(ex, history) : null), [ex?.exerciseId, history.length]);
  const prev = useMemo(() => (ex ? lastPerformance(ex.exerciseId, history) : undefined), [ex?.exerciseId, history.length]);

  // Pre-fill inputs whenever the exercise changes
  useEffect(() => {
    if (!ex || !session) return;
    const logged = session.sets.filter(x => x.exerciseId === ex.exerciseId && x.completed).at(-1);
    setKg(logged?.kg ?? sugg?.kg ?? 0);
    setReps(logged?.reps ?? sugg?.repsTarget ?? ex.repsMin);
  }, [idx, ex?.exerciseId]);

  // Rest timer end
  const restLeft = restEnd ? Math.max(0, restEnd - (pausedAt ?? now)) : 0;
  restLeftRef.current = restLeft;
  useEffect(() => {
    if (restEnd && restLeft <= 0 && !pausedAt) { setRestEnd(null); try { navigator.vibrate?.([120, 60, 120]); } catch { /* not supported */ } }
  }, [restLeft, restEnd, pausedAt]);

  if (!session) return null;
  if (summary) return <Summary data={summary} onClose={onClose} />;

  const active = session.exercises.map((e, i) => ({ e, i })).filter(({ e }) => !session.skipped.includes(e.exerciseId));
  const totalSets = active.reduce((a, { e }) => a + e.sets, 0);
  const completedSets = active.reduce((a, { i }) => a + Math.min(session.exercises[i].sets, setsDone(session, i)), 0);
  const pct = totalSets ? completedSets / totalSets : 0;
  const elapsed = (pausedAt ?? now) - new Date(session.startedAt).getTime() - session.pausedMs;
  const isPaused = pausedAt != null;
  const update = (s: Session) => saveSession(s);
  const nextOpenIndex = (from: number) => {
    for (let k = 1; k <= session.exercises.length; k++) {
      const j = (from + k) % session.exercises.length;
      const e = session.exercises[j];
      if (!session.skipped.includes(e.exerciseId) && setsDone(session, j) < e.sets) return j;
    }
    return -1;
  };

  const completeSet = () => {
    if (!ex) return;
    const s: Session = { ...session, sets: [...session.sets, { exerciseId: ex.exerciseId, setIndex: doneCount, kg, reps, completed: true, at: new Date().toISOString() }] };
    update(s);
    const finishedEx = doneCount + 1 >= ex.sets;
    if (finishedEx) {
      const n = (() => { for (let k = 1; k <= s.exercises.length; k++) { const j = (idx + k) % s.exercises.length; const e = s.exercises[j]; if (!s.skipped.includes(e.exerciseId) && s.sets.filter(x => x.exerciseId === e.exerciseId && x.completed).length < e.sets) return j; } return -1; })();
      if (n >= 0) { setIdx(n); setRestEnd(Date.now() + ex.restSec * 1000); } else setFeedback(true);
    } else setRestEnd(Date.now() + ex.restSec * 1000);
  };

  const togglePause = () => {
    if (isPaused) {
      const d = Date.now() - pausedAt!;
      update({ ...session, status: 'active', pausedMs: session.pausedMs + d });
      if (restEnd) setRestEnd(restEnd + d);
      setPausedAt(null);
    } else { setPausedAt(Date.now()); update({ ...session, status: 'paused' }); }
  };

  const skip = () => {
    if (!ex) return;
    const s = { ...session, skipped: [...session.skipped, ex.exerciseId] }; update(s);
    const n = nextOpenIndex(idx); setRestEnd(null);
    if (n >= 0 && n !== idx) setIdx(n); else setFeedback(true);
  };

  const doReplace = async (withId: string, scope: 'today' | 'program', remember: boolean, reason: ReplaceReason) => {
    if (!ex || !isAllowed(withId, state.profile!)) return;
    const from = ex.exerciseId;
    const exercises = session.exercises.map((e, i) => (i === idx ? { ...e, exerciseId: withId } : e));
    update({ ...session, exercises });
    if (remember && reason === 'dislike') await setPreference(from, 'dislike');
    if (remember && (reason === 'discomfort' || reason === 'equipment')) await excludeExercise(from);
    if (scope === 'program') await applyProposal({ actions: [{ type: 'replace', exerciseId: from, withId }], reasons: [{ key: `rep.${reason}` }], summary: { key: 'coach.replace_summary', params: { from, to: withId } } }, 'rules');
    setPain(false);
  };

  const addExercise = (e: Exercise) => {
    const rx: Prescription = { exerciseId: e.id, sets: 3, repsMin: 10, repsMax: 12, restSec: 60, rpe: 7 };
    const s = { ...session, exercises: [...session.exercises, rx] }; update(s); setIdx(s.exercises.length - 1); setAdding(false);
  };

  const submitFeedback = async (f: Feedback, ev?: TrainingEvaluation) => {
    const s: Session = { ...session, finishedAt: new Date().toISOString(), status: 'finished' };
    const { newPRs } = await finishSession(s, f);
    if (ev) await saveEvaluation({ ...ev, at: s.finishedAt! });
    setFeedback(false); setSummary({ newPRs, s: { ...s, feedback: f } });
  };

  // Leaving keeps the session resumable; an untouched session is discarded so it doesn't linger.
  const exit = () => { if (completedSets === 0 && session.skipped.length === 0) discardSession(session.id); onClose(); };

  return (
    <div className="fixed inset-0 z-40 bg-ink overflow-y-auto">
      <div className="max-w-[520px] mx-auto px-5 pb-40 pt-[max(env(safe-area-inset-top),12px)]">
        {/* Top bar */}
        <div className="flex items-center gap-3 h-12">
          <button onClick={exit} aria-label={t('common.close')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><ChevronLeft size={18} /></button>
          <div className="flex-1">
            <div className="flex justify-between text-[11px] text-mute mb-1"><span>{t('wo.complete', { p: Math.round(pct * 100) })}</span><span className="tabular-nums">{fmtDuration(elapsed)}</span></div>
            <Bar value={pct} />
          </div>
          <button onClick={togglePause} aria-label={isPaused ? t('wo.resume') : t('wo.pause')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line">{isPaused ? <Play size={16} /> : <Pause size={16} />}</button>
        </div>

        {/* Exercise strip */}
        <div className="flex gap-1.5 mt-3 overflow-x-auto no-scrollbar">
          {session.exercises.map((e, i) => {
            const dn = setsDone(session, i) >= e.sets, sk = session.skipped.includes(e.exerciseId);
            return <button key={i} onClick={() => { setIdx(i); setRestEnd(null); }} className={cx('h-1.5 min-w-6 flex-1 rounded-full', i === idx ? 'bg-white' : dn ? 'bg-lime' : sk ? 'bg-[#4a1b1b]' : 'bg-line')} aria-label={getExercise(e.exerciseId)?.name[locale]} />;
          })}
        </div>

        {planDay && !warmDone && completedSets === 0 && <div className="mt-4"><PhaseCard day={planDay} phase="warmup" compact /></div>}

        {ex && exDef && <>
          <div className="mt-5 flex items-start justify-between gap-3">
            <div>
              <Eyebrow>{t('wo.exercise', { a: idx + 1, b: session.exercises.length })} · {exDef.primary.map(m => t(`m.${m}`)).join(', ')}</Eyebrow>
              <h2 className="font-display uppercase font-bold text-[34px] leading-[0.95] mt-1.5">{exDef.name[locale]}</h2>
            </div>
            <button onClick={() => setDetails(true)} className="shrink-0 h-9 px-3 rounded-full bg-graphite border border-line text-[12px] font-semibold flex items-center gap-1.5"><Info size={14} />{t('wo.details')}</button>
          </div>

          <ExerciseDemo exercise={exDef} className="mt-4" compact />

          <div className="mt-3 text-[13px] text-white/70 leading-relaxed">{exDef.instructions[locale][0]} {exDef.instructions[locale][1]}</div>

          {/* Set panel */}
          <div className="mt-5 rounded-[24px] bg-coal border border-line p-5">
            <div className="flex items-baseline justify-between">
              <div className="font-display uppercase text-2xl font-bold">{t('wo.set', { a: Math.min(doneCount + 1, ex.sets), b: ex.sets })}</div>
              <div className="text-[13px] text-lime font-semibold">{ex.timed && ex.repsMin >= 120 ? t('wo.target_min', { r: fmtRange(ex.repsMin, ex.repsMax, true) }) : t(ex.timed ? 'wo.target_sec' : 'wo.target', { r: `${ex.repsMin}–${ex.repsMax}` })} · RPE {ex.rpe}</div>
            </div>
            <div className="mt-2 text-[12px] text-mute">
              {prev ? <>{t('wo.prev')}: {prev.sets.map(s => `${s.kg}×${s.reps}`).join(' · ')}</> : t('wo.prev_none', { rpe: ex.rpe })}
            </div>
            {sugg && prev && <div className="mt-1 text-[12px] text-white/70">{t('wo.suggest')}: {noteText(t, sugg.note)}</div>}

            <div className="grid grid-cols-1 gap-4 mt-5">
              <div className="flex items-center justify-between"><span className="text-[13px] text-mute">{t('wo.weight')}</span><Stepper value={kg} onChange={setKg} min={0} max={500} step={exDef.equipment.includes('barbell') ? 2.5 : 1} /></div>
              <div className="flex items-center justify-between"><span className="text-[13px] text-mute">{ex.timed ? t('wo.secs') : t('wo.reps')}</span><Stepper value={reps} onChange={setReps} min={0} max={ex.timed ? 3600 : 100} step={ex.timed ? (ex.repsMin >= 120 ? 60 : 5) : 1} /></div>
            </div>

            <div className="flex gap-1.5 mt-5">{Array.from({ length: ex.sets }, (_, i) => {
              const log = session.sets.filter(x => x.exerciseId === ex.exerciseId && x.completed)[i];
              return <div key={i} className={cx('flex-1 h-10 rounded-xl grid place-items-center text-[12px] font-semibold', log ? 'bg-lime/15 text-lime' : i === doneCount ? 'border border-white/40' : 'bg-graphite text-mute')}>{log ? `${log.kg}×${log.reps}` : i + 1}</div>;
            })}</div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4">
            <Tool icon={<SkipForward size={16} />} label={t('wo.skip')} onClick={skip} />
            <Tool icon={<Repeat size={16} />} label={t('wo.replace')} onClick={() => setReplace({})} />
            <Tool icon={<Plus size={16} />} label={t('wo.add')} onClick={() => setAdding(true)} />
          </div>
          <button onClick={() => setPain(true)} className="mt-3 w-full h-11 rounded-full border border-[#4a1b1b] text-[#ff9a9a] text-[13px] font-semibold flex items-center justify-center gap-2"><AlertTriangle size={15} />{t('wo.pain')}</button>
          <p className="text-center text-[11px] text-mute mt-4">{t('wo.autosaved')}</p>
        </>}
      </div>

      {/* Bottom action */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-gradient-to-t from-ink via-ink/95 to-transparent pt-8 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div className="max-w-[520px] mx-auto px-5 flex gap-2">
          <Button variant="outline" size="lg" className="px-5 whitespace-nowrap" onClick={() => setFeedback(true)}>{t('wo.finish_short')}</Button>
          <Button size="lg" className="flex-1 whitespace-nowrap" disabled={!ex || doneCount >= (ex?.sets ?? 0) || isPaused} onClick={completeSet}><Check size={18} strokeWidth={3} />{t('wo.complete_set')}</Button>
        </div>
      </div>

      {/* Rest overlay */}
      <AnimatePresence>
        {restEnd && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[45] bg-ink/95 backdrop-blur grid place-items-center">
            <div className="text-center px-8">
              <Eyebrow className="text-lime">{t('wo.rest')}</Eyebrow>
              <div className="font-display font-bold text-[120px] leading-none tabular-nums mt-2">{fmtDuration(restLeft)}</div>
              {ex && <div className="text-[13px] text-mute mt-3">{t('wo.next_up')}: {getExercise(ex.exerciseId)?.name[locale]} · {t('wo.set', { a: Math.min(doneCount + 1, ex.sets), b: ex.sets })}</div>}
              <div className="flex gap-2 justify-center mt-8">
                <Button variant="soft" onClick={() => setRestEnd(r => (r ? r + 15000 : r))}>{t('wo.add15')}</Button>
                <Button onClick={() => setRestEnd(null)}>{t('wo.skip_rest')}</Button>
              </div>
              {isPaused && <div className="mt-6 text-[13px] text-white/70">{t('wo.paused')}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isPaused && !restEnd && (
        <div className="fixed inset-0 z-[44] bg-ink/90 backdrop-blur grid place-items-center">
          <div className="text-center"><div className="font-display uppercase text-4xl font-bold">{t('wo.paused')}</div><Button className="mt-6" size="lg" onClick={togglePause}><Play size={16} />{t('wo.resume')}</Button></div>
        </div>
      )}

      <Sheet open={details} onClose={() => setDetails(false)} title={exDef?.name[locale]} full>{exDef && ex && <ExerciseInfo ex={exDef} rx={ex} />}</Sheet>
      <ReplaceSheet key={`${idx}-${replace?.reason ?? ''}`} open={!!replace} exerciseId={ex?.exerciseId ?? null} initialReason={replace?.reason} exclude={session.exercises.map(e => e.exerciseId)} onClose={() => setReplace(null)} onReplace={doReplace} />
      <Library open={adding} onClose={() => setAdding(false)} onPick={addExercise} filter={e => isAllowed(e.id, state.profile!) && !session.exercises.some(x => x.exerciseId === e.id)} />
      <Sheet open={pain} onClose={() => setPain(false)} title={t('wo.pain')}>
        <p className="text-[14px] text-white/85 leading-relaxed">{t('wo.pain_msg')}</p>
        <div className="flex gap-2 mt-5">
          <Button className="flex-1" onClick={() => { setPain(false); setReplace({ reason: 'discomfort' }); }}><Repeat size={15} />{t('wo.replace')}</Button>
          <Button variant="soft" className="flex-1" onClick={() => { setPain(false); skip(); }}><SkipForward size={15} />{t('wo.skip')}</Button>
        </div>
      </Sheet>
      <EvaluationSheet key={String(feedback)} open={feedback} onClose={() => setFeedback(false)} session={session} onSubmit={submitFeedback} defaultCompleted={completedSets >= totalSets && session.skipped.length === 0} />
    </div>
  );
}

function Tool({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button onClick={onClick} className="h-16 rounded-2xl bg-graphite border border-line flex flex-col items-center justify-center gap-1 text-[11.5px] text-white/80 active:scale-95 transition">{icon}{label}</button>;
}

function Summary({ data, onClose }: { data: { newPRs: string[]; s: Session }; onClose: () => void }) {
  const { t, locale, state } = useApp();
  const s = data.s;
  const planDay = state.program?.days.find(d => d.id === s.dayId);
  const dur = new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime() - s.pausedMs;
  return (
    <div className="fixed inset-0 z-40 bg-ink overflow-y-auto">
      <div className="max-w-[520px] mx-auto px-6 py-16">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }} className="size-24 rounded-full bg-lime text-ink grid place-items-center mx-auto"><Check size={48} strokeWidth={3} /></motion.div>
        <h1 className="font-display uppercase font-bold text-[52px] leading-none text-center mt-8">{t('fb.summary')}</h1>
        <div className="grid grid-cols-3 gap-3 mt-10 text-center">
          <Stat label={t('fb.duration')} value={fmtDuration(dur)} />
          <Stat label={t('fb.sets')} value={s.sets.filter(x => x.completed).length} />
          <Stat label={t('fb.volume')} value={sessionVolume(s) >= 1000 ? `${(sessionVolume(s) / 1000).toFixed(1)}t` : `${Math.round(sessionVolume(s))}kg`} accent />
        </div>
        {data.newPRs.length > 0 && (
          <div className="mt-10 rounded-[22px] bg-coal border border-lime/30 p-5">
            <div className="flex items-center gap-2 text-lime"><Trophy size={16} /><Eyebrow className="text-lime">{t('fb.new_prs')}</Eyebrow></div>
            <ul className="mt-3 space-y-1.5">{data.newPRs.map(id => <li key={id} className="text-[15px]">{getExercise(id)?.name[locale]}</li>)}</ul>
          </div>
        )}
        {planDay && <div className="mt-8"><PhaseCard day={planDay} phase="cooldown" compact /></div>}
        <Button size="lg" className="w-full mt-10" onClick={onClose}>{t('common.done')} <ChevronRight size={18} /></Button>
      </div>
      <button className="hidden" onClick={onClose}><X /></button>
    </div>
  );
}
