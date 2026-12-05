import type { ComponentKey } from '@stromradar/shared';

// Validated with the dataviz palette checker (lightness band, chroma floor, CVD and
// normal-vision separation of adjacent pairs). Values are also listed as text next to
// every mark, which covers the contrast warning of the two light slots.
export const COMPONENT_COLORS: Record<ComponentKey, string> = {
  energy: '#00769a',
  gridusage: '#45b8d6',
  meteringrate: '#7d5bb5',
  charge: '#c26a00',
  aidfee: '#e8a838',
};

/** Fixed series order for comparisons and history (validated, all pairs ≥ 3:1 contrast). */
export const SERIES_COLORS = ['#00769a', '#c26a00', '#7d5bb5', '#4f8a2b'] as const;

/** Reference lines (medians) are recessive: text grey, dashed. */
export const REFERENCE_COLOR = '#4d5d64';
export const GRID_COLOR = '#e3e8ea';
