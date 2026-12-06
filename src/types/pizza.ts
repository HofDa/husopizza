export type YeastType = 'fresh' | 'dry' | 'sourdough';

export type PrefermentType = 'none' | 'poolish' | 'biga';

export type MixingMethod = 'hand' | 'machine';

export interface FlourBlend {
  /** Secondary flour name, e.g. 'Vollkornweizen', 'Semola', 'Dinkel' */
  name: string;
  /** Percentage of total flour (0–50) */
  pct: number;
}

export type StepCategory =
  | 'preferment'
  | 'mix'
  | 'fold'
  | 'ferment_rt'
  | 'ferment_ct'
  | 'ball'
  | 'preheat'
  | 'bake';

export interface TimelineStepTemplate {
  id: string;
  title: string;
  description: string;
  /** Duration in minutes until the NEXT step begins (0 for final step like baking) */
  durationMinutes: number;
  category: StepCategory;
  /** Whether a reminder notification should fire when this step begins */
  remindByDefault: boolean;
  /** Optional target temperature note, e.g. '4 °C' or '21 °C' or '450 °C' */
  tempLabel?: string;
}

export interface PizzaRecipe {
  id: string;
  name: string;
  subtitle: string;
  styleTag: string;
  description: string;
  isPreset: boolean;
  flourRecommendation: string;
  /** Optional legacy single secondary flour (migrated seamlessly to flourMix) */
  flourBlend?: FlourBlend;
  /** Optional custom multi-flour mix (additional flours; remainder up to 100% is primary flour) */
  flourMix?: FlourBlend[];
  /** Used for desired dough temperature (DDT) water temp recommendation */
  mixingMethod?: MixingMethod;
  ovenTempC: number;
  ballCount: number;
  ballWeightG: number;
  targetFlourG?: number;
  /** Baker's percentages relative to 100% total flour */
  hydrationPct: number;
  saltPct: number;
  oilPct: number;
  sugarPct: number;
  /** Milk kefir in baker's % of flour. Replaces part of the water: its water share counts towards hydrationPct. */
  kefirPct?: number;
  yeastType: YeastType;
  autoYeast: boolean;
  /** Manual yeast/starter percentage of total flour (fresh yeast equivalent if fresh, IDY if dry, starter % if sourdough) */
  manualYeastPct: number;
  roomTempC: number;
  fridgeTempC: number;
  preferment: {
    type: PrefermentType;
    /** % of total flour used in preferment (e.g. 30 for Poolish, 50-100 for Biga) */
    flourPct: number;
    /** Hydration of the preferment (100% Poolish, 44-50% Biga) */
    hydrationPct: number;
    /** Fresh yeast equivalent % of preferment flour */
    yeastPct: number;
  };
  steps: TimelineStepTemplate[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngredientBreakdown {
  totalDoughWeightG: number;
  totalFlourG: number;
  /** Optional breakdown when custom multi-flour mix is configured (sums to main dough flour) */
  flourParts?: { name: string; pct: number; grams: number }[];
  /** Optional legacy single secondary flour weight */
  secondaryFlourG?: number;
  secondaryFlourName?: string;
  totalWaterG: number;
  saltG: number;
  oilG: number;
  sugarG: number;
  /** Milk kefir (added to the main dough at room temperature) */
  kefirG: number;
  /** Effective yeast percentage of total flour (in the selected yeastType unit) */
  effectiveYeastPct: number;
  totalYeastG: number;
  freshYeastEquivG: number;
  dryYeastEquivG: number;
  /** Breakdown for preferment if enabled */
  preferment: {
    enabled: boolean;
    type: PrefermentType;
    flourG: number;
    waterG: number;
    yeastG: number;
    totalG: number;
  };
  /** Breakdown for main dough (Hauptteig) */
  mainDough: {
    flourG: number;
    waterG: number;
    saltG: number;
    oilG: number;
    sugarG: number;
    kefirG: number;
    yeastG: number;
    prefermentG: number;
  };
  totalRtHours: number;
  totalCtHours: number;
  totalDurationMinutes: number;
}

export type ScheduleMode = 'target_end' | 'start_now' | 'custom_start';

export interface ScheduledStep extends TimelineStepTemplate {
  /** ISO timestamp when this step should be performed */
  scheduledAt: string;
  /** Whether reminder is enabled for this specific step */
  reminderEnabled: boolean;
  /** ISO timestamp if completed */
  completedAt: string | null;
  /** Whether notification was already fired for this step */
  notifiedAt: string | null;
}

export interface BakeSession {
  id: string;
  recipeId: string;
  recipeName: string;
  styleTag: string;
  ballCount: number;
  ballWeightG: number;
  hydrationPct: number;
  ovenTempC: number;
  mode: ScheduleMode;
  /** Anchor timestamp (either start time or target bake time depending on mode) */
  anchorTime: string;
  /** Lead time in minutes before step time to also remind (0 = exact time) */
  reminderLeadMinutes: number;
  steps: ScheduledStep[];
  /** Checked ingredient keys for Mise-en-Place checklist */
  checkedIngredients: Record<string, boolean>;
  /** Snapshot of chosen pizza toppings when this Backplan was started */
  toppingCounts?: Record<string, number>;
  /** User exported the plan to the calendar or dismissed the calendar tip */
  calendarHintDismissed?: boolean;
  /** Whether user already logged a bake journal entry for this session */
  journalLogged?: boolean;
  createdAt: string;
  calculation: IngredientBreakdown;
  yeastType: YeastType;
  flourRecommendation: string;
}

export interface BakeLogEntry {
  id: string;
  recipeId: string;
  recipeName: string;
  sessionId?: string;
  date: string;
  rating: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  note: string;
  hydrationPct: number;
  ballCount: number;
  ballWeightG: number;
  ovenTempC: number;
}
