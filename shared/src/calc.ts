// Pure calculations used by server and client. Units are part of every name:
// Rp./kWh (rappen per kWh), CHF, kWh, percent.

/** Annual cost in CHF: kWh × Rp./kWh / 100. Not rounded; round only for display. */
export function annualCostChf(kwhPerYear: number, rpPerKwh: number): number {
  return (kwhPerYear * rpPerKwh) / 100;
}

export function monthlyCostChf(kwhPerYear: number, rpPerKwh: number): number {
  return annualCostChf(kwhPerYear, rpPerKwh) / 12;
}

/** Relative change from `from` to `to` in percent (12.5 = +12.5 %). null if `from` is 0. */
export function percentChange(from: number, to: number): number | null {
  if (from === 0) return null;
  return ((to - from) / from) * 100;
}

/** ElCom map classes: the Swiss median ±5 % and ±15 % (docs/API-RESEARCH.md, IMPLEMENTATION-PLAN 7). */
export const MEDIAN_THRESHOLD_FACTORS = [0.85, 0.95, 1.05, 1.15] as const;

export function thresholdsAroundMedian(median: number): number[] {
  return MEDIAN_THRESHOLD_FACTORS.map((factor) => median * factor);
}

/** Fallback without a median: four limits splitting the value range into five equal parts. */
export function thresholdsFromRange(values: number[]): number[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = (max - min) / 5;
  return [1, 2, 3, 4].map((i) => min + step * i);
}

/** Class index 0…thresholds.length: below the first limit is 0, from the last limit up is the highest. */
export function classify(value: number, thresholds: readonly number[]): number {
  let index = 0;
  while (index < thresholds.length && value >= (thresholds[index] as number)) index++;
  return index;
}
