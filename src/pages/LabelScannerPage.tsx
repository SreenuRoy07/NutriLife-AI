import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  GitCompare,
  Loader2,
  RotateCcw,
  ScanLine,
  Share2,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { AuthGate } from '../components/AuthGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiScanLabel } from '../lib/api.ts';
import { saveFoodAnalysis } from '../lib/firestoreService.ts';
import { formatBytesCompact, readImageFileAsBase64 } from '../lib/imageUtils.ts';
import { copyTextToClipboard, shareNutritionSummary } from '../lib/shareUtils.ts';
import type { LabelNutrientBlock, PackagedLabelScanResult } from '../types/nutrition.ts';

function formatNutrient(val: number | null, unit: string): string {
  if (val === null || val === undefined) return 'Not on label';
  return `${Number.isInteger(val) ? val : val.toFixed(1)} ${unit}`;
}

function RatingBanner({ rating, headline }: { rating: 'GREEN' | 'YELLOW' | 'RED'; headline: string }) {
  if (rating === 'GREEN') {
    return (
      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-bold text-emerald-900">
            GREEN — Generally a Better Nutritional Choice
          </div>
          <p className="text-xs text-emerald-800 mt-0.5">{headline}</p>
        </div>
      </div>
    );
  }
  if (rating === 'YELLOW') {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-bold text-amber-900">
            YELLOW — Consume with Attention to Portion or Specific Nutrients
          </div>
          <p className="text-xs text-amber-800 mt-0.5">{headline}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
      <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
      <div>
        <div className="text-sm font-bold text-red-900">
          RED — Nutritional Characteristics Less Suitable for Frequent Use
        </div>
        <p className="text-xs text-red-800 mt-0.5">{headline}</p>
      </div>
    </div>
  );
}

const NUTRIENT_ROWS: Array<{ key: keyof LabelNutrientBlock; label: string; unit: string }> = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbohydrates', unit: 'g' },
  { key: 'totalSugar', label: 'Total Sugar', unit: 'g' },
  { key: 'addedSugar', label: 'Added Sugar', unit: 'g' },
  { key: 'totalFat', label: 'Total Fat', unit: 'g' },
  { key: 'saturatedFat', label: 'Saturated Fat', unit: 'g' },
  { key: 'transFat', label: 'Trans Fat', unit: 'g' },
  { key: 'fiber', label: 'Dietary Fibre', unit: 'g' },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg' },
];

export function LabelScannerPage() {
  const { user } = useAuth();

  const [compareMode, setCompareMode] = useState(false);

  const [previewA, setPreviewA] = useState<string | null>(null);
  const [payloadA, setPayloadA] = useState<{ base64: string; mimeType: string; sizeNote: string } | null>(null);
  const [loadingA, setLoadingA] = useState(false);
  const [stageA, setStageA] = useState<string>('');
  const [errorA, setErrorA] = useState<string | null>(null);
  const [resultA, setResultA] = useState<PackagedLabelScanResult | null>(null);
  const [savedA, setSavedA] = useState(false);

  const [previewB, setPreviewB] = useState<string | null>(null);
  const [payloadB, setPayloadB] = useState<{ base64: string; mimeType: string; sizeNote: string } | null>(null);
  const [loadingB, setLoadingB] = useState(false);
  const [stageB, setStageB] = useState<string>('');
  const [errorB, setErrorB] = useState<string | null>(null);
  const [resultB, setResultB] = useState<PackagedLabelScanResult | null>(null);

  const [copiedSlot, setCopiedSlot] = useState<'A' | 'B' | null>(null);

  const abortRef = useRef<{ A: AbortController | null; B: AbortController | null }>({ A: null, B: null });
  const isSubmittingRef = useRef<{ A: boolean; B: boolean }>({ A: false, B: false });

  useEffect(() => {
    return () => {
      abortRef.current.A?.abort();
      abortRef.current.B?.abort();
    };
  }, []);

  if (!user) {
    return <AuthGate featureTitle="Packaged Food & Label Scanner" />;
  }

  const runSlotScan = async (
    slot: 'A' | 'B',
    base64: string,
    mimeType: string,
    bypassCache = false
  ) => {
    if (isSubmittingRef.current[slot]) return;
    isSubmittingRef.current[slot] = true;

    const setLoading = slot === 'A' ? setLoadingA : setLoadingB;
    const setStage = slot === 'A' ? setStageA : setStageB;
    const setError = slot === 'A' ? setErrorA : setErrorB;
    const setResult = slot === 'A' ? setResultA : setResultB;

    abortRef.current[slot]?.abort();
    const controller = new AbortController();
    abortRef.current[slot] = controller;

    setError(null);
    setLoading(true);
    setStage('Uploading compressed label...');
    const t1 = window.setTimeout(() => setStage('Extracting nutrition facts & ingredients...'), 800);
    const t2 = window.setTimeout(() => setStage('Scoring nutritional profile...'), 2600);

    try {
      const data = await apiScanLabel(
        { imageBase64: base64, mimeType },
        { signal: controller.signal, bypassCache }
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan food label.');
    } finally {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (abortRef.current[slot] === controller) {
        abortRef.current[slot] = null;
      }
      isSubmittingRef.current[slot] = false;
      setLoading(false);
      setStage('');
    }
  };

  const handleUpload = async (slot: 'A' | 'B', e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const setPreview = slot === 'A' ? setPreviewA : setPreviewB;
    const setPayload = slot === 'A' ? setPayloadA : setPayloadB;
    const setLoading = slot === 'A' ? setLoadingA : setLoadingB;
    const setStage = slot === 'A' ? setStageA : setStageB;
    const setError = slot === 'A' ? setErrorA : setErrorB;

    setError(null);
    if (slot === 'A') setSavedA(false);
    setLoading(true);
    setStage('Optimizing label resolution...');

    try {
      // Keep 1440px max dimension for crisp nutrition label OCR while cutting multi-MB phone photos
      const loaded = await readImageFileAsBase64(file, { maxDimension: 1440, quality: 0.88 });
      const sizeNote =
        loaded.optimizedBytes < loaded.originalBytes
          ? `${formatBytesCompact(loaded.originalBytes)} -> ${formatBytesCompact(loaded.optimizedBytes)}`
          : formatBytesCompact(loaded.optimizedBytes);
      setPreview(loaded.previewUrl);
      setPayload({ base64: loaded.base64, mimeType: loaded.mimeType, sizeNote });
      await runSlotScan(slot, loaded.base64, loaded.mimeType);
    } catch (err) {
      setLoading(false);
      setStage('');
      setError(err instanceof Error ? err.message : 'Unable to read label photo.');
    }
  };

  const handleSaveA = async () => {
    if (!resultA || savedA) return;
    try {
      await saveFoodAnalysis(user.uid, {
        type: 'label',
        title: resultA.productName || 'Packaged Product Label',
        servingSize: resultA.servingSize || 'Per serving',
        summary: resultA.ratingHeadline,
        calories: resultA.perServing.calories ?? 0,
        protein: resultA.perServing.protein ?? 0,
        carbs: resultA.perServing.carbs ?? 0,
        fat: resultA.perServing.totalFat ?? 0,
        fiber: resultA.perServing.fiber ?? 0,
        sugar: resultA.perServing.totalSugar ?? 0,
        sodium: resultA.perServing.sodiumMg ?? 0,
        verdict: resultA.rating,
        isEstimate: false,
        details: {
          allergens: resultA.allergens.slice(0, 10),
          ingredientsCount: resultA.ingredients.length,
        },
      });
      setSavedA(true);
    } catch (err) {
      setErrorA(err instanceof Error ? err.message : 'Failed to save label analysis.');
    }
  };

  const handleCopyLabel = async (slot: 'A' | 'B', res: PackagedLabelScanResult) => {
    const summary = [
      `${res.productName} (${res.rating})`,
      `Serving: ${res.servingSize}`,
      `Assessment: ${res.ratingHeadline}`,
      `Calories: ${formatNutrient(res.perServing.calories, 'kcal')} | Sugar: ${formatNutrient(res.perServing.totalSugar, 'g')} | Sodium: ${formatNutrient(res.perServing.sodiumMg, 'mg')}`,
    ].join('\n');
    const ok = await copyTextToClipboard(summary);
    if (ok) {
      setCopiedSlot(slot);
      setTimeout(() => setCopiedSlot((prev) => (prev === slot ? null : prev)), 1800);
    }
  };

  const handleShareLabel = async (res: PackagedLabelScanResult) => {
    await shareNutritionSummary({
      title: `NutriLife AI Label Scan: ${res.productName}`,
      text: `${res.productName} rated ${res.rating}: ${res.ratingHeadline}`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14261C]">
            Packaged Food & Label Scanner
          </h1>
          <p className="text-sm text-[#4D5E53]">
            Upload nutrition facts & ingredient label photos (optimized automatically for fast OCR) for per-100g vs per-serving breakdown and Green/Yellow/Red assessment.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompareMode((v) => !v)}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            compareMode
              ? 'bg-[#1B6B46] text-white border-[#1B6B46]'
              : 'bg-white text-[#14261C] border-[#E4E6DF] hover:bg-[#F4F3EC]'
          }`}
        >
          <GitCompare className="w-4 h-4" />
          <span>{compareMode ? 'Single Product Mode' : 'Compare Two Products'}</span>
        </button>
      </div>

      {/* Upload Cards */}
      <div className={`grid grid-cols-1 ${compareMode ? 'lg:grid-cols-2' : ''} gap-6`}>
        {(['A', ...(compareMode ? ['B' as const] : [])] as Array<'A' | 'B'>).map((slot) => {
          const preview = slot === 'A' ? previewA : previewB;
          const payload = slot === 'A' ? payloadA : payloadB;
          const loading = slot === 'A' ? loadingA : loadingB;
          const stage = slot === 'A' ? stageA : stageB;
          const error = slot === 'A' ? errorA : errorB;
          const result = slot === 'A' ? resultA : resultB;

          return (
            <div key={slot} className="space-y-5">
              <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#14261C]">
                      {compareMode ? `Product ${slot} Label` : 'Nutrition Label Photo'}
                    </h2>
                    {payload && (
                      <div className="text-[11px] font-mono text-[#1B6B46]">
                        Optimized: {payload.sizeNote}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {result && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCopyLabel(slot, result)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                        >
                          {copiedSlot === slot ? (
                            <Check className="w-3.5 h-3.5 text-[#1B6B46]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#1B6B46]" />
                          )}
                          <span>{copiedSlot === slot ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareLabel(result)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC]"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#1B6B46]" />
                          <span>Share</span>
                        </button>
                      </>
                    )}
                    {slot === 'A' && result && (
                      <button
                        type="button"
                        onClick={() => void handleSaveA()}
                        disabled={savedA}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E6DF] hover:bg-[#F4F3EC] disabled:opacity-60"
                      >
                        {savedA ? (
                          <Check className="w-3.5 h-3.5 text-[#1B6B46]" />
                        ) : (
                          <BookmarkCheck className="w-3.5 h-3.5 text-[#1B6B46]" />
                        )}
                        <span>{savedA ? 'Saved' : 'Save Scan'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <label className="cursor-pointer border-2 border-dashed border-[#D3D8CE] hover:border-[#1B6B46] rounded-xl p-5 text-center bg-[#FAFBF9] transition-colors">
                    <Upload className="w-5 h-5 text-[#1B6B46] mx-auto mb-2" />
                    <div className="text-xs font-medium text-[#14261C]">
                      Upload label photo
                    </div>
                    <div className="text-[11px] text-[#4D5E53] mt-0.5">JPG, PNG, WEBP</div>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleUpload(slot, e)}
                      disabled={loading}
                      className="sr-only"
                    />
                  </label>

                  <div className="h-36 rounded-lg bg-[#F4F3EC] border border-[#E4E6DF] flex items-center justify-center overflow-hidden relative">
                    {preview ? (
                      <img
                        src={preview}
                        alt={`Product ${slot} nutrition label`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="text-xs text-[#4D5E53] flex flex-col items-center gap-1">
                        <ScanLine className="w-5 h-5 text-[#1B6B46]/60" />
                        <span>Label preview</span>
                      </div>
                    )}
                    {loading && (
                      <div className="absolute inset-0 bg-[#14261C]/60 flex flex-col items-center justify-center text-white text-xs gap-2 p-2 text-center">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{stage || 'Reading label...'}</span>
                        <button
                          type="button"
                          onClick={() => abortRef.current[slot]?.abort()}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-white/15 hover:bg-white/25 border border-white/25"
                        >
                          <X className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                    {payload && (
                      <button
                        type="button"
                        onClick={() => void runSlotScan(slot, payload.base64, payload.mimeType, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-red-300 font-medium hover:bg-red-100"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {result && result.isUnclearLabel && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-start justify-between gap-3 text-xs text-amber-900">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-semibold">Label Could Not Be Read Clearly</div>
                      <p className="text-amber-800">
                        {result.clarityGuidance ||
                          'Please upload a sharper, well-lit photo focused directly on the Nutrition Facts and Ingredients table.'}
                      </p>
                    </div>
                  </div>
                  {payload && (
                    <button
                      type="button"
                      onClick={() => void runSlotScan(slot, payload.base64, payload.mimeType, true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-amber-300 font-medium hover:bg-amber-100"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Re-scan</span>
                    </button>
                  )}
                </div>
              )}

              {result && !result.isUnclearLabel && (
                <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-5">
                  <div>
                    <h3 className="text-xl font-bold text-[#14261C]">{result.productName}</h3>
                    <div className="text-xs text-[#4D5E53] mt-0.5">
                      Serving Size: {result.servingSize || 'Not specified on label'}
                    </div>
                  </div>

                  <RatingBanner rating={result.rating} headline={result.ratingHeadline} />

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#14261C]">Assessment Reasoning</div>
                    <ul className="space-y-1 text-xs text-[#4D5E53] list-disc pl-4">
                      {result.ratingReasoning.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Per Serving vs Per 100g Table */}
                  <div className="overflow-x-auto border border-[#E4E6DF] rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#F4F3EC] text-[#4D5E53]">
                        <tr>
                          <th className="px-3.5 py-2 font-medium">Nutrient</th>
                          <th className="px-3.5 py-2 font-medium text-right">Per Serving</th>
                          <th className="px-3.5 py-2 font-medium text-right">Per 100g</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E6DF]">
                        {NUTRIENT_ROWS.map((row) => (
                          <tr key={row.key}>
                            <td className="px-3.5 py-2 font-medium text-[#14261C]">{row.label}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-[#14261C]">
                              {formatNutrient(result.perServing[row.key], row.unit)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-[#4D5E53]">
                              {result.per100g
                                ? formatNutrient(result.per100g[row.key], row.unit)
                                : 'Not on label'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {result.missingFieldsNote && (
                    <div className="text-xs text-[#4D5E53] bg-[#FAFBF9] border border-[#E4E6DF] rounded-lg p-3">
                      <span className="font-semibold text-[#14261C]">Label Completeness: </span>
                      {result.missingFieldsNote}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-[#14261C]">Ingredients Extracted</div>
                      <p className="text-[#4D5E53] leading-relaxed">
                        {result.ingredients.length > 0
                          ? result.ingredients.join(', ')
                          : 'Ingredients list not visible on this photo.'}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="font-semibold text-[#14261C]">Allergen Information</div>
                      <p className="text-[#4D5E53] leading-relaxed">
                        {result.allergens.length > 0
                          ? result.allergens.join(', ')
                          : 'No explicit allergen declaration detected in image.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Comparison Summary when both A & B are scanned */}
      {compareMode && resultA && resultB && (
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#14261C]">
            Side-by-Side Label Comparison (Per Serving)
          </h2>
          <div className="overflow-x-auto border border-[#E4E6DF] rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F3EC] text-[#4D5E53]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Metric</th>
                  <th className="px-4 py-2.5 font-medium text-right">{resultA.productName}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{resultB.productName}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6DF]">
                <tr>
                  <td className="px-4 py-2 font-medium text-[#14261C]">Assessment</td>
                  <td className="px-4 py-2 text-right font-semibold">{resultA.rating}</td>
                  <td className="px-4 py-2 text-right font-semibold">{resultB.rating}</td>
                </tr>
                {NUTRIENT_ROWS.map((row) => (
                  <tr key={`cmp_${row.key}`}>
                    <td className="px-4 py-2 text-[#14261C]">{row.label}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {formatNutrient(resultA.perServing[row.key], row.unit)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {formatNutrient(resultB.perServing[row.key], row.unit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
