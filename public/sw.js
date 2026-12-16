// FORM AI service worker: offline app shell. API calls and auth are never cached.
const CACHE = 'formai-v5';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/auth')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { caches.open(CACHE).then(c => c.put('/', r.clone())); return r; }).catch(() => caches.match('/')));
    return;
  }
  if (url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/icons')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })));
  }
});

// Push: the push carries no content; the worker fetches the user's newest unread notification with their own session.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let n = null;
    try { const r = await fetch('/api/notify/inbox?unread=1', { credentials: 'include', cache: 'no-store' }); if (r.ok) n = (await r.json()).items?.[0] ?? null; } catch {}
    const title = n?.title || 'Physics BF';
    await self.registration.showNotification(title, { body: n?.body || '', tag: n?.key || 'physics-bf', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: n?.url || '/', id: n?.id } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil((async () => {
    const id = e.notification.data?.id;
    if (id) fetch('/api/notify/inbox', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ read: [id] }) }).catch(() => {});
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = all.find(c => new URL(c.url).origin === location.origin);
    if (win) { await win.focus(); win.postMessage({ type: 'physics:open', url }); return; }
    await self.clients.openWindow(url);
  })());
});
