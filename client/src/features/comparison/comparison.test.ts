import type { CompareItem } from '@stromradar/shared';
import { describe, expect, it } from 'vitest';
import { parseIds, rankByPrice } from './comparison';

function item(id: number, name: string, total: number | null): CompareItem {
  return {
    tariff: {
      municipality: { id, name, canton: 'AG', postalCodes: [] },
      year: 2027,
      category: 'H4',
      price:
        total === null
          ? null
          : {
              total,
              components: { energy: total, gridusage: 0, charge: 0, aidfee: 0, meteringrate: null },
            },
      operators: [],
      medians: { swiss: null, canton: null },
      previousYear: null,
    },
    history: [],
  };
}

describe('parseIds', () => {
  it('keeps up to four distinct BFS numbers', () => {
    expect(parseIds('4163, 4252,abc,4163,1,2,3')).toEqual([4163, 4252, 1, 2]);
    expect(parseIds(null)).toEqual([]);
  });
});

describe('rankByPrice', () => {
  it('computes absolute and relative differences to the cheapest', () => {
    const ranked = rankByPrice(
      [item(1, 'Frick', 29.513), item(2, 'Kaiseraugst', 29.855), item(3, 'Weg', null)],
      4500,
    );
    expect(ranked).toHaveLength(2);
    expect(ranked[0]).toMatchObject({ differenceChf: 0, differencePercent: 0 });
    // (29.855 − 29.513) × 4500 / 100 = CHF 15.39
    expect(ranked[1]!.differenceChf).toBeCloseTo(15.39, 9);
    expect(ranked[1]!.differencePercent).toBeCloseTo(1.1588, 3);
  });
});
