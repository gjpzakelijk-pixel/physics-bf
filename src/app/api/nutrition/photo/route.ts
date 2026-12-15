// Meal photo → estimated foods. Runs ONLY on the server; no credential ever reaches the browser.
// Provider, in order: ANTHROPIC_API_KEY (direct) → AI_GATEWAY_API_KEY → the deployment's own Vercel OIDC token via
// Vercel AI Gateway (no stored key needed on Vercel; usage is billed to the Vercel team's AI Gateway credits).
// Only the photo the user explicitly chose is sent — no profile, health data or history. The result is always shown
// as an estimate that the user checks and edits before anything is logged. Without a key: a clear 503 "no_key".
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseConfigured } from '@/lib/supabase/config';
import { supabaseServer } from '@/lib/supabase/server';

export const runtime = 'nodejs';
const Body = z.object({ image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/).max(6_000_000), locale: z.enum(['en', 'nl']) });
const Out = z.object({
  items: z.array(z.object({ name: z.string().max(80), grams: z.number().min(1).max(2000), kcal: z.number().min(0).max(4000), p: z.number().min(0).max(300), c: z.number().min(0).max(500), f: z.number().min(0).max(300), confidence: z.enum(['low', 'medium', 'high']) })).max(12),
  note: z.string().max(300).optional(),
});

export async function POST(req: Request) {
  if (supabaseConfigured) {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const provider = pickProvider(req);
  if (!provider) return NextResponse.json({ error: 'no_key' }, { status: 503 });
  let body: z.infer<typeof Body>;
  try { body = Body.parse(await req.json()); } catch { return NextResponse.json({ error: 'invalid_request' }, { status: 400 }); }
  const [, mediaType, data] = body.image.match(/^data:(image\/\w+);base64,(.+)$/)!;
  const nl = body.locale === 'nl';
  const system = `You estimate the foods and portion sizes visible in a meal photo for a nutrition log. Reply with JSON only: {"items":[{"name","grams","kcal","p","c","f","confidence":"low|medium|high"}],"note"}. Names in ${nl ? 'Dutch' : 'English'}. Use realistic portions, values for the portion (not per 100 g). If the photo shows no food, return {"items":[],"note":"..."}. Never claim certainty; hidden oil, sauces and fillings make estimates uncertain — mention that in "note" when relevant.`;
  try {
    const res = await fetch(provider.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...provider.auth },
      body: JSON.stringify({ model: provider.model, max_tokens: 900, system,
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mediaType, data } }, { type: 'text', text: 'Estimate this meal.' }] }] }),
    });
    if (res.status === 402) return NextResponse.json({ error: 'no_credit' }, { status: 503 });
    if (res.status === 401 || res.status === 403) { console.warn('[nutrition/photo] AI auth failed', provider.kind, res.status); return NextResponse.json({ error: 'no_key' }, { status: 503 }); }
    if (!res.ok) { console.warn('[nutrition/photo] AI error', provider.kind, res.status); return NextResponse.json({ error: 'ai_failed' }, { status: 502 }); }
    const j = await res.json();
    const text: string = (j.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return NextResponse.json({ ...Out.parse(JSON.parse(json)), estimated: true });
  } catch {
    return NextResponse.json({ error: 'ai_failed' }, { status: 502 });
  }
}

function pickProvider(req: Request): { kind: string; url: string; auth: Record<string, string>; model: string } | null {
  if (process.env.ANTHROPIC_API_KEY) return { kind: 'anthropic', url: 'https://api.anthropic.com/v1/messages', auth: { 'x-api-key': process.env.ANTHROPIC_API_KEY }, model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5' };
  const token = process.env.AI_GATEWAY_API_KEY ?? req.headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN;
  if (!token) return null;
  return { kind: 'gateway', url: 'https://ai-gateway.vercel.sh/v1/messages', auth: { authorization: `Bearer ${token}` }, model: process.env.AI_GATEWAY_MODEL ?? 'anthropic/claude-sonnet-5.5' };
}

/** Status only (no AI call, no credential values): lets the app and the admin see whether photo recognition is configured. */
export async function GET(req: Request) {
  const p = pickProvider(req);
  return NextResponse.json({ ready: !!p, via: p?.kind ?? null });
}
