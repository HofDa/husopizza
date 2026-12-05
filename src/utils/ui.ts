import type { PizzaRecipe, StepCategory } from '../types/pizza';

const STYLE_EMOJI: Record<string, string> = {
  neapolitanisch: '🍕',
  langzeit: '⏳',
  poolish: '🫧',
  biga: '🌾',
  'ny style': '🗽',
  blechpizza: '🟧',
  schnell: '⚡',
  sauerteig: '🫙',
  römisch: '🏛️',
  'pan pizza': '🍳',
  pinsa: '🥖',
  kefir: '🥛',
  eigenes: '✨',
};

export function getRecipeEmoji(recipe: Pick<PizzaRecipe, 'styleTag'>): string {
  return STYLE_EMOJI[recipe.styleTag.trim().toLowerCase()] ?? '🍕';
}

/** Stable hue (0–359) per style tag for colourful card headers */
export function getStyleHue(styleTag: string): number {
  let hash = 0;
  for (const ch of styleTag) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  // Keep within a warm, food-friendly range (tomato red → crust orange → cheese yellow)
  return hash % 42;
}

/** Compact duration for small spaces: "45 Min.", "5 h", "1 h 30", "48 h" */
export function formatDurationCompact(minutes: number): string {
  const total = Math.round(minutes);
  if (total <= 0) return 'Finale';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min.`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

export function isNightTime(date: Date): boolean {
  const h = date.getHours();
  return h >= 23 || h < 7;
}

export function hydrationLabel(pct: number): string {
  if (pct < 58) return 'fest & knusprig';
  if (pct < 64) return 'klassisch';
  if (pct < 70) return 'luftig';
  if (pct < 76) return 'sehr luftig';
  return 'weich & offenporig';
}

/** Rough pizza diameter for a round, thin-centre pizza (250 g ≈ 30 cm) */
export function estimateDiameterCm(ballWeightG: number): number {
  return Math.round(30 * Math.sqrt(ballWeightG / 250));
}

export const SIZE_PRESETS = [
  { label: 'S', weight: 200 },
  { label: 'M', weight: 250 },
  { label: 'L', weight: 280 },
  { label: 'XL', weight: 320 },
] as const;

export function isTrayRecipe(recipe: Pick<PizzaRecipe, 'ballWeightG' | 'styleTag' | 'targetFlourG'>): boolean {
  if (recipe.targetFlourG !== undefined) return ['Blechpizza', 'Pan Pizza'].includes(recipe.styleTag);
  return recipe.ballWeightG >= 450;
}

export function getCategoryColor(category: StepCategory): string {
  switch (category) {
    case 'preferment':
      return 'var(--cat-pref)';
    case 'mix':
    case 'fold':
      return 'var(--cat-work)';
    case 'ferment_rt':
      return 'var(--cat-rt)';
    case 'ferment_ct':
      return 'var(--cat-ct)';
    case 'ball':
      return 'var(--cat-ball)';
    case 'preheat':
    case 'bake':
      return 'var(--cat-oven)';
  }
}

export type TimeFilter = 'all' | 'today' | 'tomorrow' | 'long';

export function matchesTimeFilter(totalMinutes: number, filter: TimeFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'today':
      return totalMinutes <= 10 * 60;
    case 'tomorrow':
      return totalMinutes > 10 * 60 && totalMinutes <= 30 * 60;
    case 'long':
      return totalMinutes > 30 * 60;
  }
}

export interface QuickTargetOption {
  label: string;
  date: Date;
}

/**
 * Suggests a handful of typical dinner times for which the dough can still be
 * ready (i.e. the plan would start in the future).
 */
export function getQuickTargetOptions(totalMinutes: number, now = new Date()): QuickTargetOption[] {
  const earliestMs = now.getTime() + totalMinutes * 60_000 + 5 * 60_000;
  const options: QuickTargetOption[] = [];
  const weekdayFmt = (d: Date) => d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');

  for (let dayOffset = 0; dayOffset < 8 && options.length < 4; dayOffset++) {
    const hours = dayOffset === 0 ? [18, 19, 20] : [19];
    for (const h of hours) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, h, 0, 0, 0);
      if (d.getTime() < earliestMs) continue;
      const dayLabel =
        dayOffset === 0 ? 'Heute' : dayOffset === 1 ? 'Morgen' : dayOffset === 2 ? 'Übermorgen' : weekdayFmt(d);
      options.push({ label: `${dayLabel} ${h}:00`, date: d });
      if (options.length >= 4) break;
    }
  }
  return options;
}
