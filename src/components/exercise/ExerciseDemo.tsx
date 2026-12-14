'use client';
// Animated SVG demonstration: a parametric athlete moving between start and end positions.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { Pause, Play, RotateCcw, Info } from '@/ui/icons';
import { cx } from '@/ui/primitives';
import { POSES, type Joints, type PoseDef } from './poses';

type P = { x: number; y: number };
const L = { t: 54, head: 10, th: 44, sh: 43, ua: 29, fa: 27, ft: 13 };
const rad = (d: number) => (d * Math.PI) / 180;
const dir = (a: number, len: number): P => ({ x: Math.sin(rad(a)) * len, y: Math.cos(rad(a)) * len });
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface Frame { H: P; S: P; head: P; K: P; A: P; T: P; K2: P; A2: P; T2: P; E: P; W: P; E2: P; W2: P; Hr?: P; Hl?: P; Sr?: P; Sl?: P }

function kin(j: Joints, view: PoseDef['view']): Frame {
  const H = { x: 0, y: 0 };
  if (view === 'front') {
    // Front view: th/sh = leg angles (positive = outward), ua/fa = arm angles (positive = outward); left side mirrors (th2/sh2/ua2/fa2).
    const mir = (p: P): P => ({ x: -p.x, y: p.y });
    const S = { x: 0, y: -L.t }, Sr = { x: 14, y: -L.t + 4 }, Sl = { x: -14, y: -L.t + 4 }, Hr = { x: 8, y: 0 }, Hl = { x: -8, y: 0 };
    const K = add(Hr, dir(j.th + 4, L.th)), A = add(K, dir(j.sh, L.sh));
    const K2 = add(Hl, mir(dir((j.th2 ?? j.th) + 4, L.th))), A2 = add(K2, mir(dir(j.sh2 ?? j.sh, L.sh)));
    const E = add(Sr, dir(j.ua, L.ua)), W = add(E, dir(j.fa, L.fa));
    const E2 = add(Sl, mir(dir(j.ua2 ?? j.ua, L.ua))), W2 = add(E2, mir(dir(j.fa2 ?? j.fa, L.fa)));
    return { H, S, head: { x: 0, y: -L.t - 15 }, K, A, T: add(A, { x: 6, y: 0 }), K2, A2, T2: add(A2, { x: -6, y: 0 }), E, W, E2, W2, Hr, Hl, Sr, Sl };
  }
  const S = add(H, dir(j.t, L.t)), head = add(H, dir(j.t, L.t + 15));
  const K = add(H, dir(j.th, L.th)), A = add(K, dir(j.sh, L.sh)), T = add(A, dir(j.ft ?? 90, L.ft));
  const K2 = add(H, dir(j.th2 ?? j.th, L.th)), A2 = add(K2, dir(j.sh2 ?? j.sh, L.sh)), T2 = add(A2, dir(j.ft2 ?? j.ft ?? 90, L.ft));
  const E = add(S, dir(j.ua, L.ua)), W = add(E, dir(j.fa, L.fa));
  const E2 = add(S, dir(j.ua2 ?? j.ua, L.ua)), W2 = add(E2, dir(j.fa2 ?? j.fa, L.fa));
  return { H, S, head, K, A, T, K2, A2, T2, E, W, E2, W2 };
}

function interp(a: Joints, b: Joints, k: number): Joints {
  const o: any = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const av = (a as any)[key] ?? (key === 'th2' ? a.th : key === 'sh2' ? a.sh : key === 'ua2' ? a.ua : key === 'fa2' ? a.fa : key === 'ft2' ? (a.ft ?? 90) : key === 'lift' || key === 'dx' ? 0 : 90);
    const bv = (b as any)[key] ?? (key === 'th2' ? b.th : key === 'sh2' ? b.sh : key === 'ua2' ? b.ua : key === 'fa2' ? b.fa : key === 'ft2' ? (b.ft ?? 90) : key === 'lift' || key === 'dx' ? 0 : 90);
    o[key] = lerp(av, bv, k);
  }
  return o;
}

/** Keep hands on the floor for push-up/plank by solving the torso angle (legs stay in line with the body). */
function solveGround(j: Joints): Joints {
  let lo = 60, hi = 140;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    const f = kin({ ...j, t: mid, th: mid - 180, sh: mid - 180, th2: mid - 180, sh2: mid - 180 }, 'side');
    const anchor = f.A; const handY = Math.max(f.W.y, f.E.y) - anchor.y;
    if (handY > 0) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  return { ...j, t, th: t - 180, sh: t - 180, th2: t - 180, sh2: t - 180 };
}

function anchorPoint(f: Frame, def: PoseDef): P {
  switch (def.anchor) { case 'foot': return f.A; case 'toe': return f.T; case 'hand': return f.W; case 'shoulder': return f.S; default: return f.H; }
}

function frameAt(def: PoseDef, k: number): Frame {
  let j = interp(def.a, def.b, k);
  if (def.groundFoot) j = solveGround(j);
  const f = kin(j, def.view);
  const ap = def.anchor === 'ground'
    ? { x: f.H.x, y: Math.max(f.A.y, f.A2.y, f.T.y, f.T2.y, f.K.y, f.K2.y, f.W.y, f.W2.y) }
    : anchorPoint(f, def);
  const lift = (j.lift ?? 0) + (def.arc ? Math.sin(Math.PI * k) * def.arc : 0);
  const dx = j.dx ?? 0;
  const out: any = {};
  for (const [key, p] of Object.entries(f)) out[key] = { x: (p as P).x - ap.x + dx, y: (p as P).y - ap.y - lift };
  return out as Frame;
}

const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;
function phaseToK(p: number, loop?: PoseDef['loop']) {
  if (loop === 'walk') return (1 - Math.cos(2 * Math.PI * p)) / 2;
  if (p < 0.12) return 0; if (p < 0.45) return ease((p - 0.12) / 0.33); if (p < 0.6) return 1; if (p < 0.95) return 1 - ease((p - 0.6) / 0.35); return 0;
}

/** Hold what the exercise actually uses: a pose's implement follows the exercise's equipment. */
function withProp(def: PoseDef, ex: Exercise): PoseDef {
  if (!def.prop || def.prop === 'none') return def;
  const prop = ex.equipment.includes('barbell') ? 'bar' : ex.equipment.includes('dumbbells') ? 'dumbbell' : ex.equipment.includes('kettlebells') ? 'kettlebell' : 'none';
  return { ...def, prop };
}

function useLayout(def: PoseDef) {
  return useMemo(() => {
    const pts: P[] = [];
    for (const kk of [0, 0.25, 0.5, 0.75, 1]) { const f = frameAt(def, kk); pts.push(...(Object.values(f) as P[])); }
    const minX = Math.min(...pts.map(p => p.x)) - 22, maxX = Math.max(...pts.map(p => p.x)) + 22;
    const minY = Math.min(...pts.map(p => p.y)) - 20, maxY = Math.max(...pts.map(p => p.y)) + 14;
    const w = maxX - minX, h = maxY - minY;
    const size = Math.max(w, h, 150);
    return { x: minX - (size - w) / 2, y: minY - (size - h) / 2 - 6, size };
  }, [def]);
}

/** Pure renderer for one animation frame (k: 0 = start position, 1 = end position). */
export function DemoSVG({ def, k, className, label }: { def: PoseDef; k: number; className?: string; label?: string }) {
  // (prop is resolved by the caller from the exercise's equipment)
  const layout = useLayout(def);
  const f = frameAt(def, k);
  const fA = useMemo(() => frameAt(def, 0), [def]);
  const fB = useMemo(() => frameAt(def, 1), [def]);
  const hl = (l: 'arms' | 'legs' | 'torso') => def.hl.includes(l);
  const near = '#EDEDED', far = '#4A4A4A', lime = '#8ED1FC';
  const seg = (a: P, b: P, color: string, w: number, key: string) => <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={w} strokeLinecap="round" />;
  const floorY = def.anchor === 'hand' ? null : def.anchor === 'ground' ? 5 : Math.max(f.A.y, f.A2.y, fA.A.y, fA.A2.y, fB.A.y, fB.A2.y, f.T.y) + 5;
  const prop = () => {
    const w = f.W, w2 = f.W2;
    if (def.prop === 'bar') {
      if (def.view === 'front') return <line x1={f.W2.x - 10} y1={f.W2.y} x2={f.W.x + 10} y2={f.W.y} stroke="#9a9a9a" strokeWidth={3} />;
      return <g><line x1={w.x - 5} y1={w.y} x2={w.x + 5} y2={w.y} stroke="#9a9a9a" strokeWidth={3} /><circle cx={w.x} cy={w.y} r={13} fill="none" stroke="#6d6d6d" strokeWidth={5} /><circle cx={w.x} cy={w.y} r={3} fill="#9a9a9a" /></g>;
    }
    if (def.prop === 'dumbbell') {
      const db = (p: P, key: string) => <g key={key}><rect x={p.x - 9} y={p.y - 3} width={18} height={6} rx={2} fill="#7d7d7d" /><rect x={p.x - 11} y={p.y - 6} width={5} height={12} rx={2} fill="#9a9a9a" /><rect x={p.x + 6} y={p.y - 6} width={5} height={12} rx={2} fill="#9a9a9a" /></g>;
      return <g>{db(w, 'a')}{def.view === 'front' && db(w2, 'b')}</g>;
    }
    if (def.prop === 'kettlebell') return <circle cx={w.x} cy={w.y + 10} r={8} fill="#7d7d7d" />;
    return null;
  };

  const scene = () => {
    switch (def.scene) {
      case 'bench': { const y = Math.max(fA.H.y, fA.S.y) + 9; const x1 = Math.min(fA.H.x, fA.S.x) - 16, x2 = Math.max(fA.H.x, fA.S.x) + 14;
        return <g><rect x={x1} y={y} width={x2 - x1} height={8} rx={4} fill="#262626" /><rect x={x1 + 10} y={y + 8} width={5} height={(floorY ?? y + 30) - y - 8} fill="#202020" /><rect x={x2 - 15} y={y + 8} width={5} height={(floorY ?? y + 30) - y - 8} fill="#202020" /></g>; }
      case 'seat': { const y = fA.H.y + 8; return <g><rect x={fA.H.x - 20} y={y} width={40} height={8} rx={4} fill="#262626" /><rect x={fA.H.x - 3} y={y + 8} width={6} height={(floorY ?? y + 40) - y - 8} fill="#202020" /></g>; }
      case 'pullbar': return <g><line x1={-60} y1={0} x2={60} y2={0} stroke="#8a8a8a" strokeWidth={4} strokeLinecap="round" /></g>;
      case 'dipbars': return <g><line x1={-30} y1={2} x2={30} y2={2} stroke="#8a8a8a" strokeWidth={4} strokeLinecap="round" /><line x1={22} y1={2} x2={22} y2={120} stroke="#303030" strokeWidth={4} /></g>;
      case 'mat': return floorY != null ? <rect x={layout.x + 10} y={floorY - 2} width={layout.size - 20} height={4} rx={2} fill="#0b1f2b" /> : null;
      case 'step': return <rect x={-40} y={0} width={44} height={10} rx={2} fill="#262626" />;
      case 'box': return <rect x={-14} y={5} width={36} height={Math.max(8, (floorY ?? 40) - 5)} rx={3} fill="#262626" />;
      case 'wall': { const x = Math.max(fA.W.x, fA.W2.x) + 4; return <rect x={x} y={(floorY ?? 0) - 150} width={6} height={150} fill="#262626" />; }
      case 'wallhand': { const x = Math.min(fA.W.x, fA.E.x) - 6; return <rect x={x - 6} y={(floorY ?? 0) - 150} width={6} height={150} fill="#262626" />; }
      case 'heelstep': { const y = Math.max(fA.A.y, fA.T.y) + 3; return <rect x={fA.A.x - 18} y={y} width={36} height={Math.max(6, (floorY ?? y + 20) - y)} rx={3} fill="#262626" />; }
      case 'wallback': { const x = Math.min(fA.H.x, fA.S.x) - 13; return <rect x={x - 6} y={(floorY ?? 0) - 150} width={6} height={150} fill="#262626" />; }
      default: return null;
    }
  };

  const roller = () => {
    if (!def.roller) return null;
    const r = def.roller.r ?? 10, mid = (a: P, b: P, k = 0.5): P => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const at = def.roller.at, src = at === 'thigh' ? mid(fA.H, fA.K) : at === 'shin' ? mid(fA.K, fA.A) : at === 'back' ? mid(fA.H, fA.S, 0.62) : (fA as any)[at] as P;
    // the roller fills the gap between the floor and the body point resting on it
    const fy = floorY ?? src.y + 2 * r, rr = Math.max(5, Math.min(16, (fy - src.y - 4) / 2)) || r;
    return <circle cx={src.x} cy={fy - rr} r={rr} fill="#1f3a4d" stroke="#8ED1FC" strokeOpacity={0.45} strokeWidth={1.5} />;
  };
  const legsNear = hl('legs') ? lime : near, armsNear = hl('arms') ? lime : near, torso = hl('torso') ? lime : near;
  const farLeg = hl('legs') ? 'rgba(142,209,252,.35)' : far, farArm = hl('arms') ? 'rgba(142,209,252,.35)' : far;

  return (
    <svg viewBox={`${layout.x} ${layout.y} ${layout.size} ${layout.size}`} className={className} role="img" aria-label={label}>
        {floorY != null && <line x1={layout.x} y1={floorY} x2={layout.x + layout.size} y2={floorY} stroke="#262626" strokeWidth={1.5} />}
        {scene()}
        {roller()}
        {def.view === 'side' ? <>
          {seg(f.S, f.E2, farArm, 7, 'ua2')}{seg(f.E2, f.W2, farArm, 6, 'fa2')}
          {seg(f.H, f.K2, farLeg, 10, 'th2')}{seg(f.K2, f.A2, farLeg, 8, 'sh2')}{seg(f.A2, f.T2, farLeg, 5, 'ft2')}
          {seg(f.H, f.S, torso, 15, 'torso')}
          <circle cx={f.head.x} cy={f.head.y} r={L.head} fill={near} />
          {seg(f.H, f.K, legsNear, 11, 'th')}{seg(f.K, f.A, legsNear, 9, 'sh')}{seg(f.A, f.T, legsNear, 6, 'ft')}
          {prop()}
          {seg(f.S, f.E, armsNear, 8, 'ua')}{seg(f.E, f.W, armsNear, 7, 'fa')}
        </> : <>
          {seg(f.Hl!, f.K2, legsNear, 10, 'l1')}{seg(f.K2, f.A2, legsNear, 8, 'l2')}{seg(f.Hr!, f.K, legsNear, 10, 'r1')}{seg(f.K, f.A, legsNear, 8, 'r2')}
          <rect x={f.H.x - 15} y={f.S.y} width={30} height={f.H.y - f.S.y + 6} rx={12} fill={torso} />
          <circle cx={f.head.x} cy={f.head.y} r={L.head} fill={near} />
          {seg(f.Sr!, f.E, armsNear, 8, 'a1')}{seg(f.E, f.W, armsNear, 7, 'a2')}{seg(f.Sl!, f.E2, armsNear, 8, 'a3')}{seg(f.E2, f.W2, armsNear, 7, 'a4')}
          {prop()}
        </>}
      </svg>
  );
}

export function ExerciseDemo(props: { exercise: Exercise; compact?: boolean; className?: string }) {
  if (props.exercise.demo.pose === 'none') return <DemoPlaceholder {...props} />;
  return <AnimatedDemo {...props} />;
}

/** Shown when no verified animation exists yet: honest placeholder with start/end positions from the instructions. */
function DemoPlaceholder({ exercise, compact, className }: { exercise: Exercise; compact?: boolean; className?: string }) {
  const { t, locale } = useApp();
  const steps = exercise.instructions[locale];
  return (
    <div className={cx('relative rounded-[22px] overflow-hidden bg-[radial-gradient(120%_90%_at_50%_10%,#0e1820_0%,#0d0d0d_55%)] border border-line p-5', compact ? 'min-h-44' : 'min-h-64', className)}>
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 48 48" className="size-12 shrink-0" aria-hidden><circle cx="24" cy="24" r="22" fill="none" stroke="#8ED1FC" strokeOpacity=".35" strokeDasharray="4 4" /><circle cx="24" cy="15" r="4" fill="#8ED1FC" fillOpacity=".7" /><path d="M24 20v12M24 32l-6 9M24 32l6 9M24 23l-8 6M24 23l8 6" stroke="#8ED1FC" strokeOpacity=".7" strokeWidth="2.5" strokeLinecap="round" fill="none" /></svg>
        <div><div className="font-display uppercase font-bold text-lg leading-tight">{t('ex.no_anim')}</div><div className="text-[12px] text-white/60">{t('ex.no_anim_sub')}</div></div>
      </div>
      {!compact && steps.length > 0 && (
        <div className="grid grid-cols-2 gap-2 mt-4 text-[12.5px]">
          <div className="rounded-2xl bg-white/[0.04] p-3"><div className="text-[10.5px] uppercase tracking-wider text-lime mb-1">{t('ex.start_pos')}</div><p className="text-white/80">{steps[0]}</p></div>
          <div className="rounded-2xl bg-white/[0.04] p-3"><div className="text-[10.5px] uppercase tracking-wider text-lime mb-1">{t('ex.end_pos')}</div><p className="text-white/80">{steps[steps.length - 1]}</p></div>
        </div>
      )}
    </div>
  );
}

function AnimatedDemo({ exercise, compact, className }: { exercise: Exercise; compact?: boolean; className?: string }) {
  const { t } = useApp();
  const def = useMemo(() => withProp(POSES[exercise.demo.pose as Exclude<typeof exercise.demo.pose, 'none'>], exercise), [exercise]);
  const [playing, setPlaying] = useState(() => typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [k, setK] = useState(0);
  const phase = useRef(0), last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) { last.current = null; return; }
    let raf = 0;
    const tick = (ts: number) => {
      if (last.current != null) phase.current = (phase.current + (ts - last.current) / 2600) % 1;
      last.current = ts;
      setK(phaseToK(phase.current, def.loop));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, def.loop]);

  return (
    <div className={cx('relative rounded-[22px] overflow-hidden bg-[radial-gradient(120%_90%_at_50%_10%,#0e1820_0%,#0d0d0d_55%)] border border-line', className)}>
      <DemoSVG def={def} k={k} className={cx('w-full', compact ? 'h-44' : 'h-64')} label={`${exercise.name.en} demonstration`} />
      <div className="absolute left-3 right-3 bottom-3 flex items-center gap-2">
        <button onClick={() => setPlaying(p => !p)} aria-label={playing ? t('ex.pause') : t('ex.play')} className="size-9 grid place-items-center rounded-full bg-white text-ink">{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <button onClick={() => { phase.current = 0; setK(0); setPlaying(true); }} aria-label={t('ex.replay')} className="size-9 grid place-items-center rounded-full bg-graphite border border-line text-white/80"><RotateCcw size={15} /></button>
        {!compact && <div className="ml-auto flex gap-1.5">
          <button onClick={() => { setPlaying(false); phase.current = 0; setK(0); }} className={cx('h-8 px-3 rounded-full text-[12px] font-semibold border', k < 0.05 ? 'bg-white text-ink border-white' : 'border-line text-white/70')}>{t('ex.demo_start')}</button>
          <button onClick={() => { setPlaying(false); phase.current = 0.5; setK(1); }} className={cx('h-8 px-3 rounded-full text-[12px] font-semibold border', k > 0.95 ? 'bg-white text-ink border-white' : 'border-line text-white/70')}>{t('ex.demo_end')}</button>
        </div>}
      </div>
      {!exercise.demo.verified && <div className="absolute top-2.5 left-3 right-3 flex items-center gap-1.5 text-[10.5px] text-white/45"><Info size={12} /> {t('ex.unverified')}</div>}
    </div>
  );
}
