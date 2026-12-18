export interface ReferenceNutritionEntry {
  name: string;
  source: string;
  referenceUnit: string;
  defaultGrams: number;
  isLiquid?: boolean;
  unitAliases?: string[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  notes?: string;
}

export interface ScaledNutritionResult {
  entry: ReferenceNutritionEntry;
  requestedServingLabel: string;
  gramsOrMl: number;
  factor: number;
  isExactServingMath: boolean;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
}

// Curated reference values grounded in USDA FoodData Central & ICMR-NIN Indian Food Composition Tables (IFCT)
const REFERENCE_FOODS: Array<{ keywords: string[]; entry: ReferenceNutritionEntry }> = [
  {
    keywords: ['idli', 'idlis'],
    entry: {
      name: 'Steamed Rice & Lentil Idli',
      source: 'ICMR-NIN Indian Food Composition Reference',
      referenceUnit: '1 medium idli (~40g)',
      defaultGrams: 40,
      unitAliases: ['idli', 'idlis', 'piece', 'pieces'],
      calories: 58,
      protein: 1.9,
      carbs: 11.8,
      fat: 0.4,
      saturatedFat: 0.1,
      fiber: 0.8,
      sugar: 0.2,
      sodiumMg: 140,
      notes: 'Plain steamed idli without chutney or sambar; accompaniments add energy and sodium.',
    },
  },
  {
    keywords: ['masala dosa'],
    entry: {
      name: 'Masala Dosa (with potato filling)',
      source: 'ICMR-NIN Indian Food Composition Reference',
      referenceUnit: '1 medium masala dosa (~180g)',
      defaultGrams: 180,
      unitAliases: ['dosa', 'dosas', 'piece', 'pieces', 'plate'],
      calories: 320,
      protein: 6.4,
      carbs: 49.0,
      fat: 10.5,
      saturatedFat: 2.2,
      fiber: 3.4,
      sugar: 1.6,
      sodiumMg: 460,
      notes: 'Oil or ghee used on the tawa and in potato masala strongly affects total calories.',
    },
  },
  {
    keywords: ['plain dosa', 'dosa'],
    entry: {
      name: 'Plain Fermented Rice-Lentil Dosa',
      source: 'ICMR-NIN Indian Food Composition Reference',
      referenceUnit: '1 medium plain dosa (~95g)',
      defaultGrams: 95,
      unitAliases: ['dosa', 'dosas', 'piece', 'pieces'],
      calories: 168,
      protein: 3.9,
      carbs: 29.0,
      fat: 3.7,
      saturatedFat: 0.7,
      fiber: 1.4,
      sugar: 0.4,
      sodiumMg: 260,
      notes: 'Cooking oil/ghee and fillings substantially alter total calories and fat.',
    },
  },
  {
    keywords: ['sambar'],
    entry: {
      name: 'Vegetable Lentil Sambar',
      source: 'ICMR-NIN IFCT Standard Recipe Reference',
      referenceUnit: '1 medium bowl (~180ml)',
      defaultGrams: 180,
      isLiquid: true,
      unitAliases: ['bowl', 'bowls', 'katori', 'cup', 'cups'],
      calories: 115,
      protein: 5.2,
      carbs: 17.5,
      fat: 2.6,
      saturatedFat: 0.5,
      fiber: 3.8,
      sugar: 2.1,
      sodiumMg: 420,
    },
  },
  {
    keywords: ['poha', 'kanda poha'],
    entry: {
      name: 'Vegetable Kanda Poha',
      source: 'ICMR-NIN IFCT Standard Recipe Reference',
      referenceUnit: '1 medium bowl (~150g)',
      defaultGrams: 150,
      unitAliases: ['bowl', 'bowls', 'plate', 'plates', 'serving'],
      calories: 210,
      protein: 4.1,
      carbs: 37.0,
      fat: 5.0,
      saturatedFat: 0.8,
      fiber: 2.5,
      sugar: 1.2,
      sodiumMg: 340,
      notes: 'Peanuts and sev toppings add extra calories and fat.',
    },
  },
  {
    keywords: ['upma', 'rava upma'],
    entry: {
      name: 'Vegetable Rava Upma',
      source: 'ICMR-NIN IFCT Standard Recipe Reference',
      referenceUnit: '1 medium bowl (~160g)',
      defaultGrams: 160,
      unitAliases: ['bowl', 'bowls', 'plate', 'plates', 'serving'],
      calories: 225,
      protein: 5.1,
      carbs: 35.5,
      fat: 6.8,
      saturatedFat: 1.1,
      fiber: 2.8,
      sugar: 1.1,
      sodiumMg: 380,
    },
  },
  {
    keywords: ['chicken biryani', 'biryani'],
    entry: {
      name: 'Chicken Biryani (Standard Portion)',
      source: 'ICMR-NIN & Composite Dish Reference',
      referenceUnit: '1 medium plate (~300g)',
      defaultGrams: 300,
      unitAliases: ['plate', 'plates', 'bowl', 'bowls', 'serving'],
      calories: 480,
      protein: 23.0,
      carbs: 54.0,
      fat: 18.0,
      saturatedFat: 5.2,
      fiber: 2.2,
      sugar: 1.8,
      sodiumMg: 780,
      notes: 'Restaurant biryani often uses extra ghee/oil and larger rice portions (up to 650+ kcal per plate).',
    },
  },
  {
    keywords: ['dal tadka', 'moong dal', 'toor dal', 'dal'],
    entry: {
      name: 'Cooked Lentil Dal (with light tempering)',
      source: 'ICMR-NIN IFCT Standard Recipe Reference',
      referenceUnit: '1 medium bowl (~180g)',
      defaultGrams: 180,
      unitAliases: ['bowl', 'bowls', 'katori', 'cup', 'cups'],
      calories: 175,
      protein: 9.2,
      carbs: 24.0,
      fat: 4.5,
      saturatedFat: 1.2,
      fiber: 5.4,
      sugar: 1.2,
      sodiumMg: 390,
    },
  },
  {
    keywords: ['paneer butter masala'],
    entry: {
      name: 'Paneer Butter Masala',
      source: 'ICMR-NIN Composite Dish Reference',
      referenceUnit: '1 medium bowl (~200g)',
      defaultGrams: 200,
      unitAliases: ['bowl', 'bowls', 'katori', 'serving'],
      calories: 390,
      protein: 14.5,
      carbs: 15.0,
      fat: 30.0,
      saturatedFat: 15.5,
      fiber: 2.4,
      sugar: 5.5,
      sodiumMg: 680,
      notes: 'Cream, butter, and cashew gravy density vary significantly across recipes.',
    },
  },
  {
    keywords: ['paneer'],
    entry: {
      name: 'Fresh Cottage Cheese (Paneer)',
      source: 'ICMR-NIN IFCT Reference',
      referenceUnit: '100g',
      defaultGrams: 100,
      calories: 265,
      protein: 18.3,
      carbs: 1.2,
      fat: 20.8,
      saturatedFat: 13.0,
      fiber: 0,
      sugar: 0.5,
      sodiumMg: 22,
    },
  },
  {
    keywords: ['almond', 'almonds', 'badam'],
    entry: {
      name: 'Raw Whole Almonds',
      source: 'USDA FoodData Central (FDC 170567)',
      referenceUnit: '100g',
      defaultGrams: 100,
      calories: 579,
      protein: 21.2,
      carbs: 21.6,
      fat: 49.9,
      saturatedFat: 3.8,
      fiber: 12.5,
      sugar: 4.4,
      sodiumMg: 1,
    },
  },
  {
    keywords: ['peanuts', 'peanut', 'moongfali'],
    entry: {
      name: 'Dry Roasted Peanuts',
      source: 'USDA FoodData Central (FDC 172430)',
      referenceUnit: '30g (~1 handful)',
      defaultGrams: 30,
      unitAliases: ['handful', 'serving', 'pack'],
      calories: 176,
      protein: 7.3,
      carbs: 6.4,
      fat: 14.9,
      saturatedFat: 2.3,
      fiber: 2.5,
      sugar: 1.4,
      sodiumMg: 2,
    },
  },
  {
    keywords: ['peanut butter'],
    entry: {
      name: 'Unsweetened Smooth Peanut Butter',
      source: 'USDA FoodData Central (FDC 172470)',
      referenceUnit: '1 tbsp (16g)',
      defaultGrams: 16,
      unitAliases: ['tbsp', 'tablespoon', 'tablespoons', 'spoon'],
      calories: 94,
      protein: 3.8,
      carbs: 3.2,
      fat: 8.1,
      saturatedFat: 1.6,
      fiber: 1.0,
      sugar: 1.5,
      sodiumMg: 68,
    },
  },
  {
    keywords: ['boiled egg', 'boiled eggs', 'egg', 'eggs'],
    entry: {
      name: 'Hard-Boiled Whole Chicken Egg',
      source: 'USDA FoodData Central (FDC 173424)',
      referenceUnit: '1 large egg (50g)',
      defaultGrams: 50,
      unitAliases: ['egg', 'eggs', 'piece', 'pieces'],
      calories: 78,
      protein: 6.3,
      carbs: 0.6,
      fat: 5.3,
      saturatedFat: 1.6,
      fiber: 0,
      sugar: 0.6,
      sodiumMg: 62,
    },
  },
  {
    keywords: ['fried egg', 'fried eggs', 'omelette'],
    entry: {
      name: 'Pan-Fried Whole Egg',
      source: 'USDA FoodData Central (FDC 172187)',
      referenceUnit: '1 large egg (~46g)',
      defaultGrams: 46,
      unitAliases: ['egg', 'eggs', 'omelette'],
      calories: 90,
      protein: 6.3,
      carbs: 0.4,
      fat: 7.0,
      saturatedFat: 2.0,
      fiber: 0,
      sugar: 0.2,
      sodiumMg: 94,
    },
  },
  {
    keywords: ['chicken breast', 'grilled chicken'],
    entry: {
      name: 'Cooked Skinless Chicken Breast',
      source: 'USDA FoodData Central (FDC 171477)',
      referenceUnit: '100g cooked',
      defaultGrams: 100,
      calories: 165,
      protein: 31.0,
      carbs: 0,
      fat: 3.6,
      saturatedFat: 1.0,
      fiber: 0,
      sugar: 0,
      sodiumMg: 74,
    },
  },
  {
    keywords: ['brown rice'],
    entry: {
      name: 'Cooked Brown Rice',
      source: 'USDA FoodData Central (FDC 169704)',
      referenceUnit: '100g cooked',
      defaultGrams: 100,
      calories: 123,
      protein: 2.7,
      carbs: 25.6,
      fat: 1.0,
      saturatedFat: 0.2,
      fiber: 1.6,
      sugar: 0.2,
      sodiumMg: 4,
    },
  },
  {
    keywords: ['white rice', 'steamed rice', 'cooked rice', 'rice'],
    entry: {
      name: 'Cooked White Rice',
      source: 'USDA FoodData Central (FDC 169757)',
      referenceUnit: '100g cooked',
      defaultGrams: 100,
      calories: 130,
      protein: 2.7,
      carbs: 28.2,
      fat: 0.3,
      saturatedFat: 0.1,
      fiber: 0.4,
      sugar: 0.1,
      sodiumMg: 1,
    },
  },
  {
    keywords: ['almond milk', 'unsweetened almond milk'],
    entry: {
      name: 'Unsweetened Almond Milk',
      source: 'USDA FoodData Central (FDC 174832)',
      referenceUnit: '100ml',
      defaultGrams: 100,
      isLiquid: true,
      calories: 15,
      protein: 0.6,
      carbs: 0.6,
      fat: 1.1,
      saturatedFat: 0.1,
      fiber: 0.3,
      sugar: 0.1,
      sodiumMg: 68,
    },
  },
  {
    keywords: ['milk', 'cow milk', 'whole milk', 'toned milk'],
    entry: {
      name: 'Whole Cow Milk (3.25% fat)',
      source: 'USDA FoodData Central (FDC 171265)',
      referenceUnit: '1 glass (250ml)',
      defaultGrams: 250,
      isLiquid: true,
      unitAliases: ['glass', 'glasses', 'cup', 'cups'],
      calories: 153,
      protein: 8.0,
      carbs: 12.0,
      fat: 8.3,
      saturatedFat: 4.8,
      fiber: 0,
      sugar: 12.8,
      sodiumMg: 108,
    },
  },
  {
    keywords: ['sweetened fruit yogurt', 'fruit yogurt'],
    entry: {
      name: 'Sweetened Fruit Yogurt',
      source: 'USDA FoodData Central (FDC 170903)',
      referenceUnit: '1 cup / pot (150g)',
      defaultGrams: 150,
      unitAliases: ['cup', 'cups', 'pot', 'serving'],
      calories: 148,
      protein: 5.5,
      carbs: 25.5,
      fat: 2.3,
      saturatedFat: 1.4,
      fiber: 0.2,
      sugar: 22.0,
      sodiumMg: 85,
    },
  },
  {
    keywords: ['curd', 'dahi', 'yogurt', 'greek yogurt'],
    entry: {
      name: 'Plain Homemade Curd / Yogurt',
      source: 'ICMR-NIN / USDA Reference',
      referenceUnit: '100g',
      defaultGrams: 100,
      calories: 60,
      protein: 3.5,
      carbs: 4.7,
      fat: 3.1,
      saturatedFat: 2.0,
      fiber: 0,
      sugar: 4.7,
      sodiumMg: 46,
    },
  },
  {
    keywords: ['whole wheat bread', 'brown bread', 'wholemeal bread'],
    entry: {
      name: 'Whole Wheat Bread',
      source: 'USDA FoodData Central (FDC 172688)',
      referenceUnit: '1 slice (~32g)',
      defaultGrams: 32,
      unitAliases: ['slice', 'slices', 'piece', 'pieces'],
      calories: 82,
      protein: 4.0,
      carbs: 13.8,
      fat: 1.1,
      saturatedFat: 0.2,
      fiber: 1.9,
      sugar: 1.4,
      sodiumMg: 144,
    },
  },
  {
    keywords: ['white bread', 'regular bread', 'sandwich bread', 'bread'],
    entry: {
      name: 'Refined White Bread',
      source: 'USDA FoodData Central (FDC 172686)',
      referenceUnit: '1 slice (~29g)',
      defaultGrams: 29,
      unitAliases: ['slice', 'slices', 'piece', 'pieces'],
      calories: 77,
      protein: 2.6,
      carbs: 14.3,
      fat: 1.0,
      saturatedFat: 0.2,
      fiber: 0.8,
      sugar: 1.6,
      sodiumMg: 142,
    },
  },
  {
    keywords: ['oats', 'oatmeal', 'rolled oats'],
    entry: {
      name: 'Dry Rolled Oats',
      source: 'USDA FoodData Central (FDC 173904)',
      referenceUnit: '100g dry',
      defaultGrams: 100,
      calories: 389,
      protein: 16.9,
      carbs: 66.3,
      fat: 6.9,
      saturatedFat: 1.2,
      fiber: 10.6,
      sugar: 0.0,
      sodiumMg: 2,
    },
  },
  {
    keywords: ['roti', 'chapati', 'phulka'],
    entry: {
      name: 'Whole Wheat Roti / Chapati (without ghee)',
      source: 'ICMR-NIN IFCT Reference',
      referenceUnit: '1 medium roti (~35g)',
      defaultGrams: 35,
      unitAliases: ['roti', 'rotis', 'chapati', 'chapatis', 'phulka', 'piece', 'pieces'],
      calories: 104,
      protein: 3.6,
      carbs: 20.5,
      fat: 0.8,
      saturatedFat: 0.1,
      fiber: 3.1,
      sugar: 0.5,
      sodiumMg: 95,
    },
  },
  {
    keywords: ['banana'],
    entry: {
      name: 'Fresh Ripe Banana',
      source: 'USDA FoodData Central (FDC 173944)',
      referenceUnit: '1 medium banana (~118g)',
      defaultGrams: 118,
      unitAliases: ['banana', 'bananas', 'piece', 'pieces'],
      calories: 105,
      protein: 1.3,
      carbs: 27.0,
      fat: 0.4,
      saturatedFat: 0.1,
      fiber: 3.1,
      sugar: 14.4,
      sodiumMg: 1,
    },
  },
  {
    keywords: ['apple'],
    entry: {
      name: 'Fresh Whole Apple (with skin)',
      source: 'USDA FoodData Central (FDC 171688)',
      referenceUnit: '1 medium apple (~182g)',
      defaultGrams: 182,
      unitAliases: ['apple', 'apples', 'piece', 'pieces'],
      calories: 95,
      protein: 0.5,
      carbs: 25.1,
      fat: 0.3,
      saturatedFat: 0.1,
      fiber: 4.4,
      sugar: 18.9,
      sodiumMg: 2,
    },
  },
  {
    keywords: ['potato chips', 'chips'],
    entry: {
      name: 'Salted Fried Potato Chips',
      source: 'USDA FoodData Central (FDC 170039)',
      referenceUnit: '28g (1 small pack)',
      defaultGrams: 28,
      unitAliases: ['pack', 'packet', 'bag', 'serving'],
      calories: 152,
      protein: 2.0,
      carbs: 15.0,
      fat: 9.8,
      saturatedFat: 3.1,
      fiber: 1.2,
      sugar: 0.1,
      sodiumMg: 149,
    },
  },
  {
    keywords: ['sugary cola drink', 'cola', 'soda', 'soft drink'],
    entry: {
      name: 'Sugar-Sweetened Cola Soft Drink',
      source: 'USDA FoodData Central (FDC 174868)',
      referenceUnit: '1 can / glass (330ml)',
      defaultGrams: 330,
      isLiquid: true,
      unitAliases: ['can', 'cans', 'bottle', 'glass', 'glasses'],
      calories: 139,
      protein: 0,
      carbs: 35.0,
      fat: 0,
      saturatedFat: 0,
      fiber: 0,
      sugar: 35.0,
      sodiumMg: 33,
    },
  },
  {
    keywords: ['makhana', 'roasted makhana', 'fox nuts'],
    entry: {
      name: 'Dry Roasted Makhana (Fox Nuts)',
      source: 'ICMR-NIN IFCT Reference',
      referenceUnit: '30g serving',
      defaultGrams: 30,
      unitAliases: ['cup', 'cups', 'bowl', 'serving'],
      calories: 104,
      protein: 2.9,
      carbs: 23.0,
      fat: 0.1,
      saturatedFat: 0.0,
      fiber: 2.3,
      sugar: 0.0,
      sodiumMg: 5,
      notes: 'Plain dry-roasted; added ghee/oil and seasoning salt increase calories and sodium.',
    },
  },
  {
    keywords: ['roasted chickpeas', 'roasted chana', 'chana', 'chickpeas'],
    entry: {
      name: 'Dry Roasted Chickpeas / Chana',
      source: 'ICMR-NIN / USDA Reference',
      referenceUnit: '30g serving',
      defaultGrams: 30,
      unitAliases: ['handful', 'serving', 'bowl'],
      calories: 111,
      protein: 6.2,
      carbs: 18.2,
      fat: 1.8,
      saturatedFat: 0.2,
      fiber: 5.1,
      sugar: 1.5,
      sodiumMg: 8,
    },
  },
  {
    keywords: ['samosa', 'deep-fried samosa'],
    entry: {
      name: 'Deep-Fried Potato Pea Samosa',
      source: 'ICMR-NIN Composite Dish Reference',
      referenceUnit: '1 medium samosa (~85g)',
      defaultGrams: 85,
      unitAliases: ['samosa', 'samosas', 'piece', 'pieces'],
      calories: 255,
      protein: 4.5,
      carbs: 28.0,
      fat: 14.0,
      saturatedFat: 4.8,
      fiber: 2.6,
      sugar: 1.2,
      sodiumMg: 360,
    },
  },
];

// Pre-sort longest keywords first so "brown rice" matches before "rice", "masala dosa" before "dosa"
const SORTED_REFERENCE_FOODS = [...REFERENCE_FOODS].sort(
  (a, b) =>
    Math.max(...b.keywords.map((k) => k.length)) - Math.max(...a.keywords.map((k) => k.length))
);

export function findLocalReferenceMatches(queryText: string): ReferenceNutritionEntry[] {
  const normalized = queryText.toLowerCase();
  const matches: ReferenceNutritionEntry[] = [];
  for (const item of SORTED_REFERENCE_FOODS) {
    if (item.keywords.some((kw) => normalized.includes(kw))) {
      matches.push(item.entry);
      if (matches.length >= 3) break;
    }
  }
  return matches;
}

const COMMON_UNIT_GRAMS: Record<string, number> = {
  cup: 240,
  cups: 240,
  glass: 250,
  glasses: 250,
  bowl: 180,
  bowls: 180,
  katori: 150,
  plate: 300,
  plates: 300,
  tbsp: 15,
  tablespoon: 15,
  tablespoons: 15,
  tsp: 5,
  teaspoon: 5,
  teaspoons: 5,
  handful: 30,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  half: 0.5,
};

function parseLeadingQuantity(
  text: string,
  entry: ReferenceNutritionEntry
): { factor: number; label: string; exact: boolean } {
  let clean = text.trim().toLowerCase();
  for (const [word, num] of Object.entries(WORD_NUMBERS)) {
    clean = clean.replace(new RegExp(`\\b${word}\\b`, 'g'), String(num));
  }

  // Weight/volume match first: e.g. "150g", "100 grams", "250 ml", "1.5 kg"
  const metricMatch = clean.match(/(\d+(?:\.\d+)?)\s*(kg|grams?|gms?|g|ml|l|litres?|liters?)\b/i);
  if (metricMatch) {
    const rawVal = parseFloat(metricMatch[1]);
    const unit = metricMatch[2].toLowerCase();
    let amount = rawVal;
    if (unit === 'kg' || unit === 'l' || unit.startsWith('liter') || unit.startsWith('litre')) {
      amount = rawVal * 1000;
    }
    const factor = amount / entry.defaultGrams;
    const unitOut = entry.isLiquid ? 'ml' : 'g';
    return {
      factor: Math.max(0.05, Math.min(25, factor)),
      label: `${Math.round(amount)}${unitOut}`,
      exact: true,
    };
  }

  // Count + optional unit match: e.g. "2 idlis", "3 boiled eggs", "1 glass milk", "2 slices bread"
  const countMatch = clean.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:small|medium|large|regular|full)?\s*([a-z]+)?/);
  if (countMatch) {
    const count = parseFloat(countMatch[1]);
    const wordAfter = (countMatch[2] || '').toLowerCase();

    if (
      !wordAfter ||
      entry.unitAliases?.includes(wordAfter) ||
      entry.name.toLowerCase().includes(wordAfter)
    ) {
      return {
        factor: Math.max(0.1, Math.min(25, count)),
        label: `${count} × ${entry.referenceUnit}`,
        exact: true,
      };
    }

    if (COMMON_UNIT_GRAMS[wordAfter]) {
      const targetGrams = count * COMMON_UNIT_GRAMS[wordAfter];
      return {
        factor: Math.max(0.1, Math.min(25, targetGrams / entry.defaultGrams)),
        label: `${count} ${wordAfter} (~${Math.round(targetGrams)}${entry.isLiquid ? 'ml' : 'g'})`,
        exact: false,
      };
    }
  }

  // Default 1x reference serving
  return {
    factor: 1,
    label: entry.referenceUnit,
    exact: true,
  };
}

export function computeScaledNutrition(
  entry: ReferenceNutritionEntry,
  foodQuery: string,
  servingOverride?: string
): ScaledNutritionResult {
  const sourceText = servingOverride && servingOverride.trim() ? servingOverride : foodQuery;
  const parsed = parseLeadingQuantity(sourceText, entry);
  const f = parsed.factor;

  return {
    entry,
    requestedServingLabel: parsed.label,
    gramsOrMl: Math.round(entry.defaultGrams * f),
    factor: Number(f.toFixed(3)),
    isExactServingMath: parsed.exact,
    calories: Math.round(entry.calories * f),
    protein: Number((entry.protein * f).toFixed(1)),
    carbs: Number((entry.carbs * f).toFixed(1)),
    fat: Number((entry.fat * f).toFixed(1)),
    saturatedFat: Number((entry.saturatedFat * f).toFixed(1)),
    fiber: Number((entry.fiber * f).toFixed(1)),
    sugar: Number((entry.sugar * f).toFixed(1)),
    sodiumMg: Math.round(entry.sodiumMg * f),
  };
}

export function scaleEntryTo100g(entry: ReferenceNutritionEntry): {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  otherKeyNutrients: string;
  isEstimate: boolean;
} {
  const f = 100 / Math.max(1, entry.defaultGrams);
  return {
    name: entry.name,
    calories: Math.round(entry.calories * f),
    protein: Number((entry.protein * f).toFixed(1)),
    carbs: Number((entry.carbs * f).toFixed(1)),
    fat: Number((entry.fat * f).toFixed(1)),
    fiber: Number((entry.fiber * f).toFixed(1)),
    sugar: Number((entry.sugar * f).toFixed(1)),
    sodiumMg: Math.round(entry.sodiumMg * f),
    otherKeyNutrients: entry.notes ? `${entry.source} (${entry.notes.slice(0, 70)})` : entry.source,
    isEstimate: false,
  };
}

interface OpenFoodFactsProduct {
  product_name?: string;
  serving_size?: string;
  nutriments?: Record<string, number | undefined>;
}

const offCache = new Map<string, { expiresAt: number; entry: ReferenceNutritionEntry | null }>();
const offInflight = new Map<string, Promise<ReferenceNutritionEntry | null>>();

export async function lookupOpenFoodFacts(queryText: string): Promise<ReferenceNutritionEntry | null> {
  const cleaned = queryText
    .replace(/\d+(\.\d+)?\s*(kg|g|gm|grams|ml|l|cups?|plates?|pieces?|slices?|bowls?|glass(?:es)?|katori|tbsp|tsp)/gi, '')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned.length < 2) return null;

  const cached = offCache.get(cleaned);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.entry;
  }

  const inflight = offInflight.get(cleaned);
  if (inflight) return inflight;

  const promise = (async (): Promise<ReferenceNutritionEntry | null> => {
    try {
      const url = new URL('https://world.openfoodfacts.org/cgi/search.pl');
      url.searchParams.set('search_terms', cleaned);
      url.searchParams.set('search_simple', '1');
      url.searchParams.set('action', 'process');
      url.searchParams.set('json', '1');
      url.searchParams.set('page_size', '2');
      url.searchParams.set('fields', 'product_name,serving_size,nutriments');

      const res = await fetch(url.toString(), {
        headers: { 'User-Agent': 'NutriLifeAI/1.0 (nutrition lookup)' },
        signal: AbortSignal.timeout(1200),
      });

      if (!res.ok) {
        offCache.set(cleaned, { expiresAt: Date.now() + 10 * 60_000, entry: null });
        return null;
      }
      const data = (await res.json()) as { products?: OpenFoodFactsProduct[] };
      const candidate = data.products?.find(
        (p) => p.product_name && p.nutriments && typeof p.nutriments['energy-kcal_100g'] === 'number'
      );
      if (!candidate || !candidate.nutriments) {
        offCache.set(cleaned, { expiresAt: Date.now() + 10 * 60_000, entry: null });
        return null;
      }

      const n = candidate.nutriments;
      const entry: ReferenceNutritionEntry = {
        name: candidate.product_name || cleaned,
        source: 'Open Food Facts Database (per 100g/100ml)',
        referenceUnit: '100g / 100ml',
        defaultGrams: 100,
        calories: Math.round(n['energy-kcal_100g'] ?? 0),
        protein: Number((n.proteins_100g ?? 0).toFixed(1)),
        carbs: Number((n.carbohydrates_100g ?? 0).toFixed(1)),
        fat: Number((n.fat_100g ?? 0).toFixed(1)),
        saturatedFat: Number((n['saturated-fat_100g'] ?? 0).toFixed(1)),
        fiber: Number((n.fiber_100g ?? 0).toFixed(1)),
        sugar: Number((n.sugars_100g ?? 0).toFixed(1)),
        sodiumMg: Math.round((n.sodium_100g ?? 0) * 1000),
      };
      offCache.set(cleaned, { expiresAt: Date.now() + 30 * 60_000, entry });
      return entry;
    } catch {
      return null;
    } finally {
      offInflight.delete(cleaned);
    }
  })();

  offInflight.set(cleaned, promise);
  return promise;
}

export async function gatherNutritionReferences(queryText: string): Promise<ReferenceNutritionEntry[]> {
  const localMatches = findLocalReferenceMatches(queryText);
  if (localMatches.length > 0) {
    return localMatches;
  }
  const offMatch = await lookupOpenFoodFacts(queryText);
  return offMatch ? [offMatch] : [];
}
