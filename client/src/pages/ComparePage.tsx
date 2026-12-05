import {
  annualCostChf,
  monthlyCostChf,
  type CompareResponse,
  type MetadataResponse,
} from '@stromradar/shared';
import { Check, Link2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageShell } from '../components/Layout';
import { EmptyState, ErrorState, FetchedAt, Skeleton, StaleNotice } from '../components/States';
import { CostCalculator } from '../features/calculator/CostCalculator';
import {
  MAX_MUNICIPALITIES,
  MIN_MUNICIPALITIES,
  MUNICIPALITIES_PARAM,
  parseIds,
  rankByPrice,
} from '../features/comparison/comparison';
import { SearchBox } from '../features/search/SearchBox';
import { SelectionControls } from '../features/selection/SelectionControls';
import { linkWith, useSelection } from '../features/selection/useSelection';
import { HistoryChart } from '../features/tariffs/HistoryChart';
import { compositionParts } from '../features/tariffs/PriceComposition';
import { COMPONENT_COLORS, SERIES_COLORS } from '../features/tariffs/palette';
import { missingInput, useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { formatChf, formatChfDelta, formatPercentDelta, formatRpValue } from '../utils/format';
import { Section } from '../components/Section';

export function ComparePage() {
  const { metadata, selection, setYear, setCategory } = useSelection();
  const [params, setParams] = useSearchParams();
  const ids = parseIds(params.get(MUNICIPALITIES_PARAM));
  const ready = selection && ids.length >= MIN_MUNICIPALITIES;

  const result = useAsync(
    ready ? `compare:${ids.join(',')}:${selection.year}:${selection.category}` : null,
    () => (selection ? api.compare(ids, selection.year, selection.category) : missingInput()),
  );

  useEffect(() => {
    document.title = 'Gemeinden vergleichen: StromRadar';
  }, []);

  const setIds = (next: number[]) =>
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (next.length > 0) updated.set(MUNICIPALITIES_PARAM, next.join(','));
      else updated.delete(MUNICIPALITIES_PARAM);
      return updated;
    });

  return (
    <PageShell>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-end">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Gemeinden vergleichen
          </h1>
          <p className="mt-2 max-w-xl text-ink-muted">
            Wähle zwei bis vier Gemeinden. Der Link enthält deine Auswahl und lässt sich teilen.
          </p>
        </div>
        {metadata.data && selection && (
          <SelectionControls
            metadata={metadata.data}
            year={selection.year}
            category={selection.category}
            onYearChange={setYear}
            onCategoryChange={setCategory}
          />
        )}
      </div>

      <div className="mt-8 rounded-3xl border border-line bg-surface p-4 sm:p-5">
        <ul className="flex flex-wrap gap-2" aria-label="Ausgewählte Gemeinden">
          {ids.map((id, index) => (
            <li key={id}>
              <MunicipalityChip
                id={id}
                color={SERIES_COLORS[index] ?? SERIES_COLORS[0]}
                selection={selection}
                onRemove={() => setIds(ids.filter((other) => other !== id))}
              />
            </li>
          ))}
        </ul>
        {ids.length < MAX_MUNICIPALITIES ? (
          <div className={ids.length > 0 ? 'mt-3' : ''}>
            <SearchBox
              key={ids.join(',')}
              size="compact"
              onSelect={(location) => {
                if (!ids.includes(location.municipalityId))
                  setIds([...ids, location.municipalityId]);
              }}
            />
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-muted">
            Maximal {MAX_MUNICIPALITIES} Gemeinden. Entferne eine, um eine andere hinzuzufügen.
          </p>
        )}
        {ids.length >= MIN_MUNICIPALITIES && <ShareButton />}
      </div>

      {metadata.error && (
        <div className="mt-6">
          <ErrorState
            message="Die Tarifdaten sind momentan nicht erreichbar."
            onRetry={metadata.reload}
          />
        </div>
      )}

      {ids.length < MIN_MUNICIPALITIES && (
        <div className="mt-6">
          <EmptyState
            title={
              ids.length === 0
                ? 'Noch keine Gemeinden ausgewählt.'
                : 'Wähle mindestens eine weitere Gemeinde.'
            }
          >
            Suche nach PLZ oder Gemeindename, zum Beispiel Frick, Möhlin oder Rheinfelden.
          </EmptyState>
        </div>
      )}

      {result.loading && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ids.map((id) => (
            <Skeleton key={id} className="h-36" />
          ))}
        </div>
      )}
      {result.error && (
        <div className="mt-6">
          <ErrorState message={result.error.message} onRetry={result.reload} />
        </div>
      )}
      {result.data && metadata.data && selection && (
        <CompareResult data={result.data} metadata={metadata.data} />
      )}
    </PageShell>
  );
}

function MunicipalityChip({
  id,
  color,
  selection,
  onRemove,
}: {
  id: number;
  color: string;
  selection: { year: number; category: string } | null;
  onRemove: () => void;
}) {
  const detail = useAsync(
    selection ? `municipality:${id}:${selection.year}:${selection.category}` : null,
    () => (selection ? api.municipality(id, selection.year, selection.category) : missingInput()),
  );
  const name = detail.data?.municipality.name ?? (detail.error ? `Gemeinde ${id}` : '…');
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper py-1 pr-1 pl-3 text-sm font-medium">
      <span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />
      {selection ? (
        <Link to={linkWith(`/gemeinde/${id}`, selection)} className="hover:underline">
          {name}
        </Link>
      ) : (
        name
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`${name} entfernen`}
        className="rounded-full p-1 text-ink-muted hover:bg-surface hover:text-ink"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </span>
  );
}

function ShareButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-petrol hover:underline"
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
      <span aria-live="polite">{copied ? 'Link kopiert' : 'Link zum Vergleich kopieren'}</span>
    </button>
  );
}

function CompareResult({ data, metadata }: { data: CompareResponse; metadata: MetadataResponse }) {
  const category = metadata.categories.find((c) => c.id === data.category);
  const kwh = category?.kwhPerYear ?? 4500;
  const ranked = rankByPrice(data.items, kwh);
  const cheapest = ranked.length > 0 ? Math.min(...ranked.map((r) => r.total)) : null;
  const colorOf = (id: number) =>
    SERIES_COLORS[data.items.findIndex((i) => i.tariff.municipality.id === id)] ?? SERIES_COLORS[0];
  const swissMedian = data.items[0]?.tariff.medians.swiss ?? null;
  const years = data.items[0]?.history.map((p) => p.year) ?? [];

  return (
    <div className="mt-6 space-y-6">
      <StaleNotice meta={data.meta} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.items.map(({ tariff }) => {
          const rank = ranked.find((r) => r.id === tariff.municipality.id);
          const isCheapest = rank && cheapest !== null && rank.total === cheapest;
          return (
            <div
              key={tariff.municipality.id}
              className="rounded-2xl border border-line bg-surface p-4"
            >
              <p className="flex items-center gap-2 text-sm font-medium">
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{ background: colorOf(tariff.municipality.id) }}
                />
                <span className="truncate">{tariff.municipality.name}</span>
                <span className="text-ink-muted">{tariff.municipality.canton}</span>
              </p>
              {tariff.price && rank ? (
                <>
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold tracking-tight">
                      {formatRpValue(tariff.price.total)}
                    </span>
                    <span className="text-sm text-ink-muted">Rp./kWh</span>
                  </p>
                  <p className="mt-1 text-sm">{formatChf(rank.annualChf)} pro Jahr</p>
                  <p
                    className={`mt-1 text-xs ${isCheapest ? 'font-medium text-positive' : 'text-ink-muted'}`}
                  >
                    {isCheapest
                      ? 'Günstigste der Auswahl'
                      : `${formatChfDelta(rank.differenceChf)} (${formatPercentDelta(rank.differencePercent)}) gegenüber der günstigsten`}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  Für {data.year} keine Tarife veröffentlicht.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <Section
        title="Komponenten im Vergleich"
        aside={<span className="text-xs text-ink-muted">Rp./kWh, exkl. MwSt.</span>}
      >
        <ComponentTable data={data} metadata={metadata} kwh={kwh} />
      </Section>

      <Section
        title="Preisentwicklung"
        aside={<span className="text-xs text-ink-muted">Profil {data.category}, Rp./kWh</span>}
      >
        <HistoryChart
          years={years}
          series={[
            ...data.items.map((item, index) => ({
              key: `m${item.tariff.municipality.id}`,
              name: item.tariff.municipality.name,
              values: new Map(item.history.map((p) => [p.year, p.price?.total ?? null])),
              color: SERIES_COLORS[index],
            })),
            {
              key: 'swiss',
              name: 'Median Schweiz',
              values: new Map((data.items[0]?.history ?? []).map((p) => [p.year, p.swissMedian])),
              reference: true,
            },
          ]}
          futureYears={metadata.years.filter((y) => y.status === 'future').map((y) => y.year)}
        />
      </Section>

      {ranked.length > 0 && category && (
        <Section title="Stromkostenrechner">
          <CostCalculator
            key={`${data.category}-${data.year}-${ranked.map((r) => r.id).join(',')}`}
            prices={ranked.map((r) => ({ label: r.name, total: r.total }))}
            previous={
              data.items.find((i) => i.tariff.municipality.id === ranked[0]?.id)?.tariff
                .previousYear ?? null
            }
            profileKwh={kwh}
            profileId={category.id}
          />
        </Section>
      )}

      <p className="text-xs text-ink-muted">
        {swissMedian !== null && (
          <>
            Schweizer Median {data.year}: {formatRpValue(swissMedian)} Rp./kWh.{' '}
          </>
        )}
        <FetchedAt meta={data.meta} />.
      </p>
    </div>
  );
}

function ComponentTable({
  data,
  metadata,
  kwh,
}: {
  data: CompareResponse;
  metadata: MetadataResponse;
  kwh: number;
}) {
  const priced = data.items.flatMap((i) =>
    i.tariff.price ? [{ tariff: i.tariff, price: i.tariff.price }] : [],
  );
  const keys = metadata.components.filter((c) =>
    priced.some((i) => i.price.components[c.key] !== null),
  );
  return (
    <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">
          Tarifkomponenten der ausgewählten Gemeinden in Rp./kWh
        </caption>
        <thead>
          <tr className="text-left text-xs text-ink-muted">
            <th scope="col" className="pb-2 font-medium">
              Komponente
            </th>
            {priced.map((i) => (
              <th
                key={i.tariff.municipality.id}
                scope="col"
                className="pb-2 text-right font-medium"
              >
                {i.tariff.municipality.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {keys.map((c) => (
            <tr key={c.key} className="border-t border-line">
              <th scope="row" className="py-2 pr-3 text-left font-normal">
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-sm"
                    style={{ background: COMPONENT_COLORS[c.key] }}
                  />
                  {c.label}
                </span>
              </th>
              {priced.map((i) => {
                const value = i.price.components[c.key];
                return (
                  <td key={i.tariff.municipality.id} className="py-2 text-right">
                    {value === null ? 'k. A.' : formatRpValue(value)}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-t border-ink/20 font-semibold">
            <th scope="row" className="py-2 text-left">
              Total
            </th>
            {priced.map((i) => (
              <td key={i.tariff.municipality.id} className="py-2 text-right">
                {formatRpValue(i.price.total)}
              </td>
            ))}
          </tr>
          <tr className="text-ink-muted">
            <th scope="row" className="py-1 text-left font-normal">
              Kosten pro Jahr*
            </th>
            {priced.map((i) => (
              <td key={i.tariff.municipality.id} className="py-1 text-right">
                {formatChf(annualCostChf(kwh, i.price.total))}
              </td>
            ))}
          </tr>
          <tr className="text-ink-muted">
            <th scope="row" className="py-1 text-left font-normal">
              Kosten pro Monat*
            </th>
            {priced.map((i) => (
              <td key={i.tariff.municipality.id} className="py-1 text-right">
                {formatChf(monthlyCostChf(kwh, i.price.total))}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      <div className="mt-5 space-y-2.5">
        {priced.map((i) => (
          <div
            key={i.tariff.municipality.id}
            className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]"
          >
            <span className="truncate text-sm">{i.tariff.municipality.name}</span>
            <StackedBar
              parts={compositionParts(i.price, metadata.components)}
              max={Math.max(...priced.map((p) => p.price.total))}
            />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        * Geschätzt für {kwh.toLocaleString('de-CH')} kWh pro Jahr (Profil {data.category}).
      </p>
    </div>
  );
}

function StackedBar({ parts, max }: { parts: ReturnType<typeof compositionParts>; max: number }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return (
    <div aria-hidden className="flex h-3 gap-0.5" style={{ width: `${(total / max) * 100}%` }}>
      {parts.map((part) => (
        <span
          key={part.key}
          title={`${part.label}: ${formatRpValue(part.value)} Rp./kWh`}
          className="first:rounded-l-full last:rounded-r-full"
          style={{ background: COMPONENT_COLORS[part.key], flexGrow: part.value, flexBasis: 0 }}
        />
      ))}
    </div>
  );
}
