import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Droplets,
  Edit2,
  Info,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { NutrientProgressBar, WeeklyCalorieChart } from '../components/Charts.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import {
  addNutritionLog,
  deleteNutritionLog,
  getWellnessLog,
  listFoodAnalyses,
  listNutritionLogs,
  saveWellnessLog,
  updateNutritionLog,
} from '../lib/firestoreService.ts';
import type {
  MealType,
  NutritionLogEntry,
  SavedFoodAnalysis,
  WellnessLogEntry,
} from '../types/nutrition.ts';

function formatDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

const MEAL_SECTIONS: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

export function TrackerPage() {
  const { user, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(formatDateOffset(0));
  const [logs, setLogs] = useState<NutritionLogEntry[]>([]);
  const [savedAnalyses, setSavedAnalyses] = useState<SavedFoodAnalysis[]>([]);
  const [wellness, setWellness] = useState<WellnessLogEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>('breakfast');
  const [foodName, setFoodName] = useState('');
  const [servingSize, setServingSize] = useState('1 serving');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [sugar, setSugar] = useState('');
  const [isEstimate, setIsEstimate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [allLogs, analyses, wLog] = await Promise.all([
        listNutritionLogs(user.uid, 120),
        listFoodAnalyses(user.uid, 10),
        getWellnessLog(user.uid, selectedDate),
      ]);
      setLogs(allLogs);
      setSavedAnalyses(analyses);
      setWellness(wLog);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tracker records.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const dayLogs = useMemo(
    () => logs.filter((l) => l.date === selectedDate),
    [logs, selectedDate]
  );

  const dayTotals = useMemo(
    () =>
      dayLogs.reduce(
        (acc, l) => ({
          calories: acc.calories + l.calories,
          protein: acc.protein + l.protein,
          carbs: acc.carbs + l.carbs,
          fat: acc.fat + l.fat,
          fiber: acc.fiber + l.fiber,
          sugar: acc.sugar + l.sugar,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0 }
      ),
    [dayLogs]
  );

  const targetCal = profile?.dailyCalorieTarget ?? 2000;
  const targetProtein = profile?.dailyProteinTarget ?? 90;
  const targetCarbs = profile?.dailyCarbsTarget ?? 240;
  const targetFat = profile?.dailyFatTarget ?? 65;
  const targetWater = profile?.dailyWaterTargetMl ?? 2500;

  const weeklyChartData = useMemo(() => {
    const items = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = formatDateOffset(i);
      const dayCals = logs
        .filter((l) => l.date === dStr)
        .reduce((sum, l) => sum + l.calories, 0);
      items.push({
        label: dStr.slice(5),
        calories: dayCals,
        target: targetCal,
      });
    }
    return items;
  }, [logs, targetCal]);

  const monthlyStats = useMemo(() => {
    const cutoff = formatDateOffset(29);
    const last30 = logs.filter((l) => l.date >= cutoff);
    const uniqueDays = new Set(last30.map((l) => l.date));
    const totalCal = last30.reduce((s, l) => s + l.calories, 0);
    return {
      activeDays: uniqueDays.size,
      totalEntries: last30.length,
      avgCalories: uniqueDays.size > 0 ? Math.round(totalCal / uniqueDays.size) : 0,
    };
  }, [logs]);

  if (!user) {
    return <AuthGate featureTitle="Daily Calorie & Nutrition Tracker" />;
  }

  const resetForm = () => {
    setEditingId(null);
    setFoodName('');
    setServingSize('1 serving');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFiber('');
    setSugar('');
    setIsEstimate(true);
  };

  const handleSaveEntry = async () => {
    if (!foodName.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    const payload = {
      date: selectedDate,
      mealType,
      foodName: foodName.trim(),
      servingSize: servingSize.trim() || '1 serving',
      calories: Math.max(0, Number(calories) || 0),
      protein: Math.max(0, Number(protein) || 0),
      carbs: Math.max(0, Number(carbs) || 0),
      fat: Math.max(0, Number(fat) || 0),
      fiber: Math.max(0, Number(fiber) || 0),
      sugar: Math.max(0, Number(sugar) || 0),
      isEstimate,
    };

    try {
      if (editingId) {
        await updateNutritionLog(user.uid, editingId, payload);
      } else {
        await addNutritionLog(user.uid, payload);
      }
      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save food log.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddAnalysis = async (analysis: SavedFoodAnalysis) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await addNutritionLog(user.uid, {
        date: selectedDate,
        mealType,
        foodName: analysis.title,
        servingSize: analysis.servingSize || '1 serving',
        calories: Math.round(analysis.calories),
        protein: Number(analysis.protein.toFixed(1)),
        carbs: Number(analysis.carbs.toFixed(1)),
        fat: Number(analysis.fat.toFixed(1)),
        fiber: Number(analysis.fiber.toFixed(1)),
        sugar: Number(analysis.sugar.toFixed(1)),
        isEstimate: analysis.isEstimate,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log saved analysis.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWaterAdjust = async (deltaMl: number) => {
    if (!wellness) return;
    const nextWater = Math.max(0, Math.min(20000, wellness.waterMl + deltaMl));
    setWellness({ ...wellness, waterMl: nextWater });
    try {
      await saveWellnessLog(user.uid, selectedDate, {
        steps: wellness.steps,
        waterMl: nextWater,
        sleepHours: wellness.sleepHours,
        activeMinutes: wellness.activeMinutes,
        activities: wellness.activities,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update water intake.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
            Daily Calorie & Nutrition Tracker
          </h1>
          <p className="text-sm text-[#4D5E53]">
            Track meals, estimated energy intake, macronutrients, fibre, sugar, and daily water consumption.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="tracker-date" className="text-xs font-medium text-[#4D5E53]">
            Date:
          </label>
          <input
            id="tracker-date"
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 text-xs font-mono bg-white border border-[#E4E6DF] rounded-lg"
          />
        </div>
      </div>

      <div className="bg-[#F4F3EC] border border-[#E4E6DF] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#14261C]">
        <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
        <span>
          Logged calories and nutrients represent practical dietary estimates based on serving sizes rather than exact laboratory measurements.
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Daily Progress + Water + Weekly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#14261C]">Daily Progress ({selectedDate})</h2>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NutrientProgressBar label="Estimated Calories" value={dayTotals.calories} max={targetCal} unit="kcal" />
            <NutrientProgressBar label="Protein" value={dayTotals.protein} max={targetProtein} unit="g" />
            <NutrientProgressBar label="Carbohydrates" value={dayTotals.carbs} max={targetCarbs} unit="g" tone="neutral" />
            <NutrientProgressBar label="Fat" value={dayTotals.fat} max={targetFat} unit="g" tone="amber" />
            <NutrientProgressBar label="Dietary Fibre" value={dayTotals.fiber} max={30} unit="g" />
            <NutrientProgressBar
              label="Total Sugar"
              value={dayTotals.sugar}
              max={45}
              unit="g"
              tone={dayTotals.sugar > 36 ? 'amber' : 'neutral'}
            />
          </div>

          <div className="pt-4 border-t border-[#E4E6DF] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <Droplets className="w-4 h-4 text-[#1B6B46]" />
              <span className="font-medium text-[#14261C]">Water Intake:</span>
              <span className="font-mono tabular-nums text-[#14261C]">
                {wellness?.waterMl ?? 0} / {targetWater} ml
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleWaterAdjust(-250)}
                className="px-2.5 py-1 text-xs rounded-md border border-[#E4E6DF] hover:bg-[#F4F3EC]"
              >
                -250ml
              </button>
              <button
                type="button"
                onClick={() => void handleWaterAdjust(250)}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-[#1B6B46] text-white hover:bg-[#145335]"
              >
                +250ml Glass
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#14261C]">7-Day Energy History</h2>
            <span className="text-xs text-[#4D5E53] font-mono tabular-nums">
              30d avg: {monthlyStats.avgCalories} kcal/day
            </span>
          </div>
          <WeeklyCalorieChart items={weeklyChartData} />
          <div className="text-xs text-[#4D5E53] flex items-center justify-between pt-1">
            <span>Last 30 days logged: {monthlyStats.activeDays} days</span>
            <span>{monthlyStats.totalEntries} total meal entries</span>
          </div>
        </div>
      </div>

      {/* Add / Edit Food Entry Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSaveEntry();
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#14261C]">
            {editingId ? 'Edit Logged Food Entry' : 'Add Food Entry'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[#4D5E53] hover:text-[#14261C]"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
          <input
            type="text"
            value={foodName}
            onChange={(e) => setFoodName(e.target.value)}
            placeholder="Food name (e.g. 2 Moong Dal Chilla)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg sm:col-span-2"
            required
          />
          <input
            type="text"
            value={servingSize}
            onChange={(e) => setServingSize(e.target.value)}
            placeholder="Serving size (e.g. 2 pieces)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            required
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <input
            type="number"
            min={0}
            step="1"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder="Calories (kcal)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
            required
          />
          <input
            type="number"
            min={0}
            step="0.1"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            placeholder="Protein (g)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
          />
          <input
            type="number"
            min={0}
            step="0.1"
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
            placeholder="Carbs (g)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
          />
          <input
            type="number"
            min={0}
            step="0.1"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            placeholder="Fat (g)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
          />
          <input
            type="number"
            min={0}
            step="0.1"
            value={fiber}
            onChange={(e) => setFiber(e.target.value)}
            placeholder="Fibre (g)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
          />
          <input
            type="number"
            min={0}
            step="0.1"
            value={sugar}
            onChange={(e) => setSugar(e.target.value)}
            placeholder="Sugar (g)"
            className="px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#4D5E53]">
            <input
              type="checkbox"
              checked={isEstimate}
              onChange={(e) => setIsEstimate(e.target.checked)}
              className="rounded border-[#E4E6DF]"
            />
            <span>Mark as estimated nutritional value</span>
          </label>
          <button
            type="submit"
            disabled={submitting || !foodName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : editingId ? 'Update Entry' : 'Add to Daily Log'}</span>
          </button>
        </div>

        {savedAnalyses.length > 0 && (
          <div className="pt-3 border-t border-[#E4E6DF] space-y-2">
            <div className="text-xs font-medium text-[#4D5E53]">
              Quick-log from your saved food analyses (into {mealType}):
            </div>
            <div className="flex flex-wrap gap-2">
              {savedAnalyses.slice(0, 6).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleQuickAddAnalysis(a)}
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-[#F4F3EC] hover:bg-[#E7E9DF] text-[#14261C] disabled:opacity-50"
                >
                  + {a.title} ({Math.round(a.calories)} kcal)
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Meal Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {MEAL_SECTIONS.map((sec) => {
          const items = dayLogs.filter((l) => l.mealType === sec.id);
          const secCalories = items.reduce((s, x) => s + x.calories, 0);
          return (
            <div key={sec.id} className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4E6DF] pb-2">
                <h3 className="text-base font-semibold text-[#14261C]">{sec.label}</h3>
                <span className="font-mono text-xs text-[#4D5E53] tabular-nums">
                  {Math.round(secCalories)} kcal
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-xs text-[#4D5E53] py-2">No {sec.label.toLowerCase()} items logged for {selectedDate}.</p>
              ) : (
                <div className="divide-y divide-[#E4E6DF]">
                  {items.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#14261C] truncate">
                          {item.foodName}
                        </div>
                        <div className="text-xs text-[#4D5E53]">
                          {item.servingSize} · {Math.round(item.calories)} kcal · P {item.protein.toFixed(1)}g · C {item.carbs.toFixed(1)}g · F {item.fat.toFixed(1)}g
                          {item.isEstimate ? ' (Est.)' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setMealType(item.mealType);
                            setFoodName(item.foodName);
                            setServingSize(item.servingSize);
                            setCalories(String(item.calories));
                            setProtein(String(item.protein));
                            setCarbs(String(item.carbs));
                            setFat(String(item.fat));
                            setFiber(String(item.fiber));
                            setSugar(String(item.sugar));
                            setIsEstimate(item.isEstimate);
                          }}
                          className="p-1.5 text-[#4D5E53] hover:text-[#1B6B46]"
                          aria-label="Edit food entry"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteNutritionLog(user.uid, item.id);
                            await loadData();
                          }}
                          className="p-1.5 text-[#4D5E53] hover:text-[#B91C1C]"
                          aria-label="Delete food entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
