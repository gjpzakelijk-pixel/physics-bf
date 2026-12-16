'use client';
// Daily Core System: today's recommended core session, all 7 session types, and the core library with full details.
import { useMemo, useState } from 'react';
import { CORE_META, getMob, type MobExercise } from '@/lib/engine/mobility';
import { buildCore, CORE_SESSIONS, type CoreSession } from '@/lib/engine/recovery';
import { Check, Play } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Sheet, cx } from '@/ui/primitives';
import { MobDemo, doseText } from '../mobility/MobUI';
import { mobBus } from '../mobility/mobStore';
import { recBus, useRcText, useRecovery } from './useRecovery';

export function useCoreRoutine(kind: CoreSession | null) {
  const r = useRecovery();
  return useMemo(() => (kind && r.state.profile ? buildCore(kind, r.state.profile, r.today, r.status) : null), [kind, r.state.profile, r.today, r.status]);
}
const minutesOf = (items: { sec?: number; reps?: number; sets: number; restSec: number; exId: string }[]) =>
  Math.max(3, Math.round(items.reduce((a, it) => a + ((it.sec ?? (it.reps ?? 10) * 3) * (getMob(it.exId)?.sides ? 2 : 1) + 10) * it.sets + it.restSec * Math.max(0, it.sets - 1), 0) / 60));

/** Compact card (Home / Training): today's core advice with one-tap start. */
export function CoreCard() {
  const r = useRecovery(); const { t } = r; const tx = useRcText();
  const kind = r.core && r.core.kind !== 'none' ? r.core.kind : null;
  const routine = useCoreRoutine(kind);
  const done = r.history.some(h => h.date === r.today);
  if (!r.core) return null;
  return (
    <Card className={cx('p-4', done && 'border-lime/40')}>
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-xl bg-lime/15 text-lime grid place-items-center font-display font-bold">{done ? <Check size={18} /> : 'C'}</div>
        <div className="flex-1 min-w-0"><Eyebrow>{t('rc.d.core')}</Eyebrow><p className="text-[14.5px] font-semibold mt-0.5">{kind ? `${t(`core.${kind}`)}${routine ? ` · ${minutesOf(routine.items)} ${t('common.min')}` : ''}` : t('rc.core.none')}</p></div>
      </div>
      <p className="text-[12.5px] text-white/65 mt-2">{tx(r.core.reason)}</p>
      <div className="flex gap-2 mt-3">
        {routine && <Button size="sm" className="flex-1" onClick={() => mobBus.open({ kind: 'player', routine: { ...routine, name: t(`core.${kind}`) } })}><Play size={14} fill="currentColor" />{t('rc.core.start')}</Button>}
        <Button size="sm" variant="soft" className="flex-1" onClick={() => recBus.open({ kind: 'core' })}>{t('rc.core.other')}</Button>
      </div>
    </Card>
  );
}

export function CoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const r = useRecovery(); const { t, locale } = r; const tx = useRcText();
  const [kind, setKind] = useState<CoreSession | null>(null);
  const k = kind ?? (r.core?.kind !== 'none' ? r.core?.kind ?? 'daily10' : 'recovery');
  const routine = useCoreRoutine(k);
  const groups: ('abs' | 'stability' | 'functional')[] = ['abs', 'stability', 'functional'];
  return (
    <Sheet open={open} onClose={onClose} title={t('rc.d.core')} full>
      <div className="space-y-5 pb-4">
        {r.core && <p className="text-[13px] text-white/70">{tx(r.core.reason)}</p>}
        <div className="flex flex-wrap gap-1.5">{CORE_SESSIONS.map(c => <Chip key={c} active={k === c} onClick={() => setKind(c)} className="h-9 text-[12.5px]">{t(`core.${c}`)}{r.core?.kind === c ? ' ★' : ''}</Chip>)}</div>
        {routine && <Card className="p-4">
          <p className="font-semibold">{t(`core.${k}`)} · {minutesOf(routine.items)} {t('common.min')}</p>
          <p className="text-[12.5px] text-mute mt-0.5">{t(`rc.core.desc.${k}`)}</p>
          <ol className="mt-3 space-y-1.5">{routine.items.map((it, i) => { const e = getMob(it.exId); return e ? (
            <li key={it.uid} className="flex justify-between gap-3 text-[13.5px]"><button className="text-left" onClick={() => recBus.open({ kind: 'core_ex', id: e.id })}><span className="text-mute mr-1.5">{i + 1}.</span>{e.name[locale]}</button><span className="text-mute text-[12px] shrink-0">{doseText(t, it, e.sides)}</span></li>) : null; })}</ol>
          <Button className="w-full mt-4" onClick={() => mobBus.open({ kind: 'player', routine: { ...routine, name: t(`core.${k}`) } })}><Play size={15} fill="currentColor" />{t('rc.core.start')}</Button>
        </Card>}
        <div><Eyebrow className="mb-2">{t('rc.core.library')} ({Object.keys(CORE_META).length})</Eyebrow>
          {groups.map(g => <div key={g} className="mb-4"><p className="text-[12px] text-lime font-semibold mb-1.5">{t(`rc.lib.group.${g}`)}</p>
            <div className="grid grid-cols-2 gap-2">{Object.keys(CORE_META).filter(id => CORE_META[id].group === g).map(id => { const e = getMob(id); return e ? (
              <button key={id} onClick={() => recBus.open({ kind: 'core_ex', id })} className="rounded-2xl bg-graphite border border-line p-2 text-left">
                <div className="h-16 grid place-items-center"><MobDemo ex={e} className="w-full h-16" playing={false} /></div>
                <p className="text-[12.5px] font-medium leading-tight mt-1">{e.name[locale]}</p></button>) : null; })}</div></div>)}
        </div>
      </div>
    </Sheet>
  );
}

/** Full exercise card: animation, how-to, primary / secondary muscles, level, sets, dose, rest, mistakes, breathing, variants. */
export function CoreDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const r = useRecovery(); const { t, locale } = r;
  const e: MobExercise | undefined = id ? getMob(id) : undefined; const m = id ? CORE_META[id] : undefined;
  return (
    <Sheet open={!!e} onClose={onClose} title={e?.name[locale]} full>
      {e && m && <div className="space-y-5 pb-4">
        <MobDemo ex={e} className="w-full h-52" playing />
        <p className="text-[13.5px] text-white/75">{e.purpose[locale]}</p>
        <div className="grid grid-cols-2 gap-2 text-[13px]">
          <Info l={t('rc.lib.difficulty')} v={'●'.repeat(e.difficulty) + '○'.repeat(3 - e.difficulty)} />
          <Info l={t('rc.lib.dose')} v={doseText(t, { sec: e.sec, reps: e.reps, sets: e.sets }, e.sides)} />
          <Info l={t('rc.lib.rest')} v={`${m.restSec} s`} />
          <Info l={t('rc.ck.rot')} v={m.kinds.map(k => t(`rc.kind_c.${k}`)).join(', ')} />
          <Info l={t('rc.lib.primary')} v={m.primary.map(x => t(`mm.${x}`)).join(', ')} />
          <Info l={t('rc.lib.secondary')} v={m.secondary.length ? m.secondary.map(x => t(`mm.${x}`)).join(', ') : '—'} />
        </div>
        <div><Eyebrow className="mb-2">{t('rc.lib.how')}</Eyebrow><ol className="space-y-2">{e.steps[locale].map((s, i) => <li key={i} className="flex gap-3 text-[13.5px] text-white/85"><span className="font-display text-lime font-bold">{i + 1}</span>{s}</li>)}</ol></div>
        <div><Eyebrow className="mb-2">{t('rc.lib.mistakes')}</Eyebrow><ul className="space-y-1">{e.mistakes[locale].map((s, i) => <li key={i} className="text-[13.5px] text-white/75">• {s}</li>)}</ul></div>
        <div><Eyebrow className="mb-2">{t('rc.lib.breathing')}</Eyebrow><p className="text-[13.5px] text-white/80">{m.breathing[locale]}</p></div>
        {e.safetyExtra && <p className="text-[12.5px] text-[#ffd60a]">{e.safetyExtra[locale]}</p>}
        <div className="grid grid-cols-2 gap-2">
          {m.easier && getMob(m.easier) && <Button variant="soft" size="sm" onClick={() => recBus.open({ kind: 'core_ex', id: m.easier! })}>↓ {t('rc.lib.easier')}: {getMob(m.easier)!.name[locale]}</Button>}
          {m.harder && getMob(m.harder) && <Button variant="soft" size="sm" onClick={() => recBus.open({ kind: 'core_ex', id: m.harder! })}>↑ {t('rc.lib.harder')}: {getMob(m.harder)!.name[locale]}</Button>}
        </div>
      </div>}
    </Sheet>
  );
}
const Info = ({ l, v }: { l: string; v: string }) => <div className="rounded-2xl bg-graphite border border-line p-2.5"><p className="text-[10.5px] uppercase tracking-wider text-mute">{l}</p><p className="mt-0.5">{v}</p></div>;
