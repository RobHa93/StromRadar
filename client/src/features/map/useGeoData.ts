import type { Feature, FeatureCollection, Geometry, MultiLineString } from 'geojson';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { missingInput, useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';

export type MunicipalityFeature = Feature<Geometry, { id: number }>;

export interface GeoData {
  municipalities: MunicipalityFeature[];
  cantonBorders: MultiLineString;
  lakes: FeatureCollection;
}

const converted = new Map<number, GeoData>();

/** TopoJSON → GeoJSON once per tariff year; the conversion is the expensive part. */
function toGeoData(topology: Topology): GeoData {
  const objects = topology.objects as Record<string, GeometryCollection | undefined>;
  if (!objects.municipalities || !objects.cantons) throw new Error('Boundary data incomplete');
  const municipalities = feature(topology, objects.municipalities) as FeatureCollection;
  return {
    municipalities: municipalities.features.map((f) => ({
      ...f,
      properties: { id: Number(f.id) },
    })),
    cantonBorders: mesh(topology, objects.cantons, (a, b) => a !== b),
    lakes: objects.lakes
      ? (feature(topology, objects.lakes) as FeatureCollection)
      : { type: 'FeatureCollection', features: [] },
  };
}

export function useGeoData(year: number | null) {
  return useAsync(year === null ? null : `geo:${year}`, async () => {
    if (year === null) return missingInput();
    const cached = converted.get(year);
    if (cached) return cached;
    const data = toGeoData(await api.geo(year));
    converted.set(year, data);
    return data;
  });
}
