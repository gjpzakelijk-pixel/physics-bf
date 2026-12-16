import 'server-only';
// OpenAI access for Physics AI Coach. Server only — no key ever reaches the browser.
// Order: OPENAI_API_KEY (api.openai.com) → AI_GATEWAY_API_KEY → this deployment's Vercel OIDC token (Vercel AI Gateway,
// which proxies the same OpenAI Responses API). Models are configurable: AI_MODEL_FAST / AI_MODEL_SMART.
export type Tier = 'fast' | 'smart';
export interface Provider { kind: 'openai' | 'gateway'; base: string; auth: string; model: (t: Tier) => string; speechModel: string; transcribeModel: string }

export function provider(req?: Request): Provider | null {
  const strip = (m: string) => m.replace(/^openai\//, '');
  const fast = process.env.AI_MODEL_FAST || 'gpt-5.4-mini', smart = process.env.AI_MODEL_SMART || 'gpt-5.4';
  if (process.env.OPENAI_API_KEY) return { kind: 'openai', base: 'https://api.openai.com/v1', auth: process.env.OPENAI_API_KEY, model: t => strip(t === 'fast' ? fast : smart), speechModel: process.env.AI_MODEL_SPEECH || 'gpt-4o-mini-tts', transcribeModel: process.env.AI_MODEL_TRANSCRIBE || 'gpt-4o-mini-transcribe' };
  const token = process.env.AI_GATEWAY_API_KEY ?? req?.headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN;
  if (!token) return null;
  const pre = (m: string) => (m.includes('/') ? m : `openai/${m}`);
  return { kind: 'gateway', base: 'https://ai-gateway.vercel.sh/v1', auth: token, model: t => pre(t === 'fast' ? fast : smart), speechModel: 'openai/tts-1', transcribeModel: 'openai/gpt-4o-mini-transcribe' };
}

export { costUsd } from './cost';

export interface RespItem { type: string; [k: string]: unknown }
export interface RespResult { id: string; output: RespItem[]; output_text?: string; usage?: { input_tokens: number; output_tokens: number } }
/** One call to the Responses API (function tools + structured output). */
export async function responses(p: Provider, body: Record<string, unknown>, signal?: AbortSignal): Promise<RespResult> {
  const res = await fetch(`${p.base}/responses`, { method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${p.auth}` }, body: JSON.stringify({ store: false, ...body }) });
  if (!res.ok) { const txt = await res.text().catch(() => ''); const e = new Error(`responses ${res.status}: ${txt.slice(0, 300)}`) as Error & { status: number }; e.status = res.status; throw e; }
  return res.json();
}
export const outputText = (r: RespResult) => r.output_text ?? r.output.filter(o => o.type === 'message').flatMap(o => (o.content as { type: string; text?: string }[] ?? []).filter(c => c.type === 'output_text').map(c => c.text ?? '')).join('');

/** Text → mp3 (spoken coach replies). */
export async function speech(p: Provider, text: string, voice = 'alloy'): Promise<ArrayBuffer> {
  if (p.kind === 'openai') {
    const r = await fetch(`${p.base}/audio/speech`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.auth}` }, body: JSON.stringify({ model: p.speechModel, voice, input: text, response_format: 'mp3' }) });
    if (!r.ok) throw new Error(`speech ${r.status}`); return r.arrayBuffer();
  }
  const r = await fetch('https://ai-gateway.vercel.sh/v4/ai/speech-model', { method: 'POST', headers: { authorization: `Bearer ${p.auth}`, 'ai-gateway-protocol-version': '0.0.1', 'ai-speech-model-specification-version': '4', 'ai-model-id': p.speechModel, 'content-type': 'application/json' }, body: JSON.stringify({ text, voice, outputFormat: 'mp3' }) });
  if (!r.ok) throw new Error(`speech ${r.status}`);
  const j = await r.json() as { audio: string }; const b = Buffer.from(j.audio, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
/** Audio → text (for browsers without built-in speech recognition). */
export async function transcribe(p: Provider, audio: Buffer, mediaType: string, lang: 'nl' | 'en'): Promise<string> {
  if (p.kind === 'openai') {
    const fd = new FormData(); fd.append('model', p.transcribeModel); fd.append('language', lang); fd.append('file', new Blob([new Uint8Array(audio)], { type: mediaType }), `voice.${mediaType.includes('mp4') ? 'mp4' : 'webm'}`);
    const r = await fetch(`${p.base}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${p.auth}` }, body: fd });
    if (!r.ok) throw new Error(`transcribe ${r.status}`); return ((await r.json()) as { text: string }).text;
  }
  const r = await fetch('https://ai-gateway.vercel.sh/v4/ai/transcription-model', { method: 'POST', headers: { authorization: `Bearer ${p.auth}`, 'ai-gateway-protocol-version': '0.0.1', 'ai-transcription-model-specification-version': '4', 'ai-model-id': p.transcribeModel, 'content-type': 'application/json' }, body: JSON.stringify({ audio: audio.toString('base64'), mediaType, providerOptions: { openai: { language: lang } } }) });
  if (!r.ok) throw new Error(`transcribe ${r.status}`); return ((await r.json()) as { text: string }).text;
}
