/* Imported into the generated service worker (see vite.config.ts → workbox.importScripts).
 * Tapping a reminder notification focuses the open app (or opens it) on the Backplan tab. */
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
