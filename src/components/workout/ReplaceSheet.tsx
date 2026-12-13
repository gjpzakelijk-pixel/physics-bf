'use client';
import { useState } from 'react';
import { getExercise } from '@/lib/engine/exercises';
import { findAlternatives } from '@/lib/engine/replace';
import type { ReplaceReason } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { can } from '@/lib/plan';
import { AlertTriangle, Check } from '@/ui/icons';
import { Button, Chip, Eyebrow, Segmented, Sheet, cx } from '@/ui/primitives';
import { ExerciseDemo } from '../exercise/ExerciseDemo';

const REASONS: ReplaceReason[] = ['dislike', 'equipment', 'discomfort', 'too_hard', 'too_easy', 'variation'];

export function ReplaceSheet({ exerciseId, open, onClose, onReplace, initialReason, exclude }: {
  exerciseId: string | null; open: boolean; onClose: () => void; initialReason?: ReplaceReason; exclude: string[];
  onReplace: (withId: string, scope: 'today' | 'program', remember: boolean, reason: ReplaceReason) => void;
}) {
  const { t, locale, state } = useApp();
  const [reason, setReason] = useState<ReplaceReason | null>(initialReason ?? null);
  const [pick, setPick] = useState<string | null>(null);
  const [scope, setScope] = useState<'today' | 'program'>('today');
  const [remember, setRemember] = useState(false);
  const smart = can(state.plan, 'smart_replacements');
  const alts = exerciseId && reason ? findAlternatives(exerciseId, state.profile!, smart ? reason : 'variation', exclude, smart ? 4 : 2) : [];
  const ex = exerciseId ? getExercise(exerciseId) : null;
  const close = () => { setReason(initialReason ?? null); setPick(null); setRemember(false); onClose(); };

  return (
    <Sheet open={open} onClose={close} title={reason ? t('rep.pick') : t('rep.title')}>
      {!reason ? (
        <div className="space-y-2">{REASONS.map(r => (
          <button key={r} onClick={() => { setReason(r); setRemember(r === 'dislike'); }} className="w-full text-left rounded-2xl bg-graphite border border-line px-4 py-4 text-[15px] font-medium hover:border-white/25">{t(`rep.${r}`)}</button>
        ))}</div>
      ) : (
        <div className="space-y-4">
          <div className="text-[13px] text-mute">{ex?.name[locale]} → <Chip active className="h-7 px-3 ml-1">{t(`rep.${reason}`)}</Chip></div>
          {reason === 'discomfort' && <div className="rounded-2xl bg-[#2a1212] border border-[#4a1b1b] p-4 text-[13px] text-[#ffb0b0] flex gap-3"><AlertTriangle size={18} className="shrink-0" />{t('rep.discomfort_msg')}</div>}
          {alts.length === 0 && <p className="text-mute text-[14px]">{t('rep.none')}</p>}
          <div className="space-y-2">{alts.map(a => (
            <button key={a.exercise.id} onClick={() => setPick(a.exercise.id)} className={cx('w-full text-left rounded-2xl border p-3 transition', pick === a.exercise.id ? 'border-lime bg-lime/[0.06]' : 'border-line bg-graphite/60')}>
              <div className="flex items-center justify-between">
                <div><div className="font-medium text-[15px]">{a.exercise.name[locale]}</div><div className="text-[12px] text-mute">{a.why.map(w => t(w)).join(' · ')}</div></div>
                {pick === a.exercise.id && <span className="size-6 rounded-full bg-lime text-ink grid place-items-center"><Check size={14} strokeWidth={3} /></span>}
              </div>
              {pick === a.exercise.id && <ExerciseDemo exercise={a.exercise} compact className="mt-3" />}
            </button>
          ))}</div>
          {alts.length > 0 && <>
            <Segmented value={scope} onChange={setScope} options={[{ value: 'today', label: t('rep.scope_today') }, { value: 'program', label: t('rep.scope_program') }]} />
            {(reason === 'dislike' || reason === 'discomfort' || reason === 'equipment') && (
              <label className="flex items-start gap-3 text-[13px] text-white/80 cursor-pointer">
                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} className="mt-0.5 size-4 accent-[#8ED1FC]" />
                {reason === 'dislike' ? t('rep.remember_dislike') : t('rep.remember')}
              </label>
            )}
            <Button className="w-full" disabled={!pick} onClick={() => { onReplace(pick!, scope, remember, reason); close(); }}>{t('common.confirm')}</Button>
          </>}
          <button className="text-[13px] text-mute" onClick={() => { setReason(null); setPick(null); }}>← {t('common.back')}</button>
        </div>
      )}
      <Eyebrow className="hidden">{exerciseId}</Eyebrow>
    </Sheet>
  );
}
