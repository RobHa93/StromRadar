import { COMPONENT_KEYS, type ComponentInfo, type PriceBreakdown } from '@stromradar/shared';
import { formatRp, formatRpValue } from '../../utils/format';
import { COMPONENT_COLORS } from './palette';

export interface CompositionPart {
  key: (typeof COMPONENT_KEYS)[number];
  label: string;
  description: string;
  value: number;
  share: number;
}

/** Published components in fixed order, with their share of the total. */
export function compositionParts(price: PriceBreakdown, info: ComponentInfo[]): CompositionPart[] {
  const order = info.length > 0 ? info.map((i) => i.key) : [...COMPONENT_KEYS];
  return order.flatMap((key) => {
    const value = price.components[key];
    if (value === null) return [];
    const meta = info.find((i) => i.key === key);
    return [
      {
        key,
        label: meta?.label ?? key,
        description: meta?.description ?? '',
        value,
        share: price.total > 0 ? value / price.total : 0,
      },
    ];
  });
}

/** Difference between the sum of the components and the published total, in Rp./kWh. */
export function roundingDifference(price: PriceBreakdown): number {
  const sum = COMPONENT_KEYS.reduce((total, key) => total + (price.components[key] ?? 0), 0);
  return price.total - sum;
}

/** Stacked bar plus the full list; the list is the accessible version of the bar. */
export function PriceComposition({
  price,
  components,
  year,
}: {
  price: PriceBreakdown;
  components: ComponentInfo[];
  year: number;
}) {
  const parts = compositionParts(price, components);
  const difference = roundingDifference(price);
  const meteringMissing = price.components.meteringrate === null;

  return (
    <div>
      <div aria-hidden className="flex h-4 gap-0.5">
        {parts.map((part) => (
          <span
            key={part.key}
            title={`${part.label}: ${formatRp(part.value)}`}
            className="first:rounded-l-full last:rounded-r-full"
            style={{
              background: COMPONENT_COLORS[part.key],
              flexGrow: part.value,
              flexBasis: 0,
              minWidth: part.value > 0 ? 3 : 0,
            }}
          />
        ))}
      </div>

      <table className="mt-5 w-full text-sm">
        <caption className="sr-only">Zusammensetzung des Strompreises {year} in Rp./kWh</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Komponente</th>
            <th scope="col">Rp./kWh</th>
            <th scope="col">Anteil</th>
          </tr>
        </thead>
        <tbody className="align-top">
          {parts.map((part) => (
            <tr key={part.key}>
              <th scope="row" className="py-2 pr-3 text-left font-normal">
                <span className="flex items-start gap-2.5">
                  <span
                    aria-hidden
                    className="mt-1 size-3 shrink-0 rounded-sm"
                    style={{ background: COMPONENT_COLORS[part.key] }}
                  />
                  <span>
                    <span className="font-medium">{part.label}</span>
                    <span className="block text-xs leading-snug text-ink-muted">
                      {part.description}
                    </span>
                  </span>
                </span>
              </th>
              <td className="py-2 pr-3 text-right font-medium whitespace-nowrap">
                {formatRpValue(part.value)}
              </td>
              <td className="w-14 py-2 text-right whitespace-nowrap text-ink-muted">
                {Math.round(part.share * 100)} %
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line">
            <th scope="row" className="pt-2.5 text-left font-semibold">
              Total
            </th>
            <td className="pt-2.5 pr-3 text-right font-semibold whitespace-nowrap">
              {formatRpValue(price.total)}
            </td>
            <td className="pt-2.5 text-right text-ink-muted">Rp./kWh</td>
          </tr>
        </tfoot>
      </table>

      {(meteringMissing || Math.abs(difference) >= 0.005) && (
        <ul className="mt-3 space-y-1 text-xs text-ink-muted">
          {meteringMissing && (
            <li>
              Der Messtarif wird erst ab 2026 separat ausgewiesen. Bis dahin ist er in der
              Netznutzung enthalten.
            </li>
          )}
          {Math.abs(difference) >= 0.005 && (
            <li>
              Die Komponenten weichen wegen Rundung der Quelle um{' '}
              {formatRpValue(Math.abs(difference))} Rp. vom Total ab.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
