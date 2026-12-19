'use client';
import { useState } from 'react';
import { getExercise } from '@/lib/engine/exercises';
import type { Preference } from '@/lib/engine/types';
import { LOCALES, type Locale } from '@/lib/i18n';
import { effectivePlan, PAYMENTS_ENABLED } from '@/lib/plan';
import { useApp } from '@/lib/store/app-store';
import { Check, Crown, Download, Globe, LogOut, Repeat, Send, Shield, Trash2, Zap } from '@/ui/icons';
import { Button, Card, Chip, Eyebrow, H1, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { PREF_ICONS } from '../exercise/ExerciseDetail';
import { CopyDataSheet, ImportDataSheet } from './DataTransfer';
import { AudioSettingsCard } from '../settings/AudioSettings';

export function ProfileScreen({ onEdit, onSignOut, toast }: { onEdit: () => void; onSignOut?: () => void; toast: (m: string) => void }) {
  const { t, locale, setLocale, state, repoKind, setPreference, exportData, deleteData, loadSeed, clearSeed, setPlan } = useApp();
  const p = state.profile!;
  const [del, setDel] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [copyOpen, setCopyOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const prefs = Object.entries(p.preferences).filter(([, v]) => v !== 'neutral') as [string, Preference][];
  const plan = effectivePlan(state.plan);

  return (
    <div className="space-y-5">
      <header className="pt-2">
        <Eyebrow>{repoKind === 'local' ? t('mode.local') : 'Supabase'}</Eyebrow>
        <H1 className="mt-2">{p.name}</H1>
        <div className="text-[13px] text-mute mt-1">{p.age} · {p.heightCm} cm · {p.weightKg} kg → {p.targetWeightKg} kg · {t(`exp.${p.experience}`)}</div>
      </header>

      <Card className="p-5">
        <Eyebrow className="mb-3">{t('ob.goals.title')}</Eyebrow>
        <div className="flex flex-wrap gap-2">{p.goals.map(g => <Chip key={g} active={g === p.primaryGoal}>{t(`goal.${g}`)}</Chip>)}</div>
        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
          {[[p.daysPerWeek + '×', t('ob.days')], [p.minutesPerWorkout + "'", t('ob.minutes')], [t(`loc.${p.location}`), t('ob.location')]].map(([v, l]) => (
            <div key={l} className="rounded-2xl bg-graphite py-3 px-1"><div className="font-display text-[15px] font-bold leading-tight break-words">{v}</div><div className="text-[10px] text-mute leading-tight mt-0.5">{l}</div></div>
          ))}
        </div>
        {(p.sports ?? []).length > 0 && <div className="mt-4"><Eyebrow className="mb-2">{t('ob.sports.pick')}</Eyebrow><div className="flex flex-wrap gap-1.5">{(p.sports ?? []).map(s => (
          <span key={s.sport} className={cx('text-[12px] px-2.5 py-1 rounded-full border', s.main ? 'border-lime/60 text-lime' : 'border-line text-white/75')}>{t(`sport.${s.sport}`)} · {s.days.map(d => t(`wds.${d}`)).join(' ')} · {t(`int.${s.intensity}`)}</span>))}</div></div>}
        {(p.emphasis ?? []).length > 0 && <div className="mt-4"><Eyebrow className="mb-2">{t('ob.emphasis')}</Eyebrow><div className="flex flex-wrap gap-1.5">{(p.emphasis ?? []).map(q => <span key={q} className="text-[12px] px-2.5 py-1 rounded-full border border-lime/60 text-lime">{t(`emph.${q}`)}</span>)}</div></div>}
        {p.restrictions.length > 0 && <div className="mt-4"><Eyebrow className="mb-2">{t('pr.restrictions')}</Eyebrow><div className="flex flex-wrap gap-1.5">{p.restrictions.map(r => <span key={r} className="text-[12px] px-2.5 py-1 rounded-full border border-[#4a1b1b] text-[#ff9a9a]">{t(`r.${r}`)}</span>)}</div></div>}
        <Button variant="soft" className="w-full mt-5" onClick={onEdit}>{t('pr.edit')}</Button>
      </Card>

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3"><Globe size={15} className="text-mute" /><Eyebrow>{t('pr.language')}</Eyebrow></div>
        <Segmented value={locale} onChange={(l: Locale) => setLocale(l)} options={(Object.keys(LOCALES) as Locale[]).map(l => ({ value: l, label: LOCALES[l].label }))} />
      </Card>

      <Card className="p-5 overflow-hidden relative">
        <div className="absolute -right-12 -top-12 size-40 rounded-full bg-lime/10 blur-3xl" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Crown size={16} className="text-lime" /><Eyebrow>{t('pr.plan')}</Eyebrow></div>
          <span className={cx('text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full', plan === 'premium' ? 'bg-lime text-ink' : 'bg-white/10')}>{plan === 'premium' ? t('common.premium') : t('common.free')}{!PAYMENTS_ENABLED && ' · beta'}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4 text-[12.5px]">
          <div><div className="font-semibold mb-1.5">{t('common.free')}</div>{[1, 2, 3, 4].map(i => <div key={i} className="flex gap-1.5 text-white/70 mb-1"><Check size={13} className="text-white/50 mt-0.5 shrink-0" />{t(`plan.free.f${i}`)}</div>)}</div>
          <div><div className="font-semibold mb-1.5 text-lime">{t('common.premium')}</div>{[1, 2, 3, 4].map(i => <div key={i} className="flex gap-1.5 text-white/85 mb-1"><Zap size={13} className="text-lime mt-0.5 shrink-0" />{t(`plan.pro.f${i}`)}</div>)}</div>
        </div>
        <Button className="w-full mt-4" onClick={() => toast(t('pr.premium_soon'))}>{t('pr.upgrade')}</Button>
      </Card>

      <AudioSettingsCard />

      {prefs.length > 0 && (
        <Card className="p-5">
          <Eyebrow className="mb-3">{t('pr.prefs')}</Eyebrow>
          <div className="divide-y divide-line">{prefs.map(([id, v]) => {
            const I = PREF_ICONS[v];
            return (
              <div key={id} className="flex items-center justify-between py-2.5">
                <span className="text-[14px]">{getExercise(id)?.name[locale]}</span>
                <button onClick={() => setPreference(id, 'neutral')} className={cx('text-[12px] px-2.5 h-8 rounded-full flex items-center gap-1.5 border', v === 'never' || v === 'dislike' ? 'border-[#4a1b1b] text-[#ff9a9a]' : 'border-lime/50 text-lime')}><I size={13} />{t(`pref.${v}`)} ✕</button>
              </div>
            );
          })}</div>
        </Card>
      )}

      <Card className="p-5 space-y-2">
        <div className="flex items-center gap-2 mb-2"><Shield size={15} className="text-mute" /><Eyebrow>{t('pr.data')}</Eyebrow></div>
        <Button variant="soft" className="w-full justify-start" onClick={() => setCopyOpen(true)}><Send size={16} />{t('pr.copy')}</Button>
        <Button variant="soft" className="w-full justify-start" onClick={() => setImportOpen(true)}><Repeat size={16} />{t('pr.import')}</Button>
        <Button variant="soft" className="w-full justify-start" onClick={() => exportData().catch(() => toast('Export failed'))}><Download size={16} />{t('pr.export')}</Button>
        <Button variant="danger" className="w-full justify-start" onClick={() => setDel(true)}><Trash2 size={16} />{t('pr.delete')}</Button>
        {onSignOut && <Button variant="ghost" className="w-full justify-start" onClick={onSignOut}><LogOut size={16} />{t('pr.signout')}</Button>}
      </Card>

      <Card className="p-5 space-y-2 border-dashed">
        <Eyebrow className="mb-1">{t('pr.dev')}</Eyebrow>
        <p className="text-[12px] text-mute">{t('pr.seed_note')}</p>
        {state.seedSessionIds.length
          ? <Button variant="outline" size="sm" onClick={async () => { await clearSeed(); toast('✓'); }}>{t('pr.clear_seed')}</Button>
          : <Button variant="outline" size="sm" onClick={async () => { await loadSeed(); toast('✓'); }}>{t('pr.seed')}</Button>}
        {PAYMENTS_ENABLED && repoKind === 'local' && <Button variant="outline" size="sm" onClick={() => setPlan(state.plan === 'premium' ? 'free' : 'premium')}>{t('pr.toggle_premium')}</Button>}
      </Card>

      <p className="text-center text-[11px] text-mute pb-4">Physics BF · v0.2 · {t('ob.limits.disclaimer').split('.')[0]}.</p>

      <CopyDataSheet open={copyOpen} onClose={() => setCopyOpen(false)} />
      <ImportDataSheet open={importOpen} onClose={() => setImportOpen(false)} onDone={() => toast(t('pr.import_ok'))} />
      <Sheet open={del} onClose={() => setDel(false)} title={t('pr.delete')}>
        <p className="text-[14px] text-white/80">{t('pr.delete_confirm')}</p>
        <input value={confirmText} onChange={e => setConfirmText(e.target.value)} className={cx(inputCls, 'mt-4')} placeholder="DELETE" autoCapitalize="characters" />
        <Button variant="danger" className="w-full mt-4" disabled={confirmText !== 'DELETE'} onClick={async () => { await deleteData(); setDel(false); }}><Trash2 size={16} />{t('pr.delete')}</Button>
      </Sheet>
    </div>
  );
}
