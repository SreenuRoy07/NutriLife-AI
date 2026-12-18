import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookOpen,
  Check,
  Clock,
  Copy,
  Loader2,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiGenerateRecipes } from '../lib/api.ts';
import { deleteRecipe, listRecipes, saveRecipe } from '../lib/firestoreService.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { GeneratedRecipe, SavedRecipe } from '../types/nutrition.ts';

const RECIPE_STYLES = [
  'Healthy Everyday',
  'Budget-Friendly',
  'Indian & South Indian',
  'Vegetarian',
  'Non-Vegetarian',
];

export function RecipesPage() {
  const { user, profile } = useAuth();
  const [ingredients, setIngredients] = useState('eggs, tomatoes, onions, rice');
  const [style, setStyle] = useState('Healthy Everyday');
  const [loading, setLoading] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<GeneratedRecipe[]>([]);
  const [savedNames, setSavedNames] = useState<Set<string>>(new Set());
  const [copiedName, setCopiedName] = useState<string | null>(null);
  const [savedLibrary, setSavedLibrary] = useState<SavedRecipe[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!user) return;
    void listRecipes(user.uid, 30)
      .then(setSavedLibrary)
      .catch((err) => console.error('Failed to load recipes:', err));
  }, [user]);

  if (!user) {
    return <AuthGate featureTitle="AI Recipe Generator" />;
  }

  const handleGenerate = async () => {
    if (!ingredients.trim() || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setStageMessage('Matching ingredients & planning 3 healthy recipes...');
    setError(null);
    setSavedNames(new Set());
    const t1 = window.setTimeout(() => setStageMessage('Calculating per-serving macro estimates...'), 1100);

    try {
      const data = await apiGenerateRecipes(
        {
          ingredients: ingredients.trim(),
          style,
          dietaryPreference: profile?.personalizationEnabled ? profile.dietaryPreference : undefined,
        },
        { signal: controller.signal }
      );
      setRecipes(data.recipes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate recipes.');
    } finally {
      window.clearTimeout(t1);
      if (abortRef.current === controller) abortRef.current = null;
      isSubmittingRef.current = false;
      setLoading(false);
      setStageMessage('');
    }
  };

  const handleSaveRecipe = async (recipe: GeneratedRecipe) => {
    if (savedNames.has(recipe.name)) return;
    try {
      await saveRecipe(user.uid, {
        name: recipe.name,
        ingredientsInput: ingredients.trim(),
        ingredients: recipe.ingredients,
        instructions: recipe.instructions,
        cookingTimeMin: recipe.cookingTimeMin,
        servingSize: recipe.servingSize,
        calories: Math.round(recipe.calories),
        protein: Number(recipe.protein.toFixed(1)),
        carbs: Number(recipe.carbs.toFixed(1)),
        fat: Number(recipe.fat.toFixed(1)),
        category: recipe.category,
      });
      setSavedNames((prev) => new Set(prev).add(recipe.name));
      const fresh = await listRecipes(user.uid, 30);
      setSavedLibrary(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save recipe.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner with Culinary Photography */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
              AI Recipe Generator
            </h1>
            <p className="text-sm text-[#4D5E53]">
              Enter ingredients already in your kitchen to generate nutritious, budget-conscious Indian and everyday recipes with macro estimates.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerate();
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label htmlFor="recipe-ingredients" className="text-xs font-medium text-[#4D5E53]">
                Available Ingredients
              </label>
              <input
                id="recipe-ingredients"
                type="text"
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="e.g. I have eggs, tomatoes, onions and rice"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
                required
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {RECIPE_STYLES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStyle(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    style === st
                      ? 'bg-[#1B6B46] text-white border-[#1B6B46]'
                      : 'bg-[#FAFBF9] text-[#14261C] border-[#E4E6DF] hover:bg-[#F4F3EC]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading || !ingredients.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
              <span>{loading ? 'Creating Recipes...' : 'Generate Recipes'}</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 min-h-[200px] bg-[#F4F3EC]">
          <img
            src="/src/assets/images/recipe_fresh_ingredients_1797540101700.jpg"
            alt="Fresh whole ingredients including farm eggs, tomatoes, red onions, basmati rice, and herbs"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {loading && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#14261C]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B6B46]" />
            <span>{stageMessage || 'Generating recipes...'}</span>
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
          {ingredients.trim() && (
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Generated Recipes */}
      {recipes.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {recipes.map((recipe) => {
            const isSaved = savedNames.has(recipe.name);
            const isCopied = copiedName === recipe.name;
            const recipeText = [
              `${recipe.name} (${recipe.cookingTimeMin} min · ${recipe.servingSize})`,
              `${Math.round(recipe.calories)} kcal | P ${recipe.protein.toFixed(1)}g | C ${recipe.carbs.toFixed(1)}g | F ${recipe.fat.toFixed(1)}g`,
              `Ingredients: ${recipe.ingredients.join(', ')}`,
              `Steps:\n${recipe.instructions.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
            ].join('\n\n');
            return (
              <div
                key={recipe.name}
                className="bg-white border border-[#E4E6DF] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-[#1B6B46] font-medium">{recipe.category}</div>
                      <h2 className="text-lg font-bold text-[#14261C] mt-0.5">{recipe.name}</h2>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(recipeText);
                          if (ok) {
                            setCopiedName(recipe.name);
                            setTimeout(() => setCopiedName((prev) => (prev === recipe.name ? null : prev)), 1800);
                          }
                        }}
                        className="p-1.5 text-xs rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                        title="Copy recipe"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void shareNutritionSummary({ title: recipe.name, text: recipeText })}
                        className="p-1.5 text-xs rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                        title="Share recipe"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveRecipe(recipe)}
                        disabled={isSaved}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-60"
                      >
                        {isSaved ? (
                          <Check className="w-3.5 h-3.5 text-[#1B6B46]" />
                        ) : (
                          <BookmarkCheck className="w-3.5 h-3.5 text-[#1B6B46]" />
                        )}
                        <span>{isSaved ? 'Saved' : 'Save'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-[#4D5E53]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {recipe.cookingTimeMin} min
                    </span>
                    <span>·</span>
                    <span>{recipe.servingSize}</span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-2.5 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[#4D5E53]">Cal</div>
                      <div className="font-semibold">{Math.round(recipe.calories)}</div>
                    </div>
                    <div>
                      <div className="text-[#4D5E53]">Pro</div>
                      <div className="font-semibold">{recipe.protein.toFixed(1)}g</div>
                    </div>
                    <div>
                      <div className="text-[#4D5E53]">Carb</div>
                      <div className="font-semibold">{recipe.carbs.toFixed(1)}g</div>
                    </div>
                    <div>
                      <div className="text-[#4D5E53]">Fat</div>
                      <div className="font-semibold">{recipe.fat.toFixed(1)}g</div>
                    </div>
                  </div>

                  <div className="text-xs text-[#4D5E53]">{recipe.nutritionHighlight}</div>

                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#14261C]">Ingredients</div>
                    <ul className="list-disc pl-4 text-[#4D5E53] space-y-0.5">
                      {recipe.ingredients.map((ing) => (
                        <li key={ing}>{ing}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-[#14261C]">Preparation</div>
                    <ol className="list-decimal pl-4 text-[#4D5E53] space-y-1">
                      {recipe.instructions.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Saved Favorite Recipes */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#14261C]">Saved Favourite Recipes</h2>
        {savedLibrary.length === 0 ? (
          <p className="text-xs text-[#4D5E53]">
            Save any generated recipe above to build your personal healthy recipe book.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedLibrary.map((r) => (
              <div key={r.id} className="border border-[#E4E6DF] rounded-xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#1B6B46] font-medium">{r.category}</div>
                    <h3 className="text-base font-bold text-[#14261C]">{r.name}</h3>
                    <div className="text-xs text-[#4D5E53] font-mono tabular-nums mt-0.5">
                      {r.cookingTimeMin} min · {Math.round(r.calories)} kcal · {r.protein}g P
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteRecipe(user.uid, r.id);
                      setSavedLibrary((prev) => prev.filter((item) => item.id !== r.id));
                    }}
                    className="p-1.5 text-[#4D5E53] hover:text-[#B91C1C]"
                    aria-label="Delete saved recipe"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-xs text-[#4D5E53]">
                  <span className="font-semibold text-[#14261C]">Ingredients: </span>
                  {r.ingredients.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
