interface MacroRingProps {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  targetCalories?: number;
}

export function MacroRingChart({
  calories,
  protein,
  carbs,
  fat,
  targetCalories,
}: MacroRingProps) {
  const proteinCals = Math.max(0, protein * 4);
  const carbsCals = Math.max(0, carbs * 4);
  const fatCals = Math.max(0, fat * 9);
  const totalMacroCals = proteinCals + carbsCals + fatCals || 1;

  const r = 52;
  const circumference = 2 * Math.PI * r;
  const pLen = (proteinCals / totalMacroCals) * circumference;
  const cLen = (carbsCals / totalMacroCals) * circumference;
  const fLen = (fatCals / totalMacroCals) * circumference;

  const pPct = Math.round((proteinCals / totalMacroCals) * 100);
  const cPct = Math.round((carbsCals / totalMacroCals) * 100);
  const fPct = Math.max(0, 100 - pPct - cPct);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90" aria-label="Macronutrient calorie distribution">
          <circle cx="66" cy="66" r={r} fill="none" stroke="#E4E6DF" strokeWidth="14" />
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke="#1B6B46"
            strokeWidth="14"
            strokeDasharray={`${pLen} ${circumference}`}
            strokeDashoffset={0}
          />
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke="#5C8D73"
            strokeWidth="14"
            strokeDasharray={`${cLen} ${circumference}`}
            strokeDashoffset={-pLen}
          />
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke="#C29B53"
            strokeWidth="14"
            strokeDasharray={`${fLen} ${circumference}`}
            strokeDashoffset={-(pLen + cLen)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-xl font-semibold text-[#14261C] tabular-nums">
            {Math.round(calories)}
          </span>
          <span className="text-[11px] text-[#4D5E53]">
            {targetCalories ? `/ ${targetCalories} kcal` : 'kcal'}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5 text-sm">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[#14261C]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1B6B46]" />
            Protein
          </span>
          <span className="font-mono tabular-nums text-[#14261C]">
            {protein.toFixed(1)}g <span className="text-[#4D5E53]">({pPct}%)</span>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[#14261C]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#5C8D73]" />
            Carbohydrates
          </span>
          <span className="font-mono tabular-nums text-[#14261C]">
            {carbs.toFixed(1)}g <span className="text-[#4D5E53]">({cPct}%)</span>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[#14261C]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#C29B53]" />
            Fat
          </span>
          <span className="font-mono tabular-nums text-[#14261C]">
            {fat.toFixed(1)}g <span className="text-[#4D5E53]">({fPct}%)</span>
          </span>
        </div>
      </div>
    </div>
  );
}

interface ProgressBarProps {
  label: string;
  value: number;
  max: number;
  unit: string;
  tone?: 'green' | 'amber' | 'neutral';
}

export function NutrientProgressBar({
  label,
  value,
  max,
  unit,
  tone = 'green',
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));
  const fillClass =
    tone === 'amber'
      ? 'bg-[#B45309]'
      : tone === 'neutral'
      ? 'bg-[#5C8D73]'
      : 'bg-[#1B6B46]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-[#14261C]">{label}</span>
        <span className="font-mono tabular-nums text-[#4D5E53]">
          {Number.isInteger(value) ? value : value.toFixed(1)} / {max} {unit} ({pct}%)
        </span>
      </div>
      <div className="h-2 w-full bg-[#ECEEE8] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

interface DailyTrendItem {
  label: string;
  calories: number;
  target: number;
}

export function WeeklyCalorieChart({ items }: { items: DailyTrendItem[] }) {
  const maxVal = Math.max(2200, ...items.map((i) => Math.max(i.calories, i.target)));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
        {items.map((item) => {
          const hPct = Math.max(4, Math.round((item.calories / maxVal) * 100));
          const targetPct = Math.round((item.target / maxVal) * 100);
          return (
            <div key={item.label} className="flex flex-col items-center gap-2 h-full justify-end">
              <div className="relative w-full max-w-[34px] h-28 bg-[#F4F3EC] rounded-md flex items-end overflow-hidden">
                <div
                  className="absolute inset-x-0 border-t border-dashed border-[#14261C]/30 pointer-events-none"
                  style={{ bottom: `${targetPct}%` }}
                  title={`Target: ${item.target} kcal`}
                />
                <div
                  className="w-full bg-[#1B6B46] rounded-t-sm transition-all duration-300"
                  style={{ height: `${hPct}%` }}
                  title={`${item.label}: ${Math.round(item.calories)} kcal`}
                />
              </div>
              <span className="text-[11px] font-mono text-[#4D5E53] tabular-nums">{item.label}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-[#4D5E53] border-t border-[#E4E6DF] pt-2">
        <span>Bars show logged daily energy intake</span>
        <span>Dashed line = target</span>
      </div>
    </div>
  );
}

interface CompareBarDatum {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export function ComparisonBarChart({ items }: { items: CompareBarDatum[] }) {
  const metrics: Array<{ key: keyof Omit<CompareBarDatum, 'name'>; label: string; unit: string }> = [
    { key: 'calories', label: 'Calories', unit: 'kcal' },
    { key: 'protein', label: 'Protein', unit: 'g' },
    { key: 'carbs', label: 'Carbs', unit: 'g' },
    { key: 'fat', label: 'Fat', unit: 'g' },
    { key: 'fiber', label: 'Fibre', unit: 'g' },
  ];

  const palette = ['#1B6B46', '#5C8D73', '#C29B53', '#3D5A80'];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {items.map((item, idx) => (
          <span key={item.name} className="inline-flex items-center gap-2 font-medium text-[#14261C]">
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ backgroundColor: palette[idx % palette.length] }}
            />
            {item.name}
          </span>
        ))}
      </div>

      <div className="space-y-3">
        {metrics.map((metric) => {
          const maxForMetric = Math.max(1, ...items.map((i) => Number(i[metric.key]) || 0));
          return (
            <div key={metric.key} className="space-y-1.5">
              <div className="text-xs font-medium text-[#4D5E53]">{metric.label}</div>
              <div className="space-y-1">
                {items.map((item, idx) => {
                  const val = Number(item[metric.key]) || 0;
                  const widthPct = Math.max(2, Math.round((val / maxForMetric) * 100));
                  return (
                    <div key={`${metric.key}_${item.name}`} className="flex items-center gap-2">
                      <div className="w-28 truncate text-xs text-[#14261C]">{item.name}</div>
                      <div className="flex-1 h-2.5 bg-[#F4F3EC] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: palette[idx % palette.length],
                          }}
                        />
                      </div>
                      <div className="w-16 text-right font-mono text-xs tabular-nums text-[#14261C]">
                        {val.toFixed(metric.key === 'calories' ? 0 : 1)} {metric.unit}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
