import type { Category, MetadataResponse, YearInfo } from '@stromradar/shared';
import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { formatKwh } from '../../utils/format';

interface SelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  hint?: ReactNode;
}

/** Native select with a visible label; native keeps keyboard and screen reader support. */
export function Select({ label, value, onChange, children, hint }: SelectProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-muted">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full appearance-none truncate rounded-xl border border-line bg-surface py-2.5 pr-9 pl-3.5 text-sm font-medium text-ink hover:border-ink-muted focus:border-petrol focus:outline-none"
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
        />
      </div>
      {hint && <div className="mt-1.5 text-xs leading-snug text-ink-muted">{hint}</div>}
    </div>
  );
}

export function yearLabel({ year, status }: YearInfo): string {
  if (status === 'current') return `${year} (aktuell)`;
  if (status === 'future') return `${year} (Vorschau)`;
  return String(year);
}

export function categoryLabel(category: Category): string {
  return `${category.id} · ${formatKwh(category.kwhPerYear)}/Jahr`;
}

interface ControlsProps {
  metadata: MetadataResponse;
  year: number;
  category: string;
  onYearChange: (year: number) => void;
  onCategoryChange: (category: string) => void;
  /** Show the profile description and the preview note under the selects. */
  describe?: boolean;
  className?: string;
}

/** Year and consumption profile, used on every page. */
export function SelectionControls({
  metadata,
  year,
  category,
  onYearChange,
  onCategoryChange,
  describe = true,
  className = '',
}: ControlsProps) {
  const current = metadata.categories.find((c) => c.id === category);
  const future = metadata.years.find((y) => y.year === year)?.status === 'future';
  const groups = [
    { label: 'Haushalte', items: metadata.categories.filter((c) => c.group === 'household') },
    { label: 'Gewerbe', items: metadata.categories.filter((c) => c.group === 'business') },
  ];

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3 ${className}`}>
      <Select
        label="Tarifjahr"
        value={String(year)}
        onChange={(value) => onYearChange(Number(value))}
        hint={
          describe && future ? (
            <span className="text-amber-dark">Veröffentlicht, gilt ab 1. Januar {year}.</span>
          ) : undefined
        }
      >
        {metadata.years.map((y) => (
          <option key={y.year} value={y.year}>
            {yearLabel(y)}
          </option>
        ))}
      </Select>
      <Select
        label="Verbrauchsprofil"
        value={category}
        onChange={onCategoryChange}
        hint={describe && current ? current.description : undefined}
      >
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.items.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c)}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </div>
  );
}
