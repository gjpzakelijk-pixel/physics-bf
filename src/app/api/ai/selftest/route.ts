// Operator self-test (CRON_SECRET): one real Responses API round trip with function calling and structured output,
// using a synthetic question and NO user data. Proves the OpenAI connection, tools and JSON schema work in production.
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { costUsd, outputText, provider, responses, type RespItem } from '@/lib/ai/provider';
export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
const ok = (got: string | null) => { const w = process.env.CRON_SECRET ?? ''; if (!w || !got) return false; const a = Buffer.from(got), b = Buffer.from(w); return a.length === b.length && timingSafeEqual(a, b); };
export async function GET(req: Request) {
  if (!ok(req.headers.get('x-cron-secret') ?? new URL(req.url).searchParams.get('secret'))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (new URL(req.url).searchParams.get('photo')) {
    // 1×1 px image through the real meal-photo route logic is not possible without a session, so call the vision endpoint directly
    const key = process.env.OPENAI_API_KEY; if (!key) return NextResponse.json({ ok: false, error: 'no OPENAI_API_KEY' });
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAZ0lEQVR4Xu3RAQkAIAADQTWI/UMZRkxxCH8JNn6evcfP1s/jnw5oFdAqoFVAq4BWAa0CWgW0CmgV0CqgVUCrgFYBrQJaBbQKaBXQKqBVQKuAVgGtAloFtApoFdAqoFVAq4BWAa0C2gUInQGYWlmBJQAAAABJRU5ErkJggg==';
    const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model: process.env.AI_MODEL_VISION ?? 'gpt-5.4-mini', store: false, max_output_tokens: 300, input: [{ role: 'user', content: [{ type: 'input_image', image_url: png }, { type: 'input_text', text: 'What color is this image? One word.' }] }] }) });
    const j = await r.json(); return NextResponse.json({ ok: r.ok, status: r.status, text: (j.output_text ?? JSON.stringify(j).slice(0, 300)) });
  }
  const p = provider(req); if (!p) return NextResponse.json({ ok: false, error: 'no provider' });
  const tier = new URL(req.url).searchParams.get('tier') === 'smart' ? 'smart' : 'fast', model = p.model(tier);
  const tools = [{ type: 'function', name: 'get_minutes', strict: true, description: 'Planned workout minutes for a weekday (0=Monday).', parameters: { type: 'object', properties: { weekday: { type: 'integer' } }, required: ['weekday'], additionalProperties: false } }];
  const fmt = { format: { type: 'json_schema', name: 'reply', strict: true, schema: { type: 'object', additionalProperties: false, required: ['reply', 'minutes'], properties: { reply: { type: 'string' }, minutes: { type: 'integer' } } } } };
  const input: unknown[] = [{ role: 'user', content: 'How many minutes is my Wednesday workout? Use the tool.' }];
  const t0 = Date.now(); let inT = 0, outT = 0, calls = 0;
  try {
    for (let i = 0; i < 3; i++) {
      let r;
      try { r = await responses(p, { model, input, tools, text: fmt, include: ['reasoning.encrypted_content'], max_output_tokens: 800 }); }
      catch (e) { if ((e as { status?: number }).status !== 400 || i === 0) throw e; r = await responses(p, { model, input: input.filter(x => (x as RespItem).type !== 'reasoning').map(x => { const y = x as RespItem; if (y.type !== 'function_call') return x; const { id: _a, status: _b, ...rest } = y; return rest; }), tools, text: fmt, max_output_tokens: 800 }); }
      inT += r.usage?.input_tokens ?? 0; outT += r.usage?.output_tokens ?? 0;
      const fc = r.output.filter(o => o.type === 'function_call');
      if (!fc.length) return NextResponse.json({ ok: true, via: p.kind, model, toolCalls: calls, structured: JSON.parse(outputText(r)), ms: Date.now() - t0, tokens: inT + outT, usd: costUsd(model, inT, outT) });
      calls += fc.length; input.push(...r.output.filter(o => o.type === 'function_call' || o.type === 'reasoning'));
      for (const c of fc) input.push({ type: 'function_call_output', call_id: c.call_id, output: JSON.stringify({ minutes: 52 }) });
    }
    return NextResponse.json({ ok: false, error: 'no final answer', calls });
  } catch (e) { return NextResponse.json({ ok: false, via: p.kind, model, error: String(e).slice(0, 500) }); }
}
