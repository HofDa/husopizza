import { describe, expect, it } from 'vitest';
import { PRESET_RECIPES } from '../../data/presets';
import { calculateDough } from '../doughMath';
import { decodePayload, encodePayload, normalizeRecipe, recipeFingerprint } from '../share';
import { buildShoppingList, reconcileToppingCounts, shoppingListToText } from '../shopping';

describe('share links', () => {
  it('round-trips every preset through the compressed payload', async () => {
    for (const recipe of PRESET_RECIPES) {
      const payload = await encodePayload(JSON.stringify(recipe));
      expect(payload.startsWith('z')).toBe(true);
      expect(payload).toMatch(/^[A-Za-z0-9_-]+$/);
      // Links stay short enough for messengers
      expect(payload.length).toBeLessThan(3500);
      const back = normalizeRecipe(JSON.parse((await decodePayload(payload))!));
      expect(back && recipeFingerprint(back)).toBe(recipeFingerprint(recipe));
    }
  });

  it('rejects garbage and clamps hostile numbers', async () => {
    expect(await decodePayload('zNOT-VALID')).toBeNull();
    expect(normalizeRecipe({ foo: 1 })).toBeNull();
    expect(normalizeRecipe({ name: 'x', steps: [] })).toBeNull();
    const r = normalizeRecipe({
      name: 'Evil',
      ballCount: 1e9,
      hydrationPct: -5,
      steps: [{ title: 'a', durationMinutes: 1e12, category: 'nope' }],
    })!;
    expect(r.ballCount).toBe(50);
    expect(r.hydrationPct).toBe(40);
    expect(r.steps[0].category).toBe('ferment_rt');
    expect(r.steps[0].durationMinutes).toBe(14 * 24 * 60);
    expect(r.isPreset).toBe(false);
  });
});

describe('shopping list', () => {
  const neo = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;

  it('defaults to all Margherita and fits the pizza count when it shrinks', () => {
    expect(reconcileToppingCounts({}, 4)).toEqual({ margherita: 4 });
    expect(reconcileToppingCounts({ margherita: 2, diavola: 2 }, 3)).toEqual({ margherita: 2, diavola: 1 });
  });

  it('adds up toppings with pack sizes', () => {
    const items = buildShoppingList(neo, calculateDough(neo), { margherita: 2, diavola: 2 });
    const mozz = items.find((i) => i.key === 'top-mozzarella')!;
    // 2×100 + 2×90 g, scaled to 270 g balls → ~410 g → 4 balls of 125 g
    expect(mozz.amount).toBe('410 g');
    expect(mozz.buy).toBe('4 Kugeln à 125 g');
    expect(items.find((i) => i.key === 'fresh-yeast')!.buy).toBe('1 Würfel (42 g)');
    expect(items.find((i) => i.key === 'top-salami-hot')).toBeTruthy();
    const text = shoppingListToText(neo, items, { margherita: 2, diavola: 2 }, 'Pizzen');
    expect(text).toContain('2× Margherita, 2× Diavola');
    expect(text).toContain('Belag:');
  });

  it('lists kefir and starter where needed', () => {
    const kefir = PRESET_RECIPES.find((r) => r.id === 'kefir-24h')!;
    expect(buildShoppingList(kefir, calculateDough(kefir), {}).some((i) => i.key === 'kefir')).toBe(true);
    const sd = PRESET_RECIPES.find((r) => r.yeastType === 'sourdough')!;
    expect(buildShoppingList(sd, calculateDough(sd), {}).some((i) => i.key === 'starter')).toBe(true);
  });
});

describe('topping catalogue', () => {
  it('has unique ids, every category filled, complete entries', async () => {
    const { PIZZA_TOPPINGS, TOPPING_CATEGORIES } = await import('../../data/toppings');
    const ids = PIZZA_TOPPINGS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of TOPPING_CATEGORIES) {
      expect(PIZZA_TOPPINGS.filter((t) => t.category === c.id).length).toBeGreaterThanOrEqual(3);
    }
    for (const t of PIZZA_TOPPINGS) {
      expect(t.ingredients.length).toBeGreaterThan(0);
      expect(t.howTo.length).toBeGreaterThan(20);
      t.ingredients.forEach((i) => expect(i.amount).toBeGreaterThan(0));
    }
    // Award pizzas carry their story
    PIZZA_TOPPINGS.filter((t) => t.category === 'preis' || t.category === 'kult').forEach((t) => expect(t.story).toBeTruthy());
  });

  it('builds a sensible list for every single topping', async () => {
    const { PIZZA_TOPPINGS } = await import('../../data/toppings');
    const calc = calculateDough(neoRecipe());
    for (const t of PIZZA_TOPPINGS) {
      const items = buildShoppingList(neoRecipe(), calc, { [t.id]: 3 });
      items.forEach((i) => {
        expect(i.amount).not.toMatch(/NaN|undefined|^0 /);
      });
    }
  });

  it('rounds pieces up and mixes randomly but completely', async () => {
    const { randomToppingMix } = await import('../shopping');
    const africana = buildShoppingList(neoRecipe(), calculateDough(neoRecipe()), { africana: 1 });
    expect(africana.find((i) => i.key === 'top-banana')!.amount).toBe('1 Stk');
    const mix = randomToppingMix(['a', 'b', 'c'], 4, () => 0.5);
    expect(Object.values(mix).reduce((x, y) => x + y, 0)).toBe(4);
    expect(Object.keys(mix).length).toBe(3);
    expect(randomToppingMix([], 4)).toEqual({});
  });
});

function neoRecipe() {
  return PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
}
