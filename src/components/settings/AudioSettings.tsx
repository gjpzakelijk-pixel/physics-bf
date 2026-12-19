'use client';
// Settings → Audio: training sounds, volume, spoken instructions and how Physics BF behaves with the user's own
// music (Spotify, Apple Music, SoundCloud, YouTube Music). Stored per device.
import { useSyncExternalStore } from 'react';
import { DEFAULT_AUDIO, getAudioPrefs, isAndroid, isIos, sessionSupported, setAudioPrefs, subscribeAudio, type AudioPrefs } from '@/lib/audio/audio';
import { useApp } from '@/lib/store/app-store';
import { Music, Volume2 } from '@/ui/icons';
import { Button, Card, Eyebrow, cx } from '@/ui/primitives';
import * as A from '../activity/timerAudio';

export function useAudioPrefs(): AudioPrefs {
  return useSyncExternalStore(subscribeAudio, getAudioPrefs, () => DEFAULT_AUDIO);
}

function Toggle({ on, label, sub, onClick, disabled }: { on: boolean; label: string; sub?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onClick} className={cx('w-full flex items-center gap-3 py-2.5 text-left', disabled && 'opacity-40')}>
      <span className="flex-1"><span className="block text-[14px]">{label}</span>{sub && <span className="block text-[11.5px] text-mute mt-0.5">{sub}</span>}</span>
      <span className={cx('w-11 h-6 rounded-full p-0.5 transition-colors shrink-0', on ? 'bg-lime' : 'bg-white/15')}><span className={cx('block size-5 rounded-full bg-white transition-transform', on && 'translate-x-5')} /></span>
    </button>
  );
}

export function AudioSettingsCard() {
  const { t, locale } = useApp(); const p = useAudioPrefs();
  const test = async () => { await A.unlock('classic'); A.setMuted(false); A.setVolume(0.9); await A.play('classic', 'bell'); A.say(t('au.test_voice'), locale, 1.4); };
  const ios = isIos(), android = isAndroid();
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-2"><Music size={15} className="text-mute" /><Eyebrow>{t('au.title')}</Eyebrow></div>
      <Toggle on={p.sounds} label={t('au.sounds')} sub={t('au.sounds_sub')} onClick={() => setAudioPrefs({ sounds: !p.sounds })} />
      <div className={cx('py-2', !p.sounds && !p.voice && 'opacity-40')}>
        <div className="flex justify-between text-[14px]"><span>{t('au.volume')}</span><span className="text-mute tabular-nums">{p.volume}%</span></div>
        <input type="range" min={0} max={100} step={5} value={p.volume} aria-label={t('au.volume')} onChange={e => setAudioPrefs({ volume: +e.target.value })} className="w-full mt-2 accent-[#c8ff3d]" />
      </div>
      <Toggle on={p.voice} label={t('au.voice')} sub={t('au.voice_sub')} onClick={() => setAudioPrefs({ voice: !p.voice })} />
      <div className="h-px bg-line my-2" />
      <Toggle on={p.allowMusic} label={t('au.music')} sub={t('au.music_sub')} onClick={() => setAudioPrefs({ allowMusic: !p.allowMusic })} />
      <div className={cx('mt-1 space-y-1.5', !p.allowMusic && 'opacity-40 pointer-events-none')}>
        {([[true, 'au.duck', 'au.duck_sub'], [false, 'au.mix', 'au.mix_sub']] as const).map(([v, k, s]) => (
          <button key={k} type="button" onClick={() => setAudioPrefs({ duck: v })} aria-pressed={p.duck === v} className={cx('w-full text-left rounded-2xl border px-3.5 py-2.5', p.duck === v ? 'border-lime bg-lime/[0.07]' : 'border-line bg-white/[0.02]')}>
            <span className="block text-[13.5px] font-medium">{t(k)}</span><span className="block text-[11.5px] text-mute mt-0.5">{t(s)}</span>
          </button>
        ))}
      </div>
      <Button variant="soft" size="sm" className="mt-4" onClick={test}><Volume2 size={15} />{t('au.test')}</Button>
      <div className="mt-3 space-y-1.5 text-[11.5px] text-white/55">
        {p.allowMusic && ios && <p>• {t('au.ios_silent')}</p>}
        {p.allowMusic && p.duck && ios && !sessionSupported() && <p>• {t('au.ios_old')}</p>}
        {p.allowMusic && p.duck && android && <p>• {t('au.android_duck')}</p>}
        {!p.allowMusic && <p>• {t('au.exclusive_note')}</p>}
        <p>• {t('au.no_account')}</p>
      </div>
    </Card>
  );
}
