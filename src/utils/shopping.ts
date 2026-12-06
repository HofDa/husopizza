import { PIZZA_TOPPINGS, type PizzaTopping, type ToppingIngredient } from '../data/toppings';
import type { IngredientBreakdown, PizzaRecipe } from '../types/pizza';
import { formatWeight } from './doughMath';

export type ShoppingGroup = 'Teig' | 'Belag' | 'Vorrat';

export type ToppingDietFilter = 'all' | 'vegetarisch' | 'vegan' | 'scharf' | 'ohne-tomate';

export interface ShoppingItem {
  key: string;
  name: string;
  amount: string;
  /** What to actually buy, e.g. "2 Kugeln à 125 g" */
  buy?: string;
  group: ShoppingGroup;
}

/** Topping amounts are defined for a 250 g dough ball (≈ 30 cm pizza) */
const REFERENCE_BALL_G = 250;

const PACKS: Record<string, { size: number; label: (n: number) => string }> = {
  flour: { size: 1000, label: (n) => `${n} × 1 kg` },
  kefir: { size: 500, label: (n) => `${n} × 500 g Flasche` },
  'fresh-yeast': { size: 42, label: (n) => (n === 1 ? '1 Würfel (42 g)' : `${n} Würfel à 42 g`) },
  'dry-yeast': { size: 7, label: (n) => (n === 1 ? '1 Päckchen (7 g)' : `${n} Päckchen à 7 g`) },
  mozzarella: { size: 125, label: (n) => (n === 1 ? '1 Kugel à 125 g' : `${n} Kugeln à 125 g`) },
  tomato: { size: 400, label: (n) => (n === 1 ? '1 Dose à 400 g' : `${n} Dosen à 400 g`) },
  basil: { size: 25, label: (n) => (n === 1 ? '1 Topf' : `${n} Töpfe`) },
  garlic: { size: 10, label: (n) => (n === 1 ? '1 Knolle' : `${n} Knollen`) },
  mushrooms: { size: 250, label: (n) => (n === 1 ? '1 Schale à 250 g' : `${n} Schalen à 250 g`) },
  rocket: { size: 125, label: (n) => (n === 1 ? '1 Packung à 125 g' : `${n} Packungen à 125 g`) },
  'creme-fraiche': { size: 200, label: (n) => (n === 1 ? '1 Becher à 200 g' : `${n} Becher à 200 g`) },
  pepper: { size: 150, label: (n) => (n === 1 ? '1 Paprika' : `${n} Paprika`) },
  zucchini: { size: 250, label: (n) => (n === 1 ? '1 Zucchini' : `${n} Zucchini`) },
  'red-onion': { size: 100, label: (n) => (n === 1 ? '1 Zwiebel' : `${n} Zwiebeln`) },
  onion: { size: 120, label: (n) => (n === 1 ? '1 Zwiebel' : `${n} Zwiebeln`) },
  burrata: { size: 125, label: (n) => (n === 1 ? '1 Burrata à 125 g' : `${n} Burrata à 125 g`) },
  bufala: { size: 125, label: (n) => (n === 1 ? '1 Kugel à 125 g' : `${n} Kugeln à 125 g`) },
  tuna: { size: 130, label: (n) => (n === 1 ? '1 Dose (130 g abgetropft)' : `${n} Dosen (à 130 g abgetropft)`) },
  pineapple: { size: 340, label: (n) => (n === 1 ? '1 Dose (340 g abgetropft)' : `${n} Dosen (à 340 g abgetropft)`) },
  ricotta: { size: 250, label: (n) => (n === 1 ? '1 Becher à 250 g' : `${n} Becher à 250 g`) },
  cream: { size: 200, label: (n) => (n === 1 ? '1 Becher à 200 g' : `${n} Becher à 200 g`) },
  pesto: { size: 190, label: (n) => (n === 1 ? '1 Glas à 190 g' : `${n} Gläser à 190 g`) },
  'cherry-tomatoes': { size: 250, label: (n) => (n === 1 ? '1 Schale à 250 g' : `${n} Schalen à 250 g`) },
  'goat-cheese': { size: 150, label: (n) => (n === 1 ? '1 Rolle à 150 g' : `${n} Rollen à 150 g`) },
  prosciutto: { size: 80, label: (n) => (n === 1 ? '1 Packung à 80 g' : `${n} Packungen à 80 g`) },
  pear: { size: 180, label: (n) => (n === 1 ? '1 Birne' : `${n} Birnen`) },
  pumpkin: { size: 1000, label: (n) => (n === 1 ? '1 kleiner Hokkaido' : `${n} kleine Hokkaido`) },
  dill: { size: 20, label: (n) => (n === 1 ? '1 Bund' : `${n} Bund`) },
  sage: { size: 20, label: (n) => (n === 1 ? '1 Bund' : `${n} Bund`) },
  iceberg: { size: 400, label: () => '1 Kopf' },
  strawberries: { size: 250, label: (n) => (n === 1 ? '1 Schale à 250 g' : `${n} Schalen à 250 g`) },
  macaroni: { size: 500, label: (n) => (n === 1 ? '1 Packung à 500 g' : `${n} Packungen à 500 g`) },
  marshmallows: { size: 200, label: (n) => (n === 1 ? '1 Tüte à 200 g' : `${n} Tüten à 200 g`) },
  chocolate: { size: 100, label: (n) => (n === 1 ? '1 Tafel' : `${n} Tafeln`) },
  clams: { size: 1000, label: (n) => (n === 1 ? '1 kg Netz' : `${n} kg`) },
  'crushed-tomatoes': { size: 400, label: (n) => (n === 1 ? '1 Dose à 400 g' : `${n} Dosen à 400 g`) },
  'bbq-sauce': { size: 250, label: () => '1 Flasche' },
  'frying-oil': { size: 1000, label: (n) => (n === 1 ? '1 Liter' : `${n} Liter`) },
};

function packHint(key: string, amount: number): string | undefined {
  const pack = PACKS[key];
  if (!pack || amount <= 0) return undefined;
  return pack.label(Math.max(1, Math.ceil(amount / pack.size - 0.02)));
}

function roundAmount(amount: number, unit: string): number {
  if (unit === 'Blätter' || unit === 'Zehe' || unit === 'Stk') return Math.ceil(amount - 0.05);
  if (amount < 30) return Math.max(1, Math.round(amount));
  return Math.round(amount / 5) * 5;
}

function formatAmount(amount: number, unit: string): string {
  if (unit === 'Zehe') return amount === 1 ? '1 Zehe' : `${amount} Zehen`;
  if (unit === 'Blätter') return `${amount} Blätter`;
  if (unit === 'Stk') return `${amount} Stk`;
  if (unit === 'g') return formatWeight(amount);
  return `${amount} ${unit}`;
}

// ---------- Per-pizza scaled amounts & diet classification ----------

export interface ScaledToppingIngredient {
  key: string;
  name: string;
  amountText: string;
  after: boolean;
}

/**
 * Scales every ingredient of a single pizza to the recipe's dough ball weight (default 250 g reference).
 */
export function getPerPizzaIngredients(
  topping: PizzaTopping,
  ballWeightG: number,
): { before: ScaledToppingIngredient[]; after: ScaledToppingIngredient[] } {
  const scale = Math.max(0.4, ballWeightG / REFERENCE_BALL_G);
  const before: ScaledToppingIngredient[] = [];
  const after: ScaledToppingIngredient[] = [];

  for (const ing of topping.ingredients) {
    const rounded = roundAmount(ing.amount * scale, ing.unit);
    const amountText =
      ing.pantry && ing.unit === 'g' && rounded <= 3 ? 'etwas' : formatAmount(rounded, ing.unit);
    const item: ScaledToppingIngredient = {
      key: ing.key,
      name: ing.name,
      amountText,
      after: Boolean(ing.after),
    };
    if (ing.after) after.push(item);
    else before.push(item);
  }

  return { before, after };
}

const MEAT_OR_FISH_RE =
  /salami|ham|prosciutto|bacon|salsiccia|mortadella|nduja|tuna|salmon|anchov|chicken|beef|kebab|doner|wurst|sausage|lard|strutto|guanciale|pancetta|pepperoni|soppressata|clams|shrimp|speck|schinken|hack|hähnchen|lachs|thunfisch|sardell|muschel|ragu|ragù|bresaola|chorizo|fleisch/i;

const DAIRY_OR_ANIMAL_RE =
  /mozzarella|bufala|provola|burrata|parmesan|pecorino|creme-fraiche|gorgonzola|cheddar|ricotta|cream|goat-cheese|fontina|taleggio|scamorza|mascarpone|butter|egg|ei|honig|honey|feta|käse|cheese|sahne|joghurt|jogurt|schmand|marshmallow|nutella|nougat|chocolate|schoko|stracciatella|brick/i;

const SPICY_RE = /chili|salami-hot|piccante|nduja|hot-honey|jalapeno|peperoncino|diavola|scharf|spicy/i;

const TOMATO_RE = /tomato|tomaten|crushed-tomatoes|passata|ragu|ragù/i;

function ingredientText(ing: ToppingIngredient): string {
  return `${ing.key} ${ing.name}`;
}

export function matchesToppingDiet(topping: PizzaTopping, filter: ToppingDietFilter): boolean {
  if (filter === 'all') return true;
  const allText = topping.ingredients.map(ingredientText);
  const fullText = `${topping.name} ${topping.hint} ${allText.join(' ')}`;

  switch (filter) {
    case 'vegetarisch':
      return !allText.some((t) => MEAT_OR_FISH_RE.test(t));
    case 'vegan':
      return !allText.some((t) => MEAT_OR_FISH_RE.test(t) || DAIRY_OR_ANIMAL_RE.test(t));
    case 'scharf':
      return SPICY_RE.test(fullText);
    case 'ohne-tomate':
      return !allText.some((t) => TOMATO_RE.test(t));
  }
}

// ---------- Custom Toppings storage ----------

const CUSTOM_TOPPINGS_KEY = 'husopizza_custom_toppings_v1';

export function loadCustomToppings(): PizzaTopping[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TOPPINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is PizzaTopping =>
        Boolean(t && typeof t.id === 'string' && typeof t.name === 'string' && Array.isArray(t.ingredients)),
    );
  } catch {
    return [];
  }
}

export function saveCustomToppings(custom: PizzaTopping[]): void {
  try {
    localStorage.setItem(CUSTOM_TOPPINGS_KEY, JSON.stringify(custom));
  } catch {
    /* storage blocked */
  }
}

export function getAllToppings(customToppings: PizzaTopping[] = loadCustomToppings()): PizzaTopping[] {
  return [...customToppings, ...PIZZA_TOPPINGS];
}

// ---------- Reconcile & Shopping List ----------

/** Distributes `total` pizzas over toppings; keeps the stored choice where possible */
export function reconcileToppingCounts(
  stored: Record<string, number>,
  total: number,
  catalogue: PizzaTopping[] = getAllToppings(),
): Record<string, number> {
  const counts: Record<string, number> = {};
  let sum = 0;
  for (const t of catalogue) {
    const n = Math.max(0, Math.floor(stored[t.id] ?? 0));
    if (n > 0) {
      counts[t.id] = n;
      sum += n;
    }
  }
  if (sum === 0) return { [PIZZA_TOPPINGS[0].id]: total };
  // Too many (dough count was lowered): remove from the end of the menu first
  for (let i = catalogue.length - 1; i >= 0 && sum > total; i--) {
    const id = catalogue[i].id;
    const take = Math.min(counts[id] ?? 0, sum - total);
    if (take > 0) {
      counts[id] -= take;
      sum -= take;
      if (counts[id] === 0) delete counts[id];
    }
  }
  return counts;
}

export function buildShoppingList(
  recipe: PizzaRecipe,
  calc: IngredientBreakdown,
  toppingCounts: Record<string, number>,
  catalogue: PizzaTopping[] = getAllToppings(),
): ShoppingItem[] {
  const items: ShoppingItem[] = [];

  // --- Dough ---
  const isSourdough = recipe.yeastType === 'sourdough';
  const totalFlourToBuy = isSourdough ? calc.totalFlourG - calc.totalYeastG / 2 : calc.totalFlourG;

  if (calc.flourParts && calc.flourParts.length > 1) {
    const extraParts = calc.flourParts.slice(1);
    const extraSum = extraParts.reduce((s, p) => s + p.grams, 0);
    const primaryFlourG = Math.max(0, totalFlourToBuy - extraSum);
    items.push({
      key: 'flour',
      name: `Mehl – ${recipe.flourRecommendation}`,
      amount: formatWeight(primaryFlourG),
      buy: packHint('flour', primaryFlourG),
      group: 'Teig',
    });
    extraParts.forEach((part, idx) => {
      items.push({
        key: idx === 0 ? 'flour-secondary' : `flour-extra-${idx}`,
        name: `Mehl-Mix – ${part.name} (${part.pct} %)`,
        amount: formatWeight(part.grams),
        buy: packHint('flour', part.grams),
        group: 'Teig',
      });
    });
  } else {
    items.push({
      key: 'flour',
      name: `Mehl – ${recipe.flourRecommendation}`,
      amount: formatWeight(totalFlourToBuy),
      buy: packHint('flour', totalFlourToBuy),
      group: 'Teig',
    });
  }
  if ((calc.kefirG ?? 0) > 0) {
    items.push({
      key: 'kefir',
      name: 'Kefir',
      amount: formatWeight(calc.kefirG),
      buy: packHint('kefir', calc.kefirG),
      group: 'Teig',
    });
  }
  if (isSourdough) {
    items.push({
      key: 'starter',
      name: 'Sauerteig-Anstellgut (aktiv)',
      amount: formatWeight(calc.totalYeastG),
      buy: 'rechtzeitig auffrischen',
      group: 'Teig',
    });
  } else if (recipe.yeastType === 'fresh') {
    items.push({
      key: 'fresh-yeast',
      name: 'Frischhefe',
      amount: `${calc.totalYeastG.toFixed(1).replace('.', ',')} g`,
      buy: packHint('fresh-yeast', calc.totalYeastG),
      group: 'Teig',
    });
  } else {
    items.push({
      key: 'dry-yeast',
      name: 'Trockenhefe',
      amount: `${calc.totalYeastG.toFixed(1).replace('.', ',')} g`,
      buy: packHint('dry-yeast', calc.totalYeastG),
      group: 'Teig',
    });
  }
  items.push({ key: 'salt', name: 'Salz', amount: formatWeight(calc.saltG), group: 'Vorrat' });
  if (calc.oilG > 0)
    items.push({
      key: 'dough-oil',
      name: 'Olivenöl (Teig)',
      amount: formatWeight(calc.oilG),
      group: 'Vorrat',
    });
  if (calc.sugarG > 0)
    items.push({
      key: 'sugar',
      name: 'Zucker / Honig',
      amount: formatWeight(calc.sugarG),
      group: 'Vorrat',
    });

  // --- Toppings (scaled with dough ball weight ≈ pizza area) ---
  const scale = recipe.ballWeightG / REFERENCE_BALL_G;
  const totals = new Map<string, { name: string; unit: string; amount: number; pantry: boolean }>();
  for (const topping of catalogue) {
    const count = toppingCounts[topping.id] ?? 0;
    if (count <= 0) continue;
    for (const ing of topping.ingredients) {
      const prev = totals.get(ing.key);
      const add = ing.amount * scale * count;
      if (prev) prev.amount += add;
      else totals.set(ing.key, { name: ing.name, unit: ing.unit, amount: add, pantry: Boolean(ing.pantry) });
    }
  }
  for (const [key, t] of totals) {
    const rounded = roundAmount(t.amount, t.unit);
    items.push({
      key: `top-${key}`,
      name: t.name,
      amount: t.pantry && t.unit === 'g' && rounded <= 3 ? 'etwas' : formatAmount(rounded, t.unit),
      buy: packHint(key, rounded),
      group: t.pantry ? 'Vorrat' : 'Belag',
    });
  }

  return items;
}

// ---------- Persistent Topping Counts & Shopping Checkmarks ----------

const TOPPING_STORAGE_KEY = 'husopizza_toppings_v1';
const SHOPPING_CHECKED_KEY = 'husopizza_shopping_checked_v1';

function loadAllToppingCounts(): Record<string, Record<string, number>> {
  try {
    const raw = localStorage.getItem(TOPPING_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadToppingCounts(recipeId: string): Record<string, number> {
  return loadAllToppingCounts()[recipeId] ?? {};
}

export function saveToppingCounts(recipeId: string, counts: Record<string, number>): void {
  try {
    const all = loadAllToppingCounts();
    all[recipeId] = counts;
    localStorage.setItem(TOPPING_STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

function loadAllShoppingChecked(): Record<string, Record<string, boolean>> {
  try {
    const raw = localStorage.getItem(SHOPPING_CHECKED_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadShoppingChecked(recipeId: string): Record<string, boolean> {
  return loadAllShoppingChecked()[recipeId] ?? {};
}

export function saveShoppingChecked(recipeId: string, checked: Record<string, boolean>): void {
  try {
    const all = loadAllShoppingChecked();
    all[recipeId] = checked;
    localStorage.setItem(SHOPPING_CHECKED_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

/** Random topping mix: `total` pizzas spread over as many different toppings as possible */
export function randomToppingMix(
  ids: string[],
  total: number,
  random: () => number = Math.random,
): Record<string, number> {
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const counts: Record<string, number> = {};
  if (pool.length === 0) return counts;
  for (let i = 0; i < total; i++) {
    const id = pool[i % pool.length];
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export function shoppingListToText(
  recipe: PizzaRecipe,
  items: ShoppingItem[],
  toppingCounts: Record<string, number>,
  unitLabel: string,
  catalogue: PizzaTopping[] = getAllToppings(),
): string {
  const pizzas = catalogue
    .filter((t) => (toppingCounts[t.id] ?? 0) > 0)
    .map((t) => `${toppingCounts[t.id]}× ${t.name}`)
    .join(', ');
  const lines = [`🛒 Einkaufsliste – ${recipe.name} (${recipe.ballCount} ${unitLabel})`];
  if (pizzas) lines.push(`🍕 ${pizzas}`);
  for (const group of ['Teig', 'Belag', 'Vorrat'] as ShoppingGroup[]) {
    const groupItems = items.filter((i) => i.group === group);
    if (groupItems.length === 0) continue;
    lines.push('', `${group}:`);
    for (const i of groupItems) lines.push(`• ${i.name}: ${i.amount}${i.buy ? ` (${i.buy})` : ''}`);
  }
  return lines.join('\n');
}
