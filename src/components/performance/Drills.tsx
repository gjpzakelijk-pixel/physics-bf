'use client';
// Interactive reaction & coordination drills that run on the phone. Measured results are labelled as device-dependent.
import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/store/app-store';
import { ChevronRight, Info, Play, Zap } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Segmented, Sheet, cx } from '@/ui/primitives';
import { beep, median, pickOne, rand, speak, unlockAudio } from './sound';

export type DrillId = 'reaction_tap' | 'color' | 'direction' | 'tracking' | 'hand_eye' | 'memory' | 'footwork' | 'audio' | 'boxing' | 'football';
export const DRILLS: DrillId[] = ['reaction_tap', 'color', 'direction', 'tracking', 'hand_eye', 'memory', 'footwork', 'audio', 'boxing', 'football'];

export function DrillsPanel({ sport }: { sport?: string }) {
  const { t } = useApp();
  const [open, setOpen] = useState<DrillId | null>(null);
  const order = [...DRILLS].sort((a, b) => (b === 'boxing' && ['boxing', 'kickboxing', 'mma', 'muay_thai'].includes(sport ?? '') ? 1 : 0) - (a === 'boxing' && ['boxing', 'kickboxing', 'mma', 'muay_thai'].includes(sport ?? '') ? 1 : 0)
    || (b === 'football' && ['football', 'hockey', 'handball', 'rugby', 'basketball'].includes(sport ?? '') ? 1 : 0) - (a === 'football' && ['football', 'hockey', 'handball', 'rugby', 'basketball'].includes(sport ?? '') ? 1 : 0));
  return (
    <div className="space-y-3">
      <p className="text-[13.5px] text-white/70">{t('perf.drills_sub')}</p>
      {order.map(id => (
        <Card key={id} onClick={() => { unlockAudio(); setOpen(id); }} className="p-4 flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-lime/15 text-lime grid place-items-center shrink-0"><Zap size={18} /></div>
          <div className="flex-1"><div className="font-semibold text-[15px]">{t(`drill.${id}`)}</div><div className="text-[12.5px] text-mute">{t(`drill.${id}_d`)}</div></div>
          <ChevronRight size={18} className="text-mute" />
        </Card>
      ))}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? t(`drill.${open}`) : ''} full>
        {open && <DrillRunner id={open} onDone={() => setOpen(null)} />}
      </Sheet>
    </div>
  );
}

export function DrillRunner({ id, onDone, onResult }: { id: DrillId; onDone?: () => void; onResult?: (v: number) => void }) {
  switch (id) {
    case 'reaction_tap': return <ReactionTap onResult={onResult} />;
    case 'audio': return <ReactionTap audio />;
    case 'color': return <ColorReaction />;
    case 'tracking': return <Tracking />;
    case 'hand_eye': return <HandEye onResult={onResult} />;
    case 'memory': return <Memory />;
    default: return <Commands kind={id} onDone={onDone} />;
  }
}

function Latency() { const { t } = useApp(); return <p className="text-[11.5px] text-mute flex gap-1.5 mt-3"><Info size={13} className="shrink-0 mt-0.5" />{t('perf.latency')}</p>; }

function SaveRow({ testId, value, onSaved }: { testId: string; value: number; onSaved?: (v: number) => void }) {
  const { t, addTest } = useApp();
  const [saved, setSaved] = useState(false);
  return saved ? <p className="text-lime text-[13px] text-center">{t('perf.saved_result')}</p>
    : <Button variant="soft" className="w-full" onClick={async () => { await addTest({ testId, value, source: 'app' }); setSaved(true); onSaved?.(value); }}>{t('perf.save_result')}</Button>;
}

// ───────── 1 & 8: visual / audio reaction (5 trials, median) ─────────
function ReactionTap({ audio, onResult }: { audio?: boolean; onResult?: (v: number) => void }) {
  const { t } = useApp();
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'early' | 'done'>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const t0 = useRef(0); const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const arm = () => {
    setPhase('wait');
    timer.current = setTimeout(() => { t0.current = performance.now(); setPhase('go'); if (audio) beep(1000, 180, 0.4); }, rand(1500, 4000));
  };
  const tap = () => {
    if (phase === 'idle' || phase === 'early') return arm();
    if (phase === 'wait') { clearTimeout(timer.current); setPhase('early'); return; }
    if (phase === 'go') {
      const next = [...times, Math.round(performance.now() - t0.current)];
      setTimes(next);
      if (next.length >= 5) setPhase('done'); else arm();
    }
  };
  if (phase === 'done') {
    const m = Math.round(median(times));
    return (
      <div className="text-center space-y-4 pt-6">
        <Eyebrow>{t('perf.median')}</Eyebrow>
        <div className="font-display text-7xl font-bold text-lime">{m}<span className="text-2xl text-white/60"> ms</span></div>
        <div className="text-[13px] text-mute">{t('perf.best')}: {Math.min(...times)} ms · {times.join(' · ')}</div>
        {!audio && <SaveRow testId="reaction_tap" value={m} onSaved={onResult} />}
        <Button variant="ghost" onClick={() => { setTimes([]); setPhase('idle'); }}>{t('perf.again')}</Button>
        <Latency />
      </div>
    );
  }
  const bg = phase === 'go' ? (audio ? 'bg-graphite' : 'bg-lime text-ink') : phase === 'early' ? 'bg-[#3a1515]' : 'bg-graphite';
  return (
    <div>
      <button onPointerDown={tap} className={cx('w-full h-[58dvh] rounded-[28px] grid place-items-center text-center select-none touch-none transition-colors duration-75', bg)}>
        <div>
          <div className="font-display text-4xl font-bold uppercase">
            {phase === 'idle' ? t('perf.go') : phase === 'wait' ? t('perf.wait') : phase === 'go' ? t('perf.tap') : t('perf.false_start')}
          </div>
          <div className="text-[13px] mt-2 opacity-70">{times.length}/5</div>
        </div>
      </button>
      <p className="text-[13px] text-white/70 mt-3">{t(audio ? 'drill.audio_d' : 'drill.reaction_tap_d')}</p>
      <Latency />
    </div>
  );
}

// ───────── 2: go/no-go colour reaction ─────────
const COLORS = [['blue', '#8ED1FC'], ['red', '#ff6b6b'], ['green', '#6ee7a0'], ['yellow', '#ffd166']] as const;
function ColorReaction() {
  const { t } = useApp();
  const [target] = useState(() => pickOne(COLORS));
  const [cur, setCur] = useState<(typeof COLORS)[number] | null>(null);
  const [n, setN] = useState(0);
  const [running, setRunning] = useState(false);
  const stats = useRef({ rts: [] as number[], errors: 0, misses: 0 });
  const shownAt = useRef(0); const tapped = useRef(false);
  useEffect(() => {
    if (!running) return;
    if (n >= 20) { setRunning(false); setCur(null); return; }
    const delay = rand(700, 1600);
    const a = setTimeout(() => {
      const c = Math.random() < 0.45 ? target : pickOne(COLORS.filter(x => x[0] !== target[0]));
      tapped.current = false; shownAt.current = performance.now(); setCur(c);
      const b = setTimeout(() => { if (c[0] === target[0] && !tapped.current) stats.current.misses++; setCur(null); setN(x => x + 1); }, 900);
      (a as any).b = b;
    }, delay);
    return () => { clearTimeout(a); clearTimeout((a as any).b); };
  }, [running, n, target]);
  const tap = () => {
    if (!running || !cur || tapped.current) return;
    tapped.current = true;
    if (cur[0] === target[0]) stats.current.rts.push(Math.round(performance.now() - shownAt.current)); else stats.current.errors++;
  };
  const done = !running && n >= 20;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[14px]">{t('drill.target')}: <span className="inline-block size-5 rounded-full" style={{ background: target[1] }} /> <b>{t(`col.${target[0]}`)}</b></div>
      {done ? (
        <div className="text-center space-y-2 pt-4">
          <div className="font-display text-6xl font-bold text-lime">{stats.current.rts.length ? Math.round(median(stats.current.rts)) : '–'}<span className="text-xl text-white/60"> ms</span></div>
          <div className="text-[13px] text-mute">{t('perf.errors')}: {stats.current.errors} · miss: {stats.current.misses}</div>
          <Button variant="ghost" onClick={() => { stats.current = { rts: [], errors: 0, misses: 0 }; setN(0); setRunning(true); }}>{t('perf.again')}</Button>
          <Latency />
        </div>
      ) : (
        <button onPointerDown={running ? tap : () => setRunning(true)} className="w-full h-[52dvh] rounded-[28px] grid place-items-center select-none touch-none bg-graphite transition-colors duration-75" style={cur ? { background: cur[1] } : undefined}>
          <span className="font-display text-3xl font-bold uppercase text-white/80">{running ? `${n}/20` : t('perf.go')}</span>
        </button>
      )}
    </div>
  );
}

// ───────── 4: visual tracking ─────────
function Tracking() {
  const { t } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [lit, setLit] = useState(false);
  const [left, setLeft] = useState(0);
  const [score, setScore] = useState({ hits: 0, chances: 0 });
  const st = useRef({ x: 50, y: 50, vx: 0.45, vy: 0.33, lit: false, litAt: 0, tapped: false });
  useEffect(() => {
    if (left <= 0) return;
    let raf = 0, last = performance.now();
    const end = performance.now() + left * 1000;
    const tick = (now: number) => {
      const dt = Math.min(40, now - last); last = now;
      const s = st.current;
      s.x += s.vx * dt / 16; s.y += s.vy * dt / 16;
      if (s.x < 6 || s.x > 94) s.vx *= -1; if (s.y < 6 || s.y > 94) s.vy *= -1;
      if (Math.random() < 0.004) { s.vx = rand(-0.7, 0.7); s.vy = rand(-0.7, 0.7); }
      if (!s.lit && Math.random() < 0.012) { s.lit = true; s.litAt = now; s.tapped = false; setLit(true); setScore(v => ({ ...v, chances: v.chances + 1 })); }
      if (s.lit && now - s.litAt > 800) { s.lit = false; setLit(false); }
      setPos({ x: s.x, y: s.y });
      if (now >= end) { setLeft(0); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left > 0]);
  const tap = () => { const s = st.current; if (s.lit && !s.tapped) { s.tapped = true; setScore(v => ({ ...v, hits: v.hits + 1 })); s.lit = false; setLit(false); } };
  return (
    <div className="space-y-4">
      <div ref={box} className="relative w-full h-[52dvh] rounded-[28px] bg-graphite overflow-hidden">
        <button onPointerDown={tap} aria-label="target" className={cx('absolute size-14 -ml-7 -mt-7 rounded-full transition-colors duration-75', lit ? 'bg-lime' : 'bg-white/25')} style={{ left: `${pos.x}%`, top: `${pos.y}%` }} />
      </div>
      <div className="flex items-center justify-between text-[14px]"><span>{t('drill.hits')}: <b className="text-lime">{score.hits}</b> / {score.chances}</span>
        {left <= 0 && <Button size="sm" onClick={() => { setScore({ hits: 0, chances: 0 }); setLeft(30); }}><Play size={14} />{t('perf.go')} 30 s</Button>}</div>
    </div>
  );
}

// ───────── 5: hand-eye (20 targets) ─────────
function HandEye({ onResult }: { onResult?: (v: number) => void }) {
  const { t } = useApp();
  const [i, setI] = useState(-1);
  const [p, setP] = useState({ x: 50, y: 50 });
  const t0 = useRef(0); const miss = useRef(0); const [result, setResult] = useState<number | null>(null);
  const next = (k: number) => { setI(k); setP({ x: rand(10, 90), y: rand(8, 92) }); };
  const hit = (e: React.PointerEvent) => { e.stopPropagation(); if (i === 19) { setResult(Math.round(((performance.now() - t0.current) / 1000 + miss.current * 0.5) * 100) / 100); setI(-1); } else next(i + 1); };
  if (result != null) return (
    <div className="text-center space-y-4 pt-6">
      <div className="font-display text-7xl font-bold text-lime">{result}<span className="text-2xl text-white/60"> s</span></div>
      <div className="text-[13px] text-mute">{t('perf.errors')}: {miss.current} (+0,5 s)</div>
      <SaveRow testId="hand_eye" value={result} onSaved={onResult} />
      <Button variant="ghost" onClick={() => { setResult(null); miss.current = 0; }}>{t('perf.again')}</Button>
      <Latency />
    </div>
  );
  return (
    <div>
      <div onPointerDown={() => { if (i >= 0) miss.current++; }} className="relative w-full h-[58dvh] rounded-[28px] bg-graphite overflow-hidden select-none touch-none">
        {i < 0 ? <button className="absolute inset-0 font-display text-4xl font-bold uppercase" onPointerDown={() => { miss.current = 0; t0.current = performance.now(); next(0); }}>{t('perf.go')}</button>
          : <button onPointerDown={hit} aria-label="target" className="absolute size-14 -ml-7 -mt-7 rounded-full bg-lime" style={{ left: `${p.x}%`, top: `${p.y}%` }} />}
        {i >= 0 && <div className="absolute top-3 left-4 text-[13px] text-mute">{i + 1}/20</div>}
      </div>
      <Latency />
    </div>
  );
}

// ───────── 6: memory & movement ─────────
const ARROWS = [['←', 'left'], ['→', 'right'], ['↑', 'forward'], ['↓', 'back']] as const;
function Memory() {
  const { t } = useApp();
  const [level, setLevel] = useState(3);
  const [seq, setSeq] = useState<number[]>([]);
  const [show, setShow] = useState<number | null>(null);
  const [input, setInput] = useState<number[]>([]);
  const [phase, setPhase] = useState<'idle' | 'watch' | 'input' | 'fail'>('idle');
  const start = (len: number) => {
    const s = Array.from({ length: len }, () => Math.floor(Math.random() * 4));
    setSeq(s); setInput([]); setPhase('watch');
    s.forEach((v, k) => { setTimeout(() => setShow(v), k * 900); setTimeout(() => setShow(null), k * 900 + 650); });
    setTimeout(() => setPhase('input'), s.length * 900);
  };
  const press = (v: number) => {
    if (phase !== 'input') return;
    const nx = [...input, v]; setInput(nx);
    if (seq[nx.length - 1] !== v) { setPhase('fail'); return; }
    if (nx.length === seq.length) { setLevel(level + 1); start(level + 1); }
  };
  return (
    <div className="space-y-4">
      <div className="text-center text-[13px] text-mute">{t('perf.level_n', { n: level })}</div>
      <div className="h-[30dvh] rounded-[28px] bg-graphite grid place-items-center">
        <span className="font-display text-8xl font-bold text-lime">{show != null ? ARROWS[show][0] : phase === 'input' ? '?' : phase === 'fail' ? '✕' : ''}</span>
      </div>
      <div className="text-center text-[14px] text-white/75">{phase === 'watch' ? t('drill.watch') : phase === 'input' ? t('drill.repeat') : phase === 'fail' ? `${t('perf.score')}: ${level - 1}` : t('drill.memory_d')}</div>
      <div className="grid grid-cols-4 gap-2">{ARROWS.map(([a], k) => <button key={a} onClick={() => press(k)} className="h-16 rounded-2xl bg-graphite border border-line text-3xl font-bold active:bg-lime active:text-ink">{a}</button>)}</div>
      {(phase === 'idle' || phase === 'fail') && <Button className="w-full" onClick={() => { setLevel(3); start(3); }}>{t('perf.go')}</Button>}
    </div>
  );
}

// ───────── 3, 7, 9, 10: timed command drills (screen + voice) ─────────
const CMD: Record<string, string[]> = {
  direction: ['left', 'right', 'forward', 'back'],
  footwork: ['left', 'right', 'forward', 'back', 'pivot_l', 'pivot_r', 'shuffle_l', 'shuffle_r', 'in_out'],
  football: ['sprint', 'backpedal', 'shuffle_l', 'shuffle_r', 'cut_l', 'cut_r', 'jump', 'stop'],
  boxing: ['slip', 'roll', 'duck', 'step_back', 'angle'],
};
const COMBOS = ['1-2', '1-1-2', '1-2-3', '1-2-3-2', '2-3-2', '1-6-3-2', '3-2', '1-2-slip-2', 'jab-jab', '1-2-roll-3'];
const ARROW_OF: Record<string, string> = { left: '←', right: '→', forward: '↑', back: '↓' };

function Commands({ kind }: { kind: DrillId; onDone?: () => void }) {
  const { t, locale, state } = useApp();
  const boxing = kind === 'boxing';
  const rounds = state.profile?.athlete?.rounds ?? { n: 3, min: 3 };
  const [dur, setDur] = useState(boxing ? rounds.min * 60 : 60);
  const [nRounds] = useState(boxing ? rounds.n : 1);
  const [voice, setVoice] = useState(true);
  const [interval, setIntervalSec] = useState<'fast' | 'normal' | 'slow'>('normal');
  const [cmd, setCmd] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [round, setRound] = useState(0);
  const [rest, setRest] = useState(false);
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => setLeft(l => {
      if (l <= 1) {
        beep(660, 500, 0.35);
        if (boxing && !rest && round < nRounds) { setRest(true); setCmd(null); return 60; }
        if (boxing && rest) { setRest(false); setRound(r => r + 1); beep(880, 400, 0.35); return dur; }
        setCmd(null); return 0;
      }
      return l - 1;
    }), 1000);
    return () => clearInterval(iv);
  }, [running, rest, round, nRounds, dur, boxing]);
  useEffect(() => {
    if (!running || rest) return;
    let to: ReturnType<typeof setTimeout>;
    const [a, b] = interval === 'fast' ? [1000, 2000] : interval === 'slow' ? [3000, 5000] : [1800, 3500];
    const loop = () => {
      const isCombo = boxing && Math.random() < 0.65;
      const c = isCombo ? pickOne(COMBOS) : pickOne(CMD[kind === 'direction' ? 'direction' : kind]);
      setCmd(c);
      const said = isCombo ? c.replace(/-/g, ' ') : t(`cmd.${c}`);
      if (voice) speak(said, locale); else beep(1000, 90, 0.2);
      to = setTimeout(loop, rand(a, b));
    };
    to = setTimeout(loop, 1200);
    return () => clearTimeout(to);
  }, [running, rest, interval, voice, kind, boxing, locale, t]);
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const label = cmd ? (COMBOS.includes(cmd) ? cmd : t(`cmd.${cmd}`)) : '';
  return (
    <div className="space-y-4">
      <div className={cx('h-[44dvh] rounded-[28px] grid place-items-center text-center', rest ? 'bg-[#13202a]' : 'bg-graphite')}>
        <div>
          {boxing && running && <div className="text-[12px] uppercase tracking-widest text-mute mb-2">{rest ? t('drill.rest') : t('drill.round', { n: round, t: nRounds })}</div>}
          <div className="font-display font-bold text-lime leading-none" style={{ fontSize: kind === 'direction' && cmd ? '9rem' : '3.2rem' }}>
            {running ? (kind === 'direction' && cmd ? ARROW_OF[cmd] : label || '•') : left === 0 && round > 0 ? t('drill.done') : ''}
          </div>
          {running && <div className="font-display text-3xl font-bold mt-4 tabular-nums">{mm}</div>}
        </div>
      </div>
      {!running ? (
        <>
          {!boxing && <div><Eyebrow className="mb-2">{t('perf.duration')}</Eyebrow><Segmented value={dur} onChange={setDur} options={[30, 60, 90, 120].map(v => ({ value: v, label: `${v}s` }))} /></div>}
          {boxing && <p className="text-[13px] text-white/70">{t('perf.rounds')}: {rounds.n} × {rounds.min} min · 60 s {t('drill.rest').toLowerCase()}</p>}
          <div><Eyebrow className="mb-2">{t('perf.interval')}</Eyebrow><Segmented value={interval} onChange={setIntervalSec} options={[{ value: 'fast', label: '1–2 s' }, { value: 'normal', label: '2–3,5 s' }, { value: 'slow', label: '3–5 s' }]} /></div>
          <Chip active={voice} onClick={() => setVoice(v => !v)}>{t('perf.voice')}</Chip>
          <Button size="lg" className="w-full" onClick={() => { unlockAudio(); beep(880, 400, 0.35); setRound(1); setRest(false); setLeft(dur); }}><Play size={16} />{t('perf.go')}</Button>
        </>
      ) : <Button variant="outline" className="w-full" onClick={() => { setLeft(0); setCmd(null); window.speechSynthesis?.cancel(); }}>{t('perf.stop')}</Button>}
      <p className="text-[12px] text-mute">{t(`drill.${kind}_d`)}</p>
    </div>
  );
}
