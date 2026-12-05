import { describe, expect, it } from 'vitest';
import { queries } from './elcom.ts';

describe('SPARQL templates', () => {
  it('inserts validated parameters', () => {
    const query = queries.tariffs(2027, 'H4');
    expect(query).toContain('"2027"^^xsd:gYear');
    expect(query).toContain('/category/H4>');
    expect(queries.municipalityHistory(4163, 'C2')).toContain('/municipality/4163>');
  });

  it('rejects anything but a year, a category code or a BFS number', () => {
    expect(() => queries.tariffs(2027.5, 'H4')).toThrow(RangeError);
    expect(() => queries.tariffs(2027, 'H4> } DROP ALL #')).toThrow(RangeError);
    expect(() => queries.cantonMedians('h4')).toThrow(RangeError);
    expect(() => queries.municipalityHistory(-1, 'H4')).toThrow(RangeError);
  });
});
