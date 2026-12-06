import type {
  IngredientBreakdown,
  MixingMethod,
  PizzaRecipe,
  PrefermentType,
  YeastType,
} from '../types/pizza';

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

export interface WaterTempRecommendation {
  /** Recommended water temperature in °C (clamped to 2–36 °C) */
  waterTempC: number;
  /** Target final dough temperature in °C */
  targetDoughTempC: number;
  /** Human-readable kitchen hint in German */
  label: string;
}

/**
 * Desired Dough Temperature (DDT) water temperature formula.
 * Targets 23 °C dough off the mixer so fermentation timelines stay accurate:
 * - Without preferment: waterTemp = 3 * DDT - roomTemp - flourTemp - friction
 * - With preferment:    waterTemp = 4 * DDT - roomTemp - flourTemp - prefermentTemp - friction
 */
export function calculateWaterTemp(
  roomTempC: number,
  mixingMethod: MixingMethod = 'hand',
  prefermentType: PrefermentType = 'none',
  fridgeTempC = 4,
): WaterTempRecommendation {
  const targetDoughTempC = 23;
  const flourTempC = roomTempC;
  const frictionC = mixingMethod === 'machine' ? 7 : 2;

  let rawWaterC: number;
  if (prefermentType === 'poolish') {
    // Poolish usually comes from the fridge (~fridgeTempC + 2)
    const prefTempC = Math.min(roomTempC, fridgeTempC + 2);
    rawWaterC = 4 * targetDoughTempC - roomTempC - flourTempC - prefTempC - frictionC;
  } else if (prefermentType === 'biga') {
    // Biga typically ferments cool (~16–18 °C)
    const prefTempC = Math.min(roomTempC, 17);
    rawWaterC = 4 * targetDoughTempC - roomTempC - flourTempC - prefTempC - frictionC;
  } else {
    rawWaterC = 3 * targetDoughTempC - roomTempC - flourTempC - frictionC;
  }

  const waterTempC = Math.round(Math.min(36, Math.max(2, rawWaterC)));
  let label: string;
  if (waterTempC <= 8) label = 'eis-/kühlschrankkalt';
  else if (waterTempC <= 15) label = 'kühl aus dem Hahn';
  else if (waterTempC <= 22) label = 'zimmerwarm';
  else if (waterTempC <= 28) label = 'lauwarm';
  else label = 'handwarm (max. 36 °C)';

  return { waterTempC, targetDoughTempC, label };
}

export interface DoughGuardrail {
  id: string;
  level: 'info' | 'warn';
  message: string;
}

/**
 * Gentle baking guardrails for high hydration, long cold ferments, or extreme temperatures.
 */
export function getDoughGuardrails(
  recipe: PizzaRecipe,
  calc: IngredientBreakdown,
): DoughGuardrail[] {
  const warnings: DoughGuardrail[] = [];
  const weakFlour = /405|W200|W220|W240/i.test(recipe.flourRecommendation);

  if (recipe.hydrationPct >= 75 && weakFlour) {
    warnings.push({
      id: 'high-hydr-weak-flour',
      level: 'warn',
      message: `${recipe.hydrationPct} % Hydration ist sehr feucht für schwaches Mehl – nimm ein starkes Tipo 00 (mind. 13 % Protein / W320+) oder reduziere auf 65–68 %.`,
    });
  } else if (recipe.hydrationPct >= 75) {
    warnings.push({
      id: 'high-hydr-tip',
      level: 'info',
      message: `Hohe Hydration (${recipe.hydrationPct} %): Gib das letzte Viertel Wasser schluckweise dazu (Bassinage) und arbeite mit feuchten Händen.`,
    });
  }

  if (calc.totalCtHours >= 48 && recipe.fridgeTempC > 5) {
    warnings.push({
      id: 'long-ct-warm-fridge',
      level: 'warn',
      message: `Bei ${Math.round(calc.totalCtHours)} Std. Kaltgare und ${recipe.fridgeTempC} °C kann der Teig übergären – ideal sind 3–4 °C (unterstes Fach).`,
    });
  } else if (calc.totalCtHours >= 48 && weakFlour) {
    warnings.push({
      id: 'long-ct-weak-flour',
      level: 'warn',
      message: `Für ${Math.round(calc.totalCtHours)} Std. Kaltgare braucht das Glutengerüst ein starkes Mehl (W300+ / ≥12,5 % Protein).`,
    });
  }

  if (recipe.roomTempC >= 26 && calc.totalRtHours >= 5) {
    warnings.push({
      id: 'hot-room',
      level: 'info',
      message: `Sehr warm (${recipe.roomTempC} °C): Teig schneller im Blick behalten und kühles Wasser zum Kneten verwenden.`,
    });
  }

  const extraMix = getEffectiveFlourMix(recipe);
  const totalExtraPct = extraMix.reduce((s, f) => s + f.pct, 0);
  if (totalExtraPct >= 30 && recipe.hydrationPct < 65) {
    warnings.push({
      id: 'blend-hydration',
      level: 'info',
      message: `Bei ${totalExtraPct} % Zweitmehl (${extraMix.map((f) => f.name).join(', ')}) bindet der Teig oft mehr Wasser – 2–4 % extra Hydration halten ihn geschmeidig.`,
    });
  }

  return warnings;
}

/** Returns normalized custom extra flours (supports both new flourMix array and legacy flourBlend) */
export function getEffectiveFlourMix(recipe: PizzaRecipe): { name: string; pct: number }[] {
  const raw =
    recipe.flourMix && recipe.flourMix.length > 0
      ? recipe.flourMix
      : recipe.flourBlend && recipe.flourBlend.pct > 0
        ? [recipe.flourBlend]
        : [];
  const clean: { name: string; pct: number }[] = [];
  let usedPct = 0;
  for (const item of raw) {
    const name = item.name.trim();
    const pct = Math.min(90 - usedPct, Math.max(0, Math.round(item.pct)));
    if (name && pct > 0) {
      clean.push({ name, pct });
      usedPct += pct;
    }
    if (usedPct >= 90) break;
  }
  return clean;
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
 */
export function estimateFreshYeastPct(
  rtHours: number,
  ctHours: number,
  roomTempC: number,
  fridgeTempC: number,
  saltPct: number,
): number {
  const rtFactor = Math.pow(2.2, (roomTempC - 20) / 10);
  const ctFactor = Math.pow(2.2, (fridgeTempC - 20) / 10) * 0.65;
  const effectiveHoursAt20C =
    Math.max(0.5, rtHours * rtFactor + ctHours * ctFactor + (ctHours > 0 ? 1.2 : 0));

  const saltModifier = 1 + Math.max(0, saltPct - 2) * 0.08;
  const rawPct = (3.9 / Math.pow(effectiveHoursAt20C, 1.03)) * saltModifier;
  return Math.min(2.5, Math.max(0.04, roundGrams(rawPct, 3)));
}

/**
 * Full Baker's Math calculation with optional Poolish or Biga preferment,
 * optional secondary flour blend, Kefir water replacement, and Sourdough (100% hydration) accounting.
 */
export function calculateDough(recipe: PizzaRecipe): IngredientBreakdown {
  const { rtHours, ctHours, totalMinutes } = computeFermentationHours(recipe);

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
      const sourdoughPct = Math.min(24, Math.max(6, roundGrams(autoFreshPct * 55, 1)));
      effectiveYeastPct = sourdoughPct;
    }
  } else {
    effectiveYeastPct = Math.max(0, recipe.manualYeastPct);
  }

  const commercialYeastPct = recipe.yeastType === 'sourdough' ? 0 : effectiveYeastPct;
  const kefirPct = Math.max(0, recipe.kefirPct ?? 0);
  const totalPct =
    100 +
    kefirPct * (1 - KEFIR_WATER_SHARE) +
    recipe.hydrationPct +
    recipe.saltPct +
    recipe.oilPct +
    recipe.sugarPct +
    commercialYeastPct;

  const totalFlourG =
    recipe.targetFlourG ?? (Math.max(50, recipe.ballCount * recipe.ballWeightG) * 100) / totalPct;
  const totalDoughWeightG = (totalFlourG * totalPct) / 100;
  const totalWaterG = totalFlourG * (recipe.hydrationPct / 100);
  const saltG = totalFlourG * (recipe.saltPct / 100);
  const oilG = totalFlourG * (recipe.oilPct / 100);
  const sugarG = totalFlourG * (recipe.sugarPct / 100);
  const totalYeastG = totalFlourG * (effectiveYeastPct / 100);

  const prefEnabled = recipe.preferment.type !== 'none' && recipe.preferment.flourPct > 0;
  let prefFlourG = 0;
  let prefWaterG = 0;
  let prefYeastG = 0;

  if (prefEnabled) {
    const safeFlourPct = Math.min(100, Math.max(5, recipe.preferment.flourPct));
    prefFlourG = totalFlourG * (safeFlourPct / 100);
    prefWaterG = Math.min(totalWaterG, prefFlourG * (recipe.preferment.hydrationPct / 100));

    if (recipe.yeastType === 'sourdough') {
      prefYeastG = totalYeastG;
    } else {
      const prefFreshYeastG = prefFlourG * (recipe.preferment.yeastPct / 100);
      prefYeastG =
        recipe.yeastType === 'dry' ? prefFreshYeastG * FRESH_TO_DRY_RATIO : prefFreshYeastG;
      prefYeastG = Math.max(0.05, prefYeastG);
    }
  }

  let mainFlourG = totalFlourG - prefFlourG;
  let mainWaterG = totalWaterG - prefWaterG;
  let mainYeastG = prefEnabled ? Math.max(0, totalYeastG - prefYeastG) : totalYeastG;

  if (recipe.yeastType === 'sourdough') {
    const starterFlour = totalYeastG / 2;
    const starterWater = totalYeastG / 2;
    mainFlourG = Math.max(0, mainFlourG - starterFlour);
    mainWaterG = Math.max(0, mainWaterG - starterWater);
  }

  const kefirG = Math.min(totalFlourG * (kefirPct / 100), mainWaterG / KEFIR_WATER_SHARE);
  mainWaterG = Math.max(0, mainWaterG - kefirG * KEFIR_WATER_SHARE);

  const actualTotalYeastG = prefEnabled ? prefYeastG + mainYeastG : totalYeastG;

  // Optional custom multi-flour mix (additional flours subtracted from main dough primary flour)
  const extraMix = getEffectiveFlourMix(recipe);
  let flourParts: { name: string; pct: number; grams: number }[] | undefined;
  let secondaryFlourG = 0;
  let secondaryFlourName: string | undefined;

  if (extraMix.length > 0 && mainFlourG > 0) {
    const totalExtraPct = extraMix.reduce((s, f) => s + f.pct, 0);
    const desiredExtraG = extraMix.map((f) => totalFlourG * (f.pct / 100));
    const sumDesiredExtraG = desiredExtraG.reduce((s, g) => s + g, 0);
    // Scale down proportionally only if preferment + sourdough left less mainFlourG than extraMix needs
    const scale = sumDesiredExtraG > mainFlourG ? mainFlourG / sumDesiredExtraG : 1;
    const extraParts = extraMix.map((f, idx) => ({
      name: f.name,
      pct: f.pct,
      grams: roundGrams(desiredExtraG[idx] * scale, 1),
    }));
    const usedExtraG = extraParts.reduce((s, p) => s + p.grams, 0);
    const primaryGrams = roundGrams(Math.max(0, mainFlourG - usedExtraG), 1);

    flourParts = [
      {
        name: recipe.flourRecommendation,
        pct: Math.max(0, 100 - totalExtraPct),
        grams: primaryGrams,
      },
      ...extraParts,
    ];
    secondaryFlourG = extraParts[0].grams;
    secondaryFlourName = extraParts[0].name;
  }

  return {
    totalDoughWeightG: roundGrams(totalDoughWeightG, 0),
    totalFlourG: roundGrams(totalFlourG, 1),
    flourParts,
    secondaryFlourG: secondaryFlourG > 0 ? secondaryFlourG : undefined,
    secondaryFlourName,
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
