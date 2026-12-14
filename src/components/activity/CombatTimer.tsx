'use client';
// Boxing / combat round timer: configurable rounds, sounds + vibration (where supported), heart rate per round from a
// chest strap, RPE per round, saved as an activity with round statistics and HR recovery between rounds.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { buildActivity } from '@/lib/activity/build';
import { roundStats, zoneModel, zoneOf } from '@/lib/activity/hr';
import type { Activity, ActivitySport, Sample } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { Play, Pause } from '@/ui/icons';
import { Button, Chip, Eyebrow, Segmented, Stepper, cx } from '@/ui/primitives';
import { hrHub } from './hrHub';
import { beep, speak, unlockAudio } from '../performance/sound';

const TYPES = ['sparring', 'bag', 'pads', 'shadow', 'technique', 'footwork', 'conditioning', 'circuit'] as const;

export function CombatTimer({ onDone }: { onDone: (a: Activity) => void }) {
  const { t, locale, state } = useApp();
  const p = state.profile!;
  const r0 = p.athlete?.rounds ?? { n: 3, min: 3 };
  const [sport, setSport] = useState<ActivitySport>(['kickboxing', 'muay_thai'].includes(p.athlete?.primarySport ?? '') ? 'kickboxing' : p.athlete?.primarySport === 'mma' ? 'mma' : 'boxing');
  const [type, setType] = useState<(typeof TYPES)[number]>('bag');
  const [rounds, setRounds] = useState(r0.n);
  const [roundMin, setRoundMin] = useState(r0.min);
  const [rest, setRest] = useState(60);
  const [target, setTarget] = useState<'easy' | 'moderate' | 'hard'>('moderate');
  const [format, setFormat] = useState('');
  const [phase, setPhase] = useState<'setup' | 'prep' | 'work' | 'rest' | 'done'>('setup');
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(1);
  const [left, setLeft] = useState(10);
  const [rpe, setRpe] = useState<(number | undefined)[]>([]);
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
  const zones = useMemo(() => zoneModel(state.activitySettings.hr, p.age), [state.activitySettings.hr, p.age]);
  const samples = useRef<Sample[]>([]);
  const elapsed = useRef(0);
  const startedAt = useRef('');
  const vib = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* iOS: not supported */ } };

  useEffect(() => {
    if (phase === 'setup' || phase === 'done' || paused) return;
    const iv = setInterval(() => {
      if (phase !== 'prep') { elapsed.current += 1; const h = hrHub.get().bpm; samples.current.push({ t: elapsed.current, hr: h ?? undefined }); }
      setLeft(l => {
        if (l === 11 && phase === 'work') { beep(1200, 120); beep(1200, 120); }       // 10-second warning (clapper)
        if (l > 1) { if (l <= 4) beep(700, 80); return l - 1; }
        if (phase === 'prep') { setPhase('work'); beep(880, 700, 0.5); vib(500); speak(t('act.cb_round', { n: 1 }), locale); return roundMin * 60; }
        if (phase === 'work') {
          beep(500, 900, 0.5); vib([300, 150, 300]);
          if (round >= rounds) { setPhase('done'); return 0; }
          setPhase('rest'); speak(t('act.cb_rest'), locale); return rest;
        }
        setRound(r => r + 1); setPhase('work'); beep(880, 700, 0.5); vib(500); speak(t('act.cb_round', { n: round + 1 }), locale); return roundMin * 60;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [phase, paused, round, rounds, rest, roundMin, locale, t]);

  const finish = () => {
    const a = buildActivity({ sport, startedAt: startedAt.current, source: samples.current.some(s => s.hr) ? 'ble' : 'app', samples: samples.current, weightKg: p.weightKg, locale,
      device: hr.name || undefined, durationSec: elapsed.current });
    a.combat = { type, rounds, roundSec: roundMin * 60, restSec: rest, target, format: format || undefined };
    a.rounds = roundStats(samples.current, rounds, roundMin * 60, rest, zones, rpe);
    const r = rpe.filter((x): x is number => x != null); if (r.length) a.rpe = Math.round(r.reduce((x, y) => x + y, 0) / r.length);
    a.name = `${t(`act.cb_type.${type}`)} · ${rounds}×${roundMin} min`;
    onDone(a);
  };

  if (phase === 'setup') return (
    <div className="space-y-4">
      <Segmented value={sport} onChange={setSport} options={(['boxing', 'kickboxing', 'mma'] as const).map(v => ({ value: v, label: v === 'mma' ? 'MMA' : t(`act.sp.${v}`) }))} />
      <div><Eyebrow className="mb-2">{t('act.cb_form')}</Eyebrow><div className="flex flex-wrap gap-2">{TYPES.map(x => <Chip key={x} active={type === x} onClick={() => setType(x)}>{t(`act.cb_type.${x}`)}</Chip>)}</div></div>
      {type === 'sparring' && <p className="text-[12.5px] text-amber-200">{t('act.cb_spar_warn')}</p>}
      <div className="space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>{t('act.cb_rounds')}</Eyebrow><Stepper value={rounds} min={1} max={15} onChange={setRounds} /></div>
        <div className="flex items-center justify-between"><Eyebrow>{t('act.cb_min')}</Eyebrow><Stepper value={roundMin} min={1} max={5} onChange={setRoundMin} /></div>
        <div className="flex items-center justify-between"><Eyebrow>{t('act.cb_rest_s')}</Eyebrow><Stepper value={rest} min={15} max={180} step={15} onChange={setRest} /></div>
      </div>
      <div><Eyebrow className="mb-2">{t('act.cb_target')}</Eyebrow><Segmented value={target} onChange={setTarget} options={(['easy', 'moderate', 'hard'] as const).map(v => ({ value: v, label: t(`act.cb_t.${v}`) }))} /></div>
      <input value={format} onChange={e => setFormat(e.target.value)} placeholder={t('act.cb_format')} maxLength={60} className="w-full h-11 px-4 rounded-2xl bg-graphite border border-line text-[14px]" />
      <div className="rounded-2xl bg-graphite p-3 text-[13px] flex items-center justify-between">
        <span>{hr.status === 'connected' ? `♥ ${hr.name} · ${hr.bpm ?? '–'} bpm` : hrHub.supported() ? t('act.cb_no_hr') : t('act.ble_unsupported_short')}</span>
        {hrHub.supported() && hr.status !== 'connected' && <Button size="sm" variant="soft" onClick={() => hrHub.connect()}>{t('act.connect_hr')}</Button>}
      </div>
      <Button size="lg" className="w-full" onClick={() => { unlockAudio(); startedAt.current = new Date().toISOString(); samples.current = []; elapsed.current = 0; setRound(1); setLeft(10); setRpe([]); setPhase('prep'); }}><Play size={16} fill="currentColor" />{t('act.start')}</Button>
    </div>
  );

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const z = hr.bpm ? zoneOf(hr.bpm, zones) : 0;
  return (
    <div className="space-y-4">
      <div className={cx('rounded-[28px] h-[46dvh] grid place-items-center text-center', phase === 'work' ? 'bg-[#2a1212]' : phase === 'rest' ? 'bg-[#13202a]' : 'bg-graphite')}>
        <div>
          <div className="text-[13px] uppercase tracking-widest text-white/70">{phase === 'done' ? t('drill.done') : phase === 'prep' ? t('drill.ready') : phase === 'rest' ? t('drill.rest') : t('drill.round', { n: round, t: rounds })}</div>
          {phase !== 'done' && <div className="font-display text-[96px] font-bold tabular-nums leading-none mt-2">{mm}</div>}
          {hr.bpm && <div className="mt-3 text-[22px] font-bold">♥ {hr.bpm} <span className="text-[14px] text-mute">Z{z}</span></div>}
        </div>
      </div>
      {(phase === 'rest' || phase === 'done') && round <= rounds && rpe[round - 1] == null && (
        <div><Eyebrow className="mb-2">{t('act.cb_rpe', { n: round })}</Eyebrow><div className="grid grid-cols-5 gap-1.5">{[5, 6, 7, 8, 9].map(v => <button key={v} onClick={() => setRpe(r => { const x = [...r]; x[round - 1] = v; return x; })} className="h-11 rounded-xl bg-graphite border border-line font-bold">{v}</button>)}</div></div>
      )}
      {phase === 'done' ? <Button size="lg" className="w-full" onClick={finish}>{t('act.cb_finish')}</Button>
        : <div className="grid grid-cols-2 gap-2"><Button size="lg" variant="soft" onClick={() => setPaused(x => !x)}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? t('act.resume') : t('act.pause')}</Button>
          <Button size="lg" variant="outline" onClick={() => setPhase('done')}>{t('act.cb_stop')}</Button></div>}
      <p className="text-[11px] text-mute">{t('act.combat_note')}</p>
    </div>
  );
}
