// PREVIEW-ONLY stand-in for recharts: tiny SVG renderer for the subset of props FORM AI uses.
import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
export function ResponsiveContainer({ height, children }: { width?: string | number; height: number; children: ReactElement }) {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(320);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  return <div ref={ref} style={{ width: '100%', height }}>{cloneElement(children, { width: w, height } as any)}</div>;
}
export const XAxis = (_: any) => null; export const YAxis = (_: any) => null; export const CartesianGrid = (_: any) => null; export const Tooltip = (_: any) => null;
export const Area = (_: any) => null; export const Bar = (_: any) => null; export const Line = (_: any) => null;
function parseDomain(v: any, min: number, max: number) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') { const m = v.match(/data(Min|Max)\s*([+-])\s*([\d.]+)/); if (m) { const base = m[1] === 'Min' ? min : max; return m[2] === '+' ? base + +m[3] : base - +m[3]; } }
  return undefined;
}
function Chart({ data, width = 320, height = 170, children, kind }: { data: any[]; width?: number; height?: number; children: ReactNode; kind: 'area' | 'bar' | 'line' }) {
  const kids = Children.toArray(children).filter(isValidElement) as ReactElement<any>[];
  const x = kids.find(k => k.type === XAxis), y = kids.find(k => k.type === YAxis), grid = kids.find(k => k.type === CartesianGrid);
  const series = kids.filter(k => k.type === Area || k.type === Bar || k.type === Line);
  const defs = kids.filter(k => k.type === 'defs');
  const L = 34, R = 6, T = 8, B = 22, iw = width - L - R, ih = height - T - B;
  const vals = series.flatMap(s => data.map(d => +d[s.props.dataKey] || 0));
  let min = Math.min(...vals, kind === 'bar' ? 0 : Infinity), max = Math.max(...vals);
  const dom = y?.props.domain; if (dom) { min = parseDomain(dom[0], min, max) ?? min; max = parseDomain(dom[1], min, max) ?? max; }
  if (max === min) max = min + 1;
  const n = data.length, xs = (i: number) => L + (kind === 'bar' ? (i + 0.5) * (iw / n) : n === 1 ? iw / 2 : (i * iw) / (n - 1));
  const ys = (v: number) => T + ih - ((v - min) / (max - min)) * ih;
  const smooth = (pts: [number, number][]) => pts.map((p, i) => (i ? `L${p[0]},${p[1]}` : `M${p[0]},${p[1]}`)).join('');
  const ticks = [min, (min + max) / 2, max];
  const xk = x?.props.dataKey; const step = Math.ceil(n / 6);
  return (
    <svg width={width} height={height} style={{ overflow: 'visible' }}>
      {defs}
      {grid && ticks.map((tk, i) => <line key={i} x1={L} x2={width - R} y1={ys(tk)} y2={ys(tk)} stroke="#1f1f1f" />)}
      {ticks.map((tk, i) => <text key={i} x={L - 6} y={ys(tk) + 4} textAnchor="end" fontSize={10} fill="#7a7a7a">{Math.round(tk)}</text>)}
      {xk && data.map((d, i) => (i % step === 0 ? <text key={i} x={xs(i)} y={height - 6} textAnchor="middle" fontSize={10} fill="#7a7a7a">{d[xk]}</text> : null))}
      {series.map((s, si) => {
        const pts = data.map((d, i) => [xs(i), ys(+d[s.props.dataKey] || 0)] as [number, number]);
        if (s.type === Bar) { const bw = Math.max(4, (iw / n) * 0.6); return <g key={si}>{pts.map(([px, py], i) => <rect key={i} x={px - bw / 2} y={py} width={bw} height={Math.max(0, T + ih - py)} rx={5} fill={s.props.fill}><title>{data[i][s.props.dataKey]}</title></rect>)}</g>; }
        const path = smooth(pts);
        return <g key={si}>
          {s.type === Area && <path d={`${path}L${pts.at(-1)![0]},${T + ih}L${pts[0][0]},${T + ih}Z`} fill={s.props.fill} />}
          <path d={path} fill="none" stroke={s.props.stroke} strokeWidth={s.props.strokeWidth ?? 2} strokeLinejoin="round" strokeLinecap="round" />
          {(s.type === Line || n < 12) && pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={3} fill={s.props.dot?.fill ?? s.props.stroke}><title>{data[i][s.props.dataKey]}</title></circle>)}
        </g>;
      })}
    </svg>
  );
}
export const AreaChart = (p: any) => <Chart {...p} kind="area" />;
export const BarChart = (p: any) => <Chart {...p} kind="bar" />;
export const LineChart = (p: any) => <Chart {...p} kind="line" />;
