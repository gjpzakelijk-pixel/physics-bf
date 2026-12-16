'use client';
// Coach tab: Physics AI (OpenAI) when available, with the existing rule-based quick coach kept as an option and
// as the fallback when the AI is not configured, the user is not signed in, or OpenAI is unavailable.
import { useState } from 'react';
import { useApp } from '@/lib/store/app-store';
import { Eyebrow, H1, Segmented, cx } from '@/ui/primitives';
import { Coach } from '../coach/Coach';
import { AiPanel, useAiStatus } from './PhysicsAi';

export function CoachTab() {
  const { locale } = useApp(); const s = useAiStatus();
  const L = (nl: string, en: string) => (locale === 'nl' ? nl : en);
  const [mode, setMode] = useState<'ai' | 'rules' | null>(null);
  const m = mode ?? (s && (!s.ready || !s.signedIn) ? 'rules' : 'ai');
  return (
    <div>
      <div className="pt-2 mb-4">
        <Segmented value={m === 'ai' ? 0 : 1} onChange={v => setMode(v === 0 ? 'ai' : 'rules')} options={[{ value: 0, label: 'Physics AI' }, { value: 1, label: L('Snelle coach', 'Quick coach') }]} />
      </div>
      {m === 'ai' ? <>
        <header className="mb-4">
          <Eyebrow className="flex items-center gap-2"><span className={cx('size-1.5 rounded-full', s?.ready ? 'bg-[#8ED1FC]' : 'bg-amber-300')} />{s?.ready ? `OpenAI · ${s.fast?.replace(/^openai\//, '')} / ${s.smart?.replace(/^openai\//, '')}` : L('Niet beschikbaar', 'Unavailable')}</Eyebrow>
          <H1 className="mt-2">Physics AI Coach</H1>
          <p className="text-mute text-[13px] mt-1">{L('Je persoonlijke sportcoach: kent je schema, sporten, herstel en voeding.', 'Your personal sports coach: knows your program, sports, recovery and nutrition.')}</p>
        </header>
        <AiPanel page={{ name: 'Coach' }} onFallback={() => setMode('rules')} />
      </> : <Coach />}
    </div>
  );
}
