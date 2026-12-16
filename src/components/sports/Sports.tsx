'use client';
// "Mijn sporten": external sport schedule, week agenda (gym + sport) with conflicts, check-in after each session,
// and the week proposal that adapts the remaining gym days to the full agenda.
import { useEffect, useMemo, useState } from 'react';
import {
  ALL_SPORTS, FEATURED_SPORTS, SESSION_TYPES, activityOf, addDaysIso, agendaConflicts, durationMin, isHard, occurrenceStart, sportName, weekdayOf,
  type AgendaItem, type CheckStatus, type Occurrence, type SessionType, type SportLevel, type SportPlan, type SportsData,
} from '@/lib/engine/recovery';
import { getExercise } from '@/lib/engine/exercises';
import type { Activity } from '@/lib/activity/types';
import type { Weekday } from '@/lib/engine/types';
import { AlertTriangle, Bell, Calendar, Check, Plus, Trash2, X } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, Field, Segmented, Sheet, Stepper, cx, inputCls } from '@/ui/primitives';
import { EvalForm, emptyEval, type EvalValue } from '../recovery/EvalForm';
import { buildEvaluation } from '../recovery/Sheets';
import { recBus, rid, toOverride, useRcText, useRecovery } from '../recovery/useRecovery';
import { disablePush, enablePush, pushState, type PushState } from '../notify/push';

const WD = [0, 1, 2, 3, 4, 5, 6] as Weekday[];
const newPlan = (): SportPlan => ({ id: rid(), sport: 'boxing', recurring: true, weekdays: [0], start: '19:00', end: '21:00', type: 'regular', level: 'recreational', active: true, createdAt: new Date().toISOString() });

export function useSportLabel() {
  const { locale, t } = useRecovery();
  return (o: { sport: string; name?: string; customName?: string; type?: SessionType }) => `${sportName(o.sport, locale, o.name ?? o.customName)}${o.type && o.type !== 'regular' ? ` · ${t(`sp.type.${o.type}`)}` : ''}`;
}

// ───────── plan editor ─────────
function PlanEditor({ plan, onSave, onCancel }: { plan: SportPlan; onSave: (p: SportPlan) => void; onCancel: () => void }) {
  const r = useRecovery(); const { t, locale } = r;
  const [p, setP] = useState<SportPlan>(plan);
  const set = <K extends keyof SportPlan>(k: K, v: SportPlan[K]) => setP(x => ({ ...x, [k]: v }));
  const valid = (p.recurring ? p.weekdays.length > 0 : !!p.date) && p.start && p.end && durationMin(p.start, p.end) <= 360 && (p.sport !== 'other' || !!p.customName?.trim());
  return (
    <div className="space-y-4">
      <div><Eyebrow className="mb-2">{t('sp.sport')}</Eyebrow>
        <div className="flex flex-wrap gap-1.5">{FEATURED_SPORTS.map(s => <Chip key={s} active={p.sport === s} onClick={() => set('sport', s)}>{sportName(s, locale)}</Chip>)}</div>
        <select className={cx(inputCls, 'mt-2')} value={FEATURED_SPORTS.includes(p.sport) ? '' : p.sport} onChange={e => e.target.value && set('sport', e.target.value)}>
          <option value="">{t('sp.more')}</option>{ALL_SPORTS.filter(s => !FEATURED_SPORTS.includes(s)).map(s => <option key={s} value={s}>{sportName(s, locale)}</option>)}</select>
        {p.sport === 'other' && <input className={cx(inputCls, 'mt-2')} placeholder={t('sp.custom')} value={p.customName ?? ''} onChange={e => set('customName', e.target.value)} maxLength={40} />}
      </div>
      <Segmented value={p.recurring ? 1 : 0} onChange={v => set('recurring', v === 1)} options={[{ value: 1, label: t('sp.recurring') }, { value: 0, label: t('sp.once') }]} />
      {p.recurring
        ? <div><Eyebrow className="mb-2">{t('sp.days')}</Eyebrow><div className="grid grid-cols-7 gap-1">{WD.map(d => <button key={d} type="button" aria-pressed={p.weekdays.includes(d)} onClick={() => set('weekdays', p.weekdays.includes(d) ? p.weekdays.filter(x => x !== d) : [...p.weekdays, d].sort() as Weekday[])}
            className={cx('h-11 rounded-xl text-[12px] font-semibold border', p.weekdays.includes(d) ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/70')}>{t(`wd.${d}`).slice(0, 2)}</button>)}</div></div>
        : <Field label={t('sp.date')}><input type="date" className={inputCls} value={p.date ?? ''} min={r.today} onChange={e => set('date', e.target.value)} /></Field>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('sp.start')}><input type="time" className={inputCls} value={p.start} onChange={e => set('start', e.target.value)} /></Field>
        <Field label={t('sp.end')}><input type="time" className={inputCls} value={p.end} onChange={e => set('end', e.target.value)} /></Field>
      </div>
      <p className="text-[12px] text-mute -mt-2">{durationMin(p.start, p.end)} {t('common.min')}</p>
      <div><Eyebrow className="mb-2">{t('sp.type')}</Eyebrow><div className="flex flex-wrap gap-1.5">{SESSION_TYPES.map(x => <Chip key={x} active={p.type === x} onClick={() => set('type', x)}>{t(`sp.type.${x}`)}</Chip>)}</div></div>
      <Segmented value={p.level} onChange={(v: SportLevel) => set('level', v)} options={[{ value: 'recreational', label: t('sp.level.recreational') }, { value: 'competitive', label: t('sp.level.competitive') }]} />
      <div className="grid grid-cols-2 gap-2"><Button variant="soft" onClick={onCancel}>{t('rc.prop.cancel')}</Button><Button disabled={!valid} onClick={() => onSave(p)}>{t('common.save')}</Button></div>
    </div>
  );
}

// ───────── week agenda ─────────
export function AgendaWeek({ compact }: { compact?: boolean }) {
  const r = useRecovery(); const { t, locale } = r; const label = useSportLabel();
  const monday = addDaysIso(r.today, -weekdayOf(r.today));
  const items: AgendaItem[] = useMemo(() => {
    const gym = (r.state.program?.days ?? []).filter(d => d.week === r.currentWeek).map(d => ({ date: addDaysIso(monday, d.weekday), kind: 'gym' as const, minutes: d.estMinutes, title: t(d.title), dayId: d.id, hard: false }));
    const sp = r.occ.filter(o => o.date >= monday && o.date <= addDaysIso(monday, 6) && r.sports.log[o.key]?.status !== 'cancelled').map(o => ({ date: o.date, kind: 'sport' as const, start: o.start, end: o.end, minutes: o.minutes, title: label(o), occ: o, hard: isHard(o) }));
    return [...gym, ...sp];
  }, [r.state.program, r.currentWeek, r.occ, r.sports.log, monday]); // eslint-disable-line react-hooks/exhaustive-deps
  const conflicts = agendaConflicts(items);
  const weekHours = items.reduce((a, i) => a + i.minutes, 0) / 60;
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-2"><Eyebrow>{t('sp.agenda')}</Eyebrow><span className="text-[11.5px] text-mute">{weekHours.toFixed(1).replace('.', locale === 'nl' ? ',' : '.')} {t('sp.hours')}</span></div>
      <div className="space-y-1.5">{WD.map(d => { const date = addDaysIso(monday, d); const xs = items.filter(i => i.date === date).sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99')); const isT = date === r.today; return (
        <div key={d} className={cx('flex gap-3 items-start rounded-xl px-2 py-1.5', isT && 'bg-white/[0.05]')}>
          <span className={cx('w-8 text-[12px] font-semibold pt-0.5', isT ? 'text-lime' : 'text-white/55')}>{t(`wd.${d}`).slice(0, 2)}</span>
          <div className="flex-1 min-w-0 space-y-1">{xs.length ? xs.map((x, i) => <div key={i} className="text-[12.5px] flex items-center gap-2">
            <span className={cx('size-2 rounded-full shrink-0', x.kind === 'gym' ? 'bg-lime' : x.hard ? 'bg-[#ff9f0a]' : 'bg-[#bf9cff]')} />
            <span className="truncate">{x.title}</span>{x.start && <span className="text-mute shrink-0 tabular-nums">{x.start}–{x.end}</span>}</div>)
            : <span className="text-[12px] text-mute">{t('sp.rest')}</span>}</div>
        </div>); })}</div>
      {!compact && conflicts.length > 0 && <div className="mt-3 space-y-1.5">{conflicts.map((c, i) => <p key={i} className="text-[12px] text-[#ffd60a] flex gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" />{t(`sp.conf.${c.key}`)} ({t(`wd.${weekdayOf(c.date)}`).toLowerCase()})</p>)}</div>}
      <div className="flex gap-3 mt-3 text-[10.5px] text-mute"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-lime" />Physics BF</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#bf9cff]" />{t('sp.sport')}</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#ff9f0a]" />{t('sp.hard')}</span></div>
    </Card>
  );
}

// ───────── Mijn sporten ─────────
export function MySportsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const r = useRecovery(); const { t, locale } = r; const label = useSportLabel();
  const [editing, setEditing] = useState<SportPlan | null>(null);
  const [move, setMove] = useState<Occurrence | null>(null);
  const [mv, setMv] = useState({ date: '', start: '', end: '' });
  const d = r.sports;
  const save = (next: SportsData) => r.saveSports(next);
  const upsert = (p: SportPlan) => { save({ ...d, plans: d.plans.some(x => x.id === p.id) ? d.plans.map(x => (x.id === p.id ? p : x)) : [...d.plans, p] }); setEditing(null); };
  const exc = (o: Occurrence, patch: NonNullable<SportPlan['exceptions']>[string] | null) => {
    const orig = o.key.split(':')[1];
    save({ ...d, plans: d.plans.map(p => { if (p.id !== o.planId) return p; const e = { ...(p.exceptions ?? {}) }; if (patch) e[orig] = patch; else delete e[orig]; return { ...p, exceptions: e }; }) });
  };
  const upcoming = r.occ.filter(o => o.date >= r.today).slice(0, 20);
  const cancelledKeys = d.plans.flatMap(p => Object.entries(p.exceptions ?? {}).filter(([, e]) => e.cancelled && (p.recurring ? true : true)).map(([date]) => ({ p, date }))).filter(x => x.date >= r.today);
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => { if (open) pushState().then(setPush).catch(() => setPush('unsupported')); }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={t('sp.title')} full>
      <div className="space-y-6 pb-6">
        {editing ? <PlanEditor plan={editing} onSave={upsert} onCancel={() => setEditing(null)} /> : <>
          <div className="space-y-2">{d.plans.length ? d.plans.map(p => (
            <Card key={p.id} className={cx('p-3.5', !p.active && 'opacity-50')}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0"><p className="font-semibold text-[14.5px]">{label(p)}</p>
                  <p className="text-[12.5px] text-white/65">{p.recurring ? p.weekdays.map(x => t(`wd.${x}`).slice(0, 2)).join(' · ') : p.date} · {p.start}–{p.end} · {t(`sp.level.${p.level}`)}</p></div>
                <Button size="sm" variant="soft" onClick={() => setEditing(p)}>{t('sp.edit')}</Button>
              </div>
              <div className="flex gap-2 mt-2.5">
                <button className="text-[12px] text-white/60 underline" onClick={() => save({ ...d, plans: d.plans.map(x => (x.id === p.id ? { ...x, active: !x.active } : x)) })}>{p.active ? t('sp.pause') : t('sp.resume')}</button>
                <button className="text-[12px] text-[#ff8a80] underline ml-auto flex items-center gap-1" onClick={() => { if (confirm(t('sp.delete_q'))) save({ ...d, plans: d.plans.filter(x => x.id !== p.id) }); }}><Trash2 size={12} />{t('sp.delete')}</button>
              </div>
            </Card>)) : <p className="text-[13.5px] text-white/60">{t('sp.empty')}</p>}</div>
          <Button className="w-full" onClick={() => setEditing(newPlan())}><Plus size={15} />{t('sp.add')}</Button>

          <AgendaWeek />

          <div><Eyebrow className="mb-2">{t('sp.upcoming')}</Eyebrow>
            <div className="space-y-1.5">{upcoming.map(o => (
              <div key={o.key} className="rounded-2xl bg-graphite border border-line p-3">
                <div className="flex items-center justify-between gap-2"><div className="min-w-0"><p className="text-[13.5px] font-medium truncate">{label(o)}</p>
                  <p className="text-[12px] text-mute">{new Date(o.date + 'T12:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {o.start}–{o.end}{o.moved ? ` · ${t('sp.moved')}` : ''}</p></div>
                  <div className="flex gap-1.5 shrink-0"><Button size="sm" variant="soft" onClick={() => { setMove(o); setMv({ date: o.date, start: o.start, end: o.end }); }}>{t('sp.move')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => exc(o, { cancelled: true })}>{t('sp.cancel')}</Button></div></div>
                {move?.key === o.key && <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-3 gap-2"><input type="date" className={inputCls} value={mv.date} onChange={e => setMv(x => ({ ...x, date: e.target.value }))} /><input type="time" className={inputCls} value={mv.start} onChange={e => setMv(x => ({ ...x, start: e.target.value }))} /><input type="time" className={inputCls} value={mv.end} onChange={e => setMv(x => ({ ...x, end: e.target.value }))} /></div>
                  <div className="flex gap-2"><Button size="sm" onClick={() => { exc(o, { date: mv.date, start: mv.start, end: mv.end }); setMove(null); }}>{t('common.save')}</Button><Button size="sm" variant="ghost" onClick={() => setMove(null)}>{t('rc.prop.cancel')}</Button>{o.moved && <Button size="sm" variant="ghost" onClick={() => { exc(o, null); setMove(null); }}>{t('sp.restore')}</Button>}</div>
                </div>}
              </div>))}
              {!upcoming.length && <p className="text-[13px] text-mute">{t('sp.none_upcoming')}</p>}
              {cancelledKeys.map(({ p, date }) => <div key={p.id + date} className="flex justify-between items-center text-[12.5px] text-white/50 px-1"><span className="line-through">{label(p)} · {date}</span>
                <button className="text-lime" onClick={() => save({ ...d, plans: d.plans.map(x => { if (x.id !== p.id) return x; const e = { ...(x.exceptions ?? {}) }; delete e[date]; return { ...x, exceptions: e }; }) })}>{t('sp.restore')}</button></div>)}
            </div></div>

          <div><Eyebrow className="mb-2">{t('nt.title')}</Eyebrow><Card className="p-4 space-y-3">
            <label className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={d.prefs.afterSport} onChange={e => save({ ...d, prefs: { ...d.prefs, afterSport: e.target.checked } })} />{t('nt.after_sport')}</label>
            <label className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={d.prefs.morning} onChange={e => save({ ...d, prefs: { ...d.prefs, morning: e.target.checked } })} />{t('nt.morning')}
              <input type="time" className={cx(inputCls, 'w-28 ml-auto h-10')} value={d.prefs.morningTime} onChange={e => save({ ...d, prefs: { ...d.prefs, morningTime: e.target.value } })} /></label>
            <p className="text-[11.5px] text-mute">{t('nt.tz')}: {d.prefs.tz}</p>
            {push === 'on' ? <div className="flex items-center gap-2"><p className="text-[12.5px] text-lime flex items-center gap-1.5 flex-1"><Check size={14} />{t('nt.push_on')}</p><button className="text-[12px] text-white/55 underline" onClick={async () => setPush(await disablePush())}>{t('nt.disable')}</button></div>
              : push === 'off' ? <Button size="sm" variant="soft" onClick={async () => setPush(await enablePush())}><Bell size={14} />{t('nt.enable')}</Button>
              : push ? <p className={cx('text-[12px]', push === 'denied' ? 'text-[#ffb0b0]' : 'text-mute')}>{t(`nt.push_${push}`)}</p> : null}
            <p className="text-[11px] text-mute">{t('nt.fallback')}</p>
          </Card></div>
        </>}
      </div>
    </Sheet>
  );
}

// ───────── check-in after a sport session ─────────
export function SportCheckinSheet({ occKey, onClose }: { occKey: string | null; onClose: () => void }) {
  const r = useRecovery(); const { t, state } = r; const label = useSportLabel();
  const o = occKey ? r.occ.find(x => x.key === occKey) ?? r.pending.find(x => x.key === occKey) : undefined;
  const [status, setStatus] = useState<CheckStatus>('done'), [minutes, setMinutes] = useState(o?.minutes ?? 60);
  const [v, setV] = useState<EvalValue>(emptyEval()), [busy, setBusy] = useState(false);
  if (!o) return <Sheet open={false} onClose={onClose}><span /></Sheet>;
  const name = state.profile?.name?.split(' ')[0] ?? '';
  const combat = /box|kick|thai|mma|judo|karate|taekwondo|wrestling|bjj/.test(o.sport);
  const submit = async () => {
    setBusy(true);
    const tz = r.sports.prefs.tz, mins = status === 'done' ? o.minutes : minutes;
    const log = { ...r.sports.log };
    if (status === 'cancelled') log[o.key] = { status, minutes: 0, at: new Date().toISOString() };
    else {
      const start = occurrenceStart(o, tz).toISOString();
      const ev = buildEvaluation(v, { sessionId: `sport:${o.key}`, dayId: '', durationMin: mins, sport: { occKey: o.key, sport: o.sport, type: o.type } });
      const act: Activity = { id: rid(), sport: activityOf(o.sport), name: label(o), startedAt: start, tz, source: 'manual', durationSec: mins * 60, movingSec: mins * 60, distanceM: 0, elevGainM: 0, elevLossM: 0,
        rpe: [0, 2, 4, 5, 7, 8, 10][v.effort], notes: v.note || undefined, samples: [], laps: [], isPrivate: true, quality: { prEligible: false }, dedupKey: `sport-${o.key}` };
      await r.saveActivity(act, { allowDuplicate: true });
      await r.saveEvaluation(ev);
      log[o.key] = { status, minutes: mins, at: new Date().toISOString(), evaluationId: ev.id, activityId: act.id };
    }
    await r.saveSports({ ...r.sports, log });
    setBusy(false); onClose();
    window.dispatchEvent(new CustomEvent('physics:event', { detail: { kind: 'sport_checkin', key: o.key, status } }));
  };
  return (
    <Sheet open onClose={onClose} title={t('sc.title')} full>
      <div className="space-y-6 pb-4">
        <p className="text-[15px] leading-relaxed">{t('sc.hello', { name, what: label(o).toLowerCase() })}</p>
        <div><Eyebrow className="mb-2">{t('sc.happened')}</Eyebrow>
          <div className="grid grid-cols-2 gap-1.5">{(['done', 'longer', 'shorter', 'cancelled'] as CheckStatus[]).map(s => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={cx('h-11 rounded-2xl border text-[13.5px] font-semibold', status === s ? 'bg-lime text-ink border-lime' : 'bg-graphite border-line text-white/80')}>{t(`sc.st.${s}`)}</button>)}</div>
          {(status === 'longer' || status === 'shorter') && <div className="mt-3 flex items-center justify-between"><span className="text-[13px] text-white/70">{t('sc.minutes')}</span><Stepper value={minutes} onChange={setMinutes} min={10} max={300} step={5} suffix=" min" /></div>}
        </div>
        {status !== 'cancelled' && <EvalForm value={v} onChange={setV} combat={combat} />}
        <Button size="lg" className="w-full" disabled={busy} onClick={submit}>{status === 'cancelled' ? t('sc.save_cancel') : t('rc.ev.save')}</Button>
        <button className="w-full text-[12.5px] text-mute" onClick={onClose}>{t('sc.later')}</button>
      </div>
    </Sheet>
  );
}

/** Pending check-ins as a banner (when push isn't available or was missed). */
export function PendingSportCard() {
  const r = useRecovery(); const { t } = r; const label = useSportLabel();
  const o = r.pending[0]; if (!o) return null;
  return (
    <Card className="p-4 border-[#bf9cff]/40" onClick={() => recBus.open({ kind: 'sport_checkin', key: o.key })}>
      <Eyebrow className="text-[#bf9cff]">{t('sc.pending')}</Eyebrow>
      <p className="text-[14.5px] font-semibold mt-1">{label(o)} · {o.start}–{o.end}</p>
      <p className="text-[12.5px] text-white/65 mt-1">{t('sc.pending_sub')}</p>
      <Button size="sm" className="mt-3" onClick={e => { e.stopPropagation(); recBus.open({ kind: 'sport_checkin', key: o.key }); }}>{t('sc.open')}</Button>
    </Card>
  );
}

/** Proposals for the coming days of this week (from the full agenda); each can be accepted separately. */
export function WeekPlanCard() {
  const r = useRecovery(); const { t, locale } = r; const tx = useRcText();
  const days = r.week.filter(d => d.date > r.today && d.kind !== 'as_planned');
  if (!days.length) return null;
  const accept = (d: (typeof days)[number]) => r.acceptOverride({ ...toOverride(d, d.original, d.date), dayId: d.dayId });
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2"><Calendar size={15} className="text-lime" /><Eyebrow className="text-lime">{t('wp.title')}</Eyebrow></div>
      <p className="text-[12.5px] text-white/60 mt-1">{t('wp.sub')}</p>
      <div className="mt-3 space-y-3">{days.map(d => { const ov = r.rec.overrides[d.dayId]; const on = ov && (ov.status === 'accepted' || ov.status === 'edited') && ov.date === d.date; return (
        <div key={d.dayId} className="rounded-2xl border border-line bg-white/[0.03] p-3">
          <div className="flex items-center justify-between"><p className="text-[13.5px] font-semibold">{new Date(d.date + 'T12:00:00').toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'long' })} · {t(d.original.title)}</p><span className="text-[11px] text-lime">{t(`rc.kind.${d.kind}`)}</span></div>
          {d.reasons.slice(0, 2).map((n, i) => <p key={i} className="text-[12.5px] text-white/75 mt-1">{tx(n)}</p>)}
          {d.warnings.map((n, i) => <p key={i} className="text-[12px] text-[#ffb0b0] mt-1">{tx(n)}</p>)}
          {d.changes.slice(0, 3).map((n, i) => <p key={i} className="text-[12px] text-white/55 mt-0.5">• {tx(n)}</p>)}
          <p className="text-[11.5px] text-mute mt-1">{d.adapted.exercises.map(e => getExercise(e.exerciseId)?.name[locale]).filter(Boolean).slice(0, 4).join(', ')}{d.adapted.exercises.length > 4 ? '…' : ''}</p>
          <div className="mt-2">{on ? <div className="flex items-center gap-3"><span className="text-[12px] text-lime flex items-center gap-1"><Check size={13} />{t('rc.prop.accepted')}</span><button className="text-[12px] text-white/60 underline" onClick={() => r.restoreOriginal(d.dayId)}>{t('rc.prop.restore')}</button></div>
            : <Button size="sm" onClick={() => accept(d)}><Check size={13} />{t('rc.prop.accept')}</Button>}</div>
        </div>); })}</div>
    </Card>
  );
}
/** Entry point on Home: planned sports this week, or an invitation to add them. */
export function SportsEntryCard() {
  const r = useRecovery(); const { t } = r; const label = useSportLabel();
  const next = r.occ.filter(o => o.date >= r.today && r.sports.log[o.key]?.status !== 'cancelled').slice(0, 2);
  return (
    <Card className="p-4 flex items-center gap-3" onClick={() => recBus.open({ kind: 'sports' })}>
      <div className="size-11 rounded-2xl bg-graphite border border-[#bf9cff]/40 text-[#bf9cff] grid place-items-center shrink-0"><Calendar size={18} /></div>
      <div className="flex-1 min-w-0"><p className="font-semibold text-[14.5px]">{t('sp.open')}</p>
        <p className="text-[12.5px] text-white/60 truncate">{next.length ? next.map(o => `${label(o)} · ${o.date === r.today ? '' : t(`wd.${weekdayOf(o.date)}`).slice(0, 2) + ' '}${o.start}`).join('  ·  ') : t('sp.open_sub')}</p></div>
    </Card>
  );
}
export { X };
