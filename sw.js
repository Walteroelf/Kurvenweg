const V = 'kurvenweg-1';
const DATEIEN = ['./', 'index.html', 'design.css', 'style.css', 'wege.js', 'app.js', 'manifest.webmanifest', 'fonts/andika-latin-400.woff2', 'fonts/andika-latin-700.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kurvenweg-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
/* erst Netz, sonst Speicher */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
