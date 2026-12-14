// App-wide store for Bluetooth sports sensors besides the heart-rate strap (power meter, speed/cadence, smart trainer,
// scale). Several can be connected at once; each keeps its own status, battery and "last data" time.
// Values older than 4 s are reported as missing — never carried forward or invented.
import { bleSupported } from '@/lib/activity/ble';
import { connectSensor, permittedDevices, type SensorConnection, type SensorKind, type SensorReading } from '@/lib/activity/sensors';

type Status = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';
export interface SensorInfo { kind: SensorKind; status: Status; name: string; battery?: number; lastAt: number; last: SensorReading; error: string }
interface Snap { sensors: SensorInfo[]; pwr: number | null; cad: number | null; speed: number | null }

const conns = new Map<SensorKind, SensorConnection>();
const info = new Map<SensorKind, SensorInfo>();
const listeners = new Set<() => void>();
let snap: Snap = { sensors: [], pwr: null, cad: null, speed: null };
let onWeight: ((kg: number, device: string) => void) | null = null;
let lastWeight = { kg: 0, at: 0 };

const fresh = (k: SensorKind, f: keyof SensorReading) => { const i = info.get(k); return i && Date.now() - i.lastAt < 4000 ? (i.last[f] as number | undefined) ?? null : null; };
function rebuild() {
  const pick = (f: 'pwr' | 'cad' | 'speedKmh', order: SensorKind[]) => { for (const k of order) { const v = fresh(k, f); if (v != null) return v; } return null; };
  snap = { sensors: [...info.values()].map(x => ({ ...x })), pwr: pick('pwr', ['power', 'ftms']), cad: pick('cad', ['power', 'csc', 'ftms']), speed: pick('speedKmh', ['csc', 'ftms', 'power']) };
  listeners.forEach(l => l());
}
if (typeof window !== 'undefined') setInterval(() => { if (info.size && listeners.size) rebuild(); }, 1500);

const set = (k: SensorKind, p: Partial<SensorInfo>) => { info.set(k, { kind: k, status: 'idle', name: '', lastAt: 0, last: {}, error: '', ...info.get(k), ...p }); rebuild(); };

export const sensorHub = {
  supported: bleSupported,
  get: () => snap,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  onWeight(cb: ((kg: number, device: string) => void) | null) { onWeight = cb; },
  async connect(kind: SensorKind, wheelM?: number, device?: any) {
    set(kind, { status: 'connecting', error: '' });
    try {
      const c = await connectSensor(kind, r => {
        set(kind, { last: { ...info.get(kind)?.last, ...r }, lastAt: Date.now() });
        if (r.weightKg != null && onWeight && !(Math.abs(r.weightKg - lastWeight.kg) < 0.05 && Date.now() - lastWeight.at < 120000)) { lastWeight = { kg: r.weightKg, at: Date.now() }; onWeight(r.weightKg, info.get(kind)?.name ?? 'scale'); }
      }, s => set(kind, { status: s, battery: conns.get(kind)?.battery }), wheelM, device);
      conns.set(kind, c);
      set(kind, { status: 'connected', name: c.name, battery: c.battery });
      return c;
    } catch (e) {
      set(kind, { status: 'error', error: e instanceof Error ? e.message : String(e) });
      return null;
    }
  },
  disconnect(kind: SensorKind) { conns.get(kind)?.disconnect(); conns.delete(kind); set(kind, { status: 'disconnected' }); },
  /** Reconnect sensors the user allowed before (Chrome exposes them via getDevices; elsewhere this finds nothing). */
  async reconnectSaved(saved: { kind: string; name: string; id?: string }[], wheelM?: number) {
    const devs = await permittedDevices();
    let n = 0;
    for (const s of saved) {
      const d = devs.find(x => (s.id && x.id === s.id) || x.name === s.name);
      if (d && !conns.has(s.kind as SensorKind)) { if (await sensorHub.connect(s.kind as SensorKind, wheelM, d)) n++; }
    }
    return n;
  },
};
