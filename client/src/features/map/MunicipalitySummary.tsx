import { percentChange, type ComponentInfo } from '@stromradar/shared';
import { ArrowRight, Scale, X } from 'lucide-react';
import { Link } from 'react-router';
import { ErrorState, Skeleton } from '../../components/States';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';
import { formatPercentDelta, formatRpValue } from '../../utils/format';
import { linkWith } from '../selection/useSelection';
import { compositionParts } from '../tariffs/PriceComposition';
import { COMPONENT_COLORS } from '../tariffs/palette';

/** Compact panel for the municipality picked on the map. */
export function MunicipalitySummary({
  id,
  year,
  category,
  components,
  onClose,
}: {
  id: number;
  year: number;
  category: string;
  components: ComponentInfo[];
  onClose: () => void;
}) {
  const result = useAsync(`municipality:${id}:${year}:${category}`, () =>
    api.municipality(id, year, category),
  );
  const selection = { year, category };

  return (
    <section
      aria-label="Ausgewählte Gemeinde"
      className="rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-3">
        {result.data ? (
          <div>
            <h2 className="text-lg leading-tight font-semibold">{result.data.municipality.name}</h2>
            <p className="text-sm text-ink-muted">
              Kanton {result.data.municipality.canton}
              {result.data.municipality.postalCodes.length > 0 &&
                `, PLZ ${result.data.municipality.postalCodes.slice(0, 3).join(', ')}`}
              {result.data.municipality.postalCodes.length > 3 && ' …'}
            </p>
          </div>
        ) : (
          <Skeleton className="h-11 w-40" />
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Auswahl schliessen"
          className="-mt-1 -mr-1 rounded-full p-1.5 text-ink-muted hover:bg-paper hover:text-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      {result.loading && (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-3 w-full" />
        </div>
      )}
      {result.error && (
        <div className="mt-3">
          <ErrorState onRetry={result.reload} />
        </div>
      )}

      {result.data && !result.data.price && (
        <p className="mt-3 text-sm text-ink-muted">
          Für {year} sind für diese Gemeinde keine Tarife veröffentlicht. Möglicherweise wurde sie
          mit einer anderen Gemeinde fusioniert.
        </p>
      )}

      {result.data?.price &&
        (() => {
          const { price, medians, previousYear, operators } = result.data;
          const vsSwiss = medians.swiss !== null ? percentChange(medians.swiss, price.total) : null;
          const vsPrevious = previousYear ? percentChange(previousYear.total, price.total) : null;
          const parts = compositionParts(price, components);
          return (
            <>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold tracking-tight">
                  {formatRpValue(price.total)}
                </span>
                <span className="text-sm text-ink-muted">Rp./kWh</span>
              </p>
              <dl className="mt-1 grid grid-cols-2 gap-2 text-sm">
                {vsSwiss !== null && (
                  <div>
                    <dt className="text-xs text-ink-muted">vs. Schweizer Median</dt>
                    <dd className="font-medium">{formatPercentDelta(vsSwiss)}</dd>
                  </div>
                )}
                {previousYear && vsPrevious !== null && (
                  <div>
                    <dt className="text-xs text-ink-muted">vs. {previousYear.year}</dt>
                    <dd className="font-medium">{formatPercentDelta(vsPrevious)}</dd>
                  </div>
                )}
              </dl>
              <div aria-hidden className="mt-3 flex h-2 gap-0.5">
                {parts.map((part) => (
                  <span
                    key={part.key}
                    className="first:rounded-l-full last:rounded-r-full"
                    style={{
                      background: COMPONENT_COLORS[part.key],
                      flexGrow: part.value,
                      flexBasis: 0,
                    }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                {parts.map((p) => `${p.label} ${formatRpValue(p.value)}`).join(', ')}
              </p>
              {operators.filter((o) => o.included).length > 1 && (
                <p className="mt-2 text-xs text-ink-muted">
                  {operators.length} Netzbetreiber, Wert nach Versorgungsanteil gewichtet.
                </p>
              )}
            </>
          );
        })()}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          to={linkWith(`/gemeinde/${id}`, selection)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-petrol px-3.5 py-2 text-sm font-semibold text-white hover:bg-petrol-dark active:scale-[0.98]"
        >
          Details
          <ArrowRight aria-hidden className="size-4" />
        </Link>
        <Link
          to={linkWith('/vergleich', selection, { gemeinden: String(id) })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3.5 py-2 text-sm font-medium hover:border-ink-muted"
        >
          <Scale aria-hidden className="size-4" />
          Vergleichen
        </Link>
      </div>
    </section>
  );
}
