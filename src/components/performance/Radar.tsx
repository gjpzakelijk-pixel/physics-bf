'use client';
// Accessible SVG radar chart for the 10 athletic axes. Axes without data are drawn as a dashed spoke with "–".
import type { AxisScore } from '@/lib/engine/performance/tests';
import type { T } from '@/lib/i18n';

export function Radar({ scores, t, size = 300 }: { scores: AxisScore[]; t: T; size?: number }) {
  const c = size / 2, R = size / 2 - 46, n = scores.length;
  const pt = (i: number, r: number) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const; };
  const poly = scores.map((s, i) => pt(i, ((s.score ?? 0) / 100) * R).join(',')).join(' ');
  const hasAny = scores.some(s => s.score != null);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[340px] mx-auto" role="img"
      aria-label={scores.map(s => `${t(`axis.${s.axis}`)}: ${s.score ?? '–'}`).join(', ')}>
      {[0.25, 0.5, 0.75, 1].map(k => (
        <polygon key={k} points={scores.map((_, i) => pt(i, R * k).join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth={1} />
      ))}
      {scores.map((s, i) => { const [x, y] = pt(i, R); return <line key={s.axis} x1={c} y1={c} x2={x} y2={y} stroke="rgba(255,255,255,0.12)" strokeDasharray={s.score == null ? '3 4' : undefined} />; })}
      {hasAny && <polygon points={poly} fill="rgba(142,209,252,0.22)" stroke="#8ED1FC" strokeWidth={2} strokeLinejoin="round" />}
      {scores.map((s, i) => s.score != null && (() => { const [x, y] = pt(i, (s.score / 100) * R); return <circle key={s.axis} cx={x} cy={y} r={3.5} fill="#8ED1FC" />; })())}
      {scores.map((s, i) => {
        const [x, y] = pt(i, R + 26);
        return (
          <g key={s.axis}>
            <text x={x} y={y - 4} textAnchor="middle" fontSize="10.5" fill="rgba(255,255,255,0.7)" fontWeight={600}>{t(`axis.${s.axis}`)}</text>
            <text x={x} y={y + 10} textAnchor="middle" fontSize="12" fill={s.score == null ? 'rgba(255,255,255,0.35)' : '#8ED1FC'} fontWeight={700}>{s.score ?? '–'}</text>
          </g>
        );
      })}
    </svg>
  );
}
