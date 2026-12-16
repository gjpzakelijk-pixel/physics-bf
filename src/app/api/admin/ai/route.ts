import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUser, getLimits, isAdmin } from '@/lib/ai/guard';
import { supabaseAdmin } from '@/lib/supabase/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** AI cost dashboard for admins (ADMIN_EMAILS). Only usage counters — no health data, messages or memory of users. */
export async function GET() {
  const u = await currentUser(); if (!isAdmin(u.email)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const since = new Date(); since.setUTCDate(since.getUTCDate() - 31); since.setUTCHours(0, 0, 0, 0);
  const { data } = await supabaseAdmin().from('ai_usage').select('user_id, at, kind, model, input_tokens, output_tokens, cost_usd, ok').gte('at', since.toISOString()).order('at').limit(50000);
  const rows = data ?? [], today = new Date().toISOString().slice(0, 10), month = today.slice(0, 7);
  const byDay: Record<string, { requests: number; tokens: number; usd: number }> = {}, byUser: Record<string, { requests: number; tokens: number; usd: number; today: number }> = {}, byKind: Record<string, { n: number; usd: number }> = {}, byModel: Record<string, { n: number; usd: number }> = {};
  let monthUsd = 0, todayUsd = 0, errors = 0;
  for (const r of rows) {
    const d = r.at.slice(0, 10), c = Number(r.cost_usd), tok = r.input_tokens + r.output_tokens;
    (byDay[d] ??= { requests: 0, tokens: 0, usd: 0 }); byDay[d].requests++; byDay[d].tokens += tok; byDay[d].usd += c;
    const k = r.user_id ? `u-${r.user_id.slice(0, 8)}` : 'anoniem'; (byUser[k] ??= { requests: 0, tokens: 0, usd: 0, today: 0 }); byUser[k].requests++; byUser[k].tokens += tok; byUser[k].usd += c; if (d === today) byUser[k].today += c;
    const kind = r.kind.replace(/_plan$/, '') + (r.kind.endsWith('_plan') ? ' (plan)' : ''); (byKind[kind] ??= { n: 0, usd: 0 }); byKind[kind].n++; byKind[kind].usd += c;
    (byModel[r.model] ??= { n: 0, usd: 0 }); byModel[r.model].n++; byModel[r.model].usd += c;
    if (d.startsWith(month)) monthUsd += c; if (d === today) todayUsd += c; if (!r.ok) errors++;
  }
  const analyses = rows.filter(r => r.kind.startsWith('proactive')), plans = rows.filter(r => r.kind.endsWith('_plan'));
  const avg = (xs: typeof rows) => (xs.length ? xs.reduce((a, r) => a + Number(r.cost_usd), 0) / xs.length : null);
  return NextResponse.json({ limits: await getLimits(), todayUsd, monthUsd, requests: rows.length, errors, users: Object.keys(byUser).length,
    avgPerAnalysis: avg(analyses), avgPerPlan: avg(plans), byDay, byUser, byKind, byModel });
}
export async function POST(req: Request) {
  const u = await currentUser(); if (!isAdmin(u.email)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const b = z.object({ user_daily_requests: z.number().int().min(0).max(1000), user_daily_usd: z.number().min(0).max(50), total_daily_usd: z.number().min(0).max(1000), total_monthly_usd: z.number().min(0).max(10000) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const { error } = await supabaseAdmin().from('ai_limits').upsert({ id: 1, ...b.data, updated_at: new Date().toISOString() });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
