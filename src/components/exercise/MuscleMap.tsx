'use client';
// Stylised anatomical map (front + back). Primary muscles glow lime, secondary muscles are tinted.
// Drawn as one half and mirrored, so both sides stay perfectly symmetric.
import type { ReactNode } from 'react';
import type { Muscle } from '@/lib/engine/types';

const BODY = '#1c1c1c', IDLE = '#2b2b2b';

function Half({ children }: { children: ReactNode }) {
  return <><g>{children}</g><g transform="translate(120,0) scale(-1,1)">{children}</g></>;
}

function Silhouette() {
  return (
    <g fill={BODY} stroke={BODY} strokeLinecap="round">
      <ellipse cx={60} cy={22} rx={11} ry={13} />
      <rect x={55} y={32} width={10} height={10} rx={3} />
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

type Paint = (m: Muscle) => { fill: string; glow: boolean; onClick?: () => void };
const M = ({ m, paint, children }: { m: Muscle; paint: Paint; children: ReactNode }) => {
  const p = paint(m);
  return <g fill={p.fill} onClick={p.onClick} className={p.onClick ? 'cursor-pointer' : undefined} style={{ transition: 'fill .25s', filter: p.glow ? 'drop-shadow(0 0 3px rgba(142,209,252,.6))' : undefined }}>{children}</g>;
};

function Front({ paint }: { paint: Paint }) {
  return (
    <Half>
      <M m="shoulders" paint={paint}><ellipse cx={81.5} cy={51} rx={6.5} ry={7.5} /></M>
      <M m="chest" paint={paint}><path d="M61.5 46 Q72 43.5 79 50 Q79 62 68 65.5 Q61.5 65 61.5 58 Z" /></M>
      <M m="biceps" paint={paint}><ellipse cx={87.3} cy={74} rx={4.3} ry={12} transform="rotate(-8 87.3 74)" /></M>
      <M m="forearms" paint={paint}><ellipse cx={92} cy={112} rx={4} ry={12.5} transform="rotate(-7 92 112)" /></M>
      <M m="abs" paint={paint}>
        <rect x={61.5} y={69} width={7.5} height={9.5} rx={3} /><rect x={61.5} y={80.5} width={7.5} height={9.5} rx={3} /><rect x={61.5} y={92} width={7.5} height={11} rx={3} />
        <path d="M71 70 Q77 76 75.5 100 L71.5 104 Z" />
      </M>
      <M m="quads" paint={paint}><path d="M64 140 Q70 136 76 141 Q78 165 74 186 Q69 190 65 186 Q62 162 64 140 Z" /></M>
      <M m="calves" paint={paint}><ellipse cx={72} cy={214} rx={4} ry={14} /></M>
    </Half>
  );
}
function Back({ paint }: { paint: Paint }) {
  return (
    <Half>
      <M m="shoulders" paint={paint}><ellipse cx={81.5} cy={51} rx={6.5} ry={7.5} /></M>
      <M m="back" paint={paint}><path d="M61 41 Q70 41 76 45 L79 58 Q76 82 66 98 L61 100 Z" /></M>
      <M m="triceps" paint={paint}><ellipse cx={87.5} cy={74} rx={4.3} ry={12} transform="rotate(-8 87.5 74)" /></M>
      <M m="forearms" paint={paint}><ellipse cx={92} cy={112} rx={4} ry={12.5} transform="rotate(-7 92 112)" /></M>
      <M m="glutes" paint={paint}><path d="M61 117 Q72 113 77.5 120 Q79 133 70 137 Q62 137 61 130 Z" /></M>
      <M m="hamstrings" paint={paint}><path d="M64.5 142 Q70 139 75.5 143 Q77 166 73.5 186 Q69 189 66 186 Q63 164 64.5 142 Z" /></M>
      <M m="calves" paint={paint}><ellipse cx={71} cy={212} rx={6} ry={15} /></M>
    </Half>
  );
}

function Figure({ label, view, paint, tall }: { label: string; view: 'front' | 'back'; paint: Paint; tall?: boolean }) {
  return (
    <figure className="flex-1 flex flex-col items-center">
      <svg viewBox="0 0 120 258" className={tall ? 'h-72 w-auto' : 'h-48 w-auto'} role="img" aria-label={label}>
        <Silhouette />
        {view === 'front' ? <Front paint={paint} /> : <Back paint={paint} />}
      </svg>
      {label && <figcaption className="text-[10px] uppercase tracking-[0.18em] text-mute mt-1">{label}</figcaption>}
    </figure>
  );
}

export function MuscleMap({ primary, secondary = [], frontLabel = 'Front', backLabel = 'Back' }: { primary: Muscle[]; secondary?: Muscle[]; frontLabel?: string; backLabel?: string }) {
  const paint: Paint = m => primary.includes(m) ? { fill: '#8ED1FC', glow: true } : secondary.includes(m) ? { fill: 'rgba(142,209,252,.33)', glow: false } : { fill: IDLE, glow: false };
  return <div className="flex gap-2"><Figure label={frontLabel} view="front" paint={paint} /><Figure label={backLabel} view="back" paint={paint} /></div>;
}

/** Interactive picker used in onboarding: tap regions to toggle priorities. */
export function MusclePicker({ value, onToggle }: { value: Muscle[]; onToggle: (m: Muscle) => void }) {
  const paint: Paint = m => ({ fill: value.includes(m) ? '#8ED1FC' : IDLE, glow: value.includes(m), onClick: () => onToggle(m) });
  return <div className="flex gap-3"><Figure label="" view="front" paint={paint} tall /><Figure label="" view="back" paint={paint} tall /></div>;
}
