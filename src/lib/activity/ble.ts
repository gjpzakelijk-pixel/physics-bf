// Bluetooth Low Energy heart-rate straps via the standard Heart Rate Service (0x180D) and Battery Service (0x180F).
// Works where the browser supports Web Bluetooth (Chrome/Edge on Android, Windows, macOS, ChromeOS).
// Safari on iPhone/iPad does NOT support Web Bluetooth — the UI says so instead of pretending.

export const bleSupported = () => typeof navigator !== 'undefined' && !!(navigator as any).bluetooth;

/** Parse a Heart Rate Measurement characteristic value (Bluetooth SIG spec). */
export function parseHeartRate(v: DataView): { bpm: number; rr: number[]; contact?: boolean } {
  const flags = v.getUint8(0);
  const u16 = flags & 0x01;
  let i = 1;
  const bpm = u16 ? v.getUint16(i, true) : v.getUint8(i);
  i += u16 ? 2 : 1;
  const contact = flags & 0x04 ? !!(flags & 0x02) : undefined;
  if (flags & 0x08) i += 2; // energy expended
  const rr: number[] = [];
  if (flags & 0x10) for (; i + 1 < v.byteLength; i += 2) rr.push(Math.round((v.getUint16(i, true) / 1024) * 1000));
  return { bpm, rr, contact };
}

export interface HrConnection { name: string; id?: string; battery?: number; disconnect(): void }

export async function connectHeartRate(onHr: (bpm: number, rr: number[]) => void, onState: (s: 'connected' | 'reconnecting' | 'disconnected') => void, saved?: any): Promise<HrConnection> {
  const bt = (navigator as any).bluetooth;
  if (!bt) throw new Error('unsupported');
  const device = saved ?? await bt.requestDevice({ filters: [{ services: ['heart_rate'] }], optionalServices: ['battery_service'] });
  let stopped = false;
  let battery: number | undefined;
  const start = async () => {
    const server = await device.gatt.connect();
    const svc = await server.getPrimaryService('heart_rate');
    const ch = await svc.getCharacteristic('heart_rate_measurement');
    ch.addEventListener('characteristicvaluechanged', (e: any) => { const r = parseHeartRate(e.target.value); if (r.bpm > 25 && r.bpm < 240) onHr(r.bpm, r.rr); });
    await ch.startNotifications();
    try { const b = await (await server.getPrimaryService('battery_service')).getCharacteristic('battery_level'); battery = (await b.readValue()).getUint8(0); } catch { battery = undefined; }
    onState('connected');
  };
  device.addEventListener('gattserverdisconnected', async () => {
    if (stopped) return onState('disconnected');
    onState('reconnecting');
    for (let k = 0; k < 5 && !stopped; k++) { // automatic reconnect with back-off; samples during the gap stay empty (no invented values)
      await new Promise(r => setTimeout(r, 1000 * (k + 1)));
      try { await start(); return; } catch { /* retry */ }
    }
    onState('disconnected');
  });
  await start();
  return { name: device.name ?? 'Heart rate monitor', id: device.id, get battery() { return battery; }, disconnect() { stopped = true; try { device.gatt.disconnect(); } catch { /* ignore */ } } } as HrConnection;
}
