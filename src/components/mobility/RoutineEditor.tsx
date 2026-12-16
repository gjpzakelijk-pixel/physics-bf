'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { alternatives, FULL_LIBRARY, profileEquipment, routineSeconds, toItem, type MobExercise, type Routine, type RoutineItem } from '@/lib/engine/mobility';
import { useApp } from '@/lib/store/app-store';
import { Minus, Play, Plus, Repeat, Trash2 } from '@/ui/icons';
import { Button, Eyebrow, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { MobDetail, MobLibrary, MobThumb, doseText } from './MobUI';
import { mobBus, useMobility } from './mobStore';

const uid = () => Math.random().toString(36).slice(2, 10);

export function RoutineEditor({ routine, dayId, onClose, toast }: { routine: Routine; dayId?: string; onClose: () => void; toast?: (s: string) => void }) {
  const { t, locale, state } = useApp();
  const { mob, save, ex } = useMobility();
  const [r, setR] = useState<Routine>(() => ({ ...routine, items: routine.items.map(i => ({ ...i })) }));
  const [adding, setAdding] = useState(false);
  const [replacing, setReplacing] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: number; y0: number; dy: number } | null>(null);
  const rowH = useRef(68);
  const p = state.profile!;
  const items = r.items;
  const setItems = (f: (x: RoutineItem[]) => RoutineItem[]) => setR(v => ({ ...v, items: f(v.items) }));
  const upd = (i: number, x: Partial<RoutineItem>) => setItems(xs => xs.map((it, k) => (k === i ? { ...it, ...x } : it)));
  const total = routineSeconds(r, mob.custom, mob.prefs.repSec);
  const mine = mob.routines.some(x => x.id === r.id);

  // drag to reorder (touch + mouse)
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag(d => (d ? { ...d, dy: e.clientY - d.y0 } : d));
    const up = () => setDrag(d => {
      if (d) { const to = Math.max(0, Math.min(items.length - 1, d.from + Math.round(d.dy / rowH.current))); if (to !== d.from) setItems(xs => { const a = [...xs]; const [m] = a.splice(d.from, 1); a.splice(to, 0, m); return a; }); }
      return null;
    });
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = drag ? Math.max(0, Math.min(items.length - 1, drag.from + Math.round(drag.dy / rowH.current))) : -1;
  const shiftOf = (i: number) => (!drag || i === drag.from ? 0 : drag.from < target && i > drag.from && i <= target ? -rowH.current : drag.from > target && i < drag.from && i >= target ? rowH.current : 0);

  const saveMine = () => {
    const name = r.name.trim() || t(`mob.phase.${r.phase}`);
    const own: Routine = { ...r, name, builtIn: false, desc: undefined, id: mine ? r.id : `u_${uid()}`, createdAt: r.createdAt ?? new Date().toISOString() };
    save({ routines: mine ? mob.routines.map(x => (x.id === own.id ? own : x)) : [own, ...mob.routines] });
    setR(own); toast?.(t('mob.saved'));
    return own;
  };
  const saveForDay = () => {
    if (!dayId) return;
    const days = { ...mob.days, [dayId]: { ...mob.days[dayId], [r.phase === 'cooldown' ? 'cooldown' : 'warmup']: { ...r, name: r.name || t(r.phase === 'cooldown' ? 'mob.phase3' : 'mob.phase1') } } };
    save({ days }); toast?.(t('mob.saved_day'));
  };
  const resetDay = () => { if (!dayId) return; const d = { ...mob.days[dayId] }; delete d[r.phase === 'cooldown' ? 'cooldown' : 'warmup']; save({ days: { ...mob.days, [dayId]: d } }); onClose(); };

  const alts = replacing != null ? (() => { const e = ex(items[replacing].exId); return e ? alternatives(e, [...FULL_LIBRARY, ...mob.custom], p.restrictions, profileEquipment(p), 10) : []; })() : [];

  return (
    <Sheet open onClose={onClose} title={t('mob.edit_routine')} full>
      <div className="space-y-4 pb-6">
        <input value={r.name} onChange={e => setR(v => ({ ...v, name: e.target.value }))} placeholder={t('mob.routine_name')} className={inputCls} />
        {!dayId && <Segmented value={r.phase} onChange={v => setR(x => ({ ...x, phase: v }))} options={(['warmup', 'cooldown', 'mobility'] as const).map(v => ({ value: v, label: t(`mob.phase.${v}`) }))} />}
        <div className="flex items-center justify-between text-[13px] text-white/75">
          <span>{t('mob.n_ex_min', { n: items.filter(i => !i.skip).length, m: Math.max(1, Math.round(total / 60)) })}</span>
          <span className="text-mute text-[11.5px]">{t('mob.drag_hint')}</span>
        </div>
        <div className="relative" style={{ touchAction: drag ? 'none' : undefined }}>
          {items.map((it, i) => {
            const e = ex(it.exId);
            if (!e) return null;
            const isDrag = drag?.from === i;
            return (
              <div key={it.uid} ref={el => { if (el && i === 0) rowH.current = el.offsetHeight + 8; }}
                className={cx('mb-2 rounded-2xl border border-line bg-graphite/70 transition-transform', isDrag && 'z-10 relative shadow-2xl border-lime/60 transition-none', it.skip && 'opacity-50')}
                style={{ transform: `translateY(${isDrag ? drag!.dy : shiftOf(i)}px)` }}>
                <div className="flex items-center gap-2 p-2">
                  <button aria-label={t('mob.drag')} onPointerDown={ev => { ev.preventDefault(); setDrag({ from: i, y0: ev.clientY, dy: 0 }); }} className="w-7 h-12 grid place-items-center text-white/40 cursor-grab touch-none" style={{ touchAction: 'none' }}>
                    <svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor"><circle cx="3" cy="3" r="1.6" /><circle cx="9" cy="3" r="1.6" /><circle cx="3" cy="9" r="1.6" /><circle cx="9" cy="9" r="1.6" /><circle cx="3" cy="15" r="1.6" /><circle cx="9" cy="15" r="1.6" /></svg>
                  </button>
                  <button onClick={() => setInfo(e.id)} className="shrink-0"><MobThumb ex={e} /></button>
                  <button onClick={() => setEditing(editing === i ? null : i)} className="flex-1 min-w-0 text-left">
                    <span className={cx('block text-[14px] font-medium truncate', it.skip && 'line-through')}>{e.name[locale]}</span>
                    <span className="block text-[11.5px] text-mute">{doseText(t, it, e.sides)}{it.sets > 1 && it.restSec ? ` · ${t('mob.rest_s', { s: it.restSec })}` : ''}</span>
                  </button>
                  <button onClick={() => setReplacing(i)} aria-label={t('mob.replace')} className="size-8 grid place-items-center text-white/70"><Repeat size={15} /></button>
                  <button onClick={() => setItems(xs => xs.filter((_, k) => k !== i))} aria-label={t('mob.remove')} className="size-8 grid place-items-center text-white/50"><Trash2 size={15} /></button>
                </div>
                {editing === i && <div className="px-3 pb-3 space-y-2 border-t border-line pt-2">
                  <Num label={it.sec ? t('mob.hold_s') : t('mob.reps')} value={it.sec ?? it.reps ?? 10} step={it.sec ? 5 : 1} min={it.sec ? 5 : 1} max={it.sec ? 600 : 50} onChange={v => upd(i, it.sec ? { sec: v } : { reps: v })} />
                  <Num label={t('mob.sets')} value={it.sets} step={1} min={1} max={6} onChange={v => upd(i, { sets: v, restSec: v > 1 && !it.restSec ? 15 : it.restSec })} />
                  {it.sets > 1 && <Num label={t('mob.rest_between')} value={it.restSec} step={5} min={0} max={120} onChange={v => upd(i, { restSec: v })} />}
                  <div className="flex gap-2">
                    <button onClick={() => upd(i, it.sec ? { sec: undefined, reps: e.reps ?? 10 } : { reps: undefined, sec: e.sec ?? 30 })} className="text-[12px] text-white/70 underline underline-offset-4">{it.sec ? t('mob.use_reps') : t('mob.use_time')}</button>
                    <button onClick={() => upd(i, { skip: !it.skip })} className="ml-auto text-[12px] text-white/70 underline underline-offset-4">{it.skip ? t('mob.unskip') : t('mob.skip_this')}</button>
                  </div>
                </div>}
              </div>
            );
          })}
        </div>
        <Button variant="soft" className="w-full" onClick={() => setAdding(true)}><Plus size={16} />{t('mob.add_exercise')}</Button>
        <div className="grid gap-2">
          <Button size="lg" className="w-full" disabled={!items.some(i => !i.skip)} onClick={() => { if (dayId) saveForDay(); mobBus.open({ kind: 'player', routine: r, dayId }); onClose(); }}><Play size={18} fill="currentColor" />{t('mob.start')}</Button>
          {dayId && <Button variant="soft" className="w-full" onClick={saveForDay}>{t('mob.save_day')}</Button>}
          <Button variant="outline" className="w-full" onClick={saveMine}>{mine ? t('mob.save_changes') : t('mob.save_mine')}</Button>
          {dayId && <button className="text-[12px] text-white/60" onClick={resetDay}>{t('mob.reset_day')}</button>}
        </div>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title={t('mob.add_exercise')} full>
        <MobLibrary initialWhen={r.phase === 'warmup' ? 'pre' : r.phase === 'cooldown' ? 'post' : undefined} pickLabel={t('mob.add')} onPick={e => { setItems(xs => [...xs, toItem(e)]); setAdding(false); }} />
      </Sheet>
      <Sheet open={replacing != null} onClose={() => setReplacing(null)} title={t('mob.replace')}>
        <div className="divide-y divide-line">{alts.length ? alts.map((e: MobExercise) => (
          <button key={e.id} onClick={() => { upd(replacing!, { exId: e.id, sec: e.sec, reps: e.sec ? undefined : e.reps, sets: e.sets }); setReplacing(null); }} className="w-full text-left py-2.5 flex items-center gap-3">
            <MobThumb ex={e} /><span><span className="block text-[14px] font-medium">{e.name[locale]}</span><span className="block text-[11.5px] text-mute">{doseText(t, e, e.sides)}</span></span>
          </button>)) : <p className="text-[13px] text-mute py-3">{t('mob.no_alts')}</p>}</div>
      </Sheet>
      <MobDetail id={info} onClose={() => setInfo(null)} />
    </Sheet>
  );
}

function Num({ label, value, onChange, step, min, max }: { label: string; value: number; onChange: (v: number) => void; step: number; min: number; max: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-white/80">{label}</span>
      <div className="flex items-center gap-2">
        <Btn onClick={() => onChange(Math.max(min, value - step))}><Minus size={14} /></Btn>
        <span className="w-12 text-center font-display text-lg font-bold tabular-nums">{value}</span>
        <Btn onClick={() => onChange(Math.min(max, value + step))}><Plus size={14} /></Btn>
      </div>
    </div>
  );
}
const Btn = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <button type="button" onClick={onClick} className="size-9 rounded-full bg-graphite border border-line grid place-items-center">{children}</button>;
