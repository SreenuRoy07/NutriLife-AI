import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Camera,
  ClipboardList,
  Droplets,
  GitCompare,
  MessageSquareHeart,
  ScanLine,
  Search,
  Sparkles,
} from 'lucide-react';
import { MacroRingChart, NutrientProgressBar } from '../components/Charts.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useChat } from '../context/ChatContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import {
  getWellnessLog,
  listFoodAnalyses,
  listNutritionLogs,
} from '../lib/firestoreService.ts';
import type { NutritionLogEntry, SavedFoodAnalysis, WellnessLogEntry } from '../types/nutrition.ts';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const SAMPLE_OVERVIEW = {
  calories: 1420,
  protein: 64,
  carbs: 172,
  fat: 46,
  waterMl: 1750,
  steps: 6420,
  activeMinutes: 35,
  targetCalories: 2000,
  targetProtein: 90,
  targetCarbs: 240,
  targetFat: 65,
  targetWaterMl: 2500,
};

const RECOMMENDED_FOODS = [
  {
    name: '2 Steamed Idlis with Sambar',
    note: 'Fermented rice-lentil breakfast with vegetable fibre',
    query: '2 medium steamed idlis with 1 bowl vegetable sambar',
  },
  {
    name: 'Roasted Makhana (30g)',
    note: 'Light whole-seed snack with low saturated fat',
    query: '30 grams dry roasted makhana',
  },
  {
    name: '2 Boiled Eggs + 1 Slice Whole Wheat Toast',
    note: 'Complete protein paired with whole-grain fibre',
    query: '2 boiled eggs and 1 slice whole wheat bread',
  },
  {
    name: '100g Cooked Moong Dal + Brown Rice',
    note: 'Plant protein & complex carbohydrate pairing',
    query: '1 bowl moong dal with 1 cup cooked brown rice',
  },
];

const DAILY_TIPS = [
  'Pair refined grains or fruits with protein or fibre (such as dal, curd, nuts, or seeds) to smooth post-meal energy.',
  'Check both "Per Serving" and "Per 100g" on packaged snacks—many packs list small serving sizes that understate total sugar and sodium.',
  'Spread hydration steadily across the day; keep a water glass visible at your desk and with meals.',
];

export function HomePage() {
  const { user, profile, signInWithGoogle, signingIn } = useAuth();
  const { navigate } = useNavigation();
  const { openDrawer } = useChat();

  const [loading, setLoading] = useState(false);
  const [todayLogs, setTodayLogs] = useState<NutritionLogEntry[]>([]);
  const [wellness, setWellness] = useState<WellnessLogEntry | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<SavedFoodAnalysis[]>([]);

  const todayStr = getTodayDateString();

  useEffect(() => {
    if (!user) {
      setTodayLogs([]);
      setWellness(null);
      setRecentAnalyses([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([
      listNutritionLogs(user.uid, 60),
      getWellnessLog(user.uid, todayStr),
      listFoodAnalyses(user.uid, 5),
    ])
      .then(([logs, wLog, analyses]) => {
        if (cancelled) return;
        setTodayLogs(logs.filter((l) => l.date === todayStr));
        setWellness(wLog);
        setRecentAnalyses(analyses);
      })
      .catch((err) => {
        console.error('Dashboard load error:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, todayStr]);

  const isSample = !user;

  const totals = isSample
    ? SAMPLE_OVERVIEW
    : {
        calories: todayLogs.reduce((s, x) => s + x.calories, 0),
        protein: todayLogs.reduce((s, x) => s + x.protein, 0),
        carbs: todayLogs.reduce((s, x) => s + x.carbs, 0),
        fat: todayLogs.reduce((s, x) => s + x.fat, 0),
        waterMl: wellness?.waterMl ?? 0,
        steps: wellness?.steps ?? 0,
        activeMinutes: wellness?.activeMinutes ?? 0,
        targetCalories: profile?.dailyCalorieTarget ?? 2000,
        targetProtein: profile?.dailyProteinTarget ?? 90,
        targetCarbs: profile?.dailyCarbsTarget ?? 240,
        targetFat: profile?.dailyFatTarget ?? 65,
        targetWaterMl: profile?.dailyWaterTargetMl ?? 2500,
      };

  const quickFeatures = [
    {
      id: 'analyzer' as const,
      title: 'AI Food Analyzer',
      desc: 'Enter any meal & serving for macro, micro & health insights',
      icon: Search,
    },
    {
      id: 'image-scanner' as const,
      title: 'Food Image Scanner',
      desc: 'Upload a meal photo for Gemini Vision portion & calorie estimates',
      icon: Camera,
    },
    {
      id: 'label-scanner' as const,
      title: 'Label Scanner',
      desc: 'OCR packaged labels for Green, Yellow, or Red assessments',
      icon: ScanLine,
    },
    {
      id: 'meal-planner' as const,
      title: 'Meal Planner',
      desc: 'Build personalized Indian & global daily meal schedules',
      icon: CalendarDays,
    },
    {
      id: 'comparison' as const,
      title: 'Food Comparison',
      desc: 'Compare foods side-by-side at equivalent serving sizes',
      icon: GitCompare,
    },
    {
      id: 'tracker' as const,
      title: 'Daily Tracker',
      desc: 'Log breakfast, lunch, dinner, snacks & track weekly trends',
      icon: ClipboardList,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="text-xs font-medium text-[#1B6B46]">
              {user
                ? `Welcome back, ${profile?.name || user.displayName || 'Member'}`
                : 'NutriLife AI · Intelligent Nutrition & Wellness'}
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#14261C] text-balance">
              Understand every meal with clear, evidence-grounded nutrition.
            </h1>
            <p className="text-sm sm:text-base text-[#4D5E53] leading-relaxed max-w-xl">
              Analyze home-cooked Indian and global meals, scan packaged nutrition labels, compare everyday choices, and plan balanced days with NUTRI AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('analyzer')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] transition-colors"
                >
                  <span>Analyze a Food</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={openDrawer}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#E4E6DF] bg-[#FAFBF9] text-[#14261C] rounded-lg hover:bg-[#F4F3EC] transition-colors"
                >
                  <MessageSquareHeart className="w-4 h-4 text-[#1B6B46]" />
                  <span>Ask NUTRI AI</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60 transition-colors"
                >
                  <span>{signingIn ? 'Signing in...' : 'Sign in with Google to Begin'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('analyzer')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#E4E6DF] text-[#14261C] rounded-lg hover:bg-[#F4F3EC] transition-colors"
                >
                  <span>Explore Tools</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-[#F4F3EC]">
          <img
            src="/src/assets/images/hero_healthy_bowl_1797540102322.jpg"
            alt="Balanced nourish bowl with roasted vegetables, quinoa, chickpeas, and avocado"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Daily Nutrition Summary */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-[#14261C]">Daily Nutrition Summary</h2>
            <p className="text-xs text-[#4D5E53]">
              {isSample
                ? 'Sample demo overview — sign in with Google to view and track your actual daily records.'
                : loading
                ? 'Loading today’s nutrition and activity records...'
                : `Live personal summary for ${todayStr} (${todayLogs.length} logged food entries)`}
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => navigate('tracker')}
              className="text-xs font-medium text-[#1B6B46] hover:underline whitespace-nowrap"
            >
              Open Daily Tracker
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6">
            <h3 className="text-sm font-semibold text-[#14261C] mb-4">
              Calories & Macronutrients
            </h3>
            <MacroRingChart
              calories={totals.calories}
              protein={totals.protein}
              carbs={totals.carbs}
              fat={totals.fat}
              targetCalories={totals.targetCalories}
            />
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <NutrientProgressBar
                label="Protein Intake"
                value={totals.protein}
                max={totals.targetProtein}
                unit="g"
              />
              <NutrientProgressBar
                label="Carbohydrates"
                value={totals.carbs}
                max={totals.targetCarbs}
                unit="g"
                tone="neutral"
              />
              <NutrientProgressBar
                label="Fat Consumption"
                value={totals.fat}
                max={totals.targetFat}
                unit="g"
                tone="amber"
              />
              <NutrientProgressBar
                label="Water Intake"
                value={totals.waterMl}
                max={totals.targetWaterMl}
                unit="ml"
              />
            </div>

            <div className="pt-4 border-t border-[#E4E6DF] grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div className="space-y-0.5">
                <div className="text-xs text-[#4D5E53] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#1B6B46]" />
                  <span>Daily Steps</span>
                </div>
                <div className="font-mono font-semibold text-base text-[#14261C] tabular-nums">
                  {totals.steps.toLocaleString()}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-xs text-[#4D5E53]">Active Minutes</div>
                <div className="font-mono font-semibold text-base text-[#14261C] tabular-nums">
                  {totals.activeMinutes} min
                </div>
              </div>
              <div className="space-y-0.5 col-span-2 sm:col-span-1">
                <div className="text-xs text-[#4D5E53] flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-[#1B6B46]" />
                  <span>Hydration</span>
                </div>
                <div className="font-mono font-semibold text-base text-[#14261C] tabular-nums">
                  {(totals.waterMl / 1000).toFixed(2)} L
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access to Major Features */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-[#14261C]">Nutrition & Wellness Tools</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickFeatures.map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.id}
                type="button"
                onClick={() => navigate(feat.id)}
                className="text-left bg-white border border-[#E4E6DF] rounded-xl p-5 hover:border-[#1B6B46]/50 hover:bg-[#FAFBF9] transition-colors flex flex-col justify-between gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-[#1B6B46]/10 text-[#1B6B46] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-sm text-[#14261C]">{feat.title}</div>
                  <p className="text-xs text-[#4D5E53] leading-relaxed">{feat.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Analyses & Recommended Foods + Daily Tips */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#14261C]">Recent Food Analyses</h2>
            <button
              type="button"
              onClick={() => navigate('analyzer')}
              className="text-xs font-medium text-[#1B6B46] hover:underline"
            >
              New Analysis
            </button>
          </div>

          {!user ? (
            <div className="bg-[#F4F3EC] rounded-lg p-5 text-sm text-[#4D5E53] space-y-3">
              <p>Sign in with Google to save and revisit your food analyses, meal photo scans, and packaged label checks.</p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 text-xs font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335]"
              >
                Sign in with Google
              </button>
            </div>
          ) : recentAnalyses.length === 0 ? (
            <div className="bg-[#F4F3EC] rounded-lg p-5 text-sm text-[#4D5E53] space-y-3">
              <p>You haven&apos;t saved any food analyses yet. Try analyzing a meal or scanning a food label.</p>
              <button
                type="button"
                onClick={() => navigate('analyzer')}
                className="px-4 py-2 text-xs font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335]"
              >
                Analyze Your First Food
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E6DF]">
              {recentAnalyses.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#14261C] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-[#4D5E53]">
                      {item.type} · {item.servingSize || 'Standard serving'}
                      {item.isEstimate ? ' · Estimate' : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs tabular-nums">
                    <div className="font-semibold text-[#14261C]">{Math.round(item.calories)} kcal</div>
                    <div className="text-[#4D5E53]">{item.protein.toFixed(1)}g P</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#14261C]">Recommended Healthy Foods</h2>
              <Sparkles className="w-4 h-4 text-[#1B6B46]" />
            </div>
            <div className="divide-y divide-[#E4E6DF]">
              {RECOMMENDED_FOODS.map((food) => (
                <div key={food.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#14261C]">{food.name}</div>
                    <div className="text-xs text-[#4D5E53]">{food.note}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('analyzer', food.query)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] text-[#14261C] whitespace-nowrap shrink-0"
                  >
                    Analyze
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#F4F3EC] border border-[#E4E6DF] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#14261C]">Daily Nutrition Tips</h2>
            <ul className="space-y-2 text-xs text-[#4D5E53] leading-relaxed list-disc pl-4">
              {DAILY_TIPS.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
