import type { Geometry, Position } from 'geojson';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '../../components/States';
import { missingInput, useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';
import { formatRp } from '../../utils/format';
import { linkWith } from '../selection/useSelection';
import { colorFor } from './scale';
import { useGeoData } from './useGeoData';

// Simple equirectangular projection, corrected for Switzerland's latitude; enough for a
// small static overview. The interactive map uses Leaflet.
const COS_LAT = Math.cos((46.8 * Math.PI) / 180);
const project = ([lng = 0, lat = 0]: Position): [number, number] => [
  (lng - 5.9) * COS_LAT * 100,
  (47.85 - lat) * 100,
];

function ringPath(ring: Position[]): string {
  return (
    ring
      .map((point, i) => {
        const [x, y] = project(point);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join('') + 'Z'
  );
}

function geometryPath(geometry: Geometry): string {
  if (geometry.type === 'Polygon') return geometry.coordinates.map(ringPath).join('');
  if (geometry.type === 'MultiPolygon')
    return geometry.coordinates.flatMap((p) => p.map(ringPath)).join('');
  return '';
}

function useIsDesktop(): boolean {
  const query = '(min-width: 64rem)';
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return matches;
}

/** Static overview of all municipality prices for the start page; links to the interactive map. */
export function SwissPriceMark({
  year,
  category,
  className = '',
}: {
  year: number | null;
  category: string | null;
  className?: string;
}) {
  // Only desktop shows the overview, so phones do not download the boundaries for it.
  const desktop = useIsDesktop();
  const active = desktop && year !== null && category !== null;
  const geo = useGeoData(active ? year : null);
  const tariffs = useAsync(active ? `tariffs:${year}:${category}` : null, () =>
    year !== null && category !== null ? api.tariffs(year, category) : missingInput(),
  );

  const paths = useMemo(
    () =>
      geo.data?.municipalities.map((f) => ({ id: f.properties.id, d: geometryPath(f.geometry) })) ??
      [],
    [geo.data],
  );
  const values = useMemo(
    () => new Map(tariffs.data?.entries.map((e) => [e.id, e.total])),
    [tariffs.data],
  );

  if (!active || year === null || category === null) return null;
  if (!geo.data || !tariffs.data) {
    return <Skeleton className={`aspect-[1.5] w-full ${className}`} />;
  }

  const scale = tariffs.data.scale;
  return (
    <figure className={className}>
      <Link
        to={linkWith('/karte', { year, category })}
        aria-label="Interaktive Strompreiskarte öffnen"
        className="block rounded-3xl transition-transform hover:-translate-y-0.5"
      >
        <svg viewBox="0 0 315 210" className="w-full" role="presentation">
          {paths.map((p) => (
            <path
              key={p.id}
              d={p.d}
              fill={colorFor(values.get(p.id), scale)}
              stroke="#ffffff"
              strokeWidth={0.15}
            />
          ))}
        </svg>
      </Link>
      <figcaption className="mt-3 text-center text-sm text-ink-muted">
        {tariffs.data.entries.length.toLocaleString('de-CH')} Gemeinden, Tarife {year}, Profil{' '}
        {category}.{' '}
        {tariffs.data.swissMedian !== null && (
          <>Schweizer Median {formatRp(tariffs.data.swissMedian)}.</>
        )}
      </figcaption>
    </figure>
  );
}
