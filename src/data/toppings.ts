/**
 * Classic pizza toppings with amounts per pizza for a ~250 g dough ball (≈ 30 cm).
 * Amounts are scaled with the dough ball weight (≈ pizza area).
 */

export type ToppingUnit = 'g' | 'ml' | 'Blätter' | 'Zehe';

export interface ToppingIngredient {
  /** Aggregation key – identical keys are summed up across pizzas */
  key: string;
  name: string;
  amount: number;
  unit: ToppingUnit;
  /** Pantry staples (oil, oregano …) land in the "Vorrat" group of the shopping list */
  pantry?: boolean;
}

export interface PizzaTopping {
  id: string;
  name: string;
  emoji: string;
  hint: string;
  ingredients: ToppingIngredient[];
}

const TOMATO = (amount: number): ToppingIngredient => ({
  key: 'tomato',
  name: 'Tomaten (Pelati / San Marzano)',
  amount,
  unit: 'g',
});
const MOZZARELLA = (amount: number): ToppingIngredient => ({
  key: 'mozzarella',
  name: 'Mozzarella (Fior di Latte)',
  amount,
  unit: 'g',
});
const BASIL = (amount: number): ToppingIngredient => ({ key: 'basil', name: 'Basilikum', amount, unit: 'Blätter' });
const OIL = (amount: number): ToppingIngredient => ({
  key: 'olive-oil',
  name: 'Olivenöl zum Beträufeln',
  amount,
  unit: 'ml',
  pantry: true,
});
const PARMESAN = (amount: number): ToppingIngredient => ({ key: 'parmesan', name: 'Parmesan / Grana', amount, unit: 'g' });

export const PIZZA_TOPPINGS: PizzaTopping[] = [
  {
    id: 'margherita',
    name: 'Margherita',
    emoji: '🍅',
    hint: 'Tomate, Fior di Latte, Basilikum',
    ingredients: [TOMATO(80), MOZZARELLA(100), BASIL(4), PARMESAN(5), OIL(5)],
  },
  {
    id: 'marinara',
    name: 'Marinara',
    emoji: '🧄',
    hint: 'Tomate, Knoblauch, Oregano – ohne Käse',
    ingredients: [
      TOMATO(100),
      { key: 'garlic', name: 'Knoblauch', amount: 1, unit: 'Zehe' },
      { key: 'oregano', name: 'Oregano (getrocknet)', amount: 1, unit: 'g', pantry: true },
      OIL(8),
    ],
  },
  {
    id: 'diavola',
    name: 'Diavola',
    emoji: '🌶️',
    hint: 'Scharfe Salami, Chili',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      { key: 'salami', name: 'Salami piccante', amount: 40, unit: 'g' },
      { key: 'chili', name: 'Chiliflocken / Chiliöl', amount: 1, unit: 'g', pantry: true },
      BASIL(2),
    ],
  },
  {
    id: 'funghi',
    name: 'Funghi',
    emoji: '🍄',
    hint: 'Champignons',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      { key: 'mushrooms', name: 'Champignons', amount: 60, unit: 'g' },
      PARMESAN(5),
      OIL(5),
    ],
  },
  {
    id: 'prosciutto-rucola',
    name: 'Prosciutto e Rucola',
    emoji: '🥓',
    hint: 'Nach dem Backen belegt',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      { key: 'prosciutto', name: 'Prosciutto crudo', amount: 40, unit: 'g' },
      { key: 'rocket', name: 'Rucola', amount: 15, unit: 'g' },
      PARMESAN(10),
    ],
  },
  {
    id: 'capricciosa',
    name: 'Capricciosa',
    emoji: '🫒',
    hint: 'Schinken, Pilze, Artischocken, Oliven',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      { key: 'ham', name: 'Kochschinken', amount: 40, unit: 'g' },
      { key: 'mushrooms', name: 'Champignons', amount: 40, unit: 'g' },
      { key: 'artichokes', name: 'Artischockenherzen', amount: 40, unit: 'g' },
      { key: 'olives', name: 'Oliven (entsteint)', amount: 15, unit: 'g' },
    ],
  },
  {
    id: 'quattro-formaggi',
    name: 'Quattro Formaggi',
    emoji: '🧀',
    hint: 'Vier Käse, weiß',
    ingredients: [
      MOZZARELLA(60),
      { key: 'gorgonzola', name: 'Gorgonzola', amount: 30, unit: 'g' },
      { key: 'fontina', name: 'Fontina / Taleggio', amount: 30, unit: 'g' },
      PARMESAN(15),
    ],
  },
  {
    id: 'vegetariana',
    name: 'Vegetariana',
    emoji: '🫑',
    hint: 'Paprika, Zucchini, rote Zwiebel',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      { key: 'pepper', name: 'Paprika', amount: 50, unit: 'g' },
      { key: 'zucchini', name: 'Zucchini', amount: 50, unit: 'g' },
      { key: 'red-onion', name: 'Rote Zwiebel', amount: 20, unit: 'g' },
      OIL(5),
    ],
  },
  {
    id: 'bianca-patate',
    name: 'Bianca Patate',
    emoji: '🥔',
    hint: 'Kartoffel, Rosmarin, Crème fraîche',
    ingredients: [
      { key: 'creme-fraiche', name: 'Crème fraîche', amount: 40, unit: 'g' },
      MOZZARELLA(80),
      { key: 'potatoes', name: 'Kartoffeln (festkochend)', amount: 80, unit: 'g' },
      { key: 'red-onion', name: 'Rote Zwiebel', amount: 20, unit: 'g' },
      { key: 'rosemary', name: 'Rosmarin', amount: 1, unit: 'g', pantry: true },
      OIL(5),
    ],
  },
];
