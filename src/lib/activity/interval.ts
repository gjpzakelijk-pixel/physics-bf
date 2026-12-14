// Universal interval-training engine (boxing round timer, HIIT, Tabata, run/bike intervals, mobility…).
// Pure and deterministic: every value is derived from wall-clock timestamps, never from counting setInterval ticks,
// so the timer cannot drift and shows the right time after the app was in the background.
import type { RoundStat, Sample } from './types';
import { timeInZones, type ZoneModel } from './hr';

export type PhaseKind = 'prep' | 'warmup' | 'work' | 'rest' | 'cooldown';

export interface TimerBlock { id: string; name: string; rounds: number; workSec: number; restSec: number }

export interface TimerConfig {
  prepSec: number;       // 0 = off
  warmupSec: number;     // 0 = off
  cooldownSec: number;   // 0 = off
  blocks: TimerBlock[];  // one block = classic round timer; several = combined workout
  blockRestSec: number;  // rest between blocks (0 = none)
  autoAdvance: boolean;  // false = wait for a tap at the end of every phase
}

export interface Phase { kind: PhaseKind; dur: number; round?: number; totalRounds?: number; block?: number; blockRound?: number; lastWork?: boolean }

export const LIMITS = { rounds: [1, 99] as const, sec: [5, 99 * 60 + 59] as const, rest: [0, 99 * 60 + 59] as const };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v)));

export function sanitize(c: TimerConfig): TimerConfig {
  return {
    prepSec: clamp(c.prepSec, 0, 600), warmupSec: clamp(c.warmupSec, 0, 99 * 60), cooldownSec: clamp(c.cooldownSec, 0, 99 * 60),
    blockRestSec: clamp(c.blockRestSec, 0, 99 * 60), autoAdvance: c.autoAdvance,
    blocks: (c.blocks.length ? c.blocks : [{ id: 'b1', name: '', rounds: 3, workSec: 180, restSec: 60 }]).map(b => ({
      ...b, rounds: clamp(b.rounds, ...LIMITS.rounds), workSec: clamp(b.workSec, ...LIMITS.sec), restSec: clamp(b.restSec, ...LIMITS.rest),
    })),
  };
}

/** Full ordered list of phases. No rest after the very last round. */
export function buildTimeline(cfg: TimerConfig): Phase[] {
  const c = sanitize(cfg);
  const out: Phase[] = [];
  if (c.prepSec > 0) out.push({ kind: 'prep', dur: c.prepSec });
  if (c.warmupSec > 0) out.push({ kind: 'warmup', dur: c.warmupSec });
  const total = c.blocks.reduce((a, b) => a + b.rounds, 0);
  let n = 0;
  c.blocks.forEach((b, bi) => {
    for (let r = 1; r <= b.rounds; r++) {
      n++;
      out.push({ kind: 'work', dur: b.workSec, round: n, totalRounds: total, block: bi, blockRound: r, lastWork: n === total });
      const lastInBlock = r === b.rounds, lastBlock = bi === c.blocks.length - 1;
      if (!lastInBlock && b.restSec > 0) out.push({ kind: 'rest', dur: b.restSec, round: n, totalRounds: total, block: bi, blockRound: r });
      else if (lastInBlock && !lastBlock) {
        const rs = c.blockRestSec || b.restSec;
        if (rs > 0) out.push({ kind: 'rest', dur: rs, round: n, totalRounds: total, block: bi, blockRound: r });
      }
    }
  });
  if (c.cooldownSec > 0) out.push({ kind: 'cooldown', dur: c.cooldownSec });
  return out;
}

export const totalSec = (ph: Phase[]) => ph.reduce((a, p) => a + p.dur, 0);
export const fmtClock = (s: number) => { const v = Math.max(0, Math.ceil(s - 1e-9)); const h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), x = v % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };

// ---------------------------------------------------------------- clock

export interface Clock {
  phases: Phase[];
  idx: number;              // current phase
  phaseStart: number;       // ms epoch at which the current phase (virtually) started, shifted by pauses
  extra: number[];          // seconds added (+) / removed (−) per phase
  pausedAt: number | null;
  waiting: boolean;         // autoAdvance off and the phase has ended
  done: boolean;
  startedAt: number;        // ms epoch of Start
  pausedMs: number;         // total paused time
  doneAt?: number;
  autoAdvance: boolean;
  jumps: number;            // increments on every manual jump (next/previous/restart)
}

export function startClock(phases: Phase[], now: number, autoAdvance = true): Clock {
  return { phases, idx: 0, phaseStart: now, extra: phases.map(() => 0), pausedAt: null, waiting: false, done: false, startedAt: now, pausedMs: 0, autoAdvance, jumps: 0 };
}

const durOf = (c: Clock, i: number) => Math.max(1, c.phases[i].dur + c.extra[i]);
const at = (c: Clock, now: number) => c.pausedAt ?? (c.done ? c.doneAt ?? now : now);

/** Bring the clock up to `now`: moves through every phase whose time has passed (exactly, without drift). */
export function advance(c: Clock, now: number): Clock {
  if (c.done || c.pausedAt != null || c.waiting) return c;
  let x = c;
  for (;;) {
    const end = x.phaseStart + durOf(x, x.idx) * 1000;
    if (now < end) return x;
    if (x.idx >= x.phases.length - 1) return { ...x, done: true, doneAt: end };
    if (!x.autoAdvance) return { ...x, waiting: true };
    x = { ...x, idx: x.idx + 1, phaseStart: end };
  }
}

export function remaining(c: Clock, now: number): number {
  if (c.done) return 0;
  if (c.waiting) return 0;
  return Math.max(0, durOf(c, c.idx) - (at(c, now) - c.phaseStart) / 1000);
}
export const phaseElapsed = (c: Clock, now: number) => durOf(c, c.idx) - remaining(c, now);
/** Total elapsed session time without pauses. */
export const sessionElapsed = (c: Clock, now: number) => Math.max(0, ((c.done ? c.doneAt ?? now : at(c, now)) - c.startedAt - c.pausedMs) / 1000);
export function sessionRemaining(c: Clock, now: number): number {
  if (c.done) return 0;
  let s = remaining(c, now);
  for (let i = c.idx + 1; i < c.phases.length; i++) s += durOf(c, i);
  return s;
}
export const progress = (c: Clock, now: number) => { const e = sessionElapsed(c, now), r = sessionRemaining(c, now); return e + r > 0 ? e / (e + r) : 1; };
export const nextPhase = (c: Clock): Phase | undefined => c.phases[c.idx + 1];

// ---------------------------------------------------------------- controls (all return a new clock)

export const pause = (c: Clock, now: number): Clock => (c.pausedAt != null || c.done ? c : { ...c, pausedAt: now });
export function resume(c: Clock, now: number): Clock {
  if (c.pausedAt == null) return c;
  const d = now - c.pausedAt;
  return { ...c, pausedAt: null, phaseStart: c.phaseStart + d, pausedMs: c.pausedMs + d };
}
/** Jump to phase i (used by next/previous/skip). Keeps the pause state. */
export function goTo(c: Clock, i: number, now: number): Clock {
  if (i < 0) i = 0;
  if (i >= c.phases.length) return { ...c, done: true, doneAt: at(c, now), pausedAt: null, pausedMs: c.pausedMs + (c.pausedAt != null ? now - c.pausedAt : 0) };
  return { ...c, idx: i, phaseStart: c.pausedAt ?? now, waiting: false, done: false, jumps: c.jumps + 1 };
}
export const next = (c: Clock, now: number) => goTo(c, c.idx + 1, now);
export const continueWaiting = (c: Clock, now: number) => (c.waiting ? goTo(c, c.idx + 1, now) : c);
export function skipRest(c: Clock, now: number) { return c.phases[c.idx].kind === 'rest' || c.phases[c.idx].kind === 'prep' || c.phases[c.idx].kind === 'warmup' ? next(c, now) : c; }
/** Restart the current round (or, during rest, the round just finished). */
export function restartRound(c: Clock, now: number): Clock {
  let i = c.idx;
  while (i > 0 && c.phases[i].kind !== 'work') i--;
  if (c.phases[i].kind !== 'work') return goTo(c, c.idx, now);
  const x = goTo(c, i, now); x.extra = [...c.extra]; x.extra[i] = 0; return x;
}
/** Previous round: restarts the current round if it is >5 s in, otherwise goes to the round before. */
export function prevRound(c: Clock, now: number): Clock {
  const cur = c.phases[c.idx];
  if (cur.kind === 'work' && phaseElapsed(c, now) > 5) return restartRound(c, now);
  for (let i = c.idx - 1; i >= 0; i--) if (c.phases[i].kind === 'work') return goTo(c, i, now);
  return goTo(c, 0, now);
}
/** Add (+) or remove (−) seconds from the current phase; never below 1 s remaining. */
export function addTime(c: Clock, sec: number, now: number): Clock {
  const rem = remaining(c, now);
  const d = sec < 0 ? Math.max(sec, -(rem - 1)) : sec;
  const extra = [...c.extra]; extra[c.idx] += d;
  return { ...c, extra, waiting: false };
}
export function finishNow(c: Clock, now: number): Clock {
  const x = c.pausedAt != null ? resume(c, now) : c;
  return { ...x, done: true, doneAt: now };
}

// ---------------------------------------------------------------- audio cues

export type CueId = 'start_work' | 'end_work' | 'final' | 'warn30' | 'clap10' | 'count3' | 'count2' | 'count1' | 'start_rest' | 'start_prep' | 'start_warmup' | 'start_cooldown' | 'complete';
export interface CuePrefs { warn30: boolean; warn10: boolean; countWork: boolean }
export interface Cue { id: CueId; phase: number; at: number /* seconds remaining in that phase when it fires */ }

/** Cues of one phase. Start/end gongs are only placed where they don't double up (end of rest = start gong of the next round). */
export function cuesOf(ph: Phase[], i: number, p: CuePrefs): Cue[] {
  const x = ph[i], out: Cue[] = [];
  const nxt = ph[i + 1];
  const add = (id: CueId, a: number) => out.push({ id, phase: i, at: a });
  if (x.kind === 'work') add('start_work', x.dur);
  if (x.kind === 'rest') add('start_rest', x.dur);
  if (x.kind === 'prep') add('start_prep', x.dur);
  if (x.kind === 'warmup') add('start_warmup', x.dur);
  if (x.kind === 'cooldown') add('start_cooldown', x.dur);
  const countdown = x.kind !== 'work' ? !!nxt && (nxt.kind === 'work' || x.kind === 'prep') : p.countWork;
  if (p.warn30 && x.dur >= 45 && x.kind !== 'cooldown') add('warn30', 30);
  if (p.warn10 && x.dur >= 15 && x.kind !== 'cooldown' && (x.kind === 'work' || (nxt && nxt.kind === 'work'))) add('clap10', 10);
  if (countdown && x.dur >= 5 && x.kind !== 'cooldown') { add('count3', 3); add('count2', 2); add('count1', 1); }
  if (x.kind === 'work') add(x.lastWork ? 'final' : 'end_work', 0);
  if (x.kind === 'cooldown') add('complete', 0);
  return out;
}

export interface CueState { fired: Set<string>; lastIdx: number; lastJumps: number }
export const newCueState = (): CueState => ({ fired: new Set(), lastIdx: -1, lastJumps: 0 });

/**
 * Cues due since the previous call. Each cue fires at most once. Cues that are more than `maxLagSec` late (e.g. the
 * phone was locked and the clock jumped ahead) are marked as fired but not returned, so nothing plays late or twice.
 * Going back (previous/restart round) re-arms the cues of the phases that will be played again.
 */
export function dueCues(c: Clock, now: number, st: CueState, p: CuePrefs, maxLagSec = 1.5): Cue[] {
  const out: Cue[] = [];
  const rem = remaining(c, now);
  if (st.lastIdx >= 0 && c.jumps !== st.lastJumps && c.idx <= st.lastIdx) {
    for (const k of [...st.fired]) if (Number(k.split(':')[0]) >= c.idx) st.fired.delete(k);
  }
  if (st.lastIdx >= 0 && c.idx > st.lastIdx) {
    const sinceEnd = Math.max(0, phaseElapsed(c, now)); // previous phase ended when the current one began
    for (let i = st.lastIdx; i < c.idx; i++) {
      for (const q of cuesOf(c.phases, i, p)) {
        const key = `${i}:${q.id}`;
        if (st.fired.has(key)) continue;
        st.fired.add(key);
        const late = i === c.idx - 1 ? sinceEnd + (q.at >= c.phases[i].dur ? durOf(c, i) : q.at) : Infinity;
        if (late <= maxLagSec) out.push(q);
      }
    }
  }
  for (const q of cuesOf(c.phases, c.idx, p)) {
    const key = `${c.idx}:${q.id}`;
    if (st.fired.has(key)) continue;
    const atRem = q.at >= c.phases[c.idx].dur ? durOf(c, c.idx) : q.at;
    if (rem <= atRem + 1e-6) { st.fired.add(key); if (atRem - rem <= maxLagSec) out.push(q); }
  }
  st.lastIdx = c.idx; st.lastJumps = c.jumps;
  return out;
}

// ---------------------------------------------------------------- per-round heart rate

/** A recorded segment in session-active seconds (pauses excluded). */
export interface Mark { kind: PhaseKind; round?: number; start: number; end: number }

export interface RoundHr extends RoundStat { hr30?: number; intensity?: number; missingSec?: number; completed?: boolean }

/**
 * Round statistics from what was actually recorded: average/max HR, HR at end of round, after 30 s rest and at the end
 * of rest, recovery (end of round − end of rest), time in zones, intensity (% of max HR), seconds without HR data.
 */
export function roundStatsFromMarks(samples: Sample[], marks: Mark[], m: ZoneModel, rpe: (number | undefined)[] = []): RoundHr[] {
  const out: RoundHr[] = [];
  const hrIn = (a: number, b: number) => samples.filter(s => s.t >= a && s.t < b && s.hr != null);
  const works = marks.filter(x => x.kind === 'work' && x.end > x.start);
  for (const w of works) {
    const rest = marks.find(x => x.kind === 'rest' && x.round === w.round && x.start >= w.end - 0.5);
    const ws = hrIn(w.start, w.end), hrs = ws.map(s => s.hr!);
    const endHr = ws.length && w.end - ws[ws.length - 1].t <= 5 ? ws[ws.length - 1].hr : undefined;
    let hr30: number | undefined, restEndHr: number | undefined;
    if (rest) {
      const rs = hrIn(rest.start, rest.end);
      const s30 = rs.find(s => s.t >= rest.start + 30);
      hr30 = rest.end - rest.start >= 30 && s30 && s30.t - (rest.start + 30) <= 5 ? s30.hr : undefined;
      restEndHr = rs.length && rest.end - rs[rs.length - 1].t <= 5 ? rs[rs.length - 1].hr : undefined;
    }
    const secs = Math.round(w.end - w.start);
    const covered = new Set(ws.map(s => Math.floor(s.t))).size;
    const avg = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : undefined;
    out.push({
      n: w.round ?? out.length + 1, workSec: secs, restSec: rest ? Math.round(rest.end - rest.start) : 0,
      avgHr: avg, maxHr: hrs.length ? Math.max(...hrs) : undefined, endHr, hr30, restEndHr,
      recovery: endHr != null && restEndHr != null ? endHr - restEndHr : undefined, rpe: rpe[(w.round ?? 1) - 1],
      zoneSec: hrs.length ? timeInZones(samples.filter(s => s.t >= w.start && s.t < w.end), m) : undefined,
      intensity: avg != null ? Math.round((avg / m.max) * 100) : undefined,
      missingSec: hrs.length ? Math.max(0, secs - covered) : undefined,
    });
  }
  return out;
}

/** Totals for the summary, all from recorded marks. */
export function sessionTotals(marks: Mark[]) {
  const sum = (k: PhaseKind) => Math.round(marks.filter(x => x.kind === k).reduce((a, x) => a + (x.end - x.start), 0));
  return { work: sum('work'), rest: sum('rest'), warmup: sum('warmup'), cooldown: sum('cooldown'), prep: sum('prep') };
}

// ---------------------------------------------------------------- presets

export interface TimerPreset { id: string; name: string; sport: string; cfg: TimerConfig; builtIn?: boolean }
const blk = (rounds: number, workSec: number, restSec: number, name = ''): TimerBlock => ({ id: Math.random().toString(36).slice(2, 8), name, rounds, workSec, restSec });
const P = (id: string, sport: string, blocks: TimerBlock[], o: Partial<TimerConfig> = {}): TimerPreset =>
  ({ id, name: id, sport, builtIn: true, cfg: { prepSec: 10, warmupSec: 0, cooldownSec: 0, blockRestSec: 0, autoAdvance: true, blocks, ...o } });

/** Training examples (fully adjustable) — not official competition rules. */
export const BUILTIN_PRESETS: TimerPreset[] = [
  P('amateur', 'boxing', [blk(3, 180, 60)]),
  P('pro', 'boxing', [blk(12, 180, 60)]),
  P('sparring', 'boxing', [blk(8, 180, 60)]),
  P('bag', 'boxing', [blk(10, 180, 30)]),
  P('shadow', 'boxing', [blk(6, 180, 30)]),
  P('mma', 'mma', [blk(5, 300, 60)]),
  P('kickboxing', 'kickboxing', [blk(5, 180, 60)]),
  P('muay_thai', 'muay_thai', [blk(5, 180, 120)]),
  P('hiit', 'hiit', [blk(10, 40, 20)]),
  P('tabata', 'hiit', [blk(8, 20, 10)]),
  P('emom', 'hiit', [blk(10, 60, 0)]),
  P('hyrox', 'hiit', [blk(8, 240, 60)]),
  P('circuit', 'hiit', [blk(3, 45, 15, 'A'), blk(3, 45, 15, 'B'), blk(3, 45, 15, 'C')], { blockRestSec: 90 }),
  P('sprints', 'outdoor_intervals', [blk(8, 30, 90)]),
  P('run_iv', 'outdoor_intervals', [blk(6, 180, 120)]),
  P('bike_iv', 'indoor_ride', [blk(5, 240, 180)]),
  P('footwork', 'boxing', [blk(6, 60, 30)]),
  P('reaction', 'boxing', [blk(6, 45, 30)]),
  P('strength', 'gym', [blk(5, 45, 90)]),
  P('mobility', 'other', [blk(10, 45, 15)]),
  P('custom', 'boxing', [blk(3, 180, 60)]),
];
