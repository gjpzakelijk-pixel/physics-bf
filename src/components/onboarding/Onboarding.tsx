'use client';
import { useEffect, useMemo, useState } from 'react';
import { EXERCISES } from '@/lib/engine/exercises';
import { findAlternatives } from '@/lib/engine/replace';
import type { Equipment, Experience, Goal, Location, Muscle, Preference, Profile, Restriction, Weekday, ActivityLevel, SportCommitment, SportId, Emphasis } from '@/lib/engine/types';
import { SPORT_IDS } from '@/lib/engine/sports';
import { useApp } from '@/lib/store/app-store';
import { ProfileSchema } from '@/lib/validation';
import { AnimatePresence, motion } from '@/ui/motion';
import { Check, ChevronLeft, Search, Star, AlertTriangle } from '@/ui/icons';
import { Button, Chip, Eyebrow, Field, H1, H2, Segmented, Stepper, cx, inputCls } from '@/ui/primitives';
import { MusclePicker } from '../exercise/MuscleMap';
import { SharkLogo } from '@/ui/SharkLogo';
import { PREF_ICONS } from '../exercise/ExerciseDetail';

const GOALS: Goal[] = ['fat_loss', 'muscle', 'recomp', 'strength', 'weight_gain', 'endurance', 'athletic', 'mobility', 'maintain'];
const EQUIP: Equipment[] = ['dumbbells', 'barbell', 'cables', 'machines', 'kettlebells', 'bands', 'pullup_bar', 'medball', 'plyo_box', 'agility_ladder', 'heavy_bag', 'trap_bar', 'cones', 'jump_rope', 'bike', 'rower', 'treadmill', 'airbike', 'skierg', 'sled', 'balance', 'tennis_ball', 'reaction_lights', 'bodyweight'];
const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'quads', 'hamstrings', 'glutes', 'calves'];
const RESTR: Restriction[] = ['no_overhead', 'no_spinal_loading', 'no_deep_knee_flexion', 'no_jumping', 'no_wrist_loading', 'no_hip_hinge_loaded', 'no_running', 'no_grip_heavy', 'no_lying_flat'];
const DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const PREFS: Preference[] = ['favorite', 'enjoy', 'neutral', 'dislike', 'never'];

export function defaultProfile(locale: 'en' | 'nl', existing?: Profile | null): Profile {
  return existing ?? {
    name: '', age: 30, heightCm: 178, weightKg: 78, targetWeightKg: 75, experience: 'intermediate', activity: 'moderate',
    goals: [], primaryGoal: 'muscle', daysPerWeek: 3, preferredDays: [], restDays: [], minutesPerWorkout: 60, location: 'commercial_gym',
    equipment: [], priorityMuscles: [], preferences: {}, restrictions: [], restrictionNotes: '', excludedExercises: [], locale, units: 'metric',
  };
}

export function Onboarding({ onDone, initial, onCancel }: { onDone: () => void; initial?: Profile | null; onCancel?: () => void }) {
  const { t, locale, completeOnboarding, updateProfile } = useApp();
  const [p, setP] = useState<Profile>(() => defaultProfile(locale, initial));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP(prev => ({ ...prev, [k]: v }));
  const total = 8;

  const validateStep = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!p.name.trim()) e.name = t('ob.err.required');
      const rng = (k: keyof Profile, min: number, max: number) => { const v = p[k] as number; if (!(v >= min && v <= max)) e[k] = t('ob.err.range', { min, max }); };
      rng('age', 14, 100); rng('heightCm', 120, 230); rng('weightKg', 30, 300); rng('targetWeightKg', 30, 300);
    }
    if (step === 1 && !p.goals.length) e.goals = t('ob.err.goal');
    if (step === 3 && 7 - p.restDays.length < p.daysPerWeek) e.days = t('ob.err.days');
    setErrors(e);
    return !Object.keys(e).length;
  };
  const next = () => { if (validateStep()) setStep(s => s + 1); };

  const finish = async () => {
    const parsed = ProfileSchema.safeParse({ ...p, locale });
    if (!parsed.success) { console.warn(parsed.error.flatten()); setErrors({ form: parsed.error.issues[0]?.message ?? 'Invalid' }); return; }
    setGenerating(true);
    await new Promise(r => setTimeout(r, 2400)); // let the user see what is happening
    if (initial) await updateProfile(parsed.data as Profile, true); else await completeOnboarding(parsed.data as Profile);
    onDone();
  };

  if (generating) return <Generating />;

  return (
    <div className="min-h-dvh flex flex-col max-w-[520px] mx-auto px-5 pt-[max(env(safe-area-inset-top),16px)] pb-8">
      <div className="flex items-center gap-3 h-12">
        <button aria-label={t('common.back')} onClick={() => (step === 0 ? onCancel?.() : setStep(s => s - 1))} className={cx('size-10 grid place-items-center rounded-full bg-graphite border border-line', step === 0 && !onCancel && 'invisible')}><ChevronLeft size={18} /></button>
        <div className="flex-1 flex gap-1">{Array.from({ length: total }, (_, i) => <div key={i} className={cx('h-1 flex-1 rounded-full transition-colors duration-500', i <= step ? 'bg-lime' : 'bg-line')} />)}</div>
        <div className="text-[12px] text-mute tabular-nums w-12 text-right">{step + 1}/{total}</div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="flex-1 pt-6">
          {step === 0 && <Step title={t('ob.about.title')} sub={t('ob.about.sub')}>
            <div className="space-y-4">
              <Field label={t('ob.name')} error={errors.name}><input className={inputCls} value={p.name} maxLength={60} autoComplete="given-name" onChange={e => set('name', e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3">
                {([['age', 'ob.age'], ['heightCm', 'ob.height'], ['weightKg', 'ob.weight'], ['targetWeightKg', 'ob.target']] as const).map(([k, l]) => (
                  <Field key={k} label={t(l)} error={errors[k]}><input className={inputCls} type="number" inputMode="decimal" value={Number.isFinite(p[k]) ? p[k] : ''}
                    onChange={e => set(k, e.target.value === '' ? NaN : Number(e.target.value))} /></Field>
                ))}
              </div>
              <Field label={t('ob.experience')}>
                <div className="space-y-2">{(['beginner', 'intermediate', 'advanced'] as Experience[]).map(x => (
                  <Option key={x} active={p.experience === x} onClick={() => set('experience', x)} title={t(`exp.${x}`)} sub={t(`exp.${x}.d`)} />
                ))}</div>
              </Field>
            </div>
          </Step>}

          {step === 1 && <Step title={t('ob.goals.title')} sub={t('ob.goals.sub')} error={errors.goals}>
            <div className="grid grid-cols-1 gap-2">
              {GOALS.map(g => {
                const on = p.goals.includes(g), primary = p.primaryGoal === g && on;
                return (
                  <div key={g} className={cx('flex items-center rounded-2xl border transition', on ? 'border-lime/60 bg-lime/[0.06]' : 'border-line bg-graphite/50')}>
                    <button className="flex-1 text-left px-4 py-3.5 flex items-center gap-3" onClick={() => {
                      const goals = on ? p.goals.filter(x => x !== g) : [...p.goals, g];
                      setP(prev => ({ ...prev, goals, primaryGoal: goals.includes(prev.primaryGoal) ? prev.primaryGoal : goals[0] ?? 'muscle' }));
                    }}>
                      <span className={cx('size-5 rounded-md grid place-items-center border', on ? 'bg-lime border-lime text-ink' : 'border-white/25')}>{on && <Check size={14} strokeWidth={3} />}</span>
                      <span className="font-medium text-[15px]">{t(`goal.${g}`)}</span>
                    </button>
                    {on && <button onClick={() => set('primaryGoal', g)} aria-label={t('ob.goals.set_primary')}
                      className={cx('mr-2 h-8 px-3 rounded-full text-[11px] font-bold uppercase tracking-wider flex items-center gap-1', primary ? 'bg-lime text-ink' : 'text-white/50 border border-line')}>
                      <Star size={12} fill={primary ? 'currentColor' : 'none'} />{primary ? t('ob.goals.primary') : ''}</button>}
                  </div>
                );
              })}
            </div>
          </Step>}

          {step === 2 && <Step title={t('ob.sports.title')} sub={t('ob.sports.sub')}>
            <div className="space-y-6">
              <Field label={t('ob.activity')}>
                <div className="flex flex-wrap gap-2">{(['sedentary', 'light', 'moderate', 'very_active'] as ActivityLevel[]).map(a => <Chip key={a} active={p.activity === a} onClick={() => set('activity', a)}>{t(`act.${a}`)}</Chip>)}</div>
              </Field>
              <SportsPicker value={p.sports ?? []} onChange={v => set('sports', v)} />
              <div>
                <Eyebrow className="mb-1">{t('ob.emphasis')}</Eyebrow>
                <p className="text-[12px] text-mute mb-3">{t('ob.emphasis_sub')}</p>
                <div className="flex flex-wrap gap-2">{(['power', 'boxing', 'footwork'] as Emphasis[]).map(q => {
                  const on = (p.emphasis ?? []).includes(q);
                  return <Chip key={q} active={on} onClick={() => set('emphasis', on ? (p.emphasis ?? []).filter(x => x !== q) : [...(p.emphasis ?? []), q])}>{t(`emph.${q}`)}</Chip>;
                })}</div>
              </div>
            </div>
          </Step>}

          {step === 3 && <Step title={t('ob.schedule.title')} sub={t('ob.schedule.sub')} error={errors.days}>
            <div className="space-y-6">
              <div><Eyebrow className="mb-3">{t('ob.days')}</Eyebrow><Stepper value={p.daysPerWeek} min={1} max={6} onChange={v => set('daysPerWeek', v)} big /></div>
              <div><Eyebrow className="mb-3">{t('ob.preferred')}</Eyebrow><DayPicker value={p.preferredDays} onChange={v => set('preferredDays', v)} disabled={p.restDays} /></div>
              <div><Eyebrow className="mb-3">{t('ob.restdays')}</Eyebrow><DayPicker value={p.restDays} onChange={v => setP(prev => ({ ...prev, restDays: v, preferredDays: prev.preferredDays.filter(d => !v.includes(d)) }))} muted /></div>
              <div><Eyebrow className="mb-3">{t('ob.minutes')}</Eyebrow>
                <Segmented value={p.minutesPerWorkout} onChange={v => set('minutesPerWorkout', v)} options={[30, 45, 60, 75, 90].map(v => ({ value: v, label: `${v}` }))} />
              </div>
              <div><Eyebrow className="mb-3">{t('ob.cardio')}</Eyebrow>
                <Segmented value={p.cardio ?? 'normal'} onChange={v => set('cardio', v)} options={(['less', 'normal', 'more'] as const).map(v => ({ value: v, label: t(`cardio.${v}`) }))} />
              </div>
              <div><Eyebrow className="mb-3">{t('ob.location')}</Eyebrow>
                <div className="grid grid-cols-2 gap-2">{(['commercial_gym', 'home_gym', 'home_none', 'outdoor'] as Location[]).map(l => (
                  <Option key={l} active={p.location === l} onClick={() => setP(prev => ({ ...prev, location: l, equipment: l === 'home_none' ? ['bodyweight'] : l === 'outdoor' ? prev.equipment.filter(e => ['bands', 'pullup_bar', 'bodyweight'].includes(e)) : prev.equipment }))} title={t(`loc.${l}`)} />
                ))}</div>
              </div>
            </div>
          </Step>}

          {step === 4 && <Step title={t('ob.equipment.title')} sub={t('ob.equipment.sub')}>
            <div className="grid grid-cols-2 gap-2">
              {EQUIP.map(e => {
                const all = p.location === 'commercial_gym' && ['dumbbells', 'barbell', 'cables', 'machines', 'pullup_bar', 'bench', 'kettlebells', 'bands', 'medball', 'plyo_box', 'trap_bar', 'treadmill', 'bike', 'rower', 'bodyweight'].includes(e);
                const on = all || p.equipment.includes(e);
                return <Option key={e} active={on} disabled={all} onClick={() => set('equipment', on ? p.equipment.filter(x => x !== e) : [...p.equipment, e])} title={t(`eq.${e}`)} />;
              })}
            </div>
          </Step>}

          {step === 5 && <Step title={t('ob.muscles.title')} sub={t('ob.muscles.sub')}>
            <MusclePicker value={p.priorityMuscles} onToggle={m => set('priorityMuscles', p.priorityMuscles.includes(m) ? p.priorityMuscles.filter(x => x !== m) : [...p.priorityMuscles, m].slice(-5))} />
            <div className="flex flex-wrap gap-2 mt-4">{MUSCLES.map(m => (
              <Chip key={m} active={p.priorityMuscles.includes(m)} onClick={() => set('priorityMuscles', p.priorityMuscles.includes(m) ? p.priorityMuscles.filter(x => x !== m) : [...p.priorityMuscles, m].slice(-5))}>{t(`m.${m}`)}</Chip>
            ))}</div>
          </Step>}

          {step === 6 && <Step title={t('ob.prefs.title')} sub={t('ob.prefs.sub')}><PreferencePicker p={p} set={set} /></Step>}

          {step === 7 && <Step title={t('ob.limits.title')} sub={t('ob.limits.sub')}>
            <div className="rounded-2xl bg-[#1d1708] border border-[#3a2e0c] p-4 text-[13px] text-[#f4d58a] flex gap-3 mb-5"><AlertTriangle size={18} className="shrink-0 mt-0.5" />{t('ob.limits.disclaimer')}</div>
            <div className="grid grid-cols-1 gap-2">{RESTR.map(r => (
              <Option key={r} active={p.restrictions.includes(r)} onClick={() => set('restrictions', p.restrictions.includes(r) ? p.restrictions.filter(x => x !== r) : [...p.restrictions, r])} title={t(`r.${r}`)} />
            ))}</div>
            <div className="mt-5"><ExcludePicker p={p} set={set} /></div>
            <Field label={t('ob.limits.notes')}><textarea maxLength={500} className={cx(inputCls, 'h-24 py-3 resize-none')} value={p.restrictionNotes} onChange={e => set('restrictionNotes', e.target.value)} /></Field>
            {errors.form && <p className="text-[#ff8a8a] text-sm mt-3">{errors.form}</p>}
          </Step>}
        </motion.div>
      </AnimatePresence>

      <div className="pt-6 sticky bottom-0 bg-gradient-to-t from-ink via-ink to-transparent pb-[env(safe-area-inset-bottom)]">
        {step < total - 1
          ? <Button size="lg" className="w-full" onClick={next}>{t('common.next')}</Button>
          : <Button size="lg" className="w-full" onClick={finish}>{t('ob.generate')}</Button>}
      </div>
    </div>
  );
}

function Step({ title, sub, children, error }: { title: string; sub: string; children: React.ReactNode; error?: string }) {
  return <div><H2 className="text-[34px] leading-[0.95]">{title}</H2><p className="text-mute text-[14px] mt-2 mb-6">{sub}</p>{error && <p className="text-[#ff8a8a] text-sm mb-3">{error}</p>}{children}</div>;
}

function Option({ active, onClick, title, sub, disabled }: { active: boolean; onClick: () => void; title: string; sub?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active}
      className={cx('w-full text-left rounded-2xl border px-4 py-3.5 transition flex items-center gap-3 disabled:opacity-70', active ? 'border-lime/60 bg-lime/[0.07]' : 'border-line bg-graphite/50 hover:border-white/20')}>
      <span className={cx('size-5 rounded-full grid place-items-center border shrink-0', active ? 'bg-lime border-lime text-ink' : 'border-white/25')}>{active && <Check size={13} strokeWidth={3} />}</span>
      <span><span className="block font-medium text-[14.5px]">{title}</span>{sub && <span className="block text-[12px] text-mute mt-0.5">{sub}</span>}</span>
    </button>
  );
}

function SportsPicker({ value, onChange }: { value: SportCommitment[]; onChange: (v: SportCommitment[]) => void }) {
  const { t } = useApp();
  const toggle = (id: SportId) => {
    if (value.some(s => s.sport === id)) {
      const rest = value.filter(s => s.sport !== id);
      onChange(rest.length && !rest.some(s => s.main) ? rest.map((s, i) => ({ ...s, main: i === 0 })) : rest);
    } else onChange([...value, { sport: id, days: [], intensity: 'moderate', main: value.length === 0 }]);
  };
  const upd = (id: SportId, patch: Partial<SportCommitment>) => onChange(value.map(s => (s.sport === id ? { ...s, ...patch } : patch.main ? { ...s, main: false } : s)));
  return (
    <div>
      <Eyebrow className="mb-3">{t('ob.sports.pick')}</Eyebrow>
      <div className="flex flex-wrap gap-2">{[...new Set([...SPORT_IDS.filter(id => ['boxing', 'kickboxing', 'mma', 'football', 'running', 'cycling', 'swimming', 'tennis', 'padel', 'basketball', 'hockey'].includes(id)), ...value.map(s => s.sport), 'other'])].map(id => <Chip key={id} active={value.some(s => s.sport === id)} onClick={() => toggle(id)}>{t(`sport.${id}`)}</Chip>)}</div>
      <div className="space-y-3 mt-5">
        {value.map(s => (
          <div key={s.sport} className={cx('rounded-2xl border p-4 space-y-4', s.main ? 'border-lime/60 bg-lime/[0.05]' : 'border-line bg-graphite/50')}>
            <div className="flex items-center justify-between">
              <span className="font-display uppercase font-bold text-xl">{t(`sport.${s.sport}`)}</span>
              <button type="button" onClick={() => upd(s.sport, { main: true })} className={cx('h-8 px-3 rounded-full text-[11px] font-bold uppercase tracking-wider flex items-center gap-1', s.main ? 'bg-lime text-ink' : 'text-white/55 border border-line')}>
                <Star size={12} fill={s.main ? 'currentColor' : 'none'} />{s.main ? t('ob.sports.main') : t('ob.sports.set_main')}</button>
            </div>
            <div><Eyebrow className="mb-2">{t('ob.sports.days')}</Eyebrow><DayPicker value={s.days} onChange={days => upd(s.sport, { days })} /></div>
            <div><Eyebrow className="mb-2">{t('ob.sports.intensity')}</Eyebrow>
              <Segmented value={s.intensity} onChange={v => upd(s.sport, { intensity: v })} options={(['light', 'moderate', 'hard'] as const).map(v => ({ value: v, label: t(`int.${v}`) }))} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DayPicker({ value, onChange, disabled = [], muted }: { value: Weekday[]; onChange: (v: Weekday[]) => void; disabled?: Weekday[]; muted?: boolean }) {
  const { t } = useApp();
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {DAYS.map(d => {
        const on = value.includes(d), off = disabled.includes(d);
        return <button key={d} type="button" disabled={off} onClick={() => onChange(on ? value.filter(x => x !== d) : [...value, d].sort())}
          className={cx('h-12 rounded-2xl text-[12px] font-semibold uppercase border transition disabled:opacity-25', on ? (muted ? 'bg-white text-ink border-white' : 'bg-lime text-ink border-lime') : 'bg-graphite/60 border-line text-white/70')}>{t(`wds.${d}`)}</button>;
      })}
    </div>
  );
}

function PreferencePicker({ p, set }: { p: Profile; set: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  const { t, locale } = useApp();
  const [group, setGroup] = useState<Muscle>('quads');
  const list = useMemo(() => EXERCISES.filter(e => e.primary[0] === group || (e.primary.includes(group) && e.compound)), [group]);
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-3">{MUSCLES.map(m => <Chip key={m} active={group === m} onClick={() => setGroup(m)} className="shrink-0">{t(`m.${m}`)}</Chip>)}</div>
      <div className="space-y-2">
        {list.map(ex => {
          const cur = p.preferences[ex.id] ?? 'neutral';
          const alts = cur === 'dislike' || cur === 'never' ? findAlternatives(ex.id, { ...p, preferences: { ...p.preferences } }, 'dislike', [], 3) : [];
          return (
            <div key={ex.id} className="rounded-2xl bg-graphite/60 border border-line p-3">
              <div className="font-medium text-[14px] mb-2">{ex.name[locale]}</div>
              <div className="flex gap-1">
                {PREFS.map(v => { const I = PREF_ICONS[v]; return (
                  <button key={v} onClick={() => set('preferences', { ...p.preferences, [ex.id]: v })} title={t(`pref.${v}`)} aria-label={t(`pref.${v}`)}
                    className={cx('flex-1 h-9 rounded-xl grid place-items-center text-[10px] font-semibold border transition', cur === v ? (v === 'never' || v === 'dislike' ? 'bg-[#3a1515] border-[#6b2222] text-[#ff9a9a]' : v === 'neutral' ? 'bg-white/10 border-white/20 text-white' : 'bg-lime text-ink border-lime') : 'border-line text-white/45')}><I size={15} /></button>
                ); })}
              </div>
              {alts.length > 0 && <div className="text-[12px] text-lime/90 mt-2">{t('ob.prefs.alts', { list: alts.map(a => a.exercise.name[locale]).join(', ') })}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExcludePicker({ p, set }: { p: Profile; set: <K extends keyof Profile>(k: K, v: Profile[K]) => void }) {
  const { t, locale } = useApp();
  const [q, setQ] = useState('');
  const results = q.length < 2 ? [] : EXERCISES.filter(e => e.name[locale].toLowerCase().includes(q.toLowerCase()) && !p.excludedExercises.includes(e.id)).slice(0, 5);
  return (
    <div className="mb-4">
      <Eyebrow className="mb-2">{t('ob.limits.exclude')}</Eyebrow>
      <div className="relative"><Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('ob.limits.search')} className={cx(inputCls, 'pl-10')} /></div>
      {results.map(e => <button key={e.id} onClick={() => { set('excludedExercises', [...p.excludedExercises, e.id]); setQ(''); }} className="block w-full text-left px-4 py-2.5 text-[14px] border-b border-line">{e.name[locale]}</button>)}
      <div className="flex flex-wrap gap-2 mt-3">{p.excludedExercises.map(id => (
        <Chip key={id} active onClick={() => set('excludedExercises', p.excludedExercises.filter(x => x !== id))}>{EXERCISES.find(e => e.id === id)?.name[locale]} ✕</Chip>
      ))}</div>
    </div>
  );
}

function Generating() {
  const { t } = useApp();
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI(x => Math.min(4, x + 1)), 550); return () => clearInterval(id); }, []);
  return (
    <div className="min-h-dvh grid place-items-center px-8">
      <div className="w-full max-w-[360px]">
        <div className="relative size-28 mx-auto mb-10">
          <div className="absolute inset-0 rounded-full border-2 border-line" />
          <div className="absolute inset-0 rounded-full border-2 border-lime border-t-transparent animate-spin" />
          <div className="absolute inset-0 grid place-items-center"><SharkLogo size={74} /></div>
        </div>
        <H1 className="text-[34px] text-center mb-8">{t('ob.generating')}</H1>
        <div className="space-y-3">{[1, 2, 3, 4].map(n => (
          <div key={n} className={cx('flex items-center gap-3 text-[14px] transition-opacity duration-500', i >= n ? 'opacity-100' : 'opacity-25')}>
            <span className={cx('size-5 rounded-full grid place-items-center', i >= n ? 'bg-lime text-ink' : 'border border-line')}>{i >= n && <Check size={12} strokeWidth={3} />}</span>{t(`ob.gen.${n}`)}
          </div>
        ))}</div>
      </div>
    </div>
  );
}
