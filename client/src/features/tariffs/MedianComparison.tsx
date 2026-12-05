import { percentChange, type Medians } from '@stromradar/shared';
import { formatPercentDelta, formatRpValue } from '../../utils/format';

interface Row {
  label: string;
  value: number;
  emphasis: boolean;
}

/** Municipality value next to the official canton and Swiss medians. */
export function MedianComparison({
  total,
  medians,
  canton,
  name,
}: {
  total: number;
  medians: Medians;
  canton: string;
  name: string;
}) {
  const rows: Row[] = [
    { label: name, value: total, emphasis: true },
    ...(medians.canton !== null
      ? [{ label: `Median Kanton ${canton}`, value: medians.canton, emphasis: false }]
      : []),
    ...(medians.swiss !== null
      ? [{ label: 'Median Schweiz', value: medians.swiss, emphasis: false }]
      : []),
  ];
  const max = Math.max(...rows.map((r) => r.value));

  return (
    <div>
      <ul className="space-y-3">
        {rows.map((row) => {
          const delta = row.emphasis ? null : percentChange(row.value, total);
          return (
            <li key={row.label}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className={row.emphasis ? 'font-semibold' : 'text-ink-muted'}>
                  {row.label}
                </span>
                <span className="whitespace-nowrap">
                  <span className={row.emphasis ? 'font-semibold' : ''}>
                    {formatRpValue(row.value)}
                  </span>
                  {delta !== null && (
                    <span className="ml-2 text-xs text-ink-muted">
                      {name} {formatPercentDelta(delta)}
                    </span>
                  )}
                </span>
              </div>
              <div aria-hidden className="h-2">
                <div
                  className={`h-full rounded-full ${row.emphasis ? 'bg-petrol' : 'bg-ink-muted/35'}`}
                  style={{ width: `${(row.value / max) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-muted">
        Mediane gemäss ElCom (Rp./kWh). Bei Medianen ergibt die Summe der Komponenten nicht das
        Total, darum wird nur das Total verglichen.
      </p>
    </div>
  );
}
