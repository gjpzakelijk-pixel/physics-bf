'use client';
import { useState } from 'react';
import type { Feedback } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { Button, Eyebrow, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';

function Scale({ value, onChange, lo, hi }: { value: number; onChange: (v: 1 | 2 | 3 | 4 | 5) => void; lo: string; hi: string }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5">{[1, 2, 3, 4, 5].map(v => (
        <button key={v} type="button" onClick={() => onChange(v as 1)} className={cx('h-12 rounded-2xl font-display text-xl font-bold border transition', value === v ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/70')}>{v}</button>
      ))}</div>
      <div className="flex justify-between text-[11px] text-mute mt-1.5"><span>{lo}</span><span>{hi}</span></div>
    </div>
  );
}

export function FeedbackSheet({ open, onClose, onSubmit, defaultCompleted }: { open: boolean; onClose: () => void; onSubmit: (f: Feedback) => void; defaultCompleted: boolean }) {
  const { t, state } = useApp();
  const athlete = !!state.profile?.athlete?.enabled;
  const [f, setF] = useState<Feedback>({ difficulty: 3, energy: 3, completedAll: defaultCompleted, discomfort: false, recovery: 3, sleep: 3 });
  const set = <K extends keyof Feedback>(k: K, v: Feedback[K]) => setF(p => ({ ...p, [k]: v }));
  return (
    <Sheet open={open} onClose={onClose} title={t('fb.title')}>
      <p className="text-mute text-[13px] -mt-1 mb-5">{t('fb.sub')}</p>
      <div className="space-y-6">
        <div><Eyebrow className="mb-2">{t('fb.difficulty')}</Eyebrow><Scale value={f.difficulty} onChange={v => set('difficulty', v)} lo={t('fb.d1')} hi={t('fb.d5')} /></div>
        <div><Eyebrow className="mb-2">{t('fb.energy')}</Eyebrow><Scale value={f.energy} onChange={v => set('energy', v)} lo={t('fb.e1')} hi={t('fb.e5')} /></div>
        <div><Eyebrow className="mb-2">{t('fb.recovery')}</Eyebrow><Scale value={f.recovery} onChange={v => set('recovery', v)} lo={t('fb.r1')} hi={t('fb.r5')} /></div>
        <div><Eyebrow className="mb-2">{t('fb.sleep')}</Eyebrow><Scale value={f.sleep ?? 3} onChange={v => set('sleep', v)} lo={t('perf.rec.low')} hi={t('perf.rec.good')} /></div>
        {athlete && <div><Eyebrow className="mb-2">{t('fb.competition')}</Eyebrow><Segmented value={f.competitionSoon ? 1 : 0} onChange={v => set('competitionSoon', v === 1)} options={[{ value: 0, label: t('common.no') }, { value: 1, label: t('common.yes') }]} /></div>}
        <div><Eyebrow className="mb-2">{t('fb.completed')}</Eyebrow><Segmented value={f.completedAll ? 1 : 0} onChange={v => set('completedAll', v === 1)} options={[{ value: 1, label: t('common.yes') }, { value: 0, label: t('common.no') }]} /></div>
        <div><Eyebrow className="mb-2">{t('fb.discomfort')}</Eyebrow><Segmented value={f.discomfort ? 1 : 0} onChange={v => set('discomfort', v === 1)} options={[{ value: 0, label: t('common.no') }, { value: 1, label: t('common.yes') }]} />
          {f.discomfort && <textarea maxLength={500} placeholder={t('fb.discomfort_note')} className={cx(inputCls, 'h-20 py-3 mt-3 resize-none')} value={f.discomfortNote ?? ''} onChange={e => set('discomfortNote', e.target.value)} />}
          {f.discomfort && <p className="text-[12px] text-[#ffb0b0] mt-2">{t('wo.pain_msg')}</p>}
        </div>
        <Button size="lg" className="w-full" onClick={() => onSubmit(f)}>{t('fb.submit')}</Button>
      </div>
    </Sheet>
  );
}
