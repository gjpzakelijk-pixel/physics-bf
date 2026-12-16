'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BODY_PARTS, CATS, MOB_EQUIP, FULL_LIBRARY, allowed, blockedReason, filterMob, profileEquipment, type BodyPart, type MobCat, type MobEquip, type MobExercise, type MobSort } from '@/lib/engine/mobility';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle, Heart, Pause, Play, Plus, Search } from '@/ui/icons';
import { Button, Chip, Eyebrow, Sheet, cx, inputCls } from '@/ui/primitives';
import { DemoSVG } from '../exercise/ExerciseDemo';
import { POSES } from '../exercise/poses';
import { useMobility } from './mobStore';

const phaseToK = (p: number, walk: boolean) => walk ? (1 - Math.cos(2 * Math.PI * p)) / 2
  : p < 0.12 ? 0 : p < 0.45 ? 0.5 - Math.cos(Math.PI * ((p - 0.12) / 0.33)) / 2 : p < 0.6 ? 1 : p < 0.95 ? 1 - (0.5 - Math.cos(Math.PI * ((p - 0.6) / 0.35)) / 2) : 0;

/** Animated demonstration of a mobility exercise (same renderer as the strength exercises; no implements drawn). */
export function MobDemo(props: { ex: MobExercise; className?: string; playing?: boolean; speed?: number }) {
  const { t } = useApp();
  if (!POSES[props.ex.pose]) return <div className={cx('rounded-[22px] border border-line bg-[#0e1820] grid place-items-center p-5 text-center text-[13px] text-white/60', props.className)}>{t('mob.no_anim')}</div>;
  return <MobDemoInner {...props} />;
}
function MobDemoInner({ ex, className, playing = true, speed = 1 }: { ex: MobExercise; className?: string; playing?: boolean; speed?: number }) {
  const def = useMemo(() => ({ ...POSES[ex.pose], prop: 'none' as const }), [ex.pose]);
  const [k, setK] = useState(0);
  const ph = useRef(0), last = useRef<number | null>(null);
  const holds = ex.cats.includes('static') && !!ex.sec;
  useEffect(() => {
    if (!playing) { last.current = null; return; }
    let raf = 0;
    const tick = (ts: number) => {
      if (last.current != null) ph.current = (ph.current + ((ts - last.current) / (holds ? 4200 : 2600)) * speed) % 1;
      last.current = ts; setK(phaseToK(ph.current, def.loop === 'walk')); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, def, holds, speed]);
  return (
    <div className={cx('relative rounded-[22px] overflow-hidden bg-[radial-gradient(120%_90%_at_50%_10%,#0e1820_0%,#0d0d0d_55%)] border border-line', className)}>
      <DemoSVG def={def} k={k} className="w-full h-full" label={`${ex.name.en} demonstration`} />
    </div>
  );
}

export const doseText = (t: (k: string, p?: Record<string, string | number>) => string, d: { sec?: number; reps?: number; sets: number }, sides: boolean) =>
  `${d.sets > 1 ? `${d.sets} × ` : ''}${d.sec ? `${d.sec} s` : t('mob.reps_n', { n: d.reps ?? 10 })}${sides ? ` ${t('mob.per_side')}` : ''}`;

export function MobDetail({ id, onClose, onAdd }: { id: string | null; onClose: () => void; onAdd?: (ex: MobExercise) => void }) {
  const { t, locale, state } = useApp();
  const { ex, mob, toggleFav } = useMobility();
  const e = id ? ex(id) : undefined;
  const [playing, setPlaying] = useState(true);
  const p = state.profile;
  const blocked = e && p ? blockedReason(e, p.restrictions, profileEquipment(p)) : null;
  return (
    <Sheet open={!!e} onClose={onClose} title={e?.name[locale]} full>
      {e && <div className="space-y-5 pb-4">
        <div className="relative">
          <MobDemo ex={e} className="h-64" playing={playing} />
          <button onClick={() => setPlaying(v => !v)} aria-label={playing ? t('ex.pause') : t('ex.play')} className="absolute left-3 bottom-3 size-9 grid place-items-center rounded-full bg-white text-ink">{playing ? <Pause size={16} /> : <Play size={16} />}</button>
          <button onClick={() => toggleFav(e.id)} aria-label={t('mob.fav')} className={cx('absolute right-3 bottom-3 h-9 px-3 rounded-full border text-[12px] font-semibold flex items-center gap-1.5', mob.favorites.includes(e.id) ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line')}>
            <Heart size={14} fill={mob.favorites.includes(e.id) ? 'currentColor' : 'none'} />{mob.favorites.includes(e.id) ? t('mob.faved') : t('mob.fav')}</button>
        </div>
        {blocked && <p className="text-[12.5px] text-amber-200 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{t(`mob.blocked_${blocked}`)}</p>}
        <div className="flex flex-wrap gap-1.5">
          <Tag>{t(`mob.when.${e.when}`)}</Tag><Tag>{t('mob.diff_n', { n: e.difficulty })}</Tag>
          {e.cats.map(c => <Tag key={c}>{t(`mob.cat.${c}`)}</Tag>)}
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Box v={e.sec ? `${e.sec} s` : `${e.reps}×`} l={e.sec ? t('mob.hold') : t('mob.reps')} />
          <Box v={String(e.sets)} l={t('mob.sets')} />
          <Box v={e.sides ? t('mob.lr') : '—'} l={t('mob.sides')} />
        </div>
        <Section title={t('mob.purpose')}><p className="text-[14px] text-white/85">{e.purpose[locale]}</p></Section>
        <Section title={t('mob.steps')}><ol className="space-y-2">{e.steps[locale].map((s, i) => <li key={i} className="flex gap-3 text-[14px] text-white/85"><span className="font-display text-lime font-bold">{i + 1}</span>{s}</li>)}</ol></Section>
        <Section title={t('mob.muscles')}><p className="text-[13.5px] text-white/80">{e.muscles.map(m => t(`mm.${m}`)).join(', ')} · {e.parts.map(x => t(`bp.${x}`)).join(', ')}</p></Section>
        <Section title={t('mob.equipment')}><p className="text-[13.5px] text-white/80">{e.equipment.map(q => t(`meq.${q}`)).join(', ')}</p></Section>
        <Section title={t('mob.mistakes')}><ul className="space-y-1.5">{e.mistakes[locale].map((m, i) => <li key={i} className="text-[13.5px] text-white/80">✕ {m}</li>)}</ul></Section>
        <Section title={t('mob.safety')}><ul className="space-y-1.5">{e.safety.map(s => <li key={s} className="text-[13.5px] text-white/80">• {t(`sf.${s}`)}</li>)}{e.safetyExtra && <li className="text-[13.5px] text-white/80">• {e.safetyExtra[locale]}</li>}</ul></Section>
        {e.custom && <p className="text-[11.5px] text-mute">{t('mob.custom_note')}</p>}
        {onAdd && <Button className="w-full" onClick={() => { onAdd(e); onClose(); }}><Plus size={16} />{t('mob.add_to_routine')}</Button>}
      </div>}
    </Sheet>
  );
}
const Tag = ({ children }: { children: ReactNode }) => <span className="px-2.5 py-1 rounded-full bg-graphite border border-line text-[11.5px] text-white/80">{children}</span>;
const Box = ({ v, l }: { v: string; l: string }) => <div className="rounded-2xl bg-graphite py-2.5"><div className="font-display text-xl font-bold">{v}</div><div className="text-[10px] text-mute uppercase">{l}</div></div>;
const Section = ({ title, children }: { title: string; children: ReactNode }) => <div><Eyebrow className="mb-2">{title}</Eyebrow>{children}</div>;

/** Searchable, filterable list of the whole library (+ the user's own exercises). */
export function MobLibrary({ onPick, pickLabel, initialWhen }: { onPick: (e: MobExercise) => void; pickLabel?: string; initialWhen?: 'pre' | 'post' }) {
  const { t, locale, state } = useApp();
  const { mob, toggleFav } = useMobility();
  const [q, setQ] = useState('');
  const [parts, setParts] = useState<BodyPart[]>([]);
  const [cats, setCats] = useState<MobCat[]>([]);
  const [diff, setDiff] = useState<number[]>([]);
  const [goal, setGoal] = useState<string[]>([]);
  const [eq, setEq] = useState<'mine' | 'none' | 'all'>('mine');
  const [maxSec, setMaxSec] = useState(0);
  const [when, setWhen] = useState<'pre' | 'post' | undefined>(initialWhen);
  const [onlyFav, setOnlyFav] = useState(false);
  const [sort, setSort] = useState<MobSort>('relevance');
  const [more, setMore] = useState(false);
  const p = state.profile;
  const myEq = p ? profileEquipment(p) : (['none', 'mat', 'wall'] as MobEquip[]);
  const pool = useMemo(() => [...FULL_LIBRARY, ...mob.custom], [mob.custom]);
  const list = useMemo(() => filterMob(pool, { q, parts, cats, difficulty: diff, goals: goal, equipment: eq === 'all' ? undefined : eq === 'none' ? ['none', 'mat', 'wall'] : myEq, maxSec: maxSec || undefined, when, favorites: mob.favorites, onlyFav, locale }, sort),
    [pool, q, parts, cats, diff, goal, eq, maxSec, when, onlyFav, sort, mob.favorites, locale]);
  const tog = <T,>(arr: T[], v: T, set: (x: T[]) => void) => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const activeN = diff.length + goal.length + (maxSec ? 1 : 0) + (when ? 1 : 0) + (eq !== 'mine' ? 1 : 0) + (onlyFav ? 1 : 0);
  return (
    <div className="space-y-3">
      <div className="relative"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('mob.search')} className={cx(inputCls, 'pl-10')} /></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
        {BODY_PARTS.map(x => <Chip key={x} active={parts.includes(x)} onClick={() => tog(parts, x, setParts)} className="shrink-0 h-9 text-[12.5px]">{t(`bp.${x}`)}</Chip>)}
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
        {CATS.map(x => <Chip key={x} active={cats.includes(x)} onClick={() => tog(cats, x, setCats)} className="shrink-0 h-9 text-[12.5px]">{t(`mob.cat.${x}`)}</Chip>)}
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => setMore(v => !v)} className="h-9 px-3 rounded-full border border-line text-[12.5px] text-white/80">{t('mob.more_filters')}{activeN ? ` (${activeN})` : ''}</button>
        <select value={sort} onChange={e => setSort(e.target.value as MobSort)} className="h-9 rounded-full bg-graphite border border-line px-3 text-[12.5px] ml-auto" aria-label={t('mob.sort')}>
          {(['relevance', 'name', 'difficulty', 'duration'] as MobSort[]).map(s => <option key={s} value={s}>{t(`mob.sort.${s}`)}</option>)}
        </select>
      </div>
      {more && <div className="rounded-2xl bg-graphite/60 border border-line p-3 space-y-3">
        <Row l={t('mob.difficulty')}>{[1, 2, 3].map(d => <Chip key={d} active={diff.includes(d)} onClick={() => tog(diff, d, setDiff)} className="h-8 text-[12px]">{t(`mob.diff.${d}`)}</Chip>)}</Row>
        <Row l={t('mob.goal')}>{['warm', 'activate', 'mobility', 'flexibility', 'recovery', 'balance', 'breathing', 'power'].map(g => <Chip key={g} active={goal.includes(g)} onClick={() => tog(goal, g, setGoal)} className="h-8 text-[12px]">{t(`mob.goal.${g}`)}</Chip>)}</Row>
        <Row l={t('mob.equipment')}>{(['mine', 'none', 'all'] as const).map(x => <Chip key={x} active={eq === x} onClick={() => setEq(x)} className="h-8 text-[12px]">{t(`mob.eqf.${x}`)}</Chip>)}</Row>
        <Row l={t('mob.duration')}>{[0, 30, 60, 120].map(x => <Chip key={x} active={maxSec === x} onClick={() => setMaxSec(x)} className="h-8 text-[12px]">{x ? `≤ ${x < 60 ? `${x} s` : `${x / 60} min`}` : t('lib.all')}</Chip>)}</Row>
        <Row l={t('mob.type')}>{([undefined, 'pre', 'post'] as const).map(x => <Chip key={String(x)} active={when === x} onClick={() => setWhen(x)} className="h-8 text-[12px]">{x ? t(`mob.when.${x}`) : t('lib.all')}</Chip>)}
          <Chip active={onlyFav} onClick={() => setOnlyFav(v => !v)} className="h-8 text-[12px]">♥ {t('mob.favs')}</Chip></Row>
        <button className="text-[12px] text-white/60" onClick={() => { setParts([]); setCats([]); setDiff([]); setGoal([]); setEq('mine'); setMaxSec(0); setWhen(initialWhen); setOnlyFav(false); }}>{t('mob.reset_filters')}</button>
      </div>}
      <div className="text-[12px] text-mute">{t('mob.n_found', { n: list.length })}</div>
      <div className="divide-y divide-line">
        {list.map(e => {
          const ok = p ? allowed(e, p.restrictions, MOB_EQUIP) : true;
          return (
            <div key={e.id} className="py-2.5 flex items-center gap-3">
              <button onClick={() => onPick(e)} className="flex-1 text-left flex items-center gap-3 min-w-0">
                <MobThumb ex={e} />
                <span className="min-w-0">
                  <span className={cx('block text-[14.5px] font-medium truncate', !ok && 'text-white/45')}>{e.name[locale]}</span>
                  <span className="block text-[11.5px] text-mute truncate">{e.parts.slice(0, 3).map(x => t(`bp.${x}`)).join(', ')} · {doseText(t, e, e.sides)}{!ok ? ` · ${t('mob.not_for_you')}` : ''}</span>
                </span>
              </button>
              <button onClick={() => toggleFav(e.id)} aria-label={t('mob.fav')} className="size-8 grid place-items-center text-white/60"><Heart size={16} fill={mob.favorites.includes(e.id) ? '#8ED1FC' : 'none'} className={mob.favorites.includes(e.id) ? 'text-lime' : ''} /></button>
              {pickLabel && <button onClick={() => onPick(e)} className="h-8 px-3 rounded-full bg-lime text-ink text-[12px] font-semibold">{pickLabel}</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
const Row = ({ l, children }: { l: string; children: ReactNode }) => <div><div className="text-[11px] text-mute uppercase tracking-wide mb-1.5">{l}</div><div className="flex flex-wrap gap-1.5">{children}</div></div>;

/** Static mini thumbnail (end position of the animation). */
export function MobThumb({ ex }: { ex: MobExercise }) {
  if (!POSES[ex.pose]) return <div className="size-12 shrink-0 rounded-xl bg-[#0e1820] border border-line grid place-items-center text-[10px] text-mute">—</div>;
  return <MobThumbInner ex={ex} />;
}
function MobThumbInner({ ex }: { ex: MobExercise }) {
  const def = useMemo(() => ({ ...POSES[ex.pose], prop: 'none' as const }), [ex.pose]);
  return <div className="size-12 shrink-0 rounded-xl bg-[#0e1820] border border-line overflow-hidden"><DemoSVG def={def} k={0.85} className="w-full h-full" /></div>;
}

