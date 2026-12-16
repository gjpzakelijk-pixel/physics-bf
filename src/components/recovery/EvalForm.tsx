'use client';
// Extended evaluation (after a gym workout or an external sport session): effort (6), how you feel (6),
// complaints (multi), body map 0–10 per part, energy, mental fatigue, concentration, quality, notes with microphone.
import { useState } from 'react';
import { EVAL_COMPLAINTS, type BodyReport, type EvalComplaint } from '@/lib/engine/recovery';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle } from '@/ui/icons';
import { Eyebrow, cx, inputCls } from '@/ui/primitives';
import { MicButton } from '../nutrition/NutUI';
import { BodyReportMap } from './BodyMap';

export interface EvalValue {
  effort: 1 | 2 | 3 | 4 | 5 | 6; feeling: 1 | 2 | 3 | 4 | 5 | 6; complaints: EvalComplaint[]; body: BodyReport; headImpact: boolean;
  energy: 1 | 2 | 3 | 4 | 5; mental: 1 | 2 | 3 | 4 | 5; concentration: 1 | 2 | 3 | 4 | 5; quality: 1 | 2 | 3 | 4 | 5; note: string;
}
export const emptyEval = (): EvalValue => ({ effort: 3, feeling: 3, complaints: [], body: {}, headImpact: false, energy: 3, mental: 2, concentration: 3, quality: 3, note: '' });

function Choice<T extends number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="grid grid-cols-2 gap-1.5">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
    className={cx('h-11 rounded-2xl border text-[13.5px] font-semibold px-3 text-left', value === v ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/80')}>{l}</button>)}</div>;
}
export function Five({ value, onChange, lo, hi }: { value: number; onChange: (v: 1 | 2 | 3 | 4 | 5) => void; lo: string; hi: string }) {
  return <div><div className="grid grid-cols-5 gap-1.5">{[1, 2, 3, 4, 5].map(v => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v as 1)}
    className={cx('h-11 rounded-2xl border font-display text-lg font-bold', value === v ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/75')}>{v}</button>)}</div>
    <div className="flex justify-between text-[11px] text-mute mt-1"><span>{lo}</span><span>{hi}</span></div></div>;
}

export function EvalForm({ value: v, onChange, combat }: { value: EvalValue; onChange: (v: EvalValue) => void; combat?: boolean }) {
  const { t } = useApp();
  const set = <K extends keyof EvalValue>(k: K, x: EvalValue[K]) => onChange({ ...v, [k]: x });
  const toggleC = (c: EvalComplaint) => {
    if (c === 'none') return set('complaints', v.complaints.includes('none') ? [] : ['none']);
    const cur = v.complaints.filter(x => x !== 'none');
    set('complaints', cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c]);
  };
  const showMap = v.complaints.some(c => c !== 'none');
  const [showHead, setShowHead] = useState(!!combat || v.headImpact);
  return (
    <div className="space-y-6">
      <div><Eyebrow className="mb-2">{t('ev2.effort')}</Eyebrow>
        <Choice value={v.effort} onChange={x => set('effort', x)} options={[[1, t('ev2.e1')], [2, t('ev2.e2')], [3, t('ev2.e3')], [4, t('ev2.e4')], [5, t('ev2.e5')], [6, t('ev2.e6')]]} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.feeling')}</Eyebrow>
        <Choice value={v.feeling} onChange={x => set('feeling', x)} options={[[1, t('ev2.f1')], [2, t('ev2.f2')], [3, t('ev2.f3')], [4, t('ev2.f4')], [5, t('ev2.f5')], [6, t('ev2.f6')]]} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.complaints')}</Eyebrow>
        <div className="flex flex-wrap gap-1.5">{EVAL_COMPLAINTS.map(c => { const on = v.complaints.includes(c); return (
          <button key={c} type="button" aria-pressed={on} onClick={() => toggleC(c)} className={cx('h-9 px-3 rounded-full text-[12.5px] border', on ? (c === 'none' ? 'bg-[#34c759]/20 border-[#34c759]' : 'bg-lime/15 border-lime/60') + ' text-white' : 'border-line text-white/65')}>{t(`ev2.c.${c}`)}</button>); })}</div></div>
      {showMap && <div><Eyebrow className="mb-1">{t('ev2.where')}</Eyebrow><p className="text-[12px] text-mute mb-3">{t('ev2.where_sub')}</p><BodyReportMap value={v.body} onChange={b => set('body', b)} /></div>}
      {(showHead || showMap) ? (
        <label className={cx('flex gap-3 items-start p-3 rounded-2xl border text-[13px]', v.headImpact ? 'border-[#ff453a] bg-[#ff453a]/10' : 'border-line bg-graphite')}>
          <input type="checkbox" className="mt-0.5 size-4 accent-[#ff453a]" checked={v.headImpact} onChange={e => set('headImpact', e.target.checked)} />
          <span>{t('ev2.head')}{v.headImpact && <span className="block mt-1.5 text-[#ffb0b0] flex gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{t('rc.warn.head')}</span>}</span></label>
      ) : <button type="button" className="text-[12px] text-mute underline" onClick={() => setShowHead(true)}>{t('ev2.head_link')}</button>}
      <div><Eyebrow className="mb-2">{t('ev2.energy')}</Eyebrow><Five value={v.energy} onChange={x => set('energy', x)} lo={t('rc.lo.low')} hi={t('rc.hi.high')} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.mental')}</Eyebrow><Five value={v.mental} onChange={x => set('mental', x)} lo={t('rc.lo.fresh')} hi={t('rc.hi.tired')} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.concentration')}</Eyebrow><Five value={v.concentration} onChange={x => set('concentration', x)} lo={t('rc.lo.low')} hi={t('rc.hi.high')} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.quality')}</Eyebrow><Five value={v.quality} onChange={x => set('quality', x)} lo={t('rc.lo.bad')} hi={t('rc.hi.good')} /></div>
      <div><Eyebrow className="mb-2">{t('ev2.notes')}</Eyebrow>
        <div className="flex gap-2 items-start"><textarea maxLength={1000} className={cx(inputCls, 'h-24 py-3 resize-none')} value={v.note} onChange={e => set('note', e.target.value)} placeholder={t('ev2.notes_ph')} />
          <MicButton onText={x => set('note', (v.note ? v.note + ' ' : '') + x)} /></div></div>
    </div>
  );
}
/** 1–6 effort → old 1–5 difficulty; feeling → fatigue 1–5 */
export const toDifficulty = (e: number) => Math.min(5, Math.max(1, e === 6 ? 5 : e)) as 1 | 2 | 3 | 4 | 5;
export const toFatigue = (f: number) => Math.min(5, Math.max(1, f <= 2 ? 1 : f - 1)) as 1 | 2 | 3 | 4 | 5;
