'use client';
import { useEffect, useRef, useState } from 'react';
import type { Proposal } from '@/lib/engine/adapt';
import type { Note } from '@/lib/engine/types';
import { noteText } from '@/lib/i18n';
import { FREE_WEEKLY_AI_ADJUSTMENTS } from '@/lib/plan';
import { useApp, type CoachMode } from '@/lib/store/app-store';
import { motion } from '@/ui/motion';
import { Bot, Check, Mic, Send, Sparkles, X } from '@/ui/icons';
import { Button, Eyebrow, H1, cx } from '@/ui/primitives';
import { generateRoutine, parseMobilityRequest, profileEquipment, routineSeconds, type Routine } from '@/lib/engine/mobility';
import { Play } from '@/ui/icons';
import { mobBus, useMobility } from '../mobility/mobStore';
import { doseText } from '../mobility/MobUI';

interface Msg { id: string; role: 'user' | 'coach'; text?: string; notes?: Note[]; proposal?: Proposal; mode?: CoachMode; status?: 'open' | 'applied' | 'rejected'; prompt?: string; mob?: Routine }

export function Coach() {
  const { t, locale, state, askCoach, applyProposal, rejectProposal, canAdjust } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 'hello', role: 'coach', notes: [{ key: 'coach.hello', params: { name: state.profile?.name ?? '' } }] }]);
  const { mob, ex } = useMobility();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // ── Voice input (Web Speech API). Falls back to keyboard dictation where unsupported.
  const [listening, setListening] = useState(false);
  const [micMsg, setMicMsg] = useState('');
  const recRef = useRef<any>(null);
  const toggleMic = () => {
    setMicMsg('');
    if (listening) { recRef.current?.stop(); return; }
    const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
    if (!SR) { setMicMsg(t('coach.mic_unsupported')); return; }
    const rec = new SR();
    rec.lang = locale === 'nl' ? 'nl-NL' : 'en-GB';
    rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = (e: any) => {
      const text = Array.from(e.results as ArrayLike<any>).map((r: any) => r[0].transcript).join('').trim();
      setInput(text);
      if (e.results[e.results.length - 1].isFinal) finalText = text;
    };
    rec.onerror = (e: any) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setMicMsg(t('coach.mic_denied')); };
    rec.onend = () => { setListening(false); recRef.current = null; if (finalText) send(finalText); };
    try { rec.start(); recRef.current = rec; setListening(true); } catch { setMicMsg(t('coach.mic_unsupported')); }
  };
  useEffect(() => () => recRef.current?.abort?.(), []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs.length, busy]);

  const send = async (text: string) => {
    const q = text.trim(); if (!q || busy) return;
    setInput(''); setBusy(true);
    setMsgs(m => [...m, { id: crypto.randomUUID(), role: 'user', text: q }]);
    // Warm-up / cool-down / stretching requests are built on the device from the exercise library (no AI call needed).
    const req = state.profile ? parseMobilityRequest(q) : null;
    if (req && state.profile) {
      const p = state.profile;
      const g = generateRoutine({ ...req, goals: p.goals, restrictions: p.restrictions, equipment: profileEquipment(p), favorites: mob.favorites, custom: mob.custom, seed: msgs.length + 1 });
      const routine = { ...g.routine, id: `gen_${crypto.randomUUID().slice(0, 8)}`, name: `${t(`mob.phase.${req.phase}`)} · ${t(`mob.tt.${req.type}`)} · ${req.minutes} min` };
      setMsgs(m => [...m, { id: crypto.randomUUID(), role: 'coach', notes: [{ key: 'mob.coach_reply', params: { n: routine.items.length, m: Math.max(1, Math.round(routineSeconds(routine, mob.custom) / 60)) } }, ...g.why], mob: routine, mode: 'simulated' }]);
      setBusy(false); return;
    }
    try {
      const r = await askCoach(q);
      setMsgs(m => [...m, { id: crypto.randomUUID(), role: 'coach', notes: r.notes, proposal: r.proposal, mode: r.mode, status: r.proposal ? 'open' : undefined, prompt: q }]);
    } finally { setBusy(false); }
  };

  const decide = async (msg: Msg, ok: boolean) => {
    if (!msg.proposal) return;
    const source = msg.mode === 'live' ? 'live_ai' : 'rules';
    if (ok) {
      const changes = await applyProposal(msg.proposal, source, msg.prompt);
      setMsgs(m => [...m.map(x => (x.id === msg.id ? { ...x, status: 'applied' as const } : x)),
        { id: crypto.randomUUID(), role: 'coach', notes: [{ key: 'coach.applied', params: { v: (state.program?.version ?? 0) + 1 } }, ...changes] }]);
    } else {
      await rejectProposal(msg.proposal, source, msg.prompt);
      setMsgs(m => [...m.map(x => (x.id === msg.id ? { ...x, status: 'rejected' as const } : x)), { id: crypto.randomUUID(), role: 'coach', notes: [{ key: 'coach.rejected' }] }]);
    }
  };

  const ath = state.profile?.athlete?.enabled ? state.profile.athlete : null;
  const firstEx = (state.program?.days.find(d => d.exercises.some(e => e.block && e.block !== 'strength')) ?? state.program?.days[0])?.exercises.find(e => e.block && e.block !== 'strength')?.exerciseId;
  const suggestions: [string, Record<string, string>?][] = [
    ...(ath ? [['coach.s12'] as [string], ...(firstEx ? [['coach.s13', { ex: firstEx }] as [string, Record<string, string>]] : [])] : []),
    ['coach.s9'], ['coach.s10'], ['coach.s11'], ['coach.s7'], ['coach.s1'], ['coach.s2'], ['coach.s3'], ['coach.s4'], ['coach.s5'], ['coach.s6'], ['coach.s8']];
  const lastMode = [...msgs].reverse().find(m => m.mode)?.mode;

  return (
    <div className="flex flex-col min-h-[calc(100dvh-140px)]">
      <header className="pt-2">
        <Eyebrow className="flex items-center gap-2"><span className={cx('size-1.5 rounded-full', lastMode === 'live' ? 'bg-lime' : 'bg-amber-300')} />{lastMode === 'live' ? t('mode.live') : t('mode.simulated')}</Eyebrow>
        <H1 className="mt-2">{t('coach.title')}</H1>
        <p className="text-mute text-[13px] mt-1">{t('coach.sub')}</p>
      </header>

      <div className="flex-1 space-y-3 mt-5 pb-4">
        {msgs.map(m => (
          <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            {m.role === 'user'
              ? <div className="max-w-[82%] rounded-[20px] rounded-br-md bg-white text-ink px-4 py-2.5 text-[14.5px]">{m.text}</div>
              : <div className="max-w-[88%] space-y-2">
                  <div className="flex items-start gap-2">
                    <div className="size-7 shrink-0 rounded-full bg-lime text-ink grid place-items-center"><Bot size={15} /></div>
                    <div className="rounded-[20px] rounded-tl-md bg-coal border border-line px-4 py-3 text-[14.5px] leading-relaxed text-white/90 space-y-2">
                      {m.notes?.map((n, i) => <p key={i}>{noteText(t, n)}</p>)}
                      {m.mode && <div className="text-[10px] uppercase tracking-wider text-mute">{m.mode === 'live' ? t('mode.live') : t('mode.simulated')}</div>}
                    </div>
                  </div>
                  {m.mob && (
                    <div className="ml-9 rounded-[20px] border border-lime/40 bg-lime/[0.05] p-4">
                      <div className="flex items-center gap-1.5 text-lime text-[11px] font-bold uppercase tracking-[0.14em]"><Sparkles size={13} />{m.mob.name}</div>
                      <ol className="mt-2 space-y-1">{m.mob.items.map((it, i) => { const e = ex(it.exId); return e ? <li key={it.uid} className="flex justify-between gap-3 text-[13px]"><span><span className="text-mute mr-1">{i + 1}.</span>{e.name[locale]}</span><span className="text-mute shrink-0">{doseText(t, it, e.sides)}</span></li> : null; })}</ol>
                      <div className="flex gap-2 mt-3">
                        <Button size="sm" onClick={() => mobBus.open({ kind: 'player', routine: m.mob! })}><Play size={14} fill="currentColor" />{t('mob.start')}</Button>
                        <Button size="sm" variant="soft" onClick={() => mobBus.open({ kind: 'editor', routine: m.mob! })}>{t('mob.edit_save')}</Button>
                      </div>
                    </div>
                  )}
                  {m.proposal && (
                    <div className="ml-9 rounded-[20px] border border-lime/40 bg-lime/[0.05] p-4">
                      <div className="flex items-center gap-1.5 text-lime text-[11px] font-bold uppercase tracking-[0.14em]"><Sparkles size={13} />{t('coach.proposal')}</div>
                      <div className="font-semibold text-[15px] mt-1.5">{noteText(t, m.proposal.summary)}</div>
                      {m.proposal.reasons.map((r, i) => <p key={i} className="text-[12.5px] text-white/65 mt-1">{noteText(t, r)}</p>)}
                      {m.status === 'open' && (canAdjust()
                        ? <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => decide(m, true)}><Check size={14} strokeWidth={3} />{t('common.apply')}</Button><Button size="sm" variant="ghost" onClick={() => decide(m, false)}><X size={14} />{t('common.cancel')}</Button></div>
                        : <p className="text-[12px] text-amber-200 mt-3">{t('coach.premium', { n: FREE_WEEKLY_AI_ADJUSTMENTS })}</p>)}
                      {m.status === 'applied' && <div className="text-[12px] text-lime mt-2">✓ {t('common.done')}</div>}
                    </div>
                  )}
                </div>}
          </motion.div>
        ))}
        {busy && <div className="flex gap-1.5 ml-9 py-2">{[0, 1, 2].map(i => <span key={i} className="size-2 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
        <div ref={end} style={{ scrollMarginBottom: 230 }} />
      </div>

      <div className="sticky bottom-[84px] pt-4 bg-gradient-to-t from-ink via-ink to-transparent">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 -mx-5 px-5">
          {suggestions.map(([k, prm]) => <button key={k} onClick={() => send(t(k, prm))} className="shrink-0 h-9 px-3.5 rounded-full border border-line bg-graphite/70 text-[12.5px] text-white/80">{t(k, prm)}</button>)}
        </div>
        <form onSubmit={e => { e.preventDefault(); send(input); }} className="flex gap-2">
          <button type="button" onClick={toggleMic} aria-label={listening ? t('coach.mic_stop') : t('coach.mic')} aria-pressed={listening}
            className={cx('size-12 shrink-0 rounded-full grid place-items-center border transition', listening ? 'bg-[#ff5a5a] border-[#ff5a5a] text-white animate-pulse' : 'bg-graphite border-line text-white/85')}><Mic size={19} /></button>
          <input value={input} onChange={e => setInput(e.target.value)} maxLength={600} placeholder={listening ? t('coach.listening') : t('coach.placeholder')} className="flex-1 min-w-0 h-12 px-4 rounded-full bg-graphite border border-line outline-none focus:border-lime/60 text-[15px]" />
          <button type="submit" disabled={!input.trim() || busy} aria-label="Send" className="size-12 rounded-full bg-lime text-ink grid place-items-center disabled:opacity-40"><Send size={18} /></button>
        </form>
        {micMsg && <p className="text-[12px] text-amber-200 text-center mt-2">{micMsg}</p>}
        <p className="text-[10.5px] text-mute text-center mt-2">{t('coach.disclaimer')}</p>
      </div>
    </div>
  );
}
