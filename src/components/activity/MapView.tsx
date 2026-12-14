'use client';
// Interactive route map. MapLibre GL JS + OpenFreeMap vector tiles (OpenStreetMap data, no API key, no cookies).
// If the map library or tiles can't load (offline, blocked network), an SVG route sketch is shown instead — the route
// itself is always recorded locally, a map is never required for tracking.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Sample } from '@/lib/activity/types';
import { cx } from '@/ui/primitives';
import { useApp } from '@/lib/store/app-store';

const ML_VER = '4.7.1';
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
let loader: Promise<any> | null = null;
function loadMapLibre(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if ((window as any).maplibregl) return Promise.resolve((window as any).maplibregl);
  loader = loader ?? new Promise((resolve, reject) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_VER}/dist/maplibre-gl.css`; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = `https://cdn.jsdelivr.net/npm/maplibre-gl@${ML_VER}/dist/maplibre-gl.js`; s.async = true;
    s.onload = () => ((window as any).maplibregl ? resolve((window as any).maplibregl) : reject(new Error('no maplibre')));
    s.onerror = () => { loader = null; reject(new Error('load failed')); };
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('timeout')), 9000);
  });
  return loader;
}

export type ColorBy = 'none' | 'speed' | 'pace' | 'hr' | 'elev';
export const COLOR_SCALE = ['#2b6cb0', '#38b2ac', '#8ED1FC', '#f6c445', '#f56565'];

/** Per-segment colour bins from real recorded values only (segments without data stay neutral). */
export function segmentColors(s: Sample[], by: ColorBy, hrBounds?: number[]): { colors: (string | null)[]; legend: { color: string; label: string }[] } {
  if (by === 'none') return { colors: s.map(() => null), legend: [] };
  const val = (x: Sample) => (by === 'speed' || by === 'pace' ? x.v : by === 'hr' ? x.hr : x.alt);
  if (by === 'hr' && hrBounds) {
    const z = (h: number) => { for (let i = 5; i >= 1; i--) if (h >= hrBounds[i - 1]) return i; return 0; };
    return { colors: s.map(x => (x.hr == null ? null : COLOR_SCALE[Math.max(0, z(x.hr) - 1)])), legend: [1, 2, 3, 4, 5].map(i => ({ color: COLOR_SCALE[i - 1], label: `Z${i}` })) };
  }
  const vs = s.map(val).filter((x): x is number => x != null && isFinite(x)).sort((a, b) => a - b);
  if (vs.length < 5) return { colors: s.map(() => null), legend: [] };
  const q = [0.2, 0.4, 0.6, 0.8].map(p => vs[Math.floor(p * (vs.length - 1))]);
  const bin = (v: number) => q.filter(t => v > t).length;
  const fmt = (v: number) => (by === 'pace' ? (v > 0.3 ? `${Math.floor(1000 / v / 60)}:${String(Math.round((1000 / v) % 60)).padStart(2, '0')}` : '–') : by === 'speed' ? (v * 3.6).toFixed(1) : `${Math.round(v)}`);
  const edges = [vs[0], ...q, vs[vs.length - 1]];
  const legend = COLOR_SCALE.map((c, i) => ({ color: c, label: `${fmt(edges[i])}–${fmt(edges[i + 1])}` }));
  return { colors: s.map(x => { const v = val(x); return v == null ? null : COLOR_SCALE[bin(v)]; }), legend };
}

interface Props {
  samples: Sample[]; colorBy?: ColorBy; hrBounds?: number[];
  live?: boolean; follow?: boolean; highlight?: number | null; planned?: [number, number][];
  kmMarkers?: boolean; onPick?: (index: number) => void; onMapClick?: (lat: number, lon: number) => void; drawPoints?: [number, number][];
  className?: string; zones?: { lat: number; lon: number; radiusM: number }[];
}

export function MapView(p: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const [mode, setMode] = useState<'loading' | 'map' | 'svg'>('loading');
  const pts = useMemo(() => p.samples.map((s, i) => ({ s, i })).filter(x => x.s.lat != null && x.s.lon != null), [p.samples]);
  const { colors } = useMemo(() => segmentColors(p.samples, p.colorBy ?? 'none', p.hrBounds), [p.samples, p.colorBy, p.hrBounds]);
  const cb = useRef(p); cb.current = p;

  useEffect(() => {
    let dead = false;
    loadMapLibre().then(ml => {
      if (dead || !el.current) return;
      const first = pts[0]?.s ?? (p.drawPoints?.[0] ? { lat: p.drawPoints[0][0], lon: p.drawPoints[0][1] } : (p.planned?.[0] ? { lat: p.planned[0][0], lon: p.planned[0][1] } : { lat: 52.37, lon: 4.9 }));
      const m = new ml.Map({ container: el.current, style: STYLE, center: [first.lon, first.lat], zoom: pts.length || p.planned?.length ? 14 : 11, attributionControl: { compact: true } });
      m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
      m.on('load', () => { if (!dead) { map.current = m; setMode('map'); draw(); } });
      m.on('error', (e: any) => { if (!map.current && /style|tile/i.test(String(e?.error?.message ?? ''))) setMode('svg'); });
      m.on('click', (e: any) => {
        const c = cb.current;
        if (c.onMapClick) return c.onMapClick(e.lngLat.lat, e.lngLat.lng);
        if (c.onPick) { let bi = -1, bd = Infinity; for (const x of pts) { const d = (x.s.lat! - e.lngLat.lat) ** 2 + (x.s.lon! - e.lngLat.lng) ** 2; if (d < bd) { bd = d; bi = x.i; } } if (bi >= 0) c.onPick(bi); }
      });
    }).catch(() => !dead && setMode('svg'));
    return () => { dead = true; try { map.current?.remove(); } catch { /* ignore */ } map.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = () => {
    const m = map.current; if (!m) return;
    const c = cb.current;
    const feats: any[] = [];
    for (let k = 1; k < pts.length; k++) feats.push({ type: 'Feature', properties: { c: colors[pts[k].i] ?? '#8ED1FC' }, geometry: { type: 'LineString', coordinates: [[pts[k - 1].s.lon, pts[k - 1].s.lat], [pts[k].s.lon, pts[k].s.lat]] } });
    const point = (s: Sample | undefined, kind: string) => (s ? [{ type: 'Feature', properties: { k: kind }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } }] : []);
    const km: any[] = [];
    if (c.kmMarkers) { let next = 1000; for (const x of pts) if ((x.s.d ?? 0) >= next) { km.push({ type: 'Feature', properties: { k: 'km', label: String(next / 1000) }, geometry: { type: 'Point', coordinates: [x.s.lon, x.s.lat] } }); next += 1000; } }
    const hl = c.highlight != null ? p.samples[c.highlight] : undefined;
    const marks = [...point(pts[0]?.s, 'start'), ...(c.live ? [] : point(pts[pts.length - 1]?.s, 'end')), ...(c.live ? point(pts[pts.length - 1]?.s, 'me') : []), ...km, ...(hl?.lat != null ? point(hl, 'hl') : [])];
    const planned = c.planned?.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.planned.map(([a, b]) => [b, a]) } }] : [];
    const drawn = c.drawPoints?.length ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.drawPoints.map(([a, b]) => [b, a]) } }, ...c.drawPoints.map(([a, b]) => ({ type: 'Feature', properties: { k: 'wp' }, geometry: { type: 'Point', coordinates: [b, a] } }))] : [];
    const zones = (c.zones ?? []).map(z => ({ type: 'Feature', properties: { r: z.radiusM }, geometry: { type: 'Point', coordinates: [z.lon, z.lat] } }));
    const set = (id: string, data: any[], add: () => void) => { const src = m.getSource(id); const fc = { type: 'FeatureCollection', features: data }; if (src) src.setData(fc); else { m.addSource(id, { type: 'geojson', data: fc }); add(); } };
    set('planned', [...planned, ...drawn], () => {
      m.addLayer({ id: 'planned', type: 'line', source: 'planned', filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#ffffff', 'line-width': 4, 'line-opacity': 0.55, 'line-dasharray': [2, 1.5] } });
      m.addLayer({ id: 'wp', type: 'circle', source: 'planned', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#fff', 'circle-stroke-color': '#0a0a0a', 'circle-stroke-width': 2 } });
    });
    set('route', feats, () => m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 5 } }));
    set('zones', zones, () => m.addLayer({ id: 'zones', type: 'circle', source: 'zones', paint: { 'circle-radius': 18, 'circle-color': '#ff6b6b', 'circle-opacity': 0.18, 'circle-stroke-color': '#ff6b6b', 'circle-stroke-width': 1 } }));
    set('marks', marks, () => {
      m.addLayer({ id: 'marks', type: 'circle', source: 'marks', paint: {
        'circle-radius': ['match', ['get', 'k'], 'me', 8, 'hl', 7, 'km', 9, 6],
        'circle-color': ['match', ['get', 'k'], 'start', '#6ee7a0', 'end', '#f56565', 'me', '#8ED1FC', 'hl', '#ffffff', 'km', '#0a0a0a', '#fff'],
        'circle-stroke-color': ['match', ['get', 'k'], 'km', '#8ED1FC', '#0a0a0a'], 'circle-stroke-width': 2 } });
      m.addLayer({ id: 'km-label', type: 'symbol', source: 'marks', filter: ['==', ['get', 'k'], 'km'], layout: { 'text-field': ['get', 'label'], 'text-size': 10, 'text-font': ['Noto Sans Bold'] }, paint: { 'text-color': '#8ED1FC' } });
    });
  };

  // redraw on data change; fit or follow
  const fitted = useRef(false);
  useEffect(() => {
    const m = map.current; if (!m || mode !== 'map') return;
    draw();
    const last = pts[pts.length - 1]?.s;
    if (p.live && p.follow && last) m.easeTo({ center: [last.lon, last.lat], duration: 600 });
    else if (!fitted.current && (pts.length > 1 || (p.planned?.length ?? 0) > 1)) {
      const all = [...pts.map(x => [x.s.lon!, x.s.lat!]), ...(p.planned ?? []).map(([a, b]) => [b, a])];
      const lons = all.map(x => x[0]), lats = all.map(x => x[1]);
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, duration: 0 }); fitted.current = true;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, p.samples, colors, p.highlight, p.planned, p.drawPoints, p.follow, p.zones]);

  if (mode === 'svg') return <RouteSketch {...p} colors={colors} />;
  return (
    <div className={cx('relative overflow-hidden rounded-[22px] border border-line bg-graphite', p.className ?? 'h-72')}>
      <div ref={el} className="absolute inset-0" />
      {mode === 'loading' && <div className="absolute inset-0 grid place-items-center text-[12px] text-mute">…</div>}
    </div>
  );
}

/** Offline fallback: equirectangular projection of the route in SVG (same colours and markers). */
function RouteSketch({ samples, colors, planned, highlight, onPick, onMapClick, drawPoints, className }: Props & { colors: (string | null)[] }) {
  const { t } = useApp();
  const pts = samples.map((s, i) => ({ s, i })).filter(x => x.s.lat != null);
  const all = [...pts.map(x => [x.s.lat!, x.s.lon!] as [number, number]), ...(planned ?? []), ...(drawPoints ?? [])];
  const W = 320, H = 240;
  if (!all.length) return <div className={cx('rounded-[22px] border border-line bg-graphite grid place-items-center text-[12px] text-mute', className ?? 'h-72')} onClick={() => onMapClick?.(52.37, 4.9)}>GPS…</div>;
  const lats = all.map(p => p[0]), lons = all.map(p => p[1]);
  const kx = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI / 180);
  const spanX = (Math.max(...lons) - Math.min(...lons)) * kx || 1e-4, spanY = Math.max(...lats) - Math.min(...lats) || 1e-4;
  const sc = Math.min((W - 30) / spanX, (H - 30) / spanY);
  const X = (lon: number) => 15 + (lon - Math.min(...lons)) * kx * sc + ((W - 30) - spanX * sc) / 2;
  const Y = (lat: number) => H - 15 - (lat - Math.min(...lats)) * sc - ((H - 30) - spanY * sc) / 2;
  const hl = highlight != null ? samples[highlight] : undefined;
  return (
    <div className={cx('relative rounded-[22px] border border-line bg-[#0f151a] overflow-hidden', className ?? 'h-72')}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" onClick={e => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
        if (onMapClick) { const lon = Math.min(...lons) + (x - 15 - ((W - 30) - spanX * sc) / 2) / (kx * sc); const lat = Math.min(...lats) + (H - 15 - y - ((H - 30) - spanY * sc) / 2) / sc; onMapClick(lat, lon); return; }
        if (onPick) { let bi = -1, bd = Infinity; pts.forEach(p => { const d = (X(p.s.lon!) - x) ** 2 + (Y(p.s.lat!) - y) ** 2; if (d < bd) { bd = d; bi = p.i; } }); if (bi >= 0) onPick(bi); }
      }}>
        {planned && planned.length > 1 && <polyline points={planned.map(([a, b]) => `${X(b)},${Y(a)}`).join(' ')} fill="none" stroke="#fff" strokeOpacity={0.5} strokeDasharray="5 4" strokeWidth={3} />}
        {drawPoints && drawPoints.length > 0 && <><polyline points={drawPoints.map(([a, b]) => `${X(b)},${Y(a)}`).join(' ')} fill="none" stroke="#fff" strokeOpacity={0.6} strokeDasharray="5 4" strokeWidth={3} />{drawPoints.map(([a, b], i) => <circle key={i} cx={X(b)} cy={Y(a)} r={4} fill="#fff" />)}</>}
        {pts.slice(1).map((p, k) => <line key={k} x1={X(pts[k].s.lon!)} y1={Y(pts[k].s.lat!)} x2={X(p.s.lon!)} y2={Y(p.s.lat!)} stroke={colors[p.i] ?? '#8ED1FC'} strokeWidth={4} strokeLinecap="round" />)}
        {pts[0] && <circle cx={X(pts[0].s.lon!)} cy={Y(pts[0].s.lat!)} r={5} fill="#6ee7a0" />}
        {pts.length > 1 && <circle cx={X(pts[pts.length - 1].s.lon!)} cy={Y(pts[pts.length - 1].s.lat!)} r={5} fill="#f56565" />}
        {hl?.lat != null && <circle cx={X(hl.lon!)} cy={Y(hl.lat!)} r={6} fill="#fff" stroke="#0a0a0a" strokeWidth={2} />}
      </svg>
      <div className="absolute left-3 bottom-2 text-[10px] text-white/45">{t('act.map_offline')}</div>
    </div>
  );
}
