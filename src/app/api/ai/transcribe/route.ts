import { NextResponse } from 'next/server';
import { checkAndReserve, currentUser, logUsage } from '@/lib/ai/guard';
import { provider, transcribe } from '@/lib/ai/provider';
export const runtime = 'nodejs';
export const maxDuration = 30;
/** Voice → text, for browsers without built-in speech recognition (e.g. iOS PWA). Audio is not stored. */
export async function POST(req: Request) {
  const u = await currentUser(); if (u.sb && !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const fd = await req.formData().catch(() => null); const file = fd?.get('audio'); const rid = String(fd?.get('requestId') ?? ''); const lang = fd?.get('lang') === 'en' ? 'en' : 'nl';
  if (!(file instanceof Blob) || file.size > 4_000_000 || rid.length < 8) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const p = provider(req); if (!p) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (u.id) { const block = await checkAndReserve(u.id, rid, 'transcribe'); if (block) return NextResponse.json({ error: block }, { status: block === 'duplicate' ? 409 : 429 }); }
  try {
    const text = await transcribe(p, Buffer.from(await file.arrayBuffer()), file.type || 'audio/webm', lang);
    await logUsage(rid, { model: p.transcribeModel, provider: p.kind, input: Math.round(file.size / 1000), output: text.length, cost: (file.size / 16000 / 60) * 0.003, ok: true, userId: u.id, kind: 'transcribe' });
    return NextResponse.json({ text });
  } catch (e) { console.error('[ai/transcribe]', e); await logUsage(rid, { model: p.transcribeModel, provider: p.kind, input: 0, output: 0, cost: 0, ok: false, userId: u.id, kind: 'transcribe' }); return NextResponse.json({ error: 'failed' }, { status: 502 }); }
}
