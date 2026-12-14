// App-wide heart-rate connection (one strap, shared by the live tracker, round timer and devices page).
import { bleSupported, connectHeartRate, type HrConnection } from '@/lib/activity/ble';

type Listener = () => void;
const state = { bpm: null as number | null, at: 0, status: 'idle' as 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error', name: '', battery: undefined as number | undefined, error: '' };
let conn: HrConnection | null = null;
const listeners = new Set<Listener>();
type Snap = Omit<typeof state, 'at'>;
let snap: Snap = { ...state };
const sameSnap = (a: Snap, b: Snap) => a.bpm === b.bpm && a.status === b.status && a.name === b.name && a.battery === b.battery && a.error === b.error;
/** Stable snapshot for useSyncExternalStore: a new object only when something visible changed (stale bpm >5 s shows as null). */
function current(): Snap {
  const next: Snap = { bpm: state.bpm != null && Date.now() - state.at < 5000 ? state.bpm : null, status: state.status, name: state.name, battery: state.battery, error: state.error };
  if (!sameSnap(snap, next)) snap = next;
  return snap;
}
const emit = () => listeners.forEach(l => l());
// Re-check staleness so a silent strap shows '--' instead of a frozen number.
if (typeof window !== 'undefined') setInterval(() => { if (state.bpm != null && listeners.size) emit(); }, 2000);

export const hrHub = {
  supported: bleSupported,
  get: current,
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
  async connect(saved?: any) {
    state.status = 'connecting'; state.error = ''; emit();
    try {
      conn = await connectHeartRate(bpm => { state.bpm = bpm; state.at = Date.now(); emit(); }, s => { state.status = s; if (s === 'connected') { state.battery = conn?.battery; } emit(); }, saved);
      state.name = conn.name; state.battery = conn.battery; state.status = 'connected'; emit();
    } catch (e) {
      state.status = 'error'; state.error = e instanceof Error ? e.message : String(e); emit();
    }
  },
  id: () => conn?.id,
  lastAt: () => state.at,
  disconnect() { conn?.disconnect(); conn = null; state.status = 'disconnected'; state.bpm = null; emit(); },
};
