import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  GitCompare,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { ComparisonBarChart } from '../components/Charts.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import { streamCompareFoods } from '../lib/api.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { ComparisonResult } from '../types/nutrition.ts';

const PRESET_COMPARISONS: Array<{ label: string; foods: string[] }> = [
  { label: 'Idli vs Dosa', foods: ['Idli', 'Plain Dosa'] },
  { label: 'White rice vs Brown rice', foods: ['Cooked White Rice', 'Cooked Brown Rice'] },
  { label: 'Milk vs Almond milk', foods: ['Whole Cow Milk', 'Unsweetened Almond Milk'] },
  { label: 'Boiled egg vs Fried egg', foods: ['Boiled Egg', 'Fried Egg'] },
  { label: 'Regular bread vs Whole wheat bread', foods: ['Regular White Bread', 'Whole Wheat Bread'] },
];

export function ComparisonPage() {
  const { user, profile } = useAuth();
  const { prefillQuery, clearPrefill } = useNavigation();

  const [foods, setFoods] = useState<string[]>(['Idli', 'Plain Dosa']);
  const [goal, setGoal] = useState('Balanced nutrition & weight management');
  const [loading, setLoading] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [partialTable, setPartialTable] = useState<{
    equivalentServingBasis: string;
    items: ComparisonResult['items'];
  } | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const runCompare = async (foodList: string[], goalText: string, bypassCache = false) => {
    const cleaned = foodList.map((f) => f.trim()).filter((f) => f.length >= 2);
    if (cleaned.length < 2 || isSubmittingRef.current) {
      if (cleaned.length < 2) {
        setError('Please enter at least 2 food items to compare.');
      }
      return;
    }

    isSubmittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStageMessage(`Retrieving reference data for ${cleaned.join(' vs ')}...`);
    setError(null);
    setPartialTable(null);
    setResult(null);
    setCopied(false);

    try {
      await streamCompareFoods({
        foods: cleaned,
        userGoal: goalText.trim() || undefined,
        bypassCache,
        signal: controller.signal,
        onStage: (msg) => setStageMessage(msg),
        onTable: (equivalentServingBasis, items) => {
          setPartialTable({ equivalentServingBasis, items });
        },
        onComplete: (data) => {
          setPartialTable(null);
          setResult(data);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compare foods.');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      isSubmittingRef.current = false;
      setLoading(false);
      setStageMessage('');
    }
  };

  useEffect(() => {
    if (profile?.personalizationEnabled && profile.fitnessGoal) {
      setGoal(profile.fitnessGoal.replace(/_/g, ' '));
    }
  }, [profile]);

  useEffect(() => {
    if (prefillQuery && user) {
      clearPrefill();
      const parts = prefillQuery.includes(' vs ')
        ? prefillQuery.split(' vs ').map((s) => s.trim())
        : [prefillQuery.trim(), 'Cooked Brown Rice'];
      const next = parts.slice(0, 4);
      setFoods(next);
      void runCompare(next, goal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillQuery, user]);

  if (!user) {
    return <AuthGate featureTitle="Food Comparison Engine" />;
  }

  const updateFoodAt = (index: number, value: string) => {
    setFoods((prev) => prev.map((f, i) => (i === index ? value : f)));
  };

  const addFoodSlot = () => {
    if (foods.length < 4) {
      setFoods((prev) => [...prev, '']);
    }
  };

  const removeFoodSlot = (index: number) => {
    if (foods.length > 2) {
      setFoods((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const buildSummary = () => {
    if (!result) return '';
    return [
      `Comparison (${result.equivalentServingBasis}):`,
      ...result.items.map(
        (i) => `${i.name}: ${Math.round(i.calories)} kcal | P ${i.protein.toFixed(1)}g | C ${i.carbs.toFixed(1)}g | F ${i.fat.toFixed(1)}g | Fibre ${i.fiber.toFixed(1)}g`
      ),
      `Guidance: ${result.goalRecommendation}`,
    ].join('\n');
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(buildSummary());
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    if (!result) return;
    await shareNutritionSummary({
      title: `NutriLife AI Comparison`,
      text: buildSummary(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">Food Comparison Engine</h1>
        <p className="text-sm text-[#4D5E53]">
          Compare 2 to 4 foods side-by-side at equivalent serving sizes, visualize nutrient differences, and see which fits your dietary goals.
        </p>
      </div>

      {/* Interactive Comparison Controls */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runCompare(foods, goal);
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {foods.map((food, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#4D5E53]">Food {idx + 1}</label>
                {foods.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeFoodSlot(idx)}
                    className="text-xs text-[#4D5E53] hover:text-[#B91C1C]"
                    aria-label={`Remove food ${idx + 1}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={food}
                onChange={(e) => updateFoodAt(idx, e.target.value)}
                placeholder={`Food item ${idx + 1}`}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
                required
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
          <div className="flex-1 space-y-1">
            <label htmlFor="cmp-goal" className="text-xs font-medium text-[#4D5E53]">
              Goal Context (Optional)
            </label>
            <input
              id="cmp-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Muscle building, Weight management, Blood sugar balance"
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
            />
          </div>

          <div className="flex items-center gap-2.5">
            {foods.length < 4 && (
              <button
                type="button"
                onClick={addFoodSlot}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Food</span>
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
              <span>{loading ? 'Comparing...' : 'Compare Foods'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
          <span className="text-[#4D5E53]">Quick Presets:</span>
          {PRESET_COMPARISONS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setFoods(preset.foods);
                void runCompare(preset.foods, goal);
              }}
              className="px-2.5 py-1 rounded-md bg-[#F4F3EC] hover:bg-[#E7E9DF] text-[#14261C] transition-colors disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </form>

      {loading && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#14261C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />
            <span>{stageMessage || 'Comparing foods...'}</span>
          </div>
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] text-[#4D5E53]"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void runCompare(foods, goal, true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {(result || partialTable) && (
        <div className="space-y-6">
          {/* Equivalent Serving Table */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#14261C]">Nutritional Comparison Table</h2>
                <p className="text-xs text-[#4D5E53] mt-0.5">
                  Equivalent Serving Basis: {(result ?? partialTable)!.equivalentServingBasis}
                </p>
              </div>
              {result && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                    <span>Share</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runCompare(foods, goal, true)}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#1B6B46]" />
                    <span>Regenerate</span>
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto border border-[#E4E6DF] rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F3EC] text-[#4D5E53]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Nutrient</th>
                    {(result ?? partialTable)!.items.map((item) => (
                      <th key={item.name} className="px-4 py-2.5 font-semibold text-right text-[#14261C]">
                        {item.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6DF]">
                  {[
                    { label: 'Calories (kcal)', render: (i: ComparisonResult['items'][0]) => Math.round(i.calories) },
                    { label: 'Protein (g)', render: (i: ComparisonResult['items'][0]) => i.protein.toFixed(1) },
                    { label: 'Carbohydrates (g)', render: (i: ComparisonResult['items'][0]) => i.carbs.toFixed(1) },
                    { label: 'Total Fat (g)', render: (i: ComparisonResult['items'][0]) => i.fat.toFixed(1) },
                    { label: 'Dietary Fibre (g)', render: (i: ComparisonResult['items'][0]) => i.fiber.toFixed(1) },
                    { label: 'Sugar (g)', render: (i: ComparisonResult['items'][0]) => i.sugar.toFixed(1) },
                    { label: 'Sodium (mg)', render: (i: ComparisonResult['items'][0]) => Math.round(i.sodiumMg) },
                  ].map((row) => (
                    <tr key={row.label} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-2.5 font-medium text-[#14261C]">{row.label}</td>
                      {(result ?? partialTable)!.items.map((item) => (
                        <td key={`${row.label}_${item.name}`} className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {row.render(item)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="px-4 py-2.5 font-medium text-[#14261C]">Other Key Nutrients</td>
                    {(result ?? partialTable)!.items.map((item) => (
                      <td key={`other_${item.name}`} className="px-4 py-2.5 text-right text-[#4D5E53]">
                        {item.otherKeyNutrients}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Visual Comparison Charts & Gemini Goal Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#14261C]">Visual Comparison Chart</h3>
              <ComparisonBarChart items={(result ?? partialTable)!.items} />
            </div>

            <div className="lg:col-span-6 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1B6B46]" />
                <h3 className="text-base font-semibold text-[#14261C]">Goal-Based Nutrition Guidance</h3>
              </div>
              {result ? (
                <>
                  <p className="text-sm text-[#4D5E53] leading-relaxed">{result.goalRecommendation}</p>

                  <div className="space-y-2.5 pt-2">
                    {result.goalBreakdown.map((g) => (
                      <div key={g.goal} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#14261C]">{g.goal}</span>
                          <span className="font-medium text-[#1B6B46]">{g.betterOption}</span>
                        </div>
                        <p className="text-[#4D5E53]">{g.reason}</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-[#4D5E53] py-6">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />
                  <span>Preparing personalized goal guidance based on verified data...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
