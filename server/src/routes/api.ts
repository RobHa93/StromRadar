import type {
  ClientConfig,
  CompareResponse,
  HistoryResponse,
  LocationsResponse,
  MetadataResponse,
  MunicipalitiesResponse,
  MunicipalityDetailResponse,
  ReverseLocationResponse,
  TariffsResponse,
} from '@stromradar/shared';
import { Router, type Response } from 'express';
import { z } from 'zod';
import type { Config } from '../config.ts';
import type { ElcomService } from '../services/elcomService.ts';
import type { GeocodingService } from '../services/geocodingService.ts';
import type { GeoService } from '../services/geoService.ts';

// Request parameters are validated here; services receive only checked values.

const year = z.coerce.number().int().min(2000).max(2100);
const category = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[HC]\d{1,2}$/, 'Kategorie wie H4 oder C2 erwartet');
const bfsNumber = z.number().int().min(1).max(99_999);
const municipalityId = z.coerce.number().pipe(bfsNumber);
const canton = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Kantonskürzel wie AG erwartet');

const locationQuery = z.object({
  q: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(
      /^[\p{L}\p{N}\s.'’()-]+$/u,
      "Nur Buchstaben, Ziffern, Leerzeichen und . ' - ( ) erlaubt",
    ),
});
const reverseQuery = z.object({
  lat: z.coerce.number().min(45.5).max(48),
  lng: z.coerce.number().min(5.8).max(10.6),
});
const tariffQuery = z.object({ year, category });
const municipalitiesQuery = z.object({ year, canton: canton.optional() });
const historyQuery = z.object({ category });
const compareQuery = z.object({
  year,
  category,
  municipalities: z
    .string()
    .transform((value) => [...new Set(value.split(',').map((part) => Number(part.trim())))])
    .pipe(z.array(bfsNumber).min(2, 'Mindestens 2 Gemeinden').max(4, 'Höchstens 4 Gemeinden')),
});
const geoQuery = z.object({ year });
const idParams = z.object({ id: municipalityId });

interface Dependencies {
  config: Config;
  elcom: ElcomService;
  geo: GeoService;
  geocoding: GeocodingService;
}

const HOUR = 3600;

/** Tariff data changes at most daily; browsers and proxies may keep it briefly. */
function cacheFor(res: Response, seconds: number) {
  res.set('Cache-Control', `public, max-age=${seconds}`);
}

export function createApiRouter({ config, elcom, geo, geocoding }: Dependencies): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok', data: elcom.freshness() });
  });

  router.get('/config', (_req, res) => {
    const body: ClientConfig = {
      tiles: {
        url: config.TILE_URL,
        attribution: config.TILE_ATTRIBUTION,
        maxZoom: config.TILE_MAX_ZOOM,
      },
    };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/metadata', async (_req, res) => {
    const body: MetadataResponse = await elcom.metadata();
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/locations', async (req, res) => {
    const { q } = locationQuery.parse(req.query);
    const body: LocationsResponse = { locations: await geocoding.search(q) };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/locations/reverse', async (req, res) => {
    const { lat, lng } = reverseQuery.parse(req.query);
    const body: ReverseLocationResponse = { municipality: await geocoding.reverse(lat, lng) };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.get('/municipalities', async (req, res) => {
    const query = municipalitiesQuery.parse(req.query);
    const { list, meta } = await elcom.municipalities(query.year, query.canton);
    const body: MunicipalitiesResponse = { year: query.year, municipalities: list, meta };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/municipalities/:id', async (req, res) => {
    const { id } = idParams.parse(req.params);
    const query = tariffQuery.parse(req.query);
    const { tariff, meta } = await elcom.municipalityTariff(id, query.year, query.category);
    const body: MunicipalityDetailResponse = { ...tariff, meta };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/municipalities/:id/history', async (req, res) => {
    const { id } = idParams.parse(req.params);
    const query = historyQuery.parse(req.query);
    const [municipality, { points, meta }] = await Promise.all([
      elcom.municipality(id),
      elcom.history(id, query.category),
    ]);
    const body: HistoryResponse = { municipality, category: query.category, points, meta };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/tariffs', async (req, res) => {
    const query = tariffQuery.parse(req.query);
    const data = await elcom.tariffs(query.year, query.category);
    const body: TariffsResponse = { ...data, geoYear: geo.yearFor(query.year) };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/tariffs/compare', async (req, res) => {
    const query = compareQuery.parse(req.query);
    const { items, meta } = await elcom.compare(query.municipalities, query.year, query.category);
    const body: CompareResponse = { year: query.year, category: query.category, items, meta };
    cacheFor(res, HOUR);
    res.json(body);
  });

  router.get('/geo/municipalities', async (req, res) => {
    const query = geoQuery.parse(req.query);
    const geoYear = geo.yearFor(query.year);
    const topology = await geo.topology(geoYear);
    res
      .set('Cache-Control', `public, max-age=${config.GEO_TTL_SECONDS}`)
      .set('X-Geo-Year', String(geoYear))
      .type('application/json')
      .send(topology);
  });

  return router;
}
