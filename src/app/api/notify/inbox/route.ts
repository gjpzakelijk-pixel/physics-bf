import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUser } from '@/lib/ai/guard';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** The user's own notifications (owner-only RLS). Used by the service worker after a push and by the in-app inbox. */
export async function GET(req: Request) {
  const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ items: [] }, { status: 401 });
  const unread = new URL(req.url).searchParams.get('unread') === '1';
  let q = u.sb.from('notifications').select('id, key, kind, title, body, url, data, created_at, read_at').order('created_at', { ascending: false }).limit(20);
  if (unread) q = q.is('read_at', null);
  const { data } = await q; return NextResponse.json({ items: data ?? [] });
}
const Post = z.union([z.object({ read: z.array(z.string().uuid()).max(50) }), z.object({ key: z.string().max(120), kind: z.string().max(40), title: z.string().max(120), body: z.string().max(600), url: z.string().max(200).optional(), data: z.record(z.string(), z.unknown()).optional() })]);
export async function POST(req: Request) {
  const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = Post.safeParse(await req.json().catch(() => null)); if (!b.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if ('read' in b.data) { await u.sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', b.data.read); return NextResponse.json({ ok: true }); }
  // in-app notification (e.g. a proactive AI analysis); unique (user_id, key) prevents duplicates
  const { error } = await u.sb.from('notifications').upsert({ user_id: u.id, ...b.data }, { onConflict: 'user_id,key', ignoreDuplicates: true });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
