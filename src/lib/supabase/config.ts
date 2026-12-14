// Values are trimmed defensively: a stray space, newline or trailing slash in the Vercel settings breaks requests.
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^["']|["']$/g, '');
export const SUPABASE_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, '');
// Keys are plain ASCII. Characters like '…' (from copying a shortened key) or invisible spaces would make
// every request fail with "non ISO-8859-1 code point", so they are stripped here.
export const SUPABASE_ANON_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY).replace(/[^\x21-\x7e]/g, '');
export const ANON_KEY_WAS_DIRTY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) !== SUPABASE_ANON_KEY;
/** When false the app runs in local development mode (browser storage, no auth). */
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
