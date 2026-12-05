import {
  annualCostChf,
  monthlyCostChf,
  percentChange,
  type HistoryResponse,
  type MetadataResponse,
} from '@stromradar/shared';
import { ArrowLeft, Scale } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Kpi } from '../components/Kpi';
import { Section } from '../components/Section';
import { PageShell } from '../components/Layout';
import { EmptyState, ErrorState, FetchedAt, Skeleton, StaleNotice } from '../components/States';
import { CostCalculator } from '../features/calculator/CostCalculator';
import { SelectionControls } from '../features/selection/SelectionControls';
import { linkWith, useSelection } from '../features/selection/useSelection';
import { HistoryChart, type HistorySeries } from '../features/tariffs/HistoryChart';
import { MedianComparison } from '../features/tariffs/MedianComparison';
import { OperatorList } from '../features/tariffs/OperatorList';
import { PriceComposition } from '../features/tariffs/PriceComposition';
import { missingInput, useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import {
  formatChf,
  formatDate,
  formatKwh,
  formatPercentDelta,
  formatRpDelta,
  formatRpValue,
} from '../utils/format';

export function MunicipalityPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const { metadata, selection, setYear, setCategory } = useSelection();
  const valid = Number.isInteger(id) && id > 0;

  const detail = useAsync(
    valid && selection ? `municipality:${id}:${selection.year}:${selection.category}` : null,
    () => (selection ? api.municipality(id, selection.year, selection.category) : missingInput()),
  );
  const history = useAsync(valid && selection ? `history:${id}:${selection.category}` : null, () =>
    selection ? api.history(id, selection.category) : missingInput(),
  );

  const name = detail.data?.municipality.name;
  useEffect(() => {
    document.title = name ? `Strompreis ${name}: StromRadar` : 'StromRadar';
  }, [name]);

  if (!valid) {
    return (
      <PageShell>
        <EmptyState title="Diese Gemeinde gibt es nicht.">
          Die Adresse muss eine BFS-Gemeindenummer enthalten.
        </EmptyState>
      </PageShell>
    );
  }

  const category = metadata.data?.categories.find((c) => c.id === selection?.category);

  return (
    <PageShell>
      <Link
        to={selection ? linkWith('/karte', selection, { gemeinde: String(id) }) : '/karte'}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Auf der Karte zeigen
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-end">
        <div>
          {detail.data ? (
            <>
              <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
                {detail.data.municipality.name}
              </h1>
              <p className="mt-2 text-ink-muted">
                Kanton {detail.data.municipality.canton}
                {detail.data.municipality.postalCodes.length > 0 && (
                  <>, PLZ {detail.data.municipality.postalCodes.join(', ')}</>
                )}
                <>, BFS-Nr. {detail.data.municipality.id}</>
              </p>
            </>
          ) : detail.error ? null : (
            <>
              <Skeleton className="h-12 w-64" />
              <Skeleton className="mt-3 h-5 w-48" />
            </>
          )}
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

      {(detail.error || metadata.error) && (
        <div className="mt-8">
          <ErrorState
            message={detail.error?.message ?? 'Die Tarifdaten sind momentan nicht erreichbar.'}
            onRetry={detail.error ? detail.reload : metadata.reload}
          />
        </div>
      )}

      <StaleNotice meta={detail.data?.meta} className="mt-6" />

      {detail.loading && <DetailSkeleton />}

      {detail.data && selection && metadata.data && category && (
        <div className="mt-8 space-y-6">
          {detail.data.price ? (
            <>
              <KpiRow
                total={detail.data.price.total}
                previous={detail.data.previousYear}
                swissMedian={detail.data.medians.swiss}
                kwh={category.kwhPerYear}
                categoryId={category.id}
                year={selection.year}
              />

              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                <Section
                  title="Zusammensetzung"
                  aside={<span className="text-xs text-ink-muted">Rp./kWh, exkl. MwSt.</span>}
                >
                  <PriceComposition
                    price={detail.data.price}
                    components={metadata.data.components}
                    year={selection.year}
                  />
                </Section>
                <div className="space-y-6">
                  <Section title="Im Vergleich">
                    <MedianComparison
                      total={detail.data.price.total}
                      medians={detail.data.medians}
                      canton={detail.data.municipality.canton}
                      name={detail.data.municipality.name}
                    />
                  </Section>
                  <Section title="Netzbetreiber">
                    <OperatorList operators={detail.data.operators} />
                  </Section>
                </div>
              </div>
            </>
          ) : (
            <EmptyState title={`Für ${selection.year} sind keine Tarife veröffentlicht.`}>
              Die Gemeinde existiert in diesem Jahr möglicherweise nicht mehr, etwa nach einer
              Fusion. Frühere Jahre findest du in der Preisentwicklung.
            </EmptyState>
          )}

          <Section
            title="Preisentwicklung"
            aside={<span className="text-xs text-ink-muted">Profil {category.id}, Rp./kWh</span>}
          >
            {history.data ? (
              <HistorySection history={history.data} metadata={metadata.data} />
            ) : history.error ? (
              <ErrorState onRetry={history.reload} />
            ) : (
              <Skeleton className="h-72" />
            )}
          </Section>

          {detail.data.price && (
            <Section title="Stromkostenrechner">
              <CostCalculator
                key={`${category.id}-${selection.year}`}
                prices={[{ label: detail.data.municipality.name, total: detail.data.price.total }]}
                previous={detail.data.previousYear}
                profileKwh={category.kwhPerYear}
                profileId={category.id}
              />
            </Section>
          )}

          <Methodology metadata={metadata.data} fetchedAt={<FetchedAt meta={detail.data.meta} />} />
        </div>
      )}
    </PageShell>
  );
}

function KpiRow({
  total,
  previous,
  swissMedian,
  kwh,
  categoryId,
  year,
}: {
  total: number;
  previous: { year: number; total: number } | null;
  swissMedian: number | null;
  kwh: number;
  categoryId: string;
  year: number;
}) {
  const change = previous ? percentChange(previous.total, total) : null;
  const vsSwiss = swissMedian !== null ? percentChange(swissMedian, total) : null;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi
        emphasis
        label={`Strompreis ${year}`}
        value={formatRpValue(total)}
        unit="Rp./kWh"
        note={
          vsSwiss !== null ? `${formatPercentDelta(vsSwiss)} gegenüber Schweizer Median` : undefined
        }
      />
      <Kpi
        label="Kosten pro Jahr"
        value={formatChf(annualCostChf(kwh, total))}
        note={`bei ${formatKwh(kwh)} (${categoryId}), geschätzt`}
      />
      <Kpi
        label="Kosten pro Monat"
        value={formatChf(monthlyCostChf(kwh, total))}
        note="geschätzt, exkl. MwSt."
      />
      <Kpi
        label={previous ? `Veränderung zu ${previous.year}` : 'Veränderung zum Vorjahr'}
        value={change !== null ? formatPercentDelta(change) : 'keine Daten'}
        note={
          previous
            ? `${formatRpDelta(total - previous.total)} pro kWh`
            : 'Kein Vorjahreswert veröffentlicht'
        }
      />
    </div>
  );
}

function HistorySection({
  history,
  metadata,
}: {
  history: HistoryResponse;
  metadata: MetadataResponse;
}) {
  const [showCanton, setShowCanton] = useState(true);
  const years = history.points.map((p) => p.year);
  const series: HistorySeries[] = [
    {
      key: 'own',
      name: history.municipality.name,
      values: new Map(history.points.map((p) => [p.year, p.price?.total ?? null])),
    },
    ...(showCanton
      ? [
          {
            key: 'canton',
            name: `Median ${history.municipality.canton}`,
            values: new Map(history.points.map((p) => [p.year, p.cantonMedian])),
            reference: true,
            color: '#c26a00',
          },
        ]
      : []),
    {
      key: 'swiss',
      name: 'Median Schweiz',
      values: new Map(history.points.map((p) => [p.year, p.swissMedian])),
      reference: true,
    },
  ];
  const missing = history.points.filter((p) => !p.price).map((p) => p.year);

  return (
    <div>
      <label className="mb-3 inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showCanton}
          onChange={(e) => setShowCanton(e.target.checked)}
          className="size-4 accent-petrol"
        />
        Kantonsmedian anzeigen
      </label>
      <HistoryChart
        years={years}
        series={series}
        futureYears={metadata.years.filter((y) => y.status === 'future').map((y) => y.year)}
      />
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-ink-muted">
          Keine Tarife veröffentlicht für {missing.join(', ')}. Lücken werden nicht aufgefüllt.
        </p>
      )}
    </div>
  );
}

function Methodology({
  metadata,
  fetchedAt,
}: {
  metadata: MetadataResponse;
  fetchedAt: ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-petrol-tint/60 p-5 text-sm leading-relaxed text-ink sm:p-6">
      <h2 className="mb-2 font-semibold">Datenquelle und Berechnung</h2>
      <ul className="list-disc space-y-1 pl-5 text-ink-muted">
        <li>
          Tarife der Eidgenössischen Elektrizitätskommission ElCom (Standardprodukt der
          Grundversorgung), in Rp./kWh exkl. MwSt.
          {metadata.sourceModified && ` Datenstand ${formatDate(metadata.sourceModified)}.`}{' '}
          {fetchedAt}.
        </li>
        <li>
          Der Preis gilt für das gewählte Verbrauchsprofil und enthält Grundgebühren, umgerechnet
          auf die Profil-Kilowattstunden.
        </li>
        <li>
          Bei mehreren Netzbetreibern ist der Gemeindewert nach Versorgungsanteil gewichtet, wie auf
          der ElCom-Webseite.
        </li>
        <li>
          Mediane stammen direkt von der ElCom. Kosten sind Schätzungen: Verbrauch × Preis ÷ 100.
        </li>
      </ul>
      <a
        href="https://www.strompreis.elcom.admin.ch/"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 font-medium text-petrol hover:underline"
      >
        <Scale aria-hidden className="size-4" />
        Offizielle Strompreis-Webseite der ElCom
      </a>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="mt-8 space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}
