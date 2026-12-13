'use client';
// Chooses the persistence mode: Supabase (auth + Postgres + RLS) when configured, otherwise local development mode.
import { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AppProvider } from '@/lib/store/app-store';
import { LocalRepository } from '@/lib/store/local-repo';
import { SupabaseRepository } from '@/lib/store/supabase-repo';
import { supabaseConfigured } from '@/lib/supabase/config';
import { supabaseBrowser } from '@/lib/supabase/client';
import { AppShell } from './AppShell';
import { Login } from './auth/Login';
import { PwaRegister } from './PwaRegister';

export function ClientRoot() {
  useEffect(() => { (window as any).__FORMAI_API__ = true; }, []); // server routes are available in the Next.js app
  return <>{supabaseConfigured ? <WithSupabase /> : <WithLocal />}<PwaRegister /></>;
}

function WithLocal() {
  const repo = useMemo(() => new LocalRepository(), []);
  return <AppProvider repo={repo}><AppShell /></AppProvider>;
}

function WithSupabase() {
  const sb = supabaseBrowser();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const repo = useMemo(() => (user ? new SupabaseRepository(sb, user.id) : null), [sb, user]);
  if (user === undefined) return null;
  if (!user || !repo) return <Login />;
  return <AppProvider key={user.id} repo={repo} onSignOut={() => sb.auth.signOut()}><AppShell onSignOut={() => sb.auth.signOut()} /></AppProvider>;
}
