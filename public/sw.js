/* Menerima notifikasi TeliTeks saat halamannya tertutup. Tidak menyimpan data apa pun. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* pakai teks bawaan */ }
  e.waitUntil(self.registration.showNotification(d.title || 'TeliTeks', { body: d.body || 'Ada kabar baru tentang pesananmu.', icon: '/ikon-192.png', badge: '/ikon-96.png', tag: d.tag || 'teliteks', renotify: true, data: { url: d.url || '/#/pesanan' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const u = new URL(e.notification.data.url, self.location.origin); if (u.origin !== self.location.origin) return;
  e.waitUntil((async () => { const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0]; if (w) { await w.focus(); return w.navigate(u.href); } return self.clients.openWindow(u.href); })());
});
