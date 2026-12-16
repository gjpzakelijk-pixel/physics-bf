import { NextResponse } from 'next/server';
import { provider } from '@/lib/ai/provider';
import { currentUser, isAdmin } from '@/lib/ai/guard';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Whether Physics AI can run on this deployment (never returns the key). */
export async function GET(req: Request) {
  const p = provider(req), u = await currentUser();
  let consent = false, voiceReply = false, proactive = true;
  if (u.sb && u.id) { const { data } = await u.sb.from('ai_settings').select('*').eq('user_id', u.id).maybeSingle(); consent = !!data?.consent_at; voiceReply = !!data?.voice_reply; proactive = data?.proactive ?? true; }
  return NextResponse.json({ ready: !!p, via: p?.kind ?? null, fast: p?.model('fast') ?? null, smart: p?.model('smart') ?? null, signedIn: !!u.id, consent, voiceReply, proactive, admin: isAdmin(u.email) });
}
