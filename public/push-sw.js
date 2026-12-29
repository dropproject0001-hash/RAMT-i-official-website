self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: 'RAMTi Software Update', body: event.data.text(), url: '/software-updates' };
  }

  const title = typeof data.title === 'string' && data.title.trim()
    ? data.title.trim()
    : 'RAMTi Software Update';
  const body = typeof data.body === 'string' && data.body.trim()
    ? data.body.trim()
    : 'A new verified release is ready to review.';
  const url = typeof data.url === 'string' && data.url.startsWith('/')
    ? data.url
    : '/software-updates';
  const tag = typeof data.tag === 'string' && data.tag.trim()
    ? data.tag.trim()
    : 'ramti-software-update';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: data.icon || '/pwa-192x192.png',
      badge: data.badge || '/pwa-192x192.png',
      tag,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && typeof event.notification.data.url === 'string' && event.notification.data.url.startsWith('/'))
    ? event.notification.data.url
    : '/software-updates';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
