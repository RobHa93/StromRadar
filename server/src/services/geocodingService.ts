import type { LocationSuggestion, MunicipalityRef } from '@stromradar/shared';
import { z } from 'zod';
import { KeyedCache } from '../cache/keyedCache.ts';
import type { Config } from '../config.ts';
import { fetchJson } from '../utils/http.ts';

// GeoAdmin SearchServer and identify (docs/API-RESEARCH.md, chapter 5).
// origins=gg25 returns the BFS number as featureId; origins=zipcode does not, so postcodes
// are mapped to municipalities through the LINDAS municipality directory.

const MAX_RESULTS = 8;
const MAX_CACHE_ENTRIES = 2000;

const searchResponseSchema = z.object({
  results: z.array(
    z.object({
      attrs: z.object({
        origin: z.string(),
        label: z.string(),
        featureId: z.union([z.string(), z.number()]).nullish(),
      }),
    }),
  ),
});
type SearchResult = z.infer<typeof searchResponseSchema>['results'][number];

const identifyResponseSchema = z.object({
  results: z.array(
    z.object({
      attributes: z.looseObject({
        gde_nr: z.number().nullish(),
        jahr: z.number().nullish(),
        is_current_jahr: z.boolean().nullish(),
      }),
    }),
  ),
});

export interface MunicipalityLookup {
  byId: Map<number, MunicipalityRef>;
  byPostalCode: Map<string, MunicipalityRef[]>;
}

export interface ParsedQuery {
  postalCode: string | null;
  place: string | null;
}

/** Splits "5070 Frick" into the postcode digits and the place name. */
export function parseQuery(query: string): ParsedQuery {
  const postalCode = query.match(/\b\d{1,4}\b/)?.[0] ?? null;
  const place = query.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
  return { postalCode, place: place.length >= 2 ? place : null };
}

export class GeocodingService {
  private readonly cache: KeyedCache<LocationSuggestion[]>;
  private readonly config: Config;
  private readonly lookup: () => Promise<MunicipalityLookup>;

  constructor(config: Config, lookup: () => Promise<MunicipalityLookup>) {
    this.config = config;
    this.lookup = lookup;
    this.cache = new KeyedCache(config.GEOCODING_TTL_SECONDS * 1000, MAX_CACHE_ENTRIES);
  }

  async search(query: string): Promise<LocationSuggestion[]> {
    const key = query.toLowerCase();
    const cached = this.cache.get(key);
    if (cached) return cached;

    const { postalCode, place } = parseQuery(query);
    const [byPostalCode, byPlace, directory] = await Promise.all([
      postalCode ? this.request(postalCode, 'zipcode') : [],
      place ? this.request(place, 'gg25') : [],
      this.lookup(),
    ]);
    const suggestions = mergeSuggestions(
      byPostalCode.flatMap((r) => fromPostalCode(r, directory)),
      byPlace.flatMap((r) => fromMunicipality(r, directory)),
    );
    this.cache.set(key, suggestions);
    return suggestions;
  }

  /** The municipality at a WGS84 coordinate, or null outside Switzerland. */
  async reverse(lat: number, lng: number): Promise<MunicipalityRef | null> {
    const url = new URL(this.config.IDENTIFY_URL);
    url.search = new URLSearchParams({
      geometryType: 'esriGeometryPoint',
      geometry: `${lng},${lat}`,
      sr: '4326',
      layers: 'all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill',
      tolerance: '0',
      returnGeometry: 'false',
    }).toString();
    const [body, directory] = await Promise.all([
      fetchJson(url.toString(), identifyResponseSchema, this.config.UPSTREAM_TIMEOUT_MS),
      this.lookup(),
    ]);
    const id = currentMunicipalityNumber(body.results.map((r) => r.attributes));
    return id === null ? null : (directory.byId.get(id) ?? null);
  }

  private async request(searchText: string, origins: 'zipcode' | 'gg25'): Promise<SearchResult[]> {
    const url = new URL(this.config.GEOCODING_URL);
    url.search = new URLSearchParams({
      searchText,
      type: 'locations',
      origins,
      limit: String(MAX_RESULTS),
    }).toString();
    const body = await fetchJson(
      url.toString(),
      searchResponseSchema,
      this.config.UPSTREAM_TIMEOUT_MS,
    );
    return body.results;
  }
}

/** identify returns one entry per historical state; the current one wins, else the latest. */
export function currentMunicipalityNumber(
  attributes: { gde_nr?: number | null; jahr?: number | null; is_current_jahr?: boolean | null }[],
): number | null {
  const withNumber = attributes.filter((a) => typeof a.gde_nr === 'number');
  const current =
    withNumber.find((a) => a.is_current_jahr) ??
    [...withNumber].sort((a, b) => (b.jahr ?? 0) - (a.jahr ?? 0))[0];
  return current?.gde_nr ?? null;
}

/** "<b>5070 - Frick</b>" → one suggestion per municipality using that postcode. */
export function fromPostalCode(
  { attrs }: SearchResult,
  directory: MunicipalityLookup,
): LocationSuggestion[] {
  const [postalCode = '', locality = ''] = stripTags(attrs.label).split(' - ');
  const municipalities = directory.byPostalCode.get(postalCode) ?? [];
  return municipalities.map((m) => ({
    label:
      municipalities.length === 1 && m.name.startsWith(locality)
        ? `${postalCode} ${m.name}`
        : `${postalCode} ${locality}, Gemeinde ${m.name}`,
    municipalityId: m.id,
    municipalityName: m.name,
    canton: m.canton,
    postalCode,
  }));
}

/**
 * "<b>Frick (AG)</b>" with featureId = BFS number. gg25 also lists lakes such as
 * "Zürichsee" (9051); they have no postcode and are skipped.
 */
export function fromMunicipality(
  { attrs }: SearchResult,
  directory: MunicipalityLookup,
): LocationSuggestion[] {
  const municipality = directory.byId.get(Number(attrs.featureId));
  if (!municipality || municipality.postalCodes.length === 0) return [];
  return [
    {
      label: `${municipality.name} (${municipality.canton})`.replace(
        `(${municipality.canton}) (${municipality.canton})`,
        `(${municipality.canton})`,
      ),
      municipalityId: municipality.id,
      municipalityName: municipality.name,
      canton: municipality.canton,
      postalCode: null,
    },
  ];
}

/** Postcode hits first, then municipalities; one entry per label. */
export function mergeSuggestions(...lists: LocationSuggestion[][]): LocationSuggestion[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((s) => !seen.has(s.label) && seen.add(s.label))
    .slice(0, MAX_RESULTS);
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
