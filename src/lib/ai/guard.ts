import 'server-only';
// Auth, consent, rate limits, budgets, dedupe and usage logging for every AI request.
import { supabaseConfigured } from '@/lib/supabase/config';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';

export async function currentUser() {
  if (!supabaseConfigured) return { id: null as string | null, email: null as string | null, sb: null };
  const sb = await supabaseServer(); const { data } = await sb.auth.getUser();
  return { id: data.user?.id ?? null, email: data.user?.email ?? null, sb };
}
export const isAdmin = (email: string | null) => !!email && (process.env.ADMIN_EMAILS ?? '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());

export interface Limits { user_daily_requests: number; user_daily_usd: number; total_daily_usd: number; total_monthly_usd: number }
export async function getLimits(): Promise<Limits> {
  const { data } = await supabaseAdmin().from('ai_limits').select('*').eq('id', 1).maybeSingle();
  return { user_daily_requests: data?.user_daily_requests ?? 60, user_daily_usd: Number(data?.user_daily_usd ?? 0.5), total_daily_usd: Number(data?.total_daily_usd ?? 5), total_monthly_usd: Number(data?.total_monthly_usd ?? 50) };
}
const startOfDay = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.toISOString(); };
const startOfMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); return d.toISOString(); };

/** Returns null when allowed, otherwise the reason. Also reserves the request id (dedupe of double taps / retries). */
export async function checkAndReserve(userId: string, requestId: string, kind: string): Promise<null | 'duplicate' | 'rate' | 'user_daily' | 'budget'> {
  const db = supabaseAdmin(), lim = await getLimits();
  const minuteAgo = new Date(Date.now() - 60000).toISOString();
  const [{ count: lastMin }, { data: todayRows }, { data: dayAll }, { data: monthAll }] = await Promise.all([
    db.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('at', minuteAgo),
    db.from('ai_usage').select('cost_usd').eq('user_id', userId).gte('at', startOfDay()),
    db.from('ai_usage').select('cost_usd').gte('at', startOfDay()),
    db.from('ai_usage').select('cost_usd').gte('at', startOfMonth()),
  ]);
  const sum = (xs: { cost_usd: number | string }[] | null) => (xs ?? []).reduce((a, x) => a + Number(x.cost_usd), 0);
  if ((lastMin ?? 0) >= 6) return 'rate';
  if ((todayRows?.length ?? 0) >= lim.user_daily_requests || sum(todayRows) >= lim.user_daily_usd) return 'user_daily';
  if (sum(dayAll) >= lim.total_daily_usd || sum(monthAll) >= lim.total_monthly_usd) return 'budget';
  const { error } = await db.from('ai_usage').insert({ user_id: userId, kind, model: 'pending', provider: 'pending', request_id: requestId, ok: false });
  if (error) return error.code === '23505' ? 'duplicate' : null;
  return null;
}
export async function logUsage(requestId: string, u: { model: string; provider: string; input: number; output: number; cost: number; ok: boolean; userId: string | null; kind: string }) {
  if (!supabaseConfigured) return;
  const db = supabaseAdmin();
  const { data } = await db.from('ai_usage').update({ model: u.model, provider: u.provider, input_tokens: u.input, output_tokens: u.output, cost_usd: u.cost, ok: u.ok }).eq('request_id', requestId).select('id');
  if (!data?.length) await db.from('ai_usage').insert({ user_id: u.userId, kind: u.kind, model: u.model, provider: u.provider, input_tokens: u.input, output_tokens: u.output, cost_usd: u.cost, ok: u.ok, request_id: requestId });
}
