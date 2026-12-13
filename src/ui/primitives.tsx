'use client';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from './motion';
import { X } from './icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type BtnVariant = 'primary' | 'ghost' | 'outline' | 'danger' | 'soft';
export function Button({ variant = 'primary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button {...rest} className={cx(
      'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-tight rounded-full transition active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none',
      size === 'lg' && 'h-14 px-7 text-[15px]', size === 'md' && 'h-11 px-5 text-sm', size === 'sm' && 'h-9 px-4 text-[13px]',
      variant === 'primary' && 'bg-lime text-ink hover:brightness-105 shadow-[0_8px_30px_-8px_rgba(142,209,252,0.55)]',
      variant === 'ghost' && 'text-white/80 hover:text-white hover:bg-white/5',
      variant === 'outline' && 'border border-line text-white hover:border-white/30 bg-transparent',
      variant === 'soft' && 'bg-graphite text-white hover:bg-[#232323]',
      variant === 'danger' && 'bg-[#2a1212] text-[#ff8a8a] border border-[#4a1b1b] hover:bg-[#341515]',
      className)}>{children}</button>
  );
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return <div onClick={onClick} className={cx('rounded-[22px] bg-coal border border-line/80', onClick && 'cursor-pointer active:scale-[0.99] transition', className)}>{children}</div>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-[11px] font-semibold uppercase tracking-[0.18em] text-mute', className)}>{children}</div>;
}

export function H1({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cx('font-display uppercase font-bold leading-[0.92] tracking-[-0.01em] text-[44px] whitespace-pre-line', className)}>{children}</h1>;
}
export function H2({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('font-display uppercase font-bold leading-none text-[28px] tracking-[-0.005em]', className)}>{children}</h2>;
}

export function Chip({ active, children, onClick, className, icon }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string; icon?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cx(
      'inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-medium border transition active:scale-95',
      active ? 'bg-lime text-ink border-lime' : 'bg-graphite/60 text-white/85 border-line hover:border-white/25', className)}>
      {icon}{children}
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, className }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('flex p-1 rounded-full bg-graphite border border-line', className)}>
      {options.map(o => (
        <button key={String(o.value)} type="button" onClick={() => onChange(o.value)}
          className={cx('flex-1 h-9 rounded-full text-[13px] font-semibold transition', value === o.value ? 'bg-white text-ink' : 'text-white/60 hover:text-white')}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min, max, step = 1, suffix, big }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string; big?: boolean }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label="-" onClick={() => onChange(clamp(value - step))} className="size-11 rounded-full bg-graphite border border-line text-xl active:scale-90 transition">−</button>
      <div className={cx('min-w-[84px] text-center font-display font-bold tabular-nums', big ? 'text-5xl' : 'text-3xl')}>
        {value}{suffix && <span className="text-base text-mute ml-1 font-sans font-medium">{suffix}</span>}
      </div>
      <button type="button" aria-label="+" onClick={() => onChange(clamp(value + step))} className="size-11 rounded-full bg-graphite border border-line text-xl active:scale-90 transition">+</button>
    </div>
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[12px] font-medium text-mute mb-1.5">{label}</span>
      {children}
      {error && <span className="block text-[12px] text-[#ff8a8a] mt-1">{error}</span>}
    </label>
  );
}
export const inputCls = 'w-full h-12 px-4 rounded-2xl bg-graphite border border-line text-white placeholder:text-white/30 outline-none focus:border-lime/70 transition text-[15px]';

export function Ring({ value, size = 64, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#262626" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#8ED1FC" strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Bar({ value, className }: { value: number; className?: string }) {
  return <div className={cx('h-1.5 rounded-full bg-line overflow-hidden', className)}><div className="h-full bg-lime rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} /></div>;
}

/** Bottom sheet modal. Escape closes; focus stays in document flow (simple + accessible enough for MVP). */
export function Sheet({ open, onClose, title, children, full }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; full?: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!mounted) return null;
  // Portal to <body> so the sheet is never trapped by a transformed ancestor.
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className={cx('relative w-full max-w-[520px] bg-coal border-t border-x border-line rounded-t-[28px] overflow-y-auto overscroll-contain', full ? 'h-[94dvh]' : 'max-h-[88dvh]')}>
            <div className="sticky top-0 z-10 bg-coal/95 backdrop-blur px-5 pt-3 pb-3 flex items-center justify-between">
              <div className="absolute left-1/2 top-2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/15" />
              <div className="font-display uppercase font-bold text-xl mt-2 pr-8 leading-tight">{title}</div>
              <button onClick={onClose} aria-label="Close" className="mt-2 size-9 grid place-items-center rounded-full bg-graphite text-white/70 hover:text-white"><X size={18} /></button>
            </div>
            <div className="px-5 pb-8">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Toast({ msg }: { msg: string | null }) {
  return (
    <AnimatePresence>
      {msg && <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
        className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full bg-white text-ink text-[13px] font-semibold shadow-2xl">{msg}</motion.div>}
    </AnimatePresence>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.14em] text-mute font-semibold">{label}</div>
      <div className={cx('font-display font-bold text-[34px] leading-none mt-1 tabular-nums', accent && 'text-lime')}>{value}</div>
      {sub && <div className="text-[12px] text-mute mt-1">{sub}</div>}
    </div>
  );
}
