import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  Droplets,
  Footprints,
  Info,
  Moon,
  Plus,
  Trash2,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { NutrientProgressBar } from '../components/Charts.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { getWellnessLog, listWellnessLogs, saveWellnessLog } from '../lib/firestoreService.ts';
import type { ActivityEntry, WellnessLogEntry } from '../types/nutrition.ts';

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function WellnessPage() {
  const { user, profile } = useAuth();
  const [selectedDate, setSelectedDate] = useState(getTodayDateString());
  const [steps, setSteps] = useState(0);
  const [waterMl, setWaterMl] = useState(0);
  const [sleepHours, setSleepHours] = useState(7);
  const [activeMinutes, setActiveMinutes] = useState(0);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [history, setHistory] = useState<WellnessLogEntry[]>([]);

  const [newActName, setNewActName] = useState('');
  const [newActDuration, setNewActDuration] = useState('30');
  const [newActIntensity, setNewActIntensity] = useState<'light' | 'moderate' | 'vigorous'>('moderate');

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWellness = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [todayLog, recentLogs] = await Promise.all([
        getWellnessLog(user.uid, selectedDate),
        listWellnessLogs(user.uid, 14),
      ]);
      setSteps(todayLog.steps);
      setWaterMl(todayLog.waterMl);
      setSleepHours(todayLog.sleepHours);
      setActiveMinutes(todayLog.activeMinutes);
      setActivities(todayLog.activities || []);
      setHistory(recentLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wellness logs.');
    }
  }, [user, selectedDate]);

  useEffect(() => {
    void loadWellness();
  }, [loadWellness]);

  if (!user) {
    return <AuthGate featureTitle="Fitness & Wellness Dashboard" />;
  }

  const targetWater = profile?.dailyWaterTargetMl ?? 2500;
  const targetSteps = 8000;
  const targetSleep = 8;

  const persistLog = async (nextActivities = activities) => {
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      await saveWellnessLog(user.uid, selectedDate, {
        steps: Math.max(0, Math.round(steps)),
        waterMl: Math.max(0, Math.round(waterMl)),
        sleepHours: Math.max(0, Math.min(24, sleepHours)),
        activeMinutes: Math.max(0, Math.round(activeMinutes)),
        activities: nextActivities,
      });
      setSavedNotice(true);
      await loadWellness();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save wellness entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddActivity = async () => {
    if (!newActName.trim()) return;
    const duration = Math.max(1, Number(newActDuration) || 20);
    const entry: ActivityEntry = {
      id: `act_${Date.now()}`,
      name: newActName.trim().slice(0, 80),
      durationMin: duration,
      intensity: newActIntensity,
      notes: '',
    };
    const nextList = [entry, ...activities].slice(0, 20);
    const nextActiveMin = activeMinutes + duration;
    setActivities(nextList);
    setActiveMinutes(nextActiveMin);
    setNewActName('');
    await saveWellnessLog(user.uid, selectedDate, {
      steps,
      waterMl,
      sleepHours,
      activeMinutes: nextActiveMin,
      activities: nextList,
    });
    await loadWellness();
  };

  const insightLines: string[] = [];
  if (waterMl < targetWater * 0.6) {
    insightLines.push('Hydration is below 60% of your daily target — spacing water glasses across meals helps steadily.');
  } else {
    insightLines.push('Hydration is tracking well toward your daily target.');
  }
  if (steps >= targetSteps) {
    insightLines.push('You reached your 8,000-step movement goal for this day.');
  } else {
    insightLines.push(`Add about ${(targetSteps - steps).toLocaleString()} more steps (roughly a 15-20 minute walk) to hit 8,000 steps.`);
  }
  if (sleepHours > 0 && sleepHours < 7) {
    insightLines.push('Logged sleep is under 7 hours; consistent bedtime routines support recovery and appetite regulation.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
            Fitness & Wellness Dashboard
          </h1>
          <p className="text-sm text-[#4D5E53]">
            Manually log daily steps, hydration, sleep hours, and exercise sessions alongside your nutrition records.
          </p>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-3 py-2 text-xs font-mono bg-white border border-[#E4E6DF] rounded-lg"
        />
      </div>

      {/* Explicit Manual Tracking Notice */}
      <div className="bg-[#F4F3EC] border border-[#E4E6DF] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#14261C]">
        <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
        <span>
          Manual Entry Mode: External wearable/smartwatch sensors are not connected, so steps, sleep, and workouts are recorded manually and saved directly to your private account. Wellness insights are informational only and not a medical diagnosis.
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Goals + Lifestyle Photo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#14261C]">Daily Wellness Metrics ({selectedDate})</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4D5E53] flex items-center gap-1.5">
                <Footprints className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Daily Steps</span>
              </label>
              <input
                type="number"
                min={0}
                max={200000}
                value={steps}
                onChange={(e) => setSteps(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4D5E53] flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Water Intake (ml)</span>
              </label>
              <input
                type="number"
                min={0}
                max={20000}
                step={50}
                value={waterMl}
                onChange={(e) => setWaterMl(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4D5E53] flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Sleep Duration (hours)</span>
              </label>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={sleepHours}
                onChange={(e) => setSleepHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#4D5E53] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#1B6B46]" />
                <span>Active Minutes</span>
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                value={activeMinutes}
                onChange={(e) => setActiveMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <NutrientProgressBar label="Steps Goal" value={steps} max={targetSteps} unit="steps" />
            <NutrientProgressBar label="Hydration Goal" value={waterMl} max={targetWater} unit="ml" tone="neutral" />
            <NutrientProgressBar label="Sleep Goal" value={sleepHours} max={targetSleep} unit="hrs" />
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1 text-xs text-[#1B6B46] font-medium">
                <Check className="w-3.5 h-3.5" />
                Saved wellness metrics
              </span>
            ) : (
              <span className="text-xs text-[#4D5E53]">Click save after updating numbers</span>
            )}
            <button
              type="button"
              onClick={() => void persistLog()}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Wellness Metrics'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden h-48">
            <img
              src="/src/assets/images/fitness_wellness_morning_1797540101932.jpg"
              alt="Lemon mint water carafe and fresh berries in morning daylight"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-2.5 flex-1">
            <h3 className="text-sm font-semibold text-[#14261C]">Daily Wellness Insights</h3>
            <ul className="space-y-2 text-xs text-[#4D5E53] list-disc pl-4 leading-relaxed">
              {insightLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Exercise Log & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#14261C]">Exercise & Activity Log</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newActName}
              onChange={(e) => setNewActName(e.target.value)}
              placeholder="Activity (e.g. Brisk Walk, Yoga, Cycling)"
              className="flex-1 min-w-[160px] px-3 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
            <input
              type="number"
              min={1}
              max={600}
              value={newActDuration}
              onChange={(e) => setNewActDuration(e.target.value)}
              placeholder="Min"
              className="w-20 px-2.5 py-2 text-xs font-mono bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            />
            <select
              value={newActIntensity}
              onChange={(e) => setNewActIntensity(e.target.value as 'light' | 'moderate' | 'vigorous')}
              className="px-2.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
            >
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="vigorous">Vigorous</option>
            </select>
            <button
              type="button"
              onClick={() => void handleAddActivity()}
              disabled={!newActName.trim()}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-[#1B6B46] text-white rounded-lg hover:bg-[#145335] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log</span>
            </button>
          </div>

          {activities.length === 0 ? (
            <p className="text-xs text-[#4D5E53]">No workouts logged for {selectedDate}.</p>
          ) : (
            <div className="divide-y divide-[#E4E6DF]">
              {activities.map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#14261C]">{act.name}</span>
                    <span className="text-[#4D5E53]"> · {act.durationMin} min · {act.intensity}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = activities.filter((a) => a.id !== act.id);
                      setActivities(next);
                      await persistLog(next);
                    }}
                    className="p-1 text-[#4D5E53] hover:text-[#B91C1C]"
                    aria-label="Remove activity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#14261C]">Recent Wellness History</h2>
          {history.length === 0 ? (
            <p className="text-xs text-[#4D5E53]">Save metrics to start building your wellness history.</p>
          ) : (
            <div className="overflow-x-auto border border-[#E4E6DF] rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F3EC] text-[#4D5E53]">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">Date</th>
                    <th className="px-3.5 py-2 font-medium text-right">Steps</th>
                    <th className="px-3.5 py-2 font-medium text-right">Water</th>
                    <th className="px-3.5 py-2 font-medium text-right">Sleep</th>
                    <th className="px-3.5 py-2 font-medium text-right">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6DF]">
                  {history.map((row) => (
                    <tr key={row.date} className="hover:bg-[#FAFBF9]">
                      <td className="px-3.5 py-2 font-mono">{row.date}</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">{row.steps.toLocaleString()}</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">{row.waterMl} ml</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">{row.sleepHours} h</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">{row.activeMinutes} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
