import { useEffect, useState } from 'react';
import { AlertCircle, Check, Save, ShieldCheck } from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigation } from '../context/NavigationContext.tsx';
import type { ActivityLevel, DietaryPreference, FitnessGoal } from '../types/nutrition.ts';

export function ProfilePage() {
  const { user, profile, saveProfile } = useAuth();
  const { setHasUnsavedChanges } = useNavigation();

  const [name, setName] = useState('');
  const [age, setAge] = useState(28);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(68);
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>('balanced');
  const [allergiesText, setAllergiesText] = useState('');
  const [restrictionsText, setRestrictionsText] = useState('');
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>('balanced_diet');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [preferredCuisine, setPreferredCuisine] = useState('Indian & Global');
  const [dailyCalorieTarget, setDailyCalorieTarget] = useState(2000);
  const [dailyProteinTarget, setDailyProteinTarget] = useState(90);
  const [dailyCarbsTarget, setDailyCarbsTarget] = useState(240);
  const [dailyFatTarget, setDailyFatTarget] = useState(65);
  const [dailyWaterTargetMl, setDailyWaterTargetMl] = useState(2500);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);

  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setAge(profile.age);
      setHeightCm(profile.heightCm);
      setWeightKg(profile.weightKg);
      setDietaryPreference(profile.dietaryPreference);
      setAllergiesText(profile.allergies.join(', '));
      setRestrictionsText(profile.restrictions.join(', '));
      setFitnessGoal(profile.fitnessGoal);
      setActivityLevel(profile.activityLevel);
      setPreferredCuisine(profile.preferredCuisine);
      setDailyCalorieTarget(profile.dailyCalorieTarget);
      setDailyProteinTarget(profile.dailyProteinTarget);
      setDailyCarbsTarget(profile.dailyCarbsTarget);
      setDailyFatTarget(profile.dailyFatTarget);
      setDailyWaterTargetMl(profile.dailyWaterTargetMl);
      setPersonalizationEnabled(profile.personalizationEnabled);
      setIsDirty(false);
    }
  }, [profile]);

  useEffect(() => {
    setHasUnsavedChanges(isDirty);
    return () => setHasUnsavedChanges(false);
  }, [isDirty, setHasUnsavedChanges]);

  if (!user) {
    return <AuthGate featureTitle="Personal User Profile" />;
  }

  const markDirty = () => {
    setIsDirty(true);
    setSavedFlag(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedFlag(false);
    try {
      await saveProfile({
        name: name.trim() || 'NutriLife Member',
        email: user.email || profile?.email || '',
        age,
        heightCm,
        weightKg,
        dietaryPreference,
        allergies: allergiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        restrictions: restrictionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        fitnessGoal,
        activityLevel,
        preferredCuisine: preferredCuisine.trim(),
        dailyCalorieTarget,
        dailyProteinTarget,
        dailyCarbsTarget,
        dailyFatTarget,
        dailyWaterTargetMl,
        personalizationEnabled,
      });
      setIsDirty(false);
      setSavedFlag(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">Personal User Profile</h1>
        <p className="text-sm text-[#4D5E53]">
          Manage your nutrition preferences, dietary restrictions, and daily targets. Personalization across meal plans and AI responses is optional and under your control.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-6"
      >
        <div className="bg-[#F4F3EC] rounded-lg p-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#1B6B46] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#14261C]">
                AI Personalization ({personalizationEnabled ? 'Enabled' : 'Disabled'})
              </div>
              <p className="text-xs text-[#4D5E53] mt-0.5">
                When enabled, your dietary preference, allergies, cuisine preference, and fitness goal pre-fill the Meal Planner and inform NUTRI AI suggestions.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={personalizationEnabled}
              onChange={(e) => {
                setPersonalizationEnabled(e.target.checked);
                markDirty();
              }}
              className="rounded border-[#E4E6DF]"
            />
            <span>Use Profile</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Email (Google Account)</label>
            <input
              type="email"
              value={user.email || ''}
              disabled
              className="w-full px-3 py-2 text-sm bg-[#F4F3EC] border border-[#E4E6DF] rounded-lg text-[#4D5E53]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Age</label>
            <input
              type="number"
              min={10}
              max={120}
              value={age}
              onChange={(e) => {
                setAge(Number(e.target.value));
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Height (cm)</label>
            <input
              type="number"
              min={50}
              max={280}
              value={heightCm}
              onChange={(e) => {
                setHeightCm(Number(e.target.value));
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Weight (kg)</label>
            <input
              type="number"
              min={20}
              max={400}
              step="0.5"
              value={weightKg}
              onChange={(e) => {
                setWeightKg(Number(e.target.value));
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Dietary Preference</label>
            <select
              value={dietaryPreference}
              onChange={(e) => {
                setDietaryPreference(e.target.value as DietaryPreference);
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="vegetarian">Vegetarian</option>
              <option value="non_vegetarian">Non-Vegetarian</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="vegan">Vegan</option>
              <option value="pescatarian">Pescatarian</option>
              <option value="balanced">Balanced</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Fitness Goal</label>
            <select
              value={fitnessGoal}
              onChange={(e) => {
                setFitnessGoal(e.target.value as FitnessGoal);
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="weight_management">Weight Management</option>
              <option value="healthy_eating">General Healthy Eating</option>
              <option value="muscle_building">Muscle Building</option>
              <option value="balanced_diet">Balanced Diet</option>
              <option value="dietary_variety">Dietary Variety</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Activity Level</label>
            <select
              value={activityLevel}
              onChange={(e) => {
                setActivityLevel(e.target.value as ActivityLevel);
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="sedentary">Sedentary</option>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="active">Active</option>
              <option value="very_active">Very Active</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#4D5E53]">Preferred Cuisine</label>
            <input
              type="text"
              value={preferredCuisine}
              onChange={(e) => {
                setPreferredCuisine(e.target.value);
                markDirty();
              }}
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1 sm:col-span-2 lg:col-span-1">
            <label className="text-xs font-medium text-[#4D5E53]">Food Allergies (comma-separated)</label>
            <input
              type="text"
              value={allergiesText}
              onChange={(e) => {
                setAllergiesText(e.target.value);
                markDirty();
              }}
              placeholder="e.g. Peanuts, Tree nuts"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-medium text-[#4D5E53]">Food Restrictions (comma-separated)</label>
            <input
              type="text"
              value={restrictionsText}
              onChange={(e) => {
                setRestrictionsText(e.target.value);
                markDirty();
              }}
              placeholder="e.g. Low added sugar, Gluten-free"
              className="w-full px-3 py-2 text-sm bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#E4E6DF] space-y-3">
          <h2 className="text-sm font-semibold text-[#14261C]">Daily Nutrition & Hydration Targets</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-[#4D5E53]">Calories (kcal)</label>
              <input
                type="number"
                min={800}
                max={8000}
                value={dailyCalorieTarget}
                onChange={(e) => {
                  setDailyCalorieTarget(Number(e.target.value));
                  markDirty();
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#4D5E53]">Protein (g)</label>
              <input
                type="number"
                min={10}
                max={500}
                value={dailyProteinTarget}
                onChange={(e) => {
                  setDailyProteinTarget(Number(e.target.value));
                  markDirty();
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#4D5E53]">Carbs (g)</label>
              <input
                type="number"
                min={10}
                max={1000}
                value={dailyCarbsTarget}
                onChange={(e) => {
                  setDailyCarbsTarget(Number(e.target.value));
                  markDirty();
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#4D5E53]">Fat (g)</label>
              <input
                type="number"
                min={10}
                max={400}
                value={dailyFatTarget}
                onChange={(e) => {
                  setDailyFatTarget(Number(e.target.value));
                  markDirty();
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
            <div className="space-y-1 col-span-2 sm:col-span-1">
              <label className="text-[11px] text-[#4D5E53]">Water (ml)</label>
              <input
                type="number"
                min={500}
                max={10000}
                step={100}
                value={dailyWaterTargetMl}
                onChange={(e) => {
                  setDailyWaterTargetMl(Number(e.target.value));
                  markDirty();
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#E4E6DF]">
          {savedFlag ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B6B46]">
              <Check className="w-4 h-4" />
              Profile preferences saved securely
            </span>
          ) : (
            <span className="text-xs text-[#4D5E53]">
              {isDirty ? 'Unsaved changes' : 'All changes saved'}
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
