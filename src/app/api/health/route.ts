// Diagnostics for setup problems. Never returns secret values — only whether they look valid.
import { NextResponse } from 'next/server';
import { ANON_KEY_WAS_DIRTY, SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

const nonAscii = (s: string) => /[^\x21-\x7e]/.test(s);

export async function GET() {
  let urlValid = false, urlHost = '';
  try { const u = new URL(SUPABASE_URL); urlValid = u.protocol === 'https:' && u.hostname.endsWith('.supabase.co'); urlHost = u.hostname; } catch { /* invalid */ }
  let authStatus: number | string = 'not tested';
  if (urlValid && SUPABASE_ANON_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY }, signal: AbortSignal.timeout(8000), cache: 'no-store' });
      authStatus = r.status;
    } catch (e) { authStatus = `error: ${(e as Error).message}`; }
  }
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  return NextResponse.json({
    ok: true,
    supabase: {
      configured: supabaseConfigured,
      urlValid, urlHost,
      anonKeyStart: SUPABASE_ANON_KEY.slice(0, 18), anonKeyLength: SUPABASE_ANON_KEY.length,
      anonKeyHadBadCharacters: ANON_KEY_WAS_DIRTY, anonKeyLooksTruncated: ANON_KEY_WAS_DIRTY || SUPABASE_ANON_KEY.length < 40,
      authCheckStatus: authStatus,               // 200 = URL + key accepted by Supabase
      secretKeySet: secret.length > 0, secretKeyLooksValid: /^(sb_secret_|eyJ)/.test(secret) && !nonAscii(secret),
    },
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
    payments: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true',
  });
}
