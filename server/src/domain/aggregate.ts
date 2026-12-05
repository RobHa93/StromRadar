import {
  COMPONENT_KEYS,
  thresholdsAroundMedian,
  thresholdsFromRange,
  type ColorScale,
  type Components,
  type OperatorTariff,
  type PriceBreakdown,
} from '@stromradar/shared';
import type { CoverageIndex } from './coverage.ts';
import type { OperatorRow } from './tariffRows.ts';

/** Operators below this share are left out of the municipality value (ElCom app). */
export const COVERAGE_THRESHOLD = 0.25;

export interface AggregatedMunicipality {
  municipalityId: number;
  price: PriceBreakdown | null;
  operators: OperatorTariff[];
}

export function toOperatorTariff(row: OperatorRow, coverage: CoverageIndex): OperatorTariff {
  const share = coverage.ratio(row.year, row.municipalityId, row.operatorId);
  return {
    id: row.operatorId,
    name: row.operatorName,
    coverage: share,
    coveragePublished: coverage.isPublished(row.year, row.municipalityId),
    included: share >= COVERAGE_THRESHOLD,
    price: row.price,
    productName: row.productName,
    tariffSheetUrl: row.tariffSheetUrl,
    annualMeteringCost: row.annualMeteringCost,
  };
}

/**
 * Municipality value: mean of the included operators weighted by their share.
 * The weighted mean is linear, so the components still add up to the total.
 * A component no included operator publishes stays null; otherwise a missing
 * value counts as 0, which is how it enters that operator's total.
 */
export function weightedPrice(operators: OperatorTariff[]): PriceBreakdown | null {
  const included = operators.filter((operator) => operator.included);
  const weight = included.reduce((sum, operator) => sum + operator.coverage, 0);
  if (included.length === 0 || weight === 0) return null;

  const mean = (value: (operator: OperatorTariff) => number) =>
    included.reduce((sum, operator) => sum + operator.coverage * value(operator), 0) / weight;

  const components = Object.fromEntries(
    COMPONENT_KEYS.map((key) => {
      const published = included.some((operator) => operator.price.components[key] !== null);
      return [key, published ? mean((operator) => operator.price.components[key] ?? 0) : null];
    }),
  ) as Components;

  return { total: mean((operator) => operator.price.total), components };
}

/** Groups operator rows of one year by municipality and computes the municipality values. */
export function aggregateByMunicipality(
  rows: OperatorRow[],
  coverage: CoverageIndex,
): Map<number, AggregatedMunicipality> {
  const grouped = new Map<number, OperatorTariff[]>();
  for (const row of rows) {
    const list = grouped.get(row.municipalityId) ?? [];
    list.push(toOperatorTariff(row, coverage));
    grouped.set(row.municipalityId, list);
  }

  const result = new Map<number, AggregatedMunicipality>();
  for (const [municipalityId, operators] of grouped) {
    operators.sort((a, b) => b.coverage - a.coverage || a.name.localeCompare(b.name, 'de'));
    result.set(municipalityId, { municipalityId, price: weightedPrice(operators), operators });
  }
  return result;
}

/** ElCom colour classes around the Swiss median; equal steps over the range without one. */
export function colorScale(median: number | null, values: number[]): ColorScale {
  return median !== null && median > 0
    ? { thresholds: thresholdsAroundMedian(median), median }
    : { thresholds: thresholdsFromRange(values), median: null };
}
