'use client';
// Activity summary & analysis: map with colour modes + legend, synced charts, splits, zones, PRs, replay, AI analysis, edit/export/delete.
import { useEffect, useMemo, useRef, useState } from 'react';
import { sportName } from '@/lib/activity/build';
import { toCsv, toGpx, toTcx } from '@/lib/activity/formats';
import { bestEfforts, enrich, fmtDur, fmtKm, fmtPace, PR_DISTANCES, splits } from '@/lib/activity/geo';
import { hrRecovery60, timeInZones, zoneModel } from '@/lib/activity/hr';
import type { Activity, ActivitySport } from '@/lib/activity/types';
import { GPS_SPORTS, isCombat, isRide, isRun } from '@/lib/activity/types';
import { useApp } from '@/lib/store/app-store';
import { Download, Pause, Play, Trash2 } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Segmented, cx, inputCls } from '@/ui/primitives';
import { LineChart, ZoneBars } from './Charts';
import { MapView, segmentColors, type ColorBy } from './MapView';

export const PR_LABEL: Record<string, string> = { '400': '400 m', '800': '800 m', '1000': '1 km', '1609.34': '1 mijl', '3000': '3 km', '5000': '5 km', '10000': '10 km', '15000': '15 km', '21097.5': 'Halve marathon', '42195': 'Marathon' };

export function ActivityDetail({ activity, isNew, onSaved, onDeleted }: { activity: Activity; isNew?: boolean; onSaved?: () => void; onDeleted?: () => void }) {
  const { t, locale, state, saveActivity, deleteActivity, ensureSamples } = useApp();
  const p = state.profile!;
  const st = state.activitySettings;
  const [a, setA] = useState(activity);
  const [loading, setLoading] = useState(activity.samplesLoaded === false);
  useEffect(() => { if (activity.samplesLoaded === false) ensureSamples(activity.id).then(x => { if (x) setA(y => ({ ...y, samples: x.samples, samplesLoaded: true })); setLoading(false); }); }, [activity.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [colorBy, setColorBy] = useState<ColorBy>('none');
  const [idx, setIdx] = useState<number | null>(null);
  const [replay, setReplay] = useState<{ on: boolean; speed: number }>({ on: false, speed: 5 });
  const [dup, setDup] = useState<Activity | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const s = useMemo(() => enrich(a.samples), [a.samples]);
  const zones = useMemo(() => zoneModel(st.hr, p.age), [st.hr, p.age]);
  const hasGps = s.some(x => x.lat != null), hasHr = s.some(x => x.hr != null), hasAlt = s.some(x => x.alt != null);
  const sp = useMemo(() => (hasGps || s.some(x => x.d) ? splits(s) : []), [s, hasGps]);
  const fullKm = sp.filter(x => x.d === 1000);
  const fastest = fullKm.length ? fullKm.reduce((x, y) => (y.sec < x.sec ? y : x)) : null;
  const tz = hasHr ? timeInZones(s, zones) : a.zoneSec;
  const { legend } = segmentColors(s, colorBy, zones.bounds);
  const xs = s.map(x => x.t);
  const pace = s.map(x => (x.v && x.v > 0.5 ? 1000 / x.v : undefined));
  const prs = useMemo(() => {
    if (!isRun(a.sport) || !a.quality.prEligible) return [];
    const mine = a.bests ?? bestEfforts(s);
    return Object.entries(mine).map(([d, sec]) => {
      const others = state.activities.filter(x => x.id !== a.id && x.bests?.[d] != null && x.startedAt < a.startedAt).map(x => x.bests![d]);
      return { d, sec, pr: !others.length || sec < Math.min(...others) };
    });
  }, [a, s, state.activities]);

  // Replay: move a marker over the route at 1x–10x real time.
  const raf = useRef(0);
  useEffect(() => {
    if (!replay.on || !s.length) return;
    let last = performance.now(); let tCur = idx != null ? s[idx].t : 0;
    const step = (now: number) => {
      tCur += ((now - last) / 1000) * replay.speed; last = now;
      let i = s.findIndex(x => x.t >= tCur); if (i < 0) { setReplay(r => ({ ...r, on: false })); return; }
      setIdx(i); raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [replay.on, replay.speed]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = idx != null ? s[idx] : null;
  const download = (name: string, text: string, type: string) => { const u = URL.createObjectURL(new Blob([text], { type })); const l = document.createElement('a'); l.href = u; l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  const fname = `${a.startedAt.slice(0, 10)}-${a.sport}`;
  const save = async (allowDuplicate = false) => { const r = await saveActivity(a, { allowDuplicate }); if (r.duplicate) setDup(r.duplicate); else onSaved?.(); };
  const analysis = useMemo(() => analyze(a, s, sp, state.activities, t, hasHr), [a, s, sp, state.activities, t, hasHr]);

  return (
    <div className="space-y-4">
      <div>
        <Eyebrow>{sportName(a.sport, locale)} · {new Date(a.startedAt).toLocaleString(locale === 'nl' ? 'nl-NL' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</Eyebrow>
        <input value={a.name} onChange={e => setA({ ...a, name: e.target.value })} onBlur={() => !isNew && saveActivity(a, { allowDuplicate: true })} className="w-full bg-transparent font-display uppercase font-bold text-2xl mt-1 outline-none" />
        <div className="text-[11.5px] text-mute">{t('act.source')}: {t(`act.src.${a.source}`)}{a.device ? ` · ${a.device}` : ''}{a.isPrivate ? ` · 🔒 ${t('act.private')}` : ''}</div>
      </div>
      {loading && <p className="text-[13px] text-mute">…</p>}

      {hasGps && <>
        <MapView samples={s} colorBy={colorBy} hrBounds={zones.bounds} highlight={idx} onPick={setIdx} kmMarkers planned={state.routes.find(r => r.id === a.plannedRouteId)?.points} className="h-72" zones={st.privacyZones} />
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{(['none', 'speed', 'pace', ...(hasHr ? ['hr'] : []), ...(hasAlt ? ['elev'] : [])] as ColorBy[]).map(c => <Chip key={c} active={colorBy === c} onClick={() => setColorBy(c)} className="h-8 text-[12px] shrink-0">{t(`act.color.${c}`)}</Chip>)}</div>
        {legend.length > 0 && <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">{legend.map(l => <span key={l.label} className="flex items-center gap-1"><span className="w-4 h-1.5 rounded" style={{ background: l.color }} />{l.label}{colorBy === 'speed' ? ' km/u' : colorBy === 'pace' ? ' /km' : colorBy === 'elev' ? ' m' : ''}</span>)}</div>}
      </>}

      {cur && <Card className="p-3 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div><div className="font-semibold">{fmtDur(cur.t)}</div><div className="text-mute">{t('act.st.time')}</div></div>
        <div><div className="font-semibold">{fmtKm(cur.d ?? 0)} km</div><div className="text-mute">{t('act.st.distance')}</div></div>
        <div><div className="font-semibold">{cur.v ? fmtPace(1000 / cur.v) : '–'}</div><div className="text-mute">{t('act.st.pace')}</div></div>
        <div><div className="font-semibold">{cur.v != null ? (cur.v * 3.6).toFixed(1).replace('.', ',') : '–'}</div><div className="text-mute">km/u</div></div>
        <div><div className="font-semibold">{cur.hr ?? '–'}</div><div className="text-mute">bpm</div></div>
        <div><div className="font-semibold">{cur.alt != null ? Math.round(cur.alt) : '–'} m</div><div className="text-mute">{t('act.alt')}</div></div>
      </Card>}
      {hasGps && <div className="flex items-center gap-2">
        <Button size="sm" variant="soft" onClick={() => setReplay(r => ({ ...r, on: !r.on }))}>{replay.on ? <Pause size={14} /> : <Play size={14} />}{t('act.replay')}</Button>
        <Segmented value={replay.speed} onChange={v => setReplay(r => ({ ...r, speed: v }))} className="flex-1" options={[1, 2, 5, 10].map(v => ({ value: v, label: `${v}x` }))} />
      </div>}

      <div className="grid grid-cols-3 gap-2">
        {([
          a.distanceM > 0 && [fmtKm(a.distanceM), 'km'], [fmtDur(a.durationSec), t('act.st.time')], a.movingSec > 0 && a.distanceM > 0 && [fmtDur(a.movingSec), t('act.st.moving')],
          a.distanceM > 0 && !isRide(a.sport) && [fmtPace(a.movingSec / (a.distanceM / 1000)), t('act.st.avg_pace')],
          a.distanceM > 0 && [((a.distanceM / Math.max(1, a.movingSec)) * 3.6).toFixed(1).replace('.', ','), t('act.st.avg_speed')],
          a.elevGainM > 0 && [`${a.elevGainM} m`, t('act.st.elev')], a.avgHr && [`${a.avgHr}`, t('act.avg_hr')], a.maxHr && [`${a.maxHr}`, t('act.max_hr')],
          a.avgPwr && [`${a.avgPwr} W`, t('act.avg_pwr')], a.avgPwr && p.weightKg && [(a.avgPwr / p.weightKg).toFixed(2).replace('.', ','), 'W/kg'], a.avgCad && [`${a.avgCad}`, t('act.st.cad')],
          a.calories && [`${a.caloriesQuality === 'estimated' ? '~' : ''}${a.calories}`, `kcal${a.caloriesQuality === 'estimated' ? ` (${t('act.estimated')})` : ''}`],
          a.pool && [`${a.pool.lengthM} m`, t('act.pool')], a.pool && a.distanceM > 0 && [fmtPace((a.movingSec || a.durationSec) / (a.distanceM / 100)), '/100 m'],
        ].filter(Boolean) as [string, string][]).map(([v, l]) => <div key={l} className="rounded-2xl bg-graphite px-3 py-2"><div className="font-display text-xl font-bold">{v}</div><div className="text-[10.5px] text-mute uppercase tracking-wide">{l}</div></div>)}
      </div>

      {analysis.length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.analysis')}</Eyebrow><ul className="space-y-1.5 text-[13.5px] text-white/85">{analysis.map((x, i) => <li key={i}>• {x}</li>)}</ul>
        <p className="text-[10.5px] text-mute mt-2">{t('act.analysis_note')}</p></Card>}

      {prs.length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.best_efforts')}</Eyebrow>
        <div className="grid grid-cols-2 gap-1.5 text-[13px]">{prs.map(x => <div key={x.d} className="flex justify-between"><span className="text-white/75">{PR_LABEL[x.d]}</span><span className={cx('font-semibold tabular-nums', x.pr && 'text-lime')}>{fmtDur(x.sec)}{x.pr ? ' 🏆' : ''}</span></div>)}</div></Card>}

      {s.length > 2 && <Card className="p-4 space-y-4">
        {pace.some(Boolean) && !isRide(a.sport) && <LineChart xs={xs} ys={pace} invert label={t('act.st.pace')} fmt={v => fmtPace(v)} index={idx} onIndex={setIdx} />}
        {isRide(a.sport) && s.some(x => x.v) && <LineChart xs={xs} ys={s.map(x => (x.v != null ? x.v * 3.6 : undefined))} label="km/u" fmt={v => v.toFixed(1)} index={idx} onIndex={setIdx} />}
        {hasHr && <LineChart xs={xs} ys={s.map(x => x.hr)} color="#f56565" label={t('act.hr')} fmt={v => `${Math.round(v)} bpm`} index={idx} onIndex={setIdx}
          bands={[{ from: zones.bounds[3], to: zones.bounds[5], color: '#f56565' }]} />}
        {hasAlt && <LineChart xs={xs} ys={s.map(x => x.alt)} color="#a3a3a3" label={t('act.alt')} fmt={v => `${Math.round(v)} m`} index={idx} onIndex={setIdx} />}
        {s.some(x => x.pwr != null) && <LineChart xs={xs} ys={s.map(x => x.pwr)} color="#f6c445" label={t('act.power')} fmt={v => `${Math.round(v)} W`} index={idx} onIndex={setIdx} />}
      </Card>}

      {tz && tz.some(Boolean) && <Card className="p-4"><Eyebrow className="mb-2">{t('act.zones')}{zones.estimatedMax ? ` (${t('act.zones_est')})` : ''}</Eyebrow><ZoneBars sec={tz} bounds={zones.bounds} t={t} />
        {hasHr && hrRecovery60(s) != null && <p className="text-[12.5px] text-white/75 mt-2">{t('act.hrr', { n: hrRecovery60(s)! })}</p>}</Card>}

      {a.combat?.planned != null && <Card className="p-4"><Eyebrow className="mb-2">{t('tm.sum_title')}</Eyebrow>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[[`${a.combat.completed ?? 0}/${a.combat.planned}`, t('tm.sum_rounds')], [fmtDur(a.durationSec), t('tm.sum_total')], [fmtDur(a.combat.workSec ?? 0), t('tm.sum_work')],
            [fmtDur(a.combat.restTotalSec ?? 0), t('tm.sum_rest')], [a.combat.warmupSec ? fmtDur(a.combat.warmupSec) : '–', t('tm.ph.warmup')], [a.combat.cooldownSec ? fmtDur(a.combat.cooldownSec) : '–', t('tm.ph.cooldown')]].map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-graphite py-2"><div className="font-display text-xl font-bold tabular-nums">{v}</div><div className="text-[10px] text-mute uppercase">{l}</div></div>))}
        </div>
        {a.combat.endedEarly && <p className="text-[12px] text-amber-200 mt-2">{t('tm.sum_early')}</p>}
        {a.combat.blocks && <p className="text-[12px] text-white/70 mt-2">{a.combat.blocks.map((b, i) => `${b.name || t('tm.block_name', { n: i + 1 })}: ${b.rounds}×${fmtDur(b.workSec)}/${fmtDur(b.restSec)}`).join(' · ')}</p>}
      </Card>}
      {a.rounds && a.rounds.length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.rounds')}</Eyebrow>
        <div className="overflow-x-auto -mx-1"><table className="w-full text-[12px] min-w-[330px]"><thead className="text-mute"><tr><th className="text-left">#</th><th>⌀</th><th>max</th><th>{t('act.end')}</th><th>30 s</th><th>{t('tm.rest_end')}</th><th>{t('act.recovery')}</th><th>RPE</th></tr></thead>
          <tbody>{a.rounds.map(r => <tr key={r.n} className="text-center tabular-nums"><td className="text-left">{r.n}{r.missingSec ? <span className="text-amber-200" title={t('tm.missing', { s: r.missingSec })}> ⚠</span> : null}</td><td>{r.avgHr ?? '–'}</td><td>{r.maxHr ?? '–'}</td><td>{r.endHr ?? '–'}</td><td>{r.hr30 ?? '–'}</td><td>{r.restEndHr ?? '–'}</td><td className="text-lime">{r.recovery != null ? `−${r.recovery}` : '–'}</td><td>{r.rpe ?? '–'}</td></tr>)}</tbody></table></div>
        {a.rounds.some(r => r.missingSec) && <p className="text-[11px] text-amber-200 mt-2">⚠ {t('tm.missing_note')}</p>}
        {a.rounds.every(r => r.avgHr == null) && <p className="text-[11px] text-mute mt-2">{t('tm.no_hr_rounds')}</p>}
        <p className="text-[10.5px] text-mute mt-2">{t('act.combat_note')}</p></Card>}

      {sp.length > 0 && <Card className="p-4"><Eyebrow className="mb-2">{t('act.splits')}</Eyebrow>
        <div className="space-y-1">{sp.map(x => { const v = x.sec / (x.d / 1000);
          return <div key={x.km} className="flex items-center gap-2 text-[12.5px] tabular-nums"><span className="w-10 text-mute">{x.d === 1000 ? x.km : `${String(x.km).replace('.', ',')}`}</span>
            <div className="flex-1 h-4 rounded bg-white/5 overflow-hidden"><div className={cx('h-full rounded', fastest?.km === x.km ? 'bg-lime' : 'bg-lime/40')} style={{ width: `${(Math.min(...sp.map(y => y.sec / (y.d / 1000))) / v) * 100}%` }} /></div>
            <span className="w-12 text-right">{isRide(a.sport) ? ((x.d / x.sec) * 3.6).toFixed(1) : fmtPace(v)}</span><span className="w-10 text-right text-mute">{x.elev > 0 ? `+${x.elev}` : x.elev}</span><span className="w-10 text-right text-mute">{x.hr ?? ''}</span></div>; })}</div>
        {fastest && <p className="text-[12px] text-mute mt-2">{t('act.fastest_km', { km: fastest.km, pace: fmtPace(fastest.sec) })}</p>}</Card>}

      <Card className="p-4 space-y-3">
        <Eyebrow>{t('act.edit')}</Eyebrow>
        <select value={a.sport} onChange={e => setA({ ...a, sport: e.target.value as ActivitySport })} className={inputCls}>
          {(['run', 'trail_run', 'walk', 'hike', 'ride', 'mtb', 'indoor_ride', 'outdoor_intervals', 'swim_pool', 'swim_open', 'boxing', 'kickboxing', 'muay_thai', 'hiit', 'mma', 'row', 'gym', 'other'] as ActivitySport[]).map(x => <option key={x} value={x}>{sportName(x, locale)}</option>)}
        </select>
        <div><div className="text-[12px] text-mute mb-1">{t('act.rpe_q')}</div><Segmented value={a.rpe ?? 0} onChange={v => setA({ ...a, rpe: v || undefined })} options={[0, 2, 4, 6, 7, 8, 9, 10].map(v => ({ value: v, label: v ? String(v) : '–' }))} /></div>
        <textarea value={a.notes ?? ''} onChange={e => setA({ ...a, notes: e.target.value })} placeholder={t('act.notes')} maxLength={1000} className={cx(inputCls, 'h-20 py-3 resize-none')} />
        {GPS_SPORTS.includes(a.sport) && <Chip active={a.isPrivate} onClick={() => setA({ ...a, isPrivate: !a.isPrivate })}>🔒 {t('act.private')}</Chip>}
        {!isNew && <Button variant="soft" className="w-full" onClick={() => saveActivity(a, { allowDuplicate: true })}>{t('act.save_changes')}</Button>}
      </Card>

      <div className="flex flex-wrap gap-2">
        {hasGps && <Button size="sm" variant="soft" onClick={() => download(`${fname}.gpx`, toGpx(a, st.privacyZones), 'application/gpx+xml')}><Download size={14} />GPX</Button>}
        <Button size="sm" variant="soft" onClick={() => download(`${fname}.tcx`, toTcx(a, st.privacyZones), 'application/vnd.garmin.tcx+xml')}><Download size={14} />TCX</Button>
        <Button size="sm" variant="soft" onClick={() => download(`${fname}.csv`, toCsv(a), 'text/csv')}><Download size={14} />CSV</Button>
      </div>
      {st.privacyZones.length > 0 && hasGps && <p className="text-[11px] text-mute">{t('act.export_zones')}</p>}

      {dup && <Card className="p-4 border-amber-300/40"><p className="text-[13.5px] text-amber-200">{t('act.dup', { name: dup.name })}</p>
        <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => save(true)}>{t('act.save_anyway')}</Button><Button size="sm" variant="ghost" onClick={() => onDeleted?.()}>{t('act.discard')}</Button></div></Card>}
      {isNew ? (
        <div className="grid grid-cols-2 gap-2"><Button size="lg" onClick={() => save(false)}>{t('act.save')}</Button><Button size="lg" variant="ghost" onClick={() => setConfirmDel(true)}><Trash2 size={16} />{t('act.discard')}</Button></div>
      ) : <Button variant="ghost" className="w-full text-[#ff9a9a]" onClick={() => setConfirmDel(true)}><Trash2 size={15} />{t('act.delete')}</Button>}
      {confirmDel && <Card className="p-4"><p className="text-[13.5px]">{t('act.delete_confirm')}</p><div className="flex gap-2 mt-3">
        <Button size="sm" onClick={async () => { if (!isNew) await deleteActivity(a.id); onDeleted?.(); }}>{t('common.confirm')}</Button><Button size="sm" variant="ghost" onClick={() => setConfirmDel(false)}>{t('common.cancel')}</Button></div></Card>}
    </div>
  );
}

/** Plain-language analysis built only from the recorded data of this activity and comparable earlier ones. */
function analyze(a: Activity, s: ReturnType<typeof enrich>, sp: ReturnType<typeof splits>, all: Activity[], t: (k: string, p?: any) => string, hasHr: boolean): string[] {
  const out: string[] = [];
  const full = sp.filter(x => x.d === 1000);
  if (full.length >= 2) {
    const half = Math.floor(full.length / 2);
    const first = full.slice(0, half).reduce((x, y) => x + y.sec, 0) / half, second = full.slice(half).reduce((x, y) => x + y.sec, 0) / (full.length - half);
    const d = Math.round(second - first);
    out.push(d < -3 ? t('act.an.negative', { s: -d }) : d > 3 ? t('act.an.positive', { s: d }) : t('act.an.even'));
  }
  if (hasHr && a.durationSec > 1200 && full.length >= 4) {
    const half = Math.floor(s.length / 2);
    const eff = (seg: typeof s) => { const h = seg.filter(x => x.hr && x.v); return h.length ? h.reduce((x, y) => x + y.hr!, 0) / h.length / (h.reduce((x, y) => x + y.v!, 0) / h.length) : null; };
    const e1 = eff(s.slice(0, half)), e2 = eff(s.slice(half));
    if (e1 && e2) { const drift = Math.round(((e2 - e1) / e1) * 100); if (drift >= 5) out.push(t('act.an.drift', { p: drift })); else out.push(t('act.an.stable')); }
  }
  if (a.distanceM > 1000) {
    const similar = all.filter(x => x.id !== a.id && x.sport === a.sport && x.distanceM > 0 && Math.abs(x.distanceM - a.distanceM) / a.distanceM < 0.15 && x.startedAt < a.startedAt).slice(0, 5);
    if (similar.length) {
      const prevPace = similar.reduce((x, y) => x + y.movingSec / (y.distanceM / 1000), 0) / similar.length;
      const cur = a.movingSec / (a.distanceM / 1000);
      const d = Math.round(prevPace - cur);
      out.push(t(d >= 0 ? 'act.an.faster' : 'act.an.slower', { s: Math.abs(d), n: similar.length }));
      const withHr = similar.filter(x => x.avgHr);
      if (a.avgHr && withHr.length) { const dh = Math.round(a.avgHr - withHr.reduce((x, y) => x + y.avgHr!, 0) / withHr.length); if (Math.abs(dh) >= 3) out.push(t(dh < 0 ? 'act.an.hr_lower' : 'act.an.hr_higher', { b: Math.abs(dh) })); }
    }
  }
  if (a.elevGainM > 80 && full.length) { const up = full.filter(x => x.elev > 10), flat = full.filter(x => Math.abs(x.elev) <= 5); if (up.length && flat.length) out.push(t('act.an.hills', { s: Math.round(up.reduce((x, y) => x + y.sec, 0) / up.length - flat.reduce((x, y) => x + y.sec, 0) / flat.length) })); }
  if (a.quality.gps === 'poor') out.push(t('act.an.gps_poor'));
  if ((isCombat(a.sport) || a.combat) && a.rounds?.length && a.rounds.filter(r => r.recovery != null).length >= 2) {
    const r = a.rounds.filter(x => x.recovery != null); const d = r[r.length - 1].recovery! - r[0].recovery!;
    out.push(t(d < -5 ? 'act.an.combat_fatigue' : 'act.an.combat_steady', { b: Math.abs(d) }));
  }
  if (a.combat?.planned != null) {
    if (a.combat.endedEarly) out.push(t('tm.an.early', { c: a.combat.completed ?? 0, p: a.combat.planned }));
    const wh = (a.rounds ?? []).filter(r => r.avgHr != null);
    if (wh.length >= 2) {
      const top = wh.reduce((x, y) => (y.avgHr! > x.avgHr! ? y : x));
      out.push(t('tm.an.hardest', { n: top.n, b: top.avgHr! }));
      const first = wh[0].avgHr!, last = wh[wh.length - 1].avgHr!;
      if (last - first >= 8) out.push(t('tm.an.drift', { b: last - first }));
    }
    const rp = (a.rounds ?? []).filter(r => r.rpe != null);
    if (rp.length >= 2 && rp[rp.length - 1].rpe! - rp[0].rpe! >= 2) out.push(t('tm.an.rpe_up', { a: rp[0].rpe!, b: rp[rp.length - 1].rpe! }));
    const tgt = a.combat.target; const inten = wh.length ? Math.round(wh.reduce((x, y) => x + (y.intensity ?? 0), 0) / wh.length) : null;
    if (inten != null) out.push(t('tm.an.intensity', { p: inten }));
    if (tgt && inten != null) { if (tgt === 'easy' && inten > 80) out.push(t('tm.an.too_hard')); if (tgt === 'hard' && inten < 75) out.push(t('tm.an.too_easy')); }
  }
  if (!PR_DISTANCES.length) return out;
  return out;
}
