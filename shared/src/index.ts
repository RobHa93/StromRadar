// API contract between server and client. Prices are always Rp./kWh as published by ElCom
// (excl. VAT); costs are CHF. See docs/API-RESEARCH.md, chapter 7.

export * from './calc.ts';

export const COMPONENT_KEYS = ['energy', 'gridusage', 'charge', 'aidfee', 'meteringrate'] as const;
export type ComponentKey = (typeof COMPONENT_KEYS)[number];

/** Rp./kWh per component; null when the source does not publish it (metering before 2026). */
export type Components = Record<ComponentKey, number | null>;

export interface PriceBreakdown {
  /** Rp./kWh */
  total: number;
  components: Components;
}

export interface DataMeta {
  /** When the server last loaded the data from LINDAS (ISO). */
  fetchedAt: string;
  /** true when a refresh failed and older data is served. */
  stale: boolean;
}

// --- Metadata ---------------------------------------------------------------------------

export type YearStatus = 'past' | 'current' | 'future';

export interface YearInfo {
  year: number;
  status: YearStatus;
}

export interface Category {
  id: string;
  kwhPerYear: number;
  description: string;
  group: 'household' | 'business';
}

export interface ComponentInfo {
  key: ComponentKey;
  label: string;
  description: string;
}

export interface Canton {
  id: string;
  name: string;
}

export interface MetadataResponse {
  years: YearInfo[];
  defaultYear: number;
  categories: Category[];
  defaultCategory: string;
  components: ComponentInfo[];
  cantons: Canton[];
  /** dateModified of the ElCom cube (YYYY-MM-DD), if published. */
  sourceModified: string | null;
  meta: DataMeta;
}

// --- Municipalities and search ----------------------------------------------------------

export interface MunicipalityRef {
  /** BFS municipality number */
  id: number;
  name: string;
  /** Canton abbreviation, e.g. "AG" */
  canton: string;
  postalCodes: string[];
}

export interface LocationSuggestion {
  label: string;
  municipalityId: number;
  municipalityName: string;
  canton: string;
  postalCode: string | null;
}

export interface LocationsResponse {
  locations: LocationSuggestion[];
}

export interface ReverseLocationResponse {
  municipality: MunicipalityRef | null;
}

export interface MunicipalitiesResponse {
  year: number;
  municipalities: MunicipalityRef[];
  meta: DataMeta;
}

// --- Tariffs ----------------------------------------------------------------------------

export interface OperatorTariff {
  id: string;
  name: string;
  /** Share of the municipality the operator supplies (0–1, network level 7). */
  coverage: number;
  /** false when ElCom published no shares for the municipality; every operator then counts fully. */
  coveragePublished: boolean;
  /** false when the share is below the ElCom threshold and the operator is left out of the municipality value. */
  included: boolean;
  price: PriceBreakdown;
  productName: string | null;
  tariffSheetUrl: string | null;
  /** CHF/year, published from 2026 */
  annualMeteringCost: number | null;
}

export interface Medians {
  /** Rp./kWh, official ElCom median */
  swiss: number | null;
  canton: number | null;
}

export interface MunicipalityTariff {
  municipality: MunicipalityRef;
  year: number;
  category: string;
  /** Municipality value: operators weighted by coverage (ElCom method). null = no tariff this year. */
  price: PriceBreakdown | null;
  operators: OperatorTariff[];
  medians: Medians;
  previousYear: { year: number; total: number } | null;
}

export interface MunicipalityDetailResponse extends MunicipalityTariff {
  meta: DataMeta;
}

export interface HistoryPoint {
  year: number;
  price: PriceBreakdown | null;
  swissMedian: number | null;
  cantonMedian: number | null;
}

export interface HistoryResponse {
  municipality: MunicipalityRef;
  category: string;
  points: HistoryPoint[];
  meta: DataMeta;
}

export interface MapEntry {
  id: number;
  name: string;
  canton: string;
  /** Rp./kWh municipality value */
  total: number;
  operatorCount: number;
}

export interface ColorScale {
  /** Four ascending class limits in Rp./kWh, five classes. */
  thresholds: number[];
  /** Median the limits are derived from; null when the scale falls back to the value range. */
  median: number | null;
}

export interface TariffsResponse {
  year: number;
  category: string;
  /** Map geometry year matching the tariff year. */
  geoYear: number;
  entries: MapEntry[];
  swissMedian: number | null;
  cantonMedians: Record<string, number>;
  scale: ColorScale;
  meta: DataMeta;
}

export interface CompareItem {
  tariff: MunicipalityTariff;
  history: HistoryPoint[];
}

export interface CompareResponse {
  year: number;
  category: string;
  items: CompareItem[];
  meta: DataMeta;
}

// --- Misc -------------------------------------------------------------------------------

export interface ClientConfig {
  tiles: { url: string; attribution: string; maxZoom: number };
}

export interface ApiError {
  error: { code: string; message: string };
}
