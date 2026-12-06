import { describe, expect, it } from 'vitest';
import { PRESET_RECIPES } from '../../data/presets';
import { PIZZA_TOPPINGS, type PizzaTopping } from '../../data/toppings';
import { calculateDough, calculateWaterTemp, getDoughGuardrails } from '../doughMath';
import {
  buildShoppingList,
  getAllToppings,
  getPerPizzaIngredients,
  matchesToppingDiet,
} from '../shopping';
import { buildFullBackup, parseImportPayload } from '../storage';
import { createBakeSession, snoozeSessionStep } from '../timeline';

describe('DDT water temperature & guardrails', () => {
  it('recommends cooler water for machine mixing than hand mixing', () => {
    const hand = calculateWaterTemp(22, 'hand', 'none');
    const machine = calculateWaterTemp(22, 'machine', 'none');
    expect(machine.waterTempC).toBeLessThan(hand.waterTempC);
    expect(hand.waterTempC).toBe(23); // 3*23 - 22 - 22 - 2 = 23
    expect(machine.waterTempC).toBe(18); // 3*23 - 22 - 22 - 7 = 18
  });

  it('clamps water temp safely in hot summer rooms', () => {
    const hot = calculateWaterTemp(32, 'machine', 'none');
    expect(hot.waterTempC).toBeGreaterThanOrEqual(2);
    expect(hot.label).toContain('kalt');
  });

  it('warns about high hydration with weak flour and warm fridge on long cold ferments', () => {
    const base = PRESET_RECIPES.find((r) => r.id === 'neapolitan-72h')!;
    const warmFridge = { ...base, fridgeTempC: 7, hydrationPct: 78, flourRecommendation: 'Type 405' };
    const calc = calculateDough(warmFridge);
    const guardrails = getDoughGuardrails(warmFridge, calc);
    expect(guardrails.some((g) => g.id === 'high-hydr-weak-flour')).toBe(true);
    expect(guardrails.some((g) => g.id === 'long-ct-warm-fridge')).toBe(true);
  });

  it('splits secondary flour blend cleanly without changing total flour weight', () => {
    const neo = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
    const baseCalc = calculateDough(neo);
    const blendRecipe = { ...neo, flourBlend: { name: 'Vollkornweizen', pct: 20 } };
    const blendCalc = calculateDough(blendRecipe);
    expect(blendCalc.totalFlourG).toBe(baseCalc.totalFlourG);
    expect(blendCalc.secondaryFlourName).toBe('Vollkornweizen');
    expect(Math.abs((blendCalc.secondaryFlourG ?? 0) - blendCalc.totalFlourG * 0.2)).toBeLessThan(1);

    const shop = buildShoppingList(blendRecipe, blendCalc, { margherita: 4 });
    expect(shop.some((i) => i.key === 'flour-secondary')).toBe(true);
  });

  it('splits multi-flour custom combinations cleanly and sums to 100%', () => {
    const neo = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
    const multiRecipe = {
      ...neo,
      flourMix: [
        { name: 'Tipo 1', pct: 20 },
        { name: 'Semola rimacinata', pct: 10 },
      ],
    };
    const calc = calculateDough(multiRecipe);
    expect(calc.flourParts).toHaveLength(3);
    expect(calc.flourParts![0].pct).toBe(70);
    expect(calc.flourParts![1].pct).toBe(20);
    expect(calc.flourParts![2].pct).toBe(10);
    const sumG = calc.flourParts!.reduce((s, p) => s + p.grams, 0);
    expect(Math.abs(sumG - calc.totalFlourG)).toBeLessThan(1);

    const shop = buildShoppingList(multiRecipe, calc, { margherita: 4 });
    expect(shop.some((i) => i.key === 'flour')).toBe(true);
    expect(shop.some((i) => i.key === 'flour-secondary')).toBe(true);
    expect(shop.some((i) => i.key === 'flour-extra-1')).toBe(true);
  });
});

describe('toppings scaling, diet filters & custom toppings', () => {
  it('scales per-pizza ingredients proportionally to ball weight', () => {
    const margherita = PIZZA_TOPPINGS.find((t) => t.id === 'margherita')!;
    const standard = getPerPizzaIngredients(margherita, 250);
    const tray = getPerPizzaIngredients(margherita, 750);
    expect(standard.before.length).toBeGreaterThan(0);
    expect(tray.before[0].amountText).not.toBe(standard.before[0].amountText);
  });

  it('classifies vegetarian, vegan, spicy, and tomato-free toppings accurately', () => {
    const marinara = PIZZA_TOPPINGS.find((t) => t.id === 'marinara')!;
    const diavola = PIZZA_TOPPINGS.find((t) => t.id === 'diavola')!;
    const margherita = PIZZA_TOPPINGS.find((t) => t.id === 'margherita')!;

    expect(matchesToppingDiet(marinara, 'vegan')).toBe(true);
    expect(matchesToppingDiet(marinara, 'vegetarisch')).toBe(true);
    expect(matchesToppingDiet(margherita, 'vegetarisch')).toBe(true);
    expect(matchesToppingDiet(margherita, 'vegan')).toBe(false);
    expect(matchesToppingDiet(diavola, 'vegetarisch')).toBe(false);
    expect(matchesToppingDiet(diavola, 'scharf')).toBe(true);
    expect(matchesToppingDiet(margherita, 'ohne-tomate')).toBe(false);
  });

  it('integrates custom toppings into catalogue and shopping list', () => {
    const custom: PizzaTopping = {
      id: 'custom-truffle',
      name: 'Haus-Trüffel',
      emoji: '🍄',
      category: 'klassisch',
      isCustom: true,
      hint: 'Trüffelcreme, Mozzarella',
      howTo: 'Kurz backen und genießen.',
      ingredients: [{ key: 'truffle-cream', name: 'Trüffelcreme', amount: 40, unit: 'g' }],
    };
    const neo = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
    const catalogue = getAllToppings([custom]);
    const list = buildShoppingList(neo, calculateDough(neo), { 'custom-truffle': 2 }, catalogue);
    expect(list.some((i) => i.key === 'top-truffle-cream')).toBe(true);
  });
});

describe('timeline snooze, topping snapshots & full backup', () => {
  it('snapshots toppings on Backplan creation and snoozes steps cleanly', () => {
    const neo = PRESET_RECIPES[0];
    const start = new Date('2026-12-06T12:00:00.000Z');
    const session = createBakeSession(neo, 'custom_start', start, 5, { margherita: 2, diavola: 2 });
    expect(session.toppingCounts).toEqual({ margherita: 2, diavola: 2 });

    const snoozed = snoozeSessionStep(session, 1, 10, start.getTime());
    const origMs = new Date(session.steps[1].scheduledAt).getTime();
    const newMs = new Date(snoozed.steps[1].scheduledAt).getTime();
    expect(newMs - origMs).toBe(10 * 60_000);
  });

  it('round-trips full v2 backup and stays backward-compatible with recipe arrays', () => {
    const neo = PRESET_RECIPES[0];
    const session = createBakeSession(neo, 'start_now', new Date('2026-12-06T12:00:00.000Z'));
    const backup = buildFullBackup({
      recipes: [neo],
      sessions: [session],
      bakeLogs: [
        {
          id: 'log-1',
          recipeId: neo.id,
          recipeName: neo.name,
          date: '2026-12-06T18:00:00.000Z',
          rating: 5,
          tags: ['Perfekter Rand'],
          note: 'Mega gut',
          hydrationPct: neo.hydrationPct,
          ballCount: neo.ballCount,
          ballWeightG: neo.ballWeightG,
          ovenTempC: neo.ovenTempC,
        },
      ],
      customToppings: [],
    });

    const parsedFull = parseImportPayload(backup);
    expect(parsedFull?.recipes.length).toBe(1);
    expect(parsedFull?.sessions?.length).toBe(1);
    expect(parsedFull?.bakeLogs?.length).toBe(1);

    const parsedLegacy = parseImportPayload([neo]);
    expect(parsedLegacy?.recipes.length).toBe(1);
    expect(parsedLegacy?.sessions).toBeUndefined();
  });
});
