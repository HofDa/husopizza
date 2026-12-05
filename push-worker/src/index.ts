/**
 * HusoPizza push service.
 *
 * Each device owns one "plan" (a Durable Object addressed by a random device id) that holds
 * its Web Push subscription and the upcoming Backplan reminders. A Durable Object alarm fires
 * at the next reminder time and sends an encrypted push – so reminders arrive even when the
 * phone is locked and the app is closed.
 *
 *   GET    /vapid-public-key        → { publicKey }
 *   PUT    /plans/:planId           { subscription, reminders: [{ id, at, title, body, tag }] }
 *   DELETE /plans/:planId
 */
import { DurableObject } from 'cloudflare:workers';
import { sendPush, type PushSubscriptionData, type VapidConfig } from './webpush';

export interface Env {
  PUSH_PLANS: DurableObjectNamespace<PushPlan>;
  VAPID_PUBLIC_KEY: string;
  /** Raw base64url private scalar `d` (wrangler secret) */
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  ALLOWED_ORIGINS: string;
}

interface Reminder {
  id: string;
  /** Epoch ms when the notification should appear */
  at: number;
  title: string;
  body: string;
  tag: string;
  attempts?: number;
}

const MAX_REMINDERS = 50;
const MAX_AHEAD_MS = 14 * 24 * 3600_000;
/** Reminders that could not be delivered within this window are dropped instead of arriving stale */
const STALE_AFTER_MS = 60 * 60_000;
const RETRY_DELAY_MS = 60_000;
const MAX_ATTEMPTS = 5;

/** Only real browser push services – the worker never POSTs to arbitrary URLs */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^jmt\d*\.google\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

const PLAN_ID = /^[A-Za-z0-9_-]{16,64}$/;

// ---------- validation ----------

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

function parseSubscription(raw: unknown): PushSubscriptionData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof r.endpoint !== 'string' || r.endpoint.length > 1000) return null;
  let url: URL;
  try {
    url = new URL(r.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return null;
  const p256dh = text(r.keys?.p256dh, 200);
  const auth = text(r.keys?.auth, 100);
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,44}$/.test(auth)) return null;
  return { endpoint: r.endpoint, keys: { p256dh, auth } };
}

function parseReminders(raw: unknown, now: number): Reminder[] | null {
  if (!Array.isArray(raw)) return null;
  const list: Reminder[] = [];
  for (const item of raw.slice(0, MAX_REMINDERS * 2)) {
    if (!item || typeof item !== 'object') return null;
    const r = item as Record<string, unknown>;
    const at = typeof r.at === 'number' && Number.isFinite(r.at) ? Math.round(r.at) : NaN;
    if (Number.isNaN(at) || at < now - STALE_AFTER_MS || at > now + MAX_AHEAD_MS) continue;
    list.push({
      id: text(r.id, 120) || crypto.randomUUID(),
      at,
      title: text(r.title, 120) || '🍕 HusoPizza',
      body: text(r.body, 300),
      tag: text(r.tag, 120),
    });
  }
  return list.sort((a, b) => a.at - b.at).slice(0, MAX_REMINDERS);
}

// ---------- Durable Object ----------

export class PushPlan extends DurableObject<Env> {
  async setPlan(subscription: PushSubscriptionData, reminders: Reminder[]): Promise<number> {
    if (reminders.length === 0) {
      await this.clear();
      return 0;
    }
    await this.ctx.storage.put({ subscription, reminders });
    await this.ctx.storage.setAlarm(Math.max(reminders[0].at, Date.now()));
    return reminders.length;
  }

  async clear(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async alarm(): Promise<void> {
    const subscription = await this.ctx.storage.get<PushSubscriptionData>('subscription');
    const reminders = (await this.ctx.storage.get<Reminder[]>('reminders')) ?? [];
    if (!subscription || reminders.length === 0) {
      await this.clear();
      return;
    }

    const vapid: VapidConfig = {
      subject: this.env.VAPID_SUBJECT,
      publicKey: this.env.VAPID_PUBLIC_KEY,
      privateKey: this.env.VAPID_PRIVATE_KEY,
    };
    const now = Date.now();
    const remaining: Reminder[] = [];

    for (const reminder of reminders) {
      if (reminder.at > now + 5_000) {
        remaining.push(reminder);
        continue;
      }
      if (now - reminder.at > STALE_AFTER_MS) continue;

      let status = 0;
      try {
        status = await sendPush(
          subscription,
          { title: reminder.title, body: reminder.body, tag: reminder.tag },
          vapid,
          Math.max(60, Math.round((reminder.at + STALE_AFTER_MS - now) / 1000)),
        );
      } catch (err) {
        console.error('push failed', err);
      }

      console.log('push', reminder.tag, status);
      if (status === 404 || status === 410) {
        // Subscription is gone (app uninstalled / permission revoked) – forget this device
        await this.clear();
        return;
      }
      if (status < 200 || status >= 300) {
        console.warn('push rejected', status);
        const attempts = (reminder.attempts ?? 0) + 1;
        if (attempts < MAX_ATTEMPTS && status !== 400 && status !== 403 && status !== 413) {
          remaining.push({ ...reminder, attempts, at: now + RETRY_DELAY_MS });
        }
      }
    }

    if (remaining.length === 0) {
      await this.clear();
      return;
    }
    remaining.sort((a, b) => a.at - b.at);
    await this.ctx.storage.put('reminders', remaining);
    await this.ctx.storage.setAlarm(remaining[0].at);
  }
}

// ---------- HTTP API ----------

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  const ok =
    allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin);
  return ok
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      }
    : { Vary: 'Origin' };
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);

    if (url.pathname === '/vapid-public-key' && request.method === 'GET') {
      return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, cors);
    }
    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ ok: true, service: 'husopizza-push' }, 200, cors);
    }

    const match = url.pathname.match(/^\/plans\/([^/]+)$/);
    if (!match) return json({ error: 'not found' }, 404, cors);
    const planId = match[1];
    if (!PLAN_ID.test(planId)) return json({ error: 'invalid plan id' }, 400, cors);
    const stub = env.PUSH_PLANS.get(env.PUSH_PLANS.idFromName(planId));

    if (request.method === 'DELETE') {
      await stub.clear();
      return json({ ok: true }, 200, cors);
    }

    if (request.method === 'PUT') {
      const length = Number(request.headers.get('Content-Length') ?? 0);
      if (length > 64_000) return json({ error: 'too large' }, 413, cors);
      let body: { subscription?: unknown; reminders?: unknown };
      try {
        body = await request.json();
      } catch {
        return json({ error: 'invalid json' }, 400, cors);
      }
      const subscription = parseSubscription(body.subscription);
      if (!subscription) return json({ error: 'invalid subscription' }, 400, cors);
      const reminders = parseReminders(body.reminders, Date.now());
      if (!reminders) return json({ error: 'invalid reminders' }, 400, cors);
      const scheduled = await stub.setPlan(subscription, reminders);
      return json({ ok: true, scheduled }, 200, cors);
    }

    return json({ error: 'method not allowed' }, 405, cors);
  },
} satisfies ExportedHandler<Env>;
