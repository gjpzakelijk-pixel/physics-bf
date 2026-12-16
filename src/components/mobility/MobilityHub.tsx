'use client';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BODY_PARTS, BUILTIN_ROUTINES, CATS, FULL_LIBRARY, TRAIN_TYPES, generateRoutine, profileEquipment, routineSeconds, type BodyPart, type MobCat, type MobEquip, type MobExercise, type Routine, type RoutinePhase, type TrainType } from '@/lib/engine/mobility';
import { noteText } from '@/lib/i18n';
import { useApp } from '@/lib/store/app-store';
import { ChevronLeft, Copy, Play, Plus, Sparkles, Trash2 } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, H1, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { MobDetail, MobLibrary, MobThumb, doseText } from './MobUI';
import { RoutineEditor } from './RoutineEditor';
import { RoutinePlayer } from './RoutinePlayer';
import { mobBus, useMobility, type MobOpen } from './mobStore';

const TABS = ['routines', 'coach', 'library', 'mine', 'history'] as const;
type Tab = typeof TABS[number];
const uid = () => Math.random().toString(36).slice(2, 10);

/** Mounted once in the app shell: opens the hub, editor, player or an exercise from anywhere via mobBus. */
export function MobilityRoot({ toast }: { toast: (s: string) => void }) {
  const [hub, setHub] = useState<{ tab?: string } | null>(null);
  const [editor, setEditor] = useState<Extract<MobOpen, { kind: 'editor' }> | null>(null);
  const [player, setPlayer] = useState<(Extract<MobOpen, { kind: 'player' }> & { n: number }) | null>(null);
  const [exId, setExId] = useState<string | null>(null);
  useEffect(() => mobBus.on(o => {
    if (o.kind === 'hub') setHub({ tab: o.tab });
    if (o.kind === 'editor') setEditor(o);
    if (o.kind === 'player') { setEditor(null); setPlayer({ ...o, n: Date.now() }); }
    if (o.kind === 'exercise') setExId(o.id);
  }), []);
  return <>
    {hub && <MobilityHub tab={hub.tab as Tab | undefined} onClose={() => setHub(null)} toast={toast} />}
    {editor && <RoutineEditor key={editor.routine.id + editor.dayId} routine={editor.routine} dayId={editor.dayId} onClose={() => setEditor(null)} toast={toast} />}
    {player && <RoutinePlayer key={player.n} routine={player.routine} dayId={player.dayId} onClose={() => setPlayer(null)} />}
    <MobDetail id={exId} onClose={() => setExId(null)} />
  </>;
}

export function MobilityHub({ tab: initial, onClose, toast }: { tab?: Tab; onClose: () => void; toast: (s: string) => void }) {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>(initial ?? 'routines');
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-40 bg-ink overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label={t('mob.hub_title')}>
      <div className="max-w-[520px] mx-auto px-5 pt-[max(env(safe-area-inset-top),14px)] pb-16">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={onClose} aria-label={t('perf.back')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><ChevronLeft size={20} /></button>
          <div><Eyebrow>{t('mob.hub_sub')}</Eyebrow><H1 className="text-[26px] leading-none mt-1">{t('mob.hub_title')}</H1></div>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-3 sticky top-0 bg-ink/95 backdrop-blur z-10 pt-1">
          {TABS.map(x => <Chip key={x} active={tab === x} onClick={() => setTab(x)} className="shrink-0">{t(`mob.tab.${x}`)}</Chip>)}
        </div>
        {tab === 'routines' && <RoutinesTab />}
        {tab === 'coach' && <CoachTab />}
        {tab === 'library' && <LibraryTab />}
        {tab === 'mine' && <MineTab toast={toast} />}
        {tab === 'history' && <HistoryTab />}
      </div>
    </div>, document.body);
}

function RoutineCard({ r, onDelete, onDup }: { r: Routine; onDelete?: () => void; onDup?: () => void }) {
  const { t, locale } = useApp();
  const { mob, ex } = useMobility();
  const min = Math.max(1, Math.round(routineSeconds(r, mob.custom, mob.prefs.repSec) / 60));
  const name = r.name || t(`rt.${r.id}`);
  const first = r.items.map(i => ex(i.exId)).filter(Boolean).slice(0, 3) as MobExercise[];
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="flex -space-x-3">{first.map(e => <MobThumb key={e.id} ex={e} />)}</div>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] uppercase tracking-wide text-lime font-semibold">{t(`mob.phase.${r.phase}`)} · {min} {t('common.min')}</div>
          <div className="font-semibold text-[15px] leading-tight">{name}</div>
          {r.desc && <p className="text-[12px] text-white/60 mt-0.5">{t(r.desc)}</p>}
          <p className="text-[11.5px] text-mute mt-0.5 truncate">{r.items.map(i => ex(i.exId)?.name[locale]).filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        <Button size="sm" onClick={() => mobBus.open({ kind: 'player', routine: { ...r, name } })}><Play size={14} fill="currentColor" />{t('mob.start')}</Button>
        <Button size="sm" variant="soft" onClick={() => mobBus.open({ kind: 'editor', routine: { ...r, name } })}>{t('mob.edit')}</Button>
        {onDup && <button onClick={onDup} aria-label={t('tm.duplicate')} className="ml-auto size-9 grid place-items-center text-white/60"><Copy size={15} /></button>}
        {onDelete && <button onClick={onDelete} aria-label={t('tm.delete')} className={cx('size-9 grid place-items-center text-white/50', !onDup && 'ml-auto')}><Trash2 size={15} /></button>}
      </div>
    </Card>
  );
}

function RoutinesTab() {
  const { t } = useApp();
  const { mob } = useMobility();
  const boxing = BUILTIN_ROUTINES.filter(r => ['boxing', 'sparring', 'explosive', 'recovery'].includes(r.type ?? '') || ['fighter_stretch'].includes(r.id));
  const general = BUILTIN_ROUTINES.filter(r => !boxing.includes(r));
  const recent = mob.recent.map(id => mob.routines.find(r => r.id === id)).filter(Boolean) as Routine[];
  return (
    <div className="space-y-4">
      {recent.length > 0 && <><Eyebrow>{t('mob.recent')}</Eyebrow>{recent.slice(0, 3).map(r => <RoutineCard key={r.id} r={r} />)}</>}
      <Eyebrow>{t('mob.boxing_routines')}</Eyebrow>
      {boxing.map(r => <RoutineCard key={r.id} r={r} />)}
      <Eyebrow>{t('mob.general_routines')}</Eyebrow>
      {general.map(r => <RoutineCard key={r.id} r={r} />)}
    </div>
  );
}

function CoachTab() {
  const { t, state } = useApp();
  const { mob } = useMobility();
  const p = state.profile!;
  const athleteBoxer = /box|kick|mma|muay/.test(p.athlete?.primarySport ?? '');
  const [phase, setPhase] = useState<RoutinePhase>('warmup');
  const [type, setType] = useState<TrainType>(athleteBoxer ? 'boxing' : 'full');
  const [intensity, setIntensity] = useState<1 | 2 | 3>(2);
  const [minutes, setMinutes] = useState(10);
  const [custom, setCustom] = useState('');
  const [parts, setParts] = useState<BodyPart[]>([]);
  const [extra, setExtra] = useState<MobEquip[]>([]);
  const [seed, setSeed] = useState(1);
  const eq = useMemo(() => profileEquipment(p, extra), [p, extra]);
  const res = useMemo(() => generateRoutine({ phase, type, intensity, minutes, parts, goals: p.goals, restrictions: p.restrictions, equipment: eq, favorites: mob.favorites, seed, custom: mob.custom }),
    [phase, type, intensity, minutes, parts, p, eq, mob.favorites, mob.custom, seed]);
  const name = `${t(`mob.phase.${phase}`)} · ${t(`mob.tt.${type}`)} · ${minutes} min`;
  const routine = { ...res.routine, id: `gen_${uid()}`, name };
  const tog = <T,>(a: T[], v: T, set: (x: T[]) => void) => set(a.includes(v) ? a.filter(x => x !== v) : [...a, v]);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-white/75">{t('mob.coach_intro')}</p>
      <Segmented value={phase} onChange={setPhase} options={(['warmup', 'cooldown', 'mobility'] as const).map(v => ({ value: v, label: t(`mob.phase.${v}`) }))} />
      <div><Eyebrow className="mb-2">{t('mob.train_type')}</Eyebrow><div className="flex flex-wrap gap-1.5">{TRAIN_TYPES.map(x => <Chip key={x} active={type === x} onClick={() => setType(x)} className="h-8 text-[12px]">{t(`mob.tt.${x}`)}</Chip>)}</div></div>
      <div><Eyebrow className="mb-2">{t('mob.intensity')}</Eyebrow><Segmented value={intensity} onChange={setIntensity} options={([1, 2, 3] as const).map(v => ({ value: v, label: t(`mob.int.${v}`) }))} /></div>
      <div><Eyebrow className="mb-2">{t('mob.minutes')}</Eyebrow>
        <div className="flex flex-wrap gap-1.5 items-center">{[5, 10, 15, 20, 30].map(m => <Chip key={m} active={minutes === m && !custom} onClick={() => { setMinutes(m); setCustom(''); }} className="h-9">{m} min</Chip>)}
          <input inputMode="numeric" value={custom} onChange={e => { setCustom(e.target.value); const v = +e.target.value; if (v >= 3 && v <= 60) setMinutes(v); }} placeholder={t('mob.own_min')} className="h-9 w-24 rounded-full bg-graphite border border-line px-3 text-[13px] text-center" /></div></div>
      <div><Eyebrow className="mb-2">{t('mob.focus_parts')}</Eyebrow><div className="flex flex-wrap gap-1.5">{BODY_PARTS.filter(b => b !== 'full_body').map(b => <Chip key={b} active={parts.includes(b)} onClick={() => tog(parts, b, setParts)} className="h-8 text-[12px]">{t(`bp.${b}`)}</Chip>)}</div></div>
      <div><Eyebrow className="mb-2">{t('mob.have_extra')}</Eyebrow><div className="flex flex-wrap gap-1.5">{(['band', 'foam_roller', 'jump_rope', 'ball', 'step', 'bar', 'bike'] as MobEquip[]).map(q => <Chip key={q} active={eq.includes(q)} onClick={() => tog(extra, q, setExtra)} className="h-8 text-[12px]">{t(`meq.${q}`)}</Chip>)}</div>
        {p.restrictions.length > 0 && <p className="text-[11.5px] text-mute mt-2">{t('mob.restr_note', { n: p.restrictions.length })}</p>}</div>

      <Card className="p-4 border-lime/30">
        <div className="flex items-center gap-1.5 text-lime text-[11px] font-bold uppercase tracking-[0.14em]"><Sparkles size={13} />{t('mob.coach_suggests')}</div>
        <div className="font-semibold text-[15px] mt-1">{name}</div>
        <div className="text-[12px] text-mute">{t('mob.n_ex_min', { n: routine.items.length, m: Math.max(1, Math.round(routineSeconds(routine, mob.custom, mob.prefs.repSec) / 60)) })}</div>
        <ol className="mt-3 space-y-1.5">{routine.items.map((it, i) => <ItemRow key={it.uid} i={i} exId={it.exId} it={it} />)}</ol>
        <div className="mt-3 space-y-1">{res.why.map((n, i) => <p key={i} className="text-[12px] text-white/65">• {noteText(t, n)}</p>)}</div>
        <div className="flex flex-wrap gap-2 mt-4">
          <Button size="sm" onClick={() => mobBus.open({ kind: 'player', routine })}><Play size={14} fill="currentColor" />{t('mob.start')}</Button>
          <Button size="sm" variant="soft" onClick={() => mobBus.open({ kind: 'editor', routine })}>{t('mob.edit_save')}</Button>
          <Button size="sm" variant="ghost" onClick={() => setSeed(s => s + 1)}>{t('mob.other_suggestion')}</Button>
        </div>
      </Card>
      <p className="text-[11px] text-mute">{t('mob.coach_note')}</p>
    </div>
  );
}
function ItemRow({ i, exId, it }: { i: number; exId: string; it: { sec?: number; reps?: number; sets: number } }) {
  const { t, locale } = useApp();
  const { ex } = useMobility();
  const e = ex(exId); if (!e) return null;
  return <li className="flex justify-between gap-3 text-[13px]"><button onClick={() => mobBus.open({ kind: 'exercise', id: e.id })} className="text-left"><span className="text-mute mr-1.5">{i + 1}.</span>{e.name[locale]}</button><span className="text-mute shrink-0">{doseText(t, it, e.sides)}</span></li>;
}

function LibraryTab() {
  const { t } = useApp();
  return <div className="space-y-3"><p className="text-[12.5px] text-white/65">{t('mob.lib_intro')}</p><MobLibrary onPick={e => mobBus.open({ kind: 'exercise', id: e.id })} /></div>;
}

function MineTab({ toast }: { toast: (s: string) => void }) {
  const { t, locale } = useApp();
  const { mob, save, ex } = useMobility();
  const [form, setForm] = useState(false);
  const favs = mob.favorites.map(id => ex(id)).filter(Boolean) as MobExercise[];
  const newRoutine = (): Routine => ({ id: `u_${uid()}`, name: '', phase: 'mobility', items: [] });
  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => mobBus.open({ kind: 'editor', routine: newRoutine() })}><Plus size={14} />{t('mob.new_routine')}</Button>
        <Button size="sm" variant="soft" onClick={() => setForm(true)}><Plus size={14} />{t('mob.new_exercise')}</Button>
      </div>
      <div className="space-y-3"><Eyebrow>{t('mob.my_routines')}</Eyebrow>
        {mob.routines.length ? mob.routines.map(r => <RoutineCard key={r.id} r={r}
          onDup={() => save({ routines: [{ ...r, id: `u_${uid()}`, name: `${r.name} (2)`, items: r.items.map(i => ({ ...i, uid: uid() })) }, ...mob.routines] })}
          onDelete={() => { save({ routines: mob.routines.filter(x => x.id !== r.id), recent: mob.recent.filter(x => x !== r.id) }); toast(t('mob.deleted')); }} />)
          : <p className="text-[13px] text-mute">{t('mob.no_routines')}</p>}
      </div>
      <div><Eyebrow className="mb-2">{t('mob.favs')}</Eyebrow>
        {favs.length ? <div className="divide-y divide-line">{favs.map(e => <button key={e.id} onClick={() => mobBus.open({ kind: 'exercise', id: e.id })} className="w-full py-2 flex items-center gap-3 text-left"><MobThumb ex={e} /><span className="text-[14px]">{e.name[locale]}</span></button>)}</div>
          : <p className="text-[13px] text-mute">{t('mob.no_favs')}</p>}
      </div>
      <div><Eyebrow className="mb-2">{t('mob.my_exercises')}</Eyebrow>
        {mob.custom.length ? <div className="divide-y divide-line">{mob.custom.map(e => <div key={e.id} className="py-2 flex items-center gap-3"><button onClick={() => mobBus.open({ kind: 'exercise', id: e.id })} className="flex-1 text-left text-[14px]">{e.name[locale]}</button>
          <button aria-label={t('tm.delete')} className="size-8 grid place-items-center text-white/50" onClick={() => save({ custom: mob.custom.filter(x => x.id !== e.id) })}><Trash2 size={15} /></button></div>)}</div>
          : <p className="text-[13px] text-mute">{t('mob.no_custom')}</p>}
      </div>
      <CustomForm open={form} onClose={() => setForm(false)} onSave={e => { save({ custom: [...mob.custom, e] }); setForm(false); toast(t('mob.saved')); }} />
    </div>
  );
}

function CustomForm({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (e: MobExercise) => void }) {
  const { t, locale } = useApp();
  const [name, setName] = useState('');
  const [cat, setCat] = useState<MobCat>('static');
  const [parts, setParts] = useState<BodyPart[]>([]);
  const [mode, setMode] = useState<'sec' | 'reps'>('sec');
  const [dose, setDose] = useState(30);
  const [sides, setSides] = useState(false);
  const [steps, setSteps] = useState('');
  const [like, setLike] = useState('');
  const pool = FULL_LIBRARY;
  const likeEx = pool.find(e => e.id === like);
  const ok = name.trim() && parts.length && steps.trim();
  const submit = () => {
    const st = steps.split('\n').map(s => s.trim()).filter(Boolean);
    const both = { en: st, nl: st };
    onSave({ id: `c_${uid()}`, name: { en: name.trim(), nl: name.trim() }, cats: [cat], parts, muscles: likeEx?.muscles ?? [], goals: cat === 'static' || cat === 'flexibility' ? ['flexibility'] : cat === 'activation' ? ['activate'] : ['mobility'],
      equipment: ['none'], difficulty: 1, intensity: 1, when: cat === 'static' || cat === 'cooldown' || cat === 'recovery' || cat === 'foam' ? 'post' : cat === 'warmup' || cat === 'dynamic' || cat === 'activation' ? 'pre' : 'both',
      sec: mode === 'sec' ? dose : undefined, reps: mode === 'reps' ? dose : undefined, sets: 1, sides, pose: (likeEx?.pose ?? '') as MobExercise['pose'], contraindications: likeEx?.contraindications ?? [], tags: [],
      steps: both, mistakes: { en: [], nl: [] }, safety: ['pain'], purpose: { en: '', nl: '' }, custom: true });
    setName(''); setParts([]); setSteps(''); setLike('');
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('mob.new_exercise')} full>
      <div className="space-y-4 pb-6">
        <input value={name} onChange={e => setName(e.target.value)} placeholder={t('mob.ex_name')} className={inputCls} />
        <div><Eyebrow className="mb-2">{t('mob.category')}</Eyebrow><div className="flex flex-wrap gap-1.5">{CATS.map(c => <Chip key={c} active={cat === c} onClick={() => setCat(c)} className="h-8 text-[12px]">{t(`mob.cat.${c}`)}</Chip>)}</div></div>
        <div><Eyebrow className="mb-2">{t('mob.body_parts')}</Eyebrow><div className="flex flex-wrap gap-1.5">{BODY_PARTS.map(b => <Chip key={b} active={parts.includes(b)} onClick={() => setParts(a => a.includes(b) ? a.filter(x => x !== b) : [...a, b])} className="h-8 text-[12px]">{t(`bp.${b}`)}</Chip>)}</div></div>
        <div className="flex items-center gap-2">
          <Segmented value={mode} onChange={v => { setMode(v); setDose(v === 'sec' ? 30 : 10); }} options={[{ value: 'sec', label: t('mob.hold') }, { value: 'reps', label: t('mob.reps') }]} />
          <input inputMode="numeric" value={dose} onChange={e => setDose(Math.max(1, Math.min(600, +e.target.value || 1)))} className="h-11 w-20 rounded-xl bg-graphite border border-line text-center" />
        </div>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={sides} onChange={e => setSides(e.target.checked)} />{t('mob.per_side_q')}</label>
        <textarea value={steps} onChange={e => setSteps(e.target.value)} rows={4} placeholder={t('mob.steps_ph')} className={cx(inputCls, 'h-auto py-3')} />
        <div><Eyebrow className="mb-2">{t('mob.anim_like')}</Eyebrow>
          <select value={like} onChange={e => setLike(e.target.value)} className={cx(inputCls, 'h-11')}>
            <option value="">{t('mob.anim_none')}</option>
            {pool.slice().sort((a, b) => a.name[locale].localeCompare(b.name[locale])).map(e => <option key={e.id} value={e.id}>{e.name[locale]}</option>)}
          </select>
          <p className="text-[11px] text-mute mt-1">{t('mob.anim_like_note')}</p></div>
        <Button className="w-full" disabled={!ok} onClick={submit}>{t('mob.save')}</Button>
      </div>
    </Sheet>
  );
}

function HistoryTab() {
  const { t, locale, state } = useApp();
  const list = state.activities.filter(a => a.sport === 'mobility').sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  // consistency: sessions per week for the last 8 weeks (Monday-based)
  const weekStart = (d: Date) => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - wd); return x.getTime(); };
  const now = weekStart(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => now - (7 - i) * 7 * 86400e3);
  const counts = weeks.map(w => list.filter(a => weekStart(new Date(a.startedAt)) === w).length);
  let streak = 0; for (let i = counts.length - 1; i >= 0 && counts[i] > 0; i--) streak++;
  const max = Math.max(3, ...counts);
  const byPhase = (p: string) => list.filter(a => a.mobility?.phase === p).length;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <Eyebrow className="mb-3">{t('mob.consistency')}</Eyebrow>
        <div className="flex items-end gap-1.5 h-24">{counts.map((c, i) => <div key={i} className="flex-1 flex flex-col items-center gap-1"><div className="w-full rounded-t-md bg-lime/80" style={{ height: `${(c / max) * 80}px`, minHeight: c ? 4 : 1, opacity: c ? 1 : 0.2 }} /><span className="text-[9px] text-mute">{i === 7 ? t('act.this_wk') : `-${7 - i}`}</span></div>)}</div>
        <div className="grid grid-cols-4 gap-2 mt-3 text-center">
          {[[streak, t('mob.weeks_streak')], [byPhase('warmup'), t('mob.phase.warmup')], [byPhase('cooldown'), t('mob.phase.cooldown')], [byPhase('mobility'), t('mob.phase.mobility')]].map(([v, l]) => (
            <div key={String(l)} className="rounded-2xl bg-graphite py-2"><div className="font-display text-xl font-bold">{v}</div><div className="text-[9.5px] text-mute uppercase leading-tight">{l}</div></div>))}
        </div>
      </Card>
      {list.length ? <div className="divide-y divide-line">{list.slice(0, 50).map(a => (
        <div key={a.id} className="py-2.5 flex justify-between gap-3">
          <div><div className="text-[14px] font-medium">{a.name}</div><div className="text-[11.5px] text-mute">{new Date(a.startedAt).toLocaleString(locale === 'nl' ? 'nl-NL' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{a.mobility ? ` · ${t('mob.n_done', { n: a.mobility.done })}` : ''}</div></div>
          <div className="text-[13px] tabular-nums text-white/75">{Math.round(a.durationSec / 60)} {t('common.min')}</div>
        </div>))}</div> : <p className="text-[13px] text-mute">{t('mob.no_history')}</p>}
    </div>
  );
}

