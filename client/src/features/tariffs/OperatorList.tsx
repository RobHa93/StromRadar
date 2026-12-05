import type { OperatorTariff } from '@stromradar/shared';
import { ExternalLink } from 'lucide-react';
import { formatChf, formatRp, formatShare } from '../../utils/format';

/** Every operator of the municipality with its own tariff; the weighting is made explicit. */
export function OperatorList({ operators }: { operators: OperatorTariff[] }) {
  const several = operators.length > 1;
  return (
    <div>
      <ul className="divide-y divide-line">
        {operators.map((operator) => (
          <li
            key={operator.id}
            className={`py-3 first:pt-0 last:pb-0 ${operator.included ? '' : 'opacity-70'}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{operator.name}</p>
              <p className="font-semibold whitespace-nowrap">{formatRp(operator.price.total)}</p>
            </div>
            <p className="mt-0.5 text-sm text-ink-muted">
              {operator.productName && <>Produkt «{operator.productName}»</>}
              {several && (
                <>
                  {operator.productName && ', '}
                  {operator.coveragePublished
                    ? `versorgt ${formatShare(operator.coverage)} der Gemeinde`
                    : 'Versorgungsanteil nicht publiziert'}
                  {!operator.included && ' (unter 25 %, nicht im Gemeindewert)'}
                </>
              )}
              {operator.annualMeteringCost !== null && (
                <>
                  {(operator.productName || several) && ', '}
                  Messtarif {formatChf(operator.annualMeteringCost, true)}/Jahr
                </>
              )}
            </p>
            {operator.tariffSheetUrl && (
              <a
                href={operator.tariffSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-petrol hover:underline"
              >
                Tarifblatt des Netzbetreibers
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            )}
          </li>
        ))}
      </ul>
      {several && (
        <p className="mt-4 rounded-xl bg-petrol-tint px-3 py-2 text-xs leading-relaxed text-petrol-dark">
          Diese Gemeinde wird von mehreren Netzbetreibern versorgt. Welcher Tarif für dich gilt,
          hängt von deiner Adresse ab. Der Gemeindewert ist nach dem Versorgungsanteil gewichtet
          (Methode der ElCom).{' '}
          {operators.some((o) => !o.coveragePublished) &&
            'Für diese Gemeinde hat die ElCom keine Anteile publiziert, darum zählen alle Betreiber gleich.'}
        </p>
      )}
    </div>
  );
}
