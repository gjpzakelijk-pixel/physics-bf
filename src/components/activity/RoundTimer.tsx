'use client';
// Professional round / interval timer: presets, blocks, warm-up/cool-down, synthesised boxing bells and wooden clapper,
// spoken coaching (device TTS), big full-screen display, lock, crash recovery, wake lock and heart rate per round.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  BUILTIN_PRESETS, addTime, advance, buildTimeline, continueWaiting, dueCues, finishNow, fmtClock, newCueState, next, nextPhase, pause, prevRound, progress,
  remaining, restartRound, resume, roundStatsFromMarks, sanitize, sessionElapsed, sessionRemaining, sessionTotals, skipRest, startClock, totalSec,
  type Clock, type Cue, type CueState, type Mark, type Phase, type TimerBlock, type TimerConfig, type TimerPreset,
} from '@/lib/activity/interval';
import { buildActivity } from '@/lib/activity/build';
import { zoneModel, zoneOf } from '@/lib/activity/hr';
import { defaultTimerColors, isCombat, type Activity, type ActivitySport, type Sample, type TimerPrefs } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { Copy, Heart, Lock, Maximize, Minus, Pause, Play, Plus, RotateCcw, SkipForward, ChevronLeft, Trash2, Volume2, VolumeX, X } from '@/ui/icons';
import { Button, Chip, Eyebrow, Segmented, Stepper, cx, inputCls } from '@/ui/primitives';
import { hrHub } from './hrHub';
import { LockOverlay } from './LiveActivity';
import * as A from './timerAudio';
import { setAudioPrefs } from '@/lib/audio/audio';
import { useAudioPrefs } from '../settings/AudioSettings';

const TYPES = ['sparring', 'bag', 'pads', 'shadow', 'technique', 'footwork', 'conditioning', 'circuit'] as const;
const SPORTS: ActivitySport[] = ['boxing', 'kickboxing', 'muay_thai', 'mma', 'hiit', 'outdoor_intervals', 'indoor_ride', 'gym', 'other'];
const REC_KEY = 'physicsbf:timer:v1';
/** Big display: m:ss (no leading zero) so the digits can be as large as possible. */
const bigClock = (s: number) => fmtClock(s).replace(/^0(\d:)/, '$1');
const uid = () => Math.random().toString(36).slice(2, 9);

export function defaultTimerPrefs(sport: ActivitySport = 'boxing', rounds?: { n: number; min: number }): TimerPrefs {
  const base = BUILTIN_PRESETS.find(p => p.id === 'amateur')!;
  const cfg: TimerConfig = { ...base.cfg, blocks: [{ id: uid(), name: '', rounds: rounds?.n ?? 3, workSec: (rounds?.min ?? 3) * 60, restSec: 60 }] };
  return { cfg, presetId: 'amateur', sport, sessionType: 'bag', pack: 'classic', mode: 'both', volume: 0.9, warn30: false, warn10: true, countWork: false,
    spokenCount: false, vibrate: true, mixMusic: false, colors: defaultTimerColors(), presets: [], audioV: 2 };
}

interface Rec { clock: Clock; prefs: TimerPrefs; samples: Sample[]; marks: Mark[]; open: { kind: Phase['kind']; round?: number; start: number } | null; rpe: (number | undefined)[]; startedIso: string; savedAt: number; device?: string }
export function readTimerRecovery(): Rec | null {
  try { const r = JSON.parse(localStorage.getItem(REC_KEY) ?? 'null') as Rec | null; if (!r || Date.now() - r.savedAt > 6 * 3600e3) return null; return r; } catch { return null; }
}
const clearRec = () => { try { localStorage.removeItem(REC_KEY); } catch { /* ignore */ } };

// ------------------------------------------------------------------ setup

export function RoundTimer({ onDone, resumeRec }: { onDone: (a: Activity) => void; resumeRec?: Rec | null }) {
  const { t, locale, state, setActivitySettings } = useApp();
  const p = state.profile!;
  const st = state.activitySettings;
  const ath = p.athlete;
  const initial = useMemo<TimerPrefs>(() => {
    const d = defaultTimerPrefs(ath?.primarySport === 'mma' ? 'mma' : ath?.primarySport === 'kickboxing' ? 'kickboxing' : ath?.primarySport === 'muay_thai' ? 'muay_thai' : 'boxing', ath?.rounds);
    return st.timer ? { ...d, ...st.timer, mixMusic: (st.timer as any).audioV === 2 ? st.timer.mixMusic : false, audioV: 2, colors: { ...d.colors, ...st.timer.colors }, cfg: sanitize(st.timer.cfg) } as TimerPrefs : d;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [pr, setPr] = useState<TimerPrefs>(initial);
  const audio = useAudioPrefs();
  const [running, setRunning] = useState<Rec | null>(resumeRec ?? null);
  const [presetName, setPresetName] = useState('');
  const [showColors, setShowColors] = useState(false);
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
  const set = (x: Partial<TimerPrefs>) => setPr(v => ({ ...v, ...x }));
  const setCfg = (x: Partial<TimerConfig>) => setPr(v => ({ ...v, cfg: { ...v.cfg, ...x }, presetId: v.presetId === 'custom' || v.presetId.startsWith('u_') ? v.presetId : 'custom' }));
  const setBlock = (i: number, x: Partial<TimerBlock>) => setCfg({ blocks: pr.cfg.blocks.map((b, k) => (k === i ? { ...b, ...x } : b)) });
  const phases = useMemo(() => buildTimeline(pr.cfg), [pr.cfg]);
  const presets: TimerPreset[] = [...BUILTIN_PRESETS, ...pr.presets];
  const persist = (v: TimerPrefs) => setActivitySettings({ ...st, timer: v });

  const loadPreset = (x: TimerPreset) => setPr(v => ({ ...v, presetId: x.id, cfg: { ...x.cfg, blocks: x.cfg.blocks.map(b => ({ ...b, id: uid() })), warmupSec: v.cfg.warmupSec, cooldownSec: v.cfg.cooldownSec, prepSec: v.cfg.prepSec },
    sport: (x.sport as ActivitySport) ?? v.sport }));
  const saveAsPreset = () => {
    const name = presetName.trim(); if (!name) return;
    const np: TimerPreset = { id: `u_${uid()}`, name, sport: pr.sport, cfg: pr.cfg };
    const v = { ...pr, presets: [...pr.presets, np], presetId: np.id }; setPr(v); persist(v); setPresetName('');
  };
  const dupPreset = (x: TimerPreset) => { const np = { ...x, id: `u_${uid()}`, builtIn: false, name: `${presetLabel(x)} (2)` }; const v = { ...pr, presets: [...pr.presets, np] }; setPr(v); persist(v); };
  const delPreset = (id: string) => { const v = { ...pr, presets: pr.presets.filter(x => x.id !== id), presetId: pr.presetId === id ? 'custom' : pr.presetId }; setPr(v); persist(v); };
  const presetLabel = (x: TimerPreset) => (x.builtIn ? t(`tm.pre.${x.id}`) : x.name);

  const preview = async (name: A.SoundName) => { await A.unlock(pr.pack, pr.mixMusic); A.setVolume(pr.volume); A.setMuted(false); A.play(pr.pack, name); };
  const previewVoice = async () => { await A.unlock(pr.pack, pr.mixMusic); A.say(t('tm.v.round', { n: 1 }), locale); };

  const start = async () => {
    await A.unlock(pr.pack, pr.mixMusic); A.setVolume(pr.volume); A.setMuted(false);
    persist(pr);
    const now = Date.now();
    setRunning({ clock: startClock(buildTimeline(pr.cfg), now, pr.cfg.autoAdvance), prefs: pr, samples: [], marks: [], open: null, rpe: [], startedIso: new Date(now).toISOString(), savedAt: now, device: hr.name || undefined });
  };

  if (running) return <TimerRun rec={running} resumed={running === resumeRec} onExit={a => { setRunning(null); clearRec(); if (a) onDone(a); }} />;

  const blk = pr.cfg.blocks;
  return (
    <div className="space-y-5 pb-4">
      <div>
        <Eyebrow className="mb-2">{t('tm.presets')}</Eyebrow>
        <div className="flex flex-wrap gap-1.5">{presets.map(x => (
          <Chip key={x.id} active={pr.presetId === x.id} onClick={() => loadPreset(x)} className="h-9 text-[12.5px]">{presetLabel(x)}</Chip>
        ))}</div>
        <p className="text-[11px] text-mute mt-2">{t('tm.presets_note')}</p>
        {pr.presetId !== 'custom' && <div className="flex gap-2 mt-2">
          <button className="text-[12px] text-white/70 inline-flex items-center gap-1" onClick={() => { const x = presets.find(q => q.id === pr.presetId); if (x) dupPreset(x); }}><Copy size={13} />{t('tm.duplicate')}</button>
          {pr.presetId.startsWith('u_') && <button className="text-[12px] text-red-300 inline-flex items-center gap-1" onClick={() => delPreset(pr.presetId)}><Trash2 size={13} />{t('tm.delete')}</button>}
        </div>}
      </div>

      <div>
        <Eyebrow className="mb-2">{t('tm.sport')}</Eyebrow>
        <select value={pr.sport} onChange={e => set({ sport: e.target.value as ActivitySport })} className={cx(inputCls, 'h-11')}>
          {SPORTS.map(s => <option key={s} value={s}>{t(`tm.sp.${s}`)}</option>)}
        </select>
        {isCombat(pr.sport) && <div className="flex flex-wrap gap-1.5 mt-2">{TYPES.map(x => <Chip key={x} active={pr.sessionType === x} onClick={() => set({ sessionType: x })} className="h-8 text-[12px]">{t(`act.cb_type.${x}`)}</Chip>)}</div>}
        {pr.sessionType === 'sparring' && isCombat(pr.sport) && <p className="text-[11.5px] text-amber-200 mt-2">{t('act.cb_spar_warn')}</p>}
      </div>

      <div className="space-y-3">
        {blk.map((b, i) => (
          <div key={b.id} className="rounded-2xl bg-graphite/60 border border-line p-3 space-y-2">
            {blk.length > 1 && <div className="flex items-center gap-2">
              <input value={b.name} onChange={e => setBlock(i, { name: e.target.value })} placeholder={t('tm.block_name', { n: i + 1 })} className={cx(inputCls, 'h-9 text-[13px]')} />
              <button aria-label={t('tm.delete')} onClick={() => setCfg({ blocks: blk.filter((_, k) => k !== i) })} className="size-9 grid place-items-center rounded-full bg-graphite"><Trash2 size={15} /></button>
            </div>}
            <Row label={t('tm.rounds')}><Stepper value={b.rounds} min={1} max={99} onChange={v => setBlock(i, { rounds: v })} /></Row>
            <Row label={t('tm.work')}><TimeInput value={b.workSec} min={5} onChange={v => setBlock(i, { workSec: v })} /></Row>
            <Row label={t('tm.rest')}><TimeInput value={b.restSec} min={0} onChange={v => setBlock(i, { restSec: v })} /></Row>
          </div>
        ))}
        <div className="flex items-center justify-between">
          <button className="text-[13px] text-lime inline-flex items-center gap-1" onClick={() => setCfg({ blocks: [...blk, { id: uid(), name: '', rounds: 3, workSec: 45, restSec: 15 }] })}><Plus size={14} />{t('tm.add_block')}</button>
          {blk.length > 1 && <div className="flex items-center gap-2 text-[12.5px] text-white/70">{t('tm.block_rest')}<TimeInput small value={pr.cfg.blockRestSec} min={0} onChange={v => setCfg({ blockRestSec: v })} /></div>}
        </div>
      </div>

      <div className="space-y-2">
        <Row label={t('tm.prep')}><TimeInput value={pr.cfg.prepSec} min={0} max={600} onChange={v => setCfg({ prepSec: v })} /></Row>
        <OptTime label={t('tm.warmup')} value={pr.cfg.warmupSec} def={300} onChange={v => setCfg({ warmupSec: v })} t={t} />
        <OptTime label={t('tm.cooldown')} value={pr.cfg.cooldownSec} def={300} onChange={v => setCfg({ cooldownSec: v })} t={t} />
        <Switch on={pr.cfg.autoAdvance} label={t('tm.auto')} onClick={() => setCfg({ autoAdvance: !pr.cfg.autoAdvance })} />
      </div>

      <div className="rounded-2xl bg-lime/10 border border-lime/30 p-3 text-center">
        <div className="font-display text-4xl font-bold tabular-nums">{fmtClock(totalSec(phases))}</div>
        <div className="text-[12px] text-white/70">{t('tm.total', { r: phases.filter(x => x.kind === 'work').length, rs: phases.filter(x => x.kind === 'rest').length })}</div>
      </div>

      <div className="space-y-3">
        <Eyebrow>{t('tm.sound')}</Eyebrow>
        <Segmented value={pr.mode} onChange={v => set({ mode: v })} options={(['sounds', 'both', 'voice'] as const).map(v => ({ value: v, label: t(`tm.mode.${v}`) }))} />
        {pr.mode !== 'voice' && <>
          <Segmented value={pr.pack} onChange={v => set({ pack: v })} options={(['classic', 'fight', 'digital'] as const).map(v => ({ value: v, label: t(`tm.pack.${v}`) }))} />
          <div className="flex flex-wrap gap-1.5">{(['start_long', 'bell', 'clap3', 'tick', 'warn', 'bell3'] as A.SoundName[]).map(n => (
            <Chip key={n} className="h-8 text-[12px]" onClick={() => preview(n)} icon={<Play size={11} fill="currentColor" />}>{t(`tm.snd.${n}`)}</Chip>
          ))}</div>
        </>}
        {pr.mode !== 'sounds' && <Chip className="h-8 text-[12px]" onClick={previewVoice} icon={<Play size={11} fill="currentColor" />}>{t('tm.snd.voice')}</Chip>}
        {pr.mode !== 'sounds' && !A.speechSupported() && <p className="text-[12px] text-amber-200">{t('tm.no_speech')}</p>}
        <Row label={t('tm.volume')}><input type="range" min={0} max={1} step={0.05} value={pr.volume} onChange={e => { set({ volume: +e.target.value }); A.setVolume(+e.target.value); }} className="w-40 accent-[#8ED1FC]" /></Row>
        <Switch on={pr.warn30} label={t('tm.warn30')} onClick={() => set({ warn30: !pr.warn30 })} />
        <Switch on={pr.warn10} label={t('tm.warn10')} onClick={() => set({ warn10: !pr.warn10 })} />
        <Switch on={pr.countWork} label={t('tm.count_work')} onClick={() => set({ countWork: !pr.countWork })} />
        {pr.mode !== 'sounds' && <Switch on={pr.spokenCount} label={t('tm.spoken_count')} onClick={() => set({ spokenCount: !pr.spokenCount })} />}
        {A.vibrateSupported() ? <Switch on={pr.vibrate} label={t('tm.vibrate')} onClick={() => set({ vibrate: !pr.vibrate })} /> : <p className="text-[11.5px] text-mute">{t('tm.no_vibrate')}</p>}
        <Switch on={audio.allowMusic} label={t('tm.mix')} onClick={() => setAudioPrefs({ allowMusic: !audio.allowMusic })} />
        <p className="text-[11.5px] text-mute">{t('tm.music_note')}</p>
        <Button variant="soft" size="sm" onClick={() => preview('bell')}><Volume2 size={15} />{t('tm.test')}</Button>
        <p className="text-[11.5px] text-mute">{t('tm.bt_audio_note')}</p>
        <p className="text-[11.5px] text-white/60">{t('tm.no_sound_help')}</p>
      </div>

      <div>
        <button className="text-[13px] text-white/80 underline underline-offset-4" onClick={() => setShowColors(v => !v)}>{t('tm.colors')}</button>
        {showColors && <div className="grid grid-cols-3 gap-2 mt-2">{(Object.keys(pr.colors) as (keyof TimerPrefs['colors'])[]).map(k => (
          <label key={k} className="flex flex-col items-center gap-1 text-[11px] text-white/70">
            <input type="color" value={pr.colors[k]} onChange={e => set({ colors: { ...pr.colors, [k]: e.target.value } })} className="w-full h-10 rounded-xl bg-transparent border border-line" />{t(`tm.ph.${k}`)}
          </label>
        ))}<button className="col-span-3 text-[12px] text-white/60" onClick={() => set({ colors: defaultTimerColors() })}>{t('tm.reset_colors')}</button></div>}
      </div>

      <div className="flex gap-2">
        <input value={presetName} onChange={e => setPresetName(e.target.value)} placeholder={t('tm.preset_name')} className={cx(inputCls, 'h-11 text-[14px]')} />
        <Button variant="soft" onClick={saveAsPreset} disabled={!presetName.trim()}>{t('tm.save_preset')}</Button>
      </div>

      <div className="rounded-2xl bg-graphite/60 border border-line p-3 text-[13px] flex items-center gap-2">
        <Heart size={16} className={hr.bpm ? 'text-red-400' : 'text-mute'} />
        {hr.bpm ? <span>{hr.name} · <b>{hr.bpm}</b> bpm</span>
          : hrHub.supported() ? <button className="text-lime" onClick={() => hrHub.connect()}>{t('act.scan')}</button> : <span className="text-mute">{t('tm.no_hr')}</span>}
      </div>

      <Button size="lg" className="w-full h-16 text-lg" onClick={start}><Play size={20} fill="currentColor" />{t('tm.start')}</Button>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-[13px] text-white/80">{label}</span>{children}</div>;
}
function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="w-full flex items-center justify-between gap-3 py-1 text-left">
      <span className="text-[13px] text-white/85">{label}</span>
      <span className={cx('w-11 h-6 rounded-full p-0.5 transition shrink-0', on ? 'bg-lime' : 'bg-white/15')}><span className={cx('block size-5 rounded-full bg-white transition', on && 'translate-x-5')} /></span>
    </button>
  );
}
/** mm:ss input with ± steps; free typing allowed. */
function TimeInput({ value, onChange, min = 0, max = 99 * 60 + 59, small }: { value: number; onChange: (v: number) => void; min?: number; max?: number; small?: boolean }) {
  const [txt, setTxt] = useState(fmtClock(value));
  useEffect(() => setTxt(fmtClock(value)), [value]);
  const commit = (s: string) => {
    const m = s.trim().match(/^(\d{1,4})(?::(\d{1,2}))?$/);
    const v = m ? (m[2] != null ? +m[1] * 60 + +m[2] : +m[1] * (s.includes(':') ? 60 : 1)) : value;
    onChange(Math.min(max, Math.max(min, v))); setTxt(fmtClock(Math.min(max, Math.max(min, v))));
  };
  const step = value >= 120 ? 15 : 5;
  return (
    <div className="flex items-center gap-1.5">
      {!small && <button type="button" aria-label="-" onClick={() => onChange(Math.max(min, value - step))} className="size-9 rounded-full bg-graphite border border-line grid place-items-center"><Minus size={14} /></button>}
      <input inputMode="numeric" value={txt} onChange={e => setTxt(e.target.value)} onBlur={e => commit(e.target.value)} onKeyDown={e => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        className={cx('text-center font-display font-bold tabular-nums bg-graphite border border-line rounded-xl outline-none focus:border-lime/70', small ? 'w-16 h-8 text-[15px]' : 'w-20 h-10 text-xl')} />
      {!small && <button type="button" aria-label="+" onClick={() => onChange(Math.min(max, value + step))} className="size-9 rounded-full bg-graphite border border-line grid place-items-center"><Plus size={14} /></button>}
    </div>
  );
}
function OptTime({ label, value, def, onChange, t }: { label: string; value: number; def: number; onChange: (v: number) => void; t: (k: string) => string }) {
  return (
    <div className="space-y-1.5">
      <Switch on={value > 0} label={label} onClick={() => onChange(value > 0 ? 0 : def)} />
      {value > 0 && <div className="flex justify-end"><TimeInput value={value} min={10} onChange={onChange} /></div>}
      {!value && <span className="sr-only">{t('tm.off')}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ running

function TimerRun({ rec, resumed, onExit }: { rec: Rec; resumed: boolean; onExit: (a: Activity | null) => void }) {
  const { t, locale, state } = useApp();
  const p = state.profile!;
  const pr = rec.prefs;
  const [clock, setClock] = useState<Clock>(() => advance(rec.clock, Date.now()));
  const [now, setNow] = useState(Date.now());
  const [locked, setLocked] = useState(false);
  const [muted, setMuted] = useState(A.isMuted());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [rpe, setRpe] = useState<(number | undefined)[]>(rec.rpe);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
  const zones = useMemo(() => zoneModel(state.activitySettings.hr, p.age), [state.activitySettings.hr, p.age]);
  const clockRef = useRef(clock); clockRef.current = clock;
  const samples = useRef<Sample[]>(rec.samples);
  const marks = useRef<Mark[]>(rec.marks);
  const open = useRef<Rec['open']>(rec.open);
  const lastSec = useRef(-1);
  const cueSt = useRef<CueState>(newCueState());
  const ended = useRef(false);
  const wake = useRef<any>(null);
  const rpeRef = useRef(rpe); rpeRef.current = rpe;
  const hadHr = useRef(false);

  // resuming: don't replay cues of the current phase that already passed
  useEffect(() => { if (!resumed) return; const c = advance(rec.clock, Date.now()); dueCues(c, Date.now(), cueSt.current, pr, 0); if (A.audioState() !== 'running') setAudioBlocked(true); }, []); // eslint-disable-line

  const phase = clock.phases[clock.idx];
  const say = (k: string, params?: Record<string, string | number>, delay = 0) => { if (pr.mode !== 'sounds') A.say(t(k, params), locale, delay); };

  const fire = (cues: Cue[], c: Clock) => {
    const sound = pr.mode !== 'voice';
    let delay = 0;
    for (const q of cues) {
      const ph = c.phases[q.phase];
      const s = A.soundOf(q.id);
      const isCount = q.id === 'count3' || q.id === 'count2' || q.id === 'count1';
      if (isCount && pr.mode !== 'sounds' && pr.spokenCount) { say(`tm.v.${q.id}`); continue; }
      if (sound && s) { A.play(pr.pack, s); delay = s === 'tick' || s === 'blip' ? 0.2 : s === 'clap3' || s === 'warn' ? 0.8 : 0.9; }
      if (pr.vibrate) A.vibrate(q.id === 'start_work' || q.id === 'end_work' || q.id === 'final' ? [400, 120, 400] : isCount ? 80 : q.id === 'clap10' ? [60, 60, 60, 60, 60] : 0);
      const d = sound ? delay : 0;
      switch (q.id) {
        case 'start_prep': say('tm.v.ready', undefined, d); break;
        case 'start_warmup': say('tm.v.warmup', { m: Math.round(ph.dur / 60) }, d); break;
        case 'start_work': say(ph.lastWork && (ph.totalRounds ?? 0) > 1 ? 'tm.v.final_round' : 'tm.v.round', { n: ph.round ?? 1 }, d); break;
        case 'end_work': { const nx = c.phases[q.phase + 1]; say(nx?.kind === 'rest' ? 'tm.v.end_rest' : 'tm.v.end', { r: restWords(nx?.dur ?? 0) }, d); break; }
        case 'warn30': say(ph.kind === 'work' ? 'tm.v.30' : 'tm.v.30', undefined, d); break;
        case 'clap10': say(ph.kind === 'work' ? 'tm.v.10' : 'tm.v.10_next', undefined, d); break;
        case 'final': say(c.phases[q.phase + 1]?.kind === 'cooldown' ? 'tm.v.final_cool' : 'tm.v.complete', undefined, sound ? 2.2 : 0); break;
        case 'start_cooldown': if (!cues.some(x => x.id === 'final')) say('tm.v.cooldown', undefined, d); break;
        case 'complete': say('tm.v.complete', undefined, d); break;
        default: if (isCount && !sound && pr.mode === 'voice') say(`tm.v.${q.id}`);
      }
    }
  };
  const restWords = (s: number) => (s % 60 === 0 ? t(s === 60 ? 'tm.v.min1' : 'tm.v.minN', { n: s / 60 }) : t('tm.v.secN', { n: s }));

  /** Close/open phase marks and record heart rate once per active second. */
  const record = (c: Clock, at: number) => {
    const act = sessionElapsed(c, at);
    const ph = c.phases[c.idx];
    if (!open.current || open.current.kind !== ph.kind || open.current.round !== ph.round || (c.done && open.current)) {
      if (open.current) marks.current.push({ ...open.current, end: act });
      open.current = c.done ? null : { kind: ph.kind, round: ph.round, start: act };
    }
    const sec = Math.floor(act);
    if (!c.done && c.pausedAt == null && !c.waiting && sec !== lastSec.current) {
      lastSec.current = sec;
      const h = hrHub.get().bpm;
      if (h != null) { samples.current.push({ t: sec, hr: h }); hadHr.current = true; }
    }
  };

  const save = (c: Clock) => {
    try { localStorage.setItem(REC_KEY, JSON.stringify({ ...rec, clock: c, samples: samples.current, marks: marks.current, open: open.current, rpe: rpeRef.current, savedAt: Date.now() } satisfies Rec)); } catch { /* storage full */ }
  };

  // main loop — timestamps decide, the interval only polls
  useEffect(() => {
    const tick = () => {
      const n = Date.now();
      let c = advance(clockRef.current, n);
      if (c !== clockRef.current) setClock(c);
      fire(dueCues(c, n, cueSt.current, pr), c);
      record(c, n);
      setNow(n);
      if (!c.done && pr.mode !== 'voice' && !A.isMuted()) setAudioBlocked(A.audioState() !== 'running');
      if (c.done && !ended.current) { ended.current = true; finish(c, false); }
    };
    const iv = setInterval(tick, 100);
    const sv = setInterval(() => save(clockRef.current), 3000);
    const vis = () => { if (document.visibilityState === 'hidden') save(clockRef.current); else { tick(); reqWake(); } };
    document.addEventListener('visibilitychange', vis);
    // any tap on the timer re-activates audio that iOS suspended (calls, Siri, background, PWA bugs)
    const tap = () => { if (A.audioState() !== 'running') A.unlock(pr.pack, pr.mixMusic).then(() => A.setVolume(pr.volume)); };
    document.addEventListener('pointerdown', tap, true);
    tick();
    return () => { clearInterval(iv); clearInterval(sv); document.removeEventListener('visibilitychange', vis); document.removeEventListener('pointerdown', tap, true); A.release(); };
  }, []); // eslint-disable-line

  useEffect(() => { const h = (e: BeforeUnloadEvent) => { save(clockRef.current); e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, []); // eslint-disable-line
  const reqWake = async () => { try { if (!wake.current && (navigator as any).wakeLock) { wake.current = await (navigator as any).wakeLock.request('screen'); wake.current.addEventListener?.('release', () => { wake.current = null; }); } } catch { /* not allowed */ } };
  useEffect(() => { reqWake(); return () => { try { wake.current?.release(); } catch { /* ignore */ } }; }, []);

  const act = (f: (c: Clock, n: number) => Clock) => { const n = Date.now(); const c = f(clockRef.current, n); clockRef.current = c; setClock(c); fire(dueCues(c, n, cueSt.current, pr), c); record(c, n); save(c); };

  function finish(c: Clock, early: boolean) {
    const n = Date.now();
    const cc = c.done ? c : finishNow(c, n);
    record(cc, n);
    // keep the last attempt of every round (a restarted round replaces the partial one)
    const raw = marks.current.filter(m => m.end - m.start >= 1);
    const ms = raw.filter((m, i) => m.round == null || !raw.slice(i + 1).some(x => x.kind === m.kind && x.round === m.round)).sort((a, b) => a.start - b.start);
    const tot = sessionTotals(ms);
    const rounds = roundStatsFromMarks(samples.current, ms, zones, rpeRef.current);
    const planned = c.phases.filter(x => x.kind === 'work').length;
    const completed = ms.filter(m => m.kind === 'work').filter(m => { const i = c.phases.findIndex(x => x.kind === 'work' && x.round === m.round); return i >= 0 && m.end - m.start >= Math.max(1, c.phases[i].dur + c.extra[i]) - 1; }).length;
    const durationSec = Math.round(sessionElapsed(cc, n));
    const a = buildActivity({ sport: pr.sport, startedAt: rec.startedIso, source: hadHr.current ? 'ble' : 'app', samples: samples.current, weightKg: p.weightKg, locale, device: rec.device || hrHub.get().name || undefined, durationSec });
    a.durationSec = durationSec; a.movingSec = tot.work;
    // MET estimate (Compendium of Physical Activities), work at sport MET, rest/warm-up/cool-down at light MET — labelled as estimated
    const met = isCombat(pr.sport) ? (pr.sessionType === 'sparring' || pr.sessionType === 'pads' || pr.sessionType === 'conditioning' ? 7.8 : 5.5) : pr.sport === 'hiit' ? 8 : pr.sport === 'outdoor_intervals' ? 9.8 : pr.sport === 'indoor_ride' ? 8.8 : pr.sport === 'gym' ? 5 : 4;
    a.calories = Math.round(p.weightKg * ((met * tot.work) + 2.5 * (tot.rest + tot.warmup + tot.cooldown + tot.prep)) / 3600); a.caloriesQuality = 'estimated';
    const b0 = pr.cfg.blocks[0];
    a.combat = { type: isCombat(pr.sport) ? pr.sessionType : pr.presetId, rounds: planned, roundSec: b0.workSec, restSec: b0.restSec, planned, completed, endedEarly: early,
      warmupSec: tot.warmup, cooldownSec: tot.cooldown, workSec: tot.work, restTotalSec: tot.rest, preset: pr.presetId.startsWith('u_') ? pr.presets.find(x => x.id === pr.presetId)?.name : pr.presetId,
      blocks: pr.cfg.blocks.length > 1 ? pr.cfg.blocks.map(b => ({ name: b.name, rounds: b.rounds, workSec: b.workSec, restSec: b.restSec })) : undefined };
    a.rounds = rounds;
    const r = rpeRef.current.filter((x): x is number => x != null); if (r.length) a.rpe = Math.round(r.reduce((x, y) => x + y, 0) / r.length);
    const pre = BUILTIN_PRESETS.find(x => x.id === pr.presetId);
    a.name = isCombat(pr.sport) ? `${t(`act.cb_type.${pr.sessionType}`)} · ${completed}/${planned} × ${fmtClock(b0.workSec)}` : `${pre ? t(`tm.pre.${pre.id}`) : t(`tm.sp.${pr.sport}`)} · ${completed}/${planned}`;
    try { wake.current?.release(); } catch { /* ignore */ }
    clearRec();
    onExit(a);
  }

  const rem = remaining(clock, now);
  const color = clock.done ? pr.colors.cooldown : phase.kind === 'work' && rem <= 10 && rem > 0 ? pr.colors.last10 : pr.colors[phase.kind];
  const nx = nextPhase(clock);
  const z = hr.bpm ? zoneOf(hr.bpm, zones) : null;
  const paused = clock.pausedAt != null;
  const phaseLabel = (ph: Phase) => ph.kind === 'work' ? (ph.lastWork && (ph.totalRounds ?? 0) > 1 ? t('tm.ph.final') : t('tm.ph.work')) : t(`tm.ph.${ph.kind}`);
  const curRound = phase.round ?? 0;
  const canFs = typeof document !== 'undefined' && !!(document as any).fullscreenEnabled;
  const fs = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch { /* unsupported */ } };

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-hidden select-none" role="dialog" aria-modal="true" style={{ backgroundColor: '#0A0A0A', backgroundImage: `radial-gradient(120% 80% at 50% 30%, ${color}38, #0A0A0A 70%)` }}>
      <div className="h-full max-w-[1100px] mx-auto px-5 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),12px)] flex flex-col landscape:grid landscape:grid-cols-[1.4fr_1fr] landscape:gap-6 landscape:items-center">
        <div className="flex-1 flex flex-col justify-center min-h-0">
          <div className="flex items-center justify-between">
            <div className="text-[15px] font-bold uppercase tracking-[0.14em]" style={{ color }}>{paused ? t('tm.paused') : clock.waiting ? t('tm.waiting') : phaseLabel(phase)}</div>
            <div className="text-[15px] font-semibold text-white/80">{curRound ? t('tm.round_of', { n: curRound, m: phase.totalRounds ?? 0 }) : ''}</div>
          </div>
          {phase.block != null && pr.cfg.blocks.length > 1 && <div className="text-[13px] text-white/60">{pr.cfg.blocks[phase.block].name || t('tm.block_name', { n: phase.block + 1 })} · {phase.blockRound}/{pr.cfg.blocks[phase.block].rounds}</div>}
          <div className="font-display font-bold tabular-nums leading-[0.9] text-center my-3 whitespace-nowrap text-[min(34vw,40vh,320px)] landscape:text-[min(19vw,52vh,320px)]" style={{ color }}>{bigClock(rem)}</div>
          <div className="h-2.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${progress(clock, now) * 100}%`, background: color }} /></div>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
            <Mini label={t('tm.elapsed')} v={fmtClock(sessionElapsed(clock, now))} />
            <Mini label={t('tm.remaining')} v={fmtClock(sessionRemaining(clock, now))} />
            <Mini label={t('tm.next')} v={nx ? `${phaseLabel(nx)} ${fmtClock(nx.dur)}` : '—'} small />
          </div>
          <div className="mt-3 flex items-center justify-center gap-3 text-[15px]">
            <Heart size={18} className={hr.bpm ? 'text-red-400' : 'text-mute'} />
            {hr.bpm ? <><b className="font-display text-2xl tabular-nums">{hr.bpm}</b><span className="text-white/60">bpm</span>{z && <span className="px-2 py-0.5 rounded-full bg-white/10 text-[12px]">Z{z}</span>}</>
              : <span className="text-white/55 text-[13px]">{hr.status === 'reconnecting' ? t('tm.hr_lost') : hr.status === 'connected' ? t('tm.hr_wait') : t('tm.hr_none')}</span>}
          </div>
          {audioBlocked && <button onClick={async () => { await A.unlock(pr.pack, pr.mixMusic); A.setVolume(pr.volume); setAudioBlocked(false); }} className="mt-3 mx-auto px-4 py-2 rounded-full bg-amber-300 text-ink text-[13px] font-semibold">{t('tm.tap_sound')}</button>}
        </div>

        <div className="shrink-0 space-y-3 pt-3">
          {phase.kind === 'rest' && phase.round && !paused && (
            <div className="text-center">
              <div className="text-[12px] text-white/60 mb-1">{t('act.cb_rpe', { n: phase.round })}</div>
              <div className="flex justify-center gap-1">{[4, 5, 6, 7, 8, 9, 10].map(v => (
                <button key={v} onClick={() => setRpe(r => { const x = [...r]; x[phase.round! - 1] = v; return x; })} className={cx('size-9 rounded-full text-[13px] font-semibold', rpe[phase.round! - 1] === v ? 'bg-white text-ink' : 'bg-white/10')}>{v}</button>
              ))}</div>
            </div>
          )}
          {clock.waiting && <Button size="lg" className="w-full h-16 text-lg" onClick={() => act(continueWaiting)}><SkipForward size={20} />{t('tm.continue')}</Button>}
          <div className="grid grid-cols-5 gap-2">
            <Ctl label={t('tm.c.prev')} onClick={() => act(prevRound)}><ChevronLeft size={20} /></Ctl>
            <Ctl label={t('tm.c.restart')} onClick={() => act(restartRound)}><RotateCcw size={18} /></Ctl>
            <Ctl label="−10 s" onClick={() => act((c, n) => addTime(c, -10, n))}><span className="font-semibold text-[13px]">−10</span></Ctl>
            <Ctl label="+10 s" onClick={() => act((c, n) => addTime(c, 10, n))}><span className="font-semibold text-[13px]">+10</span></Ctl>
            <Ctl label={phase.kind === 'rest' ? t('tm.c.skip_rest') : t('tm.c.next')} onClick={() => act(phase.kind === 'rest' ? skipRest : next)}><SkipForward size={18} /></Ctl>
          </div>
          <div className="grid grid-cols-[1fr_2fr_1fr] gap-2 items-center">
            <Ctl label={muted ? t('tm.c.unmute') : t('tm.c.mute')} onClick={() => { A.setMuted(!muted); setMuted(!muted); }}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</Ctl>
            <button onClick={() => act((c, n) => (c.pausedAt != null ? resume(c, n) : pause(c, n)))} className="h-16 rounded-full font-semibold text-lg flex items-center justify-center gap-2 text-ink" style={{ background: color }}>
              {paused ? <><Play size={20} fill="currentColor" />{t('act.resume')}</> : <><Pause size={20} />{t('act.pause')}</>}
            </button>
            <Ctl label={t('act.lock')} onClick={() => setLocked(true)}><Lock size={18} /></Ctl>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setConfirmEnd(true)} className="flex-1 h-11 rounded-full bg-white/[0.06] border border-line text-[13.5px] text-white/80 inline-flex items-center justify-center gap-1.5"><X size={15} />{t('tm.end')}</button>
            {canFs && <button onClick={fs} aria-label={t('tm.fullscreen')} className="h-11 px-4 rounded-full bg-white/[0.06] border border-line"><Maximize size={16} /></button>}
          </div>
        </div>
      </div>

      {confirmEnd && (
        <div className="fixed inset-0 z-[65] bg-black/80 grid place-items-center px-8">
          <div className="w-full max-w-[360px] rounded-3xl bg-coal border border-line p-5 space-y-3 text-center">
            <div className="font-display uppercase font-bold text-2xl">{t('tm.end_q')}</div>
            <p className="text-[13px] text-white/70">{t('tm.end_sub')}</p>
            <Button className="w-full" onClick={() => { setConfirmEnd(false); ended.current = true; finish(clockRef.current, true); }}>{t('tm.end_save')}</Button>
            <Button variant="ghost" className="w-full" onClick={() => setConfirmEnd(false)}>{t('tm.end_cancel')}</Button>
            <button className="text-[12px] text-red-300" onClick={() => { ended.current = true; clearRec(); try { wake.current?.release(); } catch { /* ignore */ } onExit(null); }}>{t('tm.end_discard')}</button>
          </div>
        </div>
      )}
      {locked && <LockOverlay t={t} onUnlock={() => setLocked(false)} big={[fmtClock(rem), curRound ? t('tm.round_of', { n: curRound, m: phase.totalRounds ?? 0 }) : phaseLabel(phase)]} />}
    </div>,
    document.body,
  );
}

function Mini({ label, v, small }: { label: string; v: string; small?: boolean }) {
  return <div className="rounded-2xl bg-white/[0.05] py-2 px-1"><div className={cx('font-display font-bold tabular-nums leading-none', small ? 'text-[15px]' : 'text-2xl')}>{v}</div><div className="text-[10px] text-white/55 uppercase tracking-wide mt-1">{label}</div></div>;
}
function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className="h-14 rounded-2xl bg-white/[0.07] border border-line flex flex-col items-center justify-center gap-0.5 active:scale-95 transition">{children}<span className="text-[9.5px] text-white/55 leading-none">{label}</span></button>;
}
