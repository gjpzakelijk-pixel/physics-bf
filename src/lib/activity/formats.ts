// File import/export: GPX, TCX, FIT (Garmin & most watches), CSV, and Apple Health export.xml (streamed).
// Parsers are dependency-free and work in the browser and in Node tests.
import { applyPrivacyZones } from './geo';
import type { ActivitySport, DailyMetric, Sample } from './types';

export interface ParsedActivity { sport: ActivitySport; startedAt: string; samples: Sample[]; device?: string; name?: string; calories?: number; distanceM?: number; durationSec?: number; pool?: { lengthM: number; lengths?: number } }

const num = (s?: string | null) => (s == null || s === '' ? undefined : Number(s));
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const inner = (block: string, tag: string) => block.match(new RegExp(`<(?:\\w+:)?${tag}[^>]*>([^<]*)</(?:\\w+:)?${tag}>`))?.[1];

function toSamples(pts: { time?: string; lat?: number; lon?: number; alt?: number; hr?: number; cad?: number; pwr?: number; d?: number; v?: number }[]): { start: string; samples: Sample[] } {
  const withTime = pts.filter(p => p.time);
  const start = withTime[0]?.time ?? new Date().toISOString();
  const t0 = new Date(start).getTime();
  return { start: new Date(t0).toISOString(), samples: withTime.map(p => ({ t: Math.round((new Date(p.time!).getTime() - t0) / 100) / 10, lat: p.lat, lon: p.lon, alt: p.alt, hr: p.hr, cad: p.cad, pwr: p.pwr, d: p.d, v: p.v })) };
}

// ───────── GPX ─────────
export function parseGpx(xml: string): ParsedActivity {
  const pts = [...xml.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)].map(m => ({
    lat: num(attr(m[1], 'lat')), lon: num(attr(m[1], 'lon')), time: inner(m[2], 'time'), alt: num(inner(m[2], 'ele')),
    hr: num(inner(m[2], 'hr')), cad: num(inner(m[2], 'cad')), pwr: num(inner(m[2], 'power') ?? inner(m[2], 'PowerInWatts')),
  }));
  const type = (inner(xml, 'type') ?? '').toLowerCase();
  const { start, samples } = toSamples(pts);
  return { sport: sportFromText(type), startedAt: start, samples, name: inner(xml.replace(/<metadata>[\s\S]*?<\/metadata>/, ''), 'name'), device: attr(xml.match(/<gpx\b[^>]*>/)?.[0] ?? '', 'creator') };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function toGpx(a: { name: string; startedAt: string; sport: string; samples: Sample[] }, zones: { lat: number; lon: number; radiusM: number }[] = []): string {
  const t0 = new Date(a.startedAt).getTime();
  const pts = applyPrivacyZones(a.samples, zones).filter(s => s.lat != null && s.lon != null).map(s =>
    `<trkpt lat="${s.lat}" lon="${s.lon}">${s.alt != null ? `<ele>${s.alt}</ele>` : ''}<time>${new Date(t0 + s.t * 1000).toISOString()}</time>${s.hr || s.cad ? `<extensions><gpxtpx:TrackPointExtension>${s.hr ? `<gpxtpx:hr>${s.hr}</gpxtpx:hr>` : ''}${s.cad ? `<gpxtpx:cad>${s.cad}</gpxtpx:cad>` : ''}</gpxtpx:TrackPointExtension></extensions>` : ''}</trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Physics BF" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">\n<metadata><time>${a.startedAt}</time></metadata>\n<trk><name>${esc(a.name)}</name><type>${esc(a.sport)}</type><trkseg>\n${pts}\n</trkseg></trk></gpx>\n`;
}

export function routeToGpx(name: string, pts: [number, number][]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Physics BF" xmlns="http://www.topografix.com/GPX/1/1"><rte><name>${esc(name)}</name>\n${pts.map(([la, lo]) => `<rtept lat="${la}" lon="${lo}"/>`).join('\n')}\n</rte></gpx>\n`;
}
export function parseGpxRoute(xml: string): [number, number][] {
  const re = /<(?:rtept|trkpt)\b([^>]*)\/?>/g;
  return [...xml.matchAll(re)].map(m => [num(attr(m[1], 'lat'))!, num(attr(m[1], 'lon'))!] as [number, number]).filter(p => isFinite(p[0]) && isFinite(p[1]));
}

// ───────── TCX ─────────
export function parseTcx(xml: string): ParsedActivity {
  const pts = [...xml.matchAll(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g)].map(m => {
    const b = m[1];
    const hrBlock = b.match(/<HeartRateBpm[^>]*>([\s\S]*?)<\/HeartRateBpm>/)?.[1] ?? '';
    return { time: inner(b, 'Time'), lat: num(inner(b, 'LatitudeDegrees')), lon: num(inner(b, 'LongitudeDegrees')), alt: num(inner(b, 'AltitudeMeters')),
      d: num(inner(b, 'DistanceMeters')), hr: num(inner(hrBlock, 'Value')), cad: num(inner(b, 'Cadence') ?? inner(b, 'RunCadence')), pwr: num(inner(b, 'Watts')), v: num(inner(b, 'Speed')) };
  });
  const sport = attr(xml.match(/<Activity\b[^>]*>/)?.[0] ?? '', 'Sport') ?? '';
  const cal = [...xml.matchAll(/<Calories>(\d+)<\/Calories>/g)].reduce((a, m) => a + Number(m[1]), 0);
  const { start, samples } = toSamples(pts);
  return { sport: sportFromText(sport.toLowerCase()), startedAt: start, samples, device: inner(xml.match(/<Creator[\s\S]*?<\/Creator>/)?.[0] ?? '', 'Name'), calories: cal || undefined };
}

export function toTcx(a: { startedAt: string; sport: string; samples: Sample[]; durationSec: number; distanceM: number; calories?: number }, zones: { lat: number; lon: number; radiusM: number }[] = []): string {
  const t0 = new Date(a.startedAt).getTime();
  const sp = a.sport.includes('ride') || a.sport === 'mtb' ? 'Biking' : a.sport.includes('run') ? 'Running' : 'Other';
  const tp = applyPrivacyZones(a.samples, zones).map(s => `<Trackpoint><Time>${new Date(t0 + s.t * 1000).toISOString()}</Time>${s.lat != null ? `<Position><LatitudeDegrees>${s.lat}</LatitudeDegrees><LongitudeDegrees>${s.lon}</LongitudeDegrees></Position>` : ''}${s.alt != null ? `<AltitudeMeters>${s.alt}</AltitudeMeters>` : ''}${s.d != null ? `<DistanceMeters>${s.d}</DistanceMeters>` : ''}${s.hr ? `<HeartRateBpm><Value>${s.hr}</Value></HeartRateBpm>` : ''}${s.cad ? `<Cadence>${s.cad}</Cadence>` : ''}</Trackpoint>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="${sp}"><Id>${a.startedAt}</Id><Lap StartTime="${a.startedAt}"><TotalTimeSeconds>${a.durationSec}</TotalTimeSeconds><DistanceMeters>${a.distanceM}</DistanceMeters>${a.calories ? `<Calories>${a.calories}</Calories>` : ''}<Track>\n${tp}\n</Track></Lap></Activity></Activities></TrainingCenterDatabase>\n`;
}

export function toCsv(a: { startedAt: string; samples: Sample[] }): string {
  const t0 = new Date(a.startedAt).getTime();
  const rows = a.samples.map(s => [new Date(t0 + s.t * 1000).toISOString(), s.t, s.lat ?? '', s.lon ?? '', s.alt ?? '', s.d ?? '', s.v ?? '', s.hr ?? '', s.cad ?? '', s.pwr ?? ''].join(','));
  return ['time,elapsed_s,lat,lon,alt_m,distance_m,speed_mps,hr_bpm,cadence,power_w', ...rows].join('\n') + '\n';
}

/** CSV import: needs at least a time or elapsed column; optional lat/lon/alt/hr/cadence/power/distance. */
export function parseCsv(text: string): ParsedActivity {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head.toLowerCase().split(/[,;]/).map(c => c.trim());
  const ix = (...names: string[]) => cols.findIndex(c => names.some(n => c.startsWith(n)));
  const iT = ix('time', 'timestamp'), iE = ix('elapsed'), iLa = ix('lat'), iLo = ix('lon', 'lng'), iA = ix('alt', 'ele'), iH = ix('hr', 'heart'), iC = ix('cad'), iP = ix('power', 'watt'), iD = ix('distance');
  const base = iT >= 0 ? new Date(lines[0].split(/[,;]/)[iT]).getTime() : Date.now();
  const samples: Sample[] = lines.map(l => {
    const c = l.split(/[,;]/); const g = (i: number) => (i >= 0 && c[i] !== '' ? Number(c[i]) : undefined);
    const t = iE >= 0 ? Number(c[iE]) : (new Date(c[iT]).getTime() - base) / 1000;
    return { t, lat: g(iLa), lon: g(iLo), alt: g(iA), hr: g(iH), cad: g(iC), pwr: g(iP), d: g(iD) };
  }).filter(s => isFinite(s.t));
  return { sport: 'other', startedAt: new Date(base).toISOString(), samples };
}

// ───────── FIT (binary, Garmin/COROS/Wahoo/Polar/Suunto exports) ─────────
const FIT_EPOCH = 631065600;
const FIT_SPORT: Record<number, ActivitySport> = { 1: 'run', 2: 'ride', 4: 'gym', 5: 'swim_pool', 11: 'walk', 15: 'row', 17: 'hike', 47: 'boxing', 41: 'kickboxing' };

export function parseFit(buf: ArrayBuffer): ParsedActivity {
  const v = new DataView(buf);
  const hdr = v.getUint8(0);
  if (String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') throw new Error('Not a FIT file');
  const dataEnd = hdr + v.getUint32(4, true);
  let p = hdr;
  const defs: Record<number, { global: number; little: boolean; fields: { num: number; size: number; base: number }[]; devSize: number }> = {};
  const records: Sample[] = [];
  let sport: ActivitySport = 'other', subSport = 0, lastTs = 0, firstTs = 0, device: string | undefined, calories: number | undefined, distanceM: number | undefined, durationSec: number | undefined;
  let poolLen: number | undefined, lengths = 0;
  const readVal = (off: number, size: number, base: number, little: boolean): number | undefined => {
    const bt = base & 0x1f;
    switch (bt) {
      case 0x00: case 0x02: case 0x0a: { const x = v.getUint8(off); return x === 0xff && bt !== 0x0a ? undefined : bt === 0x0a && x === 0 ? undefined : x; }
      case 0x01: { const x = v.getInt8(off); return x === 0x7f ? undefined : x; }
      case 0x03: { const x = v.getInt16(off, little); return x === 0x7fff ? undefined : x; }
      case 0x04: case 0x0b: { const x = v.getUint16(off, little); return (bt === 0x04 && x === 0xffff) || (bt === 0x0b && x === 0) ? undefined : x; }
      case 0x05: { const x = v.getInt32(off, little); return x === 0x7fffffff ? undefined : x; }
      case 0x06: case 0x0c: { const x = v.getUint32(off, little); return (bt === 0x06 && x === 0xffffffff) || (bt === 0x0c && x === 0) ? undefined : x; }
      case 0x08: { const x = v.getFloat32(off, little); return isFinite(x) ? x : undefined; }
      default: return size === 1 ? v.getUint8(off) : undefined;
    }
  };
  while (p < dataEnd && p < buf.byteLength) {
    const h = v.getUint8(p++);
    if (h & 0x80) { // compressed timestamp data message
      const local = (h >> 5) & 0x3, off = h & 0x1f;
      let ts = (lastTs & ~0x1f) + off; if (off < (lastTs & 0x1f)) ts += 0x20; lastTs = ts;
      const d = defs[local]; if (!d) break;
      const vals: Record<number, number | undefined> = { 253: ts };
      for (const f of d.fields) { vals[f.num] = readVal(p, f.size, f.base, d.little); p += f.size; }
      p += d.devSize; handle(d.global, vals);
      continue;
    }
    const local = h & 0x0f;
    if (h & 0x40) { // definition
      p++; const little = v.getUint8(p++) === 0; const global = v.getUint16(p, little); p += 2; const n = v.getUint8(p++);
      const fields = []; for (let i = 0; i < n; i++) { fields.push({ num: v.getUint8(p), size: v.getUint8(p + 1), base: v.getUint8(p + 2) }); p += 3; }
      let devSize = 0; if (h & 0x20) { const nd = v.getUint8(p++); for (let i = 0; i < nd; i++) { devSize += v.getUint8(p + 1); p += 3; } }
      defs[local] = { global, little, fields, devSize };
    } else {
      const d = defs[local]; if (!d) break;
      const vals: Record<number, number | undefined> = {};
      for (const f of d.fields) { vals[f.num] = f.size <= 4 || f.base === 0x89 ? readVal(p, f.size, f.base, d.little) : undefined; p += f.size; }
      p += d.devSize;
      if (vals[253] != null) lastTs = vals[253]!;
      handle(d.global, vals);
    }
  }
  function handle(g: number, x: Record<number, number | undefined>) {
    if (g === 20) { // record
      const ts = x[253]; if (ts == null) return;
      if (!firstTs) firstTs = ts;
      const semi = 180 / 2 ** 31;
      const alt = x[78] ?? x[2];
      records.push({ t: ts - firstTs, lat: x[0] != null ? x[0] * semi : undefined, lon: x[1] != null ? x[1] * semi : undefined,
        alt: alt != null ? alt / 5 - 500 : undefined, hr: x[3], cad: x[4], d: x[5] != null ? x[5] / 100 : undefined, v: (x[73] ?? x[6]) != null ? (x[73] ?? x[6])! / 1000 : undefined, pwr: x[7] });
    } else if (g === 18) { // session
      if (x[5] != null) sport = FIT_SPORT[x[5]] ?? 'other';
      subSport = x[6] ?? 0;
      if (x[11] != null) calories = x[11];
      if (x[9] != null) distanceM = x[9] / 100;
      if (x[7] != null) durationSec = Math.round(x[7] / 1000);
      if (x[44] != null) poolLen = x[44] / 100;
      if (!firstTs && x[2] != null) firstTs = x[2];
    } else if (g === 101) { lengths++; } // swim length
    else if (g === 0 && x[1] != null) { device = x[1] === 1 ? 'Garmin' : x[1] === 294 ? 'COROS' : x[1] === 123 ? 'Polar' : x[1] === 32 ? 'Wahoo' : x[1] === 23 ? 'Suunto' : `FIT device ${x[1]}`; }
  }
  let sp = sport as ActivitySport;
  if (sp === 'swim_pool' && subSport === 18) sp = 'swim_open';
  if (sp === 'ride' && (subSport === 6 || subSport === 58)) sp = 'indoor_ride';
  if (sp === 'run' && subSport === 3) sp = 'trail_run';
  if (sp === 'ride' && subSport === 8) sp = 'mtb';
  return { sport: sp, startedAt: new Date((firstTs + FIT_EPOCH) * 1000).toISOString(), samples: records, device, calories, distanceM, durationSec,
    pool: poolLen ? { lengthM: poolLen, lengths: lengths || undefined } : undefined };
}

export function sportFromText(s: string): ActivitySport {
  s = s.toLowerCase();
  if (/trail/.test(s)) return 'trail_run';
  if (/run|hardlo|running/.test(s)) return 'run';
  if (/mountain|mtb/.test(s)) return 'mtb';
  if (/virtual|indoor/.test(s)) return 'indoor_ride';
  if (/bik|cycl|ride|fiets/.test(s)) return 'ride';
  if (/hik/.test(s)) return 'hike';
  if (/walk|wandel/.test(s)) return 'walk';
  if (/swim|zwem/.test(s)) return /open/.test(s) ? 'swim_open' : 'swim_pool';
  if (/box/.test(s)) return 'boxing';
  if (/row|roei/.test(s)) return 'row';
  return 'other';
}

// ───────── Apple Health export.xml (streamed; only daily aggregates are kept) ─────────
export interface AppleWorkout { sport: ActivitySport; startedAt: string; durationSec: number; distanceM?: number; calories?: number; avgHr?: number; maxHr?: number; device?: string; routeFile?: string }
export interface AppleHealthResult { metrics: DailyMetric[]; workouts: AppleWorkout[]; records: number }

const AH: Record<string, { type: DailyMetric['type']; agg: 'sum' | 'avg' | 'last'; unit: string; scale?: number }> = {
  HKQuantityTypeIdentifierStepCount: { type: 'steps', agg: 'sum', unit: 'steps' },
  HKQuantityTypeIdentifierDistanceWalkingRunning: { type: 'distance', agg: 'sum', unit: 'm', scale: 1000 },
  HKQuantityTypeIdentifierAppleExerciseTime: { type: 'active_min', agg: 'sum', unit: 'min' },
  HKQuantityTypeIdentifierActiveEnergyBurned: { type: 'active_kcal', agg: 'sum', unit: 'kcal' },
  HKQuantityTypeIdentifierRestingHeartRate: { type: 'resting_hr', agg: 'avg', unit: 'bpm' },
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: { type: 'hrv', agg: 'avg', unit: 'ms' },
  HKQuantityTypeIdentifierBodyMass: { type: 'weight', agg: 'last', unit: 'kg' },
  HKQuantityTypeIdentifierBodyFatPercentage: { type: 'body_fat', agg: 'last', unit: '%', scale: 100 },
  HKQuantityTypeIdentifierRespiratoryRate: { type: 'resp_rate', agg: 'avg', unit: '/min' },
  HKQuantityTypeIdentifierOxygenSaturation: { type: 'spo2', agg: 'avg', unit: '%', scale: 100 },
  HKQuantityTypeIdentifierVO2Max: { type: 'vo2max', agg: 'last', unit: 'ml/kg/min' },
};
const AH_WORKOUT: Record<string, ActivitySport> = { Running: 'run', Walking: 'walk', Cycling: 'ride', Hiking: 'hike', Swimming: 'swim_pool', Boxing: 'boxing', Kickboxing: 'kickboxing', MartialArts: 'mma', Rowing: 'row', TraditionalStrengthTraining: 'gym', FunctionalStrengthTraining: 'gym', HighIntensityIntervalTraining: 'outdoor_intervals' };

/** Parse a date like "2026-12-01 07:31:02 +0100" → { day: local date, min: local minutes since midnight, ms }. */
function ahDate(s: string) {
  const m = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})$/);
  if (!m) return null;
  const iso = `${m[1]}T${m[2]}:${m[3]}:${m[4]}${m[5].slice(0, 3)}:${m[5].slice(3)}`;
  return { day: m[1], min: +m[2] * 60 + +m[3], ms: new Date(iso).getTime(), iso: new Date(iso).toISOString() };
}

export class AppleHealthParser {
  private agg = new Map<string, { sum: number; n: number; last: number; lastAt: number }>();
  private sleep = new Map<string, { asleep: number; deep: number; rem: number; core: number; start: number; end: number }>();
  private workouts: AppleWorkout[] = [];
  private cur: AppleWorkout | null = null;
  private buf = '';
  records = 0;
  constructor(private sinceDay: string) {}
  push(chunk: string) {
    this.buf += chunk;
    let i: number;
    while ((i = this.buf.indexOf('>')) >= 0) { const tag = this.buf.slice(0, i + 1); this.buf = this.buf.slice(i + 1); this.tag(tag.slice(tag.indexOf('<'))); }
  }
  private tag(t: string) {
    if (t.startsWith('<Record ')) {
      const type = attr(t, 'type')!; const start = ahDate(attr(t, 'startDate') ?? ''); if (!start || start.day < this.sinceDay) return;
      this.records++;
      if (type === 'HKCategoryTypeIdentifierSleepAnalysis') {
        const end = ahDate(attr(t, 'endDate') ?? ''); const val = attr(t, 'value') ?? ''; if (!end || /InBed|Awake/.test(val)) return;
        const mins = (end.ms - start.ms) / 60000; if (mins <= 0 || mins > 16 * 60) return;
        const key = end.day;
        const s = this.sleep.get(key) ?? { asleep: 0, deep: 0, rem: 0, core: 0, start: Infinity, end: 0 };
        s.asleep += mins; if (/Deep/.test(val)) s.deep += mins; if (/REM/.test(val)) s.rem += mins; if (/Core/.test(val)) s.core += mins;
        s.start = Math.min(s.start, start.ms); s.end = Math.max(s.end, end.ms); this.sleep.set(key, s);
        return;
      }
      const def = AH[type]; if (!def) return;
      const v = Number(attr(t, 'value')); if (!isFinite(v)) return;
      const k = `${start.day}|${def.type}`;
      const a = this.agg.get(k) ?? { sum: 0, n: 0, last: 0, lastAt: 0 };
      a.sum += v; a.n++; if (start.ms >= a.lastAt) { a.last = v; a.lastAt = start.ms; }
      this.agg.set(k, a);
    } else if (t.startsWith('<Workout ')) {
      const start = ahDate(attr(t, 'startDate') ?? ''); if (!start || start.day < this.sinceDay) { this.cur = null; return; }
      const kind = (attr(t, 'workoutActivityType') ?? '').replace('HKWorkoutActivityType', '');
      const dur = Number(attr(t, 'duration')), unit = attr(t, 'durationUnit');
      this.cur = { sport: AH_WORKOUT[kind] ?? 'other', startedAt: start.iso, durationSec: Math.round(unit === 'min' ? dur * 60 : unit === 'h' ? dur * 3600 : dur), device: attr(t, 'sourceName') };
      const dist = Number(attr(t, 'totalDistance')); if (isFinite(dist) && dist > 0) this.cur.distanceM = Math.round(attr(t, 'totalDistanceUnit') === 'km' ? dist * 1000 : attr(t, 'totalDistanceUnit') === 'mi' ? dist * 1609.34 : dist);
      const kcal = Number(attr(t, 'totalEnergyBurned')); if (isFinite(kcal) && kcal > 0) this.cur.calories = Math.round(kcal);
      if (t.endsWith('/>')) { this.workouts.push(this.cur); this.cur = null; }
    } else if (this.cur && t.startsWith('<WorkoutStatistics ')) {
      const type = attr(t, 'type');
      if (type === 'HKQuantityTypeIdentifierHeartRate') { this.cur.avgHr = Math.round(Number(attr(t, 'average'))) || undefined; this.cur.maxHr = Math.round(Number(attr(t, 'maximum'))) || undefined; }
      if (!this.cur.distanceM && /Distance/.test(type ?? '')) { const s = Number(attr(t, 'sum')); const u = attr(t, 'unit'); if (s > 0) this.cur.distanceM = Math.round(u === 'km' ? s * 1000 : u === 'mi' ? s * 1609.34 : s); }
      if (!this.cur.calories && type === 'HKQuantityTypeIdentifierActiveEnergyBurned') { const s = Number(attr(t, 'sum')); if (s > 0) this.cur.calories = Math.round(s); }
    } else if (this.cur && t.startsWith('<FileReference ')) {
      this.cur.routeFile = attr(t, 'path');
    } else if (this.cur && t.startsWith('</Workout>')) { this.workouts.push(this.cur); this.cur = null; }
  }
  result(): AppleHealthResult {
    const metrics: DailyMetric[] = [];
    for (const [k, a] of this.agg) {
      const [day, type] = k.split('|') as [string, DailyMetric['type']];
      const def = Object.values(AH).find(d => d.type === type)!;
      const raw = def.agg === 'sum' ? a.sum : def.agg === 'avg' ? a.sum / a.n : a.last;
      metrics.push({ id: `ah-${day}-${type}`, date: day, type, value: Math.round(raw * (def.scale ?? 1) * 10) / 10, unit: def.unit, source: 'apple_health', quality: 'imported' });
    }
    for (const [day, s] of this.sleep) {
      const push = (type: DailyMetric['type'], value: number, unit: string, quality: DailyMetric['quality'] = 'imported') => metrics.push({ id: `ah-${day}-${type}`, date: day, type, value: Math.round(value), unit, source: 'apple_health', quality });
      push('sleep_min', s.asleep, 'min');
      if (s.deep) push('sleep_deep_min', s.deep, 'min', 'estimated');
      if (s.rem) push('sleep_rem_min', s.rem, 'min', 'estimated');
      if (s.core) push('sleep_core_min', s.core, 'min', 'estimated');
      const local = (ms: number, ref: string) => { const d = new Date(ms); return Math.round((d.getTime() - new Date(ref + 'T00:00:00').getTime()) / 60000); };
      if (isFinite(s.start)) push('bedtime', local(s.start, day), 'min'); // minutes relative to midnight of the wake day (negative = evening before)
      push('waketime', local(s.end, day), 'min');
    }
    return { metrics, workouts: this.workouts, records: this.records };
  }
}
