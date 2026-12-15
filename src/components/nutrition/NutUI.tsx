'use client';
// Shared nutrition UI pieces: multi-select cards, tag input with microphone, speech hook, the illustrated plate.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FOOD, parseTags, type MealItem } from '@/lib/nutrition';
import { useApp } from '@/lib/store/app-store';
import { Check, Mic, X } from '@/ui/icons';
import { cx, inputCls } from '@/ui/primitives';

export const useL = () => { const { locale } = useApp(); return (nl: string, en: string) => (locale === 'en' ? en : nl); };

/** Multi-select as cards: every selection is kept as its own value. */
export function MultiCards<T extends string>({ options, value, onChange, label, single, cols = 2 }: { options: T[]; value: T[]; onChange: (v: T[]) => void; label: (k: T) => string; single?: boolean; cols?: 2 | 3 }) {
  return (
    <div className={cx('grid gap-2', cols === 3 ? 'grid-cols-3' : 'grid-cols-2')} role="group">
      {options.map(o => { const on = value.includes(o); return (
        <button key={o} type="button" aria-pressed={on} onClick={() => onChange(single ? [o] : on ? value.filter(x => x !== o) : [...value, o])}
          className={cx('min-h-[48px] px-3 py-2 rounded-2xl border text-left text-[13.5px] font-medium flex items-center gap-2 transition', on ? 'bg-lime/12 border-lime/70 text-white' : 'bg-graphite border-line text-white/75')}>
          <span className={cx('size-4 shrink-0 rounded-[6px] border grid place-items-center', on ? 'bg-lime border-lime text-ink' : 'border-white/25')}>{on && <Check size={11} strokeWidth={3} />}</span>{label(o)}
        </button>); })}
    </div>
  );
}

type SR = { start: () => void; stop: () => void; lang: string; interimResults: boolean; continuous: boolean; onresult: (e: any) => void; onerror: (e: any) => void; onend: () => void };
/** Web Speech API (Safari on iOS needs Siri/dictation enabled). Returns null when the browser has none. */
export function useSpeech(onText: (t: string) => void) {
  const { locale } = useApp();
  const [on, setOn] = useState(false), [err, setErr] = useState<string | null>(null);
  const rec = useRef<SR | null>(null);
  const Ctor = typeof window !== 'undefined' ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) : undefined;
  useEffect(() => () => rec.current?.stop(), []);
  if (!Ctor) return null;
  return {
    on, err,
    toggle: () => {
      if (on) { rec.current?.stop(); return; }
      const r: SR = new Ctor(); r.lang = locale === 'en' ? 'en-GB' : 'nl-NL'; r.interimResults = false; r.continuous = false;
      r.onresult = e => onText(Array.from(e.results as ArrayLike<any>).map((x: any) => x[0].transcript).join(' '));
      r.onerror = e => setErr(e.error === 'not-allowed' ? 'mic' : 'speech'); r.onend = () => setOn(false);
      rec.current = r; setErr(null); setOn(true); r.start();
    },
  };
}
export function MicButton({ onText, className }: { onText: (t: string) => void; className?: string }) {
  const L = useL(); const s = useSpeech(onText);
  if (!s) return null;
  return (
    <button type="button" onClick={s.toggle} aria-label={L('Inspreken', 'Dictate')} title={s.err === 'mic' ? L('Microfoon geweigerd', 'Microphone blocked') : undefined}
      className={cx('size-12 shrink-0 rounded-2xl border grid place-items-center', s.on ? 'bg-red-500/80 border-red-400 text-white animate-pulse' : 'bg-graphite border-line text-white/80', className)}><Mic size={18} /></button>
  );
}

/** Free tags: type or speak whole sentences ("ik lust geen champignons en tomaten") → separate removable tags. */
export function TagInput({ value, onChange, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; suggestions?: string[] }) {
  const [text, setText] = useState('');
  const add = (raw: string) => { const tags = parseTags(raw); if (tags.length) onChange([...new Set([...value, ...tags])]); setText(''); };
  const sugg = useMemo(() => suggestions.filter(s => !value.includes(s)).slice(0, 8), [suggestions, value]);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(text); } }} onBlur={() => text.trim() && add(text)} placeholder={placeholder} className={inputCls} enterKeyHint="done" />
        <MicButton onText={add} />
      </div>
      {!!value.length && <div className="flex flex-wrap gap-1.5">{value.map(v => (
        <span key={v} className="h-8 pl-3 pr-1 rounded-full bg-white/[0.08] border border-line text-[13px] flex items-center gap-1">{v}
          <button type="button" aria-label={`× ${v}`} onClick={() => onChange(value.filter(x => x !== v))} className="size-6 grid place-items-center rounded-full text-white/60 hover:text-white"><X size={13} /></button></span>))}</div>}
      {!!sugg.length && <div className="flex flex-wrap gap-1.5">{sugg.map(s => <button key={s} type="button" onClick={() => onChange([...value, s])} className="h-7 px-2.5 rounded-full border border-dashed border-white/20 text-[12px] text-white/55">+ {s}</button>)}</div>}
    </div>
  );
}

export function Section({ title, children, right }: { title: ReactNode; children: ReactNode; right?: ReactNode }) {
  return <section className="space-y-2.5"><div className="flex items-center justify-between"><h3 className="text-[12px] uppercase tracking-[0.14em] text-white/50 font-semibold">{title}</h3>{right}</div>{children}</section>;
}
export function Pill({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'lime' | 'warn' }) {
  return <span className={cx('inline-flex items-center h-6 px-2 rounded-full text-[11px] font-semibold', tone === 'lime' ? 'bg-lime/15 text-lime' : tone === 'warn' ? 'bg-amber-400/15 text-amber-200' : 'bg-white/[0.07] text-white/70')}>{children}</span>;
}
export function MacroLine({ kcal, p, c, f, small }: { kcal: number; p: number; c: number; f: number; small?: boolean }) {
  const L = useL();
  return <div className={cx('flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums whitespace-nowrap', small ? 'text-[11.5px] text-white/55' : 'text-[12.5px] text-white/70')}><b className="text-white font-semibold">{Math.round(kcal)} kcal</b><span>{L('E', 'P')} {Math.round(p)} g</span><span>{L('K', 'C')} {Math.round(c)} g</span><span>{L('V', 'F')} {Math.round(f)} g</span></div>;
}

// ───────── illustrated plate (an illustration, not a photo) ─────────
const COLOR: Record<string, string[]> = {
  veg: ['#4caf50', '#7bc96f', '#2e7d32', '#e53935', '#ff9800'], grain: ['#e9d3a1', '#d9b77a', '#f3e3c0'], meat: ['#9b5a3c', '#b86f4b'], fish: ['#f2a07b', '#f7c1a5'], shell: ['#ff8a65'],
  plant: ['#c8a35a', '#a8884a', '#7b5b3a'], dairy: ['#f7f4ec', '#ebe6da'], egg: ['#fff3c4', '#ffd54f'], fruit: ['#5c6bc0', '#e53935', '#fdd835', '#ab47bc'], fat: ['#c5e1a5', '#fff59d'],
};
function group(foodId: string, role: string): keyof typeof COLOR {
  const f = FOOD[foodId]; if (!f) return 'veg';
  if (f.aisle === 'Fruit') return 'fruit';
  if (role === 'v' || f.aisle === 'Groenten' || f.aisle === 'Kruiden') return 'veg';
  if (role === 'f') return 'fat';
  if (f.kind === 'fish') return 'fish'; if (f.kind === 'shellfish') return 'shell'; if (f.kind === 'meat' || f.kind === 'beef' || f.kind === 'pork') return 'meat';
  if (f.kind === 'dairy') return 'dairy'; if (f.kind === 'egg') return 'egg';
  if (role === 'c' || f.aisle === 'Granen en koolhydraten') return 'grain';
  return 'plant';
}
/** A plate drawn from the meal's real ingredients: each ingredient gets a share of the plate by weight. */
export function Plate({ items, size = 88, label }: { items: MealItem[]; size?: number; label?: string }) {
  const parts = useMemo(() => {
    const xs = items.filter(i => FOOD[i.foodId] && FOOD[i.foodId].step < 50 ? i.grams >= 8 : true).map(i => ({ g: group(i.foodId, i.role), w: Math.sqrt(Math.max(5, i.grams)), id: i.foodId }));
    const tot = xs.reduce((a, x) => a + x.w, 0) || 1; let a0 = -Math.PI / 2;
    return xs.map((x, i) => { const a1 = a0 + (x.w / tot) * Math.PI * 2; const r = { ...x, a0, a1, color: COLOR[x.g][i % COLOR[x.g].length] }; a0 = a1; return r; });
  }, [items]);
  const C = 50, R = 33;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label} className="shrink-0">
      <circle cx={C} cy={C} r={47} fill="#e9eef2" /><circle cx={C} cy={C} r={41} fill="#f8fafb" /><circle cx={C} cy={C} r={47} fill="none" stroke="#000" strokeOpacity={0.08} />
      {parts.map((p, i) => {
        const mid = (p.a0 + p.a1) / 2, span = p.a1 - p.a0, n = Math.max(2, Math.round(span * 5));
        return <g key={i}>
          {Array.from({ length: n }).map((_, j) => {
            const a = p.a0 + (span * (j + 0.5)) / n, rr = R * (0.45 + ((j * 37 + i * 11) % 10) / 22);
            const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr, s = 4 + Math.min(9, span * 7) * (0.6 + ((j * 13) % 5) / 10);
            return p.g === 'grain' ? <ellipse key={j} cx={x} cy={y} rx={s} ry={s * 0.75} fill={p.color} stroke="#000" strokeOpacity={0.06} />
              : p.g === 'veg' || p.g === 'fruit' ? <circle key={j} cx={x} cy={y} r={s * 0.62} fill={p.color} stroke="#000" strokeOpacity={0.1} />
              : <rect key={j} x={x - s * 0.8} y={y - s * 0.5} width={s * 1.6} height={s} rx={s * 0.4} transform={`rotate(${(mid * 180) / Math.PI} ${x} ${y})`} fill={p.color} stroke="#000" strokeOpacity={0.1} />;
          })}
        </g>;
      })}
    </svg>
  );
}
