/**
 * Minimal Web Push sender for Cloudflare Workers (WebCrypto only, no dependencies):
 * - RFC 8291 message encryption (aes128gcm)
 * - RFC 8292 VAPID authentication (ES256 JWT)
 */

const enc = new TextEncoder();

export function b64uToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/** Imports a P-256 private key given as raw base64url `d` plus its uncompressed public key */
export async function importEcPrivateKey(
  dB64u: string,
  publicRaw: Uint8Array,
  algorithm: 'ECDH' | 'ECDSA',
): Promise<CryptoKey> {
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    d: dB64u,
    x: bytesToB64u(publicRaw.slice(1, 33)),
    y: bytesToB64u(publicRaw.slice(33, 65)),
    ext: true,
  };
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: algorithm, namedCurve: 'P-256' },
    false,
    algorithm === 'ECDH' ? ['deriveBits'] : ['sign'],
  );
}

export interface EncryptOptions {
  /** Fixed application-server key pair + salt (only for test vectors) */
  asPrivateKey?: CryptoKey;
  asPublicRaw?: Uint8Array;
  salt?: Uint8Array;
}

/** RFC 8291: encrypts `payload` for a subscription (p256dh + auth from PushSubscription.keys) */
export async function encryptPayload(
  payload: Uint8Array,
  p256dhB64u: string,
  authB64u: string,
  opts: EncryptOptions = {},
): Promise<Uint8Array> {
  const uaPublic = b64uToBytes(p256dhB64u);
  const authSecret = b64uToBytes(authB64u);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error('invalid subscription keys');

  let asPrivateKey = opts.asPrivateKey;
  let asPublic = opts.asPublicRaw;
  if (!asPrivateKey || !asPublic) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ])) as CryptoKeyPair;
    asPrivateKey = pair.privateKey;
    asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  }

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // workers-types names the field `$public`; the runtime (WebCrypto spec) expects `public`
  const ecdhParams = { name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(ecdhParams, asPrivateKey, 256));

  const keyInfo = concat(enc.encode('WebPush: info\u0000'), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\u0000'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\u0000'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Single record: payload followed by the 0x02 "last record" delimiter, no padding
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, concat(payload, new Uint8Array([2]))),
  );

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, ciphertext);
}

/** RFC 8292: VAPID Authorization header value for a push endpoint */
export async function vapidAuthorization(
  endpoint: string,
  subject: string,
  publicKeyB64u: string,
  privateKeyDB64u: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const header = bytesToB64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = bytesToB64u(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSeconds + 12 * 3600, sub: subject })),
  );
  const signingInput = `${header}.${claims}`;
  const key = await importEcPrivateKey(privateKeyDB64u, b64uToBytes(publicKeyB64u), 'ECDSA');
  // WebCrypto returns the raw r||s signature that JWS ES256 expects
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(signingInput)),
  );
  return `vapid t=${signingInput}.${bytesToB64u(signature)}, k=${publicKeyB64u}`;
}

export interface PushSubscriptionData {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface VapidConfig {
  subject: string;
  publicKey: string;
  privateKey: string;
}

/** Sends one encrypted push message. Returns the push service's HTTP status. */
export async function sendPush(
  sub: PushSubscriptionData,
  payload: unknown,
  vapid: VapidConfig,
  ttlSeconds = 3600,
): Promise<number> {
  const body = await encryptPayload(enc.encode(JSON.stringify(payload)), sub.keys.p256dh, sub.keys.auth);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, vapid.subject, vapid.publicKey, vapid.privateKey),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body,
  });
  return res.status;
}
