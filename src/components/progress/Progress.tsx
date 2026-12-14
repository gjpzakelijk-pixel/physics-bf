'use client';
import { useMemo, useRef, useState } from 'react';
import { getExercise } from '@/lib/engine/exercises';
import { computePRs, e1rm, sessionVolume } from '@/lib/engine/progression';
import type { Muscle } from '@/lib/engine/types';
import { isoWeek } from '@/lib/dates';
import { can } from '@/lib/plan';
import { useApp } from '@/lib/store/app-store';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/ui/charts';
import { Camera, Lock, Scale, Trophy } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, H1, Ring, Segmented, Stat, cx, inputCls } from '@/ui/primitives';
import { goalProgress } from '../home/Dashboard';

type Period = 'week' | 'month' | 'year';
const DAY = 864e5;
const axis = { tick: { fill: '#7a7a7a', fontSize: 11 }, axisLine: false, tickLine: false } as const;
const tip = { contentStyle: { background: '#161616', border: '1px solid #2a2a2a', borderRadius: 12, fontSize: 12, color: '#fff' }, cursor: { fill: 'rgba(255,255,255,0.04)' } } as const;

export function Progress({ toast, openActs }: { toast: (m: string) => void; openActs?: () => void }) {
  const { t, locale, state, logWeight, addPhoto } = useApp();
  const [period, setPeriod] = useState<Period>('month');
  const [w, setW] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const profile = state.profile!;
  const fmtDay = (d: Date) => d.toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', period === 'year' ? { month: 'short' } : { day: 'numeric', month: 'short' });
  const span = period === 'week' ? 7 : period === 'month' ? 30 : 365;
  const since = Date.now() - span * DAY;
  const finished = useMemo(() => state.sessions.filter(s => s.status === 'finished').sort((a, b) => a.startedAt.localeCompare(b.startedAt)), [state.sessions]);
  const inRange = finished.filter(s => new Date(s.startedAt).getTime() >= since);
  const advanced = can(state.plan, 'advanced_analytics');

  // buckets: week → days, month → weeks, year → months
  const buckets = useMemo(() => {
    const out: { key: string; label: string; volume: number; sessions: number; minutes: number }[] = [];
    const keyOf = (d: Date) => period === 'week' ? d.toISOString().slice(0, 10) : period === 'month' ? isoWeek(d) : d.toISOString().slice(0, 7);
    const n = period === 'week' ? 7 : period === 'month' ? 5 : 12;
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(); if (period === 'week') d.setDate(d.getDate() - i); else if (period === 'month') d.setDate(d.getDate() - i * 7); else { d.setDate(1); d.setMonth(d.getMonth() - i); }
      out.push({ key: keyOf(d), label: period === 'month' ? fmtDay(new Date(isoWeek(d))) : fmtDay(d), volume: 0, sessions: 0, minutes: 0 });
    }
    for (const s of finished) {
      const b = out.find(x => x.key === keyOf(new Date(s.startedAt)));
      if (b) { b.volume += Math.round(sessionVolume(s)); b.sessions++; b.minutes += Math.round((new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime() - s.pausedMs) / 60000); }
    }
    return out;
  }, [finished, period, locale]);

  const weights = state.measurements.filter(m => new Date(m.at).getTime() >= since).map(m => ({ label: fmtDay(new Date(m.at)), kg: m.weightKg }));
  const prs = computePRs(finished);
  const topEx = useMemo(() => {
    const c = new Map<string, number>(); finished.forEach(s => s.sets.forEach(x => x.kg > 0 && c.set(x.exerciseId, (c.get(x.exerciseId) ?? 0) + 1)));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => id);
  }, [finished]);
  const [exSel, setExSel] = useState<string | null>(null);
  const exId = exSel ?? topEx[0];
  const strength = exId ? inRange.map(s => { const best = s.sets.filter(x => x.exerciseId === exId && x.completed).reduce((a, x) => Math.max(a, e1rm(x.kg, x.reps)), 0); return best ? { label: fmtDay(new Date(s.startedAt)), e1rm: best } : null; }).filter(Boolean) as { label: string; e1rm: number }[] : [];
  const freq = useMemo(() => {
    const m = new Map<Muscle, number>();
    inRange.forEach(s => s.sets.filter(x => x.completed).forEach(x => getExercise(x.exerciseId)?.primary.forEach(mu => m.set(mu, (m.get(mu) ?? 0) + 1))));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([mu, n]) => ({ label: t(`m.${mu}`), sets: n }));
  }, [inRange, locale]);
  const planned = Math.max(1, Math.round((span / 7) * profile.daysPerWeek));
  const consistency = Math.min(1, inRange.length / planned);
  const startW = state.measurements[0]?.weightKg ?? profile.weightKg;
  const curW = state.measurements.at(-1)?.weightKg ?? profile.weightKg;
  const gp = goalProgress(startW, curW, profile.targetWeightKg);

  const onPhoto = async (f: File) => {
    const img = await createImageBitmap(f);
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = img.width * scale; c.height = img.height * scale;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    await addPhoto(c.toDataURL('image/jpeg', 0.82)); toast('✓');
  };

  return (
    <div className="space-y-5">
      <header className="pt-2"><Eyebrow>{t('pg.sessions')}: {finished.length}</Eyebrow><H1 className="mt-2">{t('pg.title')}</H1></header>
      {openActs && <Card onClick={openActs} className="p-4 flex items-center justify-between"><div><div className="font-semibold">{t('act.hub_title')}</div><div className="text-[12px] text-mute">{t('act.progress_sub')}</div></div><span className="text-lime">→</span></Card>}
      <Segmented value={period} onChange={setPeriod} options={[{ value: 'week', label: t('pg.week') }, { value: 'month', label: t('pg.month') }, { value: 'year', label: t('pg.year') }]} />

      <Card className="p-5 flex items-center gap-5">
        <Ring value={gp} size={92} stroke={8}><span className="font-display text-2xl font-bold">{Math.round(gp * 100)}%</span></Ring>
        <div>
          <Eyebrow>{t('pg.goal')} · {t(`goal.${profile.primaryGoal}`)}</Eyebrow>
          <div className="font-display text-3xl font-bold mt-1">{curW} → <span className="text-lime">{profile.targetWeightKg}</span> kg</div>
          <div className="text-[12px] text-mute">{Math.abs(curW - profile.targetWeightKg) < 0.3 ? t('pg.reached') : t('pg.to_go', { kg: Math.abs(Math.round((curW - profile.targetWeightKg) * 10) / 10) })}</div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-3"><Eyebrow>{t('pg.weight')}</Eyebrow><Scale size={16} className="text-mute" /></div>
        {weights.length > 1 ? (
          <ResponsiveContainer width="100%" height={170}>
            <AreaChart data={weights} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8ED1FC" stopOpacity={0.35} /><stop offset="100%" stopColor="#8ED1FC" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#1f1f1f" vertical={false} />
              <XAxis dataKey="label" {...axis} /><YAxis domain={['dataMin - 1', 'dataMax + 1']} {...axis} width={40} />
              <Tooltip {...tip} /><Area type="monotone" dataKey="kg" stroke="#8ED1FC" strokeWidth={2.5} fill="url(#wg)" />
            </AreaChart>
          </ResponsiveContainer>
        ) : <p className="text-[13px] text-mute py-6 text-center">{t('pg.empty')}</p>}
        <form className="flex gap-2 mt-3" onSubmit={e => { e.preventDefault(); const v = parseFloat(w.replace(',', '.')); if (v >= 30 && v <= 300) { logWeight(v); setW(''); toast('✓'); } }}>
          <input value={w} onChange={e => setW(e.target.value)} inputMode="decimal" placeholder="kg" className={cx(inputCls, 'h-11 flex-1')} />
          <Button size="md" type="submit">{t('pg.log_weight')}</Button>
        </form>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between"><Eyebrow>{t('pg.consistency')}</Eyebrow><span className="text-[12px] text-mute">{inRange.length}/{planned}</span></div>
        <div className="flex items-center gap-4 mt-3">
          <Stat label="" value={`${Math.round(consistency * 100)}%`} accent />
          <div className="flex-1 flex items-end gap-1 h-14">{buckets.map(b => <div key={b.key} className="flex-1 bg-line rounded-md relative overflow-hidden" style={{ height: '100%' }}><div className="absolute bottom-0 inset-x-0 bg-lime rounded-md" style={{ height: `${Math.min(100, (b.sessions / Math.max(1, period === 'week' ? 1 : period === 'month' ? profile.daysPerWeek : profile.daysPerWeek * 4.3)) * 100)}%` }} /></div>)}</div>
        </div>
      </Card>

      {advanced ? <>
        <Card className="p-5">
          <Eyebrow className="mb-3">{t('pg.volume')} (kg)</Eyebrow>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={buckets} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="#1f1f1f" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis {...axis} width={44} />
              <Tooltip {...tip} /><Bar dataKey="volume" fill="#8ED1FC" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-5">
          <Eyebrow className="mb-3">{t('pg.strength')} · {t('pg.e1rm')}</Eyebrow>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">{topEx.map(id => <Chip key={id} active={id === exId} onClick={() => setExSel(id)} className="shrink-0 h-8 text-[12px]">{getExercise(id)?.name[locale]}</Chip>)}</div>
          {strength.length > 1 ? (
            <ResponsiveContainer width="100%" height={170}>
              <LineChart data={strength} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#1f1f1f" vertical={false} /><XAxis dataKey="label" {...axis} /><YAxis domain={['dataMin - 2', 'dataMax + 2']} {...axis} width={40} />
                <Tooltip {...tip} /><Line type="monotone" dataKey="e1rm" stroke="#fff" strokeWidth={2.5} dot={{ r: 3, fill: '#8ED1FC', stroke: '#8ED1FC' }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <p className="text-[13px] text-mute py-6 text-center">{t('pg.empty')}</p>}
        </Card>

        <Card className="p-5">
          <Eyebrow className="mb-3">{t('pg.frequency')} ({t('common.sets')})</Eyebrow>
          {freq.length ? <div className="space-y-2">{freq.map(f => (
            <div key={f.label} className="flex items-center gap-3 text-[13px]"><span className="w-24 text-white/75">{f.label}</span>
              <div className="flex-1 h-2 rounded-full bg-line overflow-hidden"><div className="h-full bg-lime rounded-full" style={{ width: `${(f.sets / freq[0].sets) * 100}%` }} /></div>
              <span className="w-8 text-right tabular-nums text-mute">{f.sets}</span></div>
          ))}</div> : <p className="text-[13px] text-mute">{t('pg.empty')}</p>}
        </Card>

        <Card className="p-5">
          <Eyebrow className="mb-3">{t('pg.duration')} ({t('common.min')})</Eyebrow>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={buckets} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <XAxis dataKey="label" {...axis} /><YAxis {...axis} width={40} /><Tooltip {...tip} /><Bar dataKey="minutes" fill="#5a5a5a" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </> : <Card className="p-5 flex items-center gap-3 text-[13px] text-white/70"><Lock size={16} />{t('pg.advanced_locked')}</Card>}

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3"><Trophy size={16} className="text-lime" /><Eyebrow>{t('pg.prs')}</Eyebrow></div>
        {prs.length ? <div className="divide-y divide-line">{prs.slice(0, 8).map(pr => (
          <div key={pr.exerciseId} className="flex items-center justify-between py-2.5"><span className="text-[14px]">{getExercise(pr.exerciseId)?.name[locale]}</span>
            <span className="text-right"><span className="font-display text-lg font-bold">{pr.kg} kg × {pr.reps}</span><span className="block text-[11px] text-mute">{t('pg.e1rm')} {pr.e1rm} kg</span></span></div>
        ))}</div> : <p className="text-[13px] text-mute">{t('home.no_prs')}</p>}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-1"><Eyebrow>{t('pg.photos')}</Eyebrow><Lock size={14} className="text-mute" /></div>
        <p className="text-[12px] text-mute mb-3">{t('pg.photo_private')}</p>
        <div className="grid grid-cols-3 gap-2">
          {state.photos.map(p => <figure key={p.id} className="aspect-[3/4] rounded-2xl overflow-hidden bg-graphite relative"><img src={p.url} alt="" className="size-full object-cover" /><figcaption className="absolute bottom-1 left-1.5 text-[10px] bg-black/60 px-1.5 rounded">{fmtDay(new Date(p.at))}</figcaption></figure>)}
          <button onClick={() => fileRef.current?.click()} className="aspect-[3/4] rounded-2xl border border-dashed border-line grid place-items-center text-mute text-[12px]"><span className="flex flex-col items-center gap-1"><Camera size={20} />{t('pg.photo_add')}</span></button>
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f && f.size < 15e6) onPhoto(f); e.target.value = ''; }} />
      </Card>
    </div>
  );
}
