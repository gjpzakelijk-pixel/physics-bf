import 'server-only';
// Minimal Web Push (RFC 8030 + VAPID RFC 8292) without payload: the push only wakes the service worker, which then
// fetches the notification text from /api/notify/inbox with the user's own session. No content passes through
// the browser vendors' push services and no encryption library is needed.
import { createPrivateKey, sign } from 'node:crypto';

const b64u = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
export const vapidPublic = () => (process.env.VAPID_PUBLIC_KEY ?? '').trim();
export const pushConfigured = () => !!(vapidPublic() && process.env.VAPID_PRIVATE_KEY);

function vapidJwt(audience: string) {
  const pub = fromB64u(vapidPublic());
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: (process.env.VAPID_PRIVATE_KEY ?? '').trim() }, format: 'jwk' });
  const head = b64u(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.VAPID_SUBJECT || 'mailto:admin@physics-bf.app' })));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64u(sig)}`;
}
/** Returns the HTTP status of the push service (201 = delivered, 404/410 = subscription gone). */
export async function sendPush(endpoint: string, ttl = 3600): Promise<number> {
  const aud = new URL(endpoint).origin;
  const r = await fetch(endpoint, { method: 'POST', headers: { TTL: String(ttl), Urgency: 'normal', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(aud)}, k=${vapidPublic()}` } });
  return r.status;
}
