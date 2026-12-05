import { annualCostChf, monthlyCostChf } from '@stromradar/shared';

export const MIN_KWH = 0;
export const MAX_KWH = 100_000;
export const SLIDER_MAX_KWH = 25_000;
export const PRESETS_KWH = [1500, 2500, 4500, 7500, 10_000] as const;

/** Parses user input like "4'500", "4 500" or "4500.5"; null when not a usable number. */
export function parseKwh(input: string): number | null {
  const cleaned = input.replace(/['’\s]/g, '').replace(',', '.');
  if (cleaned === '') return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < MIN_KWH || value > MAX_KWH) return null;
  return value;
}

export interface CostEstimate {
  annual: number;
  monthly: number;
}

export function estimate(kwh: number, rpPerKwh: number): CostEstimate {
  return { annual: annualCostChf(kwh, rpPerKwh), monthly: monthlyCostChf(kwh, rpPerKwh) };
}

/** How far the entered consumption is from the profile the price was published for. */
export function profileDeviation(kwh: number, profileKwh: number): 'close' | 'lower' | 'higher' {
  if (profileKwh <= 0) return 'close';
  const ratio = kwh / profileKwh;
  if (ratio < 0.67) return 'lower';
  if (ratio > 1.5) return 'higher';
  return 'close';
}
