import { describe, expect, it } from 'vitest';
import { currentMunicipalityNumber, fromPostalCode, parseQuery } from './geocodingService.ts';
import { geoYearFor } from './geoService.ts';

describe('geoYearFor', () => {
  const available = [2019, 2025, 2026];

  it('uses the boundaries of the year before the tariff year', () => {
    expect(geoYearFor(2027, available)).toBe(2026);
    expect(geoYearFor(2026, available)).toBe(2025);
  });

  it('falls back to the nearest older year, or the oldest one', () => {
    expect(geoYearFor(2024, available)).toBe(2019);
    expect(geoYearFor(2030, available)).toBe(2026);
    expect(geoYearFor(2011, available)).toBe(2019);
  });
});

describe('parseQuery', () => {
  it('splits a mixed input', () => {
    expect(parseQuery('5070 Frick')).toEqual({ postalCode: '5070', place: 'Frick' });
    expect(parseQuery('Zürich')).toEqual({ postalCode: null, place: 'Zürich' });
    expect(parseQuery('4000')).toEqual({ postalCode: '4000', place: null });
  });
});

describe('fromPostalCode', () => {
  const ref = (id: number, name: string) => ({ id, name, canton: 'AG', postalCodes: ['5000'] });

  it('names the municipality when a postcode spans several', () => {
    const directory = {
      byId: new Map(),
      byPostalCode: new Map([['5000', [ref(1, 'Aarau'), ref(2, 'Buchs (AG)')]]]),
    };
    const result = fromPostalCode(
      { attrs: { origin: 'zipcode', label: '<b>5000 - Aarau</b>' } },
      directory,
    );
    expect(result.map((r) => r.label)).toEqual([
      '5000 Aarau, Gemeinde Aarau',
      '5000 Aarau, Gemeinde Buchs (AG)',
    ]);
  });
});

describe('currentMunicipalityNumber', () => {
  it('prefers the current state, then the latest year', () => {
    expect(
      currentMunicipalityNumber([
        { gde_nr: 1, jahr: 1850 },
        { gde_nr: 2, jahr: 2020 },
      ]),
    ).toBe(2);
    expect(
      currentMunicipalityNumber([
        { gde_nr: 1, is_current_jahr: true, jahr: 1 },
        { gde_nr: 2, jahr: 2020 },
      ]),
    ).toBe(1);
    expect(currentMunicipalityNumber([])).toBeNull();
  });
});
