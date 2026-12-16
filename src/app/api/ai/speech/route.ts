import { z } from 'zod';
import { checkAndReserve, currentUser, logUsage } from '@/lib/ai/guard';
import { provider, speech } from '@/lib/ai/provider';
export const runtime = 'nodejs';
export const maxDuration = 30;
/** Spoken coach replies (OpenAI TTS). */
export async function POST(req: Request) {
  const u = await currentUser(); if (u.sb && !u.id) return new Response('unauthorized', { status: 401 });
  const b = z.object({ text: z.string().trim().min(1).max(1200), requestId: z.string().min(8).max(80) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new Response('invalid', { status: 400 });
  const p = provider(req); if (!p) return new Response('unavailable', { status: 503 });
  if (u.id) { const block = await checkAndReserve(u.id, b.data.requestId, 'speech'); if (block) return new Response(block, { status: block === 'duplicate' ? 409 : 429 }); }
  try {
    const audio = await speech(p, b.data.text);
    await logUsage(b.data.requestId, { model: p.speechModel, provider: p.kind, input: b.data.text.length, output: 0, cost: b.data.text.length * 15e-6, ok: true, userId: u.id, kind: 'speech' });
    return new Response(audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  } catch (e) { console.error('[ai/speech]', e); await logUsage(b.data.requestId, { model: p.speechModel, provider: p.kind, input: 0, output: 0, cost: 0, ok: false, userId: u.id, kind: 'speech' }); return new Response('failed', { status: 502 }); }
}
