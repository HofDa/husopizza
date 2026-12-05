/* Imported into the generated service worker (see vite.config.ts → workbox.importScripts).
 * - Shows reminders pushed by the HusoPizza push worker (also when the app is closed / phone locked).
 * - Tapping a reminder notification focuses the open app (or opens it) on the Backplan tab. */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const icon = new URL('icons/icon-192.png', self.registration.scope).href;
  // Same tag as the in-app reminder: if the open app already showed it, this one just replaces it
  event.waitUntil(
    self.registration.showNotification(data.title || '🍕 HusoPizza', {
      body: data.body || 'Zeit für den nächsten Schritt!',
      tag: data.tag || `husopizza-push-${Date.now()}`,
      icon,
      badge: icon,
      requireInteraction: true,
      vibrate: [180, 90, 180, 90, 260],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL('#backplan', self.registration.scope).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope)) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(target);
            } catch {
              /* ignore cross-origin / not-controlled navigation errors */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
