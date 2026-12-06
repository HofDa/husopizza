import { PRESET_RECIPES } from '../data/presets';
import type { PizzaTopping } from '../data/toppings';
import type { BakeLogEntry, BakeSession, PizzaRecipe } from '../types/pizza';
import { normalizeRecipe } from './share';

const RECIPES_KEY = 'husopizza_recipes_v1';
const SESSIONS_KEY = 'husopizza_sessions_v1';
const ACTIVE_SESSION_KEY = 'husopizza_active_session_v1';
const SOUND_KEY = 'husopizza_sound_enabled_v1';
const KNOWN_PRESETS_KEY = 'husopizza_known_presets_v1';
const BAKE_LOGS_KEY = 'husopizza_bake_logs_v1';

/**
 * Merges stored recipes with the current built-in presets:
 * - presets the user never edited (updatedAt unchanged) are replaced by the latest version
 * - presets added in a newer app version are appended (deleted ones stay deleted)
 */
export function mergeWithPresets(stored: PizzaRecipe[], knownPresetIds: string[] | null): PizzaRecipe[] {
  const presetById = new Map(PRESET_RECIPES.map((p) => [p.id, p]));
  const merged = stored.map((r) => {
    const preset = presetById.get(r.id);
    return preset && r.isPreset && r.updatedAt === r.createdAt ? preset : r;
  });
  const present = new Set(merged.map((r) => r.id));
  const known = new Set(knownPresetIds ?? stored.filter((r) => r.isPreset).map((r) => r.id));
  for (const preset of PRESET_RECIPES) {
    if (!present.has(preset.id) && !known.has(preset.id)) merged.push(preset);
  }
  return merged;
}

export function loadRecipes(): PizzaRecipe[] {
  try {
    const raw = localStorage.getItem(RECIPES_KEY);
    if (!raw) return PRESET_RECIPES;
    const parsed = JSON.parse(raw) as PizzaRecipe[];
    if (!Array.isArray(parsed) || parsed.length === 0) return PRESET_RECIPES;
    const knownRaw = localStorage.getItem(KNOWN_PRESETS_KEY);
    const known = knownRaw ? (JSON.parse(knownRaw) as string[]) : null;
    return mergeWithPresets(parsed, Array.isArray(known) ? known : null);
  } catch {
    return PRESET_RECIPES;
  }
}

export function saveRecipes(recipes: PizzaRecipe[]): void {
  try {
    localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes));
    localStorage.setItem(KNOWN_PRESETS_KEY, JSON.stringify(PRESET_RECIPES.map((p) => p.id)));
  } catch {
    // Storage quota or private mode
  }
}

export function loadSessions(): BakeSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BakeSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: BakeSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore
  }
}

export function loadActiveSessionId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_SESSION_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadSoundEnabled(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // Ignore
  }
}

export function loadBakeLogs(): BakeLogEntry[] {
  try {
    const raw = localStorage.getItem(BAKE_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBakeLogs(logs: BakeLogEntry[]): void {
  try {
    localStorage.setItem(BAKE_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // Ignore
  }
}

export interface FullBackupPayload {
  app: 'husopizza';
  version: 2;
  exportedAt: string;
  recipes: PizzaRecipe[];
  sessions: BakeSession[];
  bakeLogs: BakeLogEntry[];
  customToppings: PizzaTopping[];
}

export function buildFullBackup(data: {
  recipes: PizzaRecipe[];
  sessions: BakeSession[];
  bakeLogs: BakeLogEntry[];
  customToppings: PizzaTopping[];
}): FullBackupPayload {
  return {
    app: 'husopizza',
    version: 2,
    exportedAt: new Date().toISOString(),
    ...data,
  };
}

export interface ParsedImport {
  recipes: PizzaRecipe[];
  sessions?: BakeSession[];
  bakeLogs?: BakeLogEntry[];
  customToppings?: PizzaTopping[];
}

/**
 * Accepts either a v2 FullBackupPayload or a legacy array of PizzaRecipe objects.
 */
export function parseImportPayload(raw: unknown): ParsedImport | null {
  if (Array.isArray(raw)) {
    const recipes = raw.map((r) => normalizeRecipe(r)).filter((r): r is PizzaRecipe => r !== null);
    return recipes.length > 0 ? { recipes } : null;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const rawRecipes = Array.isArray(obj.recipes) ? obj.recipes : [];
    const recipes = rawRecipes
      .map((r) => normalizeRecipe(r))
      .filter((r): r is PizzaRecipe => r !== null);

    const sessions = Array.isArray(obj.sessions)
      ? (obj.sessions.filter(
          (s) => s && typeof s === 'object' && Array.isArray((s as BakeSession).steps),
        ) as BakeSession[])
      : undefined;

    const bakeLogs = Array.isArray(obj.bakeLogs)
      ? (obj.bakeLogs.filter(
          (l) => l && typeof l === 'object' && typeof (l as BakeLogEntry).recipeId === 'string',
        ) as BakeLogEntry[])
      : undefined;

    const customToppings = Array.isArray(obj.customToppings)
      ? (obj.customToppings.filter(
          (t) =>
            t &&
            typeof t === 'object' &&
            typeof (t as PizzaTopping).name === 'string' &&
            Array.isArray((t as PizzaTopping).ingredients),
        ) as PizzaTopping[])
      : undefined;

    if (
      recipes.length === 0 &&
      (!sessions || sessions.length === 0) &&
      (!bakeLogs || bakeLogs.length === 0) &&
      (!customToppings || customToppings.length === 0)
    ) {
      return null;
    }
    return { recipes, sessions, bakeLogs, customToppings };
  }
  return null;
}
