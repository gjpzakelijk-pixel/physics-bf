'use client';
// Connected Devices: what really works today (BLE heart-rate straps in Chromium browsers, file imports from any watch,
// Apple Health export) and an honest overview of platforms that need a native app or developer approval.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fromParsed, isDuplicate } from '@/lib/activity/build';
import { AppleHealthParser, parseCsv, parseFit, parseGpx, parseTcx } from '@/lib/activity/formats';
import type { Activity } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle, Check, ChevronDown, Download } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, cx } from '@/ui/primitives';
import { hrHub } from './hrHub';
import { sensorHub } from './sensorHub';
import { permittedDevices, type SensorKind } from '@/lib/activity/sensors';
import * as TA from './timerAudio';

type Status = 'works' | 'file' | 'native' | 'approval' | 'unsupported';
const PLATFORMS: { id: string; status: Status }[] = [
  { id: 'ble_hr', status: 'works' }, { id: 'garmin', status: 'file' }, { id: 'apple_health', status: 'file' }, { id: 'apple_watch_live', status: 'native' },
  { id: 'health_connect', status: 'native' }, { id: 'garmin_api', status: 'approval' }, { id: 'polar', status: 'file' }, { id: 'coros', status: 'file' },
  { id: 'suunto', status: 'file' }, { id: 'wahoo', status: 'file' }, { id: 'fitbit', status: 'approval' }, { id: 'whoop', status: 'approval' }, { id: 'oura', status: 'approval' },
  { id: 'samsung', status: 'native' }, { id: 'strava', status: 'unsupported' }, { id: 'ble_power', status: 'works' },
];

export function Devices({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, saveActivity, importMetrics, setActivitySettings } = useApp();
  const st = state.activitySettings;
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
  const sens = useSyncExternalStore(sensorHub.subscribe, sensorHub.get, sensorHub.get);
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, []);
  const saved = st.sensors?.saved ?? [];
  const remember = (kind: string, name: string, id?: string) => {
    if (!name || saved.some(x => x.kind === kind && x.name === name)) return;
    setActivitySettings({ ...st, sensors: { ...st.sensors, saved: [...saved, { kind, name, id }] } });
  };
  const forget = (i: number) => setActivitySettings({ ...st, sensors: { ...st.sensors, saved: saved.filter((_, k) => k !== i) } });
  useEffect(() => { if (hr.status === 'connected' && hr.name) remember('hr', hr.name, hrHub.id()); }, [hr.status, hr.name]); // eslint-disable-line
  const { logWeight } = useApp();
  useEffect(() => { sensorHub.onWeight((kg, dev) => { logWeight(kg); toast(t('dev.scale_logged', { kg: String(kg).replace('.', ','), d: dev })); }); return () => sensorHub.onWeight(null); }, []); // eslint-disable-line
  const reconnect = async () => {
    const devs = await permittedDevices();
    if (!devs.length) { toast(t('dev.reconnect_none')); return; }
    let n = 0;
    for (const x of saved) {
      const d = devs.find(v => (x.id && v.id === x.id) || v.name === x.name); if (!d) continue;
      if (x.kind === 'hr' && hr.status !== 'connected') { await hrHub.connect(d); n++; }
      else if (x.kind !== 'hr') { if (await sensorHub.connect(x.kind as SensorKind, st.sensors?.wheelM, d)) n++; }
    }
    toast(n ? t('dev.reconnected', { n }) : t('dev.reconnect_none'));
  };
  const testSound = async () => { await TA.unlock(st.timer?.pack ?? 'classic', st.timer?.mixMusic ?? false); TA.setMuted(false); TA.setVolume(st.timer?.volume ?? 0.9); await TA.play(st.timer?.pack ?? 'classic', 'bell'); TA.say(t('dev.test_voice'), locale, 1.2); };
  const ago = (at: number) => (at ? Math.max(0, Math.round((Date.now() - at) / 1000)) : null);
  const [open, setOpen] = useState<string | null>(null);
  const [log, setLog] = useState<{ ok: boolean; text: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ahRef = useRef<HTMLInputElement>(null);
  const addLog = (ok: boolean, text: string) => setLog(l => [{ ok, text }, ...l].slice(0, 20));
  const needConsent = (k: 'fileImport' | 'appleHealth' | 'ble') => !st.consent[k];
  const grant = (k: 'fileImport' | 'appleHealth' | 'ble') => setActivitySettings({ ...st, consent: { ...st.consent, [k]: true, health: true, at: new Date().toISOString() } });

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy('files');
    const existing: Activity[] = [...state.activities];
    let n = 0;
    for (const f of Array.from(files)) {
      try {
        const name = f.name.toLowerCase();
        const parsed = name.endsWith('.fit') ? parseFit(await f.arrayBuffer()) : name.endsWith('.tcx') ? parseTcx(await f.text()) : name.endsWith('.csv') ? parseCsv(await f.text()) : parseGpx(await f.text());
        if (!parsed.samples.length && !parsed.durationSec) throw new Error(t('act.imp_empty'));
        const src = name.endsWith('.fit') ? 'fit' : name.endsWith('.tcx') ? 'tcx' : name.endsWith('.csv') ? 'csv' : 'gpx';
        const a = fromParsed(parsed, src, state.profile!.weightKg, locale);
        const dup = isDuplicate(a, existing);
        if (dup) { addLog(false, t('act.imp_dup', { f: f.name, name: dup.name })); continue; }
        await saveActivity({ ...a, name: parsed.name || a.name }, { allowDuplicate: true }); existing.push(a); n++;
        addLog(true, `${f.name} → ${a.name}${parsed.device ? ` (${parsed.device})` : ''}`);
      } catch (e) { addLog(false, `${f.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    setActivitySettings({ ...st, consent: { ...st.consent, fileImport: true }, primaryDevice: st.primaryDevice });
    setBusy(null); if (n) toast(t('act.imp_done', { n }));
  };

  const importAppleHealth = async (files: FileList | null) => {
    const f = files?.[0]; if (!f) return;
    if (/\.zip$/i.test(f.name)) { addLog(false, t('act.ah_zip')); return; }
    setBusy('ah');
    try {
      const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
      const parser = new AppleHealthParser(since);
      const reader = f.stream().pipeThrough(new TextDecoderStream()).getReader();
      for (;;) { const { value, done } = await reader.read(); if (done) break; parser.push(value); }
      const r = parser.result();
      await importMetrics(r.metrics);
      const existing = [...state.activities];
      let w = 0;
      for (const x of r.workouts) {
        const a = fromParsed({ sport: x.sport, startedAt: x.startedAt, samples: [], durationSec: x.durationSec, distanceM: x.distanceM, calories: x.calories, device: x.device }, 'apple_health', state.profile!.weightKg, locale);
        a.avgHr = x.avgHr; a.maxHr = x.maxHr; a.durationSec = x.durationSec; a.movingSec = x.durationSec;
        if (isDuplicate(a, existing)) continue;
        await saveActivity(a, { allowDuplicate: true }); existing.push(a); w++;
      }
      addLog(true, t('act.ah_done', { m: r.metrics.length, w, r: r.records }));
      setActivitySettings({ ...st, consent: { ...st.consent, appleHealth: true, health: true, at: new Date().toISOString() } });
    } catch (e) { addLog(false, `Apple Health: ${e instanceof Error ? e.message : String(e)}`); }
    setBusy(null);
  };

  const badge = (s: Status) => <span className={cx('text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0', s === 'works' ? 'bg-lime/15 text-lime' : s === 'file' ? 'bg-[#13281f] text-[#6ee7a0]' : s === 'unsupported' ? 'bg-[#2a1616] text-[#ff9a9a]' : 'bg-white/10 text-white/70')}>{t(`act.dev_status.${s}`)}</span>;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>{t('act.dev_hr')}</Eyebrow>{badge('works')}</div>
        {!hrHub.supported() ? <p className="text-[13px] text-amber-200 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{t('act.ble_unsupported')}</p> : <>
          <div className="text-[14px]">{hr.status === 'connected' ? <>♥ <b>{hr.name}</b> · {hr.bpm ?? '–'} bpm{hr.battery != null ? ` · 🔋 ${hr.battery}%` : ''}</> : hr.status === 'reconnecting' ? t('act.hr_reconnect') : hr.status === 'connecting' ? '…' : t('act.hr_none')}</div>
          {hr.status === 'error' && <p className="text-[12px] text-[#ff9a9a]">{t('act.hr_error')}: {hr.error}</p>}
          {needConsent('ble') ? <Button size="sm" onClick={() => grant('ble')}>{t('act.consent_ble')}</Button>
            : hr.status === 'connected' ? <div className="flex gap-2"><Button size="sm" variant="soft" onClick={() => { setActivitySettings({ ...st, primaryDevice: hr.name }); toast('✓'); }}>{st.primaryDevice === hr.name ? `★ ${t('act.primary')}` : t('act.make_primary')}</Button><Button size="sm" variant="ghost" onClick={() => hrHub.disconnect()}>{t('act.disconnect')}</Button></div>
            : <Button size="sm" onClick={() => hrHub.connect()}>{t('act.scan')}</Button>}
          {hr.status === 'connected' && <p className="text-[12px] text-white/60">{t('dev.last_data', { s: ago(hrHub.lastAt()) ?? '–' })}{ago(hrHub.lastAt()) != null && ago(hrHub.lastAt())! > 5 ? ` · ${t('dev.no_data')}` : ''}</p>}
          <p className="text-[11.5px] text-mute">{t('act.ble_note')}</p>
          <p className="text-[11px] text-mute">{t('dev.rssi_note')}</p>
        </>}
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>{t('dev.audio_title')}</Eyebrow>{badge('works')}</div>
        <p className="text-[13px] text-white/80">{t('dev.audio_sub')}</p>
        <div className="flex items-center gap-3"><span className="text-[13px] text-white/80 flex-1">{t('tm.volume')}</span>
          <input type="range" min={0} max={1} step={0.05} defaultValue={st.timer?.volume ?? 0.9} onChange={e => TA.setVolume(+e.target.value)} onPointerUp={e => st.timer && setActivitySettings({ ...st, timer: { ...st.timer, volume: +(e.target as HTMLInputElement).value } })} className="w-40 accent-[#8ED1FC]" /></div>
        <Button variant="soft" size="sm" onClick={testSound}>{t('tm.test')}</Button>
        <p className="text-[11.5px] text-mute">{t('dev.audio_note')}</p>
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>{t('dev.sensors_title')}</Eyebrow>{badge(sensorHub.supported() ? 'works' : 'native')}</div>
        {!sensorHub.supported() ? <p className="text-[13px] text-amber-200 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{t('dev.sensors_unsupported')}</p> : <>
          {(['power', 'csc', 'ftms', 'scale'] as SensorKind[]).map(k => {
            const x = sens.sensors.find(v => v.kind === k);
            const on = x?.status === 'connected' || x?.status === 'reconnecting';
            const a = x ? ago(x.lastAt) : null;
            return (
              <div key={k} className="rounded-2xl bg-graphite/60 border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <div><div className="text-[14px] font-medium">{t(`dev.s.${k}`)}</div>
                    <div className="text-[11.5px] text-white/60">{x ? `${x.name || ''} ${t(`dev.st.${x.status}`)}${x.battery != null ? ` · 🔋 ${x.battery}%` : ''}${a != null && on ? ` · ${t('dev.last_data', { s: a })}` : ''}` : t('dev.st.idle')}</div></div>
                  {on ? <Button size="sm" variant="ghost" onClick={() => sensorHub.disconnect(k)}>{t('act.disconnect')}</Button>
                    : <Button size="sm" variant="soft" onClick={async () => { if (needConsent('ble')) grant('ble'); const c = await sensorHub.connect(k, st.sensors?.wheelM); if (c) remember(k, c.name, c.id); }}>{x?.status === 'connecting' ? '…' : t('dev.connect')}</Button>}
                </div>
                {on && a != null && a <= 4 && <div className="text-[13px] mt-1 tabular-nums">{x!.last.pwr != null && <span className="mr-3">⚡ {x!.last.pwr} W</span>}{x!.last.cad != null && <span className="mr-3">↻ {x!.last.cad} rpm</span>}{x!.last.speedKmh != null && <span className="mr-3">{x!.last.speedKmh} km/h</span>}{x!.last.weightKg != null && <span>{x!.last.weightKg} kg</span>}</div>}
                {x?.status === 'error' && <p className="text-[11.5px] text-[#ff9a9a] mt-1">{x.error}</p>}
              </div>
            );
          })}
          <div className="flex items-center gap-3"><span className="text-[12.5px] text-white/75 flex-1">{t('dev.wheel')}</span>
            <input inputMode="numeric" defaultValue={Math.round((st.sensors?.wheelM ?? 2.105) * 1000)} onBlur={e => { const v = +e.target.value; if (v > 1000 && v < 3000) setActivitySettings({ ...st, sensors: { ...st.sensors, wheelM: v / 1000 } }); }} className="w-20 h-9 text-center rounded-xl bg-graphite border border-line" /><span className="text-[12px] text-mute">mm</span></div>
          <p className="text-[11.5px] text-mute">{t('dev.sensors_note')}</p>
        </>}
      </Card>

      {saved.length > 0 && <Card className="p-5 space-y-2">
        <Eyebrow>{t('dev.saved')}</Eyebrow>
        {saved.map((x, i) => <div key={i} className="flex items-center justify-between text-[13px]"><span>{x.name} <span className="text-mute">· {t(`dev.s.${x.kind}`)}</span></span><button className="text-[12px] text-white/55" onClick={() => forget(i)}>{t('dev.forget')}</button></div>)}
        {hrHub.supported() && <Button size="sm" variant="soft" onClick={reconnect}>{t('dev.reconnect')}</Button>}
        <p className="text-[11px] text-mute">{t('dev.saved_note')}</p>
      </Card>}

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>{t('act.dev_files')}</Eyebrow>{badge('file')}</div>
        <p className="text-[13px] text-white/80">{t('act.files_sub')}</p>
        {needConsent('fileImport') && <p className="text-[12px] text-mute">{t('act.consent_files')}</p>}
        <input ref={fileRef} type="file" multiple accept=".fit,.gpx,.tcx,.csv" className="hidden" onChange={e => { importFiles(e.target.files); e.target.value = ''; }} />
        <Button className="w-full" disabled={busy === 'files'} onClick={() => fileRef.current?.click()}><Download size={15} />{busy === 'files' ? '…' : t('act.import_files')}</Button>
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between"><Eyebrow>Apple Health / Apple Watch</Eyebrow>{badge('file')}</div>
        <p className="text-[13px] text-white/80">{t('act.ah_sub')}</p>
        <ol className="text-[12.5px] text-white/70 list-decimal pl-5 space-y-0.5">{[1, 2, 3, 4].map(i => <li key={i}>{t(`act.ah_step${i}`)}</li>)}</ol>
        {needConsent('appleHealth') ? <Button size="sm" onClick={() => grant('appleHealth')}>{t('act.consent_ah')}</Button> : <>
          <input ref={ahRef} type="file" accept=".xml,text/xml" className="hidden" onChange={e => { importAppleHealth(e.target.files); e.target.value = ''; }} />
          <Button className="w-full" disabled={busy === 'ah'} onClick={() => ahRef.current?.click()}><Download size={15} />{busy === 'ah' ? t('act.ah_busy') : t('act.ah_pick')}</Button></>}
        <p className="text-[11.5px] text-mute">{t('act.ah_note')}</p>
      </Card>

      {log.length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.sync_log')}</Eyebrow>
        <ul className="space-y-1 text-[12.5px]">{log.map((l, i) => <li key={i} className={l.ok ? 'text-white/80' : 'text-amber-200'}>{l.ok ? '✓' : '!'} {l.text}</li>)}</ul></Card>}

      <div>
        <Eyebrow className="mb-2">{t('act.dev_all')}</Eyebrow>
        <div className="space-y-2">{PLATFORMS.map(x => (
          <Card key={x.id} className="p-0 overflow-hidden">
            <button onClick={() => setOpen(open === x.id ? null : x.id)} className="w-full text-left px-4 py-3 flex items-center gap-3">
              <span className="flex-1 font-medium text-[14px]">{t(`act.pf.${x.id}`)}</span>{badge(x.status)}<ChevronDown size={16} className={cx('text-mute transition', open === x.id && 'rotate-180')} />
            </button>
            {open === x.id && <div className="px-4 pb-4 text-[12.5px] text-white/75 space-y-1">
              {(['data', 'sync', 'perm', 'native', 'approval', 'cost', 'limits'] as const).map(k => <div key={k}><span className="text-mute">{t(`act.pfk.${k}`)}: </span>{t(`act.pfd.${x.id}.${k}`)}</div>)}
            </div>}
          </Card>
        ))}</div>
      </div>
      <p className="text-[11.5px] text-mute flex gap-1.5"><Check size={13} className="shrink-0 mt-0.5" />{t('act.dev_honest')}</p>
    </div>
  );
}
