import { describe, expect, it } from 'vitest';
import { PRESET_RECIPES } from '../../data/presets';
import { calculateDough } from '../doughMath';
import { mergeWithPresets } from '../storage';

describe('preset recipes', () => {
  it('have unique ids', () => {
    const ids = PRESET_RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const recipe of PRESET_RECIPES) {
    describe(recipe.name, () => {
      const calc = calculateDough(recipe);

      it('ends with a single bake step with time for baking, preceded by preheat', () => {
        const last = recipe.steps[recipe.steps.length - 1];
        expect(last.category).toBe('bake');
        expect(last.durationMinutes).toBeGreaterThan(0);
        expect(recipe.steps[recipe.steps.length - 2].category).toBe('preheat');
        expect(recipe.steps.filter((s) => s.category === 'bake')).toHaveLength(1);
        expect(new Set(recipe.steps.map((s) => s.id)).size).toBe(recipe.steps.length);
      });

      it('has non-negative ingredient amounts that add up to the dough weight', () => {
        const values = [
          calc.mainDough.flourG,
          calc.mainDough.waterG,
          calc.mainDough.yeastG,
          calc.preferment.flourG,
          calc.preferment.waterG,
          calc.preferment.yeastG,
        ];
        values.forEach((v) => expect(v).toBeGreaterThanOrEqual(0));
        const sum =
          calc.mainDough.flourG +
          calc.mainDough.waterG +
          calc.mainDough.yeastG +
          calc.mainDough.saltG +
          calc.mainDough.oilG +
          calc.mainDough.sugarG +
          calc.mainDough.kefirG +
          calc.mainDough.prefermentG;
        expect(Math.abs(sum - calc.totalDoughWeightG)).toBeLessThan(2);
      });

      it('holds total flour fixed as portions and hydration change', () => {
        for (const ballCount of [2, 6]) {
          const scaled = calculateDough({ ...recipe, ballCount, targetFlourG: 500, hydrationPct: 70 });
          expect(scaled.totalFlourG).toBe(500);
          expect(scaled.totalWaterG).toBe(350);
        }
      });

      it('uses a plausible amount of leavening', () => {
        if (recipe.yeastType === 'sourdough') {
          expect(calc.effectiveYeastPct).toBeGreaterThanOrEqual(5);
          expect(calc.effectiveYeastPct).toBeLessThanOrEqual(30);
        } else {
          const freshPct = (calc.freshYeastEquivG / calc.totalFlourG) * 100;
          expect(freshPct).toBeGreaterThan(0.08);
          expect(freshPct).toBeLessThan(2);
        }
      });
    });
  }
});

describe('mergeWithPresets', () => {
  const [a, b] = PRESET_RECIPES;

  it('updates unedited presets, keeps edited ones and custom recipes', () => {
    const oldA = { ...a, hydrationPct: 50 }; // unedited old version (createdAt === updatedAt)
    const editedB = { ...b, hydrationPct: 99, updatedAt: '2026-06-01T00:00:00.000Z' };
    const custom = { ...a, id: 'custom-1', isPreset: false };
    const merged = mergeWithPresets([oldA, editedB, custom], [a.id, b.id]);
    expect(merged.find((r) => r.id === a.id)!.hydrationPct).toBe(a.hydrationPct);
    expect(merged.find((r) => r.id === b.id)!.hydrationPct).toBe(99);
    expect(merged.find((r) => r.id === 'custom-1')).toBeDefined();
    // new presets are appended
    expect(merged.length).toBe(PRESET_RECIPES.length + 1);
  });

  it('does not re-add presets the user deleted', () => {
    const merged = mergeWithPresets([b], PRESET_RECIPES.map((p) => p.id));
    expect(merged.map((r) => r.id)).toEqual([b.id]);
  });
});
