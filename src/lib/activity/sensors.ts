// Bluetooth Low Energy sports sensors via official Bluetooth SIG GATT profiles (no vendor SDKs, no fake data):
//   Cycling Power (0x1818 / 0x2A63), Cycling Speed & Cadence (0x1816 / 0x2A5B),
//   Fitness Machine – Indoor Bike Data (0x1826 / 0x2AD2), Weight Scale (0x181D / 0x2A9D), Battery (0x180F).
// Works where the browser supports Web Bluetooth (Chrome/Edge on Android, Windows, macOS, ChromeOS) — not iOS Safari.

export type SensorKind = 'power' | 'csc' | 'ftms' | 'scale';
export const SENSOR_SERVICE: Record<SensorKind, string> = { power: 'cycling_power', csc: 'cycling_speed_and_cadence', ftms: 'fitness_machine', scale: 'weight_scale' };
export const SENSOR_CHAR: Record<SensorKind, string> = { power: 'cycling_power_measurement', csc: 'csc_measurement', ftms: 'indoor_bike_data', scale: 'weight_measurement' };

export interface SensorReading { pwr?: number; cad?: number; speedKmh?: number; weightKg?: number; final?: boolean }

/** Cycling Power Measurement: instantaneous power (sint16, W); crank revolution data (bit 5) gives cadence. */
export function parseCyclingPower(v: DataView) {
  const flags = v.getUint16(0, true);
  const power = v.getInt16(2, true);
  let i = 4;
  if (flags & 0x01) i += 1;            // pedal power balance
  if (flags & 0x04) i += 2;            // accumulated torque
  let wheel: { revs: number; time: number } | undefined, crank: { revs: number; time: number } | undefined;
  if (flags & 0x10) { wheel = { revs: v.getUint32(i, true), time: v.getUint16(i + 4, true) / 2048 }; i += 6; }
  if (flags & 0x20) { crank = { revs: v.getUint16(i, true), time: v.getUint16(i + 2, true) / 1024 }; i += 4; }
  return { power, wheel, crank };
}

/** CSC Measurement: cumulative wheel revolutions (uint32, 1/1024 s) and crank revolutions (uint16, 1/1024 s). */
export function parseCsc(v: DataView) {
  const flags = v.getUint8(0);
  let i = 1;
  let wheel: { revs: number; time: number } | undefined, crank: { revs: number; time: number } | undefined;
  if (flags & 0x01) { wheel = { revs: v.getUint32(i, true), time: v.getUint16(i + 4, true) / 1024 }; i += 6; }
  if (flags & 0x02) { crank = { revs: v.getUint16(i, true), time: v.getUint16(i + 2, true) / 1024 }; i += 4; }
  return { wheel, crank };
}

/** Indoor Bike Data (FTMS). Bit 0 = "more data" (instantaneous speed absent when set). */
export function parseIndoorBike(v: DataView): SensorReading {
  const flags = v.getUint16(0, true);
  let i = 2;
  const r: SensorReading = {};
  if (!(flags & 0x0001)) { r.speedKmh = v.getUint16(i, true) / 100; i += 2; }
  if (flags & 0x0002) i += 2;                                  // average speed
  if (flags & 0x0004) { r.cad = Math.round(v.getUint16(i, true) / 2); i += 2; }
  if (flags & 0x0008) i += 2;                                  // average cadence
  if (flags & 0x0010) i += 3;                                  // total distance (uint24)
  if (flags & 0x0020) i += 2;                                  // resistance level
  if (flags & 0x0040) { r.pwr = v.getInt16(i, true); i += 2; }
  return r;
}

/** Weight Measurement: SI (0.005 kg) or imperial (0.01 lb). Value 0xFFFF = measurement unsuccessful. */
export function parseWeight(v: DataView): number | undefined {
  const flags = v.getUint8(0);
  const raw = v.getUint16(1, true);
  if (raw === 0xffff) return undefined;
  return flags & 0x01 ? Math.round(raw * 0.01 * 0.45359237 * 10) / 10 : Math.round(raw * 0.005 * 10) / 10;
}

/** Turns cumulative revolution counters into rates, handling 16-bit roll-over. */
export class RevCounter {
  private last?: { revs: number; time: number };
  constructor(private revBits: 16 | 32, private timeRoll = 64) {}
  /** Returns revolutions per minute, 0 when stopped, undefined when there is not enough data yet. */
  rpm(x: { revs: number; time: number }): number | undefined {
    const prev = this.last; this.last = x;
    if (!prev) return undefined;
    const dr = this.revBits === 16 ? (x.revs - prev.revs + 65536) % 65536 : x.revs - prev.revs;
    const dt = (x.time - prev.time + this.timeRoll) % this.timeRoll;
    if (dr === 0 && dt === 0) return undefined; // duplicate notification
    if (dt === 0 || dr < 0) return 0;
    return (dr / dt) * 60;
  }
}

export interface SensorConnection { kind: SensorKind; name: string; id?: string; battery?: number; disconnect(): void }

/** Connect one sensor. `device` may come from navigator.bluetooth.getDevices() for reconnecting a saved sensor. */
export async function connectSensor(kind: SensorKind, onData: (r: SensorReading) => void, onState: (s: 'connected' | 'reconnecting' | 'disconnected') => void,
  wheelCircumferenceM = 2.105, device?: any): Promise<SensorConnection> {
  const bt = (navigator as any).bluetooth;
  if (!bt) throw new Error('unsupported');
  const dev = device ?? await bt.requestDevice({ filters: [{ services: [SENSOR_SERVICE[kind]] }], optionalServices: ['battery_service'] });
  let stopped = false, battery: number | undefined;
  const wheel = new RevCounter(32), crank = new RevCounter(16);
  const wheelP = new RevCounter(32, 32), crankP = new RevCounter(16);
  const handle = (v: DataView) => {
    if (kind === 'power') {
      const p = parseCyclingPower(v);
      const cad = p.crank ? crankP.rpm(p.crank) : undefined;
      const wr = p.wheel ? wheelP.rpm(p.wheel) : undefined;
      onData({ pwr: p.power >= 0 && p.power < 3000 ? p.power : undefined, cad: cad != null && cad < 250 ? Math.round(cad) : undefined, speedKmh: wr != null ? Math.round(wr * wheelCircumferenceM * 0.06 * 10) / 10 : undefined });
    } else if (kind === 'csc') {
      const p = parseCsc(v);
      const cad = p.crank ? crank.rpm(p.crank) : undefined;
      const wr = p.wheel ? wheel.rpm(p.wheel) : undefined;
      onData({ cad: cad != null && cad < 250 ? Math.round(cad) : undefined, speedKmh: wr != null ? Math.round(wr * wheelCircumferenceM * 0.06 * 10) / 10 : undefined });
    } else if (kind === 'ftms') onData(parseIndoorBike(v));
    else { const w = parseWeight(v); if (w != null && w > 20 && w < 300) onData({ weightKg: w, final: true }); }
  };
  const start = async () => {
    const server = await dev.gatt.connect();
    const svc = await server.getPrimaryService(SENSOR_SERVICE[kind]);
    const ch = await svc.getCharacteristic(SENSOR_CHAR[kind]);
    ch.addEventListener('characteristicvaluechanged', (e: any) => handle(e.target.value));
    if (kind === 'scale') await ch.startNotifications().catch(async () => ch.startIndications?.()); else await ch.startNotifications();
    try { battery = (await (await (await server.getPrimaryService('battery_service')).getCharacteristic('battery_level')).readValue()).getUint8(0); } catch { battery = undefined; }
    onState('connected');
  };
  dev.addEventListener('gattserverdisconnected', async () => {
    if (stopped) return onState('disconnected');
    onState('reconnecting');
    for (let k = 0; k < 5 && !stopped; k++) {
      await new Promise(r => setTimeout(r, 1000 * (k + 1)));
      try { await start(); return; } catch { /* retry */ }
    }
    onState('disconnected');
  });
  await start();
  return { kind, name: dev.name ?? kind, id: dev.id, get battery() { return battery; }, disconnect() { stopped = true; try { dev.gatt.disconnect(); } catch { /* ignore */ } } } as SensorConnection;
}

/** Previously permitted devices (Chrome). Returns [] where the browser doesn't offer it. */
export async function permittedDevices(): Promise<any[]> {
  try { const bt = (navigator as any).bluetooth; return bt?.getDevices ? await bt.getDevices() : []; } catch { return []; }
}
