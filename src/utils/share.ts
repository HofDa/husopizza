import { syncPortionWeight } from './doughMath';
import type { PizzaRecipe, StepCategory, TimelineStepTemplate, YeastType } from '../types/pizza';

/** Hash prefix of a shared-recipe link: https://…/husopizza/#rezept=<payload> */
export const SHARE_HASH_PREFIX = '#rezept=';

const STEP_CATEGORIES: StepCategory[] = [
  'preferment',
  'mix',
  'fold',
  'ferment_rt',
  'ferment_ct',
  'ball',
  'preheat',
  'bake',
];
const YEAST_TYPES: YeastType[] = ['fresh', 'dry', 'sourdough'];

// ---------- base64url helpers ----------

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipeThrough(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const piped = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(piped).arrayBuffer());
}

/** "z" + deflate-compressed JSON, or "j" + plain JSON when CompressionStream is unavailable */
export async function encodePayload(json: string): Promise<string> {
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    try {
      return 'z' + bytesToBase64Url(await pipeThrough(bytes, new CompressionStream('deflate-raw')));
    } catch {
      /* fall through to plain encoding */
    }
  }
  return 'j' + bytesToBase64Url(bytes);
}

export async function decodePayload(payload: string): Promise<string | null> {
  try {
    const kind = payload[0];
    const bytes = base64UrlToBytes(payload.slice(1));
    if (kind === 'j') return new TextDecoder().decode(bytes);
    if (kind === 'z' && typeof DecompressionStream !== 'undefined') {
      return new TextDecoder().decode(await pipeThrough(bytes, new DecompressionStream('deflate-raw')));
    }
  } catch {
    /* invalid payload */
  }
  return null;
}

// ---------- recipe (de)serialisation ----------

const num = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};
const str = (v: unknown, fallback: string, maxLen = 2000): string =>
  typeof v === 'string' ? v.slice(0, maxLen) : fallback;

/**
 * Turns untrusted JSON (from a link or file) into a safe, complete recipe, or null
 * if it is not a recipe at all. All numbers are clamped to sane ranges.
 */
export function normalizeRecipe(raw: unknown): PizzaRecipe | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== 'string' || !Array.isArray(r.steps) || r.steps.length === 0) return null;

  const steps: TimelineStepTemplate[] = [];
  for (const [i, s] of (r.steps as unknown[]).slice(0, 40).entries()) {
    if (!s || typeof s !== 'object') return null;
    const st = s as Record<string, unknown>;
    const category = STEP_CATEGORIES.includes(st.category as StepCategory)
      ? (st.category as StepCategory)
      : 'ferment_rt';
    steps.push({
      id: str(st.id, `step-${i}`, 80),
      title: str(st.title, `Schritt ${i + 1}`, 200),
      description: str(st.description, ''),
      durationMinutes: Math.round(num(st.durationMinutes, 0, 0, 14 * 24 * 60)),
      category,
      remindByDefault: st.remindByDefault !== false,
      tempLabel: typeof st.tempLabel === 'string' ? st.tempLabel.slice(0, 40) : undefined,
    });
  }

  const pref = (r.preferment && typeof r.preferment === 'object' ? r.preferment : {}) as Record<string, unknown>;
  const prefType = pref.type === 'poolish' || pref.type === 'biga' ? pref.type : 'none';
  const rawBlend =
    r.flourBlend && typeof r.flourBlend === 'object' ? (r.flourBlend as Record<string, unknown>) : null;
  const flourBlend =
    rawBlend && typeof rawBlend.name === 'string' && rawBlend.name.trim() && num(rawBlend.pct, 0, 0, 90) > 0
      ? { name: str(rawBlend.name, '', 80).trim(), pct: Math.round(num(rawBlend.pct, 0, 0, 90)) }
      : undefined;
  const rawMix = Array.isArray(r.flourMix) ? r.flourMix : [];
  const flourMixClean = rawMix
    .slice(0, 5)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const name = str(obj.name, '', 80).trim();
      const pct = Math.round(num(obj.pct, 0, 0, 90));
      return name && pct > 0 ? { name, pct } : null;
    })
    .filter((x): x is { name: string; pct: number } => x !== null);
  const flourMix = flourMixClean.length > 0 ? flourMixClean : undefined;
  const mixingMethod = r.mixingMethod === 'machine' ? 'machine' : r.mixingMethod === 'hand' ? 'hand' : undefined;
  const now = new Date().toISOString();

  return syncPortionWeight({
    targetFlourG: typeof r.targetFlourG === "number" && Number.isFinite(r.targetFlourG) && r.targetFlourG > 0 ? Math.min(100000, r.targetFlourG) : undefined,
    id: str(r.id, `shared-${Date.now()}`, 80),
    name: str(r.name, 'Geteiltes Rezept', 120),
    subtitle: str(r.subtitle, '', 200),
    styleTag: str(r.styleTag, 'Eigenes', 40) || 'Eigenes',
    description: str(r.description, ''),
    isPreset: false,
    flourRecommendation: str(r.flourRecommendation, 'Tipo 00', 200),
    flourBlend,
    flourMix,
    mixingMethod,
    ovenTempC: Math.round(num(r.ovenTempC, 300, 150, 520)),
    ballCount: Math.round(num(r.ballCount, 4, 1, 50)),
    ballWeightG: Math.round(num(r.ballWeightG, 260, 50, 3000)),
    hydrationPct: num(r.hydrationPct, 65, 40, 100),
    saltPct: num(r.saltPct, 2.5, 0, 5),
    oilPct: num(r.oilPct, 0, 0, 15),
    sugarPct: num(r.sugarPct, 0, 0, 10),
    kefirPct: num(r.kefirPct, 0, 0, 100),
    yeastType: YEAST_TYPES.includes(r.yeastType as YeastType) ? (r.yeastType as YeastType) : 'fresh',
    autoYeast: r.autoYeast !== false,
    manualYeastPct: num(r.manualYeastPct, 0.2, 0, 40),
    roomTempC: num(r.roomTempC, 21, 10, 35),
    fridgeTempC: num(r.fridgeTempC, 4, 0, 12),
    preferment: {
      type: prefType,
      flourPct: num(pref.flourPct, 0, 0, 100),
      hydrationPct: num(pref.hydrationPct, 100, 30, 150),
      yeastPct: num(pref.yeastPct, 0.2, 0, 5),
    },
    steps,
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 2000) : undefined,
    createdAt: now,
    updatedAt: now,
  });
}

/** Content fingerprint that ignores ids, timestamps and preset flags */
export function recipeFingerprint(recipe: PizzaRecipe): string {
  // Normalising first gives a canonical field order and defaults for optional fields
  const normalized = normalizeRecipe(recipe);
  if (!normalized) return '';
  const { id: _id, createdAt: _c, updatedAt: _u, isPreset: _p, steps, ...rest } = normalized;
  return JSON.stringify({ ...rest, steps: steps.map(({ id: _sid, ...s }) => s) });
}

export async function buildRecipeShareUrl(recipe: PizzaRecipe): Promise<string> {
  const { createdAt: _c, updatedAt: _u, isPreset: _p, ...shareable } = recipe;
  const payload = await encodePayload(JSON.stringify(shareable));
  const base = new URL(import.meta.env.BASE_URL, window.location.origin).href;
  return `${base}${SHARE_HASH_PREFIX}${payload}`;
}

export function getSharePayloadFromHash(hash: string): string | null {
  return hash.startsWith(SHARE_HASH_PREFIX) ? hash.slice(SHARE_HASH_PREFIX.length) : null;
}

export async function decodeSharedRecipe(payload: string): Promise<PizzaRecipe | null> {
  const json = await decodePayload(payload);
  if (!json) return null;
  try {
    return normalizeRecipe(JSON.parse(json));
  } catch {
    return null;
  }
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Opens the native share sheet (WhatsApp, Signal, …) or falls back to copying the text */
export async function shareText(title: string, text: string, url?: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(url ? { title, text, url } : { title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      /* fall back to clipboard */
    }
  }
  try {
    await navigator.clipboard.writeText(url ? `${text}\n${url}` : text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export async function shareRecipe(recipe: PizzaRecipe): Promise<ShareResult> {
  try {
    const url = await buildRecipeShareUrl(recipe);
    return await shareText(
      `🍕 ${recipe.name}`,
      `Mein Pizzateig-Rezept „${recipe.name}“ – tippe auf den Link, um es in HusoPizza zu öffnen:`,
      url,
    );
  } catch {
    return 'failed';
  }
}
