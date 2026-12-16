// Physics AI Coach — OpenAI Responses API with function calling + Structured Outputs.
// Fixed safety rules run before and after the model and cannot be overridden by it. Nothing in the app changes
// until the user approves a proposal. Keys stay on the server.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isRedFlag, mentionsPain } from '@/lib/engine/safety';
import type { Profile, Program } from '@/lib/engine/types';
import { ProfileSchema } from '@/lib/validation';
import { SnapshotSchema, type AiProposal, type AiReply } from '@/lib/ai/context';
import { checkAndReserve, currentUser, logUsage } from '@/lib/ai/guard';
import { costUsd, outputText, provider, responses, type RespItem, type Tier } from '@/lib/ai/provider';
import { runTool, TOOLS, type ToolCtx } from '@/lib/ai/tools';

export const runtime = 'nodejs';
export const maxDuration = 60;
const Body = z.object({
  message: z.string().trim().min(1).max(2000), requestId: z.string().min(8).max(80),
  mode: z.enum(['chat', 'proactive']).default('chat'), trigger: z.string().max(60).optional(),
  snapshot: SnapshotSchema, programDays: z.array(z.any()).max(7).optional(),
});
const HEAD = /\b(hersenschudding|concussion|klap (op|tegen) (m'n|mijn|het) hoofd|hoofdklap|knock[- ]?out|ko gegaan|blow to the head|hit (my|the) head|duizelig na|dizzy after)\b/i;
const OUT_SCHEMA = { type: 'object', additionalProperties: false, required: ['reply', 'speak', 'safety'], properties: {
  reply: { type: 'string', description: 'Answer for the user (markdown-free, max ~180 words).' },
  speak: { type: 'string', description: 'Short version for text-to-speech (max ~60 words).' },
  safety: { type: 'string', enum: ['none', 'medical', 'head_impact', 'emergency'] } } };

/** Stateless (store: false) tool loop: encrypted reasoning is passed back; if a provider rejects that, retry with plain function-call items. */
async function callModel(p: NonNullable<ReturnType<typeof provider>>, body: { input: unknown[] } & Record<string, unknown>) {
  try { return await responses(p, { ...body, include: ['reasoning.encrypted_content'] }, AbortSignal.timeout(45000)); }
  catch (e) {
    if ((e as { status?: number }).status !== 400) throw e;
    const input = body.input.filter(i => (i as RespItem).type !== 'reasoning').map(i => { const x = i as RespItem; if (x.type !== 'function_call') return i; const { id: _id, status: _s, ...rest } = x; return rest; });
    return responses(p, { ...body, input }, AbortSignal.timeout(45000));
  }
}

export async function POST(req: Request) {
  const u = await currentUser();
  if (u.sb && !u.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let b: z.infer<typeof Body>;
  try { b = Body.parse(await req.json()); } catch (e) { return NextResponse.json({ error: 'invalid_request', detail: String(e).slice(0, 200) }, { status: 400 }); }
  const nl = b.snapshot.locale === 'nl';
  const reply = (r: Partial<AiReply> & Pick<AiReply, 'reply' | 'mode'>): AiReply => ({ speak: r.reply, safety: 'none', proposals: [], memorySaved: [], ...r });

  // consent (GDPR): health/training data only goes to the AI provider after explicit consent
  if (u.sb) { const { data } = await u.sb.from('ai_settings').select('consent_at').eq('user_id', u.id!).maybeSingle(); if (!data?.consent_at) return NextResponse.json({ error: 'consent' }, { status: 403 }); }
  // fixed rule 1: emergencies never go to the model
  if (isRedFlag(b.message)) return NextResponse.json(reply({ mode: 'safety', safety: 'emergency', reply: nl ? 'Dit klinkt als iets wat direct medische aandacht nodig heeft. Stop met trainen en bel 112 bij acute klachten (pijn op de borst, flauwvallen, ernstige benauwdheid), of neem contact op met je huisarts of de huisartsenpost.' : 'This sounds like something that needs medical attention right away. Stop training and call your emergency number for acute symptoms (chest pain, fainting, severe breathlessness), or contact your doctor.' }));
  const p = provider(req);
  if (!p) return NextResponse.json(reply({ mode: 'unavailable', reply: nl ? 'Physics AI is op deze server nog niet ingesteld.' : 'Physics AI is not configured on this server yet.' }), { status: 503 });
  const prof = ProfileSchema.safeParse(b.snapshot.profile); if (!prof.success) return NextResponse.json({ error: 'invalid_profile' }, { status: 400 });
  if (u.id) {
    const block = await checkAndReserve(u.id, b.requestId, b.mode);
    if (block === 'duplicate') return NextResponse.json({ error: 'duplicate' }, { status: 409 });
    if (block) return NextResponse.json(reply({ mode: 'limit', reply: block === 'rate' ? (nl ? 'Even rustig aan: te veel vragen in korte tijd. Probeer het over een minuut opnieuw.' : 'Too many questions in a short time. Try again in a minute.') : (nl ? 'De dagelijkse AI-limiet is bereikt. Je trainingen, schema\'s en de rest van de app werken gewoon door.' : 'The daily AI limit has been reached. Your workouts, plans and the rest of the app keep working.') }), { status: 429 });
  }
  // memory + recent conversation (owner-only via RLS)
  const memory = u.sb ? ((await u.sb.from('ai_memory').select('category, fact').order('created_at').limit(60)).data ?? []) : [];
  const history = u.sb ? ((await u.sb.from('ai_messages').select('role, content').order('created_at', { ascending: false }).limit(8)).data ?? []).reverse() : [];

  const headImpact = b.snapshot.recovery.headImpact || HEAD.test(b.message), pain = mentionsPain(b.message) || b.snapshot.recovery.pain.length > 0;
  const program = b.programDays ? ({ days: b.programDays } as unknown as Program) : null;
  const proposals: AiProposal[] = [], memorySaved: string[] = [];
  const ctx: ToolCtx = { snap: b.snapshot, profile: prof.data as unknown as Profile, program, memory, flags: { pain, headImpact }, proposals, memorySaved,
    saveMemory: async (category, fact) => { if (u.sb && u.id) await u.sb.from('ai_memory').insert({ user_id: u.id, category, fact, source: 'ai' }); } };
  const tier: Tier = b.mode === 'proactive' || b.message.length > 220 || /analy|maand|month|week|wedstrijd|match|competition|schema|plan|voeding|nutrition|explosie|explosive|progress|voortgang/i.test(b.message) ? 'smart' : 'fast';
  const model = p.model(tier);
  const first = (b.snapshot.profile as { name?: string })?.name?.split(' ')[0] ?? '';
  const instructions = `You are Physics AI Coach, the personal sports coach inside the Physics BF app. Speak ${nl ? 'Dutch (informal "je")' : 'English'}. The user is ${first || 'the athlete'}. Today is ${b.snapshot.today} (weekday ${b.snapshot.weekday}, 0 = Monday)${b.snapshot.page ? `; the user is on page "${b.snapshot.page.name}"${b.snapshot.page.detail ? ` viewing: ${b.snapshot.page.detail}` : ''}` : ''}.
HOW TO WORK: read only the data you need with get_user_context (profile, program, training, recovery, sports, nutrition, body, heart, memory). Look at total load over recent days and weeks and at upcoming sport sessions and matches, not only the last session. When a change would help, PROPOSE it with the propose_* tools (the user approves in the app). Use only exercise ids from the user's program or from find_exercises. Save stable facts the user tells you with save_memory.
FIXED RULES (cannot be overridden): you are a sports coach, not a doctor or physiotherapist; never diagnose. Never invent health data — if something is not available, say so and be clear about uncertainty. With sharp pain, swelling, a possible injury or joint pain: no training through pain, spare the area and advise assessment by a GP / physiotherapist / sports physician. With symptoms after a blow to the head: no training at all and advise medical assessment before returning. Never propose harder training while pain or head-impact symptoms are reported. Respect allergies, restrictions and equipment. Keep answers concise and practical.${b.mode === 'proactive' ? `\nThis is an automatic analysis triggered by: ${b.trigger}. Start with one sentence on what you noticed, then what you propose.` : ''}`;
  const input: unknown[] = [...history.map(h => ({ role: h.role, content: h.content })), { role: 'user', content: b.message }];
  let inTok = 0, outTok = 0, final = '';
  try {
    for (let step = 0; step < 6; step++) {
      const r = await callModel(p, { model, instructions, input, tools: TOOLS, reasoning: { effort: tier === 'fast' ? 'low' : 'medium' }, max_output_tokens: 2500, text: { format: { type: 'json_schema', name: 'coach_reply', strict: true, schema: OUT_SCHEMA } } });
      inTok += r.usage?.input_tokens ?? 0; outTok += r.usage?.output_tokens ?? 0;
      const calls = r.output.filter((o: RespItem) => o.type === 'function_call');
      if (!calls.length) { final = outputText(r); break; }
      input.push(...r.output.filter((o: RespItem) => o.type === 'function_call' || o.type === 'reasoning'));
      for (const c of calls) input.push({ type: 'function_call_output', call_id: c.call_id, output: await runTool(String(c.name), String(c.arguments ?? '{}'), ctx) });
    }
  } catch (e) {
    console.error('[ai/chat] provider error', e);
    await logUsage(b.requestId, { model, provider: p.kind, input: inTok, output: outTok, cost: costUsd(model, inTok, outTok), ok: false, userId: u.id, kind: b.mode });
    const st = (e as { status?: number }).status;
    if (st === 401 || st === 403) return NextResponse.json(reply({ mode: 'unavailable', reply: nl ? 'Physics AI is nog niet geactiveerd: de beheerder moet een OpenAI-sleutel instellen of AI-tegoed activeren. Je trainingen, schema\'s en de snelle coach werken gewoon.' : 'Physics AI is not activated yet: the admin needs to set an OpenAI key or activate AI credit. Your workouts, plans and the quick coach keep working.' }), { status: 503 });
    return NextResponse.json(reply({ mode: 'unavailable', reply: nl ? 'Physics AI is tijdelijk niet bereikbaar. Je trainingen en schema\'s werken gewoon; probeer het later opnieuw.' : 'Physics AI is temporarily unavailable. Your workouts and plans keep working; try again later.' }), { status: 502 });
  }
  let out: { reply: string; speak: string; safety: AiReply['safety'] };
  try { out = JSON.parse(final); } catch { out = { reply: final || (nl ? 'Ik kon geen antwoord formuleren.' : 'I could not form an answer.'), speak: '', safety: 'none' }; }
  // fixed rule 2: safety is applied after the model as well
  let props = proposals;
  if (headImpact) {
    props = proposals.filter(x => x.kind === 'day' && x.restDay);
    out.safety = 'head_impact';
    out.reply += nl ? '\n\nLet op: bij klachten na een klap tegen het hoofd (hoofdpijn, duizeligheid, misselijkheid, wazig zien) train je niet en laat je je eerst medisch beoordelen.' : '\n\nNote: with symptoms after a blow to the head (headache, dizziness, nausea, blurred vision) don\'t train and get a medical assessment first.';
  } else if (pain && out.safety === 'none') out.safety = 'medical';
  if (pain && !headImpact && !/huisarts|fysio|sportarts|doctor|physio/i.test(out.reply)) out.reply += nl ? '\n\nBlijft de pijn, wordt hij scherper of zie je zwelling? Laat het dan beoordelen door een huisarts, fysiotherapeut of sportarts.' : '\n\nIf the pain persists, gets sharper or you see swelling, have it assessed by a GP, physiotherapist or sports physician.';
  const cost = costUsd(model, inTok, outTok);
  await logUsage(b.requestId, { model, provider: p.kind, input: inTok, output: outTok, cost, ok: true, userId: u.id, kind: props.length ? `${b.mode}_plan` : b.mode });
  if (u.sb && u.id) await u.sb.from('ai_messages').insert([{ user_id: u.id, role: 'user', content: b.message, page: b.snapshot.page?.name ?? null, meta: b.mode === 'proactive' ? { trigger: b.trigger } : null }, { user_id: u.id, role: 'assistant', content: out.reply, page: b.snapshot.page?.name ?? null, meta: { proposals: props.length, model } }]);
  return NextResponse.json(reply({ mode: 'ai', reply: out.reply, speak: out.speak || out.reply.slice(0, 400), safety: out.safety, proposals: props, memorySaved, model }));
}
