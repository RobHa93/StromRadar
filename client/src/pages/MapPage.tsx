import type { LocationSuggestion, MapEntry } from '@stromradar/shared';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AppHeader } from '../components/Layout';
import { SourceNote } from '../components/SourceNote';
import { ErrorState, FetchedAt, Skeleton, StaleNotice } from '../components/States';
import { ChoroplethMap } from '../features/map/ChoroplethMap';
import { Legend } from '../features/map/Legend';
import { SCALE_COLORS } from '../features/map/scale';
import { MunicipalitySummary } from '../features/map/MunicipalitySummary';
import { useGeoData } from '../features/map/useGeoData';
import { SearchBox } from '../features/search/SearchBox';
import { Select, SelectionControls } from '../features/selection/SelectionControls';
import { useSelection } from '../features/selection/useSelection';
import { missingInput, useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { formatRpValue } from '../utils/format';
import { DEFAULT_CLIENT_CONFIG } from './clientConfig';

const CANTON_PARAM = 'kanton';
const MUNICIPALITY_PARAM = 'gemeinde';

export function MapPage() {
  const { metadata, selection, setYear, setCategory } = useSelection();
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);
  const config = useAsync('config', api.config).data ?? DEFAULT_CLIENT_CONFIG;

  const canton = params.get(CANTON_PARAM)?.toUpperCase() ?? null;
  const selectedId = Number(params.get(MUNICIPALITY_PARAM)) || null;

  const tariffs = useAsync(
    selection ? `tariffs:${selection.year}:${selection.category}` : null,
    () => (selection ? api.tariffs(selection.year, selection.category) : missingInput()),
  );
  const geo = useGeoData(selection?.year ?? null);
  const entries = useMemo(
    () => new Map(tariffs.data?.entries.map((e) => [e.id, e])),
    [tariffs.data],
  );

  useEffect(() => {
    document.title = 'Strompreiskarte der Schweiz: StromRadar';
  }, []);

  const setParam = (key: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: key !== MUNICIPALITY_PARAM },
    );
  const select = (id: number | null) => {
    setParam(MUNICIPALITY_PARAM, id === null ? null : String(id));
    if (id !== null) setSheetOpen(true);
  };
  const searchPlace = (location: LocationSuggestion) => select(location.municipalityId);

  const visible = useMemo(
    () => (tariffs.data?.entries ?? []).filter((e) => !canton || e.canton === canton),
    [tariffs.data, canton],
  );

  const panel = metadata.data && selection && (
    <div className="space-y-5">
      <SelectionControls
        metadata={metadata.data}
        year={selection.year}
        category={selection.category}
        onYearChange={setYear}
        onCategoryChange={setCategory}
      />
      <Select
        label="Kanton"
        value={canton ?? ''}
        onChange={(value) => setParam(CANTON_PARAM, value || null)}
      >
        <option value="">Ganze Schweiz</option>
        {metadata.data.cantons.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.id})
          </option>
        ))}
      </Select>

      <StaleNotice meta={tariffs.data?.meta} />

      {selectedId !== null && (
        <MunicipalitySummary
          key={selectedId}
          id={selectedId}
          year={selection.year}
          category={selection.category}
          components={metadata.data.components}
          onClose={() => select(null)}
        />
      )}

      {tariffs.error && <ErrorState onRetry={tariffs.reload} detail={tariffs.error.message} />}
      {tariffs.loading && <Skeleton className="h-40" />}
      {tariffs.data && (
        <>
          <Legend scale={tariffs.data.scale} />
          <Extremes
            entries={visible}
            canton={canton}
            cantonMedian={canton ? (tariffs.data.cantonMedians[canton] ?? null) : null}
            onSelect={select}
          />
          <p className="text-xs text-ink-muted">
            <FetchedAt meta={tariffs.data.meta} />. Gemeindegrenzen Stand {tariffs.data.geoYear}.
          </p>
        </>
      )}
    </div>
  );

  return (
    <div className="h-dvh lg:flex">
      <aside className="contents lg:flex lg:w-[26rem] lg:shrink-0 lg:flex-col lg:border-r lg:border-line lg:bg-paper">
        {/* Mobile: floating over the map. Desktop: top of the side panel. */}
        <div className="fixed inset-x-3 top-3 z-[1100] lg:static lg:px-5 lg:pb-3">
          <AppHeader className="hidden lg:flex" />
          <SearchBox onSelect={searchPlace} size="compact" />
        </div>

        {/* Mobile: bottom sheet. Desktop: rest of the side panel. */}
        <section
          aria-label="Filter und Gemeindeinformationen"
          className={`fixed inset-x-0 bottom-0 z-[1100] flex flex-col rounded-t-3xl bg-paper shadow-[0_-8px_24px_rgba(27,42,48,0.14)] transition-[height] duration-300 lg:static lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:shadow-none ${
            sheetOpen ? 'h-[78dvh]' : 'h-28'
          }`}
        >
          <button
            type="button"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((open) => !open)}
            className="flex shrink-0 flex-col items-center gap-1 pt-2 pb-1 text-xs font-medium text-ink-muted lg:hidden"
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-line" />
            <span className="inline-flex items-center gap-1">
              {sheetOpen ? (
                <ChevronDown aria-hidden className="size-4" />
              ) : (
                <ChevronUp aria-hidden className="size-4" />
              )}
              {sheetOpen ? 'Mehr Karte zeigen' : 'Filter und Details'}
            </span>
          </button>
          {!sheetOpen && tariffs.data && (
            <div className="px-5 lg:hidden">
              <div aria-hidden className="flex h-2 overflow-hidden rounded-full">
                {SCALE_COLORS.map((c) => (
                  <span key={c} className="flex-1" style={{ background: c }} />
                ))}
              </div>
              <p className="mt-1 flex justify-between text-xs text-ink-muted">
                <span>günstiger</span>
                <span>
                  Median{' '}
                  {tariffs.data.swissMedian !== null && formatRpValue(tariffs.data.swissMedian)}{' '}
                  Rp./kWh
                </span>
                <span>teurer</span>
              </p>
            </div>
          )}
          <div
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-6 lg:block lg:pt-1 ${sheetOpen ? '' : 'hidden'}`}
          >
            {metadata.error ? (
              <ErrorState
                message="Die Tarifdaten sind momentan nicht erreichbar."
                onRetry={metadata.reload}
              />
            ) : (
              (panel ?? <Skeleton className="h-64" />)
            )}
            <SourceNote className="mt-6" sourceModified={metadata.data?.sourceModified} />
          </div>
        </section>
      </aside>

      <main
        aria-label="Karte"
        className="fixed inset-x-0 top-0 bottom-24 lg:static lg:h-full lg:flex-1"
      >
        {geo.data && tariffs.data ? (
          <ChoroplethMap
            geo={geo.data}
            entries={entries}
            scale={tariffs.data.scale}
            selectedId={selectedId}
            canton={canton}
            onSelect={select}
            tiles={config.tiles}
          />
        ) : geo.error || tariffs.error ? (
          <div className="grid h-full place-items-center p-6">
            <ErrorState
              message="Die Karte konnte nicht geladen werden."
              onRetry={() => (geo.error ? geo.reload() : tariffs.reload())}
            />
          </div>
        ) : (
          <div className="grid h-full place-items-center bg-paper">
            <p className="animate-pulse text-sm text-ink-muted">Karte wird geladen</p>
          </div>
        )}
      </main>
    </div>
  );
}

/** The three cheapest and most expensive municipalities in the current view. */
function Extremes({
  entries,
  canton,
  cantonMedian,
  onSelect,
}: {
  entries: MapEntry[];
  canton: string | null;
  cantonMedian: number | null;
  onSelect: (id: number) => void;
}) {
  if (entries.length === 0) return null;
  const sorted = [...entries].sort((a, b) => a.total - b.total);
  const groups = [
    { title: 'Am günstigsten', items: sorted.slice(0, 3) },
    { title: 'Am teuersten', items: sorted.slice(-3).reverse() },
  ];
  return (
    <div>
      <p className="mb-2 text-sm">
        <span className="font-semibold">{entries.length.toLocaleString('de-CH')} Gemeinden</span>
        <span className="text-ink-muted">
          {canton ? ` im Kanton ${canton}` : ' in der Schweiz'}
          {cantonMedian !== null && `, Kantonsmedian ${formatRpValue(cantonMedian)} Rp./kWh`}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="mb-1 text-xs font-medium text-ink-muted">{group.title}</h3>
            <ol className="space-y-0.5">
              {group.items.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(entry.id)}
                    className="flex w-full items-baseline justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-surface"
                  >
                    <span className="truncate">{entry.name}</span>
                    <span className="shrink-0 font-medium">{formatRpValue(entry.total)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
