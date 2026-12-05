import { describe, expect, it } from 'vitest';
import type { Binding } from '../services/sparqlClient.ts';
import { aggregateByMunicipality, colorScale, weightedPrice } from './aggregate.ts';
import { CoverageIndex } from './coverage.ts';
import { cleanCategoryDescription, defaultYear, toCategories, toYearInfos } from './metadata.ts';
import { safeUrl, toOperatorRows, type OperatorRow } from './tariffRows.ts';

const literal = (value: string) => ({ type: 'literal', value });
const uri = (value: string) => ({ type: 'uri', value });

/** Real LINDAS row: Münchwilen AG (4172), AEW Energie AG, 2027 H4. */
const muenchwilen: Binding = {
  municipality: uri('https://ld.admin.ch/municipality/4172'),
  operator: uri('https://energy.ld.admin.ch/elcom/electricityprice/operator/5'),
  operatorName: literal('AEW Energie AG'),
  total: literal('29.855'),
  energy: literal('10.37'),
  gridusage: literal('14.95'),
  charge: literal('0.942'),
  aidfee: literal('2.3'),
  meteringrate: literal('1.293'),
  annualmeteringcost: literal('58.2'),
  productName: literal('AEW Classic'),
  tariffUrl: literal('https://www.aew.ch/json-2027'),
};

function row(overrides: Partial<OperatorRow> & { total: number }): OperatorRow {
  const { total, ...rest } = overrides;
  return {
    year: 2027,
    municipalityId: 1,
    operatorId: 'a',
    operatorName: 'A',
    price: {
      total,
      components: {
        energy: total / 2,
        gridusage: total / 2,
        charge: 0,
        aidfee: 0,
        meteringrate: null,
      },
    },
    productName: null,
    tariffSheetUrl: null,
    annualMeteringCost: null,
    ...rest,
  };
}

describe('toOperatorRows', () => {
  it('maps a LINDAS binding to Rp./kWh components that add up to the total', () => {
    const [mapped] = toOperatorRows([muenchwilen], 2027);
    expect(mapped).toMatchObject({
      year: 2027,
      municipalityId: 4172,
      operatorId: '5',
      operatorName: 'AEW Energie AG',
      annualMeteringCost: 58.2,
    });
    const c = mapped!.price.components;
    const sum = c.energy! + c.gridusage! + c.charge! + c.aidfee! + c.meteringrate!;
    expect(sum).toBeCloseTo(mapped!.price.total, 3);
  });

  it('treats the empty metering literal before 2026 as not published', () => {
    const [mapped] = toOperatorRows([{ ...muenchwilen, meteringrate: literal('') }], 2024);
    expect(mapped!.price.components.meteringrate).toBeNull();
  });

  it('drops rows without total and keeps one row per operator', () => {
    const { total: _, ...withoutTotal } = muenchwilen;
    const english = { ...muenchwilen, operatorName: literal('AEW Energy') };
    expect(toOperatorRows([muenchwilen, english, withoutTotal], 2027)).toHaveLength(1);
  });

  it('only passes on absolute http(s) links', () => {
    expect(safeUrl('https://www.aew.ch/json-2027')).toBe('https://www.aew.ch/json-2027');
    expect(safeUrl('www.aew.ch')).toBeNull();
    expect(safeUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('CoverageIndex', () => {
  const coverage = new CoverageIndex([
    { year: 2025, municipalityId: 1, operatorId: 'a', ratio: 0.8 },
    { year: 2025, municipalityId: 1, operatorId: 'b', ratio: 0.2 },
    { year: 2027, municipalityId: 1, operatorId: 'a', ratio: 0.6 },
    { year: 2027, municipalityId: 1, operatorId: 'b', ratio: 0.4 },
  ]);

  it('returns the published share', () => {
    expect(coverage.ratio(2027, 1, 'b')).toBe(0.4);
  });

  it('uses the nearest earlier year with offers, or the first one for older years', () => {
    expect(coverage.ratio(2026, 1, 'a')).toBe(0.8);
    expect(coverage.ratio(2012, 1, 'b')).toBe(0.2);
  });

  it('is 0 for an operator without offer where others have one, 1 without any offers', () => {
    expect(coverage.ratio(2027, 1, 'c')).toBe(0);
    expect(coverage.ratio(2027, 99, 'a')).toBe(1);
    expect(coverage.isPublished(2027, 99)).toBe(false);
    expect(coverage.isPublished(2027, 1)).toBe(true);
  });
});

describe('aggregateByMunicipality', () => {
  it('weights operators by share and leaves out shares below 25 %', () => {
    const coverage = new CoverageIndex([
      { year: 2027, municipalityId: 1, operatorId: 'a', ratio: 0.6 },
      { year: 2027, municipalityId: 1, operatorId: 'b', ratio: 0.3 },
      { year: 2027, municipalityId: 1, operatorId: 'c', ratio: 0.1 },
    ]);
    const result = aggregateByMunicipality(
      [
        row({ operatorId: 'a', operatorName: 'A', total: 30 }),
        row({ operatorId: 'b', operatorName: 'B', total: 21 }),
        row({ operatorId: 'c', operatorName: 'C', total: 100 }),
      ],
      coverage,
    ).get(1)!;

    // (0.6 × 30 + 0.3 × 21) / 0.9 = 27
    expect(result.price!.total).toBeCloseTo(27, 9);
    expect(result.operators.map((o) => [o.id, o.included])).toEqual([
      ['a', true],
      ['b', true],
      ['c', false],
    ]);
  });

  it('keeps components consistent with the total', () => {
    const coverage = new CoverageIndex([]);
    const price = aggregateByMunicipality(
      [row({ operatorId: 'a', total: 30 }), row({ operatorId: 'b', total: 20 })],
      coverage,
    ).get(1)!.price!;
    const { energy, gridusage, charge, aidfee } = price.components;
    expect(energy! + gridusage! + charge! + aidfee!).toBeCloseTo(price.total, 9);
    expect(price.components.meteringrate).toBeNull();
  });

  it('has no municipality value when no operator is included', () => {
    expect(
      weightedPrice([
        {
          id: 'x',
          name: 'X',
          coverage: 0.1,
          coveragePublished: true,
          included: false,
          price: row({ total: 1 }).price,
          productName: null,
          tariffSheetUrl: null,
          annualMeteringCost: null,
        },
      ]),
    ).toBeNull();
  });
});

describe('colorScale', () => {
  it('uses the median when there is one', () => {
    expect(colorScale(26.557, [20, 30]).thresholds[0]).toBeCloseTo(22.57345, 5);
  });

  it('falls back to the value range', () => {
    expect(colorScale(null, [10, 20])).toEqual({ thresholds: [12, 14, 16, 18], median: null });
  });
});

describe('metadata', () => {
  it('cleans the category descriptions of the source', () => {
    expect(
      cleanCategoryDescription("8'000 kWh/Jahr: Kleinstbetrieb' max. beanspruchte Leistung: 8 kW"),
    ).toBe('Kleinstbetrieb, max. beanspruchte Leistung: 8 kW');
    expect(
      cleanCategoryDescription("500'000 kWh/Jahr: Grosser Betrieb ' max. 150 kW' Niederspannung"),
    ).toBe('Grosser Betrieb, max. 150 kW, Niederspannung');
  });

  it('sorts households before businesses and numerically', () => {
    const categories = toCategories(
      ['C1', 'H8', 'H1', 'C7'].map((name) => ({ name: literal(name), size: literal('1') })),
    );
    expect(categories.map((c) => c.id)).toEqual(['H1', 'H8', 'C1', 'C7']);
  });

  it('marks past, current and future years', () => {
    expect(toYearInfos([2026, 2025, 2027], 2026)).toEqual([
      { year: 2027, status: 'future' },
      { year: 2026, status: 'current' },
      { year: 2025, status: 'past' },
    ]);
  });

  it('defaults to the current year, else the latest past year', () => {
    expect(defaultYear([2025, 2026, 2027], 2026)).toBe(2026);
    expect(defaultYear([2024, 2025, 2027], 2026)).toBe(2025);
    expect(defaultYear([], 2026)).toBeUndefined();
  });
});
