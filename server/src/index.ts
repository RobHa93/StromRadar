import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { ElcomService } from './services/elcomService.ts';
import { GeocodingService } from './services/geocodingService.ts';
import { GeoService } from './services/geoService.ts';
import { createSparqlClient } from './services/sparqlClient.ts';
import { logger } from './utils/logger.ts';

const config = loadConfig();
const elcom = new ElcomService(
  createSparqlClient(config.SPARQL_ENDPOINT, config.UPSTREAM_TIMEOUT_MS),
  config,
);
const geocoding = new GeocodingService(config, () => elcom.directory());
const app = createApp(config, { elcom, geo: new GeoService(), geocoding });

// Express 5 also calls this callback when listening fails (e.g. EADDRINUSE).
const server = app.listen(config.PORT, (error?: Error) => {
  if (error) {
    logger.error('server could not start', { port: config.PORT, error: error.message });
    process.exit(1);
  }
  logger.info('server started', { port: config.PORT });
  void elcom.warmUp();
});

// Docker sends SIGTERM on stop; finish open requests before exiting.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
  });
}
