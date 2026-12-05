import { describe, expect, it } from 'vitest';
import { colorFor, legendItems, NO_DATA_COLOR, SCALE_COLORS } from './scale';

const scale = { thresholds: [17, 19, 21, 23], median: 20 };

describe('colorFor', () => {
  it('maps values to the five classes', () => {
    expect(colorFor(16, scale)).toBe(SCALE_COLORS[0]);
    expect(colorFor(20, scale)).toBe(SCALE_COLORS[2]);
    expect(colorFor(30, scale)).toBe(SCALE_COLORS[4]);
  });

  it('shows missing data neutrally', () => {
    expect(colorFor(undefined, scale)).toBe(NO_DATA_COLOR);
  });
});

describe('legendItems', () => {
  it('labels ranges in Rp./kWh and the relation to the median', () => {
    const items = legendItems(scale);
    expect(items).toHaveLength(5);
    expect(items[0]).toMatchObject({ range: 'unter 17.00', relation: 'mehr als 15 % günstiger' });
    expect(items[4]).toMatchObject({ range: 'ab 23.00', relation: 'mehr als 15 % teurer' });
  });

  it('leaves out the median relation without a median', () => {
    expect(legendItems({ ...scale, median: null })[2]?.relation).toBeNull();
  });
});
