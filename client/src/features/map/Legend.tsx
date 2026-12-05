import type { ColorScale } from '@stromradar/shared';
import { formatRp } from '../../utils/format';
import { legendItems, NO_DATA_COLOR } from './scale';

/** Classes and their price limits; the median and missing data are named explicitly. */
export function Legend({ scale, className = '' }: { scale: ColorScale; className?: string }) {
  const items = legendItems(scale);
  return (
    <figure className={className}>
      <figcaption className="mb-2 flex items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span className="font-medium text-ink">Rp./kWh, exkl. MwSt.</span>
        {scale.median !== null && <span>Schweizer Median {formatRp(scale.median)}</span>}
      </figcaption>
      <div aria-hidden className="flex h-2.5 overflow-hidden rounded-full">
        {items.map((item) => (
          <span key={item.color} className="flex-1" style={{ background: item.color }} />
        ))}
      </div>
      <ul className="mt-2.5 grid gap-1 text-xs">
        {items.map((item) => (
          <li key={item.color} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-3 shrink-0 rounded-sm"
              style={{ background: item.color }}
            />
            <span className="w-28 shrink-0 font-medium">{item.range}</span>
            {item.relation && <span className="truncate text-ink-muted">{item.relation}</span>}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-3 shrink-0 rounded-sm"
            style={{ background: NO_DATA_COLOR }}
          />
          <span className="text-ink-muted">Keine Tarifdaten (z. B. Staatswald)</span>
        </li>
      </ul>
    </figure>
  );
}
