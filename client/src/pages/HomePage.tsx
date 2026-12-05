import type { LocationSuggestion } from '@stromradar/shared';
import { ArrowRight, LoaderCircle, LocateFixed } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { AppHeader } from '../components/Layout';
import { SourceNote } from '../components/SourceNote';
import { ErrorState, Skeleton } from '../components/States';
import { SwissPriceMark } from '../features/map/SwissPriceMark';
import { SearchBox } from '../features/search/SearchBox';
import { useMunicipalityAtPosition } from '../features/search/useGeolocation';
import { SelectionControls } from '../features/selection/SelectionControls';
import { linkWith, useSelection } from '../features/selection/useSelection';

export function HomePage() {
  const navigate = useNavigate();
  const { metadata, selection, setYear, setCategory } = useSelection();
  const { locate, locating, error: locationError } = useMunicipalityAtPosition();

  useEffect(() => {
    document.title = 'StromRadar: Strompreise der Schweizer Gemeinden';
  }, []);

  const open = (id: number) => selection && navigate(linkWith(`/gemeinde/${id}`, selection));
  const choose = (location: LocationSuggestion) => open(location.municipalityId);
  async function useMyPosition() {
    const municipality = await locate();
    if (municipality) open(municipality.id);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader className="px-4 sm:px-8" />

      <main className="flex flex-1 items-center px-4 pt-6 pb-14 sm:px-8">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
          <div>
            <h1 className="text-display font-semibold text-balance">
              Was kostet Strom in deiner Gemeinde?
            </h1>
            <p className="mt-4 max-w-md text-lg text-pretty text-ink-muted">
              Offizielle Tarife der ElCom für alle Schweizer Gemeinden, verständlich erklärt und
              vergleichbar.
            </p>

            <div className="mt-9 max-w-xl">
              <SearchBox onSelect={choose} />

              {metadata.error ? (
                <ErrorState
                  message="Die Tarifdaten sind momentan nicht erreichbar."
                  detail={metadata.error.message}
                  onRetry={metadata.reload}
                />
              ) : metadata.data && selection ? (
                <SelectionControls
                  metadata={metadata.data}
                  year={selection.year}
                  category={selection.category}
                  onYearChange={setYear}
                  onCategoryChange={setCategory}
                  className="mt-2"
                />
              ) : (
                <div className="mt-2 grid grid-cols-[0.8fr_1.2fr] gap-3">
                  <Skeleton className="h-[4.25rem]" />
                  <Skeleton className="h-[4.25rem]" />
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                <button
                  type="button"
                  onClick={useMyPosition}
                  disabled={locating || !selection}
                  className="-ml-3 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-petrol hover:bg-petrol-tint disabled:opacity-60"
                >
                  {locating ? (
                    <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  ) : (
                    <LocateFixed aria-hidden className="size-4" />
                  )}
                  Meine Gemeinde finden
                </button>
                <Link
                  to={selection ? linkWith('/karte', selection) : '/karte'}
                  className="group inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink hover:bg-surface"
                >
                  Zur Schweizer Karte
                  <ArrowRight
                    aria-hidden
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </div>
              <p role="alert" className="mt-2 max-w-md text-sm text-danger empty:hidden">
                {locationError}
              </p>
            </div>
          </div>

          <SwissPriceMark
            year={selection?.year ?? null}
            category={selection?.category ?? null}
            className="hidden lg:block"
          />
        </div>
      </main>

      <footer className="px-4 pb-6 sm:px-8">
        <SourceNote className="mx-auto max-w-6xl" sourceModified={metadata.data?.sourceModified} />
      </footer>
    </div>
  );
}
