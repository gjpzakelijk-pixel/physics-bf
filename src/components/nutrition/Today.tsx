'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FOOD, FOODS, SLOT_LABEL, SLOT_ORDER, effectivePrefs, foodOk, mealMacros, type Slot } from '@/lib/nutrition';
import { parseSpokenFood, weightTrend } from '@/lib/nutrition/coach';
import { offBarcode, offSearch, validBarcode, type OffProduct } from '@/lib/nutrition/off';
import type { FavFood, FoodLog } from '@/lib/nutrition/state';
import { Camera, Check, Plus, Search, Star, Trash2 } from '@/ui/icons';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from '@/ui/charts';
import { Bar, Button, Chip, Field, Ring, Segmented, Sheet, cx, inputCls } from '@/ui/primitives';
import { MacroLine, MicButton, Pill, Plate, Section, useL } from './NutUI';
import { Note, Warn } from './Intake';
import { localIso, uid, useNutrition } from './useNutrition';

export function Today({ toast, goPlan, goCoach }: { toast: (m: string) => void; goPlan: () => void; goCoach: () => void }) {
  const L = useL(); const nu = useNutrition(); const { n, dayPlan, eaten, todayLogs, today, locale } = nu;
  const [add, setAdd] = useState<Slot | null>(null);
  const tg = dayPlan?.targets ?? n.plan?.targets;
  const water = n.water[today] ?? 0, waterT = tg?.waterMl ?? 2500;
  const hour = new Date().getHours();
  const checkinDue = !n.checkins.some(c => c.week >= localIso(new Date(Date.now() - 6 * 864e5)));
  const slots = dayPlan ? [...new Set(dayPlan.meals.map(m => m.slot))] : (['ontbijt', 'lunch', 'diner', 'tussendoor'] as Slot[]);
  const extraSlots = SLOT_ORDER.filter(s => !slots.includes(s) && todayLogs.some(l => l.slot === s));
  const doneMeals = dayPlan?.meals.filter(m => todayLogs.some(l => l.planMealId === m.id)).length ?? 0;
  return (
    <div className="space-y-5">
      {n.extras.reminders.water && hour >= 14 && water < waterT * 0.45 && <Warn>{L('Herinnering: je hebt vandaag nog weinig gedronken.', 'Reminder: you haven\'t had much to drink today.')}</Warn>}
      {n.extras.reminders.checkin && checkinDue && n.plan && <button onClick={goCoach} className="w-full text-left"><Note>{L('Tijd voor je wekelijkse check-in — 1 minuut, en je plan blijft passen.', 'Time for your weekly check-in — 1 minute, and your plan keeps fitting.')}</Note></button>}

      {tg && <div className="p-4 rounded-[24px] bg-graphite border border-line">
        <div className="flex items-center gap-4">
          <Ring value={Math.min(1, eaten.kcal / tg.kcal)} size={96} stroke={9}><div className="text-center"><p className="font-display text-[20px] font-bold tabular-nums leading-none">{Math.round(eaten.kcal)}</p><p className="text-[10.5px] text-white/50">/ {tg.kcal} kcal</p></div></Ring>
          <div className="flex-1 space-y-2">
            <Macro l={L('Eiwit', 'Protein')} v={eaten.p} t={tg.p} /><Macro l={L('Koolhydraten', 'Carbs')} v={eaten.c} t={tg.c} /><Macro l={L('Vet', 'Fat')} v={eaten.f} t={tg.f} /><Macro l={L('Vezels', 'Fibre')} v={eaten.fiber} t={tg.fiber} />
          </div>
        </div>
        <p className="text-[11.5px] text-white/50 mt-3">{dayPlan?.training ? L('Trainingsdag', 'Training day') : L('Rustdag', 'Rest day')} · {dayPlan ? `${doneMeals}/${dayPlan.meals.length} ${L('maaltijden gegeten', 'meals eaten')}` : ''} · {L('nog', 'left')} {Math.max(0, Math.round(tg.kcal - eaten.kcal))} kcal</p>
      </div>}

      <div className="p-4 rounded-[24px] bg-graphite border border-line space-y-3">
        <div className="flex items-center justify-between"><p className="font-semibold text-[14px]">💧 {L('Water', 'Water')}</p><p className="text-[13px] tabular-nums text-white/70">{(water / 1000).toFixed(2)} / {(waterT / 1000).toFixed(1)} L</p></div>
        <Bar value={Math.min(1, water / waterT)} />
        <div className="flex gap-2">{[150, 250, 500].map(ml => <Button key={ml} size="sm" variant="soft" onClick={() => nu.addWater(today, ml)}>+{ml} ml</Button>)}<Button size="sm" variant="ghost" onClick={() => nu.addWater(today, -250)} disabled={!water}>−250</Button></div>
      </div>

      <Section title={L('Vandaag', 'Today')} right={!n.plan ? undefined : <button className="text-[12px] text-lime" onClick={goPlan}>{L('Weekplan', 'Week plan')} →</button>}>
        {[...slots, ...extraSlots].map(s => {
          const planned = dayPlan?.meals.filter(m => m.slot === s) ?? [];
          const logs = todayLogs.filter(l => l.slot === s);
          return (
            <div key={s} className="rounded-[20px] bg-graphite border border-line p-3 space-y-2">
              <div className="flex items-center justify-between"><p className="text-[12px] uppercase tracking-[0.12em] text-white/55 font-semibold">{SLOT_LABEL(s, locale)}</p><button onClick={() => setAdd(s)} className="h-8 px-3 rounded-full bg-white/[0.07] text-[12px] font-semibold flex items-center gap-1"><Plus size={13} />{L('Toevoegen', 'Add')}</button></div>
              {planned.filter(m => !logs.some(l => l.planMealId === m.id)).map(m => (
                <div key={m.id} className="flex items-center gap-3 opacity-80"><Plate items={m.items} size={44} label={m.name} /><div className="flex-1 min-w-0"><p className="text-[13.5px] truncate">{m.name}</p><MacroLine {...mealMacros(m)} small /></div>
                  <button onClick={() => nu.logMeal(m)} aria-label={L('Als gegeten markeren', 'Mark as eaten')} className="size-9 rounded-full border border-lime/60 text-lime grid place-items-center"><Check size={16} /></button></div>))}
              {logs.map(l => <LogRow key={l.id} l={l} onDelete={() => nu.deleteFood(l.id)} />)}
              {!planned.length && !logs.length && <p className="text-[12.5px] text-white/40">{L('Nog niets gelogd', 'Nothing logged yet')}</p>}
            </div>);
        })}
      </Section>

      <WeightAndReport />
      <LogSheet slot={add} onClose={() => setAdd(null)} toast={toast} />
    </div>
  );
}
const Macro = ({ l, v, t }: { l: string; v: number; t: number }) => (
  <div><div className="flex justify-between text-[11.5px] text-white/60"><span>{l}</span><span className="tabular-nums">{Math.round(v)} / {t} g</span></div><Bar value={Math.min(1, t ? v / t : 0)} /></div>
);
function LogRow({ l, onDelete }: { l: FoodLog; onDelete: () => void }) {
  const L = useL();
  const src: Record<FoodLog['source'], string> = { plan: L('plan', 'plan'), search: L('gezocht', 'search'), barcode: L('barcode', 'barcode'), photo: L('foto', 'photo'), voice: L('spraak', 'voice'), manual: L('handmatig', 'manual'), recent: L('recent', 'recent'), favourite: L('favoriet', 'favourite') };
  return (
    <div className="flex items-center gap-3"><span className="size-[44px] shrink-0 rounded-full bg-lime/10 text-lime grid place-items-center"><Check size={18} /></span>
      <div className="flex-1 min-w-0"><p className="text-[13.5px] truncate">{l.name}{l.grams ? ` · ${l.grams} g` : ''}</p><div className="flex items-center gap-2"><MacroLine {...l} small />{l.estimated && <Pill tone="warn">{L('schatting', 'estimate')}</Pill>}<span className="text-[10.5px] text-white/35">{src[l.source]}</span></div></div>
      <button onClick={onDelete} aria-label={L('Verwijderen', 'Delete')} className="size-9 grid place-items-center text-white/40"><Trash2 size={15} /></button></div>
  );
}

// ───────── logging sheet ─────────
type Pending = { name: string; per100: FavFood['per100']; grams: number; source: FoodLog['source']; foodId?: string; barcode?: string; brand?: string; estimated?: boolean };
function LogSheet({ slot, onClose, toast }: { slot: Slot | null; onClose: () => void; toast: (m: string) => void }) {
  const L = useL(); const nu = useNutrition(); const { n, today, locale } = nu;
  const [mode, setMode] = useState<'search' | 'barcode' | 'photo' | 'voice' | 'manual'>('search');
  const [pending, setPending] = useState<Pending | null>(null);
  const reset = () => { setPending(null); setMode('search'); onClose(); };
  const save = async (p: Pending, grams: number) => {
    const k = grams / 100;
    await nu.logFood({ id: uid(), date: today, at: new Date().toISOString(), slot: slot!, name: p.name, source: p.source, grams, foodId: p.foodId, barcode: p.barcode, brand: p.brand, estimated: p.estimated,
      kcal: Math.round(p.per100.kcal * k), p: Math.round(p.per100.p * k), c: Math.round(p.per100.c * k), f: Math.round(p.per100.f * k), fiber: p.per100.fiber != null ? Math.round(p.per100.fiber * k) : undefined });
    const fav: FavFood = { id: p.barcode ?? p.foodId ?? p.name, name: p.name, per100: p.per100, grams, barcode: p.barcode, brand: p.brand };
    if (!p.estimated) await nu.saveNutrition({ extras: { ...n.extras, recent: [fav, ...n.extras.recent.filter(x => x.id !== fav.id)].slice(0, 20) } });
    toast(L('Toegevoegd', 'Added')); setPending(null);
  };
  return (
    <Sheet open={!!slot} onClose={reset} title={slot ? `${SLOT_LABEL(slot, locale)} — ${L('toevoegen', 'add')}` : ''} full>
      {slot && <div className="space-y-4 pb-4">
        {pending ? <Confirm p={pending} onSave={g => save(pending, g)} onCancel={() => setPending(null)} /> : <>
          <Segmented value={mode} onChange={setMode} options={[{ value: 'search', label: L('Zoek', 'Search') }, { value: 'barcode', label: 'Barcode' }, { value: 'photo', label: L('Foto', 'Photo') }, { value: 'voice', label: L('Spraak', 'Voice') }, { value: 'manual', label: L('Zelf', 'Manual') }]} />
          {mode === 'search' && <SearchFood onPick={setPending} />}
          {mode === 'barcode' && <BarcodeFood onPick={setPending} />}
          {mode === 'photo' && <PhotoFood onPick={async items => { for (const it of items) await save(it, it.grams); reset(); }} />}
          {mode === 'voice' && <VoiceFood onPick={async items => { for (const it of items) await save(it, it.grams); reset(); }} />}
          {mode === 'manual' && <ManualFood onSave={async (p, g) => { await save(p, g); reset(); }} />}
        </>}
      </div>}
    </Sheet>
  );
}
function Confirm({ p, onSave, onCancel }: { p: Pending; onSave: (g: number) => void; onCancel: () => void }) {
  const L = useL(); const [g, setG] = useState(p.grams); const k = g / 100;
  return (
    <div className="space-y-4">
      <div><p className="font-semibold text-[16px]">{p.name}</p>{p.brand && <p className="text-[12px] text-white/50">{p.brand}</p>}</div>
      <Field label={L('Hoeveelheid (gram of ml)', 'Amount (grams or ml)')}><input className={inputCls} type="number" inputMode="decimal" value={g || ''} onChange={e => setG(+e.target.value)} /></Field>
      <MacroLine kcal={p.per100.kcal * k} p={p.per100.p * k} c={p.per100.c * k} f={p.per100.f * k} />
      <p className="text-[11.5px] text-white/45">{L('Per 100 g', 'Per 100 g')}: {Math.round(p.per100.kcal)} kcal · {p.per100.p} / {p.per100.c} / {p.per100.f} g{p.source === 'barcode' || p.source === 'search' && p.barcode ? ' · Open Food Facts' : ''}</p>
      <div className="grid grid-cols-2 gap-2"><Button variant="soft" onClick={onCancel}>{L('Terug', 'Back')}</Button><Button disabled={!g} onClick={() => onSave(g)}>{L('Toevoegen', 'Add')}</Button></div>
    </div>
  );
}
function SearchFood({ onPick }: { onPick: (p: Pending) => void }) {
  const L = useL(); const nu = useNutrition(); const { n } = nu;
  const [q, setQ] = useState(''), [off, setOff] = useState<OffProduct[] | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const pr = n.prefs ? effectivePrefs(n.prefs) : null;
  const local = useMemo(() => { const s = q.trim().toLowerCase(); if (s.length < 2) return []; return FOODS.filter(f => f.name.toLowerCase().includes(s)).slice(0, 12); }, [q]);
  const fromFood = (id: string): Pending => { const f = FOOD[id]; return { name: f.name, per100: { kcal: f.kcal, p: f.p, c: f.c, f: f.f, fiber: f.fiber }, grams: f.piece ?? 100, source: 'search', foodId: id }; };
  const searchOff = async () => { setBusy(true); setErr(null); try { setOff(await offSearch(q)); } catch { setErr(L('Productdatabase niet bereikbaar. Probeer later of voer het zelf in.', 'Product database unreachable. Try later or enter it yourself.')); } setBusy(false); };
  return (
    <div className="space-y-3">
      <div className="flex gap-2"><input className={inputCls} value={q} onChange={e => { setQ(e.target.value); setOff(null); }} placeholder={L('Zoek product of ingrediënt', 'Search product or ingredient')} /><MicButton onText={setQ} /></div>
      {!q && !!(n.extras.favourites.length + n.extras.recent.length) && <>
        {!!n.extras.favourites.length && <Section title={L('Favorieten', 'Favourites')}><Chips list={n.extras.favourites} src="favourite" onPick={onPick} /></Section>}
        {!!n.extras.recent.length && <Section title={L('Recent', 'Recent')}><Chips list={n.extras.recent} src="recent" onPick={onPick} /></Section>}
      </>}
      {local.map(f => { const blocked = pr && !foodOk(f.id, pr); return (
        <button key={f.id} onClick={() => onPick(fromFood(f.id))} className="w-full text-left p-3 rounded-2xl bg-graphite border border-line flex justify-between gap-3">
          <span className="text-[14px]">{f.name}{blocked && <span className="block text-[11.5px] text-amber-200">{L('Past niet bij je voorkeuren/allergieën', 'Doesn\'t match your preferences/allergies')}</span>}</span><span className="text-[12px] text-white/50 shrink-0">{f.kcal} kcal/100 g</span></button>); })}
      {q.trim().length >= 3 && <Button variant="soft" className="w-full" disabled={busy} onClick={searchOff}><Search size={15} />{busy ? L('Zoeken…', 'Searching…') : L('Zoek merkproducten (Open Food Facts)', 'Search branded products (Open Food Facts)')}</Button>}
      {err && <Warn>{err}</Warn>}
      {off && !off.length && <p className="text-[13px] text-white/55">{L('Niets gevonden met volledige voedingswaarden.', 'Nothing found with complete nutrition values.')}</p>}
      {off?.map(p => <button key={p.barcode + p.name} onClick={() => onPick({ name: p.name, brand: p.brand, per100: p.per100, grams: p.servingG ?? 100, source: 'search', barcode: p.barcode })} className="w-full text-left p-3 rounded-2xl bg-graphite border border-line flex justify-between gap-3"><span className="text-[14px]">{p.name}<span className="block text-[11.5px] text-white/45">{p.brand}</span></span><span className="text-[12px] text-white/50 shrink-0">{p.per100.kcal} kcal/100 g</span></button>)}
    </div>
  );
}
function Chips({ list, src, onPick }: { list: FavFood[]; src: FoodLog['source']; onPick: (p: Pending) => void }) {
  return <div className="flex flex-wrap gap-1.5">{list.slice(0, 12).map(f => <Chip key={f.id} onClick={() => onPick({ name: f.name, per100: f.per100, grams: f.grams, source: src, barcode: f.barcode, brand: f.brand })}>{f.name}</Chip>)}</div>;
}
function BarcodeFood({ onPick }: { onPick: (p: Pending) => void }) {
  const L = useL(); const nu = useNutrition();
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null), [nf, setNf] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const hasDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  const lookup = async (c: string) => {
    if (!validBarcode(c)) { setMsg(L('Een barcode heeft 8, 12, 13 of 14 cijfers.', 'A barcode has 8, 12, 13 or 14 digits.')); return; }
    setBusy(true); setMsg(null); setNf(false);
    try { const p = await offBarcode(c); if (!p) setNf(true); else if (!p.complete) setMsg(L(`“${p.name}” gevonden, maar zonder volledige voedingswaarden. Voer ze zelf in van het etiket.`, `“${p.name}” found, but without complete nutrition values. Enter them from the label.`)); else onPick({ name: p.name, brand: p.brand, per100: p.per100, grams: p.servingG ?? 100, source: 'barcode', barcode: p.barcode }); }
    catch { setMsg(L('Productdatabase niet bereikbaar. Probeer later of voer het zelf in.', 'Product database unreachable. Try later or enter it yourself.')); }
    setBusy(false);
  };
  const scan = async (f: File) => {
    try { const det = new (window as any).BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }); const bmp = await createImageBitmap(f); const r = await det.detect(bmp);
      if (r[0]?.rawValue) { setCode(r[0].rawValue); lookup(r[0].rawValue); } else setMsg(L('Geen barcode herkend. Probeer dichterbij of typ de cijfers.', 'No barcode recognised. Try closer or type the digits.')); }
    catch { setMsg(L('Scannen lukt niet in deze browser. Typ de cijfers onder de barcode.', 'Scanning doesn\'t work in this browser. Type the digits under the barcode.')); }
  };
  void nu;
  return (
    <div className="space-y-3">
      {hasDetector ? <><input ref={file} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => e.target.files?.[0] && scan(e.target.files[0])} />
        <Button className="w-full" onClick={() => file.current?.click()}><Camera size={16} />{L('Maak een foto van de barcode', 'Take a photo of the barcode')}</Button></>
        : <Note>{L('Deze browser (o.a. Safari op iPhone) kan barcodes niet zelf lezen. Typ de cijfers onder de streepjescode.', 'This browser (e.g. Safari on iPhone) can\'t read barcodes itself. Type the digits under the barcode.')}</Note>}
      <div className="flex gap-2"><input className={inputCls} inputMode="numeric" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="8712345678906" /><Button disabled={busy || !code} onClick={() => lookup(code)}>{busy ? '…' : L('Zoek', 'Look up')}</Button></div>
      {nf && <Warn>{L('Deze barcode staat niet in de Open Food Facts-database. De app verzint geen waarden: voer het product zelf in via “Zelf”.', 'This barcode is not in the Open Food Facts database. The app never makes up values: enter the product via “Manual”.')}</Warn>}
      {msg && <Warn>{msg}</Warn>}
      <p className="text-[11px] text-white/40">{L('Gegevens: Open Food Facts (open database, door gebruikers aangevuld). Controleer het etiket.', 'Data: Open Food Facts (open, user-contributed database). Check the label.')}</p>
    </div>
  );
}
function PhotoFood({ onPick }: { onPick: (items: (Pending & { grams: number })[]) => void }) {
  const L = useL(); const { locale } = useNutrition();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [items, setItems] = useState<(Pending & { grams: number; on: boolean })[] | null>(null), [note, setNote] = useState<string | null>(null);
  const send = async (f: File) => {
    setBusy(true); setErr(null);
    try {
      const img = await shrink(f);
      const res = await fetch('/api/nutrition/photo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: img, locale }) });
      const j = await res.json();
      if (res.status === 503 && j.error === 'no_key') setErr(L('Fotoherkenning is op deze server nog niet beschikbaar (geen AI-toegang ingesteld). Gebruik zolang zoeken, barcode of spraak.', 'Photo recognition isn\'t available on this server yet (no AI access configured). Use search, barcode or voice meanwhile.'));
      else if (res.status === 503 && j.error === 'no_credit') setErr(L('Fotoherkenning is ingesteld, maar het AI-tegoed in Vercel is op. De beheerder kan tegoed toevoegen bij Vercel → AI Gateway. Gebruik zolang zoeken, barcode of spraak.', 'Photo recognition is set up, but the AI credit in Vercel has run out. The administrator can add credit under Vercel → AI Gateway. Use search, barcode or voice meanwhile.'));
      else if (res.status === 401) setErr(L('Log opnieuw in om fotoherkenning te gebruiken.', 'Sign in again to use photo recognition.'));
      else if (!res.ok) setErr(L('Herkennen lukte niet. Probeer een andere foto of voer het zelf in.', 'Recognition failed. Try another photo or enter it yourself.'));
      else { setNote(j.note ?? null); setItems((j.items as { name: string; grams: number; kcal: number; p: number; c: number; f: number }[]).map(x => ({ name: x.name, grams: Math.round(x.grams), per100: { kcal: (x.kcal / x.grams) * 100, p: (x.p / x.grams) * 100, c: (x.c / x.grams) * 100, f: (x.f / x.grams) * 100 }, source: 'photo' as const, estimated: true, on: true }))); }
    } catch { setErr(L('Geen verbinding.', 'No connection.')); }
    setBusy(false);
  };
  return (
    <div className="space-y-3">
      <input ref={file} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => e.target.files?.[0] && send(e.target.files[0])} />
      {!items && <Button className="w-full" disabled={busy} onClick={() => file.current?.click()}><Camera size={16} />{busy ? L('Bezig met herkennen…', 'Recognising…') : L('Maak of kies een foto van je maaltijd', 'Take or choose a photo of your meal')}</Button>}
      <p className="text-[11.5px] text-white/45">{L('Alleen de foto wordt naar de server gestuurd voor een schatting; geen profiel- of gezondheidsgegevens. Je controleert alles voordat het wordt opgeslagen.', 'Only the photo is sent to the server for an estimate; no profile or health data. You check everything before it is saved.')}</p>
      {err && <Warn>{err}</Warn>}
      {items && <>
        {note && <Note>{note}</Note>}
        {!items.length && <p className="text-[13px] text-white/60">{L('Geen eten herkend.', 'No food recognised.')}</p>}
        {items.map((it, i) => <div key={i} className="p-3 rounded-2xl bg-graphite border border-line flex items-center gap-3">
          <input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={it.on} onChange={e => setItems(xs => xs!.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
          <div className="flex-1"><input className="bg-transparent w-full text-[14px] font-semibold outline-none" value={it.name} onChange={e => setItems(xs => xs!.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><p className="text-[11.5px] text-white/50">{Math.round((it.per100.kcal * it.grams) / 100)} kcal</p></div>
          <input className="w-20 h-10 px-2 rounded-xl bg-ink border border-line text-right" type="number" value={it.grams} onChange={e => setItems(xs => xs!.map((x, j) => (j === i ? { ...x, grams: +e.target.value } : x)))} /><span className="text-[12px] text-white/50">g</span></div>)}
        <Button className="w-full" disabled={!items.some(x => x.on)} onClick={() => onPick(items.filter(x => x.on))}>{L('Toevoegen als schatting', 'Add as estimate')}</Button>
      </>}
    </div>
  );
}
async function shrink(f: File): Promise<string> {
  const bmp = await createImageBitmap(f); const s = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8);
}
function VoiceFood({ onPick }: { onPick: (items: (Pending & { grams: number })[]) => void }) {
  const L = useL(); const nu = useNutrition(); const pr = nu.n.prefs ? effectivePrefs(nu.n.prefs) : null;
  const [text, setText] = useState(''); const parsed = useMemo(() => (text ? parseSpokenFood(text) : null), [text]);
  const [grams, setGrams] = useState<Record<number, number>>({});
  useEffect(() => setGrams({}), [text]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2"><input className={inputCls} value={text} onChange={e => setText(e.target.value)} placeholder={L('Bijv. “200 gram kwark en een banaan”', 'E.g. “200 grams quark and a banana”')} /><MicButton onText={setText} /></div>
      {parsed?.found.map((x, i) => <div key={i} className="p-3 rounded-2xl bg-graphite border border-line flex items-center gap-3">
        <div className="flex-1"><p className="text-[14px] font-semibold">{x.food.name}</p>{x.guessed && <p className="text-[11.5px] text-amber-200">{L('Hoeveelheid geschat — pas aan', 'Amount estimated — adjust')}</p>}{pr && !foodOk(x.food.id, pr) && <p className="text-[11.5px] text-amber-200">{L('Past niet bij je voorkeuren/allergieën', 'Doesn\'t match your preferences/allergies')}</p>}</div>
        <input className="w-20 h-10 px-2 rounded-xl bg-ink border border-line text-right" type="number" value={grams[i] ?? x.grams} onChange={e => setGrams(g => ({ ...g, [i]: +e.target.value }))} /><span className="text-[12px] text-white/50">g</span></div>)}
      {!!parsed?.unknown.length && <Warn>{L('Niet herkend (wordt niet geraden)', 'Not recognised (not guessed)')}: {parsed.unknown.join(', ')}. {L('Zoek die via “Zoek” of voer ze zelf in.', 'Find them via “Search” or enter them manually.')}</Warn>}
      {!!parsed?.found.length && <Button className="w-full" onClick={() => onPick(parsed.found.map((x, i) => ({ name: x.food.name, foodId: x.food.id, per100: { kcal: x.food.kcal, p: x.food.p, c: x.food.c, f: x.food.f, fiber: x.food.fiber }, grams: grams[i] ?? x.grams, source: 'voice' as const, estimated: x.guessed })))}>{L('Alles toevoegen', 'Add all')}</Button>}
    </div>
  );
}
function ManualFood({ onSave }: { onSave: (p: Pending, grams: number) => void }) {
  const L = useL(); const nu = useNutrition();
  const [name, setName] = useState(''), [v, setV] = useState({ kcal: 0, p: 0, c: 0, f: 0 }), [fav, setFav] = useState(false);
  const ok = name.trim() && v.kcal > 0;
  return (
    <div className="space-y-3">
      <Field label={L('Naam', 'Name')}><input className={inputCls} value={name} onChange={e => setName(e.target.value)} /></Field>
      <p className="text-[12px] text-white/55">{L('Voedingswaarden voor de hele portie (van het etiket of een schatting):', 'Nutrition for the whole portion (from the label or an estimate):')}</p>
      <div className="grid grid-cols-4 gap-2">{(['kcal', 'p', 'c', 'f'] as const).map(k => <Field key={k} label={k === 'kcal' ? 'kcal' : k === 'p' ? L('Eiwit', 'Prot.') : k === 'c' ? L('Koolh.', 'Carbs') : L('Vet', 'Fat')}><input className={cx(inputCls, 'px-2')} type="number" inputMode="decimal" value={v[k] || ''} onChange={e => setV(x => ({ ...x, [k]: +e.target.value }))} /></Field>)}</div>
      <label className="flex gap-2 items-center text-[13.5px]"><input type="checkbox" className="size-4 accent-[#8ED1FC]" checked={fav} onChange={e => setFav(e.target.checked)} /><Star size={14} />{L('Bewaar als favoriet', 'Save as favourite')}</label>
      <Button className="w-full" disabled={!ok} onClick={async () => {
        const p: Pending = { name: name.trim(), per100: v, grams: 100, source: 'manual' };
        if (fav) await nu.saveNutrition({ extras: { ...nu.n.extras, favourites: [{ id: `m-${name.trim()}`, name: name.trim(), per100: v, grams: 100 }, ...nu.n.extras.favourites].slice(0, 40) } });
        onSave(p, 100);
      }}>{L('Toevoegen', 'Add')}</Button>
    </div>
  );
}

// ───────── weight trend & weekly report ─────────
function WeightAndReport() {
  const L = useL(); const nu = useNutrition(); const { state, n, locale } = nu;
  const [range, setRange] = useState<7 | 30 | 90 | 365>(30);
  const since = localIso(new Date(Date.now() - range * 864e5));
  const tr = useMemo(() => weightTrend(state.measurements).filter(x => x.at >= since), [state.measurements, since]);
  const [kg, setKg] = useState('');
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => localIso(new Date(Date.now() - i * 864e5))), []);
  const byDay = days.map(d => n.logs.filter(l => l.date === d)).filter(x => x.length);
  const t = n.plan?.targets;
  const avgK = byDay.length ? byDay.reduce((a, ls) => a + ls.reduce((s, l) => s + l.kcal, 0), 0) / byDay.length : 0;
  const protDays = t ? byDay.filter(ls => ls.reduce((s, l) => s + l.p, 0) >= t.p * 0.9).length : 0;
  const waterDays = days.filter(d => (n.water[d] ?? 0) >= (t?.waterMl ?? 2500) * 0.8).length;
  const score = t && byDay.length ? Math.round(((byDay.length / 7) * 0.35 + (protDays / 7) * 0.3 + (waterDays / 7) * 0.15 + Math.max(0, 1 - Math.abs(avgK / t.kcal - 1) * 3) * 0.2) * 100) : null;
  return (
    <>
      <Section title={L('Gewichtsverloop', 'Weight trend')} right={<Segmented value={range} onChange={setRange} options={[{ value: 7, label: L('W', 'W') }, { value: 30, label: L('M', 'M') }, { value: 90, label: L('K', 'Q') }, { value: 365, label: L('J', 'Y') }]} />}>
        <div className="p-3 rounded-[22px] bg-graphite border border-line">
          {tr.length >= 2 ? <div className="h-40"><ResponsiveContainer width="100%" height="100%"><AreaChart data={tr}><XAxis dataKey="at" hide /><YAxis domain={['dataMin - 1', 'dataMax + 1']} width={30} tick={{ fill: 'rgba(255,255,255,.45)', fontSize: 10 }} /><Tooltip contentStyle={{ background: '#141414', border: '1px solid #2a2a2a', borderRadius: 12 }} /><Area dataKey="trend" stroke="#8ED1FC" fill="#8ED1FC22" strokeWidth={2} name={L('Trend', 'Trend')} /><Area dataKey="raw" stroke="#ffffff55" fill="transparent" strokeDasharray="3 3" name={L('Gemeten', 'Measured')} /></AreaChart></ResponsiveContainer></div>
            : <p className="text-[13px] text-white/55 p-2">{L('Nog te weinig metingen in deze periode.', 'Not enough weigh-ins in this period.')}</p>}
          <div className="flex gap-2 mt-2"><input className={inputCls} type="number" inputMode="decimal" step="0.1" value={kg} onChange={e => setKg(e.target.value)} placeholder={L('Gewicht vandaag (kg)', 'Weight today (kg)')} /><Button disabled={!(+kg > 25)} onClick={async () => { await nu.logWeight(+kg); setKg(''); }}>{L('Opslaan', 'Save')}</Button></div>
          <p className="text-[11px] text-white/40 mt-2">{L('De trendlijn dempt dagelijkse schommelingen door vocht en voeding.', 'The trend line smooths daily swings from water and food.')}</p>
        </div>
      </Section>
      <Section title={L('Weekrapport (7 dagen)', 'Weekly report (7 days)')}>
        <div className="grid grid-cols-2 gap-2">
          <Stat2 l={L('Dagen gelogd', 'Days logged')} v={`${byDay.length}/7`} /><Stat2 l={L('Gem. kcal (gelogde dagen)', 'Avg kcal (logged days)')} v={byDay.length ? String(Math.round(avgK)) : '—'} />
          <Stat2 l={L('Eiwitdoel gehaald', 'Protein target met')} v={t ? `${protDays}/7` : '—'} /><Stat2 l={L('Waterdoel gehaald', 'Water target met')} v={`${waterDays}/7`} />
        </div>
        {score != null && <p className="text-[13px] text-white/70">{L('Consistentiescore', 'Consistency score')}: <b className="text-lime">{score}</b>/100 <span className="text-white/45">— {L('alleen op basis van wat je hebt gelogd', 'based only on what you logged')}</span></p>}
        {locale && null}
      </Section>
    </>
  );
}
const Stat2 = ({ l, v }: { l: string; v: string }) => <div className="p-3 rounded-2xl bg-graphite border border-line"><p className="text-[11px] text-white/50">{l}</p><p className="font-display text-[20px] font-bold tabular-nums">{v}</p></div>;
