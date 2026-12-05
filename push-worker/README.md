# husopizza-push

Cloudflare Worker that sends the HusoPizza Backplan reminders as **Web Push**, so they arrive
even when the phone is locked or the app is closed.

- One Durable Object per device (addressed by a random device id) stores the push subscription
  and the upcoming reminders; a Durable Object alarm fires at the next reminder time.
- Web Push encryption (RFC 8291) and VAPID (RFC 8292) are implemented with WebCrypto in
  `src/webpush.ts`, with no dependencies.
- The app (`src/utils/push.ts`) re-sends the device's list whenever a plan changes. Empty list → the
  plan is deleted. Reminders are stored only until they are sent (max. 50, max. 14 days ahead).

## API

| Method | Path | Body |
| --- | --- | --- |
| `GET` | `/vapid-public-key` | – |
| `PUT` | `/plans/:deviceId` | `{ subscription, reminders: [{ id, at, title, body, tag }] }` |
| `DELETE` | `/plans/:deviceId` | – |

## Deploy

```sh
npm install
npx wrangler login
npx wrangler secret put VAPID_PRIVATE_KEY   # raw base64url "d" of the VAPID key
npx wrangler deploy
```

The public key is in `wrangler.jsonc` (`VAPID_PUBLIC_KEY`) and in `src/utils/push.ts` of the app.
If you generate a new key pair, change both; devices will then re-subscribe automatically.

Local test: `npx wrangler dev --port 8799 --var VAPID_PRIVATE_KEY:<d>` and start the app with
`VITE_PUSH_API=http://localhost:8799 npm run dev`.
