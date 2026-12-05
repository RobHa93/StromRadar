import { describe, expect, it } from 'vitest';
import { estimate, parseKwh, profileDeviation } from './calculator';

describe('parseKwh', () => {
  it('accepts Swiss number formats', () => {
    expect(parseKwh("4'500")).toBe(4500);
    expect(parseKwh('4 500')).toBe(4500);
    expect(parseKwh('4500,5')).toBe(4500.5);
  });

  it('rejects empty, negative and absurd values', () => {
    expect(parseKwh('')).toBeNull();
    expect(parseKwh('-10')).toBeNull();
    expect(parseKwh('abc')).toBeNull();
    expect(parseKwh('1000000')).toBeNull();
  });
});

describe('estimate', () => {
  it('computes CHF from kWh and Rp./kWh without rounding', () => {
    const result = estimate(4500, 29.513);
    expect(result.annual).toBeCloseTo(1328.085, 9);
    expect(result.monthly).toBeCloseTo(110.67375, 9);
  });
});

describe('profileDeviation', () => {
  it('flags consumption far from the published profile', () => {
    expect(profileDeviation(4500, 4500)).toBe('close');
    expect(profileDeviation(1500, 4500)).toBe('lower');
    expect(profileDeviation(10_000, 4500)).toBe('higher');
  });
});
