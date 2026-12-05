import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type {
  CompareResponse,
  HistoryResponse,
  LocationsResponse,
  MetadataResponse,
  MunicipalityDetailResponse,
  TariffsResponse,
} from '@stromradar/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { ElcomService } from '../services/elcomService.ts';
import { GeocodingService } from '../services/geocodingService.ts';
import { GeoService } from '../services/geoService.ts';
import { fakeFetch } from '../testing/fakeFetch.ts';
import { fakeLindas } from '../testing/fakeLindas.ts';
import { UpstreamError } from '../utils/http.ts';

const config = loadConfig({
  NODE_ENV: 'test',
  STATIC_DIR: 'does-not-exist',
  RATE_LIMIT_PER_MINUTE: '1000',
});
const lindas = fakeLindas();
const elcom = new ElcomService(lindas, config, () => new Date('2026-12-05T12:00:00Z'));
const app = createApp(config, {
  elcom,
  geo: new GeoService(),
  geocoding: new GeocodingService(config, () => elcom.directory()),
});

let server: Server;
let base: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());
afterEach(() => vi.unstubAllGlobals());

async function get<T>(path: string): Promise<{ status: number; body: T }> {
  const response = await realFetch(`${base}${path}`);
  return { status: response.status, body: (await response.json()) as T };
}

describe('GET /api/metadata', () => {
  it('lists years with status, categories with H4 as default, and cantons', async () => {
    const { status, body } = await get<MetadataResponse>('/metadata');
    expect(status).toBe(200);
    expect(body.years).toEqual([
      { year: 2027, status: 'future' },
      { year: 2026, status: 'current' },
      { year: 2025, status: 'past' },
    ]);
    expect(body.defaultYear).toBe(2026);
    expect(body.defaultCategory).toBe('H4');
    expect(body.categories.map((c) => c.id)).toEqual(['H1', 'H4']);
    expect(body.cantons).toEqual([
      { id: 'AG', name: 'Aargau' },
      { id: 'BE', name: 'Bern' },
    ]);
    expect(body.sourceModified).toBe('2026-12-05');
  });
});

describe('GET /api/tariffs', () => {
  it('returns one weighted value per municipality with the ElCom colour scale', async () => {
    const { status, body } = await get<TariffsResponse>('/tariffs?year=2027&category=h4');
    expect(status).toBe(200);
    expect(body.geoYear).toBe(2026);
    expect(body.swissMedian).toBe(26.557);
    expect(body.cantonMedians).toEqual({ AG: 26.883 });
    expect(body.scale.thresholds).toHaveLength(4);
    expect(body.entries.find((e) => e.id === 4172)?.total).toBe(29.855);
    // 0.75 × 30 + 0.25 × 20
    const two = body.entries.find((e) => e.id === 9999);
    expect(two?.total).toBeCloseTo(27.5, 9);
    expect(two?.operatorCount).toBe(2);
  });

  it('rejects unknown years and invalid categories', async () => {
    expect((await get('/tariffs?year=2030&category=H4')).status).toBe(400);
    expect((await get('/tariffs?year=2027&category=X1')).status).toBe(400);
    expect((await get('/tariffs?year=2027&category=H9')).status).toBe(400);
  });

  it('issues one SPARQL query per year and category, not per request', async () => {
    const before = lindas.queries.filter((q) => q.includes('"2027"^^xsd:gYear')).length;
    await get('/tariffs?year=2027&category=H4');
    await get('/municipalities/4172?year=2027&category=H4');
    expect(lindas.queries.filter((q) => q.includes('"2027"^^xsd:gYear')).length).toBe(before);
  });
});

describe('GET /api/municipalities/:id', () => {
  it('returns components, operators, medians and the previous year', async () => {
    const { body } = await get<MunicipalityDetailResponse>(
      '/municipalities/4172?year=2027&category=H4',
    );
    expect(body.municipality).toEqual({
      id: 4172,
      name: 'Münchwilen (AG)',
      canton: 'AG',
      postalCodes: ['4333'],
    });
    expect(body.price).toEqual({
      total: 29.855,
      components: {
        energy: 10.37,
        gridusage: 14.95,
        charge: 0.942,
        aidfee: 2.3,
        meteringrate: 1.293,
      },
    });
    expect(body.medians).toEqual({ swiss: 26.557, canton: 26.883 });
    expect(body.previousYear).toEqual({ year: 2026, total: 27.9 });
    expect(body.operators[0]).toMatchObject({
      name: 'AEW Energie AG',
      coverage: 1,
      included: true,
    });
    expect(body.meta.stale).toBe(false);
  });

  it('lists every operator of a municipality with its share', async () => {
    const { body } = await get<MunicipalityDetailResponse>(
      '/municipalities/9999?year=2027&category=H4',
    );
    expect(body.operators.map((o) => [o.name, o.coverage])).toEqual([
      ['Werk A', 0.75],
      ['Werk B', 0.25],
    ]);
  });

  it('has no price for a municipality without tariff that year', async () => {
    const { status, body } = await get<MunicipalityDetailResponse>(
      '/municipalities/4163?year=2026&category=H4',
    );
    expect(status).toBe(200);
    expect(body.price).toBeNull();
    expect(body.operators).toEqual([]);
  });

  it('answers 404 for an unknown BFS number and 400 for an invalid one', async () => {
    expect((await get('/municipalities/1234?year=2027&category=H4')).status).toBe(404);
    expect((await get('/municipalities/abc?year=2027&category=H4')).status).toBe(400);
  });
});

describe('GET /api/municipalities/:id/history', () => {
  it('returns every published year, with gaps as null instead of invented values', async () => {
    const { body } = await get<HistoryResponse>('/municipalities/4172/history?category=H4');
    expect(body.points.map((p) => [p.year, p.price?.total ?? null, p.swissMedian])).toEqual([
      [2025, 30, 29],
      [2026, 27.9, 27.696],
      [2027, 29.855, 26.557],
    ]);
    expect(body.points[0]?.price?.components.meteringrate).toBeNull();

    const frick = await get<HistoryResponse>('/municipalities/4163/history?category=H4');
    expect(frick.body.points.map((p) => p.price?.total ?? null)).toEqual([null, null, 29.513]);
  });
});

describe('GET /api/tariffs/compare', () => {
  it('compares 2–4 municipalities with history', async () => {
    const { body } = await get<CompareResponse>(
      '/tariffs/compare?municipalities=4172,4163&year=2027&category=H4',
    );
    expect(
      body.items.map((i) => [i.tariff.municipality.name, i.tariff.price?.total, i.history.length]),
    ).toEqual([
      ['Münchwilen (AG)', 29.855, 3],
      ['Frick', 29.513, 3],
    ]);
  });

  it('requires two to four distinct municipalities', async () => {
    expect((await get('/tariffs/compare?municipalities=4172&year=2027&category=H4')).status).toBe(
      400,
    );
    expect(
      (await get('/tariffs/compare?municipalities=4172,4172&year=2027&category=H4')).status,
    ).toBe(400);
    expect(
      (await get('/tariffs/compare?municipalities=1,2,3,4,5&year=2027&category=H4')).status,
    ).toBe(400);
  });
});

describe('GET /api/locations', () => {
  it('maps postcodes and municipality names to BFS numbers', async () => {
    fakeFetch({
      'origins=zipcode': {
        body: {
          results: [
            { attrs: { origin: 'zipcode', label: '<b>5070 - Frick</b>', featureId: '3018' } },
          ],
        },
      },
      'origins=gg25': {
        body: {
          results: [
            { attrs: { origin: 'gg25', label: '<b>Frick (AG)</b>', featureId: '4163' } },
            { attrs: { origin: 'gg25', label: '<b>Zürichsee (ZH)</b>', featureId: '9051' } },
          ],
        },
      },
    });
    const { body } = await get<LocationsResponse>('/locations?q=5070%20Frick');
    expect(body.locations.map((l) => [l.label, l.municipalityId])).toEqual([
      ['5070 Frick', 4163],
      ['Frick (AG)', 4163],
    ]);
  });

  it('rejects input with special characters', async () => {
    expect((await get('/locations?q=%3Cscript%3E')).status).toBe(400);
  });
});

describe('GET /api/locations/reverse', () => {
  it('picks the current municipality state from identify', async () => {
    fakeFetch({
      identify: {
        body: {
          results: [
            { attributes: { gde_nr: 4163, jahr: 1850, is_current_jahr: false } },
            { attributes: { gde_nr: 4163, jahr: 2026, is_current_jahr: true } },
          ],
        },
      },
    });
    const { body } = await get<{ municipality: { id: number } | null }>(
      '/locations/reverse?lat=47.5&lng=8.01',
    );
    expect(body.municipality?.id).toBe(4163);
  });

  it('only accepts coordinates around Switzerland', async () => {
    expect((await get('/locations/reverse?lat=52.5&lng=13.4')).status).toBe(400);
  });
});

describe('GET /api/geo/municipalities', () => {
  it('serves the boundaries of the year before the tariff year as TopoJSON', async () => {
    const response = await realFetch(`${base}/geo/municipalities?year=2027`);
    expect(response.headers.get('x-geo-year')).toBe('2026');
    const topology = (await response.json()) as { type: string; objects: Record<string, unknown> };
    expect(topology.type).toBe('Topology');
    expect(Object.keys(topology.objects).sort()).toEqual(['cantons', 'lakes', 'municipalities']);
  });
});

describe('errors', () => {
  it('answers unknown API paths with the JSON error format', async () => {
    const { status, body } = await get<{ error: { code: string } }>('/nope');
    expect(status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('reports an unreachable source as 502 without internals', async () => {
    const failing = new ElcomService(
      { select: () => Promise.reject(new UpstreamError('LINDAS down')) },
      config,
    );
    const failingApp = createApp(config, {
      elcom: failing,
      geo: new GeoService(),
      geocoding: new GeocodingService(config, () => failing.directory()),
    });
    const failingServer = failingApp.listen(0);
    await new Promise((resolve) => failingServer.once('listening', resolve));
    const port = (failingServer.address() as AddressInfo).port;
    const response = await realFetch(`http://127.0.0.1:${port}/api/metadata`);
    const body = (await response.json()) as { error: { code: string; message: string } };
    failingServer.close();
    expect(response.status).toBe(502);
    expect(body.error.code).toBe('UPSTREAM_ERROR');
    expect(body.error.message).not.toContain('LINDAS down');
  });
});
