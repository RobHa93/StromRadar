import type { ReactNode } from 'react';

/** Headline figure with label and an optional comparison line. */
export function Kpi({
  label,
  value,
  unit,
  note,
  emphasis = false,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 ${emphasis ? 'bg-petrol text-white' : 'border border-line bg-surface'}`}
    >
      <p className={`text-xs font-medium ${emphasis ? 'text-white/80' : 'text-ink-muted'}`}>
        {label}
      </p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight sm:text-3xl">{value}</span>
        {unit && (
          <span className={`text-sm ${emphasis ? 'text-white/80' : 'text-ink-muted'}`}>{unit}</span>
        )}
      </p>
      {note && (
        <div className={`mt-1 text-xs ${emphasis ? 'text-white/85' : 'text-ink-muted'}`}>
          {note}
        </div>
      )}
    </div>
  );
}
