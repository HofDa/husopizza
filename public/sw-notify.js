/* Imported into the generated service worker (see vite.config.ts → workbox.importScripts).
 * - Shows reminders pushed by the HusoPizza push worker (also when the app is closed / phone locked).
 * - Supports lock-screen quick actions ("✓ Erledigt" and "+10 Min.") and focuses/opens the Backplan tab. */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const icon = new URL('icons/icon-192.png', self.registration.scope).href;
  const tag = data.tag || `husopizza-push-${Date.now()}`;
  const isStepReminder = typeof tag === 'string' && /^husopizza-session-.+-\d+$/.test(tag);

  // Same tag as the in-app reminder: if the open app already showed it, this one just replaces it
  event.waitUntil(
    self.registration.showNotification(data.title || '🍕 HusoPizza', {
      body: data.body || 'Zeit für den nächsten Schritt!',
      tag,
      icon,
      badge: icon,
      requireInteraction: true,
      vibrate: [180, 90, 180, 90, 260],
      data: { tag },
      actions: isStepReminder
        ? [
            { action: 'done', title: '✓ Erledigt' },
            { action: 'snooze', title: '+10 Min.' },
          ]
        : [],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action || '';
  const tag = (event.notification.data && event.notification.data.tag) || event.notification.tag || '';
  const hash =
    action && tag
      ? `#backplan?act=${encodeURIComponent(action)}&tag=${encodeURIComponent(tag)}`
      : '#backplan';
  const target = new URL(hash, self.registration.scope).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope)) {
          if (action && tag) {
            client.postMessage({ type: 'husopizza-notif-action', action, tag });
          }
          await client.focus();
          if (!action && 'navigate' in client) {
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
