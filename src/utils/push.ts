import type { BakeSession } from '../types/pizza';
import { isIos, isStandalone } from './pwa';
import { formatTimeShort } from './timeline';

/**
 * Server-side push reminders (Cloudflare Worker in /push-worker).
 *
 * The app keeps the worker's copy of this device's upcoming reminders in sync. The worker
 * wakes up at each reminder time and sends a Web Push – which the service worker shows even
 * when the phone is locked or the app is closed.
 */
export const PUSH_API: string =
  (import.meta.env.VITE_PUSH_API as string | undefined) ?? 'https://husopizza-push.husopizza.workers.dev';

/** Public VAPID key of the worker (the private half lives only in Cloudflare) */
export const VAPID_PUBLIC_KEY =
  'BOz1gRCJFwU7UHIBVxpLO2AEIvZav6fkBgwqlX1txykj0uSSK-tp3lsOXPwaGxBs1k-yqevosCsRVu2rciBzPkE';

export type PushStatus =
  | 'active'
  | 'pending'
  | 'needs-permission'
  | 'denied'
  | 'ios-install'
  | 'unsupported'
  | 'error';

export interface PushReminder {
  id: string;
  /** Epoch ms when the notification should appear */
  at: number;
  title: string;
  body: string;
  tag: string;
}

const DEVICE_KEY = 'husopizza_push_device_v1';
const SIG_KEY = 'husopizza_push_sig_v1';
const MAX_AHEAD_MS = 14 * 24 * 3600_000;
const MAX_REMINDERS = 50;

/** Same wording and tag as the in-app reminder, so the two replace each other instead of doubling */
export function reminderNotification(
  sessionId: string,
  stepIndex: number,
  recipeName: string,
  stepTitle: string,
  scheduledAt: string,
): { title: string; body: string; tag: string } {
  return {
    title: `🍕 ${recipeName}: ${stepTitle}`,
    body: `Geplant für ${formatTimeShort(scheduledAt)} Uhr — Zeit für den nächsten Schritt!`,
    tag: `husopizza-${sessionId}-${stepIndex}`,
  };
}

/** All reminders that are still ahead: enabled, not done, not yet shown in the app */
export function collectPushReminders(sessions: BakeSession[], nowMs: number): PushReminder[] {
  const list: PushReminder[] = [];
  for (const session of sessions) {
    const leadMs = Math.max(0, session.reminderLeadMinutes) * 60_000;
    session.steps.forEach((step, idx) => {
      if (step.completedAt || !step.reminderEnabled || step.notifiedAt) return;
      const at = new Date(step.scheduledAt).getTime() - leadMs;
      if (!Number.isFinite(at) || at <= nowMs + 2_000 || at > nowMs + MAX_AHEAD_MS) return;
      list.push({
        id: `${session.id}-${idx}`,
        at,
        ...reminderNotification(session.id, idx, session.recipeName, step.title, step.scheduledAt),
      });
    });
  }
  return list.sort((a, b) => a.at - b.at).slice(0, MAX_REMINDERS);
}

// ---------- availability & subscription ----------

function pushApiAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** What push can do on this device right now, without prompting or touching the network */
export function getPushAvailability(): PushStatus {
  if (!pushApiAvailable()) return isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'needs-permission';
  return 'pending';
}

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked – we just sync a bit more often */
  }
}

let memoryDeviceId: string | null = null;

/** Random, anonymous id for this device's reminder plan on the worker */
function deviceId(): string {
  const stored = readStore(DEVICE_KEY);
  if (stored && /^[A-Za-z0-9_-]{16,64}$/.test(stored)) return stored;
  memoryDeviceId ??= crypto.randomUUID().replace(/-/g, '');
  writeStore(DEVICE_KEY, memoryDeviceId);
  return memoryDeviceId;
}

function keyToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const view = new Uint8Array(a);
  return view.every((v, i) => v === b[i]);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => window.setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

async function ensureSubscription(): Promise<PushSubscription> {
  const reg = await withTimeout(navigator.serviceWorker.ready, 8_000);
  const key = keyToBytes(VAPID_PUBLIC_KEY);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    // Subscribed with an old server key – start over
    await sub.unsubscribe().catch(() => false);
    sub = null;
  }
  return sub ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

// ---------- sync ----------

/** Extra one-off reminders (the "Test-Push" button) that ride along with the next sync */
let extraReminders: PushReminder[] = [];

export function scheduleTestPush(delayMs: number, recipeName: string): void {
  const at = Date.now() + delayMs;
  extraReminders = [
    ...extraReminders.filter((r) => r.at > Date.now()),
    {
      id: `test-${at}`,
      at,
      title: '🍕 Test-Push angekommen!',
      body: `Perfekt – so erinnert dich HusoPizza bei „${recipeName}“, auch wenn das Handy gesperrt ist.`,
      tag: `husopizza-test-${at}`,
    },
  ];
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Makes the worker's plan for this device match the given sessions.
 * Calls are serialised; unchanged plans are not re-sent.
 */
export function syncPushReminders(sessions: BakeSession[]): Promise<PushStatus> {
  const run = queue.then(() => doSync(sessions)).catch((): PushStatus => 'error');
  queue = run;
  return run;
}

async function doSync(sessions: BakeSession[]): Promise<PushStatus> {
  const availability = getPushAvailability();
  if (availability !== 'pending') return availability;

  let sub: PushSubscription;
  try {
    sub = await ensureSubscription();
  } catch {
    return 'error';
  }

  const now = Date.now();
  extraReminders = extraReminders.filter((r) => r.at > now + 2_000);
  const reminders = [...collectPushReminders(sessions, now), ...extraReminders]
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS);

  const signature = JSON.stringify({
    e: sub.endpoint,
    r: reminders.map((r) => [r.id, r.at, r.title, r.body]),
  });
  if (signature === readStore(SIG_KEY)) return 'active';

  const json = sub.toJSON();
  try {
    const res = await withTimeout(
      fetch(`${PUSH_API}/plans/${deviceId()}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: { endpoint: json.endpoint, keys: json.keys },
          reminders,
        }),
      }),
      15_000,
    );
    if (!res.ok) return 'error';
  } catch {
    return 'error';
  }
  writeStore(SIG_KEY, signature);
  return 'active';
}
