import { COMPONENT_KEYS, type Components, type PriceBreakdown } from '@stromradar/shared';
import { decimal, iriId, text, type Binding } from '../services/sparqlClient.ts';

/** One published tariff: one operator in one municipality, one year, one category. */
export interface OperatorRow {
  year: number;
  municipalityId: number;
  operatorId: string;
  operatorName: string;
  price: PriceBreakdown;
  productName: string | null;
  tariffSheetUrl: string | null;
  annualMeteringCost: number | null;
}

/**
 * Maps a binding of the tariff or history query. `year` comes from the binding (?period)
 * or, for the single-year snapshot, from the caller. Rows without municipality,
 * operator or total are dropped: they cannot be shown honestly.
 */
export function toOperatorRow(binding: Binding, year?: number): OperatorRow | null {
  const rowYear = year ?? decimal(binding, 'period');
  const municipalityId = Number(iriId(binding, 'municipality'));
  const operatorId = iriId(binding, 'operator');
  const total = decimal(binding, 'total');
  if (rowYear === null || !Number.isInteger(municipalityId) || !operatorId || total === null) {
    return null;
  }

  const components = Object.fromEntries(
    COMPONENT_KEYS.map((key) => [key, decimal(binding, key)]),
  ) as Components;

  return {
    year: rowYear,
    municipalityId,
    operatorId,
    operatorName: text(binding, 'operatorName') ?? `Netzbetreiber ${operatorId}`,
    price: { total, components },
    productName: text(binding, 'productName'),
    tariffSheetUrl: safeUrl(text(binding, 'tariffUrl')),
    annualMeteringCost: decimal(binding, 'annualmeteringcost'),
  };
}

/** Maps all bindings and keeps the first row per (year, municipality, operator). */
export function toOperatorRows(bindings: Binding[], year?: number): OperatorRow[] {
  const seen = new Set<string>();
  const rows: OperatorRow[] = [];
  for (const binding of bindings) {
    const row = toOperatorRow(binding, year);
    if (!row) continue;
    const key = `${row.year}|${row.municipalityId}|${row.operatorId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
}

/** Only absolute http(s) links are passed on to the client. */
export function safeUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}
