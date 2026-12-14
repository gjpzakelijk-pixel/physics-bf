'use client';
// Activities & health hub: start/record, history, performance analysis (run/ride/swim/combat/strength), readiness & sleep,
// daily stats, training load, goals, routes, connected devices and privacy/settings.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { sportName } from '@/lib/activity/build';
import { parseGpxRoute, routeToGpx } from '@/lib/activity/formats';
import { fmtDur, fmtKm, fmtPace, haversine, routeLength } from '@/lib/activity/geo';
import { estimateMaxHr, zoneModel } from '@/lib/activity/hr';
import { dailyLoad, dayKey, insights, loadItems, loadTrend, personalRecords, readiness } from '@/lib/activity/load';
import type { Activity, ActivitySport, DailyMetric, Goal, PlannedRoute } from '@/lib/activity/types';
import { isCombat, isRide, isRun } from '@/lib/activity/types';
import { getExercise } from '@/lib/engine/exercises';
import { computePRs, sessionVolume } from '@/lib/engine/progression';
import { noteText } from '@/lib/i18n';
import { useApp } from '@/lib/store/app-store';
import { ChevronLeft, ChevronRight, Download, Moon, Play, Plus, Star, Trash2, Zap } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { ActivityDetail, PR_LABEL } from './ActivityDetail';
import { Bars, LineChart } from './Charts';
import { RoundTimer, readTimerRecovery } from './RoundTimer';
import { Devices } from './Devices';
import { LiveActivity, StartSheet, clearRecovery, readRecovery, type LiveConfig, type RecSnapshot } from './LiveActivity';
import { MapView } from './MapView';
import { buildActivity } from '@/lib/activity/build';

type Tab = 'start' | 'history' | 'analysis' | 'recovery' | 'daily' | 'load' | 'goals' | 'routes' | 'devices' | 'settings';
const TABS: Tab[] = ['start', 'history', 'analysis', 'recovery', 'daily', 'load', 'goals', 'routes', 'devices', 'settings'];
const DAY = 864e5;
const START_SPORTS: ActivitySport[] = ['run', 'walk', 'ride', 'mtb', 'trail_run', 'hike', 'outdoor_intervals', 'indoor_ride', 'swim_open'];
const PERIODS = [1, 7, 30, 90, 182, 365] as const;

export function ActivitiesHub({ open, inline, onClose, toast, goCoach }: { open: boolean; inline?: boolean; onClose: () => void; toast: (m: string) => void; goCoach: () => void }) {
  const { t, locale, state } = useApp();
  const [tab, setTab] = useState<Tab>('start');
  const [startSport, setStartSport] = useState<ActivitySport | null>(null);
  const [live, setLive] = useState<{ config: LiveConfig; resume?: RecSnapshot } | null>(null);
  const [view, setView] = useState<{ a: Activity; isNew?: boolean } | null>(null);
  const [combat, setCombat] = useState(false);
  const [rec, setRec] = useState<RecSnapshot | null>(null);
  const [trec, setTrec] = useState<ReturnType<typeof readTimerRecovery>>(null);
  const [timerResume, setTimerResume] = useState<ReturnType<typeof readTimerRecovery>>(null);
  useEffect(() => { if (open || inline) { setRec(readRecovery()); setTrec(readTimerRecovery()); } }, [open, inline]);
  if (!inline && (!open || typeof document === 'undefined')) return null;
  const consentGps = state.activitySettings.consent.gps;

  const body = (<>
      <div className={inline ? 'pt-2' : 'max-w-[520px] mx-auto px-5 pt-[max(env(safe-area-inset-top),14px)] pb-16'}>
        <div className="flex items-center gap-3 mb-4">
          {!inline && <button onClick={onClose} aria-label={t('perf.back')} className="size-10 grid place-items-center rounded-full bg-graphite border border-line"><ChevronLeft size={20} /></button>}
          <div><Eyebrow>{t('act.hub_sub')}</Eyebrow><div className="font-display uppercase font-bold text-2xl leading-none mt-1">{t('act.hub_title')}</div></div>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-4 sticky top-0 z-10 bg-ink/95 backdrop-blur pt-1">
          {TABS.map(x => <Chip key={x} active={tab === x} onClick={() => setTab(x)} className="shrink-0">{t(`act.tab.${x}`)}</Chip>)}
        </div>

        {tab === 'start' && <div className="space-y-4">
          {trec && <Card className="p-4 border-amber-300/40"><Eyebrow className="mb-1">{t('tm.recover_title')}</Eyebrow>
            <p className="text-[13px] text-white/80">{t('tm.recover_sub', { n: trec.clock.phases[trec.clock.idx]?.round ?? 0, m: trec.clock.phases.filter(x => x.kind === 'work').length })}</p>
            <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => { setTimerResume(trec); setTrec(null); setCombat(true); }}>{t('act.recover_resume')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { try { localStorage.removeItem('physicsbf:timer:v1'); } catch { /* ignore */ } setTrec(null); }}>{t('act.discard')}</Button></div></Card>}
          <Card className="p-5 flex items-center gap-3 bg-[radial-gradient(120%_140%_at_100%_0%,rgba(142,209,252,0.18),transparent_60%)]" onClick={() => setCombat(true)}><div className="size-11 rounded-2xl bg-lime text-ink grid place-items-center shrink-0"><Zap size={20} /></div><div className="flex-1"><div className="font-display uppercase font-bold text-lg leading-none">{t('act.combat_title')}</div><div className="text-[12px] text-mute">{t('act.combat_sub')}</div></div><ChevronRight size={18} className="text-mute" /></Card>
          {rec && <Card className="p-4 border-amber-300/40"><Eyebrow className="mb-1">{t('act.recover_title')}</Eyebrow>
            <p className="text-[13px] text-white/80">{t('act.recover_sub', { name: sportName(rec.sport, locale), d: fmtKm(rec.samples[rec.samples.length - 1]?.d ?? 0), t: fmtDur(rec.activeMs / 1000) })}</p>
            <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => { setLive({ config: { sport: rec.sport }, resume: rec }); setRec(null); }}>{t('act.recover_resume')}</Button>
              <Button size="sm" variant="soft" onClick={() => { const a = buildActivity({ sport: rec.sport, startedAt: rec.startedAt, source: 'gps', samples: rec.samples, weightKg: state.profile!.weightKg, locale, laps: rec.laps, durationSec: Math.round(rec.activeMs / 1000) }); clearRecovery(); setRec(null); setView({ a, isNew: true }); }}>{t('act.recover_save')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { clearRecovery(); setRec(null); }}>{t('act.discard')}</Button></div></Card>}
          {!consentGps ? <ConsentGps /> : <>
            <Eyebrow>{t('act.choose_sport')}</Eyebrow>
            <div className="grid grid-cols-3 gap-2">{START_SPORTS.map(s => <button key={s} onClick={() => setStartSport(s)} className="rounded-2xl bg-graphite border border-line p-3 text-left active:scale-[0.98]"><Play size={15} className="text-lime mb-1.5" /><div lang={locale} className="text-[12.5px] font-semibold leading-tight [overflow-wrap:anywhere] [hyphens:auto]">{sportName(s, locale)}</div></button>)}</div>
          </>}
          <Card className="p-4 flex items-center gap-3" onClick={() => setTab('devices')}><Download size={20} className="text-lime" /><div className="flex-1"><div className="font-semibold">{t('act.import_title')}</div><div className="text-[12px] text-mute">{t('act.import_sub')}</div></div><ChevronRight size={18} className="text-mute" /></Card>
          <Insights goCoach={() => { onClose(); goCoach(); }} />
          <p className="text-[11.5px] text-mute">{t('act.pwa_note')}</p>
        </div>}
        {tab === 'history' && <History onOpen={a => setView({ a })} />}
        {tab === 'analysis' && <Analysis onOpen={a => setView({ a })} />}
        {tab === 'recovery' && <Recovery toast={toast} />}
        {tab === 'daily' && <Daily />}
        {tab === 'load' && <Load />}
        {tab === 'goals' && <Goals toast={toast} />}
        {tab === 'routes' && <Routes toast={toast} onUse={r => { setStartSport('run'); setTimeout(() => {}, 0); toast(r.name); }} />}
        {tab === 'devices' && <Devices toast={toast} />}
        {tab === 'settings' && <Settings toast={toast} />}
      </div>

      <Sheet open={!!startSport} onClose={() => setStartSport(null)} title={startSport ? sportName(startSport, locale) : ''}>
        {startSport && <StartSheet sport={startSport} onStart={c => { setStartSport(null); setLive({ config: c }); }} />}
      </Sheet>
      <Sheet open={combat} onClose={() => { setCombat(false); setTimerResume(null); }} title={t('act.combat_title')} full>
        {combat && <RoundTimer resumeRec={timerResume} onDone={a => { setCombat(false); setTimerResume(null); setView({ a, isNew: true }); }} />}
      </Sheet>
      <Sheet open={!!view} onClose={() => setView(null)} title={view?.isNew ? t('act.summary') : t('act.activity')} full>
        {view && <ActivityDetail activity={view.a} isNew={view.isNew} onSaved={() => { setView(null); toast(t('act.saved')); setTab('history'); }} onDeleted={() => setView(null)} />}
      </Sheet>
      {live && <LiveActivity config={live.config} resume={live.resume} onClose={() => setLive(null)} onDone={a => { setLive(null); setView({ a, isNew: true }); }} />}
  </>);
  if (inline) return body;
  return createPortal(
    <div className="fixed inset-0 z-40 bg-ink overflow-y-auto overscroll-contain" role="dialog" aria-modal="true">{body}</div>,
    document.body,
  );
}

function ConsentGps() {
  const { t, state, setActivitySettings } = useApp();
  const st = state.activitySettings;
  return <Card className="p-5 space-y-3"><Eyebrow>{t('act.consent_gps_title')}</Eyebrow><p className="text-[13.5px] text-white/80">{t('act.consent_gps')}</p>
    <Button className="w-full" onClick={() => setActivitySettings({ ...st, consent: { ...st.consent, gps: true, at: new Date().toISOString() } })}>{t('act.consent_yes')}</Button></Card>;
}

function useFiltered() {
  const { state } = useApp();
  const [days, setDays] = useState<number>(30);
  const [sport, setSport] = useState<string>('all');
  const [device, setDevice] = useState<string>('all');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const list = useMemo(() => state.activities.filter(a => {
    const t0 = new Date(a.startedAt).getTime();
    if (from && to) { if (a.startedAt.slice(0, 10) < from || a.startedAt.slice(0, 10) > to) return false; }
    else if (Date.now() - t0 > days * DAY) return false;
    if (sport !== 'all' && (sport === 'run' ? !isRun(a.sport) : sport === 'ride' ? !isRide(a.sport) : sport === 'combat' ? !isCombat(a.sport) : sport === 'swim' ? !a.sport.startsWith('swim') : a.sport !== sport)) return false;
    if (device !== 'all' && (a.device ?? a.source) !== device) return false;
    return true;
  }), [state.activities, days, sport, device, from, to]);
  const devices = [...new Set(state.activities.map(a => a.device ?? a.source))];
  return { list, days, setDays, sport, setSport, device, setDevice, from, setFrom, to, setTo, devices };
}

function Filters(f: ReturnType<typeof useFiltered>) {
  const { t } = useApp();
  const [custom, setCustom] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{PERIODS.map(d => <Chip key={d} className="h-8 text-[12px] shrink-0" active={!custom && f.days === d} onClick={() => { setCustom(false); f.setFrom(''); f.setTo(''); f.setDays(d); }}>{t(`act.per.${d}`)}</Chip>)}
        <Chip className="h-8 text-[12px] shrink-0" active={custom} onClick={() => setCustom(true)}>{t('act.per.custom')}</Chip></div>
      {custom && <div className="grid grid-cols-2 gap-2"><input type="date" value={f.from} onChange={e => f.setFrom(e.target.value)} className={inputCls} /><input type="date" value={f.to} onChange={e => f.setTo(e.target.value)} className={inputCls} /></div>}
      <div className="flex gap-2">
        <select value={f.sport} onChange={e => f.setSport(e.target.value)} className={cx(inputCls, 'h-10 text-[13px]')}>{['all', 'run', 'ride', 'swim', 'combat', 'hiit', 'mobility', 'walk', 'hike', 'row', 'other'].map(s => <option key={s} value={s}>{t(`act.fs.${s}`)}</option>)}</select>
        <select value={f.device} onChange={e => f.setDevice(e.target.value)} className={cx(inputCls, 'h-10 text-[13px]')}><option value="all">{t('act.all_devices')}</option>{f.devices.map(d => <option key={d} value={d}>{t(`act.src.${d}`) !== `act.src.${d}` ? t(`act.src.${d}`) : d}</option>)}</select>
      </div>
    </div>
  );
}

function History({ onOpen }: { onOpen: (a: Activity) => void }) {
  const { t, locale } = useApp();
  const f = useFiltered();
  const total = f.list.reduce((a, x) => ({ d: a.d + x.distanceM, s: a.s + x.durationSec }), { d: 0, s: 0 });
  return (
    <div className="space-y-3">
      <Filters {...f} />
      <div className="grid grid-cols-3 gap-2 text-center">{[[String(f.list.length), t('act.n_acts')], [fmtKm(total.d), 'km'], [fmtDur(total.s), t('act.st.time')]].map(([v, l]) => <div key={l} className="rounded-2xl bg-graphite py-2"><div className="font-display text-xl font-bold">{v}</div><div className="text-[10.5px] text-mute uppercase">{l}</div></div>)}</div>
      {!f.list.length && <p className="text-[13px] text-mute">{t('act.none')}</p>}
      {f.list.map(a => (
        <Card key={a.id} onClick={() => onOpen(a)} className="p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[14.5px] truncate">{a.name}</div>
            <div className="text-[12px] text-mute">{new Date(a.startedAt).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {t(`act.src.${a.source}`)}{a.device ? ` · ${a.device}` : ''}</div>
          </div>
          <div className="text-right text-[13px] tabular-nums">{a.distanceM > 0 && <div className="font-semibold">{fmtKm(a.distanceM)} km</div>}<div className="text-mute">{fmtDur(a.durationSec)}{a.avgHr ? ` · ♥${a.avgHr}` : ''}</div></div>
        </Card>
      ))}
    </div>
  );
}

function weeks(list: Activity[], n: number, val: (a: Activity) => number) {
  const now = new Date(); const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: n }, (_, i) => { const s = monday.getTime() - (n - 1 - i) * 7 * DAY; return list.filter(a => { const x = new Date(a.startedAt).getTime(); return x >= s && x < s + 7 * DAY; }).reduce((acc, a) => acc + val(a), 0); });
}

function Analysis({ onOpen }: { onOpen: (a: Activity) => void }) {
  const { t, locale, state } = useApp();
  const [kind, setKind] = useState<'run' | 'ride' | 'swim' | 'combat' | 'strength'>('run');
  const acts = state.activities;
  const runs = acts.filter(a => isRun(a.sport)).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const rides = acts.filter(a => isRide(a.sport)).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const swims = acts.filter(a => a.sport.startsWith('swim'));
  const fights = acts.filter(a => a.rounds?.length).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const wl = ['-7', '-6', '-5', '-4', '-3', '-2', '-1', t('act.this_wk')];
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{(['run', 'ride', 'swim', 'combat', 'strength'] as const).map(k => <Chip key={k} active={kind === k} onClick={() => setKind(k)} className="h-9 shrink-0">{t(`act.an_tab.${k}`)}</Chip>)}</div>
      {kind === 'run' && (runs.length ? <>
        <Card className="p-4"><Eyebrow className="mb-2">{t('act.weekly_km')}</Eyebrow><Bars values={weeks(runs, 8, a => a.distanceM / 1000)} labels={wl} fmt={v => v.toFixed(1)} highlightLast /></Card>
        <Card className="p-4"><Eyebrow className="mb-2">{t('act.monthly_km')}</Eyebrow><Bars values={Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - (5 - i)); const k = d.toISOString().slice(0, 7); return runs.filter(a => a.startedAt.slice(0, 7) === k).reduce((x, a) => x + a.distanceM / 1000, 0); })}
          labels={Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - (5 - i)); return d.toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { month: 'short' }); })} fmt={v => v.toFixed(0)} highlightLast /></Card>
        <PRTable acts={acts} onOpen={onOpen} />
        {runs.filter(a => a.distanceM > 1000).length >= 2 && <Card className="p-4 space-y-3">
          <LineChart xs={runs.filter(a => a.distanceM > 1000).map((_, i) => i)} ys={runs.filter(a => a.distanceM > 1000).map(a => a.movingSec / (a.distanceM / 1000))} invert label={t('act.pace_trend')} fmt={fmtPace} />
          {runs.filter(a => a.avgHr && a.distanceM > 1000).length >= 2 && <LineChart xs={runs.filter(a => a.avgHr && a.distanceM > 1000).map((_, i) => i)} color="#f56565"
            ys={runs.filter(a => a.avgHr && a.distanceM > 1000).map(a => Math.round((a.distanceM / a.movingSec) * 60 / a.avgHr! * 100) / 100)} label={t('act.efficiency')} fmt={v => v.toFixed(2)} />}
          <p className="text-[11px] text-mute">{t('act.efficiency_note')}</p>
          {runs.some(a => a.avgCad) && <p className="text-[13px]">{t('act.cadence_avg', { c: Math.round(runs.filter(a => a.avgCad).slice(-5).reduce((x, a) => x + a.avgCad!, 0) / Math.min(5, runs.filter(a => a.avgCad).length)) })}</p>}
        </Card>}
      </> : <Empty />)}
      {kind === 'ride' && (rides.length ? <>
        <Card className="p-4"><Eyebrow className="mb-2">{t('act.weekly_km')}</Eyebrow><Bars values={weeks(rides, 8, a => a.distanceM / 1000)} labels={wl} fmt={v => v.toFixed(0)} highlightLast /></Card>
        <div className="grid grid-cols-2 gap-2">{[[String(rides.filter(a => a.sport !== 'indoor_ride').length), t('act.outdoor')], [String(rides.filter(a => a.sport === 'indoor_ride').length), t('act.indoor')]].map(([v, l]) => <div key={l} className="rounded-2xl bg-graphite p-3"><div className="font-display text-2xl font-bold">{v}</div><div className="text-[11px] text-mute uppercase">{l}</div></div>)}</div>
        <PowerCard rides={rides} />
      </> : <Empty />)}
      {kind === 'swim' && (swims.length ? swims.map(a => <Card key={a.id} className="p-4" onClick={() => onOpen(a)}><div className="font-semibold">{a.name}</div><div className="text-[12.5px] text-mute">{a.sport === 'swim_pool' ? t('act.pool_swim') : t('act.open_swim')} · {a.distanceM} m · {a.distanceM > 0 ? `${fmtPace((a.movingSec || a.durationSec) / (a.distanceM / 100))} /100 m` : ''}{a.pool?.lengths ? ` · ${a.pool.lengths} ${t('act.lengths')}` : ''}</div></Card>)
        : <Card className="p-4 text-[13px] text-white/75">{t('act.swim_note')}</Card>)}
      {kind === 'combat' && (fights.length ? <>
        <Card className="p-4"><LineChart xs={fights.map((_, i) => i)} ys={fights.map(a => { const r = a.rounds!.filter(x => x.recovery != null); return r.length ? r.reduce((x, y) => x + y.recovery!, 0) / r.length : undefined; })} label={t('act.combat_rec_trend')} fmt={v => `${Math.round(v)} bpm`} />
          <p className="text-[11px] text-mute mt-2">{t('act.combat_note')}</p></Card>
        {fights.slice(-5).reverse().map(a => <Card key={a.id} className="p-4" onClick={() => onOpen(a)}><div className="font-semibold">{a.name}</div><div className="text-[12.5px] text-mute">{new Date(a.startedAt).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB')} · ⌀ {a.avgHr ?? '–'} bpm · RPE {a.rpe ?? '–'}</div></Card>)}
      </> : <Empty />)}
      {kind === 'strength' && <StrengthCard />}
    </div>
  );
}
function Empty() { const { t } = useApp(); return <p className="text-[13px] text-mute">{t('act.none')}</p>; }

function PRTable({ acts, onOpen }: { acts: Activity[]; onOpen: (a: Activity) => void }) {
  const { t, locale } = useApp();
  const prs = personalRecords(acts, a => a.bests ?? {});
  const keys = Object.keys(PR_LABEL).filter(k => prs[k]);
  if (!keys.length) return null;
  return <Card className="p-4"><Eyebrow className="mb-2">{t('act.prs')}</Eyebrow>
    <div className="divide-y divide-line">{keys.map(k => <button key={k} onClick={() => { const a = acts.find(x => x.id === prs[k].id); if (a) onOpen(a); }} className="w-full flex justify-between py-2 text-[13.5px]"><span>{PR_LABEL[k]}</span><span className="tabular-nums"><b>{fmtDur(prs[k].sec)}</b> <span className="text-mute text-[11px]">{new Date(prs[k].at).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span></span></button>)}</div>
    <p className="text-[11px] text-mute mt-2">{t('act.pr_note')}</p></Card>;
}

function PowerCard({ rides }: { rides: Activity[] }) {
  const { t, state } = useApp();
  const withP = rides.filter(a => a.avgPwr);
  if (!withP.length) return <Card className="p-4 text-[13px] text-white/75">{t('act.no_power')}</Card>;
  // FTP estimate: 95 % of best 20-minute average power (only from rides with a power meter).
  let best20 = 0;
  for (const a of withP) { const s = a.samples.filter(x => x.pwr != null); for (let i = 0, j = 0, sum = 0; i < s.length; i++) { sum += s[i].pwr!; while (s[i].t - s[j].t > 1200) { sum -= s[j].pwr!; j++; } if (s[i].t - s[j].t >= 1190) best20 = Math.max(best20, sum / (i - j + 1)); } }
  const ftp = best20 ? Math.round(best20 * 0.95) : null;
  const kg = state.profile!.weightKg;
  return <Card className="p-4 space-y-2"><Eyebrow>{t('act.power')}</Eyebrow>
    <div className="grid grid-cols-3 gap-2 text-center">{[[`${Math.round(withP.reduce((x, a) => x + a.avgPwr!, 0) / withP.length)} W`, t('act.avg_pwr')], [`${Math.max(...withP.map(a => a.maxPwr ?? 0))} W`, t('act.max_pwr')], [ftp ? `${ftp} W` : '–', 'FTP*']].map(([v, l]) => <div key={l} className="rounded-xl bg-graphite py-2"><div className="font-bold">{v}</div><div className="text-[10.5px] text-mute">{l}</div></div>)}</div>
    {ftp && <p className="text-[12.5px]">{(ftp / kg).toFixed(2).replace('.', ',')} W/kg · Z2 {Math.round(ftp * 0.56)}–{Math.round(ftp * 0.75)} W · Z4 {Math.round(ftp * 0.91)}–{Math.round(ftp * 1.05)} W</p>}
    <p className="text-[11px] text-mute">{t('act.ftp_note')}</p></Card>;
}

function StrengthCard() {
  const { t, locale, state } = useApp();
  const fin = state.sessions.filter(s => s.status === 'finished');
  if (!fin.length) return <Empty />;
  const prs = computePRs(fin).sort((a, b) => b.e1rm - a.e1rm).slice(0, 6);
  const muscles = new Map<string, number>();
  fin.filter(s => Date.now() - new Date(s.startedAt).getTime() < 7 * DAY).forEach(s => s.sets.filter(x => x.completed).forEach(x => getExercise(x.exerciseId)?.primary.slice(0, 1).forEach(m => muscles.set(m, (muscles.get(m) ?? 0) + 1))));
  return <>
    <Card className="p-4"><Eyebrow className="mb-2">{t('act.volume_week')}</Eyebrow><Bars values={Array.from({ length: 8 }, (_, i) => { const e = Date.now() - (7 - i) * 7 * DAY; return fin.filter(s => { const x = new Date(s.startedAt).getTime(); return x > e - 7 * DAY && x <= e; }).reduce((a, s) => a + sessionVolume(s), 0) / 1000; })} labels={['-7', '-6', '-5', '-4', '-3', '-2', '-1', t('act.this_wk')]} fmt={v => v.toFixed(1)} highlightLast />
      <p className="text-[11px] text-mute mt-1">{t('act.volume_unit')}</p></Card>
    {muscles.size > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.sets_muscle')}</Eyebrow><div className="grid grid-cols-2 gap-1 text-[13px]">{[...muscles.entries()].sort((a, b) => b[1] - a[1]).map(([m, n]) => <div key={m} className="flex justify-between"><span className="text-white/75">{t(`m.${m}`)}</span><b>{n}</b></div>)}</div></Card>}
    <Card className="p-4"><Eyebrow className="mb-2">{t('act.e1rm')}</Eyebrow>{prs.map(p => <div key={p.exerciseId} className="flex justify-between text-[13.5px] py-1"><span>{getExercise(p.exerciseId)?.name[locale]}</span><span className="tabular-nums"><b>~{Math.round(p.e1rm)} kg</b> <span className="text-mute text-[11px]">({p.kg}×{p.reps})</span></span></div>)}
      <p className="text-[11px] text-mute mt-2">{t('act.e1rm_note')}</p></Card>
  </>;
}

function Insights({ goCoach }: { goCoach: () => void }) {
  const { t, state } = useApp();
  const notes = useMemo(() => state.profile ? insights(state.activities, state.sessions, state.dailyMetrics, state.goals, state.profile, state.activitySettings) : [], [state.activities, state.sessions, state.dailyMetrics, state.goals, state.profile, state.activitySettings]);
  if (!notes.length) return null;
  return <Card className="p-4"><Eyebrow className="mb-2">{t('act.insights')}</Eyebrow><ul className="space-y-2 text-[13.5px] text-white/85">{notes.map((n, i) => <li key={i}>• {noteText(t, n)}</li>)}</ul>
    <Button size="sm" variant="soft" className="mt-3" onClick={goCoach}>{t('act.ask_coach')}</Button></Card>;
}

function Recovery({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, checkin, applyProposal, today } = useApp();
  const p = state.profile!;
  const items = useMemo(() => loadItems(state.activities, state.sessions, p, state.activitySettings), [state.activities, state.sessions, p, state.activitySettings]);
  const comps = (p.athlete?.competitions ?? []).map(c => c.date);
  const r = readiness(state.dailyMetrics, items, comps);
  const [c, setC] = useState({ sleep: 3, fatigue: 3, recovery: 3, soreness: 2, stress: 2 });
  const sleep = state.dailyMetrics.filter(m => m.type === 'sleep_min').sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const stage = (type: DailyMetric['type'], d: string) => state.dailyMetrics.find(m => m.type === type && m.date === d)?.value ?? 0;
  const beds = state.dailyMetrics.filter(m => m.type === 'bedtime').slice(-14).map(m => m.value);
  const sd = beds.length >= 4 ? Math.round(Math.sqrt(beds.reduce((a, b) => a + (b - beds.reduce((x, y) => x + y, 0) / beds.length) ** 2, 0) / beds.length)) : null;
  const act = async (kind: string) => {
    const actions = kind === 'reduce' ? [{ type: 'reduce_volume' as const }] : kind === 'light' && today ? [{ type: 'easier' as const, dayId: today.id }] : kind === 'mobility' ? [{ type: 'mode' as const, mode: 'mobility' as const, on: true }] : [];
    if (!actions.length) { toast(t('act.rest_tip')); return; }
    await applyProposal({ actions, reasons: [{ key: 'act.ready_reason', params: { s: r.score ?? 0 } }], summary: { key: `act.ready_do.${kind}` } }, 'rules'); toast('✓');
  };
  const scale = (k: keyof typeof c, label: string) => <div><div className="text-[12.5px] mb-1">{label}</div><Segmented value={c[k]} onChange={v => setC({ ...c, [k]: v })} options={[1, 2, 3, 4, 5].map(v => ({ value: v, label: String(v) }))} /></div>;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <Eyebrow>{t('act.readiness')}</Eyebrow>
        {r.score != null ? <><div className="font-display text-6xl font-bold mt-1">{r.score}<span className="text-xl text-mute">/100</span></div><p className="text-[14px] text-white/85 mt-1">{t(`act.adv.${r.advice}`)}</p></>
          : <p className="text-[13.5px] text-white/75 mt-1">{t('act.ready_insufficient', { n: r.parts.length })}</p>}
        {r.competitionSoon && <p className="text-[12.5px] text-amber-200 mt-2">{t('act.ready_comp')}</p>}
        <div className="mt-3 space-y-1.5 text-[12.5px]">{r.parts.map(x => <div key={x.key} className="flex justify-between"><span className="text-white/80">{t(`act.rp.${x.key}`, x.detail as any)}</span><b className="tabular-nums">{x.score}</b></div>)}</div>
        {r.missing.length > 0 && <p className="text-[11.5px] text-mute mt-2">{t('act.ready_missing')}: {r.missing.map(k => t(`act.rpk.${k}`)).join(', ')}</p>}
        <p className="text-[11px] text-mute mt-2">{t('act.ready_how')}</p>
        {r.score != null && r.advice !== 'normal' && <div className="flex flex-wrap gap-2 mt-3">{(['reduce', 'light', 'mobility', 'rest'] as const).map(k => <Button key={k} size="sm" variant="soft" onClick={() => act(k)}>{t(`act.ready_do.${k}`)}</Button>)}</div>}
      </Card>
      <Card className="p-5 space-y-3"><Eyebrow>{t('perf.checkin')}</Eyebrow>
        {scale('sleep', t('perf.sleep'))}{scale('fatigue', t('perf.fatigue'))}{scale('soreness', t('act.soreness'))}{scale('stress', t('act.stress'))}{scale('recovery', t('perf.recovery_rating'))}
        <Button className="w-full" onClick={async () => { await checkin(c); toast('✓'); }}>{t('perf.save_checkin')}</Button></Card>
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-2"><Moon size={15} className="text-lime" /><Eyebrow>{t('act.sleep')}</Eyebrow></div>
        {sleep.length ? <>
          <Bars values={sleep.map(m => m.value / 60)} labels={sleep.map(m => m.date.slice(8))} fmt={v => v.toFixed(1)} highlightLast />
          {sleep.some(m => stage('sleep_deep_min', m.date)) && <p className="text-[12.5px] mt-2">{t('act.sleep_stages', { deep: stage('sleep_deep_min', sleep[sleep.length - 1].date), rem: stage('sleep_rem_min', sleep[sleep.length - 1].date), core: stage('sleep_core_min', sleep[sleep.length - 1].date) })}</p>}
          {sd != null && <p className="text-[12.5px] mt-1">{t('act.sleep_consistency', { m: sd })}</p>}
          <p className="text-[11px] text-mute mt-2">{t('act.sleep_note')}</p>
        </> : <p className="text-[13px] text-mute">{t('act.sleep_none')}</p>}
      </Card>
      <p className="text-[11px] text-mute">{t('act.no_diag')}</p>
    </div>
  );
}

const DAILY_TYPES: DailyMetric['type'][] = ['steps', 'distance', 'active_min', 'active_kcal', 'resting_hr', 'hrv', 'sleep_min', 'weight', 'body_fat', 'resp_rate', 'spo2', 'vo2max'];
function Daily() {
  const { t, locale, state } = useApp();
  const days = [...new Set(state.dailyMetrics.map(m => m.date))].sort().reverse();
  const [day, setDay] = useState(days[0] ?? dayKey(new Date()));
  const ms = state.dailyMetrics.filter(m => m.date === day && DAILY_TYPES.includes(m.type));
  const trainMin = state.activities.filter(a => dayKey(a.startedAt) === day).reduce((a, x) => a + x.durationSec / 60, 0) + state.sessions.filter(s => s.finishedAt && dayKey(s.startedAt) === day).reduce((a, s) => a + (new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime()) / 60000, 0);
  const fmtV = (m: DailyMetric) => m.type === 'distance' ? `${fmtKm(m.value)} km` : m.type === 'sleep_min' ? fmtDur(m.value * 60).replace(/:00$/, '') + ' u' : `${Math.round(m.value * 10) / 10} ${m.unit}`;
  return (
    <div className="space-y-3">
      {days.length > 0 && <select value={day} onChange={e => setDay(e.target.value)} className={inputCls}>{days.slice(0, 60).map(d => <option key={d} value={d}>{new Date(d + 'T12:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</option>)}</select>}
      {!ms.length && trainMin === 0 ? <Card className="p-4 text-[13px] text-white/75">{t('act.daily_none')}</Card> :
        <div className="grid grid-cols-2 gap-2">
          {trainMin > 0 && <div className="rounded-2xl bg-graphite p-3"><div className="font-display text-2xl font-bold">{Math.round(trainMin)} min</div><div className="text-[11px] text-mute uppercase">{t('act.train_min')}</div><div className="text-[10px] text-lime mt-0.5">{t('act.q.measured')}</div></div>}
          {ms.map(m => <div key={m.id} className="rounded-2xl bg-graphite p-3"><div className="font-display text-2xl font-bold">{fmtV(m)}</div><div className="text-[11px] text-mute uppercase">{t(`act.dm.${m.type}`)}</div><div className={cx('text-[10px] mt-0.5', m.quality === 'estimated' ? 'text-amber-200' : 'text-white/50')}>{t(`act.q.${m.quality}`)} · {t(`act.src.${m.source}`)}</div></div>)}
        </div>}
      <p className="text-[11px] text-mute">{t('act.daily_note')}</p>
    </div>
  );
}

function Load() {
  const { t, state } = useApp();
  const p = state.profile!;
  const items = useMemo(() => loadItems(state.activities, state.sessions, p, state.activitySettings), [state.activities, state.sessions, p, state.activitySettings]);
  const d = dailyLoad(items, 28);
  const lt = loadTrend(items);
  const recent = items.filter(x => Date.now() - new Date(x.date).getTime() < 7 * DAY);
  const bySport = new Map<string, number>(); recent.forEach(x => bySport.set(x.sport, (bySport.get(x.sport) ?? 0) + x.load));
  return (
    <div className="space-y-4">
      <Card className="p-4"><Eyebrow className="mb-2">{t('act.load_28')}</Eyebrow><Bars values={d.map(x => x.load)} labels={d.map((x, i) => (i % 7 === 6 ? x.date.slice(8) : ''))} highlightLast /></Card>
      <div className="grid grid-cols-3 gap-2 text-center">{[[String(lt.acute), t('act.acute')], [String(lt.chronic), t('act.chronic')], [lt.ratio != null ? String(lt.ratio).replace('.', ',') : '–', t('act.ratio')]].map(([v, l]) => <div key={l} className="rounded-2xl bg-graphite py-2"><div className="font-display text-2xl font-bold">{v}</div><div className="text-[10.5px] text-mute uppercase">{l}</div></div>)}</div>
      {lt.ratio == null && <p className="text-[12px] text-mute">{t('act.ratio_wait')}</p>}
      {[...bySport.entries()].length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.load_by_sport')}</Eyebrow>{[...bySport.entries()].map(([s, v]) => <div key={s} className="flex justify-between text-[13.5px] py-0.5"><span>{s === 'gym' ? t('nav.training') : sportName(s as ActivitySport, 'nl')}</span><b>{v}</b></div>)}</Card>}
      {lt.legs7 > 0 && recent.filter(x => x.legs >= 0.6).length >= 3 && <Card className="p-4 text-[13px] text-amber-200">{t('act.legs_overlap')}</Card>}
      <p className="text-[11px] text-mute">{t('act.load_how', { e: items.filter(x => x.method === 'estimated').length })}</p>
    </div>
  );
}

function goalProgress(g: Goal, st: ReturnType<typeof useApp>['state']): { cur: number | null; pct: number; label: string } {
  const week = (f: (a: Activity) => boolean) => st.activities.filter(a => f(a) && Date.now() - new Date(a.startedAt).getTime() < 7 * DAY).reduce((x, a) => x + a.distanceM / 1000, 0);
  switch (g.type) {
    case 'run_time': { const best = Math.min(...st.activities.map(a => a.bests?.[String(g.distanceM)] ?? Infinity)); return isFinite(best) ? { cur: best, pct: Math.min(100, (g.target / best) * 100), label: fmtDur(best) } : { cur: null, pct: 0, label: '–' }; }
    case 'run_weekly_km': { const v = week(a => isRun(a.sport)); return { cur: v, pct: Math.min(100, (v / g.target) * 100), label: `${v.toFixed(1)} km` }; }
    case 'ride_weekly_km': { const v = week(a => isRide(a.sport)); return { cur: v, pct: Math.min(100, (v / g.target) * 100), label: `${v.toFixed(0)} km` }; }
    case 'sessions_per_week': { const n = st.activities.filter(a => Date.now() - new Date(a.startedAt).getTime() < 7 * DAY).length + st.sessions.filter(s => s.status === 'finished' && Date.now() - new Date(s.startedAt).getTime() < 7 * DAY).length; return { cur: n, pct: Math.min(100, (n / g.target) * 100), label: String(n) }; }
    case 'strength_pr': { const pr = computePRs(st.sessions.filter(s => s.status === 'finished')).find(x => x.exerciseId === g.exerciseId); return pr ? { cur: pr.e1rm, pct: Math.min(100, (pr.e1rm / g.target) * 100), label: `~${Math.round(pr.e1rm)} kg` } : { cur: null, pct: 0, label: '–' }; }
    case 'combat_recovery': { const r = st.activities.filter(a => a.rounds && Date.now() - new Date(a.startedAt).getTime() < 30 * DAY).flatMap(a => a.rounds!.map(x => x.recovery).filter((x): x is number => x != null)); const v = r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; return { cur: v, pct: v ? Math.min(100, (v / g.target) * 100) : 0, label: v ? `${Math.round(v)} bpm` : '–' }; }
    case 'sleep_consistency': { const b = st.dailyMetrics.filter(m => m.type === 'bedtime').slice(-14).map(m => m.value); if (b.length < 4) return { cur: null, pct: 0, label: '–' }; const m = b.reduce((x, y) => x + y, 0) / b.length; const sd = Math.sqrt(b.reduce((x, y) => x + (y - m) ** 2, 0) / b.length); return { cur: sd, pct: Math.min(100, (g.target / Math.max(1, sd)) * 100), label: `± ${Math.round(sd)} min` }; }
    default: { const c = st.profile?.athlete?.competitions.find(x => x.date >= new Date().toISOString().slice(0, 10)); return { cur: null, pct: 0, label: c ? `${c.name} · ${c.date}` : '–' }; }
  }
}

function Goals({ toast }: { toast: (m: string) => void }) {
  const { t, locale, state, saveGoal, deleteGoal } = useApp();
  const [type, setType] = useState<Goal['type']>('run_time');
  const [target, setTarget] = useState('25:00'); const [dist, setDist] = useState('5000'); const [ex, setEx] = useState('bb_back_squat');
  const parse = () => type === 'run_time' ? (() => { const [m, s] = target.split(':').map(Number); return m * 60 + (s || 0); })() : Number(target.replace(',', '.'));
  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3"><Eyebrow>{t('act.goal_new')}</Eyebrow>
        <select value={type} onChange={e => { setType(e.target.value as Goal['type']); setTarget(e.target.value === 'run_time' ? '25:00' : ''); }} className={inputCls}>
          {(['run_time', 'run_weekly_km', 'ride_weekly_km', 'sessions_per_week', 'strength_pr', 'combat_recovery', 'sleep_consistency', 'competition_prep'] as Goal['type'][]).map(g => <option key={g} value={g}>{t(`act.gt.${g}`)}</option>)}</select>
        {type === 'run_time' && <select value={dist} onChange={e => setDist(e.target.value)} className={inputCls}>{Object.entries(PR_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        {type === 'strength_pr' && <select value={ex} onChange={e => setEx(e.target.value)} className={inputCls}>{[...new Set(state.sessions.flatMap(s => s.sets.map(x => x.exerciseId)).concat(['bb_back_squat', 'bb_bench_press', 'bb_deadlift']))].map(id => <option key={id} value={id}>{getExercise(id)?.name[locale] ?? id}</option>)}</select>}
        {type !== 'competition_prep' && <input value={target} onChange={e => setTarget(e.target.value)} placeholder={t(`act.gu.${type}`)} className={inputCls} />}
        <Button className="w-full" disabled={type !== 'competition_prep' && !(parse() > 0)} onClick={async () => { await saveGoal({ id: crypto.randomUUID(), type, target: type === 'competition_prep' ? 1 : parse(), distanceM: type === 'run_time' ? Number(dist) : undefined, exerciseId: type === 'strength_pr' ? ex : undefined, createdAt: new Date().toISOString() }); toast('✓'); }}><Plus size={15} />{t('act.goal_add')}</Button>
      </Card>
      {state.goals.map(g => { const pr = goalProgress(g, state); return (
        <Card key={g.id} className="p-4">
          <div className="flex justify-between items-start"><div><div className="font-semibold text-[14px]">{t(`act.gt.${g.type}`)}{g.type === 'run_time' ? ` · ${PR_LABEL[String(g.distanceM)]} < ${fmtDur(g.target)}` : g.type === 'strength_pr' ? ` · ${getExercise(g.exerciseId!)?.name[locale]} ${g.target} kg` : g.type !== 'competition_prep' ? ` · ${g.target}` : ''}</div>
            <div className="text-[12px] text-mute">{t('act.goal_now')}: {pr.label}</div></div>
            <button aria-label="delete" onClick={() => deleteGoal(g.id)} className="text-white/40"><Trash2 size={15} /></button></div>
          {g.type !== 'competition_prep' && <div className="h-2 rounded-full bg-white/5 mt-2 overflow-hidden"><div className="h-full bg-lime" style={{ width: `${pr.pct}%` }} /></div>}
          {pr.pct >= 100 && <p className="text-[12px] text-lime mt-1">🏆 {t('act.goal_reached')}</p>}
        </Card>); })}
    </div>
  );
}

function Routes({ toast, onUse }: { toast: (m: string) => void; onUse: (r: PlannedRoute) => void }) {
  const { t, state, saveRoute, deleteRoute } = useApp();
  const [pts, setPts] = useState<[number, number][]>([]);
  const [name, setName] = useState('');
  const [loop, setLoop] = useState(false);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const final = loop && pts.length > 1 ? [...pts, pts[0]] : pts;
  const fromActivity = state.activities.filter(a => a.samples.some(s => s.lat != null)).slice(0, 10);
  const locate = () => navigator.geolocation?.getCurrentPosition(p => { const c: [number, number] = [p.coords.latitude, p.coords.longitude]; setCenter(c); if (!pts.length) setPts([c]); });
  const download = (r: PlannedRoute) => { const u = URL.createObjectURL(new Blob([routeToGpx(r.name, r.points)], { type: 'application/gpx+xml' })); const l = document.createElement('a'); l.href = u; l.download = `${r.name}.gpx`; l.click(); };
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <Eyebrow>{t('act.route_plan')}</Eyebrow>
        <p className="text-[12.5px] text-white/70">{t('act.route_how')}</p>
        <MapView samples={[]} drawPoints={final} onMapClick={(la, lo) => setPts(p => [...p, [la, lo]])} planned={center && !pts.length ? [center] : undefined} className="h-72" />
        <div className="flex flex-wrap gap-2 items-center">
          <Button size="sm" variant="soft" onClick={locate}>{t('act.route_here')}</Button>
          <Button size="sm" variant="soft" disabled={!pts.length} onClick={() => setPts(p => p.slice(0, -1))}>{t('act.undo')}</Button>
          <Chip active={loop} onClick={() => setLoop(l => !l)} className="h-9">{t('act.loop')}</Chip>
          <span className="text-[13px] font-semibold ml-auto">{fmtKm(routeLength(final))} km</span>
        </div>
        <input value={name} onChange={e => setName(e.target.value)} placeholder={t('act.route_name')} maxLength={60} className={inputCls} />
        <Button className="w-full" disabled={final.length < 2 || !name.trim()} onClick={async () => { await saveRoute({ id: crypto.randomUUID(), name: name.trim(), points: final, distanceM: Math.round(routeLength(final)), loop, favorite: false, createdAt: new Date().toISOString() }); setPts([]); setName(''); toast('✓'); }}>{t('act.route_save')}</Button>
        <p className="text-[11px] text-mute">{t('act.route_note')}</p>
      </Card>
      <Card className="p-4 space-y-2"><Eyebrow>{t('act.route_import')}</Eyebrow>
        <input type="file" accept=".gpx" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const p = parseGpxRoute(await f.text()); if (p.length > 1) { await saveRoute({ id: crypto.randomUUID(), name: f.name.replace(/\.gpx$/i, ''), points: p.filter((_, i) => i % Math.ceil(p.length / 1500) === 0), distanceM: Math.round(routeLength(p)), loop: haversine(p[0][0], p[0][1], p[p.length - 1][0], p[p.length - 1][1]) < 100, favorite: false, createdAt: new Date().toISOString() }); toast('✓'); } e.target.value = ''; }} className="text-[13px]" />
        {fromActivity.length > 0 && <select onChange={async e => { const a = state.activities.find(x => x.id === e.target.value); if (!a) return; const p = a.samples.filter(s => s.lat != null).filter((_, i) => i % 5 === 0).map(s => [s.lat!, s.lon!] as [number, number]); await saveRoute({ id: crypto.randomUUID(), name: a.name, points: p, distanceM: a.distanceM, loop: false, favorite: false, createdAt: new Date().toISOString() }); toast('✓'); e.target.value = ''; }} className={inputCls} defaultValue=""><option value="">{t('act.route_from_act')}</option>{fromActivity.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
      </Card>
      {state.routes.sort((a, b) => Number(b.favorite) - Number(a.favorite)).map(r => (
        <Card key={r.id} className="p-4 flex items-center gap-2">
          <button onClick={() => saveRoute({ ...r, favorite: !r.favorite })} aria-label="favorite"><Star size={16} className={r.favorite ? 'text-[#ffd166]' : 'text-white/30'} fill={r.favorite ? 'currentColor' : 'none'} /></button>
          <div className="flex-1"><div className="font-semibold text-[14px]">{r.name}</div><div className="text-[12px] text-mute">{fmtKm(r.distanceM)} km{r.loop ? ` · ${t('act.loop')}` : ''}</div></div>
          <Button size="sm" variant="ghost" onClick={() => download(r)}><Download size={14} /></Button>
          <button aria-label="delete" onClick={() => deleteRoute(r.id)} className="text-white/40"><Trash2 size={15} /></button>
        </Card>
      ))}
      {state.routes.length > 0 && <p className="text-[11.5px] text-mute">{t('act.route_use')}</p>}
    </div>
  );
}

function Settings({ toast }: { toast: (m: string) => void }) {
  const { t, state, setActivitySettings, deleteMetrics, deleteActivity } = useApp();
  const st = state.activitySettings; const p = state.profile!;
  const zm = zoneModel(st.hr, p.age);
  const [maxHr, setMaxHr] = useState(String(st.hr.max ?? '')); const [rest, setRest] = useState(String(st.hr.rest ?? ''));
  const [zoneTxt, setZoneTxt] = useState((st.hr.zones ?? []).join(', '));
  const set = (patch: Partial<typeof st>) => setActivitySettings({ ...st, ...patch });
  const revoke = async (k: 'appleHealth' | 'gps' | 'fileImport' | 'health' | 'ble' | 'aiSummary') => {
    if (k === 'appleHealth') { await deleteMetrics({ source: 'apple_health' }); for (const a of state.activities.filter(a => a.source === 'apple_health')) await deleteActivity(a.id); }
    if (k === 'health') { await deleteMetrics({}); }
    if (k === 'gps') { for (const a of state.activities.filter(a => a.source === 'gps')) await deleteActivity(a.id); }
    set({ consent: { ...st.consent, [k]: false } }); toast(t('act.revoked'));
  };
  const rhrMeasured = state.dailyMetrics.filter(m => m.type === 'resting_hr').slice(-7);
  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <Eyebrow>{t('act.zones_title')}</Eyebrow>
        <p className="text-[12.5px] text-white/75">{zm.estimatedMax ? t('act.zones_est_note', { max: estimateMaxHr(p.age) }) : t('act.zones_measured', { max: zm.max })}</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[12px] text-mute space-y-1"><span>{t('act.max_hr')}</span><input inputMode="numeric" value={maxHr} onChange={e => setMaxHr(e.target.value)} placeholder={String(estimateMaxHr(p.age))} className={inputCls} /></label>
          <label className="text-[12px] text-mute space-y-1"><span>{t('act.rest_hr')}</span><input inputMode="numeric" value={rest} onChange={e => setRest(e.target.value)} placeholder={rhrMeasured.length ? String(Math.round(rhrMeasured.reduce((a, m) => a + m.value, 0) / rhrMeasured.length)) : '60'} className={inputCls} /></label>
        </div>
        <Segmented value={st.hr.method} onChange={v => set({ hr: { ...st.hr, method: v } })} options={[{ value: 'max', label: '% HRmax' }, { value: 'reserve', label: 'Karvonen (HRR)' }]} />
        <input value={zoneTxt} onChange={e => setZoneTxt(e.target.value)} placeholder={t('act.zones_custom')} className={inputCls} />
        <div className="grid grid-cols-5 gap-1 text-center text-[11px]">{[1, 2, 3, 4, 5].map(z => <div key={z} className="rounded-lg bg-graphite py-1.5"><b>Z{z}</b><div className="text-mute">{zm.bounds[z - 1]}–{zm.bounds[z]}</div><div className="text-[9.5px] text-white/50">{t(`act.zn.${z}`)}</div></div>)}</div>
        <Button size="sm" onClick={() => { const z = zoneTxt.split(/[,\s]+/).map(Number).filter(n => n > 40 && n < 240); set({ hr: { ...st.hr, max: Number(maxHr) || undefined, rest: Number(rest) || undefined, zones: z.length === 6 ? z : undefined } }); toast('✓'); }}>{t('act.save_changes')}</Button>
      </Card>

      <Card className="p-5 space-y-2"><Eyebrow>{t('act.audio_title')}</Eyebrow>
        {(['enabled', 'everyKm', 'zoneChanges', 'pacer', 'intervals'] as const).map(k => <Toggle key={k} on={st.audio[k]} label={t(`act.au.${k}`)} onClick={() => set({ audio: { ...st.audio, [k]: !st.audio[k] } })} />)}
      </Card>

      <Card className="p-5 space-y-2"><Eyebrow>{t('act.notif_title')}</Eyebrow>
        <p className="text-[12px] text-mute">{t('act.notif_note')}</p>
        {(Object.keys(st.notifications) as (keyof typeof st.notifications)[]).map(k => <Toggle key={k} on={st.notifications[k]} label={t(`act.nt.${k}`)} onClick={() => set({ notifications: { ...st.notifications, [k]: !st.notifications[k] } })} />)}
      </Card>

      <Card className="p-5 space-y-3"><Eyebrow>{t('act.privacy_title')}</Eyebrow>
        <p className="text-[12.5px] text-white/75">{t('act.privacy_sub')}</p>
        {(['gps', 'health', 'ble', 'fileImport', 'appleHealth', 'aiSummary'] as const).map(k => (
          <div key={k} className="flex items-center gap-2 text-[13.5px]"><span className="flex-1">{t(`act.cs.${k}`)}</span>
            {st.consent[k] ? <Button size="sm" variant="ghost" className="text-[#ff9a9a]" onClick={() => revoke(k)}>{t('act.revoke')}</Button>
              : <Button size="sm" variant="soft" onClick={() => set({ consent: { ...st.consent, [k]: true, at: new Date().toISOString() } })}>{t('act.allow')}</Button>}</div>))}
        <p className="text-[11px] text-mute">{t('act.revoke_note')}</p>
      </Card>

      <Card className="p-5 space-y-3"><Eyebrow>{t('act.pz_title')}</Eyebrow>
        <p className="text-[12.5px] text-white/75">{t('act.pz_sub')}</p>
        {st.privacyZones.map((z, i) => <div key={i} className="flex justify-between text-[13px]"><span>{z.lat.toFixed(3)}, {z.lon.toFixed(3)} · {z.radiusM} m</span><button onClick={() => set({ privacyZones: st.privacyZones.filter((_, j) => j !== i) })} className="text-white/40"><Trash2 size={14} /></button></div>)}
        <Button size="sm" variant="soft" onClick={() => navigator.geolocation?.getCurrentPosition(pos => { set({ privacyZones: [...st.privacyZones, { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), radiusM: 400 }] }); toast('✓'); }, () => toast(t('act.gps_denied')))}><Plus size={14} />{t('act.pz_add')}</Button>
      </Card>
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button onClick={onClick} className="w-full flex items-center justify-between py-1.5 text-[13.5px]" aria-pressed={on}><span>{label}</span><span className={cx('w-10 h-6 rounded-full relative transition', on ? 'bg-lime' : 'bg-white/15')}><span className={cx('absolute top-0.5 size-5 rounded-full bg-white transition', on ? 'left-[18px]' : 'left-0.5')} /></span></button>;
}
