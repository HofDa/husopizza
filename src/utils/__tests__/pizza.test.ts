import { describe, expect, it } from 'vitest';
import { PRESET_RECIPES } from '../../data/presets';
import { calculateDough, estimateFreshYeastPct } from '../doughMath';
import { generateSessionIcs } from '../icsExport';
import {
  buildScheduledSteps,
  createBakeSession,
  getTotalDurationMinutes,
  shiftSessionFromStep,
} from '../timeline';

describe('doughMath', () => {
  it('calculates exact total dough weight and baker percentages for Neapolitan 24h', () => {
    const neo = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
    const result = calculateDough(neo);

    expect(result.totalDoughWeightG).toBe(4 * 270);
    // Sum of ingredients should equal total dough weight within rounding
    const sum =
      result.totalFlourG +
      result.totalWaterG +
      result.saltG +
      result.oilG +
      result.sugarG +
      result.totalYeastG;
    expect(Math.abs(sum - result.totalDoughWeightG)).toBeLessThan(1.5);
    expect(result.preferment.enabled).toBe(false);
    expect(result.totalYeastG).toBeGreaterThan(0.5);
    expect(result.totalYeastG).toBeLessThan(5);
  });

  it('splits flour and water cleanly for Poolish preferment', () => {
    const poolish = PRESET_RECIPES.find((r) => r.id === 'poolish-24h')!;
    const result = calculateDough(poolish);

    expect(result.preferment.enabled).toBe(true);
    expect(result.preferment.type).toBe('poolish');
    // 30% of flour in poolish, 100% hydration means preferment water == preferment flour
    expect(Math.abs(result.preferment.flourG - result.preferment.waterG)).toBeLessThan(0.5);
    expect(Math.abs(result.preferment.flourG + result.mainDough.flourG - result.totalFlourG)).toBeLessThan(0.5);
    expect(Math.abs(result.preferment.waterG + result.mainDough.waterG - result.totalWaterG)).toBeLessThan(0.5);
  });

  it('scales yeast inversely with fermentation duration and temperature', () => {
    const fast = estimateFreshYeastPct(5, 0, 22, 4, 2.5);
    const slow = estimateFreshYeastPct(6, 40, 21, 4, 3.0);
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(0.4);
    expect(slow).toBeLessThan(0.4);
  });

  it('accounts for 100% hydration sourdough starter in main flour and water', () => {
    const neo = {
      ...PRESET_RECIPES[0],
      yeastType: 'sourdough' as const,
      autoYeast: false,
      manualYeastPct: 20,
    };
    const result = calculateDough(neo);
    const starterHalf = result.totalYeastG / 2;
    expect(Math.abs(result.mainDough.flourG + starterHalf - result.totalFlourG)).toBeLessThan(0.6);
    expect(Math.abs(result.mainDough.waterG + starterHalf - result.totalWaterG)).toBeLessThan(0.6);
  });
});

describe('timeline & ICS', () => {
  it('finishes baking at the selected meal time', () => {
    const neo = PRESET_RECIPES[0];
    const totalMin = getTotalDurationMinutes(neo.steps);
    const target = new Date('2026-12-05T19:00:00.000Z');
    const scheduled = buildScheduledSteps(neo, 'target_end', target);

    const bake = scheduled[scheduled.length - 1];
    expect(Date.parse(bake.scheduledAt) + bake.durationMinutes * 60_000).toBe(target.getTime());
    const expectedStart = new Date(target.getTime() - totalMin * 60_000).toISOString();
    expect(scheduled[0].scheduledAt).toBe(expectedStart);
  });

  it('shifts remaining steps forward when a step is rescheduled', () => {
    const neo = PRESET_RECIPES[0];
    const start = new Date('2026-12-05T10:00:00.000Z');
    const session = createBakeSession(neo, 'custom_start', start, 5);
    const delayedSecond = new Date(new Date(session.steps[1].scheduledAt).getTime() + 30 * 60_000);
    const shifted = shiftSessionFromStep(session, 1, delayedSecond);

    expect(shifted.steps[0].scheduledAt).toBe(session.steps[0].scheduledAt);
    expect(shifted.steps[1].scheduledAt).toBe(delayedSecond.toISOString());
    const origEnd = new Date(session.steps[session.steps.length - 1].scheduledAt).getTime();
    const newEnd = new Date(shifted.steps[shifted.steps.length - 1].scheduledAt).getTime();
    expect(newEnd - origEnd).toBe(30 * 60_000);
  });

  it('exports valid RFC 5545 ICS calendar with VALARM reminders', () => {
    const session = createBakeSession(PRESET_RECIPES[0], 'start_now', new Date('2026-12-05T12:00:00.000Z'), 10);
    const ics = generateSessionIcs(session);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('END:VCALENDAR');
  });
});

describe('kefir', () => {
  it('replaces part of the water with kefir and keeps total weight & hydration', () => {
    const kefir = PRESET_RECIPES.find((r) => r.id === 'kefir-24h')!;
    const r = calculateDough(kefir);
    expect(r.kefirG).toBeGreaterThan(0);
    // kefir water + plain water = target hydration
    expect(Math.abs(r.mainDough.waterG + r.kefirG * 0.89 - r.totalWaterG)).toBeLessThan(1);
    const sum = r.totalFlourG + r.mainDough.waterG + r.kefirG + r.saltG + r.oilG + r.sugarG + r.totalYeastG;
    expect(Math.abs(sum - r.totalDoughWeightG)).toBeLessThan(1.5);
  });

  it('never lets kefir push the water below zero', () => {
    const base = PRESET_RECIPES.find((r) => r.id === 'neapolitan-24h')!;
    const r = calculateDough({ ...base, kefirPct: 200 });
    expect(r.mainDough.waterG).toBeGreaterThanOrEqual(0);
    expect(r.kefirG * 0.89).toBeLessThanOrEqual(r.totalWaterG + 0.5);
  });
});
