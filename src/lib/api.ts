import { auth } from './firebase.ts';
import type {
  AlternativesResult,
  ComparisonResult,
  FoodAnalysisResult,
  GeneratedRecipe,
  MealImageScanResult,
  MealPlanResult,
  PackagedLabelScanResult,
  ReferenceNutritionEntry,
  ScaledNutritionResult,
} from '../types/nutrition.ts';

const CLIENT_CACHE_TTL_MS = 5 * 60_000;
const clientCache = new Map<string, { expiresAt: number; value: unknown }>();
const inflightRequests = new Map<string, Promise<unknown>>();
let activeCacheUid: string | null = null;

export function clearAiClientCache(): void {
  clientCache.clear();
  inflightRequests.clear();
}

function getActiveUid(): string {
  const uid = auth.currentUser?.uid || '';
  if (uid && activeCacheUid && uid !== activeCacheUid) {
    clearAiClientCache();
  }
  if (uid) {
    activeCacheUid = uid;
  }
  return uid;
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to use AI nutrition features.');
  }
  getActiveUid();
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function readClientCache<T>(key: string): T | null {
  const hit = clientCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    clientCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function writeClientCache(key: string, value: unknown): void {
  if (clientCache.size >= 80) {
    const oldest = clientCache.keys().next().value;
    if (oldest) clientCache.delete(oldest);
  }
  clientCache.set(key, { expiresAt: Date.now() + CLIENT_CACHE_TTL_MS, value });
}

// Fast deterministic 32-bit FNV-1a hash + length for image deduplication keys
function hashString(input: string): string {
  let hash = 0x811c9dc5;
  const step = input.length > 4096 ? Math.floor(input.length / 2048) : 1;
  for (let i = 0; i < input.length; i += step) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}_${input.length}`;
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('Request timed out. Please retry.'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function isAbortErr(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'))) return true;
  return false;
}

async function postJson<T>(
  url: string,
  body: unknown,
  options?: {
    timeoutMs?: number;
    signal?: AbortSignal;
    cacheKey?: string;
    skipPersistCache?: boolean;
    bypassCache?: boolean;
  }
): Promise<T> {
  const cacheKey = options?.cacheKey;
  if (cacheKey) {
    if (!options?.bypassCache && !options?.skipPersistCache) {
      const cached = readClientCache<T>(cacheKey);
      if (cached) return cached;
    }
    const inflight = inflightRequests.get(cacheKey);
    if (inflight && !options?.bypassCache) return inflight as Promise<T>;
  }

  const exec = (async (): Promise<T> => {
    const headers = await getAuthHeaders();
    const { signal, cleanup } = combineSignals(options?.timeoutMs ?? 28_000, options?.signal);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      if (cacheKey && !options?.skipPersistCache) {
        writeClientCache(cacheKey, data);
      }
      return data;
    } catch (err) {
      if (isAbortErr(err)) {
        throw new Error('Request cancelled or timed out. Please retry.');
      }
      throw err;
    } finally {
      cleanup();
    }
  })();

  if (cacheKey && !options?.bypassCache) {
    inflightRequests.set(cacheKey, exec);
    exec.finally(() => inflightRequests.delete(cacheKey)).catch(() => undefined);
  }

  return exec;
}

export function apiAnalyzeFood(
  params: {
    foodQuery: string;
    servingOverride?: string;
    userProfileNote?: string;
  },
  options?: { bypassCache?: boolean; signal?: AbortSignal }
): Promise<FoodAnalysisResult> {
  const uid = getActiveUid();
  const isPersonalized = Boolean(params.userProfileNote?.trim());
  const cacheKey = `${uid}:analyze:${params.foodQuery.trim().toLowerCase()}|${params.servingOverride?.trim().toLowerCase() || ''}|${params.userProfileNote || ''}`;
  return postJson<FoodAnalysisResult>('/api/gemini/analyze-food', params, {
    timeoutMs: 28_000,
    cacheKey,
    skipPersistCache: isPersonalized,
    bypassCache: options?.bypassCache,
    signal: options?.signal,
  });
}

export type FoodAnalysisStage = 'identifying' | 'database' | 'calculating' | 'insights';

export async function streamAnalyzeFood(params: {
  foodQuery: string;
  servingOverride?: string;
  userProfileNote?: string;
  signal?: AbortSignal;
  bypassCache?: boolean;
  onStage: (stage: FoodAnalysisStage, message: string) => void;
  onDatabase: (
    refs: ReferenceNutritionEntry[],
    message: string,
    calculated?: ScaledNutritionResult | null
  ) => void;
  onComplete: (result: FoodAnalysisResult) => void;
}): Promise<void> {
  const uid = getActiveUid();
  const isPersonalized = Boolean(params.userProfileNote?.trim());
  const cacheKey = `${uid}:analyze:${params.foodQuery.trim().toLowerCase()}|${params.servingOverride?.trim().toLowerCase() || ''}`;
  if (!params.bypassCache && !isPersonalized) {
    const cached = readClientCache<FoodAnalysisResult>(cacheKey);
    if (cached) {
      params.onStage('insights', 'Loading cached nutrition profile...');
      params.onComplete(cached);
      return;
    }
  }

  const headers = await getAuthHeaders();
  const { signal, cleanup } = combineSignals(32_000, params.signal);
  let receivedComplete = false;

  try {
    const res = await fetch('/api/gemini/analyze-food/stream', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        foodQuery: params.foodQuery,
        servingOverride: params.servingOverride,
        userProfileNote: params.userProfileNote,
      }),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Food analysis failed (${res.status})`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response unavailable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const dataLine = chunk
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (!dataLine) continue;
        const jsonStr = dataLine.slice(6).trim();
        if (!jsonStr) continue;
        const event = JSON.parse(jsonStr) as {
          type: string;
          stage?: FoodAnalysisStage;
          message?: string;
          references?: ReferenceNutritionEntry[];
          calculated?: ScaledNutritionResult | null;
          result?: FoodAnalysisResult;
          error?: string;
        };

        if (event.type === 'stage' && event.stage && event.message) {
          params.onStage(event.stage, event.message);
        } else if (event.type === 'database' && event.references) {
          params.onDatabase(
            event.references,
            event.message || 'Verified nutrition database reference retrieved',
            event.calculated ?? null
          );
        } else if (event.type === 'complete' && event.result) {
          receivedComplete = true;
          if (!isPersonalized) {
            writeClientCache(cacheKey, event.result);
          }
          params.onComplete(event.result);
        } else if (event.type === 'error') {
          throw new Error(event.error || 'Food analysis failed.');
        }
      }
    }

    if (!receivedComplete) {
      throw new Error('Analysis connection closed before completion. Please retry.');
    }
  } catch (err) {
    if (isAbortErr(err)) {
      throw new Error('Analysis cancelled or timed out. Please retry.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

export function apiScanFoodImage(
  params: {
    imageBase64: string;
    mimeType: string;
    correctionHint?: string;
  },
  options?: { signal?: AbortSignal; bypassCache?: boolean }
): Promise<MealImageScanResult> {
  const uid = getActiveUid();
  const imgHash = hashString(params.imageBase64);
  const cacheKey = `${uid}:img:${params.mimeType}:${imgHash}:${params.correctionHint?.trim().toLowerCase() || ''}`;
  return postJson<MealImageScanResult>('/api/gemini/scan-food-image', params, {
    timeoutMs: 38_000,
    cacheKey,
    bypassCache: options?.bypassCache,
    signal: options?.signal,
  });
}

export function apiScanLabel(
  params: {
    imageBase64: string;
    mimeType: string;
  },
  options?: { signal?: AbortSignal; bypassCache?: boolean }
): Promise<PackagedLabelScanResult> {
  const uid = getActiveUid();
  const imgHash = hashString(params.imageBase64);
  const cacheKey = `${uid}:lbl:${params.mimeType}:${imgHash}`;
  return postJson<PackagedLabelScanResult>('/api/gemini/scan-label', params, {
    timeoutMs: 38_000,
    cacheKey,
    bypassCache: options?.bypassCache,
    signal: options?.signal,
  });
}

export function apiFindAlternatives(
  params: {
    foodItem: string;
    dietaryPreference?: string;
  },
  options?: { bypassCache?: boolean; signal?: AbortSignal }
): Promise<AlternativesResult> {
  const uid = getActiveUid();
  const isPersonalized = Boolean(params.dietaryPreference?.trim());
  const cacheKey = `${uid}:alt:${params.foodItem.trim().toLowerCase()}|${params.dietaryPreference || ''}`;
  return postJson<AlternativesResult>('/api/gemini/alternatives', params, {
    timeoutMs: 28_000,
    cacheKey,
    skipPersistCache: isPersonalized,
    bypassCache: options?.bypassCache,
    signal: options?.signal,
  });
}

export function apiCompareFoods(
  params: {
    foods: string[];
    userGoal?: string;
  },
  options?: { bypassCache?: boolean; signal?: AbortSignal }
): Promise<ComparisonResult> {
  const uid = getActiveUid();
  const isPersonalized = Boolean(params.userGoal?.trim());
  const cacheKey = `${uid}:cmp:${params.foods.map((f) => f.trim().toLowerCase()).join('|')}::${params.userGoal || ''}`;
  return postJson<ComparisonResult>('/api/gemini/compare-foods', params, {
    timeoutMs: 28_000,
    cacheKey,
    skipPersistCache: isPersonalized,
    bypassCache: options?.bypassCache,
    signal: options?.signal,
  });
}

export async function streamCompareFoods(params: {
  foods: string[];
  userGoal?: string;
  signal?: AbortSignal;
  bypassCache?: boolean;
  onStage: (message: string) => void;
  onTable: (equivalentServingBasis: string, items: ComparisonResult['items']) => void;
  onComplete: (result: ComparisonResult) => void;
}): Promise<void> {
  const uid = getActiveUid();
  const isPersonalized = Boolean(params.userGoal?.trim());
  const cacheKey = `${uid}:cmp:${params.foods.map((f) => f.trim().toLowerCase()).join('|')}`;
  if (!params.bypassCache && !isPersonalized) {
    const cached = readClientCache<ComparisonResult>(cacheKey);
    if (cached) {
      params.onTable(cached.equivalentServingBasis, cached.items);
      params.onComplete(cached);
      return;
    }
  }

  const headers = await getAuthHeaders();
  const { signal, cleanup } = combineSignals(32_000, params.signal);
  let receivedComplete = false;

  try {
    const res = await fetch('/api/gemini/compare-foods/stream', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        foods: params.foods,
        userGoal: params.userGoal,
      }),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Food comparison failed (${res.status})`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response unavailable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const dataLine = chunk
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (!dataLine) continue;
        const jsonStr = dataLine.slice(6).trim();
        if (!jsonStr) continue;
        const event = JSON.parse(jsonStr) as {
          type: string;
          message?: string;
          equivalentServingBasis?: string;
          items?: ComparisonResult['items'];
          result?: ComparisonResult;
          error?: string;
        };

        if (event.type === 'stage' && event.message) {
          params.onStage(event.message);
        } else if (event.type === 'table' && event.items && event.equivalentServingBasis) {
          params.onTable(event.equivalentServingBasis, event.items);
        } else if (event.type === 'complete' && event.result) {
          receivedComplete = true;
          if (!isPersonalized) {
            writeClientCache(cacheKey, event.result);
          }
          params.onComplete(event.result);
        } else if (event.type === 'error') {
          throw new Error(event.error || 'Comparison failed.');
        }
      }
    }

    if (!receivedComplete) {
      throw new Error('Comparison stream closed before completion. Please retry.');
    }
  } catch (err) {
    if (isAbortErr(err)) {
      throw new Error('Comparison cancelled or timed out. Please retry.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

export function apiGenerateMealPlan(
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
  options?: { signal?: AbortSignal }
): Promise<MealPlanResult> {
  return postJson<MealPlanResult>('/api/gemini/meal-plan', params, {
    timeoutMs: 38_000,
    signal: options?.signal,
  });
}

export function apiGenerateRecipes(
  params: {
    ingredients: string;
    style: string;
    dietaryPreference?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<{ recipes: GeneratedRecipe[] }> {
  return postJson<{ recipes: GeneratedRecipe[] }>('/api/gemini/recipes', params, {
    timeoutMs: 32_000,
    signal: options?.signal,
  });
}

export async function streamNutriChat(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: 'en' | 'hi';
  userContext?: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<void> {
  const headers = await getAuthHeaders();
  const { signal, cleanup } = combineSignals(42_000, params.signal);
  let receivedDone = false;

  try {
    const res = await fetch('/api/gemini/chat/stream', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        messages: params.messages,
        language: params.language,
        userContext: params.userContext,
      }),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Chat request failed (${res.status})`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response unavailable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const chunk of lines) {
        const dataLine = chunk
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (!dataLine) continue;
        const jsonStr = dataLine.slice(6).trim();
        if (!jsonStr) continue;
        const event = JSON.parse(jsonStr) as { type: string; text?: string; error?: string };
        if (event.type === 'delta' && event.text) {
          params.onDelta(event.text);
        } else if (event.type === 'done') {
          receivedDone = true;
        } else if (event.type === 'error') {
          throw new Error(event.error || 'AI streaming failed.');
        }
      }
    }

    if (!receivedDone && !params.signal.aborted) {
      throw new Error('Chat stream interrupted before finishing. Please retry.');
    }
  } finally {
    cleanup();
  }
}
