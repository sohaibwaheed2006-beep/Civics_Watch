// Shows pop-ups from the CivicWatch server, also while no page is open.
// It keeps no copy of anything: pages always load fresh.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let news = {};
  try {
    news = event.data.json();
  } catch {
    // A pop-up has to appear for every push, so a plain one is better than none.
  }
  event.waitUntil(
    self.registration.showNotification(news.title || 'CivicWatch', {
      body: news.body || 'There is news for you.',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      // The same notice twice shows once.
      tag: `civicwatch-${news.id || 'news'}`,
      // A warning stays until somebody has seen it.
      requireInteraction: Boolean(news.is_urgent),
      data: { url: news.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window' });
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url).catch(() => self.clients.openWindow(url));
    })(),
  );
});
