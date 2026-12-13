'use client';
// Copy/import of all user data, so it can move between the preview, Safari and the installed iPhone app.
import { useState } from 'react';
import { useApp } from '@/lib/store/app-store';
import { Button, Sheet, cx, inputCls } from '@/ui/primitives';

export function CopyDataSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, snapshot } = useApp();
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [text, setText] = useState('');
  const copy = async () => {
    const s = snapshot(); setText(s);
    try { await navigator.clipboard.writeText(s); setStatus('copied'); } catch { setStatus('manual'); }
  };
  return (
    <Sheet open={open} onClose={() => { setStatus('idle'); onClose(); }} title={t('pr.copy')}>
      {status === 'idle' && <Button className="w-full" onClick={copy}>{t('pr.copy')}</Button>}
      {status === 'copied' && <p className="text-[14px] text-lime">{t('pr.copied')}</p>}
      {status === 'manual' && <>
        <p className="text-[13px] text-white/75 mb-3">{t('pr.copy_manual')}</p>
        <textarea readOnly value={text} onFocus={e => e.currentTarget.select()} className={cx(inputCls, 'h-48 py-3 text-[12px] font-mono')} />
      </>}
    </Sheet>
  );
}

export function ImportDataSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const { t, importSnapshot } = useApp();
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (value: string) => {
    setBusy(true); setErr('');
    const ok = await importSnapshot(value);
    setBusy(false);
    if (ok) { setText(''); onClose(); onDone?.(); } else setErr(t('pr.import_bad'));
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('pr.import')}>
      <p className="text-[13px] text-white/75 mb-3">{t('pr.import_hint')}</p>
      <textarea value={text} onChange={e => setText(e.target.value)} className={cx(inputCls, 'h-40 py-3 text-[12px] font-mono')} />
      {err && <p className="text-[13px] text-[#ff8a8a] mt-2">{err}</p>}
      <div className="flex gap-2 mt-4">
        <Button className="flex-1" disabled={!text.trim() || busy} onClick={() => run(text)}>{t('pr.import')}</Button>
        <label className="inline-flex items-center justify-center h-11 px-5 rounded-full bg-graphite text-sm font-semibold cursor-pointer">
          {t('pr.import_file')}
          <input type="file" accept="application/json,.json,.txt" className="hidden" onChange={async e => { const f = e.target.files?.[0]; if (f) run(await f.text()); e.target.value = ''; }} />
        </label>
      </div>
    </Sheet>
  );
}
