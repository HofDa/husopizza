import type {
  BakeSession,
  PizzaRecipe,
  ScheduleMode,
  ScheduledStep,
  StepCategory,
} from '../types/pizza';
import { calculateDough } from './doughMath';

export function getTotalDurationMinutes(steps: { durationMinutes: number }[]): number {
  return steps.reduce((sum, step) => sum + Math.max(0, step.durationMinutes), 0);
}

/**
 * Generates scheduled timestamps for every step based on mode:
 * - 'target_end': anchorTime is when the final step ends; works backwards.
 * - 'start_now' / 'custom_start': anchorTime is when step 0 starts; works forwards.
 */
export function buildScheduledSteps(
  recipe: PizzaRecipe,
  mode: ScheduleMode,
  anchorDate: Date,
): ScheduledStep[] {
  const totalMinutes = getTotalDurationMinutes(recipe.steps);
  const startMs =
    mode === 'target_end'
      ? anchorDate.getTime() - totalMinutes * 60_000
      : anchorDate.getTime();

  let cursorMs = startMs;
  return recipe.steps.map((step) => {
    const scheduledAt = new Date(cursorMs).toISOString();
    cursorMs += Math.max(0, step.durationMinutes) * 60_000;
    return {
      ...step,
      scheduledAt,
      reminderEnabled: step.remindByDefault,
      completedAt: null,
      notifiedAt: null,
    };
  });
}

export function createBakeSession(
  recipe: PizzaRecipe,
  mode: ScheduleMode,
  anchorDate: Date,
  reminderLeadMinutes = 0,
  toppingCounts?: Record<string, number>,
): BakeSession {
  const calculation = calculateDough(recipe);
  const steps = buildScheduledSteps(recipe, mode, anchorDate);

  return {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recipeId: recipe.id,
    recipeName: recipe.name,
    styleTag: recipe.styleTag,
    ballCount: recipe.ballCount,
    ballWeightG: recipe.ballWeightG,
    hydrationPct: recipe.hydrationPct,
    ovenTempC: recipe.ovenTempC,
    mode,
    anchorTime: anchorDate.toISOString(),
    reminderLeadMinutes,
    steps,
    checkedIngredients: {},
    toppingCounts: toppingCounts ? { ...toppingCounts } : undefined,
    createdAt: new Date().toISOString(),
    calculation,
    yeastType: recipe.yeastType,
    flourRecommendation: recipe.flourRecommendation,
  };
}

/**
 * Snoozes a specific step by `extraMinutes` from now (or its scheduled time, whichever is later)
 * and ripples all following steps accordingly.
 */
export function snoozeSessionStep(
  session: BakeSession,
  stepIndex: number,
  extraMinutes = 10,
  nowMs = Date.now(),
): BakeSession {
  const step = session.steps[stepIndex];
  if (!step) return session;
  const baseMs = Math.max(nowMs, new Date(step.scheduledAt).getTime());
  return shiftSessionFromStep(session, stepIndex, new Date(baseMs + extraMinutes * 60_000));
}

/**
 * Shift all remaining uncompleted steps starting AFTER stepIndex by deltaMs,
 * or anchor the step at stepIndex to a new timestamp and ripple forward.
 */
export function shiftSessionFromStep(
  session: BakeSession,
  stepIndex: number,
  newStepTime: Date,
): BakeSession {
  const steps = [...session.steps];
  if (stepIndex < 0 || stepIndex >= steps.length) return session;

  let cursorMs = newStepTime.getTime();
  for (let i = stepIndex; i < steps.length; i++) {
    const step = steps[i];
    steps[i] = {
      ...step,
      scheduledAt: new Date(cursorMs).toISOString(),
      // Reset notification marker if pushed into the future
      notifiedAt: cursorMs > Date.now() ? null : step.notifiedAt,
    };
    cursorMs += Math.max(0, step.durationMinutes) * 60_000;
  }

  return {
    ...session,
    steps,
  };
}

/**
 * Updates the duration of one step and ripples subsequent steps forward.
 */
export function updateSessionStepDuration(
  session: BakeSession,
  stepIndex: number,
  newDurationMinutes: number,
): BakeSession {
  const steps = [...session.steps];
  if (stepIndex < 0 || stepIndex >= steps.length) return session;

  const safeDur = Math.max(0, Math.round(newDurationMinutes));
  steps[stepIndex] = { ...steps[stepIndex], durationMinutes: safeDur };

  let cursorMs = new Date(steps[stepIndex].scheduledAt).getTime() + safeDur * 60_000;
  for (let i = stepIndex + 1; i < steps.length; i++) {
    steps[i] = {
      ...steps[i],
      scheduledAt: new Date(cursorMs).toISOString(),
      notifiedAt: cursorMs > Date.now() ? null : steps[i].notifiedAt,
    };
    cursorMs += Math.max(0, steps[i].durationMinutes) * 60_000;
  }

  return { ...session, steps };
}

export function formatDuration(minutes: number): string {
  if (minutes <= 0) return 'Finale';
  const totalMins = Math.round(minutes);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} T`);
  if (hours > 0) parts.push(`${hours} Std.`);
  if (mins > 0) parts.push(`${mins} Min.`);
  return parts.join(' ');
}

export function formatTimeShort(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export function formatDayAndTime(isoOrDate: string | Date, now = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / (24 * 3600_000));

  const time = formatTimeShort(d);
  if (diffDays === 0) return `Heute, ${time}`;
  if (diffDays === 1) return `Morgen, ${time}`;
  if (diffDays === -1) return `Gestern, ${time}`;

  const weekday = d.toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
  return `${weekday}, ${time}`;
}

export function formatCountdown(targetIso: string, nowMs: number): string {
  const diffMs = new Date(targetIso).getTime() - nowMs;
  const absMs = Math.abs(diffMs);
  const totalSec = Math.floor(absMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  let body: string;
  if (days > 0) {
    body = `${days}T ${hours}h ${pad(minutes)}m`;
  } else if (hours > 0) {
    body = `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  } else {
    body = `${pad(minutes)}:${pad(seconds)}`;
  }

  return diffMs < 0 ? `vor ${body}` : `in ${body}`;
}

export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getSuggestedBakeDate(totalMinutes: number): Date {
  const now = new Date();
  // Suggest a sensible upcoming evening (19:00) that is at least totalMinutes + 15 min from now
  const minReadyMs = now.getTime() + (totalMinutes + 15) * 60_000;
  const candidate = new Date(minReadyMs);
  candidate.setMinutes(0, 0, 0);

  if (candidate.getHours() < 18) {
    candidate.setHours(19, 0, 0, 0);
  } else if (candidate.getHours() > 21) {
    candidate.setDate(candidate.getDate() + 1);
    candidate.setHours(19, 0, 0, 0);
  } else {
    // Round up to next half hour
    candidate.setTime(minReadyMs);
    const rem = candidate.getMinutes() % 30;
    if (rem > 0) candidate.setMinutes(candidate.getMinutes() + (30 - rem), 0, 0);
  }

  return candidate;
}

export function getCategoryLabel(category: StepCategory): string {
  switch (category) {
    case 'preferment':
      return 'Vorteig';
    case 'mix':
      return 'Kneten';
    case 'fold':
      return 'Falten';
    case 'ferment_rt':
      return 'Raumgare';
    case 'ferment_ct':
      return 'Kühlschrank';
    case 'ball':
      return 'Stückgare';
    case 'preheat':
      return 'Vorheizen';
    case 'bake':
      return 'Backen';
  }
}
