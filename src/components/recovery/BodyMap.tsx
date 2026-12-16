'use client';
// Body Recovery Map: an anatomical front + back view with 18 separately selectable regions (SVG).
// Colours: green recovered · yellow light · orange moderate · red heavy · dark red extreme. Complaints get a red ring + "!".
import { useState, type ReactNode } from 'react';
import { COMPLAINTS, REGIONS, levelFromScore, type BodyReport, type Complaint, type Region, type RegionReport } from '@/lib/engine/recovery';
import { useApp } from '@/lib/store/app-store';
import { X } from '@/ui/icons';
import { cx } from '@/ui/primitives';

/** green none · yellow light · orange raised · red serious (dark red = extreme) */
export const LEVEL_COLOR = ['#34c759', '#ffd60a', '#ff9f0a', '#ff453a', '#b3261e'];
export const scoreColor = (n: number) => (n <= 0 ? LEVEL_COLOR[0] : n <= 3 ? LEVEL_COLOR[1] : n <= 6 ? LEVEL_COLOR[2] : n <= 8 ? LEVEL_COLOR[3] : LEVEL_COLOR[4]);
const reportColor = (x: RegionReport) => (x.complaints?.some(c => c === 'sharp' || c === 'injury') ? LEVEL_COLOR[3] : x.score != null ? scoreColor(x.score) : LEVEL_COLOR[x.level]);
const BODY = '#1c1c1c', IDLE = '#2e2e2e';
export const levelColor = (v: number) => LEVEL_COLOR[Math.max(0, Math.min(4, Math.round(v)))];

function Half({ children }: { children: ReactNode }) {
  return <><g>{children}</g><g transform="translate(120,0) scale(-1,1)">{children}</g></>;
}
function Silhouette() {
  return (
    <g fill={BODY} stroke={BODY} strokeLinecap="round">
      <ellipse cx={60} cy={20} rx={11} ry={13} />
      <rect x={54} y={30} width={12} height={12} rx={4} />
      <Half>
        <path d="M60 40 Q72 39 80 43 Q86 47 84 58 Q81 84 76 102 Q74 112 76 122 L60 124 Z" />
        <ellipse cx={81} cy={51} rx={8.5} ry={9.5} />
        <line x1={85} y1={57} x2={89.5} y2={93} strokeWidth={12} />
        <line x1={90} y1={97} x2={94} y2={129} strokeWidth={9.5} />
        <circle cx={95} cy={137} r={5} />
        <path d="M60 118 L77 118 L79 134 L60 138 Z" />
        <line x1={69.5} y1={136} x2={70.5} y2={192} strokeWidth={17} />
        <line x1={70.5} y1={197} x2={70.5} y2={241} strokeWidth={11.5} />
        <ellipse cx={72.5} cy={249} rx={7} ry={4} />
      </Half>
    </g>
  );
}

type Paint = (r: Region) => { fill: string; ring?: boolean; active?: boolean };
interface RP { r: Region; paint: Paint; onTap?: (r: Region) => void; label: string; children: ReactNode; center?: boolean }
function R({ r, paint, onTap, label, children }: RP) {
  const p = paint(r);
  return (
    <g fill={p.fill} stroke={p.ring ? '#ff453a' : p.active ? '#ffffff' : 'none'} strokeWidth={p.ring || p.active ? 1.4 : 0} strokeDasharray={p.ring ? '2 1.4' : undefined}
      onClick={onTap ? () => onTap(r) : undefined} role={onTap ? 'button' : undefined} tabIndex={onTap ? 0 : undefined} aria-label={label}
      onKeyDown={onTap ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(r); } } : undefined}
      className={onTap ? 'cursor-pointer outline-none' : undefined} style={{ transition: 'fill .2s' }}>{children}</g>
  );
}

function Front({ paint, onTap, name }: { paint: Paint; onTap?: (r: Region) => void; name: (r: Region) => string }) {
  const P = (r: Region, c: ReactNode) => <R r={r} paint={paint} onTap={onTap} label={name(r)}>{c}</R>;
  return (
    <>
      {P('neck', <path d="M55 31 L65 31 L66 41 Q60 44 54 41 Z" />)}
      <Half>
        {P('shoulders', <ellipse cx={81.5} cy={51} rx={6.8} ry={7.8} />)}
        {P('chest', <path d="M61.5 45.5 Q72 43 79 49.5 Q79.5 62 68 65.5 Q61.5 65 61.5 58 Z" />)}
        {P('biceps', <ellipse cx={87.3} cy={74} rx={4.4} ry={12} transform="rotate(-8 87.3 74)" />)}
        {P('forearms', <ellipse cx={92} cy={112} rx={4.1} ry={12.5} transform="rotate(-7 92 112)" />)}
        {P('wrists', <circle cx={95} cy={136.5} r={5.2} />)}
        {P('abs', <g><rect x={61.4} y={68.5} width={7.6} height={10} rx={3} /><rect x={61.4} y={80.5} width={7.6} height={10} rx={3} /><rect x={61.4} y={92.5} width={7.6} height={11} rx={3} /></g>)}
        {P('obliques', <path d="M71 69.5 Q77.5 76 76 100 L71.5 104.5 Z" />)}
        {P('hips', <path d="M70.5 107 Q76.5 106 78.5 112 L77.5 121 Q72 120 68 116 Z" />)}
        {P('groin', <path d="M61 118 Q66.5 118 68 122 L66.5 137 Q62.5 134 61 128 Z" />)}
        {P('quads', <path d="M68.5 124 Q76 124 78 132 Q78.5 165 74.5 184 Q70 188 66.5 184 Q64 160 66.5 140 Z" />)}
        {P('knees', <ellipse cx={70.5} cy={193} rx={6} ry={5.2} />)}
        {P('ankles', <g><ellipse cx={71.5} cy={242.5} rx={5.2} ry={3.6} /><ellipse cx={72.5} cy={249} rx={6.6} ry={3.6} /></g>)}
      </Half>
    </>
  );
}
function Back({ paint, onTap, name }: { paint: Paint; onTap?: (r: Region) => void; name: (r: Region) => string }) {
  const P = (r: Region, c: ReactNode) => <R r={r} paint={paint} onTap={onTap} label={name(r)}>{c}</R>;
  return (
    <>
      {P('neck', <path d="M55 30 L65 30 L66 42 Q60 45 54 42 Z" />)}
      <Half>
        {P('shoulders', <ellipse cx={81.5} cy={51} rx={6.8} ry={7.8} />)}
        {P('upper_back', <path d="M61 43 Q70 42.5 76 46 L79 58 Q77.5 72 71 82 L61 84 Z" />)}
        {P('lower_back', <path d="M61 86 L71.5 84.5 Q74.5 96 76 108 Q69 111 61 111 Z" />)}
        {P('triceps', <ellipse cx={87.5} cy={74} rx={4.4} ry={12} transform="rotate(-8 87.5 74)" />)}
        {P('forearms', <ellipse cx={92} cy={112} rx={4.1} ry={12.5} transform="rotate(-7 92 112)" />)}
        {P('wrists', <circle cx={95} cy={136.5} r={5.2} />)}
        {P('hips', <ellipse cx={77.5} cy={115.5} rx={3.2} ry={5} />)}
        {P('glutes', <path d="M61 116 Q70 112.5 74.5 117 Q78 131 70 137 Q62 137 61 130 Z" />)}
        {P('hamstrings', <path d="M64.5 141 Q70 138 75.5 142 Q77 165 73.5 184 Q69 188 66 184 Q63 163 64.5 141 Z" />)}
        {P('knees', <ellipse cx={70.5} cy={193} rx={5.6} ry={4.6} />)}
        {P('calves', <ellipse cx={71} cy={214} rx={6.2} ry={15} />)}
        {P('ankles', <g><ellipse cx={71.5} cy={242.5} rx={5.2} ry={3.6} /><ellipse cx={72.5} cy={249} rx={6.6} ry={3.6} /></g>)}
      </Half>
    </>
  );
}

function Figure({ view, paint, onTap, name, label }: { view: 'front' | 'back'; paint: Paint; onTap?: (r: Region) => void; name: (r: Region) => string; label: string }) {
  return (
    <figure className="flex-1 flex flex-col items-center min-w-0">
      <svg viewBox="0 0 120 256" className="w-full max-w-[170px] h-auto" role="group" aria-label={label}>
        <Silhouette />{view === 'front' ? <Front paint={paint} onTap={onTap} name={name} /> : <Back paint={paint} onTap={onTap} name={name} />}
      </svg>
      <figcaption className="text-[10px] uppercase tracking-[0.18em] text-mute mt-1">{label}</figcaption>
    </figure>
  );
}

/** Read-only map coloured by a level per region (0–4). */
export function BodyStatusMap({ level, pain = {}, onTap }: { level: Partial<Record<Region, number>>; pain?: Partial<Record<Region, Complaint[]>>; onTap?: (r: Region) => void }) {
  const { t } = useApp();
  const paint: Paint = r => ({ fill: levelColor(level[r] ?? 0), ring: !!pain[r]?.length });
  return <div className="flex gap-2"><Figure view="front" paint={paint} onTap={onTap} name={r => t(`rc.r.${r}`)} label={t('rc.map.front')} /><Figure view="back" paint={paint} onTap={onTap} name={r => t(`rc.r.${r}`)} label={t('rc.map.back')} /></div>;
}

/** Simple multi-select (e.g. "which muscles did you load most"). */
export function BodySelectMap({ value, onChange }: { value: Region[]; onChange: (v: Region[]) => void }) {
  const { t } = useApp();
  const tap = (r: Region) => onChange(value.includes(r) ? value.filter(x => x !== r) : [...value, r]);
  const paint: Paint = r => ({ fill: value.includes(r) ? '#8ED1FC' : IDLE });
  return (
    <div className="space-y-2">
      <div className="flex gap-2"><Figure view="front" paint={paint} onTap={tap} name={r => t(`rc.r.${r}`)} label={t('rc.map.front')} /><Figure view="back" paint={paint} onTap={tap} name={r => t(`rc.r.${r}`)} label={t('rc.map.back')} /></div>
      <RegionChips value={value} onTap={tap} />
    </div>
  );
}
function RegionChips({ value, onTap }: { value: Region[]; onTap: (r: Region) => void }) {
  const { t } = useApp();
  return <div className="flex flex-wrap gap-1.5">{REGIONS.map(r => <button key={r} type="button" onClick={() => onTap(r)} aria-pressed={value.includes(r)}
    className={cx('h-8 px-2.5 rounded-full text-[12px] border', value.includes(r) ? 'bg-lime/15 border-lime/60 text-white' : 'border-line text-white/55')}>{t(`rc.r.${r}`)}</button>)}</div>;
}

/** Editable map: tap a body part, set 0–10 and the type (soreness / fatigue), plus complaints. Several parts at once. */
export function BodyReportMap({ value, onChange, complaints = true }: { value: BodyReport; onChange: (v: BodyReport) => void; complaints?: boolean }) {
  const { t } = useApp();
  const [active, setActive] = useState<Region | null>(null);
  const tap = (r: Region) => { if (!value[r]) onChange({ ...value, [r]: { level: levelFromScore(3), score: 3, kind: 'soreness' } }); setActive(r); };
  const set = (r: Region, patch: Partial<RegionReport>) => { const cur = value[r] ?? { level: 0 }; const next = { ...cur, ...patch }; if (patch.score != null) next.level = levelFromScore(patch.score); onChange({ ...value, [r]: next }); };
  const remove = (r: Region) => { const n = { ...value }; delete n[r]; onChange(n); setActive(null); };
  const paint: Paint = r => ({ fill: value[r] ? reportColor(value[r]!) : IDLE, ring: !!value[r]?.complaints?.length, active: active === r });
  const sel = REGIONS.filter(r => value[r]);
  const cur = active ? value[active] : undefined, score = cur?.score ?? (cur ? [0, 2, 5, 7, 9][cur.level] : 0);
  return (
    <div className="space-y-3">
      <div className="flex gap-2"><Figure view="front" paint={paint} onTap={tap} name={r => t(`rc.r.${r}`)} label={t('rc.map.front')} /><Figure view="back" paint={paint} onTap={tap} name={r => t(`rc.r.${r}`)} label={t('rc.map.back')} /></div>
      <div className="flex flex-wrap gap-2.5 justify-center">{[[0, 'rc.sc.none'], [2, 'rc.sc.light'], [5, 'rc.sc.raised'], [8, 'rc.sc.serious']].map(([n, k]) => <span key={k} className="flex items-center gap-1 text-[10.5px] text-white/60"><span className="size-2.5 rounded-full" style={{ background: scoreColor(n as number) }} />{t(k as string)}</span>)}</div>
      {active && cur ? (
        <div className="rounded-2xl border border-line bg-graphite p-3 space-y-3">
          <div className="flex items-center justify-between"><p className="font-semibold text-[14px]">{t(`rc.r.${active}`)}</p>
            <div className="flex gap-1"><button type="button" onClick={() => remove(active)} className="h-8 px-3 rounded-full text-[12px] text-white/60 border border-line">{t('rc.map.clear')}</button>
              <button type="button" onClick={() => setActive(null)} aria-label="OK" className="size-8 grid place-items-center rounded-full bg-white/10"><X size={14} /></button></div></div>
          <div className="flex gap-1.5">{(['soreness', 'fatigue'] as const).map(k => <button key={k} type="button" aria-pressed={(cur.kind ?? 'soreness') === k} onClick={() => set(active, { kind: k })}
            className={cx('h-8 px-3 rounded-full text-[12px] border', (cur.kind ?? 'soreness') === k ? 'bg-white text-ink border-white' : 'border-line text-white/70')}>{t(`rc.kind.${k}`)}</button>)}</div>
          <div>
            <div className="flex justify-between text-[12px] text-white/70 mb-1"><span>{t('rc.map.severity')}</span><b className="tabular-nums" style={{ color: scoreColor(score) }}>{score}/10</b></div>
            <input type="range" min={0} max={10} step={1} value={score} onChange={e => set(active, { score: Number(e.target.value) })} aria-label={t('rc.map.severity')} className="w-full" style={{ accentColor: scoreColor(score) }} />
            <div className="flex justify-between text-[10.5px] text-mute"><span>0</span><span>5</span><span>10</span></div>
          </div>
          {complaints && <div className="space-y-1.5"><p className="text-[11.5px] text-white/55">{t('rc.map.complaints')}</p>
            <div className="flex flex-wrap gap-1.5">{COMPLAINTS.map(c => { const on = !!cur.complaints?.includes(c); return (
              <button key={c} type="button" aria-pressed={on} onClick={() => set(active, { complaints: on ? (cur.complaints ?? []).filter(x => x !== c) : [...(cur.complaints ?? []), c] })}
                className={cx('h-8 px-3 rounded-full text-[12px] border', on ? 'bg-[#ff453a]/20 border-[#ff453a] text-white' : 'border-line text-white/60')}>{t(`rc.cp.${c}`)}</button>); })}</div></div>}
        </div>
      ) : <p className="text-[12px] text-mute text-center">{t('rc.map.pick')}</p>}
      {sel.length > 0 && <div className="flex flex-wrap gap-1.5">{sel.map(r => (
        <button key={r} type="button" onClick={() => setActive(r)} className="h-8 pl-2 pr-3 rounded-full bg-white/[0.06] border border-line text-[12px] flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: reportColor(value[r]!) }} />{t(`rc.r.${r}`)} {value[r]!.score != null ? `${value[r]!.score}` : ''}{value[r]!.complaints?.length ? ' !' : ''}</button>))}</div>}
      {complaints && sel.some(r => value[r]?.complaints?.length) && <p className="text-[12px] text-[#ffb0b0]">{t('rc.map.complaint_note')}</p>}
    </div>
  );
}
