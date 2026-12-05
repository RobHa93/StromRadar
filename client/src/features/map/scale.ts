import { classify, type ColorScale } from '@stromradar/shared';
import { formatRpValue } from '../../utils/format';

// Same values as --color-scale-* in index.css. Leaflet sets SVG/canvas colours directly,
// where CSS variables do not resolve.
export const SCALE_COLORS = ['#1d6a73', '#7db3ae', '#e4e4e0', '#efb15a', '#c45f1c'] as const;
export const NO_DATA_COLOR = '#aab5b9';

export function colorFor(value: number | undefined, scale: ColorScale): string {
  if (value === undefined) return NO_DATA_COLOR;
  return SCALE_COLORS[classify(value, scale.thresholds)] ?? NO_DATA_COLOR;
}

export interface LegendItem {
  color: string;
  /** Price range in Rp./kWh */
  range: string;
  /** Position relative to the median, e.g. "mehr als 15 % günstiger" */
  relation: string | null;
}

const RELATIONS = [
  'mehr als 15 % günstiger',
  '5 bis 15 % günstiger',
  'Median ± 5 %',
  '5 bis 15 % teurer',
  'mehr als 15 % teurer',
];

export function legendItems(scale: ColorScale): LegendItem[] {
  const [a, b, c, d] = scale.thresholds.map(formatRpValue);
  if (a === undefined || b === undefined || c === undefined || d === undefined) return [];
  const ranges = [`unter ${a}`, `${a} bis ${b}`, `${b} bis ${c}`, `${c} bis ${d}`, `ab ${d}`];
  return SCALE_COLORS.map((color, i) => ({
    color,
    range: ranges[i] ?? '',
    relation: scale.median !== null ? (RELATIONS[i] ?? null) : null,
  }));
}
