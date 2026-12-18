import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CalendarDays,
  Check,
  Copy,
  Edit3,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import { apiGenerateMealPlan } from '../lib/api.ts';
import { deleteMealPlan, listMealPlans, saveMealPlan } from '../lib/firestoreService.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { MealPlanItem, MealPlanResult, SavedMealPlan } from '../types/nutrition.ts';

export function MealPlannerPage() {
  const { user, profile } = useAuth();
  const { setHasUnsavedChanges } = useNavigation();

  const [age, setAge] = useState(28);
  const [dietaryPreference, setDietaryPreference] = useState('vegetarian');
  const [allergiesText, setAllergiesText] = useState('');
  const [restrictionsText, setRestrictionsText] = useState('');
  const [activityLevel, setActivityLevel] = useState('moderate');
  const [goal, setGoal] = useState('balanced_diet');
  const [preferredCuisine, setPreferredCuisine] = useState('Indian & South Indian');
  const [budget, setBudget] = useState('Moderate daily budget');
  const [cookingTimeMin, setCookingTimeMin] = useState(30);

  const [loading, setLoading] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [regeneratingSlot, setRegeneratingSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [plan, setPlan] = useState<MealPlanResult | null>(null);
  const [multipliers, setMultipliers] = useState<Record<string, number>>({});
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [editFoodName, setEditFoodName] = useState('');
  const [editPortion, setEditPortion] = useState('');

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copiedPlan, setCopiedPlan] = useState(false);
  const [savedPlans, setSavedPlans] = useState<SavedMealPlan[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const isGeneratingRef = useRef(false);
  const isRegeneratingRef = useRef(false);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (profile && profile.personalizationEnabled) {
      setAge(profile.age);
      setDietaryPreference(profile.dietaryPreference);
      setAllergiesText(profile.allergies.join(', '));
      setRestrictionsText(profile.restrictions.join(', '));
      setActivityLevel(profile.activityLevel);
      setGoal(profile.fitnessGoal);
      if (profile.preferredCuisine) setPreferredCuisine(profile.preferredCuisine);
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    void listMealPlans(user.uid, 15)
      .then(setSavedPlans)
      .catch((err) => console.error('Failed to load saved meal plans:', err));
  }, [user]);

  useEffect(() => {
    setHasUnsavedChanges(Boolean(plan && !saved));
    return () => setHasUnsavedChanges(false);
  }, [plan, saved, setHasUnsavedChanges]);

  if (!user) {
    return <AuthGate featureTitle="Personalized AI Meal Planner" />;
  }

  const parseCsv = (str: string) =>
    str
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleGenerate = async () => {
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStageMessage('Designing 5-meal schedule for your preferences...');
    setError(null);
    setSaved(false);
    setCopiedPlan(false);
    const t1 = window.setTimeout(
      () => setStageMessage('Balancing calories, protein, and preparation steps...'),
      1200
    );

    try {
      const data = await apiGenerateMealPlan(
        {
          age,
          dietaryPreference,
          allergies: parseCsv(allergiesText),
          restrictions: parseCsv(restrictionsText),
          activityLevel,
          goal,
          preferredCuisine,
          budget,
          cookingTimeMin,
        },
        { signal: controller.signal }
      );
      setPlan(data);
      setMultipliers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate meal plan.');
    } finally {
      window.clearTimeout(t1);
      if (abortRef.current === controller) abortRef.current = null;
      isGeneratingRef.current = false;
      setLoading(false);
      setStageMessage('');
    }
  };

  const handleRegenerateSlot = async (meal: MealPlanItem) => {
    if (!plan || isRegeneratingRef.current) return;
    isRegeneratingRef.current = true;
    setRegeneratingSlot(meal.slot);
    setError(null);
    setSaved(false);
    try {
      const updated = await apiGenerateMealPlan({
        age,
        dietaryPreference,
        allergies: parseCsv(allergiesText),
        restrictions: parseCsv(restrictionsText),
        activityLevel,
        goal,
        preferredCuisine,
        budget,
        cookingTimeMin,
        regenerateSlot: meal.slot,
        currentMealName: meal.foodName,
      });
      const replacement = updated.meals.find((m) => m.slot === meal.slot) || updated.meals[0];
      if (replacement) {
        setPlan((prev) => {
          if (!prev) return prev;
          const nextMeals = prev.meals.map((m) => (m.slot === meal.slot ? replacement : m));
          return {
            ...prev,
            meals: nextMeals,
            totalCalories: Math.round(nextMeals.reduce((s, m) => s + m.calories, 0)),
            totalProtein: Number(nextMeals.reduce((s, m) => s + m.protein, 0).toFixed(1)),
            totalCarbs: Number(nextMeals.reduce((s, m) => s + m.carbs, 0).toFixed(1)),
            totalFat: Number(nextMeals.reduce((s, m) => s + m.fat, 0).toFixed(1)),
          };
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate meal.');
    } finally {
      isRegeneratingRef.current = false;
      setRegeneratingSlot(null);
    }
  };

  const startEditMeal = (meal: MealPlanItem) => {
    setEditingSlot(meal.slot);
    setEditFoodName(meal.foodName);
    setEditPortion(meal.portionSize);
  };

  const applyMealEdit = (slot: string) => {
    if (!editFoodName.trim()) return;
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            meals: prev.meals.map((m) =>
              m.slot === slot
                ? { ...m, foodName: editFoodName.trim(), portionSize: editPortion.trim() || m.portionSize }
                : m
            ),
          }
        : prev
    );
    setEditingSlot(null);
    setSaved(false);
  };

  const computedTotals = plan
    ? plan.meals.reduce(
        (acc, meal) => {
          const mult = multipliers[meal.slot] ?? 1;
          return {
            calories: acc.calories + meal.calories * mult,
            protein: acc.protein + meal.protein * mult,
            carbs: acc.carbs + meal.carbs * mult,
            fat: acc.fat + meal.fat * mult,
          };
        },
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      )
    : null;

  const handleSavePlan = async () => {
    if (!plan || !computedTotals || saving || saved) return;
    setSaving(true);
    try {
      const scaledMeals = plan.meals.map((m) => {
        const mult = multipliers[m.slot] ?? 1;
        return {
          ...m,
          portionSize: mult === 1 ? m.portionSize : `${mult}x (${m.portionSize})`,
          calories: Math.round(m.calories * mult),
          protein: Number((m.protein * mult).toFixed(1)),
          carbs: Number((m.carbs * mult).toFixed(1)),
          fat: Number((m.fat * mult).toFixed(1)),
        };
      });
      await saveMealPlan(user.uid, {
        title: plan.title,
        goal,
        dietaryPreference,
        cuisine: preferredCuisine,
        totalCalories: Math.round(computedTotals.calories),
        meals: scaledMeals,
      });
      setSaved(true);
      const fresh = await listMealPlans(user.uid, 15);
      setSavedPlans(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save meal plan.');
    } finally {
      setSaving(false);
    }
  };

  const loadSavedPlan = (sp: SavedMealPlan) => {
    setPlan({
      title: sp.title,
      totalCalories: sp.totalCalories,
      totalProtein: sp.meals.reduce((s, m) => s + m.protein, 0),
      totalCarbs: sp.meals.reduce((s, m) => s + m.carbs, 0),
      totalFat: sp.meals.reduce((s, m) => s + m.fat, 0),
      nutritionNote: `Loaded saved ${sp.cuisine} meal plan (${sp.dietaryPreference}).`,
      meals: sp.meals,
    });
    setMultipliers({});
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
          Personalized AI Meal Planner
        </h1>
        <p className="text-sm text-[#4D5E53]">
          Generate balanced 5-meal plans including Indian and South Indian options, regenerate any meal slot, adjust portions, and save plans.
        </p>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleGenerate();
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Age</label>
            <input
              type="number"
              min={12}
              max={100}
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Dietary Preference</label>
            <select
              value={dietaryPreference}
              onChange={(e) => setDietaryPreference(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="vegetarian">Vegetarian</option>
              <option value="non_vegetarian">Non-Vegetarian</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="vegan">Vegan</option>
              <option value="pescatarian">Pescatarian</option>
              <option value="balanced">Balanced (Flexible)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Nutrition Goal</label>
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="weight_management">Weight Management</option>
              <option value="healthy_eating">General Healthy Eating</option>
              <option value="muscle_building">Muscle-Building Nutrition</option>
              <option value="balanced_diet">Balanced Diet</option>
              <option value="dietary_variety">Improved Dietary Variety</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Activity Level</label>
            <select
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="sedentary">Sedentary</option>
              <option value="light">Light Activity</option>
              <option value="moderate">Moderate Activity</option>
              <option value="active">Active</option>
              <option value="very_active">Very Active</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Preferred Cuisine</label>
            <input
              type="text"
              value={preferredCuisine}
              onChange={(e) => setPreferredCuisine(e.target.value)}
              placeholder="e.g. South Indian, North Indian, Mediterranean"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Food Allergies</label>
            <input
              type="text"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
              placeholder="e.g. Peanuts, Dairy, Shellfish"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Food Restrictions</label>
            <input
              type="text"
              value={restrictionsText}
              onChange={(e) => setRestrictionsText(e.target.value)}
              placeholder="e.g. Low sodium, No onion/garlic"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#4D5E53]">Budget</label>
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              >
                <option value="Budget-friendly">Budget-friendly</option>
                <option value="Moderate">Moderate</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#4D5E53]">Cook Time (min)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={cookingTimeMin}
                onChange={(e) => setCookingTimeMin(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E6DF]">
          <span className="text-xs text-[#4D5E53]">
            General meal planning guidance only — not intended as treatment for medical conditions.
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarDays className="w-4 h-4" />}
            <span>{loading ? 'Generating Plan...' : 'Generate Personalized Plan'}</span>
          </button>
        </div>
      </form>

      {loading && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#14261C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />
            <span>{stageMessage || 'Generating your personalized meal plan...'}</span>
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
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Active Plan */}
      {plan && computedTotals && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#14261C]">{plan.title}</h2>
                <div className="font-mono text-xs text-[#4D5E53] tabular-nums mt-1">
                  Daily Total: {Math.round(computedTotals.calories)} kcal · Protein {computedTotals.protein.toFixed(1)}g · Carbs {computedTotals.carbs.toFixed(1)}g · Fat {computedTotals.fat.toFixed(1)}g
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const text = [
                      plan.title,
                      ...plan.meals.map((m) => `${m.slotLabel}: ${m.foodName} (${m.portionSize}) — ${Math.round(m.calories)} kcal`),
                    ].join('\n');
                    const ok = await copyTextToClipboard(text);
                    if (ok) {
                      setCopiedPlan(true);
                      setTimeout(() => setCopiedPlan(false), 1800);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                >
                  {copiedPlan ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                  <span>{copiedPlan ? 'Copied' : 'Copy Plan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const text = plan.meals
                      .map((m) => `${m.slotLabel}: ${m.foodName} (${Math.round(m.calories)} kcal)`)
                      .join('\n');
                    void shareNutritionSummary({ title: plan.title, text });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSavePlan()}
                  disabled={saving || saved}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1B6B46] text-white hover:bg-[#145335] disabled:opacity-60 whitespace-nowrap"
                >
                  {saved ? <Check className="w-4 h-4" /> : <BookmarkCheck className="w-4 h-4" />}
                  <span>{saved ? 'Plan Saved' : saving ? 'Saving...' : 'Save Meal Plan'}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#F4F3EC] rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#14261C]">
              <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
              <span>{plan.nutritionNote}</span>
            </div>
          </div>

          <div className="space-y-4">
            {plan.meals.map((meal) => {
              const mult = multipliers[meal.slot] ?? 1;
              const isRegen = regeneratingSlot === meal.slot;
              return (
                <div
                  key={meal.slot}
                  className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#1B6B46]">{meal.slotLabel}</div>
                      {editingSlot === meal.slot ? (
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          <input
                            type="text"
                            value={editFoodName}
                            onChange={(e) => setEditFoodName(e.target.value)}
                            className="px-2.5 py-1 text-sm border border-[#1B6B46] rounded-md"
                            placeholder="Replacement food"
                          />
                          <input
                            type="text"
                            value={editPortion}
                            onChange={(e) => setEditPortion(e.target.value)}
                            className="px-2.5 py-1 text-xs border border-[#E4E6DF] rounded-md"
                            placeholder="Portion size"
                          />
                          <button
                            type="button"
                            onClick={() => applyMealEdit(meal.slot)}
                            className="px-3 py-1 text-xs font-medium bg-[#1B6B46] text-white rounded-md"
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSlot(null)}
                            className="px-2.5 py-1 text-xs text-[#4D5E53]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-lg font-bold text-[#14261C] mt-0.5">{meal.foodName}</h3>
                      )}
                      <div className="text-xs text-[#4D5E53]">
                        Portion: {mult === 1 ? meal.portionSize : `${mult}x (${meal.portionSize})`}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Serving size adjuster */}
                      <div className="flex items-center gap-1 bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-1 text-[11px] font-mono">
                        {[0.5, 1, 1.5, 2].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setMultipliers((prev) => ({ ...prev, [meal.slot]: m }));
                              setSaved(false);
                            }}
                            className={`px-2 py-0.5 rounded ${
                              mult === m ? 'bg-[#1B6B46] text-white' : 'text-[#4D5E53]'
                            }`}
                          >
                            {m}x
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => startEditMeal(meal)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#1B6B46]" />
                        <span>Replace</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleRegenerateSlot(meal)}
                        disabled={Boolean(regeneratingSlot)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-[#1B6B46] ${isRegen ? 'animate-spin' : ''}`} />
                        <span>{isRegen ? 'Swapping...' : 'Regenerate'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-2.5 font-mono text-xs tabular-nums">
                    <div>
                      <span className="text-[#4D5E53]">Calories: </span>
                      <span className="font-semibold">{Math.round(meal.calories * mult)}</span>
                    </div>
                    <div>
                      <span className="text-[#4D5E53]">Protein: </span>
                      <span className="font-semibold">{(meal.protein * mult).toFixed(1)}g</span>
                    </div>
                    <div>
                      <span className="text-[#4D5E53]">Carbs: </span>
                      <span className="font-semibold">{(meal.carbs * mult).toFixed(1)}g</span>
                    </div>
                    <div>
                      <span className="text-[#4D5E53]">Fat: </span>
                      <span className="font-semibold">{(meal.fat * mult).toFixed(1)}g</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="font-semibold text-[#14261C]">Ingredients: </span>
                      <span className="text-[#4D5E53]">{meal.ingredients.join(', ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#14261C]">Preparation: </span>
                      <span className="text-[#4D5E53]">{meal.preparationInstructions}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved Meal Plans History */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#14261C]">Saved Meal Plans</h2>
        {savedPlans.length === 0 ? (
          <p className="text-xs text-[#4D5E53]">
            No saved meal plans yet. Generate and save a plan above to revisit it later.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E6DF]">
            {savedPlans.map((sp) => (
              <div key={sp.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#14261C]">{sp.title}</div>
                  <div className="text-xs text-[#4D5E53]">
                    {sp.cuisine} · {sp.dietaryPreference} · {Math.round(sp.totalCalories)} kcal
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadSavedPlan(sp)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                  >
                    View Plan
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteMealPlan(user.uid, sp.id);
                      setSavedPlans((prev) => prev.filter((p) => p.id !== sp.id));
                    }}
                    className="p-1.5 text-[#4D5E53] hover:text-[#B91C1C]"
                    aria-label="Delete saved plan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
