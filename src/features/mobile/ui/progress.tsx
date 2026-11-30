/** A progress bar, with an optional name and percentage above it. */
export function AppProgress({
  value,
  label,
  showLabel = true,
}: {
  /** 0 to 100. */
  value: number;
  label: string;
  showLabel?: boolean;
}) {
  const percent = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <div className="flex flex-col gap-2">
      {showLabel && (
        <p className="flex items-baseline justify-between gap-3 text-small text-ink-900">
          <span className="min-w-0">{label}</span>
          <span className="flex-none font-semibold tabular-nums">{percent}%</span>
        </p>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-accent-tint"
      >
        <div className="h-full rounded-full bg-accent-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
