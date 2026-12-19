'use client';
// Physics AI Coach (OpenAI) — chat with text + voice, proposals that are applied only after approval,
// "Vraag Physics AI" from any page, proactive analyses, AI memory and the admin cost dashboard.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AiProposal, AiReply } from '@/lib/ai/context';
import type { CoachAction } from '@/lib/engine/adapt';
import type { WorkoutDay } from '@/lib/engine/types';
import { addDaysIso, type SportPlan } from '@/lib/engine/sport-plan';
import type { DayOverride } from '@/lib/engine/recovery';
import { motion } from '@/ui/motion';
import { AlertTriangle, BarChart3, Bot, Check, Mic, Send, Shield, Sparkles, Trash2, Volume2, VolumeX, X } from '@/ui/icons';
import { Button, Card, Eyebrow, Sheet, cx, inputCls } from '@/ui/primitives';
import { useNutrition } from '../nutrition/useNutrition';
import { recBus, useRecBus, useRecovery } from '../recovery/useRecovery';
import { buildSnapshot } from './snapshot';
import { duckFor, getAudioPrefs, playClip, speechSec, stopClip } from '@/lib/audio/audio';

// ───────── status (cached per page load) ─────────
export interface AiStatus { ready: boolean; via: 'openai' | 'gateway' | null; fast: string | null; smart: string | null; signedIn: boolean; consent: boolean; voiceReply: boolean; proactive: boolean; admin: boolean }
const OFF: AiStatus = { ready: false, via: null, fast: null, smart: null, signedIn: false, consent: false, voiceReply: false, proactive: false, admin: false };
let status: AiStatus | null = null, statusP: Promise<AiStatus | null> | null = null; const statusSubs = new Set<() => void>();
export const refreshAiStatus = () => (statusP = fetch('/api/ai/status', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null).then(s => { status = s ?? OFF; statusSubs.forEach(f => f()); return s; }));
export function useAiStatus() {
  const s = useSyncExternalStore(f => { statusSubs.add(f); return () => statusSubs.delete(f); }, () => status, () => null);
  useEffect(() => { if (!statusP) refreshAiStatus(); }, []);
  return s;
}
const setAi = async (patch: Partial<{ consent: boolean; voiceReply: boolean; proactive: boolean }>) => { await fetch('/api/ai/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) }); await refreshAiStatus(); };

// ───────── global bus: "Vraag Physics AI" from any page ─────────
export interface AiPage { name: string; detail?: string; prompt?: string; reply?: AiReply & { trigger?: string } }
let open: AiPage | null = null; const busSubs = new Set<() => void>();
export const aiBus = { open: (p: AiPage) => { open = p; busSubs.forEach(f => f()); }, close: () => { open = null; busSubs.forEach(f => f()); } };
const useAiBus = () => useSyncExternalStore(f => { busSubs.add(f); return () => busSubs.delete(f); }, () => open, () => null);

const useL = () => { const { locale } = useRecovery(); return (nl: string, en: string) => (locale === 'nl' ? nl : en); };
const uuid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

export function AskAiButton({ page, detail, prompt, className, label }: { page: string; detail?: string; prompt?: string; className?: string; label?: string }) {
  const L = useL(); const s = useAiStatus();
  if (!s?.ready || !s.signedIn) return null;
  return <button type="button" onClick={() => aiBus.open({ name: page, detail, prompt })} className={cx('inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#8ED1FC]/40 bg-[#8ED1FC]/[0.08] text-[#8ED1FC] text-[12.5px] font-semibold', className)}><Sparkles size={13} />{label ?? L('Vraag Physics AI', 'Ask Physics AI')}</button>;
}

// ───────── sending + applying ─────────
interface Msg { id: string; role: 'user' | 'assistant'; text: string; reply?: AiReply; applied?: Record<string, 'applied' | 'rejected'> }

function useAiActions() {
  const r = useRecovery(); const nu = useNutrition();
  const send = async (message: string, page?: { name: string; detail?: string }, mode: 'chat' | 'proactive' = 'chat', trigger?: string): Promise<AiReply | { error: string }> => {
    if (!r.state.profile) return { error: 'no_profile' };
    const { snapshot, programDays } = buildSnapshot(r.state, r, page);
    const res = await fetch('/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, requestId: uuid(), mode, trigger, snapshot, programDays }) }).catch(() => null);
    if (!res) return { error: 'offline' };
    if (res.status === 403) { const j = await res.json().catch(() => ({})); if (j.error === 'consent') return { error: 'consent' }; }
    if (res.status === 409) return { error: 'duplicate' };
    const j = await res.json().catch(() => null);
    return j?.reply ? (j as AiReply) : { error: j?.error ?? `http_${res.status}` };
  };
  /** Applies a validated proposal through the app's own, existing mechanisms. */
  const apply = async (p: AiProposal, prompt?: string): Promise<boolean> => {
    if (p.kind === 'program') {
      await r.applyProposal({ actions: p.actions as CoachAction[], reasons: [{ key: 'raw', params: { text: p.reason } }], summary: { key: 'raw', params: { text: p.summary } } }, 'live_ai', prompt);
      return true;
    }
    if (p.kind === 'day') {
      const orig = p.original as WorkoutDay, adapted = p.adapted as WorkoutDay;
      const wdToday = (new Date().getDay() + 6) % 7, date = addDaysIso(r.today, (orig.weekday - wdToday + 7) % 7);
      const ov: DayOverride = { dayId: orig.id, date, createdAt: new Date().toISOString(), status: 'proposed', kind: p.restDay ? 'rest' : 'adjusted', original: orig, adapted, reasons: [{ key: 'raw', params: { text: p.reason } }], changes: [{ key: 'raw', params: { text: p.summary } }], warnings: [], mobilityParts: [] };
      await r.acceptOverride({ ...ov, status: 'accepted' }); return true;
    }
    if (p.kind === 'sport') {
      const pl: SportPlan = { id: uuid(), sport: p.plan.sport, customName: p.plan.customName, recurring: p.plan.recurring, weekdays: p.plan.weekdays as SportPlan['weekdays'], date: p.plan.date, start: p.plan.start, end: p.plan.end, type: p.plan.type as SportPlan['type'], level: p.plan.level as SportPlan['level'], active: true, createdAt: new Date().toISOString() };
      await r.saveSports({ ...r.sports, plans: [...r.sports.plans, pl] }); return true;
    }
    if (p.kind === 'nutrition') {
      const n = nu.n; if (!n.prefs) return false;
      const memory = { ...n.memory, kcalAdjust: Math.max(-300, Math.min(300, n.memory.kcalAdjust + p.kcalDelta)) };
      await nu.saveNutrition({ memory });
      if (p.regenerate || p.kcalDelta) { const g = nu.generate(n.prefs); if (g.plan) await nu.saveNutrition({ plan: g.plan }); }
      return true;
    }
    return false;
  };
  return { send, apply };
}

// ───────── voice ─────────
function useVoiceInput(onText: (t: string) => void) {
  const { locale } = useRecovery();
  const [on, setOn] = useState(false), [err, setErr] = useState<string | null>(null);
  const rec = useRef<any>(null), mr = useRef<MediaRecorder | null>(null);
  const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) : null;
  const toggle = async () => {
    setErr(null);
    if (on) { rec.current?.stop(); mr.current?.stop(); return; }
    if (SR) {
      const r = new SR(); r.lang = locale === 'en' ? 'en-GB' : 'nl-NL'; r.interimResults = false; r.continuous = false;
      r.onresult = (e: any) => onText(Array.from(e.results as ArrayLike<any>).map((x: any) => x[0].transcript).join(' '));
      r.onerror = (e: any) => setErr(e.error === 'not-allowed' ? 'mic' : 'err'); r.onend = () => setOn(false);
      try { r.start(); rec.current = r; setOn(true); } catch { setErr('err'); }
      return;
    }
    // no built-in recognition (e.g. iPhone home-screen app): record and let OpenAI transcribe on the server
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErr('unsupported'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported?.('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const m = new MediaRecorder(stream, { mimeType: type }); const chunks: Blob[] = [];
      m.ondataavailable = e => chunks.push(e.data);
      m.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); setOn(false);
        const fd = new FormData(); fd.append('audio', new Blob(chunks, { type }), 'voice'); fd.append('requestId', uuid()); fd.append('lang', locale);
        const j = await fetch('/api/ai/transcribe', { method: 'POST', body: fd }).then(r => r.json()).catch(() => null);
        if (j?.text) onText(j.text); else setErr('err');
      };
      m.start(); mr.current = m; setOn(true); setTimeout(() => m.state === 'recording' && m.stop(), 30000);
    } catch { setErr('mic'); }
  };
  return { on, err, toggle };
}
let audioEl: HTMLAudioElement | null = null;
async function speak(text: string, locale: string) {
  audioEl?.pause(); stopClip(); window.speechSynthesis?.cancel();
  const res = await fetch('/api/ai/speech', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 1200), requestId: uuid() }) }).catch(() => null);
  // keep the user's music playing: decode and play through Web Audio (no exclusive audio focus)
  if (res?.ok && getAudioPrefs().allowMusic) { if (await playClip(await res.clone().arrayBuffer())) return; }
  if (res?.ok) { const url = URL.createObjectURL(await res.blob()); audioEl = new Audio(url); audioEl.onended = () => URL.revokeObjectURL(url); try { await audioEl.play(); return; } catch { /* autoplay blocked → device voice */ } }
  if ('speechSynthesis' in window) { duckFor(speechSec(text)); const u = new SpeechSynthesisUtterance(text); u.lang = locale === 'en' ? 'en-GB' : 'nl-NL'; window.speechSynthesis.speak(u); }
}

// ───────── proposal card ─────────
function ProposalCard({ p, state, onApply, onReject }: { p: AiProposal; state?: 'applied' | 'rejected'; onApply: () => void; onReject: () => void }) {
  const L = useL();
  const kind = { program: L('Schema', 'Program'), day: L('Trainingsdag', 'Training day'), sport: L('Mijn sporten', 'My sports'), nutrition: L('Voeding', 'Nutrition') }[p.kind];
  return (
    <div className="rounded-[20px] border border-[#8ED1FC]/40 bg-[#8ED1FC]/[0.05] p-4">
      <div className="flex items-center gap-1.5 text-[#8ED1FC] text-[11px] font-bold uppercase tracking-[0.14em]"><Sparkles size={13} />{L('Voorstel', 'Proposal')} · {kind}</div>
      <p className="font-semibold text-[14.5px] mt-1.5">{p.summary}</p>
      <p className="text-[12.5px] text-white/65 mt-1">{p.reason}</p>
      {p.kind === 'day' && <p className="text-[11.5px] text-mute mt-1.5">{L('Je originele training blijft bewaard en is altijd terug te zetten.', 'Your original workout is kept and can always be restored.')}</p>}
      {!state ? <div className="flex gap-2 mt-3"><Button size="sm" onClick={onApply}><Check size={14} strokeWidth={3} />{L('Toepassen', 'Apply')}</Button><Button size="sm" variant="ghost" onClick={onReject}><X size={14} />{L('Niet doen', 'Skip')}</Button></div>
        : <p className={cx('text-[12px] mt-2', state === 'applied' ? 'text-lime' : 'text-mute')}>{state === 'applied' ? `✓ ${L('Toegepast', 'Applied')}` : L('Niet toegepast', 'Not applied')}</p>}
    </div>
  );
}

function ReplyBubble({ m, onDecide }: { m: Msg; onDecide: (p: AiProposal, ok: boolean) => void }) {
  const L = useL(); const rp = m.reply;
  return (
    <div className="max-w-[90%] space-y-2">
      <div className="flex items-start gap-2">
        <div className="size-7 shrink-0 rounded-full bg-[#8ED1FC] text-ink grid place-items-center"><Bot size={15} /></div>
        <div className={cx('rounded-[20px] rounded-tl-md border px-4 py-3 text-[14.5px] leading-relaxed text-white/90 whitespace-pre-line', rp?.safety && rp.safety !== 'none' ? 'bg-[#2a1515] border-[#6b2222]' : 'bg-coal border-line')}>
          {rp?.safety === 'emergency' || rp?.safety === 'head_impact' ? <AlertTriangle size={15} className="inline mr-1.5 -mt-0.5 text-[#ff8a80]" /> : null}{m.text}
          {rp && <div className="text-[10px] uppercase tracking-wider text-mute mt-2">{rp.mode === 'ai' ? `Physics AI · ${rp.model?.replace(/^openai\//, '')}` : rp.mode === 'safety' ? L('Vaste veiligheidsregel', 'Fixed safety rule') : rp.mode === 'limit' ? L('Limiet', 'Limit') : L('Niet beschikbaar', 'Unavailable')}</div>}
          {!!rp?.memorySaved.length && <div className="text-[11px] text-[#8ED1FC] mt-1">{L('Onthouden', 'Remembered')}: {rp.memorySaved.join(' · ')}</div>}
        </div>
      </div>
      {rp?.proposals.map(p => <div key={p.id} className="ml-9"><ProposalCard p={p} state={m.applied?.[p.id]} onApply={() => onDecide(p, true)} onReject={() => onDecide(p, false)} /></div>)}
    </div>
  );
}

// ───────── the chat panel (Coach tab and page sheet) ─────────
export function AiPanel({ page, initialPrompt, initialReply, compact, onFallback }: { page?: { name: string; detail?: string }; initialPrompt?: string; initialReply?: AiReply; compact?: boolean; onFallback?: () => void }) {
  const r = useRecovery(); const L = useL(); const s = useAiStatus(); const ai = useAiActions();
  const [msgs, setMsgs] = useState<Msg[]>(initialReply ? [{ id: uuid(), role: 'assistant', text: initialReply.reply, reply: initialReply }] : []);
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [memOpen, setMemOpen] = useState(false);
  const end = useRef<HTMLDivElement>(null), sending = useRef(false);
  const voice = useVoiceInput(t => { setInput(t); void send(t); });
  useEffect(() => { if (compact || !s?.consent) return; fetch('/api/ai/history').then(x => x.json()).then(j => setMsgs(m => (m.length ? m : (j.items ?? []).map((x: { id: string; role: 'user' | 'assistant'; content: string }) => ({ id: x.id, role: x.role, text: x.content }))))).catch(() => {}); }, [compact, s?.consent]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs.length, busy]);
  const send = useCallback(async (text: string) => {
    const q = text.trim(); if (!q || sending.current) return; // one request at a time — no duplicates
    sending.current = true; setBusy(true); setErr(null); setInput('');
    setMsgs(m => [...m, { id: uuid(), role: 'user', text: q }]);
    const res = await ai.send(q, page);
    sending.current = false; setBusy(false);
    if ('error' in res) { setErr(res.error === 'consent' ? L('Geef eerst toestemming.', 'Please give consent first.') : res.error === 'offline' ? L('Geen verbinding. Probeer het opnieuw.', 'No connection. Try again.') : res.error === 'duplicate' ? '' : L('Er ging iets mis. Probeer het opnieuw.', 'Something went wrong. Try again.')); if (res.error === 'consent') refreshAiStatus(); return; }
    setMsgs(m => [...m, { id: uuid(), role: 'assistant', text: res.reply, reply: res }]);
    if (s?.voiceReply && res.speak) void speak(res.speak, r.locale);
  }, [ai, page, s?.voiceReply, r.locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = useRef(false);
  useEffect(() => { if (initialPrompt && s?.consent && !started.current) { started.current = true; void send(initialPrompt); } }, [initialPrompt, s?.consent, send]);
  const decide = async (msg: Msg, p: AiProposal, ok: boolean) => {
    const done = ok ? await ai.apply(p, msgs.filter(x => x.role === 'user').at(-1)?.text) : true;
    setMsgs(m => m.map(x => (x.id === msg.id ? { ...x, applied: { ...x.applied, [p.id]: ok && done ? 'applied' : 'rejected' } } : x)));
  };

  if (!s) return <div className="py-10 text-center text-mute text-[13px]">…</div>;
  if (!s.signedIn || !s.ready) return (
    <Card className="p-5 space-y-3">
      <p className="font-semibold">Physics AI</p>
      <p className="text-[13.5px] text-white/70">{!s.signedIn ? L('Physics AI werkt met een account, zodat je gegevens veilig en alleen voor jou worden verwerkt. Log in om de AI-coach te gebruiken.', 'Physics AI needs an account so your data is processed securely and only for you. Sign in to use the AI coach.') : L('Physics AI is op deze server nog niet ingesteld.', 'Physics AI is not configured on this server yet.')}</p>
      {onFallback && <Button variant="soft" size="sm" onClick={onFallback}>{L('Gebruik de snelle coach (regels, geen AI)', 'Use the quick coach (rules, no AI)')}</Button>}
    </Card>
  );
  if (!s.consent) return <Consent />;
  return (
    <div className={cx('flex flex-col', !compact && 'min-h-[calc(100dvh-220px)]')}>
      {page && <p className="text-[11.5px] text-mute mb-2">{L('Context', 'Context')}: {page.name}{page.detail ? ` · ${page.detail}` : ''}</p>}
      <div className="flex-1 space-y-3 pb-4">
        {!msgs.length && !busy && <div className="rounded-[20px] border border-line bg-white/[0.03] p-4 text-[13.5px] text-white/75">
          {L(`Hoi ${r.state.profile?.name?.split(' ')[0] ?? ''}! Ik ken je schema, je sporten, je herstel en je voeding. Vraag me iets of vertel hoe het gaat; wijzigingen stel ik voor en voer ik pas uit als jij akkoord geeft.`, `Hi ${r.state.profile?.name?.split(' ')[0] ?? ''}! I know your program, sports, recovery and nutrition. Ask me anything or tell me how it's going; I propose changes and only apply them when you approve.`)}
          <div className="flex flex-wrap gap-1.5 mt-3">{[L('Hoe sta ik ervoor deze week?', 'How am I doing this week?'), L('Pas morgen aan op mijn bokstraining', 'Adjust tomorrow around my boxing'), L('Ik heb spierpijn in mijn benen', 'My legs are sore'), L('Analyseer mijn voortgang van de afgelopen maand', 'Analyse my progress over the last month')].map(x => <button key={x} onClick={() => send(x)} className="h-8 px-3 rounded-full border border-line bg-graphite/70 text-[12px] text-white/80">{x}</button>)}</div>
        </div>}
        {msgs.map(m => <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
          {m.role === 'user' ? <div className="max-w-[82%] rounded-[20px] rounded-br-md bg-white text-ink px-4 py-2.5 text-[14.5px]">{m.text}</div> : <ReplyBubble m={m} onDecide={(p, ok) => decide(m, p, ok)} />}
        </motion.div>)}
        {busy && <div className="flex gap-1.5 ml-9 py-2">{[0, 1, 2].map(i => <span key={i} className="size-2 rounded-full bg-[#8ED1FC]/60 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
        {err && <p className="text-[12.5px] text-amber-200 text-center">{err}</p>}
        <div ref={end} style={{ scrollMarginBottom: 200 }} />
      </div>
      <div className={cx('pt-3 bg-gradient-to-t from-ink via-ink to-transparent', !compact && 'sticky bottom-[84px]')}>
        <form onSubmit={e => { e.preventDefault(); send(input); }} className="flex gap-2">
          <button type="button" onClick={voice.toggle} aria-label={L('Inspreken', 'Speak')} aria-pressed={voice.on} className={cx('size-12 shrink-0 rounded-full grid place-items-center border', voice.on ? 'bg-[#ff5a5a] border-[#ff5a5a] text-white animate-pulse' : 'bg-graphite border-line text-white/85')}><Mic size={19} /></button>
          <input value={input} onChange={e => setInput(e.target.value)} maxLength={2000} placeholder={voice.on ? L('Ik luister…', 'Listening…') : L('Vraag Physics AI…', 'Ask Physics AI…')} className="flex-1 min-w-0 h-12 px-4 rounded-full bg-graphite border border-line outline-none focus:border-[#8ED1FC]/60 text-[15px]" />
          <button type="submit" disabled={!input.trim() || busy} aria-label="Send" className="size-12 rounded-full bg-[#8ED1FC] text-ink grid place-items-center disabled:opacity-40"><Send size={18} /></button>
        </form>
        {voice.err && <p className="text-[12px] text-amber-200 text-center mt-2">{voice.err === 'mic' ? L('Microfoon geweigerd. Sta de microfoon toe in je instellingen.', 'Microphone blocked. Allow it in your settings.') : voice.err === 'unsupported' ? L('Spraak wordt op dit apparaat niet ondersteund.', 'Voice is not supported on this device.') : L('Spraak lukte niet. Probeer het opnieuw.', 'Voice failed. Try again.')}</p>}
        <div className="flex items-center justify-between mt-2 text-[11px] text-mute">
          <button className="flex items-center gap-1" onClick={() => setAi({ voiceReply: !s.voiceReply })}>{s.voiceReply ? <Volume2 size={13} /> : <VolumeX size={13} />}{s.voiceReply ? L('Antwoord voorlezen: aan', 'Read replies aloud: on') : L('Antwoord voorlezen: uit', 'Read replies aloud: off')}</button>
          {!compact && <button className="underline" onClick={() => setMemOpen(true)}>{L('Geheugen & privacy', 'Memory & privacy')}</button>}
        </div>
        <p className="text-[10.5px] text-mute text-center mt-1.5">{L('Physics AI is een sportcoach, geen arts. Bij pijn, blessures of klachten na een klap tegen het hoofd: laat je beoordelen door een professional.', 'Physics AI is a sports coach, not a doctor. With pain, injuries or symptoms after a blow to the head, get a professional assessment.')}</p>
      </div>
      <MemorySheet open={memOpen} onClose={() => setMemOpen(false)} onCleared={() => setMsgs([])} />
    </div>
  );
}

function Consent() {
  const L = useL(); const [busy, setBusy] = useState(false);
  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center gap-2"><Shield size={16} className="text-[#8ED1FC]" /><p className="font-semibold">{L('Toestemming voor Physics AI', 'Consent for Physics AI')}</p></div>
      <p className="text-[13px] text-white/75">{L('Physics AI gebruikt OpenAI om je vragen te beantwoorden. Daarvoor stuurt de server alleen de gegevens die voor je vraag nodig zijn: profiel, schema, trainingen, sporten, herstel- en klachtenmeldingen, voeding en gewicht (en hartslag als je die hebt gekoppeld). Geen foto\'s, GPS-routes of wachtwoorden.', 'Physics AI uses OpenAI to answer your questions. The server only sends the data needed for your question: profile, program, workouts, sports, recovery and complaint reports, nutrition and weight (and heart rate if connected). No photos, GPS routes or passwords.')}</p>
      <ul className="text-[12.5px] text-white/65 space-y-1 list-disc pl-5">
        <li>{L('OpenAI gebruikt API-gegevens niet om modellen te trainen; gesprekken worden niet bij OpenAI opgeslagen (store: false).', 'OpenAI does not train on API data; conversations are not stored at OpenAI (store: false).')}</li>
        <li>{L('Je gesprekken en AI-geheugen staan in jouw account; je kunt ze altijd bekijken, wijzigen en verwijderen.', 'Your conversations and AI memory live in your account; you can view, edit and delete them anytime.')}</li>
        <li>{L('Intrekken kan altijd; dan worden geheugen en gesprekken verwijderd.', 'You can withdraw anytime; memory and conversations are then deleted.')}</li>
      </ul>
      <Button className="w-full" disabled={busy} onClick={async () => { setBusy(true); await setAi({ consent: true }); setBusy(false); }}><Check size={15} />{L('Ik geef toestemming', 'I consent')}</Button>
    </Card>
  );
}

function MemorySheet({ open, onClose, onCleared }: { open: boolean; onClose: () => void; onCleared: () => void }) {
  const L = useL(); const s = useAiStatus();
  const [items, setItems] = useState<{ id: string; category: string; fact: string; source: string }[]>([]), [edit, setEdit] = useState<string | null>(null), [text, setText] = useState(''), [add, setAdd] = useState('');
  const load = () => fetch('/api/ai/memory').then(r => r.json()).then(j => setItems(j.items ?? [])).catch(() => {});
  useEffect(() => { if (open) load(); }, [open]);
  const cat = (c: string) => ({ goal: L('Doel', 'Goal'), preference: L('Voorkeur', 'Preference'), sport: 'Sport', schedule: L('Planning', 'Schedule'), injury: L('Blessure', 'Injury'), nutrition: L('Voeding', 'Nutrition'), equipment: L('Materiaal', 'Equipment'), other: L('Overig', 'Other') }[c] ?? c);
  return (
    <Sheet open={open} onClose={onClose} title={L('Geheugen & privacy', 'Memory & privacy')} full>
      <div className="space-y-5 pb-6">
        <p className="text-[13px] text-white/65">{L('Dit onthoudt Physics AI over jou (naast je profiel, schema en meldingen in de app). Pas aan of verwijder wat je wilt.', 'What Physics AI remembers about you (besides your profile, program and reports in the app). Edit or delete anything.')}</p>
        <div className="space-y-2">{items.map(m => <div key={m.id} className="rounded-2xl border border-line bg-graphite p-3">
          <p className="text-[10.5px] uppercase tracking-wider text-mute">{cat(m.category)}{m.source === 'ai' ? ' · AI' : ''}</p>
          {edit === m.id ? <div className="flex gap-2 mt-1.5"><input className={inputCls} value={text} onChange={e => setText(e.target.value)} maxLength={300} /><Button size="sm" onClick={async () => { await fetch('/api/ai/memory', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: m.id, fact: text }) }); setEdit(null); load(); }}><Check size={14} /></Button></div>
            : <div className="flex items-start gap-2 mt-1"><p className="text-[13.5px] flex-1">{m.fact}</p><button className="text-[12px] text-white/60 underline" onClick={() => { setEdit(m.id); setText(m.fact); }}>{L('Wijzig', 'Edit')}</button><button aria-label="delete" className="text-[#ff8a80]" onClick={async () => { await fetch(`/api/ai/memory?id=${m.id}`, { method: 'DELETE' }); load(); }}><Trash2 size={14} /></button></div>}
        </div>)}{!items.length && <p className="text-[13px] text-mute">{L('Nog niets opgeslagen.', 'Nothing stored yet.')}</p>}</div>
        <form className="flex gap-2" onSubmit={async e => { e.preventDefault(); if (add.trim().length < 2) return; await fetch('/api/ai/memory', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ category: 'other', fact: add.trim() }) }); setAdd(''); load(); }}>
          <input className={inputCls} value={add} onChange={e => setAdd(e.target.value)} maxLength={300} placeholder={L('Iets toevoegen, bijv. "Wedstrijd op 14 maart"', 'Add something, e.g. "Fight on March 14"')} /><Button size="sm" type="submit">{L('Voeg toe', 'Add')}</Button></form>
        <Card className="p-4 space-y-3">
          <label className="flex gap-3 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={!!s?.proactive} onChange={e => setAi({ proactive: e.target.checked })} />{L('Automatische analyses (na sport, training, ochtendcheck, bij oplopende klachten…)', 'Automatic analyses (after sport, workouts, morning check, rising complaints…)')}</label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="soft" onClick={async () => { if (!confirm(L('Alle gesprekken verwijderen?', 'Delete all conversations?'))) return; await fetch('/api/ai/history', { method: 'DELETE' }); onCleared(); }}>{L('Gesprekken wissen', 'Clear conversations')}</Button>
            <Button size="sm" variant="soft" onClick={async () => { if (!confirm(L('Hele AI-geheugen wissen?', 'Clear all AI memory?'))) return; await fetch('/api/ai/memory?id=all', { method: 'DELETE' }); load(); }}>{L('Geheugen wissen', 'Clear memory')}</Button>
            <Button size="sm" variant="ghost" onClick={async () => { if (!confirm(L('Toestemming intrekken? Geheugen en gesprekken worden verwijderd.', 'Withdraw consent? Memory and conversations will be deleted.'))) return; await setAi({ consent: false }); onCleared(); onClose(); }}>{L('Toestemming intrekken', 'Withdraw consent')}</Button>
          </div>
        </Card>
        {s?.admin && <AdminAi />}
      </div>
    </Sheet>
  );
}

// ───────── page sheet ─────────
export function AiRoot() {
  const o = useAiBus(); const L = useL();
  return <Sheet open={!!o} onClose={aiBus.close} title={<span className="flex items-center gap-2"><Sparkles size={16} className="text-[#8ED1FC]" />{o?.reply ? L('Analyse van Physics AI', 'Physics AI analysis') : 'Physics AI'}</span>} full>
    {o && <AiPanel key={`${o.name}:${o.prompt ?? ''}:${o.reply?.reply.slice(0, 20) ?? ''}`} compact page={{ name: o.name, detail: o.detail }} initialPrompt={o.prompt} initialReply={o.reply} />}
  </Sheet>;
}

// ───────── proactive analyses ─────────
// Event-driven (sport check-in, finished workout evaluation, morning check-in) and daily checks (hard-day streak,
// rising soreness, low recovery, match tomorrow, weight change, missed training, goal reached). At most one analysis
// per trigger per day and at most three per day; each result is stored as a notification (unique key, no duplicates).
export function AiProactive() {
  const r = useRecovery(); const s = useAiStatus(); const ai = useAiActions(); const L = useL();
  const [card, setCard] = useState<(AiReply & { trigger: string }) | null>(null);
  const prev = useRef<{ evals: number; checkins: number } | null>(null), running = useRef(false);
  const can = !!(s?.ready && s.signedIn && s.consent && s.proactive && r.state.profile);
  const run = useCallback(async (trigger: string, prompt: string) => {
    if (!can || running.current) return;
    const k = `physics-ai:${r.today}`; let done: string[] = []; try { done = JSON.parse(localStorage.getItem(k) ?? '[]'); } catch { /* storage unavailable */ }
    if (done.includes(trigger) || done.length >= 3) return;
    running.current = true;
    try { localStorage.setItem(k, JSON.stringify([...done, trigger])); } catch { /* ignore */ }
    const res = await ai.send(prompt, { name: L('Automatische analyse', 'Automatic analysis') }, 'proactive', trigger);
    running.current = false;
    if ('error' in res || res.mode !== 'ai') return;
    const rp = { ...res, trigger };
    await fetch('/api/notify/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: `ai:${trigger}:${r.today}`, kind: 'ai', title: 'Physics AI', body: res.reply.slice(0, 600), data: { reply: rp } }) }).catch(() => {});
    setCard(rp);
  }, [can, r.today, ai]); // eslint-disable-line react-hooks/exhaustive-deps

  // events from the app
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail as { kind: string; status?: string }; if (d.kind === 'sport_checkin' && d.status !== 'cancelled') void run('after_sport', L('Ik heb net de check-in van mijn sporttraining ingevuld. Analyseer mijn totale belasting van de afgelopen dagen en de komende week, en stel aanpassingen voor morgen en de rest van de week voor als dat nodig is.', 'I just filled in the check-in for my sport session. Analyse my total load over recent days and the coming week, and propose changes for tomorrow and the rest of the week if needed.')); };
    window.addEventListener('physics:event', h); return () => window.removeEventListener('physics:event', h);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  // new workout evaluation / morning check-in
  useEffect(() => {
    const cur = { evals: r.rec.evaluations.filter(e => !e.sport).length, checkins: r.rec.checkins.length };
    const p = prev.current; prev.current = cur; if (!p) return;
    if (cur.evals > p.evals) void run('after_workout', L('Ik heb net mijn training afgerond en geëvalueerd. Kijk naar mijn evaluatie, klachten en totale belasting en stel waar nodig aanpassingen voor de komende dagen voor.', 'I just finished and rated my workout. Look at my evaluation, complaints and total load and propose changes for the coming days if needed.'));
    else if (cur.checkins > p.checkins && r.checkin) void run('morning', L('Ik heb mijn ochtendcheck ingevuld. Wat betekent dit voor mijn training van vandaag?', 'I filled in my morning check. What does this mean for today\'s training?'));
  }, [r.rec.evaluations.length, r.rec.checkins.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // daily situation checks (once per app visit)
  useEffect(() => {
    if (!can) return;
    const t = setTimeout(() => {
      const ev = [...r.rec.evaluations].sort((a, b) => b.at.localeCompare(a.at));
      const last3 = ev.slice(0, 3), hardStreak = last3.length === 3 && last3.every(e => e.effort >= 5) && Date.parse(last3[2].at) > Date.now() - 4 * 864e5;
      const sc = r.score ?? r.estimate;
      const tomorrow = addDaysIso(r.today, 1), match = r.occ.find(o => o.date === tomorrow && o.type === 'match');
      const ws = [...r.state.measurements].sort((a, b) => a.at.localeCompare(b.at)), w14 = ws.filter(m => Date.parse(m.at) > Date.now() - 14 * 864e5);
      const wChange = w14.length >= 2 ? w14[w14.length - 1].weightKg - w14[0].weightKg : 0;
      const sorePrev = r.rec.checkins.filter(c => c.date < r.today).sort((a, b) => b.date.localeCompare(a.date))[0];
      const level = (b: Record<string, { level: number }>) => Object.values(b ?? {}).reduce((a, x) => a + (x?.level ?? 0), 0);
      const rising = !!(r.checkin && sorePrev && level(r.checkin.body as never) >= level(sorePrev.body as never) + 3);
      const prog = r.state.program, wd = (new Date().getDay() + 6) % 7, finished = new Set(r.state.sessions.filter(x => x.status === 'finished').map(x => x.dayId));
      const missed = prog ? prog.days.filter(d => d.week === r.currentWeek && d.weekday < wd && !finished.has(d.id)).length : 0;
      let seen: string[] | null = null; try { const raw = localStorage.getItem('physics-ai:goals'); seen = raw ? JSON.parse(raw) : null; } catch { /* ignore */ }
      const goal = seen ? r.state.goals.find(g => g.done && !seen!.includes(g.id)) : undefined;
      try { localStorage.setItem('physics-ai:goals', JSON.stringify([...(seen ?? []), ...r.state.goals.filter(g => g.done).map(g => g.id)])); } catch { /* ignore */ }
      if (r.status.headImpact) return; // never coach around head-impact symptoms automatically
      if (hardStreak) void run('hard_streak', L('Ik heb drie zware trainingsdagen achter elkaar gehad. Is dat te veel, en wat stel je voor de komende dagen voor?', 'I had three hard days in a row. Is that too much, and what do you propose for the coming days?'));
      else if (rising) void run('rising_soreness', L('Mijn spierpijn neemt toe ten opzichte van gisteren. Wat moet ik aanpassen?', 'My soreness is increasing compared to yesterday. What should I change?'));
      else if (sc && sc.score < 50 && r.checkin) void run('low_recovery', L('Mijn herstelscore is vandaag laag. Hoe pas ik mijn training het beste aan?', 'My recovery score is low today. How should I adapt my training?'));
      else if (match) void run('match_tomorrow', L('Morgen heb ik een wedstrijd. Hoe bereid ik me vandaag voor (training, herstel en voeding)?', 'I have a match tomorrow. How do I prepare today (training, recovery and nutrition)?'));
      else if (Math.abs(wChange) >= 1.5) void run('weight_change', L(`Mijn gewicht is de afgelopen twee weken ${wChange > 0 ? 'gestegen' : 'gedaald'} met ${Math.abs(wChange).toFixed(1)} kg. Past dat bij mijn doel, en moet mijn voeding of training anders?`, `My weight ${wChange > 0 ? 'rose' : 'dropped'} by ${Math.abs(wChange).toFixed(1)} kg over two weeks. Does that fit my goal, should nutrition or training change?`));
      else if (missed >= 2) void run('missed_training', L(`Ik heb deze week ${missed} trainingen gemist. Hoe vang ik dat het beste op zonder mezelf te overbelasten?`, `I missed ${missed} workouts this week. How do I best make up for it without overloading?`));
      else if (goal) void run('goal_reached', L('Ik heb net een doel bereikt! Wat is een goede volgende stap?', 'I just reached a goal! What is a good next step?'));
    }, 4000);
    return () => clearTimeout(t);
  }, [can]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!card) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="fixed z-40 left-1/2 -translate-x-1/2 bottom-[100px] w-[min(92vw,480px)]">
      <div className="rounded-[22px] border border-[#8ED1FC]/40 bg-[#101820]/95 backdrop-blur-xl p-4 shadow-2xl">
        <div className="flex items-center gap-2"><Sparkles size={14} className="text-[#8ED1FC]" /><Eyebrow className="text-[#8ED1FC] flex-1">{L('Physics AI heeft je situatie geanalyseerd', 'Physics AI analysed your situation')}</Eyebrow><button aria-label="close" onClick={() => setCard(null)}><X size={16} className="text-white/60" /></button></div>
        <p className="text-[13.5px] text-white/85 mt-2 line-clamp-3">{card.reply}</p>
        <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => { aiBus.open({ name: L('Automatische analyse', 'Automatic analysis'), reply: card }); setCard(null); }}>{card.proposals.length ? L(`Bekijk ${card.proposals.length} voorstel${card.proposals.length > 1 ? 'len' : ''}`, `View ${card.proposals.length} proposal${card.proposals.length > 1 ? 's' : ''}`) : L('Lees meer', 'Read more')}</Button></div>
      </div>
    </motion.div>
  );
}

/** Notifications opened from a push (url ?checkin=… / ?morning=1) and unread AI analyses on the next visit. */
export function NotificationRouter() {
  const r = useRecovery(); const s = useAiStatus();
  useEffect(() => {
    const go = (href: string) => { const u = new URL(href, location.origin); const ck = u.searchParams.get('checkin'); if (ck) recBus.open({ kind: 'sport_checkin', key: ck }); else if (u.searchParams.get('morning')) recBus.open({ kind: 'checkin' }); };
    if (location.search) { go(location.href); history.replaceState(null, '', location.pathname); }
    const h = (e: MessageEvent) => { if (e.data?.type === 'physics:open') go(e.data.url); };
    navigator.serviceWorker?.addEventListener('message', h); return () => navigator.serviceWorker?.removeEventListener('message', h);
  }, []);
  // first pending sport check-in opens once per occurrence (fallback when push isn't available or was missed);
  // waits until no other sheet is open
  const busOpen = useRecBus();
  useEffect(() => {
    const o = r.pending[0]; if (!o || busOpen) return;
    const k = `physics-ck:${o.key}`; try { if (localStorage.getItem(k)) return; } catch { return; }
    const t = setTimeout(() => { if (recBus.get()) return; try { localStorage.setItem(k, '1'); } catch { /* ignore */ } recBus.open({ kind: 'sport_checkin', key: o.key }); }, 1200); return () => clearTimeout(t);
  }, [r.pending[0]?.key, !!busOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // unread AI analysis from another device / earlier visit
  useEffect(() => {
    if (!s?.signedIn) return;
    fetch('/api/notify/inbox?unread=1').then(x => x.json()).then(j => {
      const n = (j.items ?? []).find((x: { kind: string }) => x.kind === 'ai'); if (!n?.data?.reply) return;
      fetch('/api/notify/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ read: [n.id] }) }).catch(() => {});
      setTimeout(() => aiBus.open({ name: 'Physics AI', reply: n.data.reply }), 1500);
    }).catch(() => {});
  }, [s?.signedIn]);
  return null;
}

// ───────── admin: AI cost dashboard (usage counters only, no health data) ─────────
interface AdminData { limits: { user_daily_requests: number; user_daily_usd: number; total_daily_usd: number; total_monthly_usd: number }; todayUsd: number; monthUsd: number; requests: number; errors: number; users: number; avgPerAnalysis: number | null; avgPerPlan: number | null; byDay: Record<string, { requests: number; tokens: number; usd: number }>; byUser: Record<string, { requests: number; tokens: number; usd: number; today: number }>; byKind: Record<string, { n: number; usd: number }>; byModel: Record<string, { n: number; usd: number }> }
export function AdminAi() {
  const L = useL(); const [d, setD] = useState<AdminData | null>(null), [lim, setLim] = useState<AdminData['limits'] | null>(null), [msg, setMsg] = useState('');
  useEffect(() => { fetch('/api/admin/ai').then(r => r.json()).then(j => { if (j.limits) { setD(j); setLim(j.limits); } }).catch(() => {}); }, []);
  if (!d || !lim) return null;
  const usd = (n: number | null) => (n == null ? '–' : `$${n < 0.01 && n > 0 ? n.toFixed(4) : n.toFixed(2)}`);
  const days = Object.entries(d.byDay).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14), max = Math.max(0.0001, ...days.map(([, v]) => v.usd));
  const num = (k: keyof AdminData['limits'], step: number) => <label className="text-[12px] text-white/70 space-y-1"><span>{{ user_daily_requests: L('Verzoeken p.p./dag', 'Requests/user/day'), user_daily_usd: L('$ p.p./dag', '$/user/day'), total_daily_usd: L('Totaal $/dag', 'Total $/day'), total_monthly_usd: L('Totaal $/maand', 'Total $/month') }[k]}</span><input type="number" step={step} min={0} className={inputCls} value={lim[k]} onChange={e => setLim({ ...lim, [k]: Number(e.target.value) })} /></label>;
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center gap-2"><BarChart3 size={15} className="text-lime" /><Eyebrow className="text-lime">{L('Beheer · AI-kosten', 'Admin · AI costs')}</Eyebrow></div>
      <div className="grid grid-cols-2 gap-2 text-[12.5px]">{[[L('Vandaag', 'Today'), usd(d.todayUsd)], [L('Deze maand', 'This month'), usd(d.monthUsd)], [L('Verzoeken (31 d)', 'Requests (31 d)'), String(d.requests)], [L('Gebruikers', 'Users'), String(d.users)], [L('Gem. per analyse', 'Avg per analysis'), usd(d.avgPerAnalysis)], [L('Gem. per schema', 'Avg per plan'), usd(d.avgPerPlan)], [L('Fouten', 'Errors'), String(d.errors)]].map(([k, v]) => <div key={k} className="rounded-xl bg-white/[0.04] p-2.5"><p className="text-mute text-[11px]">{k}</p><p className="font-semibold text-[15px]">{v}</p></div>)}</div>
      <div><p className="text-[11.5px] text-mute mb-1.5">{L('Per dag', 'Per day')}</p>{days.map(([k, v]) => <div key={k} className="flex items-center gap-2 text-[11.5px]"><span className="w-20 text-mute">{k.slice(5)}</span><div className="flex-1 h-2 rounded bg-white/5"><div className="h-2 rounded bg-lime" style={{ width: `${(v.usd / max) * 100}%` }} /></div><span className="w-24 text-right">{v.requests} · {usd(v.usd)}</span></div>)}</div>
      <div><p className="text-[11.5px] text-mute mb-1.5">{L('Per gebruiker (pseudoniem)', 'Per user (pseudonymous)')}</p>{Object.entries(d.byUser).sort((a, b) => b[1].usd - a[1].usd).slice(0, 15).map(([k, v]) => <div key={k} className="flex justify-between text-[11.5px]"><span className="text-mute">{k}</span><span>{v.requests} · {(v.tokens / 1000).toFixed(1)}k tok · {usd(v.usd)} ({L('vandaag', 'today')} {usd(v.today)})</span></div>)}</div>
      <div><p className="text-[11.5px] text-mute mb-1.5">{L('Per soort / model', 'Per kind / model')}</p>{[...Object.entries(d.byKind), ...Object.entries(d.byModel)].map(([k, v]) => <div key={k} className="flex justify-between text-[11.5px]"><span className="text-mute">{k}</span><span>{v.n} · {usd(v.usd)}</span></div>)}</div>
      <div className="grid grid-cols-2 gap-2">{num('user_daily_requests', 1)}{num('user_daily_usd', 0.05)}{num('total_daily_usd', 0.5)}{num('total_monthly_usd', 5)}</div>
      <Button size="sm" onClick={async () => { const r = await fetch('/api/admin/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lim) }); setMsg(r.ok ? L('Limieten opgeslagen', 'Limits saved') : L('Opslaan mislukt', 'Save failed')); }}>{L('Limieten opslaan', 'Save limits')}</Button>
      {msg && <p className="text-[12px] text-lime">{msg}</p>}
      <p className="text-[11px] text-mute">{L('Kosten zijn schattingen op basis van tokens × publieke prijzen. Beheerders zien geen gesprekken of gezondheidsgegevens.', 'Costs are estimates from tokens × public prices. Admins never see conversations or health data.')}</p>
    </Card>
  );
}
