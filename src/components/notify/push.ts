'use client';
// Web push on this device. Works on Android/desktop browsers and on iPhone/iPad when Physics BF is installed
// on the home screen (iOS 16.4+). When push is not possible, check-ins appear on the next app visit instead.
import { supabaseConfigured } from '@/lib/supabase/config';

export type PushState = 'unsupported' | 'ios_install' | 'local' | 'server_off' | 'denied' | 'off' | 'on';
const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const b64ToBytes = (s: string) => { const p = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'); const raw = atob(p); return Uint8Array.from(raw, c => c.charCodeAt(0)); };

export async function pushState(): Promise<PushState> {
  if (!supabaseConfigured) return 'local';
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !standalone() ? 'ios_install' : 'unsupported';
  const key = await fetch('/api/push/key').then(r => r.json()).then(j => j.key as string | null).catch(() => null);
  if (!key) return 'server_off';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
export async function enablePush(): Promise<PushState> {
  const st = await pushState(); if (st !== 'off' && st !== 'on') return st;
  const perm = await Notification.requestPermission(); if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const key = (await fetch('/api/push/key').then(r => r.json())).key as string;
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
  return r.ok ? 'on' : 'off';
}
export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  if (sub) { await fetch(`/api/push/subscribe?endpoint=${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' }).catch(() => {}); await sub.unsubscribe(); }
  return 'off';
}
