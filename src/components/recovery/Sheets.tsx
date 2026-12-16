'use client';
// Daily Recovery Check-in and the post-workout Training Evaluation.
import { useMemo, useState } from 'react';
import { bandOf, exerciseRegions, JOINTS, type BodyReport, type RecoveryCheckin, type Region, type ScoreResult, type TrainingEvaluation } from '@/lib/engine/recovery';
import type { Feedback, Session } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle } from '@/ui/icons';
import { Button, Eyebrow, Segmented, Sheet, Stepper, cx, inputCls } from '@/ui/primitives';
import { BodyReportMap, BodySelectMap } from './BodyMap';
import { EvalForm, emptyEval, toDifficulty, toFatigue, type EvalValue } from './EvalForm';
import { localDay, rid, useRcText, useRecovery } from './useRecovery';

type Five = 1 | 2 | 3 | 4 | 5;
export function Scale5({ value, onChange, lo, hi, labels }: { value: number; onChange: (v: Five) => void; lo?: string; hi?: string; labels?: string[] }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5">{[1, 2, 3, 4, 5].map(v => (
        <button key={v} type="button" onClick={() => onChange(v as Five)} aria-pressed={value === v}
          className={cx('min-h-12 px-1 rounded-2xl border transition', labels ? 'text-[11.5px] font-semibold leading-tight py-2' : 'font-display text-xl font-bold', value === v ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/75')}>{labels ? labels[v - 1] : v}</button>))}</div>
      {(lo || hi) && <div className="flex justify-between text-[11px] text-mute mt-1.5"><span>{lo}</span><span>{hi}</span></div>}
    </div>
  );
}
export const bandColor = (s: number) => (s >= 80 ? '#34c759' : s >= 60 ? '#8ED1FC' : s >= 40 ? '#ffd60a' : s >= 20 ? '#ff9f0a' : '#ff453a');
export function ScoreRing({ score, size = 96 }: { score: number; size?: number }) {
  const st = size > 80 ? 9 : 6, r = (size - st) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Recovery Score ${score}`}>
      <svg width={size} height={size} className="-rotate-90"><circle cx={size / 2} cy={size / 2} r={r} stroke="#262626" strokeWidth={st} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={bandColor(score)} strokeWidth={st} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: 'stroke-dashoffset .6s' }} /></svg>
      <span className="absolute font-display font-bold tabular-nums" style={{ fontSize: size * 0.3 }}>{score}</span>
    </div>
  );
}

export function CheckinSheet({ open, onClose, onDone, onSkip }: { open: boolean; onClose: () => void; onDone?: () => void; onSkip?: () => void }) {
  const { t } = useApp(); const r = useRecovery(); const tx = useRcText();
  const prev = r.checkin;
  const [c, setC] = useState<Omit<RecoveryCheckin, 'id' | 'date' | 'at'>>(() => prev ? { ...prev } : { sleepQuality: 3, sleepHours: 7.5, energy: 3, physical: 2, mental: 2, readiness: 3, body: {} });
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof c>(k: K, v: (typeof c)[K]) => setC(x => ({ ...x, [k]: v }));
  const close = () => { setResult(null); onClose(); };
  const submit = async () => {
    setBusy(true);
    const ck: RecoveryCheckin = { ...c, id: prev?.id ?? rid(), date: localDay(), at: new Date().toISOString() };
    setResult(await r.saveCheckin(ck)); setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={t('rc.checkin')} full>
      {result ? (
        <div className="space-y-5 pb-4">
          <div className="flex items-center gap-4"><ScoreRing score={result.score} /><div><Eyebrow>{t('rc.score')}</Eyebrow><p className="font-display uppercase text-2xl font-bold leading-none mt-1">{t(`rc.band.${result.band}`)}</p><p className="text-[13px] text-white/65 mt-1">{t(`rc.int.${result.band}`)}</p></div></div>
          {result.cappedBy && <p className="text-[12.5px] text-[#ffb0b0] flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{tx({ key: 'rc.d.cap', params: { raw: result.raw } })}</p>}
          <p className="text-[11.5px] text-mute">{t('rc.score_note')}</p>
          <Button size="lg" className="w-full" onClick={() => { close(); onDone?.(); }}>{t('rc.continue')}</Button>
        </div>
      ) : (
        <div className="space-y-6 pb-4">
          <p className="text-[13px] text-mute -mt-1">{t('rc.checkin_sub')}</p>
          <div><Eyebrow className="mb-2">{t('rc.q.sleepq')}</Eyebrow><Scale5 value={c.sleepQuality} onChange={v => set('sleepQuality', v)} lo={t('rc.lo.bad')} hi={t('rc.hi.good')} /></div>
          <div><Eyebrow className="mb-2">{t('rc.q.hours')}</Eyebrow><Stepper value={c.sleepHours} onChange={v => set('sleepHours', v)} min={2} max={12} step={0.5} suffix=" u" /></div>
          <div><Eyebrow className="mb-2">{t('rc.q.energy')}</Eyebrow><Scale5 value={c.energy} onChange={v => set('energy', v)} lo={t('rc.lo.low')} hi={t('rc.hi.high')} /></div>
          <div><Eyebrow className="mb-2">{t('rc.q.physical')}</Eyebrow><Scale5 value={c.physical} onChange={v => set('physical', v)} lo={t('rc.lo.fresh')} hi={t('rc.hi.tired')} /></div>
          <div><Eyebrow className="mb-2">{t('rc.q.mental')}</Eyebrow><Scale5 value={c.mental} onChange={v => set('mental', v)} lo={t('rc.lo.fresh')} hi={t('rc.hi.tired')} /></div>
          <div><Eyebrow className="mb-2">{t('rc.q.ready')}</Eyebrow><Scale5 value={c.readiness} onChange={v => set('readiness', v)} lo={t('rc.lo.no')} hi={t('rc.hi.yes')} /></div>
          <div><Eyebrow className="mb-1">{t('rc.q.body')}</Eyebrow><p className="text-[12px] text-mute mb-3">{t('rc.q.body_sub')}</p><BodyReportMap value={c.body} onChange={v => set('body', v)} /></div>
          <label className={cx('flex gap-3 items-start p-3 rounded-2xl border text-[13px]', c.headImpact ? 'border-[#ff453a] bg-[#ff453a]/10' : 'border-line bg-graphite')}>
            <input type="checkbox" className="mt-0.5 size-4 accent-[#ff453a]" checked={!!c.headImpact} onChange={e => set('headImpact', e.target.checked)} /><span>{t('ev2.head')}</span></label>
          <div><Eyebrow className="mb-2">{t('rc.q.note')}</Eyebrow><textarea maxLength={500} className={cx(inputCls, 'h-20 py-3 resize-none')} value={c.note ?? ''} onChange={e => set('note', e.target.value)} /></div>
          <Button size="lg" className="w-full" disabled={busy} onClick={submit}>{t('common.save')}</Button>
          {onSkip && <Button variant="ghost" className="w-full" onClick={onSkip}>{t('rc.skip')}</Button>}
        </div>
      )}
    </Sheet>
  );
}

/** Regions the session loaded most (pre-selected in the evaluation). */
export function loadedRegions(s: Session): Region[] {
  const tot: Partial<Record<Region, number>> = {};
  for (const p of s.exercises) { if (s.skipped.includes(p.exerciseId)) continue; const w = exerciseRegions(p.exerciseId); (Object.keys(w) as Region[]).forEach(r => (tot[r] = (tot[r] ?? 0) + w[r]! * p.sets)); }
  const max = Math.max(1, ...Object.values(tot).map(v => v ?? 0));
  return (Object.keys(tot) as Region[]).filter(r => !JOINTS.includes(r) && tot[r]! >= max * 0.45).sort((a, b) => tot[b]! - tot[a]!);
}

/** After a gym workout: the extended evaluation plus loaded muscles and "completed everything". */
export function EvaluationSheet({ open, onClose, session, onSubmit, defaultCompleted }: { open: boolean; onClose: () => void; session: Session; onSubmit: (f: Feedback, e: TrainingEvaluation) => void; defaultCompleted: boolean }) {
  const { t, state } = useApp();
  const athlete = !!state.profile?.athlete?.enabled;
  const pre = useMemo(() => loadedRegions(session), [session]);
  const [v, setV] = useState<EvalValue>(emptyEval()), [loaded, setLoaded] = useState<Region[]>(pre);
  const [completed, setCompleted] = useState(defaultCompleted), [comp, setComp] = useState(false);
  const combat = (state.profile?.sports ?? []).some(x => /box|kick|thai|mma/.test(x.sport));
  const submit = () => {
    const ev = buildEvaluation(v, { sessionId: session.id, dayId: session.dayId, durationMin: Math.max(5, Math.round((Date.now() - new Date(session.startedAt).getTime() - session.pausedMs) / 60000)), loaded });
    const anyComplaint = Object.values(ev.body).some(x => x?.complaints?.length) || v.complaints.some(c => c === 'joint_pain' || c === 'possible_injury' || c === 'existing_injury') || v.headImpact;
    const maxSore = Math.max(0, ...Object.values(ev.body).map(x => x?.level ?? 0));
    const fb: Feedback = { difficulty: toDifficulty(v.effort), energy: v.energy, completedAll: completed, discomfort: anyComplaint, discomfortNote: v.note || undefined, recovery: Math.max(1, 5 - maxSore) as Five, competitionSoon: athlete ? comp : undefined };
    onSubmit(fb, ev);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('rc.ev.title')} full>
      <div className="space-y-6 pb-4">
        <EvalForm value={v} onChange={setV} combat={combat} />
        <div><Eyebrow className="mb-1">{t('rc.ev.loaded')}</Eyebrow><p className="text-[12px] text-mute mb-3">{t('rc.ev.loaded_sub')}</p><BodySelectMap value={loaded} onChange={setLoaded} /></div>
        <div><Eyebrow className="mb-2">{t('fb.completed')}</Eyebrow><Segmented value={completed ? 1 : 0} onChange={x => setCompleted(x === 1)} options={[{ value: 1, label: t('common.yes') }, { value: 0, label: t('common.no') }]} /></div>
        {athlete && <div><Eyebrow className="mb-2">{t('fb.competition')}</Eyebrow><Segmented value={comp ? 1 : 0} onChange={x => setComp(x === 1)} options={[{ value: 0, label: t('common.no') }, { value: 1, label: t('common.yes') }]} /></div>}
        <Button size="lg" className="w-full" onClick={submit}>{t('rc.ev.save')}</Button>
      </div>
    </Sheet>
  );
}
/** EvalValue → stored TrainingEvaluation (complaint checkboxes are also reflected per body part where possible). */
export function buildEvaluation(v: EvalValue, o: { sessionId: string; dayId: string; durationMin: number; loaded?: Region[]; sport?: TrainingEvaluation['sport'] }): TrainingEvaluation {
  return {
    id: rid(), sessionId: o.sessionId, dayId: o.dayId, at: new Date().toISOString(), effort: v.effort, loaded: o.loaded ?? [], fatigue: toFatigue(v.feeling), energyLeft: v.energy,
    body: v.complaints.some(c => c !== 'none') ? v.body : {}, note: v.note || undefined, durationMin: o.durationMin, feeling: v.feeling, complaints: v.complaints,
    mental: v.mental, concentration: v.concentration, quality: v.quality, headImpact: v.headImpact || undefined, sport: o.sport,
  };
}
export { bandOf };
