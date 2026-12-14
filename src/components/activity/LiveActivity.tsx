'use client';
// Live activity screen: GPS recording (foreground), live map, big stats, auto-pause, laps, screen lock, pacer, intervals,
// audio coaching, heart rate from a BLE strap, off-route alerts and crash recovery (state saved locally every few seconds).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { buildActivity, sportName } from '@/lib/activity/build';
import { acceptFix, distanceToRoute, enrich, estimateCalories, fmtDur, fmtKm, fmtPace, haversine, STOP_SPEED, type Fix } from '@/lib/activity/geo';
import { zoneModel, zoneOf } from '@/lib/activity/hr';
import type { Activity, ActivitySport, Lap, PlannedRoute, Sample } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { Flame, Lock, Pause, Play, Plus, X } from '@/ui/icons';
import { Button, Chip, Eyebrow, Segmented, cx, inputCls } from '@/ui/primitives';
import { MapView } from './MapView';
import { hrHub } from './hrHub';
import { sensorHub } from './sensorHub';
import { beep, speak } from '../performance/sound';

const REC_KEY = 'physicsbf:recording:v1';
export interface RecSnapshot { sport: ActivitySport; startedAt: string; samples: Sample[]; laps: Lap[]; activeMs: number; savedAt: number }
export const readRecovery = (): RecSnapshot | null => { try { const r = localStorage.getItem(REC_KEY); return r ? JSON.parse(r) : null; } catch { return null; } };
export const clearRecovery = () => { try { localStorage.removeItem(REC_KEY); } catch { /* ignore */ } };

export interface LiveConfig { sport: ActivitySport; pacerSecPerKm?: number; ghost?: Activity; route?: PlannedRoute; intervals?: { work: number; rest: number; reps: number } }

const ALL_STATS = ['time', 'moving', 'distance', 'pace', 'avg_pace', 'speed', 'avg_speed', 'max_speed', 'hr', 'zone', 'elev', 'kcal', 'cad', 'pwr'] as const;

export function LiveActivity({ config, resume, onDone, onClose }: { config: LiveConfig; resume?: RecSnapshot; onDone: (a: Activity) => void; onClose: () => void }) {
  const { t, locale, state, setActivitySettings } = useApp();
  const p = state.profile!;
  const st = state.activitySettings;
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
  const zones = useMemo(() => zoneModel(st.hr, p.age), [st.hr, p.age]);
  const gpsSport = !['indoor_ride', 'swim_pool', 'boxing', 'kickboxing', 'mma', 'muay_thai', 'hiit', 'gym'].includes(config.sport);

  const [status, setStatus] = useState<'ready' | 'running' | 'paused' | 'autopaused'>(resume ? 'paused' : 'ready');
  const [samples, setSamples] = useState<Sample[]>(resume?.samples ?? []);
  const [laps, setLaps] = useState<Lap[]>(resume?.laps ?? []);
  const [fix, setFix] = useState<{ acc?: number; at: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [showMap, setShowMap] = useState(gpsSport);
  const [follow, setFollow] = useState(true);
  const [mapFull, setMapFull] = useState(false);
  const [editStats, setEditStats] = useState(false);
  const [offRoute, setOffRoute] = useState(false);
  const [, tick] = useState(0);
  const startedAt = useRef(resume?.startedAt ?? '');
  const activeMs = useRef(resume?.activeMs ?? 0);
  const lastTick = useRef<number | null>(null);
  const lastFix = useRef<Fix | undefined>(undefined);
  const samplesRef = useRef(samples); samplesRef.current = samples;
  const statusRef = useRef(status); statusRef.current = status;
  const slowSince = useRef<number | null>(null);
  const kmSpoken = useRef(Math.floor((samples[samples.length - 1]?.d ?? 0) / 1000));
  const lastZone = useRef(0);
  const offSince = useRef<number | null>(null);
  const wake = useRef<any>(null);
  const elapsed = () => activeMs.current / 1000;

  // ── Clock: active time excludes manual and auto pauses ──
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      if (statusRef.current === 'running' && lastTick.current != null) activeMs.current += now - lastTick.current;
      lastTick.current = now;
      // Heart-rate-only sampling (indoor, combat, or between GPS fixes): one sample per second with the real strap value.
      const lastT = samplesRef.current[samplesRef.current.length - 1]?.t ?? -99;
      if (statusRef.current === 'running' && (!gpsSport || elapsed() - lastT > 2)) {
        const h = hrHub.get().bpm, sn = sensorHub.get();
        if (h != null || !gpsSport || sn.pwr != null || sn.cad != null) setSamples(s => {
          const prev = s[s.length - 1], tt = Math.round(elapsed());
          // indoor: distance only from a real speed sensor / trainer — otherwise it stays empty
          const d = !gpsSport && sn.speed != null ? (prev?.d ?? 0) + (sn.speed / 3.6) * Math.max(0, Math.min(5, tt - (prev?.t ?? tt))) : prev?.d;
          return [...s, { t: tt, hr: h ?? undefined, d, v: !gpsSport && sn.speed != null ? sn.speed / 3.6 : undefined, pwr: sn.pwr ?? undefined, cad: sn.cad ?? undefined }];
        });
      }
      tick(x => x + 1);
    }, 1000);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── GPS (foreground). Watching continues during pauses so auto-resume and accuracy display work. ──
  useEffect(() => {
    if (!gpsSport || !navigator.geolocation) { if (gpsSport) setGpsError('unsupported'); return; }
    const id = navigator.geolocation.watchPosition(pos => {
      setGpsError(null);
      setFix({ acc: pos.coords.accuracy, at: Date.now() });
      if (statusRef.current === 'ready') return;
      const f: Fix = { t: elapsed(), lat: pos.coords.latitude, lon: pos.coords.longitude, alt: pos.coords.altitude ?? undefined, acc: pos.coords.accuracy };
      const ok = acceptFix(lastFix.current, f, config.sport);
      if (!ok.ok) return;
      const prev = samplesRef.current.filter(s => s.lat != null).pop();
      const moved = prev ? haversine(prev.lat!, prev.lon!, f.lat, f.lon) : 0;
      const dt = prev ? f.t - prev.t : 0;
      const v = dt > 0 ? moved / dt : 0;
      // Auto-pause: below stop speed for 8 s → pause; moving again → resume.
      if (st.autoPause) {
        if (statusRef.current === 'running' && v < STOP_SPEED[config.sport]) { slowSince.current = slowSince.current ?? Date.now(); if (Date.now() - slowSince.current > 8000) setStatus('autopaused'); }
        else if (v >= STOP_SPEED[config.sport]) { slowSince.current = null; if (statusRef.current === 'autopaused') setStatus('running'); }
      }
      if (statusRef.current !== 'running') { lastFix.current = f; return; }
      lastFix.current = f;
      const d = (prev?.d ?? samplesRef.current[samplesRef.current.length - 1]?.d ?? 0) + moved;
      const h = hrHub.get().bpm, sn = sensorHub.get();
      setSamples(s => [...s, { t: Math.round(f.t * 10) / 10, lat: f.lat, lon: f.lon, alt: f.alt != null ? Math.round(f.alt * 10) / 10 : undefined, acc: Math.round(f.acc ?? 0), hr: h ?? undefined, d, v, pwr: sn.pwr ?? undefined, cad: sn.cad ?? undefined }]);
    }, err => setGpsError(err.code === 1 ? 'denied' : 'unavailable'), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Keep the screen on while recording (Screen Wake Lock API, iOS 16.4+ / Android). ──
  useEffect(() => {
    const want = status === 'running' || status === 'autopaused';
    const req = async () => { try { if (want && !wake.current && (navigator as any).wakeLock) wake.current = await (navigator as any).wakeLock.request('screen'); } catch { /* not allowed */ } };
    if (want) req(); else { wake.current?.release?.(); wake.current = null; }
    const vis = () => { if (document.visibilityState === 'visible') { wake.current = null; req(); } };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [status]);

  // ── Crash recovery: persist every 5 s and when the app is hidden. ──
  useEffect(() => {
    if (status === 'ready') return;
    const save = () => { try { localStorage.setItem(REC_KEY, JSON.stringify({ sport: config.sport, startedAt: startedAt.current, samples: samplesRef.current.slice(-20000), laps, activeMs: activeMs.current, savedAt: Date.now() } satisfies RecSnapshot)); } catch { /* storage full */ } };
    const iv = setInterval(save, 5000);
    const hide = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', save);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', save); };
  }, [status, laps, config.sport]);

  // ── Derived live numbers ──
  const enriched = useMemo(() => enrich(samples), [samples]);
  const last = enriched[enriched.length - 1];
  const dist = last?.d ?? 0;
  const tNow = elapsed();
  const win = enriched.filter(s => s.lat != null && s.t >= tNow - 20);
  const curSpeed = win.length >= 2 ? Math.max(0, (win[win.length - 1].d! - win[0].d!) / Math.max(1, win[win.length - 1].t - win[0].t)) : 0;
  const moving = enriched.reduce((a, s, i) => (i && (s.v ?? 0) >= STOP_SPEED[config.sport] && s.t - enriched[i - 1].t < 30 ? a + (s.t - enriched[i - 1].t) : a), 0);
  const avgSpeed = moving > 0 ? dist / moving : 0;
  const maxSpeed = Math.max(0, ...enriched.filter(s => s.lat != null).map(s => s.v ?? 0));
  const curHr = hr.bpm;
  const zone = curHr ? zoneOf(curHr, zones) : 0;
  const hrs = samples.filter(s => s.hr).map(s => s.hr!);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
  let gain = 0, ref: number | undefined; for (const s of samples) { if (s.alt == null) continue; if (ref == null) ref = s.alt; else if (s.alt - ref >= 3) { gain += s.alt - ref; ref = s.alt; } else if (s.alt - ref <= -3) ref = s.alt; }
  const kcal = estimateCalories(config.sport, dist, moving || tNow, p.weightKg, gain);
  const pacer = config.pacerSecPerKm ? Math.round((dist / 1000) * config.pacerSecPerKm - tNow) : config.ghost ? ghostDelta(config.ghost, dist, tNow) : null;
  const iv = config.intervals; const ivCycle = iv ? iv.work + iv.rest : 0;
  const ivPhase = iv ? (tNow >= ivCycle * iv.reps ? 'done' : tNow % ivCycle < iv.work ? 'work' : 'rest') : null;
  const ivLeft = iv && ivPhase !== 'done' ? Math.ceil((ivPhase === 'work' ? iv.work : ivCycle) - (tNow % ivCycle)) : 0;

  // ── Audio coaching & alerts ──
  const say = (text: string) => { if (st.audio.enabled) speak(text, locale); };
  useEffect(() => {
    if (status !== 'running') return;
    const km = Math.floor(dist / 1000);
    if (km > kmSpoken.current) {
      kmSpoken.current = km;
      if (st.audio.everyKm) say(t('act.say_km', { n: km, pace: fmtPace(moving / (dist / 1000)), hr: curHr ? t('act.say_hr', { hr: curHr }) : '' }));
      if (st.audio.pacer && pacer != null) say(t(pacer >= 0 ? 'act.say_ahead' : 'act.say_behind', { s: Math.abs(pacer) }));
    }
    if (st.audio.zoneChanges && zone && zone !== lastZone.current) { lastZone.current = zone; say(t('act.say_zone', { z: zone })); }
    if (config.route && last?.lat != null) {
      const off = distanceToRoute(last.lat, last.lon!, config.route.points) > 40;
      if (off) { offSince.current = offSince.current ?? Date.now(); if (Date.now() - offSince.current > 10000 && !offRoute) { setOffRoute(true); beep(440, 300); try { navigator.vibrate?.([200, 100, 200]); } catch { /* ignore */ } say(t('act.say_offroute')); } }
      else { offSince.current = null; if (offRoute) setOffRoute(false); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dist, zone, status]);
  const prevPhase = useRef<string | null>(null);
  useEffect(() => {
    if (!iv || status !== 'running') return;
    if (ivPhase !== prevPhase.current) { prevPhase.current = ivPhase; beep(ivPhase === 'work' ? 1000 : 600, 400, 0.4); try { navigator.vibrate?.(300); } catch { /* ignore */ } if (st.audio.intervals) say(t(`act.say_${ivPhase}`)); }
    else if (ivLeft === 10 && st.audio.intervals) say(t('act.say_10s'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ivPhase, ivLeft, status]);

  const start = () => { if (!startedAt.current) startedAt.current = new Date().toISOString(); lastTick.current = Date.now(); setStatus('running'); beep(880, 200); say(t('act.say_start')); };
  const finish = () => {
    if (!startedAt.current) return onClose();
    const a = buildActivity({ sport: config.sport, startedAt: startedAt.current, source: gpsSport ? 'gps' : hrs.length ? 'ble' : 'app', samples, weightKg: p.weightKg, locale,
      device: [gpsSport ? 'GPS (telefoon)' : '', hr.name || ''].filter(Boolean).join(' + ') || undefined, durationSec: Math.round(tNow), laps, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (config.route) a.plannedRouteId = config.route.id;
    clearRecovery(); onDone(a);
  };

  const statVal = (id: string): [string, string] => {
    switch (id) {
      case 'time': return [fmtDur(tNow), t('act.st.time')];
      case 'moving': return [fmtDur(moving), t('act.st.moving')];
      case 'distance': return [fmtKm(dist), 'km'];
      case 'pace': return [fmtPace(curSpeed > 0.3 ? 1000 / curSpeed : Infinity), t('act.st.pace')];
      case 'avg_pace': return [fmtPace(avgSpeed > 0 ? 1000 / avgSpeed : Infinity), t('act.st.avg_pace')];
      case 'speed': return [(curSpeed * 3.6).toFixed(1).replace('.', ','), 'km/u'];
      case 'avg_speed': return [(avgSpeed * 3.6).toFixed(1).replace('.', ','), t('act.st.avg_speed')];
      case 'max_speed': return [(maxSpeed * 3.6).toFixed(1).replace('.', ','), t('act.st.max_speed')];
      case 'hr': return [curHr ? String(curHr) : '–', avgHr ? `bpm · ⌀ ${avgHr}` : 'bpm'];
      case 'zone': return [zone ? `Z${zone}` : '–', t('act.st.zone') + (zones.estimatedMax ? ' *' : '')];
      case 'elev': return [`${Math.round(gain)}`, t('act.st.elev')];
      case 'kcal': return [`~${kcal}`, t('act.st.kcal')];
      case 'pwr': { const c = samples.filter(s => s.pwr != null).slice(-3); return [c.length ? String(Math.round(c.reduce((a, s) => a + s.pwr!, 0) / c.length)) : '–', t('act.st.pwr')]; }
      case 'cad': { const c = samples.filter(s => s.cad).slice(-5); return [c.length ? String(Math.round(c.reduce((a, s) => a + s.cad!, 0) / c.length)) : '–', t('act.st.cad')]; }
      default: return ['', ''];
    }
  };
  const visible = st.liveStats.filter(s => gpsSport || !['distance', 'pace', 'avg_pace', 'speed', 'avg_speed', 'max_speed', 'elev'].includes(s));

  const gpsLabel = !gpsSport ? null : gpsError === 'denied' ? t('act.gps_denied') : gpsError ? t('act.gps_none') : !fix ? t('act.gps_search') : (fix.acc ?? 99) <= 10 ? t('act.gps_good', { m: Math.round(fix.acc ?? 0) }) : (fix.acc ?? 99) <= 25 ? t('act.gps_fair', { m: Math.round(fix.acc ?? 0) }) : t('act.gps_poor', { m: Math.round(fix.acc ?? 0) });

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-ink overflow-y-auto" role="dialog" aria-modal="true">
      <div className="max-w-[520px] mx-auto px-4 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),16px)] min-h-dvh flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div><Eyebrow>{sportName(config.sport, locale)}</Eyebrow>
            {gpsLabel && <div className={cx('text-[12px] mt-0.5 flex items-center gap-1.5', gpsError || (fix?.acc ?? 99) > 25 ? 'text-amber-300' : 'text-lime')}><span className="size-2 rounded-full bg-current" />{gpsLabel}</div>}
            {(hr.status === 'connected' || hr.status === 'reconnecting') && <div className={cx('text-[12px]', hr.status === 'connected' ? 'text-white/70' : 'text-amber-300')}>♥ {hr.name}{hr.status === 'reconnecting' ? ` · ${t('act.hr_reconnect')}` : ''}</div>}
          </div>
          {status === 'ready' && <button onClick={onClose} aria-label="close" className="size-10 grid place-items-center rounded-full bg-graphite"><X size={18} /></button>}
        </div>

        {status === 'autopaused' && <div className="mb-2 rounded-2xl bg-amber-300/15 text-amber-200 text-[13px] px-3 py-2">{t('act.autopaused')}</div>}
        {offRoute && <div className="mb-2 rounded-2xl bg-[#3a1515] text-[#ffb0b0] text-[13px] px-3 py-2">{t('act.offroute')}</div>}
        {iv && status !== 'ready' && <div className={cx('mb-2 rounded-2xl px-4 py-3 flex items-center justify-between', ivPhase === 'work' ? 'bg-lime text-ink' : 'bg-graphite')}>
          <span className="font-display uppercase font-bold text-xl">{t(`act.iv_${ivPhase}`)}</span><span className="font-display text-3xl font-bold tabular-nums">{ivPhase === 'done' ? '✓' : fmtDur(ivLeft)}</span></div>}
        {pacer != null && status !== 'ready' && <div className={cx('mb-2 rounded-2xl px-4 py-2 flex justify-between text-[14px] font-semibold', pacer >= 0 ? 'bg-[#13281f] text-[#6ee7a0]' : 'bg-[#2a1616] text-[#ff9a9a]')}>
          <span>{config.ghost ? t('act.ghost') : t('act.pacer')}</span><span>{pacer >= 0 ? t('act.ahead', { s: pacer }) : t('act.behind', { s: -pacer })}</span></div>}

        {showMap && gpsSport && (
          <div className={cx(mapFull ? 'fixed inset-0 z-[61] bg-ink' : 'relative mb-3')}>
            <MapView samples={samples} live follow={follow} planned={config.route?.points} kmMarkers className={mapFull ? 'h-full rounded-none' : 'h-56'} zones={st.privacyZones} />
            <div className="absolute left-2 top-2 flex gap-1.5">
              <button onClick={() => setFollow(f => !f)} className={cx('h-8 px-3 rounded-full text-[12px] font-semibold', follow ? 'bg-lime text-ink' : 'bg-ink/80 text-white')}>{t('act.follow')}</button>
              <button onClick={() => setMapFull(f => !f)} className="h-8 px-3 rounded-full text-[12px] font-semibold bg-ink/80 text-white">{mapFull ? t('act.map_small') : t('act.map_full')}</button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 flex-1 content-start">
          {visible.map((id, i) => { const [v, l] = statVal(id); return (
            <div key={id} className={cx('rounded-2xl bg-graphite/80 border border-line px-3 py-2.5', i === 0 && 'col-span-2')}>
              <div className={cx('font-display font-bold tabular-nums leading-none', i === 0 ? 'text-[56px]' : 'text-[34px]', id === 'zone' && zone >= 4 && 'text-[#f6c445]')}>{v}</div>
              <div className="text-[11px] uppercase tracking-wider text-mute mt-1">{l}</div>
            </div>); })}
        </div>
        {zones.estimatedMax && visible.includes('zone') && <p className="text-[10.5px] text-mute mt-1">* {t('act.zone_est')}</p>}
        {gpsSport && <p className="text-[10.5px] text-mute mt-1">{t('act.bg_note')}</p>}

        {status === 'ready' && (
          <div className="mt-3 space-y-2">
            <div className="flex gap-2 flex-wrap">
              {gpsSport && <Chip active={showMap} onClick={() => setShowMap(m => !m)}>{t('act.map')}</Chip>}
              <Chip active={st.audio.enabled} onClick={() => setActivitySettings({ ...st, audio: { ...st.audio, enabled: !st.audio.enabled } })}>{t('act.audio')}</Chip>
              <Chip active={st.autoPause} onClick={() => setActivitySettings({ ...st, autoPause: !st.autoPause })}>{t('act.autopause')}</Chip>
              <Chip onClick={() => setEditStats(e => !e)}>{t('act.edit_stats')}</Chip>
              {hrHub.supported() && hr.status !== 'connected' && <Chip onClick={() => hrHub.connect()}>♥ {t('act.connect_hr')}</Chip>}
            </div>
            {editStats && <div className="flex flex-wrap gap-1.5">{ALL_STATS.map(s => <Chip key={s} active={st.liveStats.includes(s)} className="h-8 text-[12px]"
              onClick={() => setActivitySettings({ ...st, liveStats: st.liveStats.includes(s) ? st.liveStats.filter(x => x !== s) : [...st.liveStats, s] })}>{t(`act.st.${s}`)}</Chip>)}</div>}
            <Button size="lg" className="w-full h-16 text-lg" disabled={gpsSport && gpsError === 'denied'} onClick={start}><Play size={20} fill="currentColor" />{t('act.start')}</Button>
          </div>
        )}
        {status !== 'ready' && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Button variant="soft" className="h-14" onClick={() => setLaps(l => [...l, { t: Math.round(tNow), d: Math.round(dist) }])}><Plus size={16} />{t('act.lap')} {laps.length ? laps.length : ''}</Button>
            {status === 'running' || status === 'autopaused'
              ? <Button className="h-14" onClick={() => { setStatus('paused'); say(t('act.say_pause')); }}><Pause size={18} />{t('act.pause')}</Button>
              : <Button className="h-14" onClick={() => { lastTick.current = Date.now(); setStatus('running'); say(t('act.say_resume')); }}><Play size={18} />{t('act.resume')}</Button>}
            <Button variant="soft" className="h-14" onClick={() => setLocked(true)}><Lock size={16} />{t('act.lock')}</Button>
            {(status === 'paused') && <Button variant="outline" className="h-14 col-span-3 border-[#f56565]/60 text-[#ff9a9a]" onClick={finish}><Flame size={16} />{t('act.finish')}</Button>}
          </div>
        )}
      </div>
      {locked && <LockOverlay t={t} onUnlock={() => setLocked(false)} big={statVal(visible[0] ?? 'time')} />}
    </div>,
    document.body,
  );
}

function ghostDelta(g: Activity, dist: number, t: number): number | null {
  const s = g.samples; if (!s.length || dist <= 0) return null;
  const i = s.findIndex(x => (x.d ?? 0) >= dist);
  if (i <= 0) return null;
  const a = s[i - 1], b = s[i], k = (dist - (a.d ?? 0)) / Math.max(0.01, (b.d ?? 0) - (a.d ?? 0));
  return Math.round(a.t + (b.t - a.t) * k - t);
}

export function LockOverlay({ onUnlock, t, big }: { onUnlock: () => void; t: (k: string) => string; big: [string, string] }) {
  const [prog, setProg] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const down = () => { let v = 0; timer.current = setInterval(() => { v += 10; setProg(v); if (v >= 100) { clearInterval(timer.current); onUnlock(); } }, 100); };
  const up = () => { clearInterval(timer.current); setProg(0); };
  return (
    <div className="fixed inset-0 z-[70] bg-black/90 flex flex-col items-center justify-center gap-6 select-none" onContextMenu={e => e.preventDefault()}>
      <div className="text-center"><div className="font-display text-7xl font-bold tabular-nums">{big[0]}</div><div className="text-mute uppercase text-[12px] tracking-wider">{big[1]}</div></div>
      <button onPointerDown={down} onPointerUp={up} onPointerLeave={up} className="relative size-24 rounded-full bg-graphite border border-line grid place-items-center overflow-hidden">
        <div className="absolute bottom-0 inset-x-0 bg-lime/40" style={{ height: `${prog}%` }} /><Lock size={28} className="relative" />
      </button>
      <p className="text-[13px] text-white/70">{t('act.hold_unlock')}</p>
    </div>
  );
}

/** Pre-start configuration: sport, pacer / ghost, planned route, intervals. */
export function StartSheet({ sport, onStart }: { sport: ActivitySport; onStart: (c: LiveConfig) => void }) {
  const { t, locale, state } = useApp();
  const [mode, setMode] = useState<'free' | 'pace' | 'ghost' | 'intervals'>('free');
  const [pace, setPace] = useState('5:00');
  const [ghostId, setGhostId] = useState('');
  const [routeId, setRouteId] = useState('');
  const [work, setWork] = useState(60); const [rest, setRest] = useState(90); const [reps, setReps] = useState(6);
  const prev = state.activities.filter(a => a.sport === sport && a.distanceM > 0).slice(0, 15);
  const go = () => {
    const [m, s] = pace.split(':').map(Number);
    onStart({ sport, pacerSecPerKm: mode === 'pace' && isFinite(m) ? m * 60 + (s || 0) : undefined, ghost: mode === 'ghost' ? state.activities.find(a => a.id === ghostId) : undefined,
      route: state.routes.find(r => r.id === routeId), intervals: mode === 'intervals' ? { work, rest, reps } : undefined });
  };
  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[{ value: 'free', label: t('act.m_free') }, { value: 'pace', label: t('act.m_pace') }, { value: 'ghost', label: t('act.m_ghost') }, { value: 'intervals', label: t('act.m_iv') }]} />
      {mode === 'pace' && <div><Eyebrow className="mb-1.5">{t('act.target_pace')}</Eyebrow><input value={pace} onChange={e => setPace(e.target.value)} className={inputCls} placeholder="4:30" /></div>}
      {mode === 'ghost' && (prev.length ? <select value={ghostId} onChange={e => setGhostId(e.target.value)} className={inputCls}><option value="">{t('act.choose_prev')}</option>{prev.map(a => <option key={a.id} value={a.id}>{a.name} · {fmtKm(a.distanceM)} km · {fmtDur(a.durationSec)}</option>)}</select>
        : <p className="text-[13px] text-mute">{t('act.no_prev')}</p>)}
      {mode === 'intervals' && <div className="grid grid-cols-3 gap-2 text-[12px]">
        {([[t('act.work_s'), work, setWork], [t('act.rest_s'), rest, setRest], [t('act.reps'), reps, setReps]] as const).map(([l, v, set]) => (
          <label key={l} className="space-y-1"><span className="text-mute">{l}</span><input type="number" inputMode="numeric" value={v} onChange={e => (set as (n: number) => void)(Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></label>))}</div>}
      {state.routes.length > 0 && <div><Eyebrow className="mb-1.5">{t('act.follow_route')}</Eyebrow><select value={routeId} onChange={e => setRouteId(e.target.value)} className={inputCls}><option value="">{t('perf.none')}</option>{state.routes.map(r => <option key={r.id} value={r.id}>{r.favorite ? '★ ' : ''}{r.name} · {fmtKm(r.distanceM)} km</option>)}</select></div>}
      <Button size="lg" className="w-full" onClick={go} disabled={mode === 'ghost' && !ghostId}><Play size={16} fill="currentColor" />{t('act.open_live', { name: sportName(sport, locale) })}</Button>
    </div>
  );
}
