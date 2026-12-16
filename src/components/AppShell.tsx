'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkoutDay } from '@/lib/engine/types';
import { useApp } from '@/lib/store/app-store';
import { AnimatePresence, motion } from '@/ui/motion';
import { Activity, Bot, Dumbbell, Home, TrendingUp, User, Utensils, Zap } from '@/ui/icons';
import { Button, Toast, cx } from '@/ui/primitives';
import { SharkLogo } from '@/ui/SharkLogo';
import { Coach } from './coach/Coach';
import { Dashboard } from './home/Dashboard';
import { Onboarding } from './onboarding/Onboarding';
import { ProfileScreen } from './profile/Profile';
import { Progress } from './progress/Progress';
import { Training } from './training/Training';
import { WorkoutMode } from './workout/WorkoutMode';
import { ImportDataSheet } from './profile/DataTransfer';
import { PerformanceHub } from './performance/PerformanceHub';
import { MobilityRoot } from './mobility/MobilityHub';
import { ActivitiesHub } from './activity/ActivitiesHub';
import { NutritionHub } from './nutrition/NutritionHub';
import { RecoveryRoot } from './recovery/RecoveryRoot';
import { recBus } from './recovery/useRecovery';
import { AiProactive, AiRoot, NotificationRouter } from './ai/PhysicsAi';
import { CoachTab } from './ai/CoachTab';

type Tab = 'home' | 'training' | 'coach' | 'food' | 'perf' | 'acts' | 'progress' | 'profile';

export function AppShell({ onSignOut, onSignIn }: { onSignOut?: () => void; onSignIn?: () => void }) {
  const { ready, state, t, today, plannedToday, activeSession, startSession, syncError, retrySync, loadError } = useApp();
  const [pendingStart, setPendingStart] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [onboarding, setOnboarding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [workoutId, setWorkoutId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = useCallback((m: string) => { setToastMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToastMsg(null), 2600); }, []);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);
  // After the pre-workout check-in: start right away when the plan stays the same, otherwise show the proposal first.
  useEffect(() => {
    if (!pendingStart) return;
    setPendingStart(false);
    const ov = plannedToday ? state.recovery.overrides[plannedToday.id] : undefined;
    if (!ov || ov.kind === 'as_planned' || ov.status !== 'proposed') { if (today) setWorkoutId(startSession(today).id); }
    else { setTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); toast(t('rc.prop.title')); }
  }, [pendingStart]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <Splash />;
  // Never show the welcome/onboarding screen when loading failed — the user's data still exists.
  if (loadError) return (
    <div className="min-h-dvh grid place-items-center px-8 text-center">
      <div className="max-w-[360px]">
        <SharkLogo size={90} className="mx-auto mb-6" />
        <h1 className="font-display uppercase font-bold text-3xl">{t('load.failed')}</h1>
        <p className="text-white/70 text-[14px] mt-3">{t('load.failed_sub')}</p>
        <p className="text-mute text-[11px] mt-3 break-words">{loadError}</p>
        <Button size="lg" className="w-full mt-6" onClick={() => location.reload()}>{t('load.retry')}</Button>
        {onSignOut && <Button variant="ghost" className="w-full mt-2" onClick={onSignOut}>{t('pr.signout')}</Button>}
      </div>
    </div>
  );
  if (!state.profile || !state.program) {
    if (onboarding) return <Onboarding onDone={() => { setOnboarding(false); setTab('home'); }} onCancel={() => setOnboarding(false)} />;
    return <Welcome onStart={() => setOnboarding(true)} onSignIn={onSignIn} />;
  }
  if (editing) return <Onboarding initial={state.profile} onDone={() => { setEditing(false); toast('✓'); }} onCancel={() => setEditing(false)} />;

  const start = (day?: WorkoutDay | null, skipCheck = false) => {
    if (activeSession) { setWorkoutId(activeSession.id); return; }
    const isToday = !!day && !!plannedToday && day.id === plannedToday.id;
    const d = isToday ? today : day ?? today; if (!d) return;
    const todayIso = (() => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
    if (!skipCheck && (!day || isToday) && state.recovery.prefs.dailyCheckin && !state.recovery.checkins.some(c => c.date === todayIso)) {
      recBus.open({ kind: 'checkin', then: () => setPendingStart(true) }); return;
    }
    if (!d.exercises.length) return;
    setWorkoutId(startSession(d).id);
  };

  const NAV: { id: Tab; icon: any; label: string }[] = [
    { id: 'home', icon: Home, label: t('nav.home') }, { id: 'training', icon: Dumbbell, label: t('nav.training') },
    { id: 'coach', icon: Bot, label: t('nav.coach_short') }, { id: 'food', icon: Utensils, label: t('nav.food') }, { id: 'perf', icon: Zap, label: t('nav.perf') }, { id: 'acts', icon: Activity, label: t('nav.acts') },
    { id: 'progress', icon: TrendingUp, label: t('nav.progress') }, { id: 'profile', icon: User, label: t('nav.profile') },
  ];

  return (
    <div className="min-h-dvh">
      <main className="max-w-[520px] mx-auto px-5 pt-[max(env(safe-area-inset-top),16px)] pb-32">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === 'home' && <>
              <Dashboard onStart={() => start()} goTraining={() => setTab('training')} toast={toast} openPerf={() => setTab('perf')} openActs={() => setTab('acts')} />
              <div className="mt-10"><Progress toast={toast} /></div>
            </>}
            {tab === 'training' && <Training onStartDay={d => start(d)} openPerf={() => setTab('perf')} />}
            {tab === 'coach' && <CoachTab />}
            {tab === 'food' && <NutritionHub toast={toast} />}
            {tab === 'perf' && <PerformanceHub open inline onClose={() => setTab('home')} onStartDay={d => start(d)} goCoach={() => setTab('coach')} goTraining={() => setTab('training')} toast={toast} />}
            {tab === 'acts' && <ActivitiesHub open inline onClose={() => setTab('home')} toast={toast} goCoach={() => setTab('coach')} />}
            {tab === 'progress' && <Progress toast={toast} openActs={() => setTab('acts')} />}
            {tab === 'profile' && <ProfileScreen onEdit={() => setEditing(true)} onSignOut={onSignOut} toast={toast} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 bg-gradient-to-t from-ink via-ink/95 to-transparent" aria-label="Main">
        <div className="max-w-[520px] mx-auto px-2">
          <div className="flex items-center justify-between rounded-full bg-[#141414]/90 backdrop-blur-xl border border-line px-1 h-[64px]">
            {NAV.map(n => {
              const on = tab === n.id; const I = n.icon;
              return (
                <button key={n.id} onClick={() => setTab(n.id)} aria-current={on ? 'page' : undefined} className="relative flex-1 min-w-0 h-12 flex flex-col items-center justify-center gap-0.5">
                  {on && <motion.span layoutId="nav-pill" className="absolute inset-x-0.5 inset-y-0 rounded-full bg-white/[0.07]" transition={{ type: 'spring', damping: 30, stiffness: 400 }} />}
                  <I size={18} className={cx('relative transition', on ? 'text-lime' : 'text-white/55')} strokeWidth={on ? 2.4 : 2} />
                  <span className={cx('relative text-[8.5px] font-semibold tracking-[-0.02em] whitespace-nowrap', on ? 'text-white' : 'text-white/45')}>{n.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {workoutId && <WorkoutMode sessionId={workoutId} onClose={() => setWorkoutId(null)} />}
      {syncError && (
        <button onClick={retrySync} className="fixed top-[max(env(safe-area-inset-top),8px)] left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] px-4 py-2 rounded-full bg-[#3a1515] border border-[#6b2222] text-[#ffb0b0] text-[12.5px] font-semibold shadow-2xl">
          {t('sync.failed')} · <span className="underline">{t('sync.retry')}</span>
        </button>
      )}
      <RecoveryRoot onStart={() => start(null, true)} />
      <MobilityRoot toast={toast} />
      <AiRoot />
      <AiProactive />
      <NotificationRouter />
      <Toast msg={toastMsg} />
    </div>
  );
}

function Splash() {
  return <div className="min-h-dvh grid place-items-center"><div className="flex flex-col items-center gap-3 animate-pulse"><SharkLogo size={96} /><div className="font-display text-3xl font-bold tracking-tight">PHYSICS<span className="text-lime">BF</span></div></div></div>;
}

function Welcome({ onStart, onSignIn }: { onStart: () => void; onSignIn?: () => void }) {
  const { t, repoKind } = useApp();
  const [importOpen, setImportOpen] = useState(false);
  return (
    <div className="min-h-dvh relative overflow-hidden flex flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(90%_60%_at_80%_10%,rgba(142,209,252,0.18),transparent_60%),radial-gradient(70%_50%_at_0%_100%,rgba(142,209,252,0.06),transparent_60%)]" />
      <svg className="absolute right-[-60px] top-24 w-[340px] opacity-[0.12]" viewBox="0 0 200 200" aria-hidden><circle cx="100" cy="100" r="98" fill="none" stroke="#8ED1FC" strokeWidth="1" /><circle cx="100" cy="100" r="70" fill="none" stroke="#8ED1FC" strokeWidth="1" /><circle cx="100" cy="100" r="42" fill="none" stroke="#8ED1FC" strokeWidth="1" /></svg>
      <div className="relative max-w-[520px] w-full mx-auto px-6 pt-[max(env(safe-area-inset-top),24px)] flex-1 flex flex-col">
        <div className="flex items-center gap-2.5"><SharkLogo size={40} /><span className="font-display text-2xl font-bold tracking-tight">PHYSICS<span className="text-lime">BF</span></span></div>
        <div className="flex-1 flex flex-col justify-end pb-10">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-6"><SharkLogo size={150} /></motion.div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="font-display uppercase font-bold text-[64px] leading-[0.86] tracking-[-0.01em] whitespace-pre-line">{t('welcome.title')}</motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="text-white/70 text-[16px] mt-5 max-w-[360px] leading-relaxed">{t('welcome.sub')}</motion.p>
          <div className="mt-10 space-y-3">
            <Button size="lg" className="w-full" onClick={onStart}>{t('welcome.start')}</Button>
            {onSignIn && <Button size="lg" variant="ghost" className="w-full" onClick={onSignIn}>{t('welcome.signin')}</Button>}
          </div>
          <button onClick={() => setImportOpen(true)} className="block mx-auto mt-4 text-[13px] text-white/60 underline underline-offset-4">{t('pr.import')}</button>
          {repoKind === 'local' && <p className="text-[11px] text-mute text-center mt-5">{t('auth.local_hint')}</p>}
          <ImportDataSheet open={importOpen} onClose={() => setImportOpen(false)} />
        </div>
      </div>
    </div>
  );
}
