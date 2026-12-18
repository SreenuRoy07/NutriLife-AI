import { GoogleGenAI } from '@google/genai';
import {
  computeScaledNutrition,
  findLocalReferenceMatches,
  gatherNutritionReferences,
  scaleEntryTo100g,
  type ReferenceNutritionEntry,
  type ScaledNutritionResult,
} from './nutritionDb.ts';

// Primary fast model with high throughput & minimal thinking overhead
const FAST_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Lightweight TTL cache ONLY for non-personalized, deterministic nutrition insights
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();
const inflightServerCache = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 15 * 60_000;
const MAX_CACHE_ENTRIES = 200;

function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCached(key: string, value: unknown): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function strList(v: unknown, max = 8): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, max);
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message:
        'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached temporarily. Please wait a few seconds and retry.',
    };
  }
  if (raw.includes('TimeoutError') || raw.includes('timed out') || raw.includes('aborted')) {
    return {
      status: 504,
      message: 'The AI request took too long and was stopped. Please retry.',
    };
  }
  return {
    status: 502,
    message: `AI service error: ${raw.slice(0, 200)}`,
  };
}

function isPermanentGeminiError(msg: string): boolean {
  return (
    msg.includes('400') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('404') ||
    msg.includes('INVALID_ARGUMENT') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('GEMINI_API_KEY is not configured') ||
    msg.includes('per day') ||
    msg.includes('AbortError')
  );
}

function raceTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('AbortError: Request cancelled by caller.'));
      return;
    }
    const timer = setTimeout(() => {
      reject(new Error(`TimeoutError: AI call exceeded ${Math.round(ms / 1000)}s.`));
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('AbortError: Request cancelled by caller.'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    promise.then(
      (val) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function runJsonInteraction<T>(params: {
  model?: string;
  input: unknown;
  systemInstruction: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low';
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<T> {
  const ai = getAiClient();
  const model = params.model ?? FAST_MODEL;
  const maxAttempts = 3;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (params.signal?.aborted) {
      throw new Error('AbortError: Request cancelled by caller.');
    }

    try {
      const generationConfig = {
        thinking_level: params.thinkingLevel ?? 'minimal',
      };

      const call = ai.interactions.create({
        model,
        input: params.input as any,
        system_instruction: params.systemInstruction,
        generation_config: generationConfig as any,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      });

      const interaction = await raceTimeout(call, params.timeoutMs ?? 22_000, params.signal);
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('Empty JSON response received from Gemini.');
      }
      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isPermanentGeminiError(msg) || attempt === maxAttempts - 1) {
        break;
      }
      // Exponential backoff with jitter (e.g. ~550ms, ~1250ms)
      const backoffMs = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastErr;
}

export interface FoodAnalysisResult {
  foodName: string;
  servingSize: string;
  estimatedWeightGrams: number;
  dataSource: string;
  isEstimate: boolean;
  estimateExplanation: string;
  calories: number;
  protein: number;
  carbs: number;
  totalFat: number;
  saturatedFat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  vitaminsAndMinerals: Array<{ name: string; amount: string; note: string }>;
  healthBenefits: string[];
  potentialConcerns: string[];
  consumptionFrequency: string;
  healthierAlternatives: Array<{ name: string; whyBetter: string }>;
  practicalSuggestions: string[];
}

const FOOD_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    foodName: { type: 'string' },
    servingSize: { type: 'string' },
    estimatedWeightGrams: { type: 'number' },
    dataSource: { type: 'string' },
    isEstimate: { type: 'boolean' },
    estimateExplanation: { type: 'string' },
    calories: { type: 'number' },
    protein: { type: 'number' },
    carbs: { type: 'number' },
    totalFat: { type: 'number' },
    saturatedFat: { type: 'number' },
    fiber: { type: 'number' },
    sugar: { type: 'number' },
    sodiumMg: { type: 'number' },
    vitaminsAndMinerals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          amount: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['name', 'amount', 'note'],
      },
    },
    healthBenefits: { type: 'array', items: { type: 'string' } },
    potentialConcerns: { type: 'array', items: { type: 'string' } },
    consumptionFrequency: { type: 'string' },
    healthierAlternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          whyBetter: { type: 'string' },
        },
        required: ['name', 'whyBetter'],
      },
    },
    practicalSuggestions: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'foodName',
    'servingSize',
    'estimatedWeightGrams',
    'dataSource',
    'isEstimate',
    'estimateExplanation',
    'calories',
    'protein',
    'carbs',
    'totalFat',
    'saturatedFat',
    'fiber',
    'sugar',
    'sodiumMg',
    'vitaminsAndMinerals',
    'healthBenefits',
    'potentialConcerns',
    'consumptionFrequency',
    'healthierAlternatives',
    'practicalSuggestions',
  ],
};

function sanitizeFoodAnalysis(raw: FoodAnalysisResult, scaledDb?: ScaledNutritionResult | null): FoodAnalysisResult {
  return {
    foodName: raw.foodName || scaledDb?.entry.name || 'Food Item',
    servingSize: scaledDb ? scaledDb.requestedServingLabel : raw.servingSize || '1 serving',
    estimatedWeightGrams: scaledDb ? scaledDb.gramsOrMl : Math.round(num(raw.estimatedWeightGrams, 100)),
    dataSource: scaledDb ? scaledDb.entry.source : raw.dataSource || 'Nutritional Estimate',
    isEstimate: scaledDb ? !scaledDb.isExactServingMath : Boolean(raw.isEstimate),
    estimateExplanation:
      raw.estimateExplanation ||
      (scaledDb
        ? `Calculated directly from ${scaledDb.entry.source} (${scaledDb.entry.referenceUnit}) scaled by ${scaledDb.factor}x.`
        : 'Values are estimated from standard composition data.'),
    calories: scaledDb ? scaledDb.calories : Math.round(num(raw.calories)),
    protein: scaledDb ? scaledDb.protein : Number(num(raw.protein).toFixed(1)),
    carbs: scaledDb ? scaledDb.carbs : Number(num(raw.carbs).toFixed(1)),
    totalFat: scaledDb ? scaledDb.fat : Number(num(raw.totalFat).toFixed(1)),
    saturatedFat: scaledDb ? scaledDb.saturatedFat : Number(num(raw.saturatedFat).toFixed(1)),
    fiber: scaledDb ? scaledDb.fiber : Number(num(raw.fiber).toFixed(1)),
    sugar: scaledDb ? scaledDb.sugar : Number(num(raw.sugar).toFixed(1)),
    sodiumMg: scaledDb ? scaledDb.sodiumMg : Math.round(num(raw.sodiumMg)),
    vitaminsAndMinerals: Array.isArray(raw.vitaminsAndMinerals) ? raw.vitaminsAndMinerals.slice(0, 6) : [],
    healthBenefits: strList(raw.healthBenefits, 4),
    potentialConcerns: strList(raw.potentialConcerns, 4),
    consumptionFrequency: raw.consumptionFrequency || 'Enjoy in balanced portions suited to your daily intake.',
    healthierAlternatives: Array.isArray(raw.healthierAlternatives) ? raw.healthierAlternatives.slice(0, 3) : [],
    practicalSuggestions: strList(raw.practicalSuggestions, 4),
  };
}

function buildFoodAnalysisPrompt(
  foodQuery: string,
  refs: ReferenceNutritionEntry[],
  scaledDb: ScaledNutritionResult | null,
  servingOverride?: string,
  userProfileNote?: string
): string {
  const refBlock = scaledDb
    ? `Calculated Verified DB Values (USE THESE EXACT NUMBERS):\n${JSON.stringify({
        name: scaledDb.entry.name,
        source: scaledDb.entry.source,
        serving: scaledDb.requestedServingLabel,
        grams: scaledDb.gramsOrMl,
        calories: scaledDb.calories,
        protein: scaledDb.protein,
        carbs: scaledDb.carbs,
        totalFat: scaledDb.fat,
        saturatedFat: scaledDb.saturatedFat,
        fiber: scaledDb.fiber,
        sugar: scaledDb.sugar,
        sodiumMg: scaledDb.sodiumMg,
      })}`
    : refs.length > 0
    ? `Verified DB references:\n${JSON.stringify(refs)}\nCombine and scale accurately.`
    : 'No exact database match found. Estimate carefully from USDA/IFCT food composition and set isEstimate=true.';

  return [
    `Food: "${foodQuery}"`,
    servingOverride ? `Serving adjustment: "${servingOverride}"` : '',
    userProfileNote ? `User context: ${userProfileNote}` : '',
    refBlock,
    'Provide concise vitamins/minerals, 2-3 healthBenefits, 2-3 potentialConcerns, consumptionFrequency, 2 relevant healthierAlternatives, and 2-3 practicalSuggestions.',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function analyzeFoodQuery(
  foodQuery: string,
  servingOverride?: string,
  userProfileNote?: string,
  signal?: AbortSignal
): Promise<FoodAnalysisResult> {
  const isPersonalized = Boolean(userProfileNote?.trim());
  const cacheKey = `analyze:${foodQuery.toLowerCase()}|${servingOverride?.toLowerCase() || ''}`;
  if (!isPersonalized) {
    const cached = getCached<FoodAnalysisResult>(cacheKey);
    if (cached) return cached;
  }

  const refs = await gatherNutritionReferences(foodQuery);
  const scaledDb = refs.length === 1 ? computeScaledNutrition(refs[0], foodQuery, servingOverride) : null;

  const raw = await runJsonInteraction<FoodAnalysisResult>({
    input: buildFoodAnalysisPrompt(foodQuery, refs, scaledDb, servingOverride, userProfileNote),
    systemInstruction:
      'Precision nutrition analyst. Use calculated verified DB numbers exactly when provided, never invent false precision on unknown dishes, return concise JSON.',
    thinkingLevel: 'minimal',
    timeoutMs: 20_000,
    signal,
    schema: FOOD_ANALYSIS_SCHEMA,
  });

  const clean = sanitizeFoodAnalysis(raw, scaledDb);
  if (!isPersonalized) {
    setCached(cacheKey, clean);
  }
  return clean;
}

export async function streamAnalyzeFoodQuery(params: {
  foodQuery: string;
  servingOverride?: string;
  userProfileNote?: string;
  signal?: AbortSignal;
  onEvent: (event: Record<string, unknown>) => void;
}): Promise<void> {
  const { foodQuery, servingOverride, userProfileNote, signal, onEvent } = params;
  const isPersonalized = Boolean(userProfileNote?.trim());
  const cacheKey = `analyze:${foodQuery.toLowerCase()}|${servingOverride?.toLowerCase() || ''}`;

  onEvent({ type: 'stage', stage: 'identifying', message: 'Identifying food & parsing serving size...' });

  // Instant <1ms local DB check
  const localRefs = findLocalReferenceMatches(foodQuery);
  let scaledDb: ScaledNutritionResult | null =
    localRefs.length === 1 ? computeScaledNutrition(localRefs[0], foodQuery, servingOverride) : null;

  if (localRefs.length > 0) {
    onEvent({
      type: 'database',
      stage: 'database',
      message: 'Verified USDA / ICMR-NIN reference found',
      references: localRefs,
      calculated: scaledDb,
    });
  } else {
    onEvent({
      type: 'stage',
      stage: 'database',
      message: 'Searching nutrition databases (USDA / IFCT / Open Food Facts)...',
    });
  }

  if (!isPersonalized) {
    const cached = getCached<FoodAnalysisResult>(cacheKey);
    if (cached) {
      onEvent({ type: 'stage', stage: 'insights', message: 'Preparing nutrition insights...' });
      onEvent({ type: 'complete', result: cached, cached: true });
      return;
    }
  }

  const refs = localRefs.length > 0 ? localRefs : await gatherNutritionReferences(foodQuery);
  if (localRefs.length === 0 && refs.length > 0) {
    scaledDb = refs.length === 1 ? computeScaledNutrition(refs[0], foodQuery, servingOverride) : null;
    onEvent({
      type: 'database',
      stage: 'database',
      message: 'Open Food Facts database reference retrieved',
      references: refs,
      calculated: scaledDb,
    });
  }

  onEvent({
    type: 'stage',
    stage: 'calculating',
    message: scaledDb
      ? 'Preparing vitamins, health insights & swaps...'
      : 'Calculating serving nutrition & health insights...',
  });

  const raw = await runJsonInteraction<FoodAnalysisResult>({
    input: buildFoodAnalysisPrompt(foodQuery, refs, scaledDb, servingOverride, userProfileNote),
    systemInstruction:
      'Precision nutrition analyst. Use calculated verified DB numbers exactly when provided, never invent false precision on unknown dishes, return concise JSON.',
    thinkingLevel: 'minimal',
    timeoutMs: 22_000,
    signal,
    schema: FOOD_ANALYSIS_SCHEMA,
  });

  const clean = sanitizeFoodAnalysis(raw, scaledDb);
  if (!isPersonalized) {
    setCached(cacheKey, clean);
  }
  onEvent({ type: 'complete', result: clean });
}

export interface MealImageScanResult {
  noFoodDetected?: boolean;
  visionNote?: string;
  mealTitle: string;
  identifiedItems: Array<{
    name: string;
    estimatedPortion: string;
    confidence: string;
    verifiedSource?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  totalEstimatedCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
  totalSugar: number;
  totalSodiumMg: number;
  estimateDisclaimer: string;
  healthierAlternatives: Array<{ item: string; suggestion: string }>;
  practicalNotes: string[];
}

export async function scanMealImage(
  imageBase64: string,
  mimeType: string,
  correctionHint?: string,
  signal?: AbortSignal
): Promise<MealImageScanResult> {
  const promptText = correctionHint
    ? `Re-analyze using user correction: "${correctionHint}". Identify visible foods, estimate portions, calculate macros.`
    : 'Identify visible food items, estimate portion sizes, calculate estimated macros, and suggest healthier tweaks. If no food is clearly visible or the image is blurry, set noFoodDetected=true and explain in visionNote.';

  const raw = await runJsonInteraction<MealImageScanResult>({
    input: [
      { type: 'image', mime_type: mimeType, data: imageBase64 },
      {
        type: 'text',
        text: `${promptText} Never claim exact hidden oils/ingredients; state clearly in estimateDisclaimer that values are visual estimates.`,
      },
    ],
    systemInstruction:
      'Food vision nutrition assistant. Provide accurate visual identification, honest portion estimates, and clear disclaimers.',
    thinkingLevel: 'low',
    timeoutMs: 28_000,
    signal,
    schema: {
      type: 'object',
      properties: {
        noFoodDetected: { type: 'boolean' },
        visionNote: { type: 'string' },
        mealTitle: { type: 'string' },
        identifiedItems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              estimatedPortion: { type: 'string' },
              confidence: { type: 'string' },
              calories: { type: 'number' },
              protein: { type: 'number' },
              carbs: { type: 'number' },
              fat: { type: 'number' },
            },
            required: ['name', 'estimatedPortion', 'confidence', 'calories', 'protein', 'carbs', 'fat'],
          },
        },
        totalEstimatedCalories: { type: 'number' },
        totalProtein: { type: 'number' },
        totalCarbs: { type: 'number' },
        totalFat: { type: 'number' },
        totalFiber: { type: 'number' },
        totalSugar: { type: 'number' },
        totalSodiumMg: { type: 'number' },
        estimateDisclaimer: { type: 'string' },
        healthierAlternatives: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              item: { type: 'string' },
              suggestion: { type: 'string' },
            },
            required: ['item', 'suggestion'],
          },
        },
        practicalNotes: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'noFoodDetected',
        'visionNote',
        'mealTitle',
        'identifiedItems',
        'totalEstimatedCalories',
        'totalProtein',
        'totalCarbs',
        'totalFat',
        'totalFiber',
        'totalSugar',
        'totalSodiumMg',
        'estimateDisclaimer',
        'healthierAlternatives',
        'practicalNotes',
      ],
    },
  });

  // Ground identified items with verified USDA/IFCT reference sources where available
  const enrichedItems = (Array.isArray(raw.identifiedItems) ? raw.identifiedItems : []).map((item) => {
    const dbHits = findLocalReferenceMatches(item.name || '');
    return {
      name: item.name || 'Food item',
      estimatedPortion: item.estimatedPortion || '1 serving',
      confidence: item.confidence || 'Medium',
      verifiedSource: dbHits.length > 0 ? dbHits[0].source : 'Visual AI Estimate',
      calories: Math.round(num(item.calories)),
      protein: Number(num(item.protein).toFixed(1)),
      carbs: Number(num(item.carbs).toFixed(1)),
      fat: Number(num(item.fat).toFixed(1)),
    };
  });

  return {
    noFoodDetected: Boolean(raw.noFoodDetected || enrichedItems.length === 0),
    visionNote: raw.visionNote || '',
    mealTitle: raw.mealTitle || 'Scanned Meal',
    identifiedItems: enrichedItems,
    totalEstimatedCalories: Math.round(num(raw.totalEstimatedCalories)),
    totalProtein: Number(num(raw.totalProtein).toFixed(1)),
    totalCarbs: Number(num(raw.totalCarbs).toFixed(1)),
    totalFat: Number(num(raw.totalFat).toFixed(1)),
    totalFiber: Number(num(raw.totalFiber).toFixed(1)),
    totalSugar: Number(num(raw.totalSugar).toFixed(1)),
    totalSodiumMg: Math.round(num(raw.totalSodiumMg)),
    estimateDisclaimer:
      raw.estimateDisclaimer ||
      'Portion sizes, hidden oils/ghee, and sauces cannot be measured precisely from a photograph.',
    healthierAlternatives: Array.isArray(raw.healthierAlternatives) ? raw.healthierAlternatives.slice(0, 4) : [],
    practicalNotes: strList(raw.practicalNotes, 4),
  };
}

export interface LabelNutrientBlock {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  totalSugar: number | null;
  addedSugar: number | null;
  totalFat: number | null;
  saturatedFat: number | null;
  transFat: number | null;
  fiber: number | null;
  sodiumMg: number | null;
}

export interface PackagedLabelScanResult {
  isUnclearLabel?: boolean;
  clarityGuidance?: string;
  productName: string;
  servingSize: string;
  ingredients: string[];
  allergens: string[];
  perServing: LabelNutrientBlock;
  per100g: LabelNutrientBlock | null;
  missingFieldsNote: string;
  rating: 'GREEN' | 'YELLOW' | 'RED';
  ratingHeadline: string;
  ratingReasoning: string[];
  keyTakeaways: string[];
}

function sanitizeNutrientBlock(b: Partial<LabelNutrientBlock> | null | undefined): LabelNutrientBlock {
  return {
    calories: nullableNum(b?.calories),
    protein: nullableNum(b?.protein),
    carbs: nullableNum(b?.carbs),
    totalSugar: nullableNum(b?.totalSugar),
    addedSugar: nullableNum(b?.addedSugar),
    totalFat: nullableNum(b?.totalFat),
    saturatedFat: nullableNum(b?.saturatedFat),
    transFat: nullableNum(b?.transFat),
    fiber: nullableNum(b?.fiber),
    sodiumMg: nullableNum(b?.sodiumMg),
  };
}

export async function scanPackagedLabel(
  imageBase64: string,
  mimeType: string,
  signal?: AbortSignal
): Promise<PackagedLabelScanResult> {
  const nutrientSchema = {
    type: 'object',
    properties: {
      calories: { type: ['number', 'null'] },
      protein: { type: ['number', 'null'] },
      carbs: { type: ['number', 'null'] },
      totalSugar: { type: ['number', 'null'] },
      addedSugar: { type: ['number', 'null'] },
      totalFat: { type: ['number', 'null'] },
      saturatedFat: { type: ['number', 'null'] },
      transFat: { type: ['number', 'null'] },
      fiber: { type: ['number', 'null'] },
      sodiumMg: { type: ['number', 'null'] },
    },
    required: [
      'calories',
      'protein',
      'carbs',
      'totalSugar',
      'addedSugar',
      'totalFat',
      'saturatedFat',
      'transFat',
      'fiber',
      'sodiumMg',
    ],
  };

  const raw = await runJsonInteraction<PackagedLabelScanResult>({
    input: [
      { type: 'image', mime_type: mimeType, data: imageBase64 },
      {
        type: 'text',
        text: 'OCR this packaged food nutrition label strictly. Set missing or illegible fields (or per100g if absent) to null — NEVER invent numbers. If the image is blurry, cropped, or does not contain a readable nutrition facts / ingredients label, set isUnclearLabel=true and explain how to retake a clearer photo in clarityGuidance. Otherwise classify GREEN, YELLOW, or RED considering added sugar, sodium, saturated/trans fat, fiber, protein, and ingredients.',
      },
    ],
    systemInstruction:
      'Objective nutrition label OCR specialist. Extract strictly what is printed without fabricating missing fields.',
    thinkingLevel: 'low',
    timeoutMs: 28_000,
    signal,
    schema: {
      type: 'object',
      properties: {
        isUnclearLabel: { type: 'boolean' },
        clarityGuidance: { type: 'string' },
        productName: { type: 'string' },
        servingSize: { type: 'string' },
        ingredients: { type: 'array', items: { type: 'string' } },
        allergens: { type: 'array', items: { type: 'string' } },
        perServing: nutrientSchema,
        per100g: {
          anyOf: [nutrientSchema, { type: 'null' }],
        },
        missingFieldsNote: { type: 'string' },
        rating: { type: 'string', enum: ['GREEN', 'YELLOW', 'RED'] },
        ratingHeadline: { type: 'string' },
        ratingReasoning: { type: 'array', items: { type: 'string' } },
        keyTakeaways: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'isUnclearLabel',
        'clarityGuidance',
        'productName',
        'servingSize',
        'ingredients',
        'allergens',
        'perServing',
        'per100g',
        'missingFieldsNote',
        'rating',
        'ratingHeadline',
        'ratingReasoning',
        'keyTakeaways',
      ],
    },
  });

  const perServing = sanitizeNutrientBlock(raw.perServing);
  const hasAnyNutrient = Object.values(perServing).some((v) => v !== null) || (raw.per100g && Object.values(raw.per100g).some((v) => v !== null));
  const isUnclear = Boolean(raw.isUnclearLabel || !hasAnyNutrient);

  return {
    isUnclearLabel: isUnclear,
    clarityGuidance: isUnclear
      ? raw.clarityGuidance || 'The nutrition facts panel could not be read clearly. Please upload a closer, well-lit, uncropped photo of the Nutrition Facts and Ingredients table.'
      : raw.clarityGuidance || '',
    productName: raw.productName || 'Packaged Food Product',
    servingSize: raw.servingSize || 'Not clearly shown',
    ingredients: strList(raw.ingredients, 40),
    allergens: strList(raw.allergens, 15),
    perServing,
    per100g: raw.per100g ? sanitizeNutrientBlock(raw.per100g) : null,
    missingFieldsNote: raw.missingFieldsNote || '',
    rating: raw.rating === 'GREEN' || raw.rating === 'RED' ? raw.rating : 'YELLOW',
    ratingHeadline: raw.ratingHeadline || 'Review per-serving sugar, sodium, and ingredients.',
    ratingReasoning: strList(raw.ratingReasoning, 5),
    keyTakeaways: strList(raw.keyTakeaways, 5),
  };
}

export interface AlternativesResult {
  originalFood: string;
  originalBaseline: {
    serving: string;
    calories: number;
    protein: number;
    fiber: number;
    notes: string;
  };
  alternatives: Array<{
    name: string;
    whyBetter: string;
    nutritionalDifferences: string;
    comparableServing: string;
    caloriesComparable: number;
    proteinGrams: number;
    fiberGrams: number;
    proteinAndFiberDifference: string;
    limitations: string;
  }>;
  contextNote: string;
}

export async function findHealthyAlternatives(
  foodItem: string,
  dietaryPreference?: string,
  signal?: AbortSignal
): Promise<AlternativesResult> {
  const isPersonalized = Boolean(dietaryPreference?.trim());
  const cacheKey = `alt:${foodItem.toLowerCase()}`;
  if (!isPersonalized) {
    const cached = getCached<AlternativesResult>(cacheKey);
    if (cached) return cached;
  }

  // Retrieve original food composition from verified DB first
  const refs = await gatherNutritionReferences(foodItem);
  const baselineRef = refs[0] || null;
  const baselinePrompt = baselineRef
    ? `Verified baseline for "${foodItem}": ${JSON.stringify({
        name: baselineRef.name,
        serving: baselineRef.referenceUnit,
        calories: baselineRef.calories,
        protein: baselineRef.protein,
        fiber: baselineRef.fiber,
        source: baselineRef.source,
      })}. Use these exact baseline values.`
    : `No local DB match for "${foodItem}"; estimate baseline carefully.`;

  const raw = await runJsonInteraction<AlternativesResult>({
    input: `${baselinePrompt}\nSuggest 3-4 directly relevant healthier swaps specifically suited to replace "${foodItem}" (same meal occasion, texture, or craving — never unrelated generic foods).${dietaryPreference ? ` Strictly respect diet: ${dietaryPreference}.` : ''} Compare each swap at an equivalent serving size with honest limitations.`,
    systemInstruction:
      'Balanced nutrition advisor for Indian and global swaps. Return concise, directly relevant alternatives compared at equivalent servings.',
    thinkingLevel: 'minimal',
    timeoutMs: 22_000,
    signal,
    schema: {
      type: 'object',
      properties: {
        originalFood: { type: 'string' },
        originalBaseline: {
          type: 'object',
          properties: {
            serving: { type: 'string' },
            calories: { type: 'number' },
            protein: { type: 'number' },
            fiber: { type: 'number' },
            notes: { type: 'string' },
          },
          required: ['serving', 'calories', 'protein', 'fiber', 'notes'],
        },
        alternatives: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              whyBetter: { type: 'string' },
              nutritionalDifferences: { type: 'string' },
              comparableServing: { type: 'string' },
              caloriesComparable: { type: 'number' },
              proteinGrams: { type: 'number' },
              fiberGrams: { type: 'number' },
              proteinAndFiberDifference: { type: 'string' },
              limitations: { type: 'string' },
            },
            required: [
              'name',
              'whyBetter',
              'nutritionalDifferences',
              'comparableServing',
              'caloriesComparable',
              'proteinGrams',
              'fiberGrams',
              'proteinAndFiberDifference',
              'limitations',
            ],
          },
        },
        contextNote: { type: 'string' },
      },
      required: ['originalFood', 'originalBaseline', 'alternatives', 'contextNote'],
    },
  });

  const clean: AlternativesResult = {
    originalFood: raw.originalFood || baselineRef?.name || foodItem,
    originalBaseline: {
      serving: baselineRef ? baselineRef.referenceUnit : raw.originalBaseline?.serving || '1 serving',
      calories: baselineRef ? baselineRef.calories : Math.round(num(raw.originalBaseline?.calories)),
      protein: baselineRef ? baselineRef.protein : Number(num(raw.originalBaseline?.protein).toFixed(1)),
      fiber: baselineRef ? baselineRef.fiber : Number(num(raw.originalBaseline?.fiber).toFixed(1)),
      notes: baselineRef
        ? `${baselineRef.source}${baselineRef.notes ? ` · ${baselineRef.notes}` : ''}`
        : raw.originalBaseline?.notes || 'Estimated baseline composition.',
    },
    alternatives: (Array.isArray(raw.alternatives) ? raw.alternatives : []).slice(0, 4).map((a) => ({
      name: a.name || 'Healthy Alternative',
      whyBetter: a.whyBetter || '',
      nutritionalDifferences: a.nutritionalDifferences || '',
      comparableServing: a.comparableServing || 'Equivalent serving',
      caloriesComparable: Math.round(num(a.caloriesComparable)),
      proteinGrams: Number(num(a.proteinGrams).toFixed(1)),
      fiberGrams: Number(num(a.fiberGrams).toFixed(1)),
      proteinAndFiberDifference: a.proteinAndFiberDifference || '',
      limitations: a.limitations || '',
    })),
    contextNote:
      raw.contextNote ||
      'No single food is universally healthier; balance choices with your overall daily meals and preferences.',
  };

  if (!isPersonalized) {
    setCached(cacheKey, clean);
  }
  return clean;
}

export interface ComparisonResult {
  equivalentServingBasis: string;
  items: Array<{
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
  }>;
  goalRecommendation: string;
  goalBreakdown: Array<{ goal: string; betterOption: string; reason: string }>;
}

const GOAL_GUIDANCE_SCHEMA = {
  type: 'object',
  properties: {
    goalRecommendation: { type: 'string' },
    goalBreakdown: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          goal: { type: 'string' },
          betterOption: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['goal', 'betterOption', 'reason'],
      },
    },
  },
  required: ['goalRecommendation', 'goalBreakdown'],
};

const FULL_COMPARISON_SCHEMA = {
  type: 'object',
  properties: {
    equivalentServingBasis: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fat: { type: 'number' },
          fiber: { type: 'number' },
          sugar: { type: 'number' },
          sodiumMg: { type: 'number' },
          otherKeyNutrients: { type: 'string' },
          isEstimate: { type: 'boolean' },
        },
        required: [
          'name',
          'calories',
          'protein',
          'carbs',
          'fat',
          'fiber',
          'sugar',
          'sodiumMg',
          'otherKeyNutrients',
          'isEstimate',
        ],
      },
    },
    goalRecommendation: { type: 'string' },
    goalBreakdown: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          goal: { type: 'string' },
          betterOption: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['goal', 'betterOption', 'reason'],
      },
    },
  },
  required: ['equivalentServingBasis', 'items', 'goalRecommendation', 'goalBreakdown'],
};

function sanitizeComparisonItems(items: ComparisonResult['items']): ComparisonResult['items'] {
  return (Array.isArray(items) ? items : []).map((i) => ({
    name: i.name || 'Food Item',
    calories: Math.round(num(i.calories)),
    protein: Number(num(i.protein).toFixed(1)),
    carbs: Number(num(i.carbs).toFixed(1)),
    fat: Number(num(i.fat).toFixed(1)),
    fiber: Number(num(i.fiber).toFixed(1)),
    sugar: Number(num(i.sugar).toFixed(1)),
    sodiumMg: Math.round(num(i.sodiumMg)),
    otherKeyNutrients: i.otherKeyNutrients || 'Standard macro reference',
    isEstimate: Boolean(i.isEstimate),
  }));
}

export async function compareFoods(
  foods: string[],
  userGoal?: string,
  signal?: AbortSignal
): Promise<ComparisonResult> {
  const isPersonalized = Boolean(userGoal?.trim());
  const cacheKey = `cmp:${foods.map((f) => f.toLowerCase()).join('|')}`;
  if (!isPersonalized) {
    const cached = getCached<ComparisonResult>(cacheKey);
    if (cached) return cached;
  }

  const refsPerFood = await Promise.all(foods.map((f) => gatherNutritionReferences(f)));
  const allMatchedInDb = refsPerFood.every((r) => r.length > 0);

  if (allMatchedInDb) {
    const dbItems = refsPerFood.map((r) => scaleEntryTo100g(r[0]));
    const guidance = await runJsonInteraction<{
      goalRecommendation: string;
      goalBreakdown: Array<{ goal: string; betterOption: string; reason: string }>;
    }>({
      input: `Compare these verified 100g/100ml nutrition rows: ${JSON.stringify(dbItems)}.${userGoal ? ` User Goal: ${userGoal}.` : ''} Give a concise goalRecommendation and 3 goalBreakdown rows (Weight Management, Muscle/Protein, Everyday Balance).`,
      systemInstruction:
        'Evidence-based nutrition advisor. Compare the provided verified nutrient data concisely.',
      thinkingLevel: 'minimal',
      timeoutMs: 18_000,
      signal,
      schema: GOAL_GUIDANCE_SCHEMA,
    });

    const result: ComparisonResult = {
      equivalentServingBasis: '100g / 100ml equivalent serving (verified database values)',
      items: dbItems,
      goalRecommendation: guidance.goalRecommendation,
      goalBreakdown: Array.isArray(guidance.goalBreakdown) ? guidance.goalBreakdown.slice(0, 4) : [],
    };
    if (!isPersonalized) setCached(cacheKey, result);
    return result;
  }

  const raw = await runJsonInteraction<ComparisonResult>({
    input: `Compare on equivalent 100g/100ml serving basis: ${foods.join(' vs ')}.${userGoal ? ` Goal: ${userGoal}.` : ''} Available DB refs: ${JSON.stringify(refsPerFood.flat())}`,
    systemInstruction:
      'Evidence-based nutrition comparison engine. Normalize all items to equivalent serving size and explain goal trade-offs concisely.',
    thinkingLevel: 'minimal',
    timeoutMs: 22_000,
    signal,
    schema: FULL_COMPARISON_SCHEMA,
  });

  const clean: ComparisonResult = {
    equivalentServingBasis: raw.equivalentServingBasis || '100g / 100ml equivalent serving',
    items: sanitizeComparisonItems(raw.items),
    goalRecommendation: raw.goalRecommendation || '',
    goalBreakdown: Array.isArray(raw.goalBreakdown) ? raw.goalBreakdown.slice(0, 4) : [],
  };

  if (!isPersonalized) setCached(cacheKey, clean);
  return clean;
}

export async function streamCompareFoods(params: {
  foods: string[];
  userGoal?: string;
  signal?: AbortSignal;
  onEvent: (event: Record<string, unknown>) => void;
}): Promise<void> {
  const { foods, userGoal, signal, onEvent } = params;
  const isPersonalized = Boolean(userGoal?.trim());
  const cacheKey = `cmp:${foods.map((f) => f.toLowerCase()).join('|')}`;

  if (!isPersonalized) {
    const cached = getCached<ComparisonResult>(cacheKey);
    if (cached) {
      onEvent({ type: 'table', equivalentServingBasis: cached.equivalentServingBasis, items: cached.items });
      onEvent({ type: 'complete', result: cached, cached: true });
      return;
    }
  }

  onEvent({ type: 'stage', message: `Retrieving verified nutrition data for ${foods.join(' vs ')}...` });
  const refsPerFood = await Promise.all(foods.map((f) => gatherNutritionReferences(f)));
  const allMatchedInDb = refsPerFood.every((r) => r.length > 0);

  if (allMatchedInDb) {
    const dbItems = refsPerFood.map((r) => scaleEntryTo100g(r[0]));
    const basis = '100g / 100ml equivalent serving (verified database values)';
    // Send complete comparison table IMMEDIATELY before AI explanation finishes!
    onEvent({ type: 'table', equivalentServingBasis: basis, items: dbItems });
    onEvent({ type: 'stage', message: 'Generating goal-based nutrition guidance...' });

    const guidance = await runJsonInteraction<{
      goalRecommendation: string;
      goalBreakdown: Array<{ goal: string; betterOption: string; reason: string }>;
    }>({
      input: `Compare these verified 100g/100ml nutrition rows: ${JSON.stringify(dbItems)}.${userGoal ? ` User Goal: ${userGoal}.` : ''} Give a concise goalRecommendation and 3 goalBreakdown rows.`,
      systemInstruction: 'Evidence-based nutrition advisor. Compare the provided verified nutrient data concisely.',
      thinkingLevel: 'minimal',
      timeoutMs: 18_000,
      signal,
      schema: GOAL_GUIDANCE_SCHEMA,
    });

    const result: ComparisonResult = {
      equivalentServingBasis: basis,
      items: dbItems,
      goalRecommendation: guidance.goalRecommendation,
      goalBreakdown: Array.isArray(guidance.goalBreakdown) ? guidance.goalBreakdown.slice(0, 4) : [],
    };
    if (!isPersonalized) setCached(cacheKey, result);
    onEvent({ type: 'complete', result });
    return;
  }

  onEvent({ type: 'stage', message: 'Normalizing serving sizes & generating comparison...' });
  const raw = await runJsonInteraction<ComparisonResult>({
    input: `Compare on equivalent 100g/100ml serving basis: ${foods.join(' vs ')}.${userGoal ? ` Goal: ${userGoal}.` : ''} Available DB refs: ${JSON.stringify(refsPerFood.flat())}`,
    systemInstruction:
      'Evidence-based nutrition comparison engine. Normalize all items to equivalent serving size and explain goal trade-offs concisely.',
    thinkingLevel: 'minimal',
    timeoutMs: 22_000,
    signal,
    schema: FULL_COMPARISON_SCHEMA,
  });

  const clean: ComparisonResult = {
    equivalentServingBasis: raw.equivalentServingBasis || '100g / 100ml equivalent serving',
    items: sanitizeComparisonItems(raw.items),
    goalRecommendation: raw.goalRecommendation || '',
    goalBreakdown: Array.isArray(raw.goalBreakdown) ? raw.goalBreakdown.slice(0, 4) : [],
  };

  if (!isPersonalized) setCached(cacheKey, clean);
  onEvent({ type: 'complete', result: clean });
}

export interface MealPlanItem {
  slot: 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner';
  slotLabel: string;
  foodName: string;
  portionSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  preparationInstructions: string;
}

export interface MealPlanResult {
  title: string;
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  nutritionNote: string;
  meals: MealPlanItem[];
}

export async function generateMealPlan(
  params: {
    age: number;
    dietaryPreference: string;
    allergies: string[];
    restrictions: string[];
    activityLevel: string;
    goal: string;
    preferredCuisine: string;
    budget: string;
    cookingTimeMin: number;
    regenerateSlot?: string;
    currentMealName?: string;
  },
  signal?: AbortSignal
): Promise<MealPlanResult> {
  const slotInstruction = params.regenerateSlot
    ? `Regenerate ONLY the "${params.regenerateSlot}" slot (provide a fresh option different from "${params.currentMealName || ''}").`
    : 'Generate a complete 5-meal daily plan with slots: breakfast, mid_morning_snack, lunch, evening_snack, dinner.';

  const raw = await runJsonInteraction<MealPlanResult>({
    input: `${slotInstruction} Age:${params.age}, Diet:${params.dietaryPreference}, Allergies(EXCLUDE STRICTLY):${params.allergies.join(',') || 'None'}, Restrictions:${params.restrictions.join(',') || 'None'}, Activity:${params.activityLevel}, Goal:${params.goal}, Cuisine:${params.preferredCuisine || 'Indian & South Indian'}, Budget:${params.budget}, MaxCookTime:${params.cookingTimeMin}min. Ensure realistic portions & daily total >=1350 kcal; non-medical guidance only.`,
    systemInstruction:
      'Meal planning nutritionist. Respect dietary preference, allergies, restrictions, budget, and cooking time strictly. Return complete realistic meals.',
    thinkingLevel: 'low',
    timeoutMs: 28_000,
    signal,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        totalCalories: { type: 'number' },
        totalProtein: { type: 'number' },
        totalCarbs: { type: 'number' },
        totalFat: { type: 'number' },
        nutritionNote: { type: 'string' },
        meals: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              slot: {
                type: 'string',
                enum: ['breakfast', 'mid_morning_snack', 'lunch', 'evening_snack', 'dinner'],
              },
              slotLabel: { type: 'string' },
              foodName: { type: 'string' },
              portionSize: { type: 'string' },
              calories: { type: 'number' },
              protein: { type: 'number' },
              carbs: { type: 'number' },
              fat: { type: 'number' },
              ingredients: { type: 'array', items: { type: 'string' } },
              preparationInstructions: { type: 'string' },
            },
            required: [
              'slot',
              'slotLabel',
              'foodName',
              'portionSize',
              'calories',
              'protein',
              'carbs',
              'fat',
              'ingredients',
              'preparationInstructions',
            ],
          },
        },
      },
      required: ['title', 'totalCalories', 'totalProtein', 'totalCarbs', 'totalFat', 'nutritionNote', 'meals'],
    },
  });

  const cleanMeals: MealPlanItem[] = (Array.isArray(raw.meals) ? raw.meals : []).map((m) => ({
    slot: m.slot || 'lunch',
    slotLabel: m.slotLabel || m.slot || 'Meal',
    foodName: m.foodName || 'Balanced Meal',
    portionSize: m.portionSize || '1 serving',
    calories: Math.round(num(m.calories)),
    protein: Number(num(m.protein).toFixed(1)),
    carbs: Number(num(m.carbs).toFixed(1)),
    fat: Number(num(m.fat).toFixed(1)),
    ingredients: strList(m.ingredients, 12),
    preparationInstructions: m.preparationInstructions || 'Prepare fresh with minimal oil.',
  }));

  return {
    title: raw.title || 'Personalized Daily Meal Plan',
    totalCalories: Math.round(cleanMeals.reduce((s, m) => s + m.calories, 0)),
    totalProtein: Number(cleanMeals.reduce((s, m) => s + m.protein, 0).toFixed(1)),
    totalCarbs: Number(cleanMeals.reduce((s, m) => s + m.carbs, 0).toFixed(1)),
    totalFat: Number(cleanMeals.reduce((s, m) => s + m.fat, 0).toFixed(1)),
    nutritionNote:
      raw.nutritionNote || 'Estimated nutritional values; adjust portions to match appetite and daily goals.',
    meals: cleanMeals,
  };
}

export interface GeneratedRecipe {
  name: string;
  category: string;
  cookingTimeMin: number;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  instructions: string[];
  nutritionHighlight: string;
}

export async function generateRecipesFromIngredients(
  params: {
    ingredients: string;
    style: string;
    dietaryPreference?: string;
  },
  signal?: AbortSignal
): Promise<{ recipes: GeneratedRecipe[] }> {
  const raw = await runJsonInteraction<{ recipes: GeneratedRecipe[] }>({
    input: `Create 3 practical, directly relevant healthy recipes centered on these available ingredients: "${params.ingredients}". Style: "${params.style}".${params.dietaryPreference ? ` Strictly respect diet: ${params.dietaryPreference}.` : ''} You may assume basic pantry staples (salt, water, spices, 1 tsp oil), provide clear numbered cooking steps and realistic per-serving macro estimates.`,
    systemInstruction:
      'Culinary nutrition chef. Only suggest recipes directly matching the user ingredients and dietary preference. Return clean JSON.',
    thinkingLevel: 'minimal',
    timeoutMs: 24_000,
    signal,
    schema: {
      type: 'object',
      properties: {
        recipes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              category: { type: 'string' },
              cookingTimeMin: { type: 'integer' },
              servingSize: { type: 'string' },
              calories: { type: 'number' },
              protein: { type: 'number' },
              carbs: { type: 'number' },
              fat: { type: 'number' },
              ingredients: { type: 'array', items: { type: 'string' } },
              instructions: { type: 'array', items: { type: 'string' } },
              nutritionHighlight: { type: 'string' },
            },
            required: [
              'name',
              'category',
              'cookingTimeMin',
              'servingSize',
              'calories',
              'protein',
              'carbs',
              'fat',
              'ingredients',
              'instructions',
              'nutritionHighlight',
            ],
          },
        },
      },
      required: ['recipes'],
    },
  });

  const cleanRecipes: GeneratedRecipe[] = (Array.isArray(raw.recipes) ? raw.recipes : [])
    .slice(0, 3)
    .map((r) => ({
      name: r.name || 'Healthy Recipe',
      category: r.category || params.style,
      cookingTimeMin: Math.max(5, Math.round(num(r.cookingTimeMin, 20))),
      servingSize: r.servingSize || '1 serving',
      calories: Math.round(num(r.calories)),
      protein: Number(num(r.protein).toFixed(1)),
      carbs: Number(num(r.carbs).toFixed(1)),
      fat: Number(num(r.fat).toFixed(1)),
      ingredients: strList(r.ingredients, 15),
      instructions: strList(r.instructions, 10),
      nutritionHighlight: r.nutritionHighlight || 'Balanced home-cooked meal.',
    }));

  return { recipes: cleanRecipes };
}

export async function streamNutriAiChat(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: 'en' | 'hi';
  userContext?: string;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const ai = getAiClient();
  const langInstruction =
    params.language === 'hi'
      ? 'Reply in clear, warm Hindi (Devanagari script).'
      : 'Reply in clear, friendly, well-structured English.';

  const systemInstruction = `You are NUTRI AI, a warm, fast, knowledgeable nutrition companion.
${langInstruction}
Rules:
- Resolve pronouns & short follow-ups ("what about three?", "suggest an alternative", "what about brown rice?") directly from the conversation context without asking the user to repeat themselves.
- Keep answers crisp, structured, practical (under 180 words unless asked for detail), and never repetitive.
- Distinguish estimates from verified numbers; remind users guidance is educational, not medical diagnosis.
- At the VERY END of every response, append exactly one line with 3 short contextual follow-up actions separated by | in the same language, formatted as:
[FOLLOWUPS: option 1 | option 2 | option 3]
${params.userContext ? `User context: ${params.userContext}` : ''}`;

  // Compact rolling context window: max last 8 turns, strip old FOLLOWUPS tags & truncate long old turns
  const recentMessages = params.messages.slice(-8).map((m, idx, arr) => {
    const stripped = m.content.replace(/\[FOLLOWUPS:[\s\S]*$/i, '').trim();
    const clipped =
      m.role === 'assistant' && idx < arr.length - 2 && stripped.length > 550
        ? `${stripped.slice(0, 550)}...`
        : stripped;
    return { role: m.role, content: clipped };
  });

  const inputTurns = recentMessages.map((m) => ({
    type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: m.content }],
  }));

  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (params.signal?.aborted) return;
    let emittedAny = false;
    try {
      const stream = await ai.interactions.create({
        model: FAST_MODEL,
        input: inputTurns.length === 1 ? recentMessages[0].content : (inputTurns as any),
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' } as any,
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (params.signal?.aborted) {
          return;
        }
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          emittedAny = true;
          params.onDelta(event.delta.text);
        }
      }
      return;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (emittedAny || isPermanentGeminiError(msg) || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastErr;
}

export { mapGeminiError };
