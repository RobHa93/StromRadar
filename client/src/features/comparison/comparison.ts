import { annualCostChf, percentChange, type CompareItem } from '@stromradar/shared';

export const MAX_MUNICIPALITIES = 4;
export const MIN_MUNICIPALITIES = 2;
export const MUNICIPALITIES_PARAM = 'gemeinden';

/** "4163,4252,abc,4163" → [4163, 4252]; at most four, no duplicates. */
export function parseIds(value: string | null): number[] {
  if (!value) return [];
  const ids = value
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0 && id < 100_000);
  return [...new Set(ids)].slice(0, MAX_MUNICIPALITIES);
}

export interface Ranked {
  id: number;
  name: string;
  total: number;
  annualChf: number;
  /** CHF/year more than the cheapest of the selection */
  differenceChf: number;
  /** percent more than the cheapest */
  differencePercent: number;
}

/** Municipalities with a price, compared to the cheapest one at the given consumption. */
export function rankByPrice(items: CompareItem[], kwh: number): Ranked[] {
  const priced = items.flatMap((item) =>
    item.tariff.price
      ? [
          {
            id: item.tariff.municipality.id,
            name: item.tariff.municipality.name,
            total: item.tariff.price.total,
          },
        ]
      : [],
  );
  if (priced.length === 0) return [];
  const cheapest = Math.min(...priced.map((p) => p.total));
  return priced.map((p) => ({
    ...p,
    annualChf: annualCostChf(kwh, p.total),
    differenceChf: annualCostChf(kwh, p.total) - annualCostChf(kwh, cheapest),
    differencePercent: percentChange(cheapest, p.total) ?? 0,
  }));
}
