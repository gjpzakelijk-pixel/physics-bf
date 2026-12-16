'use client';
// Today's adaptive proposal: accept, adjust manually, or view / keep the original (with a warning when unsafe).
import { useState } from 'react';
import { generateRoutine, profileEquipment } from '@/lib/engine/mobility';
import { freshExercises, unsafeOriginal, type DayOverride } from '@/lib/engine/recovery';
import { getExercise } from '@/lib/engine/exercises';
import { estimateMinutes } from '@/lib/engine/generator';
import type { Prescription, WorkoutDay } from '@/lib/engine/types';
import { motion } from '@/ui/motion';
import { AlertTriangle, Check, Plus, Sparkles, Trash2 } from '@/ui/icons';
import { Button, Card, Sheet, Stepper, cx } from '@/ui/primitives';
import { mobBus } from '../mobility/mobStore';
import { toOverride, useRcText, useRecovery } from './useRecovery';

function ExList({ exs }: { exs: Prescription[] }) {
  const { t, locale } = useRecovery();
  if (!exs.length) return <p className="text-[13px] text-white/60">{t('rc.rest')}</p>;
  return <ul className="divide-y divide-line">{exs.map((e, i) => <li key={`${e.exerciseId}${i}`} className="py-2 flex justify-between gap-3 text-[13.5px]">
    <span>{getExercise(e.exerciseId)?.name[locale] ?? e.exerciseId}{e.note?.startsWith('rc.') && <span className="block text-[11px] text-lime/80">{t(e.note)}</span>}</span>
    <span className="text-mute shrink-0 tabular-nums">{e.sets} × {e.timed ? `${e.repsMin}–${e.repsMax}s` : `${e.repsMin}–${e.repsMax}`}</span></li>)}</ul>;
}

/** Card on Home / Training. Shows the stored proposal for today, or the live one when the plan should change. */
export function ProposalCard({ onStart }: { onStart?: () => void }) {
  const r = useRecovery(); const { t } = r; const tx = useRcText();
  const [view, setView] = useState<'adapted' | 'original'>('adapted');
  const [confirm, setConfirm] = useState(false), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false);
  const live = r.proposal && r.proposal.kind !== 'as_planned' && r.plannedToday ? toOverride(r.proposal, r.plannedToday, r.today, r.score?.score) : null;
  const o: DayOverride | null = r.override && (r.override.status !== 'proposed' || r.override.kind !== 'as_planned') ? (r.override.status === 'proposed' && live ? { ...live, status: 'proposed' } : r.override) : live;
  if (!o || r.doneToday) return null;
  const active = o.status === 'accepted' || o.status === 'edited';
  const declined = o.status === 'declined';
  const unsafe = r.proposal ? unsafeOriginal(o.original.exercises, r.status) : { pain: false, heavy: false };
  const accept = async (adapted?: WorkoutDay) => { setBusy(true); await r.acceptOverride(o, adapted); setBusy(false); };
  const keepOriginal = async () => { setBusy(true); setConfirm(false); if (active) await r.restoreOriginal(o.dayId); else await r.saveRecovery({ overrides: { ...r.rec.overrides, [o.dayId]: { ...o, status: 'declined' } } }); setBusy(false); };
  const recoveryRoutine = () => {
    if (!r.state.profile) return;
    const g = generateRoutine({ phase: 'cooldown', type: 'recovery', minutes: 10, intensity: 1, restrictions: r.state.profile.restrictions, equipment: profileEquipment(r.state.profile, ['mat']), parts: o.mobilityParts as never[], seed: 3 });
    mobBus.open({ kind: 'player', routine: { ...g.routine, id: `recovery-${r.today}`, name: t('rc.prop.recovery_routine') } });
  };
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className={cx('p-5', active ? 'border-lime/40' : declined ? '' : 'border-[#ffd60a]/40 bg-[linear-gradient(135deg,rgba(255,214,10,0.07),transparent_60%)]')}>
        <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em] text-lime"><Sparkles size={14} />{active ? t('rc.prop.accepted') : declined ? t('rc.prop.declined') : t('rc.prop.title')}</div>
        <p className="font-display uppercase text-xl font-bold mt-2 leading-none">{t(`rc.kind.${o.kind}`)}</p>
        <div className="mt-3 space-y-2">{o.reasons.map((n, i) => <p key={i} className="text-[14px] text-white/90 leading-relaxed">{tx(n)}</p>)}</div>
        {o.warnings.length > 0 && <div className="mt-3 space-y-1.5">{o.warnings.map((n, i) => <p key={i} className="text-[12.5px] text-[#ffb0b0] flex gap-2"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{tx(n)}</p>)}</div>}
        {o.changes.length > 0 && !declined && <><p className="text-[11px] uppercase tracking-wider text-mute mt-4 mb-1.5">{t('rc.prop.changes')}</p><ul className="space-y-1">{o.changes.map((n, i) => <li key={i} className="text-[13px] text-white/75">• {tx(n)}</li>)}</ul></>}
        <div className="mt-4 rounded-2xl bg-white/[0.04] border border-line p-3">
          <div className="flex gap-1.5 mb-2">{(['adapted', 'original'] as const).map(v => <button key={v} onClick={() => setView(v)} className={cx('h-8 px-3 rounded-full text-[12px] font-semibold', view === v ? 'bg-white text-ink' : 'bg-white/[0.06] text-white/70')}>{t(v === 'adapted' ? 'rc.prop.adapted' : 'rc.prop.original')}</button>)}</div>
          <ExList exs={view === 'adapted' ? o.adapted.exercises : o.original.exercises} />
          {view === 'adapted' && o.adapted.exercises.length > 0 && <p className="text-[11.5px] text-mute mt-1">± {estimateMinutes(o.adapted.exercises)} {t('common.min')}</p>}
        </div>
        {o.mobilityParts.length > 0 && <Button size="sm" variant="soft" className="w-full mt-3" onClick={recoveryRoutine}>{t('rc.prop.recovery_routine')} · {o.mobilityParts.slice(0, 3).map(p => t(`bp.${p}`)).join(', ')}</Button>}
        <div className="grid grid-cols-2 gap-2 mt-4">
          {!active && !declined && <Button size="sm" disabled={busy} onClick={() => accept()}><Check size={14} />{t('rc.prop.accept')}</Button>}
          {!declined && o.kind !== 'rest' && o.kind !== 'swap' && <Button size="sm" variant="soft" onClick={() => setEditing(true)}>{t('rc.prop.edit')}</Button>}
          {active && onStart && o.adapted.exercises.length > 0 && <Button size="sm" onClick={onStart}>{t('rc.prop.start')}</Button>}
          {!declined && <Button size="sm" variant="ghost" disabled={busy} onClick={() => (unsafe.pain || unsafe.heavy ? setConfirm(true) : keepOriginal())}>{active ? t('rc.prop.restore') : t('rc.prop.keep')}</Button>}
          {declined && <Button size="sm" variant="soft" onClick={() => accept()}>{t('rc.prop.accept')}</Button>}
        </div>
        {confirm && <div className="mt-3 rounded-2xl border border-[#ff453a]/60 bg-[#ff453a]/10 p-3 space-y-2">
          <p className="text-[13px] text-white/90 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#ff453a]" />{t(unsafe.pain ? 'rc.warn.unsafe_pain' : 'rc.warn.unsafe')}</p>
          <div className="grid grid-cols-2 gap-2"><Button size="sm" variant="danger" onClick={keepOriginal}>{t('rc.prop.confirm')}</Button><Button size="sm" variant="soft" onClick={() => setConfirm(false)}>{t('rc.prop.cancel')}</Button></div></div>}
      </Card>
      <EditSheet open={editing} onClose={() => setEditing(false)} day={o.adapted} onSave={async d => { setEditing(false); await accept(d); }} />
    </motion.div>
  );
}

function EditSheet({ open, onClose, day, onSave }: { open: boolean; onClose: () => void; day: WorkoutDay; onSave: (d: WorkoutDay) => void }) {
  const r = useRecovery(); const { t, locale } = r;
  const [exs, setExs] = useState<Prescription[]>(day.exercises);
  const [adding, setAdding] = useState(false);
  const fresh = adding && r.state.profile ? freshExercises(r.state.profile, r.status).filter(e => !exs.some(x => x.exerciseId === e.id)).slice(0, 40) : [];
  return (
    <Sheet key={String(open)} open={open} onClose={onClose} title={t('rc.prop.edit')} full>
      <div className="space-y-3 pb-4">
        {exs.map((e, i) => (
          <div key={`${e.exerciseId}${i}`} className="rounded-2xl bg-graphite border border-line p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0"><p className="text-[14px] font-medium truncate">{getExercise(e.exerciseId)?.name[locale]}</p><p className="text-[11.5px] text-mute">{e.timed ? `${e.repsMin}–${e.repsMax}s` : `${e.repsMin}–${e.repsMax} reps`} · RPE {e.rpe}</p></div>
            <Stepper value={e.sets} onChange={v => setExs(x => x.map((y, j) => (j === i ? { ...y, sets: v } : y)))} min={1} max={6} />
            <button onClick={() => setExs(x => x.filter((_, j) => j !== i))} aria-label={t('common.close')} className="size-9 grid place-items-center text-white/50"><Trash2 size={16} /></button>
          </div>))}
        <Button variant="soft" className="w-full" onClick={() => setAdding(v => !v)}><Plus size={15} />{t('rc.prop.add')}</Button>
        {adding && <div className="max-h-72 overflow-y-auto rounded-2xl border border-line divide-y divide-line">{fresh.map(e => (
          <button key={e.id} className="w-full text-left px-3 py-2.5 text-[13.5px] flex justify-between" onClick={() => { setExs(x => [...x, { exerciseId: e.id, sets: 3, repsMin: 8, repsMax: 12, restSec: 75, rpe: 7, note: 'rc.note.refocus' }]); setAdding(false); }}>
            {e.name[locale]}<Plus size={14} className="text-lime" /></button>))}</div>}
        <Button size="lg" className="w-full" disabled={!exs.length} onClick={() => onSave({ ...day, exercises: exs, estMinutes: estimateMinutes(exs) })}>{t('rc.prop.save_edit')}</Button>
      </div>
    </Sheet>
  );
}
