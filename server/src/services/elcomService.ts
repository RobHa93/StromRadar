import type {
  Canton,
  Category,
  CompareItem,
  DataMeta,
  HistoryPoint,
  MapEntry,
  MetadataResponse,
  MunicipalityRef,
  MunicipalityTariff,
  TariffsResponse,
} from '@stromradar/shared';
import { CachedResource, type Snapshot } from '../cache/cachedResource.ts';
import { KeyedResource } from '../cache/keyedResource.ts';
import type { Config } from '../config.ts';
import {
  aggregateByMunicipality,
  colorScale,
  toOperatorTariff,
  weightedPrice,
  type AggregatedMunicipality,
} from '../domain/aggregate.ts';
import { CoverageIndex } from '../domain/coverage.ts';
import {
  COMPONENTS,
  DEFAULT_CATEGORY,
  defaultYear,
  toCategories,
  toYearInfos,
} from '../domain/metadata.ts';
import { toOperatorRows, type OperatorRow } from '../domain/tariffRows.ts';
import { queries } from '../queries/elcom.ts';
import { InvalidRequestError, NotFoundError } from '../utils/errors.ts';
import { errorMessage, logger } from '../utils/logger.ts';
import { decimal, iriId, text, type Binding, type SparqlClient } from './sparqlClient.ts';

interface Metadata {
  years: number[];
  categories: Category[];
  /** BFS canton number → canton */
  cantons: Map<string, Canton>;
  sourceModified: string | null;
  /** "year|category" → Rp./kWh */
  swissMedians: Map<string, number>;
}

interface Directory {
  byId: Map<number, MunicipalityRef>;
  byPostalCode: Map<string, MunicipalityRef[]>;
}

interface TariffSnapshot {
  rows: OperatorRow[];
  /** Municipality values, computed once per snapshot and coverage version. */
  aggregated?: { coverage: CoverageIndex; byMunicipality: Map<number, AggregatedMunicipality> };
}

/** year → canton abbreviation → Rp./kWh */
type CantonMedians = Map<number, Record<string, number>>;

const MAX_SNAPSHOTS = 60;
const MAX_HISTORIES = 1000;

/** Loads, caches and combines the ElCom data from LINDAS. */
export class ElcomService {
  private readonly sparql: SparqlClient;
  private readonly config: Config;
  private readonly now: () => Date;

  private readonly metadataResource: CachedResource<Metadata>;
  private readonly directoryResource: CachedResource<Directory>;
  private readonly coverageResource: CachedResource<CoverageIndex>;
  private readonly cantonMedianResources: KeyedResource<Binding[]>;
  private readonly snapshotResources: KeyedResource<TariffSnapshot>;
  private readonly historyResources: KeyedResource<OperatorRow[]>;

  constructor(sparql: SparqlClient, config: Config, now: () => Date = () => new Date()) {
    this.sparql = sparql;
    this.config = config;
    this.now = now;

    const metadataTtl = config.METADATA_TTL_SECONDS * 1000;
    const logFailure = (resource: string) => (error: unknown) =>
      logger.warn('refresh failed', { resource, error: errorMessage(error) });
    const logKeyedFailure = (resource: string) => (key: string, error: unknown) =>
      logger.warn('refresh failed', { resource, key, error: errorMessage(error) });

    this.metadataResource = new CachedResource(
      () => this.loadMetadata(),
      metadataTtl,
      logFailure('metadata'),
    );
    this.directoryResource = new CachedResource(
      () => this.loadDirectory(),
      metadataTtl,
      logFailure('municipalities'),
    );
    this.coverageResource = new CachedResource(
      () => this.loadCoverage(),
      metadataTtl,
      logFailure('coverage'),
    );
    this.cantonMedianResources = new KeyedResource(30, logKeyedFailure('canton-medians'));
    this.snapshotResources = new KeyedResource(MAX_SNAPSHOTS, logKeyedFailure('tariffs'));
    this.historyResources = new KeyedResource(MAX_HISTORIES, logKeyedFailure('history'));
  }

  /** Loads the data every page needs, so the first visitor does not wait for it. */
  async warmUp(): Promise<void> {
    try {
      const { value: metadata } = await this.metadataResource.get();
      await Promise.all([this.directoryResource.get(), this.coverageResource.get()]);
      const year = defaultYear(metadata.years, this.currentYear());
      if (year !== undefined) await this.tariffs(year, DEFAULT_CATEGORY);
      logger.info('data loaded', { years: metadata.years.length });
    } catch (error) {
      logger.error('initial data load failed', { error: errorMessage(error) });
    }
  }

  freshness() {
    const at = (snapshot: Snapshot<unknown> | undefined) =>
      snapshot ? { fetchedAt: snapshot.fetchedAt.toISOString(), stale: snapshot.stale } : null;
    return {
      metadata: at(this.metadataResource.peek()),
      municipalities: at(this.directoryResource.peek()),
      coverage: at(this.coverageResource.peek()),
      cachedTariffSnapshots: this.snapshotResources.size,
    };
  }

  // --- Public API -----------------------------------------------------------------------

  async metadata(): Promise<MetadataResponse> {
    const snapshot = await this.metadataResource.get();
    const { years, categories, cantons, sourceModified } = snapshot.value;
    const currentYear = this.currentYear();
    return {
      years: toYearInfos(years, currentYear),
      defaultYear: defaultYear(years, currentYear) ?? currentYear,
      categories,
      defaultCategory: categories.some((c) => c.id === DEFAULT_CATEGORY)
        ? DEFAULT_CATEGORY
        : (categories[0]?.id ?? DEFAULT_CATEGORY),
      components: COMPONENTS,
      cantons: [...cantons.values()].sort((a, b) => a.id.localeCompare(b.id)),
      sourceModified,
      meta: toMeta(snapshot),
    };
  }

  /** Throws InvalidRequestError for a year or category the source does not have. */
  async assertAvailable(year: number | undefined, category: string): Promise<void> {
    const { value } = await this.metadataResource.get();
    if (year !== undefined && !value.years.includes(year)) {
      throw new InvalidRequestError(
        `Für ${year} sind keine Tarife veröffentlicht. Verfügbar: ${Math.min(...value.years)}–${Math.max(...value.years)}.`,
      );
    }
    if (!value.categories.some((c) => c.id === category)) {
      throw new InvalidRequestError(`Unbekannte Verbrauchskategorie: ${category}.`);
    }
  }

  async directory(): Promise<Directory> {
    return (await this.directoryResource.get()).value;
  }

  async municipality(id: number): Promise<MunicipalityRef> {
    const found = (await this.directory()).byId.get(id);
    if (!found) throw new NotFoundError(`Gemeinde ${id} ist nicht bekannt.`);
    return found;
  }

  /** Municipalities with a published tariff in `year`, optionally of one canton. */
  async municipalities(
    year: number,
    canton?: string,
  ): Promise<{ list: MunicipalityRef[]; meta: DataMeta }> {
    await this.assertAvailable(year, DEFAULT_CATEGORY);
    const [aggregated, directory] = await Promise.all([
      this.aggregated(year, DEFAULT_CATEGORY),
      this.directory(),
    ]);
    const list = [...aggregated.byMunicipality.keys()]
      .map((id) => directory.byId.get(id))
      .filter((m): m is MunicipalityRef => !!m && (!canton || m.canton === canton))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { list, meta: aggregated.meta };
  }

  /** Data for the choropleth map: one value per municipality plus medians and colour scale. */
  async tariffs(year: number, category: string): Promise<Omit<TariffsResponse, 'geoYear'>> {
    await this.assertAvailable(year, category);
    const [aggregated, directory, metadata, cantonMedians] = await Promise.all([
      this.aggregated(year, category),
      this.directory(),
      this.metadataResource.get(),
      this.cantonMedians(category),
    ]);

    const entries: MapEntry[] = [];
    for (const [id, municipality] of aggregated.byMunicipality) {
      const ref = directory.byId.get(id);
      if (!municipality.price || !ref) continue;
      entries.push({
        id,
        name: ref.name,
        canton: ref.canton,
        total: municipality.price.total,
        operatorCount: municipality.operators.filter((o) => o.included).length,
      });
    }

    const swissMedian = metadata.value.swissMedians.get(`${year}|${category}`) ?? null;
    return {
      year,
      category,
      entries,
      swissMedian,
      cantonMedians: cantonMedians.get(year) ?? {},
      scale: colorScale(
        swissMedian,
        entries.map((e) => e.total),
      ),
      meta: aggregated.meta,
    };
  }

  /** Municipality value, all operators and comparison values for one year. */
  async municipalityTariff(
    id: number,
    year: number,
    category: string,
  ): Promise<{ tariff: MunicipalityTariff; meta: DataMeta }> {
    await this.assertAvailable(year, category);
    const municipality = await this.municipality(id);
    const { value: metadata } = await this.metadataResource.get();
    const previous = metadata.years.includes(year - 1) ? year - 1 : null;

    const [current, before, cantonMedians] = await Promise.all([
      this.aggregated(year, category),
      previous === null ? null : this.aggregated(previous, category),
      this.cantonMedians(category),
    ]);
    const own = current.byMunicipality.get(id);
    const previousTotal = before?.byMunicipality.get(id)?.price?.total;

    return {
      tariff: {
        municipality,
        year,
        category,
        price: own?.price ?? null,
        operators: own?.operators ?? [],
        medians: {
          swiss: metadata.swissMedians.get(`${year}|${category}`) ?? null,
          canton: cantonMedians.get(year)?.[municipality.canton] ?? null,
        },
        previousYear:
          previous !== null && previousTotal !== undefined
            ? { year: previous, total: previousTotal }
            : null,
      },
      meta: mergeMeta(current.meta, before?.meta),
    };
  }

  /**
   * One point per published year. Past years come from the per-municipality history query
   * (long TTL); the current and future years from the yearly snapshots (short TTL), so a
   * correction of this year's tariffs shows up within a day.
   */
  async history(id: number, category: string): Promise<{ points: HistoryPoint[]; meta: DataMeta }> {
    await this.assertAvailable(undefined, category);
    const municipality = await this.municipality(id);
    const currentYear = this.currentYear();
    const [{ value: metadata }, historySnapshot, coverage, cantonMedians] = await Promise.all([
      this.metadataResource.get(),
      this.historyResources.get(
        `${id}|${category}`,
        async () =>
          toOperatorRows(await this.sparql.select(queries.municipalityHistory(id, category))),
        this.config.HISTORY_TTL_SECONDS * 1000,
      ),
      this.coverageResource.get(),
      this.cantonMedians(category),
    ]);

    const recentYears = metadata.years.filter((year) => year >= currentYear);
    const recent = await Promise.all(recentYears.map((year) => this.aggregated(year, category)));
    const recentByYear = new Map(recentYears.map((year, i) => [year, recent[i]]));

    const points = [...metadata.years]
      .sort((a, b) => a - b)
      .map((year): HistoryPoint => {
        const fromSnapshot = recentByYear.get(year);
        const price = fromSnapshot
          ? (fromSnapshot.byMunicipality.get(id)?.price ?? null)
          : weightedPrice(
              historySnapshot.value
                .filter((row) => row.year === year)
                .map((row) => toOperatorTariff(row, coverage.value)),
            );
        return {
          year,
          price,
          swissMedian: metadata.swissMedians.get(`${year}|${category}`) ?? null,
          cantonMedian: cantonMedians.get(year)?.[municipality.canton] ?? null,
        };
      });

    return { points, meta: mergeMeta(toMeta(historySnapshot), ...recent.map((r) => r.meta)) };
  }

  async compare(
    ids: number[],
    year: number,
    category: string,
  ): Promise<{ items: CompareItem[]; meta: DataMeta }> {
    const results = await Promise.all(
      ids.map(async (id) => {
        const [tariff, history] = await Promise.all([
          this.municipalityTariff(id, year, category),
          this.history(id, category),
        ]);
        return {
          item: { tariff: tariff.tariff, history: history.points },
          metas: [tariff.meta, history.meta],
        };
      }),
    );
    return {
      items: results.map((r) => r.item),
      meta: mergeMeta(...results.flatMap((r) => r.metas)),
    };
  }

  // --- Loading --------------------------------------------------------------------------

  private currentYear(): number {
    return this.now().getFullYear();
  }

  private async aggregated(
    year: number,
    category: string,
  ): Promise<{ byMunicipality: Map<number, AggregatedMunicipality>; meta: DataMeta }> {
    const ttlSeconds =
      year < this.currentYear() ? this.config.HISTORY_TTL_SECONDS : this.config.TARIFF_TTL_SECONDS;
    const [snapshot, coverage] = await Promise.all([
      this.snapshotResources.get(
        `${year}|${category}`,
        async () => ({
          rows: toOperatorRows(await this.sparql.select(queries.tariffs(year, category)), year),
        }),
        ttlSeconds * 1000,
      ),
      this.coverageResource.get(),
    ]);

    const tariffs = snapshot.value;
    if (tariffs.aggregated?.coverage !== coverage.value) {
      tariffs.aggregated = {
        coverage: coverage.value,
        byMunicipality: aggregateByMunicipality(tariffs.rows, coverage.value),
      };
    }
    return { byMunicipality: tariffs.aggregated.byMunicipality, meta: toMeta(snapshot) };
  }

  private async cantonMedians(category: string): Promise<CantonMedians> {
    const [{ value: metadata }, snapshot] = await Promise.all([
      this.metadataResource.get(),
      this.cantonMedianResources.get(
        category,
        () => this.sparql.select(queries.cantonMedians(category)),
        this.config.METADATA_TTL_SECONDS * 1000,
      ),
    ]);
    const result: CantonMedians = new Map();
    for (const binding of snapshot.value) {
      const year = decimal(binding, 'period');
      const canton = metadata.cantons.get(iriId(binding, 'canton') ?? '');
      const total = decimal(binding, 'total');
      if (year === null || !canton || total === null) continue;
      const byCanton = result.get(year) ?? {};
      byCanton[canton.id] = total;
      result.set(year, byCanton);
    }
    return result;
  }

  private async loadMetadata(): Promise<Metadata> {
    const [years, categories, cantons, modified, medians] = await Promise.all([
      this.sparql.select(queries.years()),
      this.sparql.select(queries.categories()),
      this.sparql.select(queries.cantons()),
      this.sparql.select(queries.sourceModified()),
      this.sparql.select(queries.swissMedians()),
    ]);

    const cantonMap = new Map<string, Canton>();
    for (const binding of cantons) {
      const number = iriId(binding, 'canton');
      const id = text(binding, 'abbreviation');
      if (number && id && /^[A-Z]{2}$/.test(id) && !cantonMap.has(number)) {
        cantonMap.set(number, { id, name: text(binding, 'name') ?? id });
      }
    }

    const swissMedians = new Map<string, number>();
    for (const binding of medians) {
      const year = decimal(binding, 'period');
      const category = iriId(binding, 'category');
      const total = decimal(binding, 'total');
      if (year !== null && category && total !== null)
        swissMedians.set(`${year}|${category}`, total);
    }

    const yearList = years
      .map((b) => decimal(b, 'period'))
      .filter((y): y is number => y !== null && Number.isInteger(y));
    if (yearList.length === 0) throw new Error('LINDAS returned no tariff years');

    return {
      years: [...new Set(yearList)].sort((a, b) => a - b),
      categories: toCategories(categories),
      cantons: cantonMap,
      sourceModified: modified[0] ? (text(modified[0], 'modified')?.slice(0, 10) ?? null) : null,
      swissMedians,
    };
  }

  private async loadDirectory(): Promise<Directory> {
    const bindings = await this.sparql.select(queries.municipalities());
    const byId = new Map<number, MunicipalityRef>();
    const byPostalCode = new Map<string, MunicipalityRef[]>();
    for (const binding of bindings) {
      const id = decimal(binding, 'id');
      const name = text(binding, 'name');
      const canton = text(binding, 'canton');
      if (id === null || !Number.isInteger(id) || !name || !canton || byId.has(id)) continue;
      const postalCodes = (text(binding, 'postalCodes') ?? '')
        .split(' ')
        .filter((code) => /^\d{4}$/.test(code))
        .sort();
      const ref: MunicipalityRef = { id, name, canton, postalCodes };
      byId.set(id, ref);
      for (const code of postalCodes) {
        byPostalCode.set(code, [...(byPostalCode.get(code) ?? []), ref]);
      }
    }
    if (byId.size === 0) throw new Error('LINDAS returned no municipalities');
    return { byId, byPostalCode };
  }

  private async loadCoverage(): Promise<CoverageIndex> {
    const bindings = await this.sparql.select(queries.coverage());
    const entries = bindings.flatMap((binding) => {
      const year = decimal(binding, 'year');
      const municipalityId = Number(iriId(binding, 'municipality'));
      const operatorId = iriId(binding, 'operator');
      const ratio = decimal(binding, 'coverageRatio');
      return year !== null && Number.isInteger(municipalityId) && operatorId && ratio !== null
        ? [{ year, municipalityId, operatorId, ratio }]
        : [];
    });
    return new CoverageIndex(entries);
  }
}

function toMeta(snapshot: Snapshot<unknown>): DataMeta {
  return { fetchedAt: snapshot.fetchedAt.toISOString(), stale: snapshot.stale };
}

/** Oldest fetch time and stale if any part is stale. */
function mergeMeta(...metas: (DataMeta | undefined | null)[]): DataMeta {
  const present = metas.filter((m): m is DataMeta => !!m);
  const fetchedAt = present.map((m) => m.fetchedAt).sort()[0] ?? new Date(0).toISOString();
  return { fetchedAt, stale: present.some((m) => m.stale) };
}
