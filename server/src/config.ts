import { z } from 'zod';

const seconds = (fallback: number) => z.coerce.number().int().positive().default(fallback);
const DAY = 24 * 60 * 60;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  STATIC_DIR: z.string().default('client/dist'),

  // lindas-cached.cluster.ldbar.ch redirects here (docs/API-RESEARCH.md, 2).
  SPARQL_ENDPOINT: z.url().default('https://cached.lindas.admin.ch/query'),
  GEOCODING_URL: z.url().default('https://api3.geo.admin.ch/rest/services/ech/SearchServer'),
  IDENTIFY_URL: z.url().default('https://api3.geo.admin.ch/rest/services/api/MapServer/identify'),

  TARIFF_TTL_SECONDS: seconds(DAY),
  HISTORY_TTL_SECONDS: seconds(7 * DAY),
  METADATA_TTL_SECONDS: seconds(DAY),
  GEO_TTL_SECONDS: seconds(7 * DAY),
  GEOCODING_TTL_SECONDS: seconds(DAY),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),

  TILE_URL: z
    .string()
    .default(
      'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg',
    ),
  TILE_ATTRIBUTION: z
    .string()
    .default(
      '&copy; <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>',
    ),
  TILE_MAX_ZOOM: z.coerce.number().int().min(1).max(22).default(18),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
