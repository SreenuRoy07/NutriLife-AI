import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Copy,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import { apiFindAlternatives } from '../lib/api.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { AlternativesResult } from '../types/nutrition.ts';

const EXAMPLE_FOODS = [
  'Potato chips',
  'White rice',
  'Sugary cola drink',
  'Deep-fried samosa',
  'Sweetened fruit yogurt',
];

export function AlternativesPage() {
  const { user, profile } = useAuth();
  const { prefillQuery, clearPrefill, navigate } = useNavigation();

  const [foodItem, setFoodItem] = useState('');
  const [loading, setLoading] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AlternativesResult | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const runSearch = async (queryText: string, bypassCache = false) => {
    const clean = queryText.trim();
    if (!clean || isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStageMessage(`Finding nutrient-dense swaps for "${clean}"...`);
    setError(null);
    setCopied(false);
    const t1 = window.setTimeout(
      () => setStageMessage('Comparing equivalent servings, protein, and fibre...'),
      1100
    );

    try {
      const pref = profile?.personalizationEnabled ? profile.dietaryPreference : undefined;
      const data = await apiFindAlternatives(
        { foodItem: clean, dietaryPreference: pref },
        { bypassCache, signal: controller.signal }
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to find alternatives.');
    } finally {
      window.clearTimeout(t1);
      if (abortRef.current === controller) abortRef.current = null;
      isSubmittingRef.current = false;
      setLoading(false);
      setStageMessage('');
    }
  };

  useEffect(() => {
    if (prefillQuery && user) {
      setFoodItem(prefillQuery);
      clearPrefill();
      void runSearch(prefillQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillQuery, user]);

  if (!user) {
    return <AuthGate featureTitle="Healthy Alternatives Finder" />;
  }

  const buildSummary = () => {
    if (!result) return '';
    return [
      `Healthier Alternatives for ${result.originalFood} (${result.originalBaseline.serving}: ${Math.round(result.originalBaseline.calories)} kcal)`,
      ...result.alternatives.map(
        (a) => `- ${a.name} (${a.comparableServing}): ${Math.round(a.caloriesComparable)} kcal, ${a.proteinGrams}g protein, ${a.fiberGrams}g fibre — ${a.whyBetter}`
      ),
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
      title: `Healthier Swaps for ${result.originalFood}`,
      text: buildSummary(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
          Healthy Alternatives Finder
        </h1>
        <p className="text-sm text-[#4D5E53]">
          Discover Indian and everyday whole-food swaps compared at equivalent servings, including nutritional differences and practical trade-offs.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(foodItem);
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={foodItem}
            onChange={(e) => setFoodItem(e.target.value)}
            placeholder="Enter a food or snack (e.g. Potato chips, White rice, Sugary beverages)"
            className="flex-1 min-h-[42px] px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
            required
          />
          <button
            type="submit"
            disabled={loading || !foodItem.trim()}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Finding Swaps...' : 'Find Alternatives'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#4D5E53]">Examples:</span>
          {EXAMPLE_FOODS.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={loading}
              onClick={() => {
                setFoodItem(ex);
                void runSearch(ex);
              }}
              className="px-2.5 py-1 rounded-md bg-[#F4F3EC] hover:bg-[#E7E9DF] text-[#14261C] transition-colors disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      </form>

      {loading && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#14261C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />
            <span>{stageMessage || 'Finding healthier swaps...'}</span>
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
          {foodItem.trim() && (
            <button
              type="button"
              onClick={() => void runSearch(foodItem)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* Baseline + Context */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#4D5E53]">Original Food Baseline</div>
                <h2 className="text-xl font-bold text-[#14261C]">{result.originalFood}</h2>
                <p className="text-xs text-[#4D5E53] mt-0.5">
                  Reference Serving: {result.originalBaseline.serving} · {result.originalBaseline.notes}
                </p>
              </div>
              <div className="flex items-center gap-4 font-mono text-xs tabular-nums bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg px-4 py-2.5">
                <div>
                  <div className="text-[#4D5E53]">Calories</div>
                  <div className="font-semibold text-[#14261C]">
                    {Math.round(result.originalBaseline.calories)} kcal
                  </div>
                </div>
                <div className="h-6 w-px bg-[#E4E6DF]" />
                <div>
                  <div className="text-[#4D5E53]">Protein</div>
                  <div className="font-semibold text-[#14261C]">
                    {result.originalBaseline.protein.toFixed(1)} g
                  </div>
                </div>
                <div className="h-6 w-px bg-[#E4E6DF]" />
                <div>
                  <div className="text-[#4D5E53]">Fibre</div>
                  <div className="font-semibold text-[#14261C]">
                    {result.originalBaseline.fiber.toFixed(1)} g
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#F4F3EC] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#14261C]">
              <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
              <span>{result.contextNote}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                <span>{copied ? 'Copied Summary' : 'Copy Swaps'}</span>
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
                onClick={() => void runSearch(foodItem || result.originalFood, true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Regenerate</span>
              </button>
            </div>
          </div>

          {/* Alternatives Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {result.alternatives.map((alt) => (
              <div
                key={alt.name}
                className="bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[#14261C]">{alt.name}</h3>
                      <div className="text-xs text-[#4D5E53]">
                        Comparable Serving: {alt.comparableServing}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('comparison', `${result.originalFood} vs ${alt.name}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] shrink-0"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[#1B6B46]" />
                      <span>Compare</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3 font-mono text-xs tabular-nums">
                    <div>
                      <div className="text-[#4D5E53]">Calories</div>
                      <div className="font-semibold text-[#14261C]">
                        {Math.round(alt.caloriesComparable)} kcal
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4D5E53]">Protein</div>
                      <div className="font-semibold text-[#14261C]">
                        {alt.proteinGrams.toFixed(1)} g
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4D5E53]">Fibre</div>
                      <div className="font-semibold text-[#14261C]">
                        {alt.fiberGrams.toFixed(1)} g
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs leading-relaxed">
                    <div>
                      <span className="font-semibold text-[#14261C]">Why it may be better: </span>
                      <span className="text-[#4D5E53]">{alt.whyBetter}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#14261C]">Nutritional differences: </span>
                      <span className="text-[#4D5E53]">{alt.nutritionalDifferences}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#14261C]">Protein & fibre impact: </span>
                      <span className="text-[#4D5E53]">{alt.proteinAndFiberDifference}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#14261C]">Potential limitations: </span>
                      <span className="text-[#4D5E53]">{alt.limitations}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
