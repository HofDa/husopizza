import type { IngredientBreakdown, PizzaRecipe, YeastType } from '../types/pizza';

/**
 * Conversion factors relative to fresh compressed yeast (Frischhefe = 1.0).
 * Instant Dry Yeast (Trockenhefe) ≈ 1/3 of fresh yeast by weight.
 */
export const FRESH_TO_DRY_RATIO = 1 / 3;
/** Milk kefir is ~89 % water; that part counts towards the dough hydration */
export const KEFIR_WATER_SHARE = 0.89;

export function roundGrams(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatWeight(grams: number): string {
  if (grams === 0) return '0 g';
  if (grams < 10) {
    return `${grams.toFixed(1).replace('.', ',')} g`;
  }
  return `${Math.round(grams)} g`;
}

export function formatYeastWeight(grams: number, yeastType: YeastType): string {
  if (yeastType === 'sourdough') {
    return `${Math.round(grams)} g`;
  }
  if (grams < 1) {
    return `${grams.toFixed(2).replace('.', ',')} g`;
  }
  if (grams < 10) {
    return `${grams.toFixed(1).replace('.', ',')} g`;
  }
  return `${Math.round(grams)} g`;
}

export function getYeastLabel(yeastType: YeastType): string {
  switch (yeastType) {
    case 'fresh':
      return 'Frischhefe';
    case 'dry':
      return 'Trockenhefe (IDY)';
    case 'sourdough':
      return 'Sauerteig (100% Hydr.)';
  }
}

/**
 * Compute total room-temperature fermentation hours and cold-temperature fermentation hours
 * from the recipe's timeline steps.
 */
export function computeFermentationHours(recipe: PizzaRecipe): {
  rtHours: number;
  ctHours: number;
  totalMinutes: number;
} {
  let rtMinutes = 0;
  let ctMinutes = 0;
  let totalMinutes = 0;

  for (const step of recipe.steps) {
    totalMinutes += step.durationMinutes;
    if (step.category === 'ferment_ct') {
      ctMinutes += step.durationMinutes;
    } else if (
      step.category === 'ferment_rt' ||
      step.category === 'ball' ||
      step.category === 'fold' ||
      step.category === 'mix' ||
      step.category === 'preferment' ||
      // While the oven preheats the dough balls keep fermenting at room temperature
      step.category === 'preheat'
    ) {
      rtMinutes += step.durationMinutes;
    }
  }

  return {
    rtHours: rtMinutes / 60,
    ctHours: ctMinutes / 60,
    totalMinutes,
  };
}

/**
 * Estimates fresh compressed yeast percentage (% of total flour) based on
 * room temp fermentation hours, cold temp fermentation hours, room temp, and fridge temp.
 *
 * Calibrated to standard Neapolitan / artisanal pizza fermentation curves:
 * - 6h @ 22°C -> ~0.55% fresh yeast
 * - 12h @ 20°C -> ~0.30% fresh yeast
 * - 24h @ 20°C -> ~0.15% fresh yeast
 * - 18h @ 4°C + 6h @ 21°C -> ~0.28% fresh yeast
 * - 42h @ 4°C + 6h @ 21°C -> ~0.18% fresh yeast
 */
export function estimateFreshYeastPct(
  rtHours: number,
  ctHours: number,
  roomTempC: number,
  fridgeTempC: number,
  saltPct: number,
): number {
  // Temperature activity multiplier relative to 20°C (Q10 ~ 2.2)
  const rtFactor = Math.pow(2.2, (roomTempC - 20) / 10);
  // Cold fermentation activity: at 4°C yeast is roughly 12-15% as active as at 20°C,
  // plus thermal cool-down inertia (~1.5 equivalent RT hours) when entering the fridge.
  const ctFactor = Math.pow(2.2, (fridgeTempC - 20) / 10) * 0.65;
  const effectiveHoursAt20C =
    Math.max(0.5, rtHours * rtFactor + ctHours * ctFactor + (ctHours > 0 ? 1.2 : 0));

  // Salt slows yeast slightly above 2%
  const saltModifier = 1 + Math.max(0, saltPct - 2) * 0.08;

  // Power-law fit: at 24h @ 20°C -> 0.15%, at 6h @ 20°C -> 0.65%
  const rawPct = (3.9 / Math.pow(effectiveHoursAt20C, 1.03)) * saltModifier;

  // Clamp to sensible baking limits (0.04% to 2.5%)
  return Math.min(2.5, Math.max(0.04, roundGrams(rawPct, 3)));
}

/**
 * Full Baker's Math calculation with optional Poolish or Biga preferment
 * and accurate Sourdough (100% hydration) accounting.
 */
export function calculateDough(recipe: PizzaRecipe): IngredientBreakdown {
  const { rtHours, ctHours, totalMinutes } = computeFermentationHours(recipe);

  // Determine effective yeast percentage in the selected yeastType's unit
  let effectiveYeastPct: number;
  if (recipe.autoYeast) {
    const autoFreshPct = estimateFreshYeastPct(
      rtHours,
      ctHours,
      recipe.roomTempC,
      recipe.fridgeTempC,
      recipe.saltPct,
    );
    if (recipe.yeastType === 'fresh') {
      effectiveYeastPct = autoFreshPct;
    } else if (recipe.yeastType === 'dry') {
      effectiveYeastPct = roundGrams(autoFreshPct * FRESH_TO_DRY_RATIO, 3);
    } else {
      // Sourdough (100% hydration): scale roughly 8% to 22% based on fermentation length
      const sourdoughPct = Math.min(24, Math.max(6, roundGrams(autoFreshPct * 55, 1)));
      effectiveYeastPct = sourdoughPct;
    }
  } else {
    effectiveYeastPct = Math.max(0, recipe.manualYeastPct);
  }

  // Total baker's percentage sum (flour is 100%)
  // For sourdough (100% hydration), starter adds flour+water already accounted in overall dough hydration:
  // If user wants 65% TOTAL hydration and 15% sourdough starter (100% hydr.),
  // totalFlour includes starterFlour (starter/2) and totalWater includes starterWater (starter/2).
  // So total weight denominator = 1 + hydration + salt + oil + sugar (+ commercial yeast if not sourdough).
  const commercialYeastPct = recipe.yeastType === 'sourdough' ? 0 : effectiveYeastPct;
  // Kefir's water is already part of hydrationPct – only its solids add extra weight
  const kefirPct = Math.max(0, recipe.kefirPct ?? 0);
  const totalPct =
    100 +
    kefirPct * (1 - KEFIR_WATER_SHARE) +
    recipe.hydrationPct +
    recipe.saltPct +
    recipe.oilPct +
    recipe.sugarPct +
    commercialYeastPct;

  const totalFlourG = recipe.targetFlourG ?? (Math.max(50, recipe.ballCount * recipe.ballWeightG) * 100) / totalPct;
  const totalDoughWeightG = totalFlourG * totalPct / 100;
  const totalWaterG = totalFlourG * (recipe.hydrationPct / 100);
  const saltG = totalFlourG * (recipe.saltPct / 100);
  const oilG = totalFlourG * (recipe.oilPct / 100);
  const sugarG = totalFlourG * (recipe.sugarPct / 100);
  const totalYeastG = totalFlourG * (effectiveYeastPct / 100);

  // Preferment breakdown (only applies for poolish / biga with commercial yeast or standalone preferment)
  const prefEnabled = recipe.preferment.type !== 'none' && recipe.preferment.flourPct > 0;
  let prefFlourG = 0;
  let prefWaterG = 0;
  let prefYeastG = 0;

  if (prefEnabled) {
    const safeFlourPct = Math.min(100, Math.max(5, recipe.preferment.flourPct));
    prefFlourG = totalFlourG * (safeFlourPct / 100);
    // Cap preferment water so main dough water never goes negative
    prefWaterG = Math.min(totalWaterG, prefFlourG * (recipe.preferment.hydrationPct / 100));

    if (recipe.yeastType === 'sourdough') {
      prefYeastG = totalYeastG;
    } else {
      const prefFreshYeastG = prefFlourG * (recipe.preferment.yeastPct / 100);
      prefYeastG =
        recipe.yeastType === 'dry' ? prefFreshYeastG * FRESH_TO_DRY_RATIO : prefFreshYeastG;
      // Ensure preferment yeast is at least 0.05g when enabled and does not exceed total if auto
      prefYeastG = Math.max(0.05, prefYeastG);
    }
  }

  // Main dough ingredients
  let mainFlourG = totalFlourG - prefFlourG;
  let mainWaterG = totalWaterG - prefWaterG;
  let mainYeastG = prefEnabled ? Math.max(0, totalYeastG - prefYeastG) : totalYeastG;

  // If sourdough is used without separate preferment, subtract starter's flour & water from main dough
  if (recipe.yeastType === 'sourdough') {
    const starterFlour = totalYeastG / 2;
    const starterWater = totalYeastG / 2;
    mainFlourG = Math.max(0, mainFlourG - starterFlour);
    mainWaterG = Math.max(0, mainWaterG - starterWater);
  }

  // Kefir goes into the main dough and replaces part of its water (never more than is left)
  const kefirG = Math.min(totalFlourG * (kefirPct / 100), mainWaterG / KEFIR_WATER_SHARE);
  mainWaterG = Math.max(0, mainWaterG - kefirG * KEFIR_WATER_SHARE);

  // If preferment yeast exceeds totalYeastG (e.g. classic 1% Biga), adjust totalYeastG to reflect actual sum
  const actualTotalYeastG = prefEnabled ? prefYeastG + mainYeastG : totalYeastG;

  return {
    totalDoughWeightG: roundGrams(totalDoughWeightG, 0),
    totalFlourG: roundGrams(totalFlourG, 1),
    totalWaterG: roundGrams(totalWaterG, 1),
    saltG: roundGrams(saltG, 1),
    oilG: roundGrams(oilG, 1),
    sugarG: roundGrams(sugarG, 1),
    kefirG: roundGrams(kefirG, 1),
    effectiveYeastPct: roundGrams(effectiveYeastPct, 3),
    totalYeastG: roundGrams(actualTotalYeastG, 2),
    freshYeastEquivG: roundGrams(
      recipe.yeastType === 'dry' ? actualTotalYeastG / FRESH_TO_DRY_RATIO : actualTotalYeastG,
      2,
    ),
    dryYeastEquivG: roundGrams(
      recipe.yeastType === 'fresh' ? actualTotalYeastG * FRESH_TO_DRY_RATIO : actualTotalYeastG,
      2,
    ),
    preferment: {
      enabled: prefEnabled,
      type: recipe.preferment.type,
      flourG: roundGrams(prefFlourG, 1),
      waterG: roundGrams(prefWaterG, 1),
      yeastG: roundGrams(prefYeastG, 2),
      totalG: roundGrams(prefFlourG + prefWaterG + prefYeastG, 1),
    },
    mainDough: {
      flourG: roundGrams(mainFlourG, 1),
      waterG: roundGrams(mainWaterG, 1),
      saltG: roundGrams(saltG, 1),
      oilG: roundGrams(oilG, 1),
      sugarG: roundGrams(sugarG, 1),
      kefirG: roundGrams(kefirG, 1),
      yeastG: roundGrams(mainYeastG, 2),
      prefermentG: roundGrams(prefFlourG + prefWaterG + prefYeastG, 1),
    },
    totalRtHours: roundGrams(rtHours, 1),
    totalCtHours: roundGrams(ctHours, 1),
    totalDurationMinutes: totalMinutes,
  };
}

export function syncPortionWeight(recipe: PizzaRecipe): PizzaRecipe {
  if (recipe.targetFlourG === undefined) return recipe;
  const dough = calculateDough(recipe);
  return { ...recipe, ballWeightG: roundGrams(dough.totalDoughWeightG / recipe.ballCount, 1) };
}
