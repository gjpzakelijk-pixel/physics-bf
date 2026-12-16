import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUser } from '@/lib/ai/guard';
export const runtime = 'nodejs';
const Body = z.object({ consent: z.boolean().optional(), voiceReply: z.boolean().optional(), proactive: z.boolean().optional() });
/** Consent and AI preferences. Withdrawing consent also deletes AI memory and conversation history (GDPR). */
export async function POST(req: Request) {
  const u = await currentUser(); if (!u.sb || !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => ({}))); if (!b.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const row: Record<string, unknown> = { user_id: u.id, updated_at: new Date().toISOString() };
  if (b.data.consent !== undefined) row.consent_at = b.data.consent ? new Date().toISOString() : null;
  if (b.data.voiceReply !== undefined) row.voice_reply = b.data.voiceReply;
  if (b.data.proactive !== undefined) row.proactive = b.data.proactive;
  const { error } = await u.sb.from('ai_settings').upsert(row); if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (b.data.consent === false) { await u.sb.from('ai_memory').delete().eq('user_id', u.id); await u.sb.from('ai_messages').delete().eq('user_id', u.id); }
  return NextResponse.json({ ok: true });
}
