'use client';
// Recovery Dashboard: score, body map, status per region, 7-day load, trends (7/14/30/90 days), today's advice,
// daily core, what the system learned, and the history of check-ins and evaluations.
import { useMemo, useState } from 'react';
import { REGIONS, dailyLoad, acuteChronic, levelOf, type Region } from '@/lib/engine/recovery';

import { Bar as BarS, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/ui/charts';
import { AlertTriangle, ChevronRight } from '@/ui/icons';
import { Bar, Button, Card, Eyebrow, Segmented, Sheet, cx } from '@/ui/primitives';
import { BodyStatusMap, levelColor } from './BodyMap';
import { CoreCard } from './CoreModule';
import { ProposalCard } from './Proposal';
import { ScoreRing } from './Sheets';
import { localDay, recBus, useRcText, useRecovery } from './useRecovery';
import { AskAiButton } from '../ai/PhysicsAi';

const TT = { contentStyle: { background: '#141414', border: '1px solid #2a2a2a', borderRadius: 12, fontSize: 12 }, labelStyle: { color: '#aaa' } };

/** Home / Training card: check-in prompt or today's score, with a link to the dashboard. */
export function RecoveryHomeCard() {
  const r = useRecovery(); const { t } = r;
  if (!r.checkin) return (
    <Card className="p-5 border-lime/30" onClick={() => recBus.open({ kind: 'checkin' })}>
      <Eyebrow className="text-lime">{t('rc.checkin')}</Eyebrow>
      <p className="font-display uppercase text-2xl font-bold mt-1.5 leading-none">{t('rc.home.cta')}</p>
      <p className="text-[13px] text-white/65 mt-2">{t('rc.checkin_sub')}</p>
      {r.estimate && <p className="text-[12px] text-white/55 mt-2">~{r.estimate.score} · {t(`rc.band.${r.estimate.band}`)} — {t('rc.w.est_short')}</p>}
      {r.status.headImpact && <p className="text-[12px] text-[#ffb0b0] mt-2 flex gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" />{t('rc.warn.head')}</p>}
      <div className="flex gap-2 mt-4"><Button size="sm" className="flex-1" onClick={e => { e.stopPropagation(); recBus.open({ kind: 'checkin' }); }}>{t('rc.do_checkin')}</Button>
        <Button size="sm" variant="soft" className="flex-1" onClick={e => { e.stopPropagation(); recBus.open({ kind: 'dashboard' }); }}>{t('rc.home.open')}</Button></div>
    </Card>
  );
  const s = r.score!;
  return (
    <Card className="p-5" onClick={() => recBus.open({ kind: 'dashboard' })}>
      <div className="flex items-center gap-4">
        <ScoreRing score={s.score} size={78} />
        <div className="flex-1"><Eyebrow>{t('rc.score')}</Eyebrow><p className="font-display uppercase text-xl font-bold leading-none mt-1">{t(`rc.band.${s.band}`)}</p><p className="text-[12.5px] text-white/65 mt-1">{t(`rc.int.${s.band}`)}</p></div>
        <ChevronRight size={18} className="text-mute" />
      </div>
      {s.cappedBy && <p className="text-[12px] text-[#ffb0b0] mt-3 flex gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" />{t('rc.warn.doctor')}</p>}
    </Card>
  );
}

/** Last 7 days: fitness vs external sport hours, training:recovery days and load per muscle group. */
function WeekLoadCard() {
  const r = useRecovery(); const { t, locale } = r;
  const since = r.now.getTime() - 7 * 864e5;
  const gymMin = r.state.sessions.filter(s => s.status === 'finished' && s.finishedAt && Date.parse(s.startedAt) >= since).reduce((a, s) => a + Math.max(0, (Date.parse(s.finishedAt!) - Date.parse(s.startedAt) - s.pausedMs) / 60000), 0);
  const extMin = r.state.activities.filter(a => Date.parse(a.startedAt) >= since).reduce((a, x) => a + x.durationSec / 60, 0);
  const ev7 = r.events.filter(e => Date.parse(e.at) >= since && Date.parse(e.at) <= r.now.getTime());
  const loadDays = new Set(ev7.map(e => localDay(new Date(e.at)))).size;
  const per: Partial<Record<Region, number>> = {}; ev7.forEach(e => Object.entries(e.regions).forEach(([k, v]) => { per[k as Region] = (per[k as Region] ?? 0) + (v ?? 0) * e.srpe; }));
  const max = Math.max(0, ...Object.values(per).map(v => v ?? 0));
  const scaled = Object.fromEntries(REGIONS.map(x => [x, max ? Math.min(4, ((per[x] ?? 0) / max) * 4) : 0])) as Record<Region, number>;
  const top = REGIONS.filter(x => (per[x] ?? 0) > 0).sort((a, b) => (per[b] ?? 0) - (per[a] ?? 0)).slice(0, 6);
  const h = (m: number) => (m / 60).toFixed(1).replace('.', locale === 'nl' ? ',' : '.');
  return (
    <div><Eyebrow className="mb-2">{t('rc.w.title')}</Eyebrow><Card className="p-4 space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[[t('rc.w.total'), `${h(gymMin + extMin)} ${t('sp.hours')}`], [t('rc.w.gym'), `${h(gymMin)} ${t('sp.hours')}`], [t('rc.w.sport'), `${h(extMin)} ${t('sp.hours')}`]].map(([k, v]) => <div key={k} className="rounded-xl bg-white/[0.04] p-2"><p className="text-[10.5px] text-mute">{k}</p><p className="font-semibold text-[15px]">{v}</p></div>)}
      </div>
      <div><p className="text-[12px] text-white/60 mb-1">{t('rc.w.ratio')}</p><div className="flex h-2.5 rounded-full overflow-hidden bg-white/5"><div className="bg-[#ff9f0a]" style={{ width: `${(loadDays / 7) * 100}%` }} /><div className="bg-[#34c759] flex-1" /></div>
        <p className="text-[11.5px] text-white/60 mt-1">{t('rc.w.ratio_v', { a: loadDays, b: 7 - loadDays })}{loadDays >= 6 ? ` · ${t('rc.w.ratio_high')}` : ''}</p></div>
      {top.length ? <div><p className="text-[12px] text-white/60 mb-1">{t('rc.w.muscle')}</p><BodyStatusMap level={scaled} />
        <div className="grid grid-cols-2 gap-1 mt-2">{top.map(x => <div key={x} className="flex items-center gap-2 text-[12px]"><span className="size-2.5 rounded-full" style={{ background: levelColor(scaled[x]) }} /><span className="flex-1 truncate">{t(`rc.r.${x}`)}</span><span className="text-mute">{Math.round(((per[x] ?? 0) / max) * 100)}%</span></div>)}</div>
        <p className="text-[10.5px] text-mute mt-1.5">{t('rc.w.muscle_note')}</p></div> : <p className="text-[12.5px] text-mute">{t('rc.d.no_data')}</p>}
    </Card></div>
  );
}

type Range = 7 | 14 | 30 | 90;
export function RecoveryDashboard({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart?: () => void }) {
  const r = useRecovery(); const { t, locale } = r; const tx = useRcText();
  const [range, setRange] = useState<Range>(14);
  const [region, setRegion] = useState<Region | null>(null);
  const daily = useMemo(() => dailyLoad(r.events), [r.events]);
  const days = (n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return localDay(d); });
  const fmt = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', range <= 14 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
  const load7 = days(7).map(d => ({ d: new Date(d + 'T12:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short' }), load: Math.round(daily.get(d)?.load ?? 0), effort: daily.get(d)?.effort ?? 0 }));
  const trend = useMemo(() => {
    const byDate = new Map(r.rec.checkins.map(c => [c.date, c]));
    return days(range).map(d => { const c = byDate.get(d); return { d: fmt(d), score: c?.score ?? null, sore: c ? Math.max(0, ...REGIONS.map(x => c.body[x]?.level ?? 0)) : null, energy: c?.energy ?? null, sleepQ: c?.sleepQuality ?? null, hours: c?.sleepHours ?? null }; });
  }, [r.rec.checkins, range, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasTrend = trend.some(x => x.score != null);
  const ac = acuteChronic(r.events, r.now);
  const sorted = [...REGIONS].sort((a, b) => r.status.level[b] - r.status.level[a]);
  const hist = useMemo(() => [...r.rec.checkins.map(c => ({ at: c.at, kind: 'ck' as const, c })), ...r.rec.evaluations.map(e => ({ at: e.at, kind: 'ev' as const, e }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20), [r.rec.checkins, r.rec.evaluations]);
  const [openH, setOpenH] = useState<string | null>(null);
  const Chart = ({ k, max, color, title }: { k: 'score' | 'sore' | 'energy' | 'sleepQ'; max: number; color: string; title: string }) => (
    <div><p className="text-[12px] text-white/60 mb-1">{title}</p><div className="h-28"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend}><CartesianGrid stroke="#ffffff10" vertical={false} /><XAxis dataKey="d" tick={{ fill: '#ffffff60', fontSize: 9 }} interval="preserveStartEnd" /><YAxis domain={[0, max]} width={26} tick={{ fill: '#ffffff60', fontSize: 9 }} /><Tooltip {...TT} /><Line dataKey={k} stroke={color} strokeWidth={2} dot={range <= 14} connectNulls /></LineChart></ResponsiveContainer></div></div>
  );
  return (
    <Sheet open={open} onClose={onClose} title={t('rc.dash')} full>
      <div className="space-y-6 pb-6">
        {r.score ? <Card className="p-5"><div className="flex items-center gap-4"><ScoreRing score={r.score.score} />
          <div><Eyebrow>{t('rc.score')}</Eyebrow><p className="font-display uppercase text-2xl font-bold leading-none mt-1">{t(`rc.band.${r.score.band}`)}</p><p className="text-[13px] text-white/65 mt-1">{t('rc.d.recommend')}: {t(`rc.int.${r.score.band}`)}</p></div></div>
          {r.score.cappedBy && <p className="text-[12.5px] text-[#ffb0b0] mt-3">{tx({ key: 'rc.d.cap', params: { raw: r.score.raw } })}</p>}
          <div className="mt-4 space-y-2">{r.score.parts.map(p => <div key={p.key}><div className="flex justify-between text-[11.5px] text-white/60"><span>{t(`rc.part.${p.key}`)}</span><span>{Math.round(p.value * 100)}</span></div><Bar value={p.value} /></div>)}</div>
          <p className="text-[11px] text-mute mt-3">{t('rc.score_note')} {t('rc.d.not_medical')}</p>
          <Button size="sm" variant="soft" className="mt-3" onClick={() => recBus.open({ kind: 'checkin' })}>{t('rc.checkin_done')} ✎</Button></Card>
          : <Card className="p-5">{r.estimate && <div className="flex items-center gap-4 mb-3 opacity-80"><ScoreRing score={r.estimate.score} size={70} />
              <div><Eyebrow>{t('rc.score')} · ~</Eyebrow><p className="font-display uppercase text-lg font-bold leading-none mt-1">{t(`rc.band.${r.estimate.band}`)}</p><p className="text-[11.5px] text-[#ffd60a] mt-1.5">{t('rc.d.estimated')}</p></div></div>}
            <p className="text-[14px]">{t('rc.checkin_sub')}</p><Button className="mt-3" onClick={() => recBus.open({ kind: 'checkin' })}>{t('rc.do_checkin')}</Button></Card>}
        {r.status.headImpact && <Card className="p-4 border-[#6b2222] bg-[#2a1515]"><p className="text-[13px] text-[#ffb0b0] flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{t('rc.warn.head')}</p></Card>}
        <AskAiButton page={t('rc.dash')} detail={r.score ? `score ${r.score.score}` : undefined} />
        <WeekLoadCard />

        <div><Eyebrow className="mb-2">{t('rc.d.recommend')}</Eyebrow>{r.plannedToday && !r.doneToday ? <ProposalCard onStart={onStart} /> : null}
          {r.plannedToday && !r.doneToday && !(r.proposal && r.proposal.kind !== 'as_planned') && !r.override && r.proposal && <Card className="p-4"><p className="text-[13.5px]">{tx(r.proposal.reasons[0] ?? { key: 'rc.why.model_ok' })}</p></Card>}
          {!r.plannedToday && <Card className="p-4"><p className="text-[13.5px] text-white/70">{t('rc.d.rest_day')}</p></Card>}</div>

        <div><Eyebrow className="mb-2">{t('rc.d.core')}</Eyebrow><CoreCard /></div>

        <div><Eyebrow className="mb-2">{t('rc.d.status')}</Eyebrow>
          {!r.checkin && <p className="text-[12px] text-mute mb-2">{t('rc.d.no_checkin')}</p>}
          <BodyStatusMap level={r.status.level} pain={r.status.pain} onTap={setRegion} />
          {region && <div className="mt-2 rounded-2xl bg-graphite border border-line p-3 text-[13px] flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: levelColor(r.status.level[region]) }} />
            <b>{t(`rc.r.${region}`)}</b> · {t(`rc.lv.${levelOf(r.status.level[region])}`)} <span className="text-mute">({t(`rc.d.source.${r.status.source[region]}`)})</span>{r.status.pain[region] && <span className="text-[#ffb0b0]"> · {r.status.pain[region]!.map(c => t(`rc.cp.${c}`)).join(', ')}</span>}</div>}
          <div className="mt-3 grid grid-cols-2 gap-1.5">{sorted.map(x => <button key={x} onClick={() => setRegion(x)} className="flex items-center gap-2 text-[12.5px] rounded-xl bg-white/[0.03] px-2.5 py-1.5 text-left">
            <span className="size-2.5 rounded-full shrink-0" style={{ background: levelColor(r.status.level[x]) }} /><span className="flex-1 truncate">{t(`rc.r.${x}`)}</span><span className="text-mute text-[11px]">{t(`rc.lvs.${levelOf(r.status.level[x])}`)}</span>{r.status.pain[x] && <AlertTriangle size={12} className="text-[#ff453a]" />}</button>)}</div>
        </div>

        <div><Eyebrow className="mb-2">{t('rc.d.load7')}</Eyebrow><Card className="p-3">
          <div className="h-36"><ResponsiveContainer width="100%" height="100%"><BarChart data={load7}><CartesianGrid stroke="#ffffff10" vertical={false} /><XAxis dataKey="d" tick={{ fill: '#ffffff70', fontSize: 10 }} /><YAxis width={34} tick={{ fill: '#ffffff60', fontSize: 9 }} /><Tooltip {...TT} /><BarS dataKey="load" fill="#8ED1FC" radius={[6, 6, 0, 0]} name={t('rc.d.load_unit')} /></BarChart></ResponsiveContainer></div>
          <p className="text-[11.5px] text-white/60 mt-2 mb-1">{t('rc.d.intensity')}</p>
          <div className="grid grid-cols-7 gap-1">{load7.map((x, i) => <div key={i} className="text-center"><div className="h-1.5 rounded-full" style={{ background: x.effort ? levelColor(x.effort - 1) : '#2a2a2a' }} /><p className="text-[10px] text-mute mt-1">{x.effort ? t(`rc.ev.e${x.effort}`) : '—'}</p></div>)}</div>
          {ac.acwr != null && <p className={cx('text-[12px] mt-3', ac.acwr > 1.5 ? 'text-[#ffd60a]' : 'text-white/60')}>{tx({ key: ac.acwr > 1.5 ? 'rc.d.acwr_high' : 'rc.d.acwr', params: { v: String(ac.acwr).replace('.', locale === 'nl' ? ',' : '.') } })}</p>}
        </Card></div>

        <div><Eyebrow className="mb-2">{t('rc.d.trends')}</Eyebrow><Segmented className="mb-2" value={range} onChange={setRange} options={[7, 14, 30, 90].map(v => ({ value: v as Range, label: `${v} ${locale === 'nl' ? 'dagen' : 'days'}` }))} />
          <Card className="p-3 space-y-3">{hasTrend ? <>
            <Chart k="score" max={100} color="#8ED1FC" title={t('rc.d.score')} />
            <Chart k="sore" max={4} color="#ff9f0a" title={t('rc.d.soreness')} />
            <Chart k="energy" max={5} color="#34c759" title={t('rc.d.energy')} />
            <Chart k="sleepQ" max={5} color="#bf9cff" title={`${t('rc.d.sleep')} (1–5)`} />
            {trend.some(x => x.hours != null) && <p className="text-[12px] text-white/60">{t('rc.q.hours')}: Ø {(trend.filter(x => x.hours != null).reduce((a, x) => a + x.hours!, 0) / trend.filter(x => x.hours != null).length).toFixed(1)} u</p>}
          </> : <p className="text-[13px] text-mute p-2">{t('rc.d.no_data')}</p>}</Card></div>

        <div><Eyebrow className="mb-2">{t('rc.d.learned')}</Eyebrow><Card className="p-4 space-y-2">{r.insights.map((n, i) => <p key={i} className="text-[13px] text-white/80">• {tx(n)}</p>)}</Card></div>

        <div><Eyebrow className="mb-2">{t('rc.d.history')}</Eyebrow>
          {hist.length ? <div className="space-y-1.5">{hist.map(h => { const id = h.kind === 'ck' ? h.c.id : h.e.id; const o = openH === id; return (
            <button key={id} onClick={() => setOpenH(o ? null : id)} className="w-full text-left rounded-2xl bg-graphite border border-line px-3 py-2.5">
              <div className="flex justify-between text-[13px]"><span>{t(h.kind === 'ck' ? 'rc.d.ck' : 'rc.d.ev')} · {new Date(h.at).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="text-mute">{h.kind === 'ck' ? `${h.c.score ?? '—'}` : t(`rc.ev.e${h.e.effort}`)}</span></div>
              {o && <div className="mt-2 text-[12px] text-white/70 space-y-1">
                {h.kind === 'ck' ? <><p>{t('rc.q.sleepq')} {h.c.sleepQuality}/5 · {h.c.sleepHours} u · {t('rc.q.energy')} {h.c.energy}/5 · {t('rc.q.ready')} {h.c.readiness}/5</p></>
                  : <><p>{t('rc.ev.fatigue')} {h.e.fatigue}/5 · {t('rc.ev.energy')} {h.e.energyLeft}/5 · {h.e.durationMin} {t('common.min')}</p><p>{h.e.loaded.map(x => t(`rc.r.${x}`)).join(', ')}</p></>}
                {(() => { const b = h.kind === 'ck' ? h.c.body : h.e.body; const xs = REGIONS.filter(x => b[x]); return xs.length ? <p>{xs.map(x => `${t(`rc.r.${x}`)}: ${t(`rc.lvs.${b[x]!.level}`)}${b[x]!.complaints?.length ? ` (${b[x]!.complaints!.map(c => t(`rc.cp.${c}`)).join(', ')})` : ''}`).join(' · ')}</p> : null; })()}
                {(h.kind === 'ck' ? h.c.note : h.e.note) && <p className="italic">“{h.kind === 'ck' ? h.c.note : h.e.note}”</p>}
              </div>}
            </button>); })}</div> : <p className="text-[13px] text-mute">{t('rc.d.no_data')}</p>}
        </div>

        <div><Eyebrow className="mb-2">{t('rc.d.settings')}</Eyebrow>
          <label className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={r.rec.prefs.dailyCheckin} onChange={e => r.saveRecovery({ prefs: { ...r.rec.prefs, dailyCheckin: e.target.checked } })} />{t('rc.d.ask_before')}</label></div>
      </div>
    </Sheet>
  );
}
