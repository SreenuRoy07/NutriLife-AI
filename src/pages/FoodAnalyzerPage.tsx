import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  Database,
  GitCompare,
  Info,
  Loader2,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { MacroRingChart, NutrientProgressBar } from '../components/Charts.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import { streamAnalyzeFood, type FoodAnalysisStage } from '../lib/api.ts';
import { addNutritionLog, saveFoodAnalysis } from '../lib/firestoreService.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type {
  FoodAnalysisResult,
  MealType,
  ReferenceNutritionEntry,
  ScaledNutritionResult,
} from '../types/nutrition.ts';

const QUICK_EXAMPLES = [
  '2 idlis',
  '1 plate chicken biryani',
  '100 grams of almonds',
  '1 glass of milk',
  '2 boiled eggs',
];

const PIPELINE_STEPS: Array<{ id: FoodAnalysisStage; label: string }> = [
  { id: 'identifying', label: 'Identifying food...' },
  { id: 'database', label: 'Retrieving nutritional information...' },
  { id: 'calculating', label: 'Calculating serving values...' },
  { id: 'insights', label: 'Preparing health insights...' },
];

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function stageOrder(stage: FoodAnalysisStage | null): number {
  if (stage === 'identifying') return 0;
  if (stage === 'database') return 1;
  if (stage === 'calculating') return 2;
  if (stage === 'insights') return 3;
  return -1;
}

export function FoodAnalyzerPage() {
  const { user, profile } = useAuth();
  const { prefillQuery, clearPrefill, navigate } = useNavigation();

  const [foodQuery, setFoodQuery] = useState('');
  const [customServing, setCustomServing] = useState('');
  const [activeFoodLabel, setActiveFoodLabel] = useState('');
  const [multiplier, setMultiplier] = useState(1);

  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<FoodAnalysisStage | null>(null);
  const [stageMessage, setStageMessage] = useState('');
  const [dbRefs, setDbRefs] = useState<ReferenceNutritionEntry[]>([]);
  const [calculatedDb, setCalculatedDb] = useState<ScaledNutritionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FoodAnalysisResult | null>(null);

  const [savingAnalysis, setSavingAnalysis] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [loggingMeal, setLoggingMeal] = useState(false);
  const [loggedMealType, setLoggedMealType] = useState<MealType>('lunch');
  const [loggedFlag, setLoggedFlag] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runAnalysis = async (
    queryText: string,
    servingOverride?: string,
    options?: { bypassCache?: boolean }
  ) => {
    const clean = queryText.trim();
    if (!clean || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setActiveFoodLabel(servingOverride?.trim() ? `${clean} (${servingOverride.trim()})` : clean);
    setLoading(true);
    setStage('identifying');
    setStageMessage('Identifying food & parsing serving...');
    setDbRefs([]);
    setCalculatedDb(null);
    setResult(null);
    setError(null);
    setSavedFlag(false);
    setLoggedFlag(false);
    setCopiedFlag(false);
    setShareNote(null);
    setMultiplier(1);

    try {
      const userNote =
        profile && profile.personalizationEnabled
          ? `Goal: ${profile.fitnessGoal}, Diet: ${profile.dietaryPreference}`
          : undefined;

      await streamAnalyzeFood({
        foodQuery: clean,
        servingOverride: servingOverride?.trim() || undefined,
        userProfileNote: userNote,
        signal: controller.signal,
        bypassCache: options?.bypassCache,
        onStage: (nextStage, message) => {
          setStage(nextStage);
          setStageMessage(message);
        },
        onDatabase: (refs, message, calculated) => {
          setDbRefs(refs);
          if (calculated) {
            setCalculatedDb(calculated);
          }
          setStage('calculating');
          setStageMessage(message);
        },
        onComplete: (data) => {
          setStage('insights');
          setResult(data);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze food item.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    if (prefillQuery && user) {
      setFoodQuery(prefillQuery);
      clearPrefill();
      void runAnalysis(prefillQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillQuery, user]);

  if (!user) {
    return <AuthGate featureTitle="AI Food Analyzer" />;
  }

  const scaled = result
    ? {
        calories: result.calories * multiplier,
        protein: result.protein * multiplier,
        carbs: result.carbs * multiplier,
        totalFat: result.totalFat * multiplier,
        saturatedFat: result.saturatedFat * multiplier,
        fiber: result.fiber * multiplier,
        sugar: result.sugar * multiplier,
        sodiumMg: result.sodiumMg * multiplier,
        grams: Math.round(result.estimatedWeightGrams * multiplier),
      }
    : null;

  const buildSummaryText = () => {
    if (!result || !scaled) return '';
    return [
      `${result.foodName} — ${multiplier === 1 ? result.servingSize : `${multiplier}x (${result.servingSize})`} (~${scaled.grams}g)`,
      `Calories: ${Math.round(scaled.calories)} kcal | Protein: ${scaled.protein.toFixed(1)}g | Carbs: ${scaled.carbs.toFixed(1)}g | Fat: ${scaled.totalFat.toFixed(1)}g | Fibre: ${scaled.fiber.toFixed(1)}g | Sodium: ${Math.round(scaled.sodiumMg)}mg`,
      `Source: ${result.dataSource}`,
      `Frequency guidance: ${result.consumptionFrequency}`,
    ].join('\n');
  };

  const handleCopySummary = async () => {
    const ok = await copyTextToClipboard(buildSummaryText());
    if (ok) {
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 1800);
    }
  };

  const handleShareSummary = async () => {
    if (!result) return;
    const outcome = await shareNutritionSummary({
      title: `NutriLife AI: ${result.foodName}`,
      text: buildSummaryText(),
    });
    if (outcome === 'copied') {
      setShareNote('Summary copied for sharing');
      setTimeout(() => setShareNote(null), 2200);
    } else if (outcome === 'shared') {
      setShareNote('Shared');
      setTimeout(() => setShareNote(null), 2000);
    }
  };

  const handleSaveAnalysis = async () => {
    if (!result || !scaled || savingAnalysis || savedFlag) return;
    setSavingAnalysis(true);
    try {
      await saveFoodAnalysis(user.uid, {
        type: 'text',
        title: result.foodName,
        servingSize: multiplier === 1 ? result.servingSize : `${multiplier}x (${result.servingSize})`,
        summary: result.estimateExplanation,
        calories: Math.round(scaled.calories),
        protein: Number(scaled.protein.toFixed(1)),
        carbs: Number(scaled.carbs.toFixed(1)),
        fat: Number(scaled.totalFat.toFixed(1)),
        fiber: Number(scaled.fiber.toFixed(1)),
        sugar: Number(scaled.sugar.toFixed(1)),
        sodium: Math.round(scaled.sodiumMg),
        verdict: 'INFO',
        isEstimate: result.isEstimate,
        details: {
          dataSource: result.dataSource,
          consumptionFrequency: result.consumptionFrequency,
          multiplier,
        },
      });
      setSavedFlag(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save analysis.');
    } finally {
      setSavingAnalysis(false);
    }
  };

  const handleLogToTracker = async () => {
    if (!result || !scaled || loggingMeal || loggedFlag) return;
    setLoggingMeal(true);
    try {
      await addNutritionLog(user.uid, {
        date: getTodayDateString(),
        mealType: loggedMealType,
        foodName: result.foodName,
        servingSize: multiplier === 1 ? result.servingSize : `${multiplier}x ${result.servingSize}`,
        calories: Math.round(scaled.calories),
        protein: Number(scaled.protein.toFixed(1)),
        carbs: Number(scaled.carbs.toFixed(1)),
        fat: Number(scaled.totalFat.toFixed(1)),
        fiber: Number(scaled.fiber.toFixed(1)),
        sugar: Number(scaled.sugar.toFixed(1)),
        isEstimate: result.isEstimate,
      });
      setLoggedFlag(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log food entry.');
    } finally {
      setLoggingMeal(false);
    }
  };

  const currentOrder = stageOrder(stage);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">AI Food Analyzer</h1>
        <p className="text-sm text-[#4D5E53]">
          Enter any dish, ingredient, or beverage with a quantity for instant reference database lookup and progressive AI nutrition breakdown.
        </p>
      </div>

      {/* Query Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAnalysis(foodQuery, customServing);
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 space-y-1">
            <label htmlFor="food-query" className="text-xs font-medium text-[#4D5E53]">
              Food & Quantity
            </label>
            <input
              id="food-query"
              type="text"
              value={foodQuery}
              onChange={(e) => setFoodQuery(e.target.value)}
              placeholder="e.g. 2 idlis, 1 plate chicken biryani, 100 grams of almonds"
              className="w-full min-h-[42px] px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
              required
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label htmlFor="serving-override" className="text-xs font-medium text-[#4D5E53]">
              Serving Adjustment (Optional)
            </label>
            <input
              id="serving-override"
              type="text"
              value={customServing}
              onChange={(e) => setCustomServing(e.target.value)}
              placeholder="e.g. 150g or 1 small cup"
              className="w-full min-h-[42px] px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading || !foodQuery.trim()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'Analyzing' : 'Analyze'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#4D5E53]">Try:</span>
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={loading}
              onClick={() => {
                setFoodQuery(ex);
                setCustomServing('');
                void runAnalysis(ex);
              }}
              className="px-2.5 py-1 rounded-md bg-[#F4F3EC] hover:bg-[#E7E9DF] text-[#14261C] transition-colors disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      </form>

      {/* Immediate Progressive Status Banner (never leaves user on a blank screen) */}
      {loading && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#1B6B46]">Analyzing Food Query</div>
              <div className="text-lg font-bold text-[#14261C]">{activeFoodLabel}</div>
            </div>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] text-[#4D5E53]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {PIPELINE_STEPS.map((step, index) => {
              const isDone = currentOrder > index;
              const isActive = currentOrder === index;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs transition-colors ${
                    isDone
                      ? 'bg-[#1B6B46]/5 border-[#1B6B46]/30 text-[#14261C]'
                      : isActive
                      ? 'bg-[#F4F3EC] border-[#1B6B46] text-[#14261C] font-medium'
                      : 'bg-[#FAFBF9] border-[#E4E6DF] text-[#4D5E53]'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1B6B46] shrink-0" />
                  ) : isActive ? (
                    <Loader2 className="w-4 h-4 text-[#1B6B46] animate-spin shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-[#D3D8CE] shrink-0" />
                  )}
                  <span>{step.label}</span>
                </div>
              );
            })}
          </div>

          {stageMessage && (
            <div className="text-xs text-[#4D5E53]">{stageMessage}</div>
          )}
        </div>
      )}

      {/* Error State with Preserved Query + One-Click Retry */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          {foodQuery.trim() && (
            <button
              type="button"
              onClick={() => void runAnalysis(foodQuery, customServing, { bypassCache: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Analysis</span>
            </button>
          )}
        </div>
      )}

      {/* Immediate Verified Reference Database Card (Distinct from AI Explanations) */}
      {dbRefs.length > 0 && (
        <div className="bg-white border border-[#1B6B46]/30 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#1B6B46]" />
              <h2 className="text-sm font-semibold text-[#14261C]">
                Verified Nutrition Database Reference (Per Standard Unit)
              </h2>
            </div>
            <span className="text-[11px] text-[#4D5E53]">
              Retrieved before AI serving scaling & insights
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dbRefs.map((refItem) => (
              <div
                key={`${refItem.name}_${refItem.referenceUnit}`}
                className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3.5 space-y-2"
              >
                <div>
                  <div className="text-xs font-semibold text-[#14261C]">{refItem.name}</div>
                  <div className="text-[11px] text-[#4D5E53]">
                    {refItem.referenceUnit} · {refItem.source}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <span className="text-[#4D5E53]">Cal </span>
                    <span className="font-semibold text-[#14261C]">{refItem.calories}</span>
                  </div>
                  <div>
                    <span className="text-[#4D5E53]">Pro </span>
                    <span className="font-semibold text-[#14261C]">{refItem.protein}g</span>
                  </div>
                  <div>
                    <span className="text-[#4D5E53]">Carb </span>
                    <span className="font-semibold text-[#14261C]">{refItem.carbs}g</span>
                  </div>
                  <div>
                    <span className="text-[#4D5E53]">Fat </span>
                    <span className="font-semibold text-[#14261C]">{refItem.fat}g</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immediate Scaled Nutrition Preview while AI Insights load */}
      {!result && calculatedDb && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#14261C]">Calculated Serving Nutrition</h3>
              <span className="text-[11px] text-[#1B6B46] font-medium">Instant DB Math</span>
            </div>
            <MacroRingChart
              calories={calculatedDb.calories}
              protein={calculatedDb.protein}
              carbs={calculatedDb.carbs}
              fat={calculatedDb.fat}
            />
          </div>
          <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#14261C]">
                {calculatedDb.entry.name} — {calculatedDb.requestedServingLabel} (~{calculatedDb.gramsOrMl}g)
              </h3>
              <p className="text-xs text-[#4D5E53] mt-0.5">
                Calculated from {calculatedDb.entry.source}. AI vitamins & health insights arriving shortly...
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Calories', val: `${Math.round(calculatedDb.calories)} kcal` },
                { label: 'Protein', val: `${calculatedDb.protein.toFixed(1)} g` },
                { label: 'Carbs', val: `${calculatedDb.carbs.toFixed(1)} g` },
                { label: 'Total Fat', val: `${calculatedDb.fat.toFixed(1)} g` },
                { label: 'Saturated Fat', val: `${calculatedDb.saturatedFat.toFixed(1)} g` },
                { label: 'Dietary Fibre', val: `${calculatedDb.fiber.toFixed(1)} g` },
                { label: 'Sugar', val: `${calculatedDb.sugar.toFixed(1)} g` },
                { label: 'Sodium', val: `${Math.round(calculatedDb.sodiumMg)} mg` },
              ].map((stat) => (
                <div key={stat.label} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                  <div className="text-[11px] text-[#4D5E53]">{stat.label}</div>
                  <div className="font-mono text-sm font-semibold text-[#14261C] tabular-nums mt-0.5">
                    {stat.val}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {result && scaled && (
        <div className="space-y-6">
          {/* Header + Transparency Notice + Serving Multiplier */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-[#14261C]">{result.foodName}</h2>
                <div className="text-xs text-[#4D5E53]">
                  Serving: {multiplier === 1 ? result.servingSize : `${multiplier}x (${result.servingSize})`} (~{scaled.grams}g) · Source: {result.dataSource}
                </div>
              </div>

              {/* Serving Multiplier Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#4D5E53]">Adjust Portion:</span>
                {[0.5, 1, 1.5, 2, 3].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMultiplier(m)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                      multiplier === m
                        ? 'bg-[#1B6B46] text-white border-[#1B6B46]'
                        : 'bg-[#FAFBF9] text-[#14261C] border-[#E4E6DF] hover:bg-[#F4F3EC]'
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#F4F3EC] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#14261C]">
              <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">
                  {result.isEstimate ? 'AI Serving Estimate Notice: ' : 'Verified Composition Notice: '}
                </span>
                {result.estimateExplanation}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E4E6DF]">
              <button
                type="button"
                onClick={() => void handleSaveAnalysis()}
                disabled={savingAnalysis || savedFlag}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] bg-white hover:bg-[#F4F3EC] disabled:opacity-60"
              >
                {savedFlag ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <BookmarkCheck className="w-3.5 h-3.5 text-[#1B6B46]" />}
                <span>{savedFlag ? 'Saved to History' : savingAnalysis ? 'Saving...' : 'Save Analysis'}</span>
              </button>

              <div className="inline-flex items-center gap-1.5">
                <select
                  value={loggedMealType}
                  onChange={(e) => setLoggedMealType(e.target.value as MealType)}
                  className="px-2.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
                  aria-label="Select meal slot for logging"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleLogToTracker()}
                  disabled={loggingMeal || loggedFlag}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B6B46] text-white hover:bg-[#145335] disabled:opacity-60"
                >
                  {loggedFlag ? <Check className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                  <span>{loggedFlag ? 'Logged to Tracker' : loggingMeal ? 'Logging...' : 'Log to Tracker'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('comparison', result.foodName)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                <GitCompare className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Compare Food</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('alternatives', result.foodName)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Find Alternatives</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                {copiedFlag ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                <span>{copiedFlag ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareSummary()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>{shareNote || 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => void runAnalysis(foodQuery || result.foodName, customServing, { bypassCache: true })}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Regenerate</span>
              </button>
            </div>
          </div>

          {/* Macro Ring & Full Nutrient Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#14261C]">Energy & Macronutrients</h3>
              <MacroRingChart
                calories={scaled.calories}
                protein={scaled.protein}
                carbs={scaled.carbs}
                fat={scaled.totalFat}
              />
              <div className="pt-3 border-t border-[#E4E6DF] space-y-3">
                <NutrientProgressBar
                  label="Dietary Fibre"
                  value={scaled.fiber}
                  max={28}
                  unit="g"
                />
                <NutrientProgressBar
                  label="Sugar"
                  value={scaled.sugar}
                  max={36}
                  unit="g"
                  tone={scaled.sugar > 18 ? 'amber' : 'neutral'}
                />
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#14261C]">Complete Nutritional Profile</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Calories', val: `${Math.round(scaled.calories)} kcal` },
                  { label: 'Protein', val: `${scaled.protein.toFixed(1)} g` },
                  { label: 'Carbs', val: `${scaled.carbs.toFixed(1)} g` },
                  { label: 'Total Fat', val: `${scaled.totalFat.toFixed(1)} g` },
                  { label: 'Saturated Fat', val: `${scaled.saturatedFat.toFixed(1)} g` },
                  { label: 'Dietary Fibre', val: `${scaled.fiber.toFixed(1)} g` },
                  { label: 'Sugar', val: `${scaled.sugar.toFixed(1)} g` },
                  { label: 'Sodium', val: `${Math.round(scaled.sodiumMg)} mg` },
                ].map((stat) => (
                  <div key={stat.label} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                    <div className="text-[11px] text-[#4D5E53]">{stat.label}</div>
                    <div className="font-mono text-sm font-semibold text-[#14261C] tabular-nums mt-0.5">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              {result.vitaminsAndMinerals.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-semibold text-[#4D5E53]">
                    Key Vitamins & Minerals
                  </div>
                  <div className="divide-y divide-[#E4E6DF] border border-[#E4E6DF] rounded-lg">
                    {result.vitaminsAndMinerals.map((vm) => (
                      <div key={vm.name} className="px-3.5 py-2 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <span className="font-medium text-[#14261C]">{vm.name}</span>
                          <span className="text-[#4D5E53]"> · {vm.note}</span>
                        </div>
                        <span className="font-mono tabular-nums text-[#14261C] shrink-0">
                          {vm.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Health Benefits, Concerns, Frequency, Alternatives, Practical Tips */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <div className="text-xs font-medium text-[#1B6B46]">AI-Generated Health Insights</div>
              <h3 className="text-base font-semibold text-[#14261C]">Health Benefits</h3>
              <ul className="space-y-2 text-sm text-[#4D5E53] list-disc pl-4">
                {result.healthBenefits.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <h3 className="text-base font-semibold text-[#14261C] pt-2">Potential Concerns</h3>
              <ul className="space-y-2 text-sm text-[#4D5E53] list-disc pl-4">
                {result.potentialConcerns.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#14261C]">Suggested Consumption Frequency</h3>
                <p className="text-sm text-[#4D5E53] mt-1">{result.consumptionFrequency}</p>
              </div>

              <div>
                <h3 className="text-base font-semibold text-[#14261C]">Healthier Alternatives</h3>
                <div className="mt-2 space-y-2">
                  {result.healthierAlternatives.map((alt) => (
                    <div key={alt.name} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                      <div className="text-sm font-medium text-[#14261C]">{alt.name}</div>
                      <div className="text-xs text-[#4D5E53] mt-0.5">{alt.whyBetter}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-base font-semibold text-[#14261C]">Practical Dietary Suggestions</h3>
                <ul className="space-y-1.5 text-sm text-[#4D5E53] list-disc pl-4 mt-1">
                  {result.practicalSuggestions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
