'use client';
// Athletic Testing: protocols, safe suggestions, manual/app/estimated results and history.
import { useEffect, useRef, useState } from 'react';
import { sportDef } from '@/lib/engine/performance/catalog';
import { estimates, TEST_BY_ID, TESTS, testSuitability, type TestDef, type TestResult } from '@/lib/engine/performance/tests';
import { useApp } from '@/lib/store/app-store';
import { AlertTriangle, ChevronRight, Timer, Trash2 } from '@/ui/icons';
import { Button, Card, Eyebrow, Sheet, cx, inputCls } from '@/ui/primitives';
import { DrillRunner } from './Drills';

export function TestsPanel() {
  const { t, locale, state } = useApp();
  const p = state.profile!;
  const [open, setOpen] = useState<TestDef | null>(null);
  const recIds = sportDef(p.athlete?.primarySport ?? '')?.tests ?? [];
  const rec = recIds.map(id => TEST_BY_ID[id]).filter(Boolean);
  const rest = TESTS.filter(d => !recIds.includes(d.id));
  const results = state.tests ?? [];
  const row = (d: TestDef) => {
    const rs = results.filter(r => r.testId === d.id).sort((a, b) => b.at.localeCompare(a.at));
    const ok = testSuitability(d, p);
    return (
      <Card key={d.id} onClick={() => setOpen(d)} className="p-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className={cx('font-semibold text-[14.5px]', !ok.ok && 'text-white/50')}>{d.name[locale]}</div>
          <div className="text-[12px] text-mute">{rs[0] ? `${fmt(rs[0].value)} ${d.unit} · ${t(`perf.src.${rs[0].source}`)}` : t(`axis.${d.axis}`)}</div>
        </div>
        {!ok.ok && <AlertTriangle size={15} className="text-amber-300 shrink-0" />}
        {d.inApp && ok.ok && <Timer size={15} className="text-lime shrink-0" />}
        <ChevronRight size={17} className="text-mute" />
      </Card>
    );
  };
  return (
    <div className="space-y-5">
      {rec.length > 0 && <div className="space-y-2"><Eyebrow>{t('perf.tests_recommended')}</Eyebrow>{rec.map(row)}</div>}
      <div className="space-y-2"><Eyebrow>{t('perf.tests_all')}</Eyebrow>{rest.map(row)}</div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name[locale]} full>{open && <TestDetail def={open} />}</Sheet>
    </div>
  );
}

const fmt = (v: number) => (Math.round(v * 100) / 100).toString().replace('.', ',');

function TestDetail({ def }: { def: TestDef }) {
  const { t, locale, state, addTest, deleteTest } = useApp();
  const p = state.profile!;
  const ok = testSuitability(def, p);
  const [val, setVal] = useState('');
  const [mode, setMode] = useState<'none' | 'app' | 'stopwatch'>('none');
  const rs: TestResult[] = (state.tests ?? []).filter(r => r.testId === def.id).sort((a, b) => b.at.localeCompare(a.at));
  const save = async (v: number, source: TestResult['source']) => { if (!isFinite(v) || v <= 0 && def.id !== 'sit_and_reach') return; await addTest({ testId: def.id, value: v, source }); setVal(''); setMode('none'); };
  return (
    <div className="space-y-5">
      {!ok.ok && <div className="rounded-2xl px-4 py-3 text-[13px] bg-[#2a2212] text-amber-200 border border-[#4a3b1b] flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{t(`perf.unsuitable.${ok.reason}`)}</div>}
      <p className="text-[14px] text-white/85 leading-relaxed">{def.protocol[locale]}</p>
      {def.equipment && <p className="text-[12.5px] text-mute">{t('ex.equipment')}: {def.equipment[locale]}</p>}
      {mode === 'app' && (def.inApp === 'reaction_tap' || def.inApp === 'hand_eye') && <DrillRunner id={def.inApp} onResult={() => setMode('none')} />}
      {mode === 'stopwatch' && <Stopwatch maxSec={def.id === 'single_leg_balance' ? 60 : undefined} onUse={s => save(Math.round(s * 100) / 100, 'app')} />}
      {mode === 'none' && ok.ok && (
        <div className="space-y-3">
          {def.inApp && <Button className="w-full" onClick={() => setMode(def.inApp === 'reaction_tap' || def.inApp === 'hand_eye' ? 'app' : 'stopwatch')}><Timer size={15} />{def.inApp === 'stopwatch' || def.inApp === 'balance_timer' ? t('perf.stopwatch') : t('perf.test_start_app')}</Button>}
          <div className="flex gap-2">
            <input inputMode="decimal" value={val} onChange={e => setVal(e.target.value)} placeholder={`${t('perf.value')} (${def.unit})`} className={inputCls} />
            <Button variant="soft" onClick={() => save(parseFloat(val.replace(',', '.')), 'manual')} disabled={!val}>{t('perf.test_log')}</Button>
          </div>
        </div>
      )}
      {mode === 'none' && !ok.ok && (
        <div className="flex gap-2">
          <input inputMode="decimal" value={val} onChange={e => setVal(e.target.value)} placeholder={`${t('perf.value')} (${def.unit})`} className={inputCls} />
          <Button variant="soft" onClick={() => save(parseFloat(val.replace(',', '.')), 'manual')} disabled={!val}>{t('perf.test_log')}</Button>
        </div>
      )}
      {rs.length > 0 && (
        <section>
          <Eyebrow className="mb-2">{t('perf.history')}</Eyebrow>
          <div className="divide-y divide-line rounded-2xl bg-graphite/60 border border-line">
            {rs.map(r => {
              const est = estimates(r, p.age);
              return (
                <div key={r.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-[15px] font-semibold tabular-nums">{fmt(r.value)} {def.unit} <span className={cx('ml-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded', r.source === 'app' ? 'bg-lime/15 text-lime' : r.source === 'estimated' ? 'bg-amber-300/15 text-amber-200' : 'bg-white/10 text-white/70')}>{t(`perf.src.${r.source}`)}</span></div>
                    <div className="text-[11.5px] text-mute">{new Date(r.at).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-GB', { dateStyle: 'medium' })}</div>
                    {est && <div className="text-[11.5px] text-amber-200/90 mt-0.5">{t('perf.estimate', { k: 'VO2max', v: `${String(est.value).replace('.', ',')} ml/kg/min`, f: est.formula })}</div>}
                  </div>
                  <button aria-label="delete" onClick={() => deleteTest(r.id)} className="size-9 grid place-items-center rounded-full text-white/40 hover:text-white"><Trash2 size={15} /></button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function Stopwatch({ onUse, maxSec }: { onUse: (s: number) => void; maxSec?: number }) {
  const { t } = useApp();
  const [ms, setMs] = useState(0); const [run, setRun] = useState(false);
  const start = useRef(0); const raf = useRef(0);
  useEffect(() => {
    if (!run) return;
    start.current = performance.now() - ms;
    const tick = () => { const v = performance.now() - start.current; if (maxSec && v >= maxSec * 1000) { setMs(maxSec * 1000); setRun(false); return; } setMs(v); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  return (
    <div className="space-y-3 text-center">
      <button onClick={() => setRun(r => !r)} className={cx('w-full h-[34dvh] rounded-[28px] grid place-items-center select-none', run ? 'bg-lime text-ink' : 'bg-graphite')}>
        <span className="font-display text-7xl font-bold tabular-nums">{(ms / 1000).toFixed(2)}</span>
      </button>
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={() => { setRun(false); setMs(0); }}>{t('perf.reset')}</Button>
        <Button className="flex-1" disabled={run || ms === 0} onClick={() => onUse(ms / 1000)}>{t('perf.use_time')}</Button>
      </div>
    </div>
  );
}
