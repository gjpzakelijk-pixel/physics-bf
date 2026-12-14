'use client';
// Lightweight SVG charts with touch scrubbing (index callback keeps map and charts in sync).
import { useRef } from 'react';
import { cx } from '@/ui/primitives';

export function LineChart({ xs, ys, color = '#8ED1FC', height = 110, index, onIndex, fmt, label, invert, bands, fill = true }: {
  xs: number[]; ys: (number | undefined)[]; color?: string; height?: number; index?: number | null; onIndex?: (i: number | null) => void;
  fmt?: (v: number) => string; label?: string; invert?: boolean; bands?: { from: number; to: number; color: string }[]; fill?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const W = 320, H = height;
  const valid = ys.map((y, i) => ({ y, i })).filter(p => p.y != null && isFinite(p.y)) as { y: number; i: number }[];
  if (valid.length < 2) return null;
  const x0 = xs[0], x1 = xs[xs.length - 1] || 1;
  let lo = Math.min(...valid.map(p => p.y)), hi = Math.max(...valid.map(p => p.y));
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const X = (x: number) => ((x - x0) / (x1 - x0 || 1)) * W;
  const Y = (y: number) => { const k = (y - lo) / (hi - lo); return 8 + (invert ? k : 1 - k) * (H - 20); };
  const d = valid.map((p, k) => `${k ? 'L' : 'M'}${X(xs[p.i]).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect(); const x = x0 + ((clientX - r.left) / r.width) * (x1 - x0);
    let bi = 0, bd = Infinity; xs.forEach((v, i) => { const dd = Math.abs(v - x); if (dd < bd) { bd = dd; bi = i; } }); onIndex?.(bi);
  };
  const cur = index != null && ys[index] != null ? { x: X(xs[index]), y: Y(ys[index]!), v: ys[index]! } : null;
  return (
    <div className="relative">
      {label && <div className="text-[11px] uppercase tracking-wider text-mute mb-1 flex justify-between"><span>{label}</span>{cur && fmt && <span className="text-white font-semibold">{fmt(cur.v)}</span>}</div>}
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" style={{ height: H }}
        onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }} onPointerMove={e => e.buttons && pick(e.clientX)} onPointerLeave={() => {}}>
        {bands?.map((b, i) => <rect key={i} x={0} width={W} y={Math.min(Y(b.from), Y(b.to))} height={Math.abs(Y(b.to) - Y(b.from))} fill={b.color} opacity={0.12} />)}
        {fill && <path d={`${d} L${X(xs[valid[valid.length - 1].i])},${H} L${X(xs[valid[0].i])},${H} Z`} fill={color} opacity={0.12} />}
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {cur && <><line x1={cur.x} x2={cur.x} y1={0} y2={H} stroke="#fff" strokeOpacity={0.5} /><circle cx={cur.x} cy={cur.y} r={4} fill="#fff" /></>}
      </svg>
      {fmt && <div className="flex justify-between text-[10px] text-mute -mt-1"><span>{fmt(invert ? hi : lo)}</span><span>{fmt(invert ? lo : hi)}</span></div>}
    </div>
  );
}

export function Bars({ values, labels, color = '#8ED1FC', height = 90, fmt, highlightLast }: { values: number[]; labels: string[]; color?: string; height?: number; fmt?: (v: number) => string; highlightLast?: boolean }) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {values.map((v, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={fmt ? fmt(v) : String(v)}>
            {v > 0 && <div className="text-[9px] text-mute mb-0.5">{fmt ? fmt(v) : Math.round(v)}</div>}
            <div className={cx('w-full rounded-t-md')} style={{ height: `${(v / max) * (height - 14)}px`, background: color, opacity: highlightLast && i === values.length - 1 ? 1 : 0.65 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1 mt-1">{labels.map((l, i) => <div key={i} className="flex-1 text-center text-[9px] text-mute whitespace-nowrap overflow-visible">{l}</div>)}</div>
    </div>
  );
}

export function ZoneBars({ sec, bounds, t }: { sec: number[]; bounds: number[]; t: (k: string, p?: any) => string }) {
  const total = sec.slice(1).reduce((a, b) => a + b, 0) || 1;
  const colors = ['#2b6cb0', '#38b2ac', '#8ED1FC', '#f6c445', '#f56565'];
  return (
    <div className="space-y-1.5">
      {[5, 4, 3, 2, 1].map(z => (
        <div key={z} className="flex items-center gap-2 text-[12px]">
          <span className="w-16 text-white/75">Z{z} <span className="text-mute text-[10px]">{bounds[z - 1]}+</span></span>
          <div className="flex-1 h-3 rounded-full bg-white/5 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(sec[z] / total) * 100}%`, background: colors[z - 1] }} /></div>
          <span className="w-12 text-right tabular-nums text-white/80">{Math.round(sec[z] / 60)} {t('common.min')}</span>
        </div>
      ))}
    </div>
  );
}
