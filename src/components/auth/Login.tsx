'use client';
// Email + password sign-in / sign-up. No emails are sent (Supabase "Confirm email" is off), so it works
// for every family member and inside the installed iPhone app.
import { useState } from 'react';
import { z } from 'zod';
import { makeT } from '@/lib/i18n';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Button, Field, H1, Segmented, inputCls } from '@/ui/primitives';
import { SharkLogo } from '@/ui/SharkLogo';

export function Login() {
  const t = makeT(typeof navigator !== 'undefined' && navigator.language.startsWith('nl') ? 'nl' : 'en');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const sb = supabaseBrowser();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setInfo('');
    const mail = email.trim().toLowerCase();
    if (!z.string().email().safeParse(mail).success) { setErr(t('auth.bad_email')); return; }
    if (password.length < 8) { setErr(t('auth.pw_short')); return; }
    if (mode === 'signup' && password !== password2) { setErr(t('auth.pw_mismatch')); return; }
    setBusy(true);
    try {
    if (mode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email: mail, password });
      if (error) setErr(/invalid login|credentials/i.test(error.message) ? t('auth.bad_login') : `${t('auth.network')} (${error.name}: ${error.message})`);
    } else {
      const { data, error } = await sb.auth.signUp({ email: mail, password });
      if (error) setErr(/already|registered|exists/i.test(error.message) ? t('auth.exists') : /signups? not allowed|disabled/i.test(error.message) ? t('auth.closed') : `${t('auth.network')} (${error.name}: ${error.message})`);
      else if (!data.session) setInfo(t('auth.confirm_needed'));
    }
    } catch (ex) {
      // Network / configuration problems: show the technical detail so it can be diagnosed.
      const e2 = ex as Error; setErr(`${t('auth.network')} (${e2.name}: ${e2.message})`);
    }
    setBusy(false); // on success the auth listener in ClientRoot opens the app
  };

  return (
    <div className="min-h-dvh flex flex-col justify-end max-w-[520px] mx-auto px-6 pb-12 pt-[max(env(safe-area-inset-top),16px)] bg-[radial-gradient(90%_60%_at_80%_10%,rgba(142,209,252,0.16),transparent_60%)]">
      <div className="absolute top-[max(env(safe-area-inset-top),24px)] flex items-center gap-2.5"><SharkLogo size={40} /><span className="font-display text-2xl font-bold">PHYSICS<span className="text-lime">BF</span></span></div>
      <SharkLogo size={120} className="mb-5" />
      <H1 className="text-[46px]">{t('welcome.title')}</H1>
      <p className="text-white/70 mt-3 mb-6">{t('welcome.sub')}</p>
      <Segmented value={mode} onChange={m => { setMode(m); setErr(''); setInfo(''); }} className="mb-5"
        options={[{ value: 'login', label: t('auth.tab_login') }, { value: 'signup', label: t('auth.tab_signup') }]} />
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.email')}><input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" className={inputCls} value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label={t('auth.password')}><input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className={inputCls} value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {mode === 'signup' && <Field label={t('auth.password2')}><input type="password" autoComplete="new-password" className={inputCls} value={password2} onChange={e => setPassword2(e.target.value)} /></Field>}
        {err && <p className="text-[13px] text-[#ff8a8a]">{err}</p>}
        {info && <p className="text-[13px] text-lime">{info}</p>}
        <Button size="lg" className="w-full" disabled={busy}>{mode === 'login' ? t('auth.do_login') : t('auth.do_signup')}</Button>
        {mode === 'login' && <p className="text-[12px] text-mute text-center">{t('auth.forgot')}</p>}
      </form>
    </div>
  );
}
