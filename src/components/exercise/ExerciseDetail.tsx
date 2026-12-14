'use client';
import { checkExercise } from '@/lib/engine/safety';
import { findAlternatives } from '@/lib/engine/replace';
import type { Exercise, Preference, Prescription } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { Ban, Heart, Star, ThumbsDown, ThumbsUp, Minus } from '@/ui/icons';
import { Chip, Eyebrow, Sheet, cx } from '@/ui/primitives';
import { ExerciseDemo } from './ExerciseDemo';
import { MuscleMap } from './MuscleMap';

export const PREF_ICONS: Record<Preference, any> = { favorite: Star, enjoy: ThumbsUp, neutral: Minus, dislike: ThumbsDown, never: Ban };

export function ExerciseInfo({ ex, rx, showPref = true, onPickAlt }: { ex: Exercise; rx?: Prescription; showPref?: boolean; onPickAlt?: (id: string) => void }) {
  const { t, locale, state, setPreference } = useApp();
  const p = state.profile!;
  const alts = findAlternatives(ex.id, p, 'variation', [], 3);
  const pref = p.preferences[ex.id] ?? 'neutral';
  return (
    <div className="space-y-6">
      <ExerciseDemo exercise={ex} />
      {rx && (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[[t('common.sets'), rx.sets], [rx.timed ? (rx.repsMin >= 120 ? t('common.min') : t('common.sec')) : t('common.reps'), rx.timed && rx.repsMin >= 120 ? `${Math.round(rx.repsMin / 60)}–${Math.round(rx.repsMax / 60)}` : `${rx.repsMin}–${rx.repsMax}`], [t('common.rest'), `${rx.restSec}s`]].map(([l, v]) => (
            <div key={String(l)} className="rounded-2xl bg-graphite py-3"><div className="font-display text-2xl font-bold">{v}</div><div className="text-[11px] text-mute uppercase tracking-wider">{l}</div></div>
          ))}
          <div className="col-span-3 text-[12px] text-mute">{t('ex.rpe', { v: rx.rpe })} · {t('ex.rpe_help')}</div>
        </div>
      )}
      <section>
        <Eyebrow className="mb-3">{t('ex.muscles')}</Eyebrow>
        <MuscleMap primary={ex.primary} secondary={ex.secondary} />
        <div className="flex flex-wrap gap-1.5 mt-3 text-[12px]">
          {ex.primary.map(m => <span key={m} className="px-2.5 py-1 rounded-full bg-lime text-ink font-semibold">{t(`m.${m}`)}</span>)}
          {ex.secondary.map(m => <span key={m} className="px-2.5 py-1 rounded-full bg-lime/15 text-lime">{t(`m.${m}`)}</span>)}
        </div>
      </section>
      <section>
        <Eyebrow className="mb-2">{t('ex.instructions')}</Eyebrow>
        <ol className="space-y-2.5">
          {ex.instructions[locale].map((s, i) => (
            <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-white/85"><span className="font-display text-lime font-bold text-lg leading-6 w-4">{i + 1}</span>{s}</li>
          ))}
        </ol>
      </section>
      <section className="rounded-2xl bg-graphite p-4">
        <Eyebrow className="mb-1.5">{t('ex.breathing')}</Eyebrow>
        <p className="text-[14px] text-white/85">{ex.breathing[locale]}</p>
      </section>
      <section>
        <Eyebrow className="mb-2">{t('ex.mistakes')}</Eyebrow>
        <ul className="space-y-1.5">{ex.mistakes[locale].map((m, i) => <li key={i} className="text-[14px] text-white/80 flex gap-2"><span className="text-[#ff8a8a]">✕</span>{m}</li>)}</ul>
      </section>
      <section>
        <Eyebrow className="mb-2">{t('ex.equipment')}</Eyebrow>
        <div className="text-[14px] text-white/80">{ex.equipment.map(e => t(`eq.${e}`)).join(' · ')}</div>
      </section>
      {alts.length > 0 && (
        <section>
          <Eyebrow className="mb-2">{t('ex.alternatives')}</Eyebrow>
          <div className="space-y-2">
            {alts.map(a => (
              <button key={a.exercise.id} onClick={() => onPickAlt?.(a.exercise.id)} disabled={!onPickAlt}
                className="w-full text-left rounded-2xl bg-graphite px-4 py-3 flex items-center justify-between">
                <span className="text-[14px] font-medium">{a.exercise.name[locale]}</span>
                <span className="text-[11px] text-mute">{a.why.slice(0, 2).map(w => t(w)).join(' · ')}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {showPref && (
        <section>
          <Eyebrow className="mb-2">{t('ex.your_pref')}</Eyebrow>
          <div className="flex flex-wrap gap-2">
            {(['favorite', 'enjoy', 'neutral', 'dislike', 'never'] as Preference[]).map(v => {
              const I = PREF_ICONS[v];
              return <Chip key={v} active={pref === v} onClick={() => setPreference(ex.id, v)} icon={<I size={14} />}>{t(`pref.${v}`)}</Chip>;
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export function ExerciseSheet({ ex, rx, onClose }: { ex: Exercise | null; rx?: Prescription; onClose: () => void }) {
  const { locale, state, t } = useApp();
  const blocked = ex && state.profile ? checkExercise(ex, state.profile) : { ok: true as const };
  return (
    <Sheet open={!!ex} onClose={onClose} title={ex?.name[locale]} full>
      {ex && <>
        {!blocked.ok && <div className={cx('mb-4 rounded-2xl px-4 py-3 text-[13px] bg-[#2a1212] text-[#ff9a9a] border border-[#4a1b1b]')}><Heart size={13} className="inline mr-1" />{t('ex.blocked')}</div>}
        <ExerciseInfo ex={ex} rx={rx} />
      </>}
    </Sheet>
  );
}
