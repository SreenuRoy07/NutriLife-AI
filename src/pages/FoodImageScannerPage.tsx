import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Camera,
  Check,
  Copy,
  Info,
  Loader2,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiScanFoodImage } from '../lib/api.ts';
import { addNutritionLog, saveFoodAnalysis } from '../lib/firestoreService.ts';
import {
  fetchAssetImageAsBase64,
  formatBytesCompact,
  readImageFileAsBase64,
} from '../lib/imageUtils.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { MealImageScanResult, MealType } from '../types/nutrition.ts';

type ImageScanStage = 'optimizing' | 'uploading' | 'identifying' | 'analyzing' | null;

const STAGE_TEXT: Record<Exclude<ImageScanStage, null>, string> = {
  optimizing: 'Optimizing image size for fast upload...',
  uploading: 'Uploading compressed meal image...',
  identifying: 'Identifying visible food items...',
  analyzing: 'Estimating portions & calculating nutrition...',
};

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function FoodImageScannerPage() {
  const { user } = useAuth();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [sizeNote, setSizeNote] = useState<string | null>(null);
  const [correctionHint, setCorrectionHint] = useState('');

  const [loading, setLoading] = useState(false);
  const [scanStage, setScanStage] = useState<ImageScanStage>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MealImageScanResult | null>(null);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logging, setLogging] = useState(false);
  const [logged, setLogged] = useState(false);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timersRef = useRef<number[]>([]);
  const isSubmittingRef = useRef(false);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimers();
      abortRef.current?.abort();
    };
  }, []);

  if (!user) {
    return <AuthGate featureTitle="AI Food Image Scanner" />;
  }

  const analyzeCurrentImage = async (
    b64: string,
    mime: string,
    hint?: string,
    bypassCache = false
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    clearTimers();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setScanStage('uploading');
    setError(null);
    setSaved(false);
    setLogged(false);
    setCopied(false);

    timersRef.current.push(
      window.setTimeout(() => setScanStage((s) => (s === 'uploading' ? 'identifying' : s)), 700),
      window.setTimeout(() => setScanStage((s) => (s === 'identifying' ? 'analyzing' : s)), 2600)
    );

    try {
      const data = await apiScanFoodImage(
        {
          imageBase64: b64,
          mimeType: mime,
          correctionHint: hint,
        },
        { signal: controller.signal, bypassCache }
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze meal image.');
    } finally {
      clearTimers();
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      isSubmittingRef.current = false;
      setLoading(false);
      setScanStage(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || loading) return;
    setError(null);
    setLoading(true);
    setScanStage('optimizing');

    try {
      const loaded = await readImageFileAsBase64(file, { maxDimension: 1280, quality: 0.84 });
      setPreviewUrl(loaded.previewUrl);
      setImageBase64(loaded.base64);
      setMimeType(loaded.mimeType);
      setSizeNote(
        loaded.optimizedBytes < loaded.originalBytes
          ? `Optimized: ${formatBytesCompact(loaded.originalBytes)} -> ${formatBytesCompact(loaded.optimizedBytes)}`
          : `Upload size: ${formatBytesCompact(loaded.optimizedBytes)}`
      );
      setCorrectionHint('');
      setLoading(false);
      await analyzeCurrentImage(loaded.base64, loaded.mimeType);
    } catch (err) {
      setLoading(false);
      setScanStage(null);
      setError(err instanceof Error ? err.message : 'Invalid image file.');
    }
  };

  const handleSamplePhoto = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    setScanStage('optimizing');
    try {
      const loaded = await fetchAssetImageAsBase64(
        '/src/assets/images/scanner_meal_sample_1797540101392.jpg',
        { maxDimension: 1280, quality: 0.84 }
      );
      setPreviewUrl(loaded.previewUrl);
      setImageBase64(loaded.base64);
      setMimeType(loaded.mimeType);
      setSizeNote(`Optimized: ${formatBytesCompact(loaded.optimizedBytes)}`);
      setCorrectionHint('');
      setLoading(false);
      await analyzeCurrentImage(loaded.base64, loaded.mimeType);
    } catch (err) {
      setLoading(false);
      setScanStage(null);
      setError(err instanceof Error ? err.message : 'Failed to load sample meal photo.');
    }
  };

  const buildSummary = () => {
    if (!result) return '';
    return [
      `${result.mealTitle} (Visual Meal Estimate)`,
      `Est. Calories: ${Math.round(result.totalEstimatedCalories)} kcal | Protein: ${result.totalProtein.toFixed(1)}g | Carbs: ${result.totalCarbs.toFixed(1)}g | Fat: ${result.totalFat.toFixed(1)}g`,
      `Items: ${result.identifiedItems.map((i) => `${i.name} (${i.estimatedPortion})`).join(', ')}`,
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
    const outcome = await shareNutritionSummary({
      title: `NutriLife AI Meal Scan: ${result.mealTitle}`,
      text: buildSummary(),
    });
    if (outcome === 'copied') {
      setShareNote('Copied');
      setTimeout(() => setShareNote(null), 2000);
    } else if (outcome === 'shared') {
      setShareNote('Shared');
      setTimeout(() => setShareNote(null), 2000);
    }
  };

  const handleSave = async () => {
    if (!result || saving || saved) return;
    setSaving(true);
    try {
      await saveFoodAnalysis(user.uid, {
        type: 'image',
        title: result.mealTitle,
        servingSize: `${result.identifiedItems.length} visible item(s)`,
        summary: result.estimateDisclaimer,
        calories: Math.round(result.totalEstimatedCalories),
        protein: Number(result.totalProtein.toFixed(1)),
        carbs: Number(result.totalCarbs.toFixed(1)),
        fat: Number(result.totalFat.toFixed(1)),
        fiber: Number(result.totalFiber.toFixed(1)),
        sugar: Number(result.totalSugar.toFixed(1)),
        sodium: Math.round(result.totalSodiumMg),
        verdict: 'INFO',
        isEstimate: true,
        details: {
          itemsCount: result.identifiedItems.length,
          source: 'Gemini Vision Photo Estimate',
        },
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save scan analysis.');
    } finally {
      setSaving(false);
    }
  };

  const handleLog = async () => {
    if (!result || logging || logged) return;
    setLogging(true);
    try {
      await addNutritionLog(user.uid, {
        date: getTodayDateString(),
        mealType,
        foodName: result.mealTitle,
        servingSize: 'Photo estimate (1 plate/meal)',
        calories: Math.round(result.totalEstimatedCalories),
        protein: Number(result.totalProtein.toFixed(1)),
        carbs: Number(result.totalCarbs.toFixed(1)),
        fat: Number(result.totalFat.toFixed(1)),
        fiber: Number(result.totalFiber.toFixed(1)),
        sugar: Number(result.totalSugar.toFixed(1)),
        isEstimate: true,
      });
      setLogged(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log meal.');
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">AI Food Image Scanner</h1>
        <p className="text-sm text-[#4D5E53]">
          Upload a meal photograph (automatically compressed for faster uploads) to identify visible foods, estimate portion sizes, and calculate estimated macros.
        </p>
      </div>

      {/* Upload & Preview Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[#14261C]">Upload Meal Photo</h2>
            <p className="text-xs text-[#4D5E53]">
              Supports JPG, JPEG, PNG, and WEBP up to 8MB. Photos are resized automatically before scanning for rapid response.
            </p>
            <label className="block cursor-pointer border-2 border-dashed border-[#D3D8CE] hover:border-[#1B6B46] rounded-xl p-6 text-center bg-[#FAFBF9] transition-colors">
              <Upload className="w-6 h-6 text-[#1B6B46] mx-auto mb-2" />
              <div className="text-sm font-medium text-[#14261C]">Choose a meal image</div>
              <div className="text-xs text-[#4D5E53] mt-1">Click to browse from your device</div>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileChange(e)}
                disabled={loading}
                className="sr-only"
              />
            </label>
            {sizeNote && (
              <div className="text-[11px] font-mono text-[#1B6B46]">{sizeNote}</div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleSamplePhoto()}
            disabled={loading}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#E4E6DF] bg-[#F4F3EC] hover:bg-[#E7E9DF] text-[#14261C] transition-colors disabled:opacity-60"
          >
            <Camera className="w-4 h-4 text-[#1B6B46]" />
            <span>Try with Sample South Indian Breakfast Photo</span>
          </button>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E4E6DF] rounded-xl p-4 flex items-center justify-center min-h-[280px]">
          {previewUrl ? (
            <div className="relative w-full h-72 rounded-lg overflow-hidden bg-[#F4F3EC]">
              <img
                src={previewUrl}
                alt="Uploaded meal preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
              {loading && (
                <div className="absolute inset-0 bg-[#14261C]/60 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-3 p-4 text-center">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <div className="text-sm font-medium">
                    {scanStage ? STAGE_TEXT[scanStage] : 'Scanning meal...'}
                  </div>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center space-y-2 text-[#4D5E53] p-6">
              <Camera className="w-8 h-8 mx-auto text-[#1B6B46]/60" />
              <div className="text-sm font-medium text-[#14261C]">Meal preview appears here</div>
              <div className="text-xs">Upload a photo or load the sample meal photo to start.</div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-sm text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          {imageBase64 && (
            <button
              type="button"
              onClick={() => void analyzeCurrentImage(imageBase64, mimeType, correctionHint.trim() || undefined, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-100 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Scan</span>
            </button>
          )}
        </div>
      )}

      {result && result.noFoodDetected && (
        <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-start justify-between gap-4 text-sm text-amber-900">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">No Clear Meal Detected in Photo</div>
              <p className="text-xs text-amber-800">
                {result.visionNote || 'We could not clearly identify food items in this photo. Please upload a brighter, closer top-down photo of your meal.'}
              </p>
            </div>
          </div>
          {imageBase64 && (
            <button
              type="button"
              onClick={() => void analyzeCurrentImage(imageBase64, mimeType, correctionHint.trim() || undefined, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-scan</span>
            </button>
          )}
        </div>
      )}

      {result && !result.noFoodDetected && (
        <div className="space-y-6">
          {/* Estimate Transparency Banner */}
          <div className="bg-[#F4F3EC] border border-[#E4E6DF] rounded-xl p-4 flex items-start gap-3 text-xs text-[#14261C]">
            <Info className="w-4 h-4 text-[#1B6B46] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Image-Based Estimate (Not Exact Lab Data): </span>
              {result.estimateDisclaimer}
            </div>
          </div>

          {/* Summary & Totals */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#14261C]">{result.mealTitle}</h2>
                <p className="text-xs text-[#4D5E53] mt-0.5">
                  {result.identifiedItems.length} visible food items detected
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving || saved}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-60"
                >
                  {saved ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <BookmarkCheck className="w-3.5 h-3.5 text-[#1B6B46]" />}
                  <span>{saved ? 'Saved Analysis' : saving ? 'Saving...' : 'Save Analysis'}</span>
                </button>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  className="px-2.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleLog()}
                  disabled={logging || logged}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1B6B46] text-white hover:bg-[#145335] disabled:opacity-60"
                >
                  {logged ? <Check className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                  <span>{logged ? 'Logged Today' : logging ? 'Logging...' : 'Log Estimate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#1B6B46]" /> : <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                  <span>{shareNote || 'Share'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Est. Calories', val: `${Math.round(result.totalEstimatedCalories)} kcal` },
                { label: 'Protein', val: `${result.totalProtein.toFixed(1)} g` },
                { label: 'Carbs', val: `${result.totalCarbs.toFixed(1)} g` },
                { label: 'Fat', val: `${result.totalFat.toFixed(1)} g` },
                { label: 'Fibre', val: `${result.totalFiber.toFixed(1)} g` },
                { label: 'Sugar', val: `${result.totalSugar.toFixed(1)} g` },
                { label: 'Sodium', val: `${Math.round(result.totalSodiumMg)} mg` },
              ].map((m) => (
                <div key={m.label} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                  <div className="text-[11px] text-[#4D5E53]">{m.label}</div>
                  <div className="font-mono text-sm font-semibold text-[#14261C] tabular-nums mt-0.5">
                    {m.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Detected Items Table */}
            <div className="overflow-x-auto border border-[#E4E6DF] rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F4F3EC] text-xs text-[#4D5E53]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Detected Food</th>
                    <th className="px-4 py-2.5 font-medium">Est. Portion</th>
                    <th className="px-4 py-2.5 font-medium">Confidence</th>
                    <th className="px-4 py-2.5 font-medium text-right">Calories</th>
                    <th className="px-4 py-2.5 font-medium text-right">Protein</th>
                    <th className="px-4 py-2.5 font-medium text-right">Carbs</th>
                    <th className="px-4 py-2.5 font-medium text-right">Fat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6DF]">
                  {result.identifiedItems.map((item) => (
                    <tr key={`${item.name}_${item.estimatedPortion}`} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#14261C]">{item.name}</div>
                        {item.verifiedSource && (
                          <div className="text-[11px] text-[#4D5E53]">{item.verifiedSource}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[#4D5E53]">{item.estimatedPortion}</td>
                      <td className="px-4 py-2.5 text-xs text-[#4D5E53]">{item.confidence}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{Math.round(item.calories)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{item.protein.toFixed(1)}g</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{item.carbs.toFixed(1)}g</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{item.fat.toFixed(1)}g</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Correction Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (imageBase64 && correctionHint.trim()) {
                  void analyzeCurrentImage(imageBase64, mimeType, correctionHint.trim(), true);
                }
              }}
              className="pt-3 border-t border-[#E4E6DF] flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={correctionHint}
                onChange={(e) => setCorrectionHint(e.target.value)}
                placeholder="Misidentified an item? e.g. 'The curry is paneer butter masala, not dal, and there are 3 rotis'"
                className="flex-1 px-3.5 py-2 text-xs bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg focus:outline-none focus:border-[#1B6B46]"
              />
              <button
                type="submit"
                disabled={loading || !correctionHint.trim() || !imageBase64}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#1B6B46] text-[#1B6B46] hover:bg-[#1B6B46] hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Correct & Re-analyze</span>
              </button>
            </form>
          </div>

          {/* Alternatives & Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-3">
              <h3 className="text-base font-semibold text-[#14261C]">Healthier Tweaks</h3>
              <div className="space-y-2.5">
                {result.healthierAlternatives.map((alt) => (
                  <div key={alt.item} className="bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                    <div className="text-xs font-semibold text-[#14261C]">{alt.item}</div>
                    <div className="text-xs text-[#4D5E53] mt-0.5">{alt.suggestion}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-3">
              <h3 className="text-base font-semibold text-[#14261C]">Practical Notes</h3>
              <ul className="space-y-2 text-sm text-[#4D5E53] list-disc pl-4">
                {result.practicalNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
