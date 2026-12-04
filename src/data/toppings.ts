/**
 * Pizza toppings from classic to crazy, with amounts per pizza for a ~250 g dough ball
 * (≈ 30 cm). Amounts are scaled with the dough ball weight (≈ pizza area).
 */

export type ToppingUnit = 'g' | 'ml' | 'Blätter' | 'Zehe' | 'Stk';

export type ToppingCategory = 'klassisch' | 'italien' | 'gourmet' | 'preis' | 'verrueckt' | 'suess';

export interface ToppingIngredient {
  /** Aggregation key – identical keys are summed up across pizzas */
  key: string;
  name: string;
  amount: number;
  unit: ToppingUnit;
  /** Pantry staples (oil, oregano …) land in the "Vorrat" group of the shopping list */
  pantry?: boolean;
  /** Goes on after baking */
  after?: boolean;
}

export interface PizzaTopping {
  id: string;
  name: string;
  emoji: string;
  category: ToppingCategory;
  /** One-line summary shown in the list */
  hint: string;
  /** How to top & bake it */
  howTo: string;
  /** Background story / award */
  story?: string;
  ingredients: ToppingIngredient[];
}

export const TOPPING_CATEGORIES: { id: ToppingCategory; label: string }[] = [
  { id: 'klassisch', label: '🍅 Klassisch' },
  { id: 'italien', label: '🇮🇹 Italien' },
  { id: 'gourmet', label: '✨ Gourmet' },
  { id: 'preis', label: '🏆 Preisgekrönt & Kult' },
  { id: 'verrueckt', label: '🤪 Verrückt' },
  { id: 'suess', label: '🍫 Süß' },
];

// ---------- shared ingredients (same key → summed up in the shopping list) ----------
type Opts = Partial<Pick<ToppingIngredient, 'after' | 'pantry'>>;
const ing =
  (key: string, name: string, unit: ToppingUnit = 'g', base: Opts = {}) =>
  (amount: number, opts: Opts = {}): ToppingIngredient => ({ key, name, amount, unit, ...base, ...opts });

const TOMATO = ing('tomato', 'Tomaten (Pelati / San Marzano)');
const MOZZARELLA = ing('mozzarella', 'Mozzarella (Fior di Latte)');
const BUFALA = ing('bufala', 'Mozzarella di Bufala');
const PROVOLA = ing('provola', 'Provola (geräucherter Scamorza)');
const BURRATA = ing('burrata', 'Burrata', 'g', { after: true });
const BASIL = ing('basil', 'Basilikum', 'Blätter');
const OIL = ing('olive-oil', 'Olivenöl zum Beträufeln', 'ml', { pantry: true });
const PARMESAN = ing('parmesan', 'Parmesan / Grana');
const PECORINO = ing('pecorino', 'Pecorino Romano');
const OREGANO = ing('oregano', 'Oregano (getrocknet)', 'g', { pantry: true });
const PEPPER = ing('black-pepper', 'Schwarzer Pfeffer (frisch gemahlen)', 'g', { pantry: true });
const CHILI = ing('chili', 'Chiliflocken', 'g', { pantry: true });
const GARLIC = ing('garlic', 'Knoblauch', 'Zehe');
const RED_ONION = ing('red-onion', 'Rote Zwiebel');
const ONION = ing('onion', 'Zwiebel');
const MUSHROOMS = ing('mushrooms', 'Champignons');
const HAM = ing('ham', 'Kochschinken');
const SALAMI = ing('salami', 'Salami');
const SALAMI_HOT = ing('salami-hot', 'Salami piccante / Spianata');
const PROSCIUTTO = ing('prosciutto', 'Prosciutto crudo (Parma / San Daniele)', 'g', { after: true });
const ROCKET = ing('rocket', 'Rucola', 'g', { after: true });
const OLIVES = ing('olives', 'Oliven (entsteint)');
const CAPERS = ing('capers', 'Kapern');
const ARTICHOKES = ing('artichokes', 'Artischockenherzen');
const CREME_FRAICHE = ing('creme-fraiche', 'Crème fraîche');
const GORGONZOLA = ing('gorgonzola', 'Gorgonzola');
const HONEY = ing('honey', 'Honig', 'g', { pantry: true, after: true });
const HOT_HONEY = ing('hot-honey', 'Chili-Honig (Honig + Chiliflocken)', 'g', { after: true });
const CHERRY_TOMATOES = ing('cherry-tomatoes', 'Kirschtomaten');
const SAUSAGE = ing('salsiccia', 'Salsiccia (italienische Bratwurst)');
const CHEDDAR = ing('cheddar', 'Cheddar');
const BACON = ing('bacon', 'Speck / Bacon');
const PISTACHIO = ing('pistachio', 'Pistazien (gehackt)', 'g', { after: true });

export const PIZZA_TOPPINGS: PizzaTopping[] = [
  // ---------------- Klassisch ----------------
  {
    id: 'margherita',
    name: 'Margherita',
    emoji: '🍅',
    category: 'klassisch',
    hint: 'Tomate, Fior di Latte, Basilikum',
    howTo:
      'Tomaten mit etwas Salz von Hand zerdrücken, dünn verstreichen, Mozzarella zupfen und gut abtropfen lassen. Basilikum vor oder direkt nach dem Backen, zum Schluss Olivenöl.',
    story: 'Der Legende nach 1889 in Neapel für Königin Margherita gebacken – in den Farben Italiens.',
    ingredients: [TOMATO(80), MOZZARELLA(100), BASIL(4), PARMESAN(5), OIL(5)],
  },
  {
    id: 'marinara',
    name: 'Marinara',
    emoji: '🧄',
    category: 'klassisch',
    hint: 'Tomate, Knoblauch, Oregano – ohne Käse',
    howTo: 'Tomate verstreichen, Knoblauch in hauchdünnen Scheiben und Oregano darüber, kräftig Olivenöl. Fertig.',
    story: 'Die älteste Pizza Neapels – einer der zwei Klassiker, die die AVPN offiziell anerkennt.',
    ingredients: [TOMATO(100), GARLIC(1), OREGANO(1), OIL(8)],
  },
  {
    id: 'salami',
    name: 'Salami',
    emoji: '🍕',
    category: 'klassisch',
    hint: 'Der Liebling aller',
    howTo: 'Salami dünn schneiden und erst nach dem Käse auflegen, damit sie am Rand knusprig wird.',
    ingredients: [TOMATO(80), MOZZARELLA(90), SALAMI(50), OREGANO(0.5)],
  },
  {
    id: 'diavola',
    name: 'Diavola',
    emoji: '🌶️',
    category: 'klassisch',
    hint: 'Scharfe Salami, Chili',
    howTo: 'Scharfe Salami auf den Käse, nach dem Backen Chiliöl oder -flocken nach Mut.',
    ingredients: [TOMATO(80), MOZZARELLA(90), SALAMI_HOT(40), CHILI(1), BASIL(2)],
  },
  {
    id: 'funghi',
    name: 'Funghi',
    emoji: '🍄',
    category: 'klassisch',
    hint: 'Champignons',
    howTo: 'Champignons in dünne Scheiben schneiden – roh drauf, sie garen im Ofen.',
    ingredients: [TOMATO(80), MOZZARELLA(90), MUSHROOMS(60), PARMESAN(5), OIL(5)],
  },
  {
    id: 'prosciutto-funghi',
    name: 'Prosciutto e Funghi',
    emoji: '🥩',
    category: 'klassisch',
    hint: 'Kochschinken & Champignons',
    howTo: 'Schinken in Stücke zupfen, mit den Pilzscheiben auf dem Käse verteilen.',
    ingredients: [TOMATO(80), MOZZARELLA(90), HAM(50), MUSHROOMS(40)],
  },
  {
    id: 'tonno',
    name: 'Tonno e Cipolla',
    emoji: '🐟',
    category: 'klassisch',
    hint: 'Thunfisch, rote Zwiebel, Kapern',
    howTo: 'Thunfisch gut abtropfen lassen und zerpflücken, Zwiebelringe hauchdünn.',
    ingredients: [TOMATO(80), MOZZARELLA(80), ing('tuna', 'Thunfisch (abgetropft)')(60), RED_ONION(25), CAPERS(5)],
  },
  {
    id: 'quattro-stagioni',
    name: 'Quattro Stagioni',
    emoji: '🌸',
    category: 'klassisch',
    hint: 'Vier Viertel, vier Jahreszeiten',
    howTo: 'Pizza gedanklich vierteln: Schinken, Pilze, Artischocken, Oliven – jedes Viertel eine Jahreszeit.',
    ingredients: [TOMATO(80), MOZZARELLA(90), HAM(30), MUSHROOMS(30), ARTICHOKES(30), OLIVES(10)],
  },
  {
    id: 'capricciosa',
    name: 'Capricciosa',
    emoji: '🫒',
    category: 'klassisch',
    hint: 'Schinken, Pilze, Artischocken, Oliven',
    howTo: 'Wie die Quattro Stagioni – nur alles bunt durcheinander.',
    ingredients: [TOMATO(80), MOZZARELLA(90), HAM(40), MUSHROOMS(40), ARTICHOKES(40), OLIVES(15)],
  },
  {
    id: 'quattro-formaggi',
    name: 'Quattro Formaggi',
    emoji: '🧀',
    category: 'klassisch',
    hint: 'Vier Käse, weiß',
    howTo: 'Ohne Tomate: Käse in kleinen Stücken verteilen, Parmesan erst kurz vor dem Ofen darüber.',
    ingredients: [MOZZARELLA(60), GORGONZOLA(30), ing('fontina', 'Fontina / Taleggio')(30), PARMESAN(15)],
  },
  {
    id: 'vegetariana',
    name: 'Vegetariana',
    emoji: '🫑',
    category: 'klassisch',
    hint: 'Paprika, Zucchini, rote Zwiebel',
    howTo: 'Gemüse dünn schneiden, Zucchini vorher kurz salzen und trocken tupfen – sonst wird’s wässrig.',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(90),
      ing('pepper', 'Paprika')(50),
      ing('zucchini', 'Zucchini')(50),
      RED_ONION(20),
      OIL(5),
    ],
  },

  // ---------------- Italien ----------------
  {
    id: 'napoletana',
    name: 'Napoletana',
    emoji: '⚓',
    category: 'italien',
    hint: 'Sardellen, Kapern, Oregano',
    howTo: 'Sardellen und Kapern auf die Tomate, wenig Käse. In Rom heißt sie übrigens „Romana“ – und umgekehrt.',
    ingredients: [TOMATO(80), MOZZARELLA(80), ing('anchovies', 'Sardellenfilets')(15), CAPERS(5), OREGANO(0.5)],
  },
  {
    id: 'salsiccia-friarielli',
    name: 'Salsiccia e Friarielli',
    emoji: '🥬',
    category: 'italien',
    hint: 'Neapels Lieblingspizza – ohne Tomate',
    howTo:
      'Friarielli (oder Cime di Rapa / Brokkoli) mit Knoblauch und Chili kurz anbraten. Provola auf den Teig, dann Gemüse und zerpflückte Salsiccia roh obendrauf.',
    ingredients: [PROVOLA(90), SAUSAGE(70), ing('friarielli', 'Friarielli / Cime di Rapa')(70), GARLIC(1), CHILI(0.5), OIL(5)],
  },
  {
    id: 'carbonara',
    name: 'Carbonara',
    emoji: '🥚',
    category: 'italien',
    hint: 'Guanciale, Eigelb-Pecorino-Creme',
    howTo:
      'Mozzarella und Guanciale-Streifen backen. Eigelb mit Pecorino und viel Pfeffer verrühren und direkt nach dem Ofen auf die heiße Pizza streichen – die Hitze macht’s cremig.',
    story: 'Die Pizza-Version des römischen Nudel-Klassikers.',
    ingredients: [
      MOZZARELLA(80),
      ing('guanciale', 'Guanciale (oder Pancetta)')(50),
      ing('egg-yolk', 'Eigelb', 'Stk', { after: true })(1),
      PECORINO(20, { after: true }),
      PEPPER(1),
    ],
  },
  {
    id: 'mortadella-pistacchio',
    name: 'Mortadella & Pistazie',
    emoji: '💚',
    category: 'italien',
    hint: 'Pizza bianca, Burrata, Pistazien',
    howTo:
      'Weiß backen (nur Mozzarella + Öl). Nach dem Ofen hauchdünne Mortadella in Falten drauf, Burrata zupfen, gehackte Pistazien darüber.',
    story: 'Der moderne Klassiker aus Bologna & Rom, der seit Jahren jede Pizzeria-Karte erobert.',
    ingredients: [
      MOZZARELLA(80),
      ing('mortadella', 'Mortadella', 'g', { after: true })(50),
      BURRATA(60),
      PISTACHIO(10),
      OIL(5),
    ],
  },
  {
    id: 'bufalina',
    name: 'Bufalina mit Burrata',
    emoji: '🤍',
    category: 'italien',
    hint: 'Tomate, Büffelmozzarella, Burrata',
    howTo: 'Mit Tomate und Büffelmozzarella backen, nach dem Ofen eine halbe Burrata in die Mitte reißen.',
    ingredients: [TOMATO(80), BUFALA(60), BURRATA(60), BASIL(4), OIL(5)],
  },
  {
    id: 'cacio-e-pepe',
    name: 'Cacio e Pepe',
    emoji: '🧂',
    category: 'italien',
    hint: 'Pecorino & viel Pfeffer',
    howTo: 'Mozzarella und Pecorino backen, danach noch mehr Pecorino und frisch gemahlenen Pfeffer darüber.',
    ingredients: [MOZZARELLA(60), PECORINO(30), PEPPER(2), OIL(5)],
  },
  {
    id: 'bianca-patate',
    name: 'Bianca Patate',
    emoji: '🥔',
    category: 'italien',
    hint: 'Kartoffel, Rosmarin, Crème fraîche',
    howTo: 'Kartoffeln hauchdünn hobeln (Mandoline!), leicht salzen, überlappend auflegen, Rosmarin darüber.',
    ingredients: [
      CREME_FRAICHE(40),
      MOZZARELLA(80),
      ing('potatoes', 'Kartoffeln (festkochend)')(80),
      RED_ONION(20),
      ing('rosemary', 'Rosmarin', 'g', { pantry: true })(1),
      OIL(5),
    ],
  },
  {
    id: 'calzone',
    name: 'Calzone',
    emoji: '🥟',
    category: 'italien',
    hint: 'Gefüllt & zugeklappt: Ricotta, Salami',
    howTo:
      'Füllung auf eine Hälfte, zuklappen, Rand fest andrücken. Oben etwas Tomate und Käse, 1–2 Min. länger backen als eine flache Pizza.',
    ingredients: [ing('ricotta', 'Ricotta')(70), SALAMI(40), MOZZARELLA(70), TOMATO(40), PEPPER(0.5)],
  },

  // ---------------- Gourmet ----------------
  {
    id: 'birne-gorgonzola',
    name: 'Birne-Gorgonzola',
    emoji: '🍐',
    category: 'gourmet',
    hint: 'Walnüsse & Honig',
    howTo: 'Birne in dünnen Spalten auf Mozzarella und Gorgonzola, Walnüsse darüber, nach dem Backen Honig.',
    ingredients: [MOZZARELLA(60), GORGONZOLA(40), ing('pear', 'Birne')(60), ing('walnuts', 'Walnüsse')(10), HONEY(8)],
  },
  {
    id: 'feige-ziegenkaese',
    name: 'Feige & Ziegenkäse',
    emoji: '🫐',
    category: 'gourmet',
    hint: 'Prosciutto, Rucola, Balsamico',
    howTo:
      'Ziegenkäse und Feigen backen. Danach Prosciutto, Rucola und ein paar Tropfen Balsamico-Creme. Ohne frische Feigen: Feigensenf als Basis.',
    ingredients: [
      MOZZARELLA(60),
      ing('goat-cheese', 'Ziegenkäse (Rolle)')(50),
      ing('figs', 'Feigen (frisch)', 'Stk')(2),
      PROSCIUTTO(30),
      ROCKET(10),
      ing('balsamico', 'Balsamico-Creme', 'ml', { pantry: true, after: true })(5),
    ],
  },
  {
    id: 'nduja-hot-honey',
    name: '’Nduja & Hot Honey',
    emoji: '🔥',
    category: 'gourmet',
    hint: 'Scharfe Streichwurst, Burrata, Chili-Honig',
    howTo: '’Nduja in kleinen Klecksen verteilen (schmilzt im Ofen). Danach Burrata und Chili-Honig.',
    ingredients: [TOMATO(80), MOZZARELLA(70), ing('nduja', '’Nduja (kalabrische Streichwurst)')(25), BURRATA(60), HOT_HONEY(8)],
  },
  {
    id: 'pesto-burrata',
    name: 'Pesto, Kirschtomaten & Burrata',
    emoji: '🌿',
    category: 'gourmet',
    hint: 'Sommer auf der Pizza',
    howTo: 'Pesto statt Tomate als Basis, halbierte Kirschtomaten drauf. Nach dem Ofen Burrata und Basilikum.',
    ingredients: [
      ing('pesto', 'Basilikum-Pesto')(30),
      MOZZARELLA(60),
      CHERRY_TOMATOES(80),
      BURRATA(80),
      BASIL(4),
    ],
  },
  {
    id: 'trueffel-pilz',
    name: 'Trüffel-Pilz',
    emoji: '🍄‍🟫',
    category: 'gourmet',
    hint: 'Waldpilze, Crème fraîche, Trüffel',
    howTo:
      'Pilze kräftig anbraten (nicht roh – sonst wässrig). Auf Crème fraîche und Mozzarella backen, danach Trüffelöl oder frisch gehobelten Trüffel.',
    ingredients: [
      CREME_FRAICHE(40),
      MOZZARELLA(80),
      ing('mixed-mushrooms', 'Waldpilze / Kräuterseitlinge')(80),
      ing('truffle-oil', 'Trüffelöl / Trüffelcreme', 'ml', { after: true })(3),
      PARMESAN(10),
    ],
  },
  {
    id: 'kuerbis-salsiccia',
    name: 'Kürbis, Salsiccia & Salbei',
    emoji: '🎃',
    category: 'gourmet',
    hint: 'Herbst-Pizza',
    howTo: 'Hokkaido in dünnen Spalten (mit Schale), Salsiccia zerpflückt, Salbeiblätter in Öl gewendet obendrauf.',
    ingredients: [
      MOZZARELLA(80),
      ing('pumpkin', 'Hokkaido-Kürbis')(80),
      SAUSAGE(50),
      ing('sage', 'Salbei', 'Blätter')(5),
      PARMESAN(10),
    ],
  },
  {
    id: 'lachs-dill',
    name: 'Räucherlachs & Dill',
    emoji: '🐠',
    category: 'gourmet',
    hint: 'Crème fraîche, Zitrone – kalt belegt',
    howTo:
      'Nur mit Crème fraîche und roten Zwiebeln backen. Danach Räucherlachs, Dill, Zitronenabrieb und etwas Pfeffer.',
    ingredients: [
      CREME_FRAICHE(50),
      RED_ONION(15),
      ing('smoked-salmon', 'Räucherlachs', 'g', { after: true })(60),
      ing('dill', 'Dill', 'g', { after: true })(3),
      ing('lemon', 'Bio-Zitrone', 'Stk', { after: true })(0.25),
    ],
  },
  {
    id: 'flammkuchen',
    name: 'Elsässer Art',
    emoji: '🥓',
    category: 'gourmet',
    hint: 'Crème fraîche, Speck, Zwiebeln',
    howTo: 'Crème fraîche mit Salz, Pfeffer und Muskat würzen, dünn verstreichen, Zwiebelringe und Speckwürfel drauf.',
    ingredients: [CREME_FRAICHE(60), BACON(50), ONION(50), PEPPER(0.5)],
  },

  // ---------------- Preisgekrönt & Kult ----------------
  {
    id: 'weltmeister-margherita',
    name: 'Weltmeister-Margherita',
    emoji: '🏆',
    category: 'preis',
    hint: 'Die Pizza, mit der man Weltmeister wird',
    howTo:
      'Puristisch: San-Marzano-Tomaten nur mit Salz zerdrücken, Büffelmozzarella gut abtropfen lassen, wenig Belag, 60–90 Sek. bei 450 °C.',
    story:
      'Mit einer klassischen Margherita gewann Tony Gemignani 2007 die World Pizza Cup in Neapel – und Johnny Di Francesco (480 Gradi, Melbourne) 2014 die Pizza-WM in Parma.',
    ingredients: [TOMATO(70), BUFALA(80), BASIL(4), OIL(5)],
  },
  {
    id: 'margherita-sbagliata',
    name: 'Margherita sbagliata',
    emoji: '🎨',
    category: 'preis',
    hint: 'Die „falsche“ Margherita: Tomate kommt kalt drauf',
    howTo:
      'Nur mit Mozzarella backen. Danach rohes Tomatenpüree in Streifen oder Tupfen, dazu ein paar Tropfen Basilikum-Öl (Basilikum + Olivenöl gemixt).',
    story:
      'Signature-Pizza von Franco Pepe aus Caiazzo – seine Pizzeria „Pepe in Grani“ wurde von „50 Top Pizza“ zur besten Pizzeria der Welt gekürt.',
    ingredients: [
      MOZZARELLA(90),
      TOMATO(40, { after: true }),
      ing('basil-oil', 'Basilikum-Öl (Basilikum + Olivenöl)', 'ml', { after: true })(8),
    ],
  },
  {
    id: 'detroit-champion',
    name: 'Detroit Red Top',
    emoji: '🥇',
    category: 'preis',
    hint: 'Käse bis zum Rand, Soße in Streifen obendrauf',
    howTo:
      'Für den Detroit-Teig: Pepperoni direkt auf den Teig, Käse bis an den Formrand (für die Frico-Kante), Tomatensoße in zwei Streifen obendrauf.',
    story:
      'Shawn Randazzo wurde 2012 auf der International Pizza Expo in Las Vegas mit einer Detroit-Style-Pizza Weltmeister – und machte den Stil weltweit bekannt.',
    ingredients: [
      CHEDDAR(70),
      MOZZARELLA(60),
      ing('pepperoni', 'Pepperoni / Peperoniwurst')(40),
      TOMATO(70),
      OREGANO(0.5),
    ],
  },
  {
    id: 'hot-honey-soppressata',
    name: 'Soppressata & Hot Honey',
    emoji: '🍯',
    category: 'preis',
    hint: 'Scharfe Salami + Chili-Honig nach dem Ofen',
    howTo: 'Wie eine Diavola backen, nach dem Ofen Chili-Honig in feinen Fäden darüber ziehen.',
    story:
      'Kultpizza aus „Paulie Gee’s“ in Brooklyn: Die Kombi aus scharfer Salami und Chili-Honig hat Hot Honey weltweit berühmt gemacht.',
    ingredients: [TOMATO(80), MOZZARELLA(90), SALAMI_HOT(40), PARMESAN(5), HOT_HONEY(10)],
  },
  {
    id: 'prosciutto-rucola',
    name: 'Prosciutto e Rucola',
    emoji: '🥓',
    category: 'italien',
    hint: 'Der Pizzeria-Bestseller – nach dem Backen belegt',
    howTo: 'Als Margherita backen, danach Rucola, hauchdünnen Prosciutto und Parmesanspäne.',
    ingredients: [TOMATO(80), MOZZARELLA(90), PROSCIUTTO(40), ROCKET(15), PARMESAN(10)],
  },

  // ---------------- Verrückt ----------------
  {
    id: 'hawaii',
    name: 'Hawaii',
    emoji: '🍍',
    category: 'verrueckt',
    hint: 'Schinken & Ananas – die ewige Streitfrage',
    howTo: 'Ananas gut abtropfen lassen und klein schneiden, damit der Boden knusprig bleibt.',
    story: 'Erfunden 1962 nicht auf Hawaii, sondern von Sam Panopoulos in Kanada.',
    ingredients: [TOMATO(80), MOZZARELLA(90), HAM(50), ing('pineapple', 'Ananas (abgetropft)')(60)],
  },
  {
    id: 'africana',
    name: 'Africana',
    emoji: '🍌',
    category: 'verrueckt',
    hint: 'Banane, Curry, Erdnüsse, Schinken',
    howTo: 'Bananenscheiben und Schinken auf den Käse, Curry darüber, nach dem Backen gehackte Erdnüsse.',
    story: 'Klingt verrückt, ist in Schweden ein ganz normaler Pizzeria-Klassiker.',
    ingredients: [
      TOMATO(80),
      MOZZARELLA(80),
      HAM(40),
      ing('banana', 'Banane', 'Stk')(0.5),
      ing('curry', 'Currypulver', 'g', { pantry: true })(1),
      ing('peanuts', 'Erdnüsse (geröstet)', 'g', { after: true })(10),
    ],
  },
  {
    id: 'wuerstel-patatine',
    name: 'Würstel e Patatine',
    emoji: '🍟',
    category: 'verrueckt',
    hint: 'Würstchen & Pommes auf der Pizza',
    howTo: 'Pommes vorher im Ofen/Airfryer halb fertig backen, mit Würstchenscheiben auf den Mozzarella.',
    story: 'In Neapel tatsächlich die Lieblingspizza aller Kinder.',
    ingredients: [
      MOZZARELLA(90),
      ing('wiener', 'Wiener Würstchen')(60),
      ing('fries', 'Pommes (TK)')(80),
    ],
  },
  {
    id: 'doener',
    name: 'Döner-Pizza',
    emoji: '🥙',
    category: 'verrueckt',
    hint: 'Mit Knoblauch-Joghurt & Salat',
    howTo:
      'Dönerfleisch (oder Gyros) und Zwiebeln mitbacken. Danach Eisbergsalat, Tomaten, Knoblauch-Joghurtsoße und Peperoni drauf.',
    ingredients: [
      TOMATO(70),
      MOZZARELLA(80),
      ing('doener', 'Döner- / Gyrosfleisch')(70),
      RED_ONION(20),
      ing('yogurt-sauce', 'Knoblauch-Joghurtsoße', 'g', { after: true })(40),
      ing('iceberg', 'Eisbergsalat', 'g', { after: true })(20),
    ],
  },
  {
    id: 'cheeseburger',
    name: 'Cheeseburger-Pizza',
    emoji: '🍔',
    category: 'verrueckt',
    hint: 'Hack, Cheddar, Gurke, Burgersoße',
    howTo:
      'Hack krümelig anbraten, mit Cheddar backen. Danach Gewürzgurken, Zwiebelwürfel, Eisbergsalat und Burgersoße in Streifen.',
    ingredients: [
      TOMATO(50),
      ing('minced-beef', 'Rinderhack')(70),
      CHEDDAR(50),
      MOZZARELLA(40),
      ing('pickles', 'Gewürzgurken', 'g', { after: true })(20),
      ing('burger-sauce', 'Burgersoße', 'g', { after: true })(20),
      ing('iceberg', 'Eisbergsalat', 'g', { after: true })(15),
    ],
  },
  {
    id: 'mac-cheese',
    name: 'Mac & Cheese',
    emoji: '🧀',
    category: 'verrueckt',
    hint: 'Nudeln auf Pizza. Ja, wirklich.',
    howTo: 'Makkaroni kochen, mit Cheddar und etwas Sahne cremig rühren, auf den Teig, Mozzarella und Speck darüber.',
    ingredients: [
      ing('macaroni', 'Makkaroni (ungekocht)')(35),
      CHEDDAR(60),
      MOZZARELLA(40),
      ing('cream', 'Sahne')(30),
      BACON(25),
    ],
  },

  // ---------------- Süß ----------------
  {
    id: 'nutella-erdbeer',
    name: 'Nuss-Nougat & Erdbeere',
    emoji: '🍓',
    category: 'suess',
    hint: 'Dessert-Pizza',
    howTo:
      'Teig ohne Belag backen (gern als Calzone-Tasche oder mit Löchern gestochen). Heiß mit Nuss-Nougat-Creme bestreichen, Erdbeeren und Puderzucker drauf.',
    ingredients: [
      ing('nut-nougat', 'Nuss-Nougat-Creme', 'g', { after: true })(70),
      ing('strawberries', 'Erdbeeren', 'g', { after: true })(60),
      ing('powdered-sugar', 'Puderzucker', 'g', { pantry: true, after: true })(3),
    ],
  },
  {
    id: 'apfel-zimt',
    name: 'Apfel-Zimt-Streusel',
    emoji: '🍎',
    category: 'suess',
    hint: 'Wie Apfelkuchen, nur schneller',
    howTo: 'Teig mit flüssiger Butter bestreichen, Apfelscheiben fächern, Zimtzucker und Streusel drauf. Bei 250–300 °C backen.',
    ingredients: [
      ing('butter', 'Butter')(15),
      ing('apple', 'Apfel', 'Stk')(1),
      ing('cinnamon-sugar', 'Zimt & Zucker', 'g', { pantry: true })(10),
      ing('crumble', 'Streusel (Mehl, Butter, Zucker)')(40),
    ],
  },
  {
    id: 'smores',
    name: 'S’mores',
    emoji: '🔥',
    category: 'suess',
    hint: 'Schokolade, Marshmallows, Kekse',
    howTo: 'Teig blind vorbacken, Schokolade und Marshmallows drauf, 30–60 Sek. zurück in den Ofen, zerbröselte Butterkekse darüber.',
    ingredients: [
      ing('chocolate', 'Vollmilchschokolade')(40),
      ing('marshmallows', 'Marshmallows')(40),
      ing('biscuits', 'Butterkekse', 'g', { after: true })(20),
    ],
  },
];
