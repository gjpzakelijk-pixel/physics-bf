import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUser } from '@/lib/ai/guard';
import { supabaseAdmin } from '@/lib/supabase/server';
export const runtime = 'nodejs';
const Body = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }).partial().optional() });
export async function POST(req: Request) {
  const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!/^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)\//.test(b.data.endpoint)) return NextResponse.json({ error: 'endpoint' }, { status: 400 });
  // endpoint is unique across users: re-bind it to the current user (same device, other account)
  const { error } = await supabaseAdmin().from('push_subscriptions').upsert({ user_id: u.id, endpoint: b.data.endpoint, p256dh: b.data.keys?.p256dh ?? null, auth: b.data.keys?.auth ?? null, ua: req.headers.get('user-agent')?.slice(0, 200) ?? null, failures: 0 }, { onConflict: 'endpoint' });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const ep = new URL(req.url).searchParams.get('endpoint'); if (ep) await u.sb.from('push_subscriptions').delete().eq('endpoint', ep);
  return NextResponse.json({ ok: true });
}
