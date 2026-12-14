'use client';
// Connected Devices: what really works today (BLE heart-rate straps in Chromium browsers, file imports from any watch,
// Apple Health export) and an honest overview of platforms that need a native app or developer approval.
import { useRef, useState, useSyncExternalStore } from 'react';
import { fromParsed, isDuplicate } from '@/lib/activity/build';
import { AppleHealthParser, parseCsv, parseFit, parseGpx, parseTcx } from '@/lib/activity/formats';
import type { Activity } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle, Check, ChevronDown, Download } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, cx } from '@/ui/primitives';
import { hrHub } from './hrHub';

type Status = 'works' | 'file' | 'native' | 'approval' | 'unsupported';
const PLATFORMS: { id: string; status: Status }[] = [
  { id: 'ble_hr', status: 'works' }, { id: 'garmin', status: 'file' }, { id: 'apple_health', status: 'file' }, { id: 'apple_watch_live', status: 'native' },
  { id: 'health_connect', status: 'native' }, { id: 'garmin_api', status: 'approval' }, { id: 'polar', status: 'file' }, { id: 'coros', status: 'file' },
  { id: 'suunto', status: 'file' }, { id: 'wahoo', status: 'file' }, { id: 'fitbit', status: 'approval' }, { id: 'whoop', status: 'approval' }, { id: 'oura', status: 'approval' },
  { id: 'samsung', status: 'native' }, { id: 'strava', status: 'unsupported' }, { id: 'ble_power', status: 'native' },
];

export function Devices({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, saveActivity, importMetrics, setActivitySettings } = useApp();
  const st = state.activitySettings;
  const hr = useSyncExternalStore(hrHub.subscribe, hrHub.get, hrHub.get);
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
          <p className="text-[11.5px] text-mute">{t('act.ble_note')}</p>
        </>}
      </Card>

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
