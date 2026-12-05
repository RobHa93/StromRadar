import { describe, expect, it } from 'vitest';
import {
  annualCostChf,
  classify,
  monthlyCostChf,
  percentChange,
  thresholdsAroundMedian,
  thresholdsFromRange,
} from './calc.ts';

describe('costs', () => {
  it('converts Rp./kWh to CHF per year', () => {
    // 4'500 kWh at 29.855 Rp./kWh = CHF 1'343.475
    expect(annualCostChf(4500, 29.855)).toBeCloseTo(1343.475, 9);
  });

  it('divides the annual cost by twelve for a month', () => {
    expect(monthlyCostChf(4500, 29.855)).toBeCloseTo(111.95625, 9);
  });

  it('is zero without consumption', () => {
    expect(annualCostChf(0, 30)).toBe(0);
  });
});

describe('percentChange', () => {
  it('returns the relative change in percent', () => {
    expect(percentChange(20, 25)).toBeCloseTo(25);
    expect(percentChange(32.135, 29)).toBeCloseTo(-9.7557, 3);
  });

  it('returns null when the base is zero', () => {
    expect(percentChange(0, 5)).toBeNull();
  });
});

describe('color classes', () => {
  it('derives the ElCom limits from the median', () => {
    expect(thresholdsAroundMedian(20)).toEqual([17, 19, 21, 23]);
  });

  it('puts values into five classes, limits belong to the upper class', () => {
    const limits = [17, 19, 21, 23];
    expect(classify(10, limits)).toBe(0);
    expect(classify(17, limits)).toBe(1);
    expect(classify(20, limits)).toBe(2);
    expect(classify(22.9, limits)).toBe(3);
    expect(classify(23, limits)).toBe(4);
    expect(classify(50, limits)).toBe(4);
  });

  it('falls back to equal steps over the value range', () => {
    expect(thresholdsFromRange([10, 20, 15])).toEqual([12, 14, 16, 18]);
    expect(thresholdsFromRange([])).toEqual([]);
  });
});
