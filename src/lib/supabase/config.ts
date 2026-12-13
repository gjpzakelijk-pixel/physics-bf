// Values are trimmed defensively: a stray space, newline or trailing slash in the Vercel settings breaks requests.
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^["']|["']$/g, '');
export const SUPABASE_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
/** When false the app runs in local development mode (browser storage, no auth). */
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
