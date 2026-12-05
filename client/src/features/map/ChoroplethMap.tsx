import type { ClientConfig, ColorScale, MapEntry } from '@stromradar/shared';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { formatRp } from '../../utils/format';
import { colorFor } from './scale';
import type { GeoData, MunicipalityFeature } from './useGeoData';

const DATA_ATTRIBUTION =
  'Tarife: <a href="https://www.strompreis.elcom.admin.ch/" target="_blank" rel="noopener">ElCom</a>, Grenzen: BFS/swisstopo';
const SWITZERLAND: L.LatLngBoundsExpression = [
  [45.8, 5.95],
  [47.81, 10.5],
];
// Leaflet styles are set directly on canvas paths; these mirror the CSS tokens.
const INK = '#1b2a30';
const LAKE = '#cfdfe4';

interface ChoroplethMapProps {
  geo: GeoData;
  entries: Map<number, MapEntry>;
  scale: ColorScale;
  selectedId: number | null;
  /** Municipalities of other cantons are dimmed and the map zooms to the canton. */
  canton: string | null;
  onSelect: (id: number) => void;
  tiles: ClientConfig['tiles'];
}

export function ChoroplethMap(props: ChoroplethMapProps) {
  return (
    <MapContainer
      bounds={SWITZERLAND}
      minZoom={7}
      maxBounds={[
        [45.3, 5.2],
        [48.3, 11.3],
      ]}
      preferCanvas
      zoomSnap={0.25}
      className="size-full"
    >
      <TileLayer
        url={props.tiles.url}
        attribution={`${props.tiles.attribution} | ${DATA_ATTRIBUTION}`}
        maxZoom={props.tiles.maxZoom}
        opacity={0.55}
      />
      <MunicipalityLayer {...props} />
    </MapContainer>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function tooltipHtml(entry: MapEntry | undefined, featureId: number): string {
  if (!entry)
    return `<strong>Gebiet ohne Tarifdaten</strong><br><span style="color:#4d5d64">BFS-Nr. ${featureId}</span>`;
  const operators =
    entry.operatorCount > 1
      ? `<br><span style="color:#4d5d64">${entry.operatorCount} Netzbetreiber, gewichtet</span>`
      : '';
  return `<strong>${escapeHtml(entry.name)}</strong> <span style="color:#4d5d64">${entry.canton}</span><br>${formatRp(entry.total)}${operators}`;
}

/** Imperative Leaflet layer: ~2'100 polygons are restyled in place instead of re-created. */
function MunicipalityLayer({
  geo,
  entries,
  scale,
  selectedId,
  canton,
  onSelect,
}: ChoroplethMapProps) {
  const map = useMap();
  const layerRef = useRef<L.GeoJSON | null>(null);
  // Event handlers read the latest props through this ref.
  const state = useRef({ entries, scale, selectedId, canton, onSelect });
  useLayoutEffect(() => {
    state.current = { entries, scale, selectedId, canton, onSelect };
  });

  const style = useMemo(
    () =>
      (feature?: GeoJSON.Feature): L.PathOptions => {
        const id = (feature as MunicipalityFeature | undefined)?.properties.id ?? -1;
        const { entries, scale, selectedId, canton } = state.current;
        const entry = entries.get(id);
        const dimmed = canton !== null && entry?.canton !== canton;
        const selected = id === selectedId;
        return {
          fillColor: colorFor(entry?.total, scale),
          fillOpacity: dimmed ? 0.18 : 0.88,
          color: selected ? INK : '#ffffff',
          weight: selected ? 2.5 : 0.5,
          opacity: dimmed ? 0.4 : 1,
        };
      },
    [],
  );

  // Create the layers once per geometry set. MapContainer has preferCanvas, so they share one canvas.
  useEffect(() => {
    const municipalities = L.geoJSON(
      { type: 'FeatureCollection', features: geo.municipalities } as GeoJSON.FeatureCollection,
      {
        style,
        onEachFeature: (feature, layer) => {
          const id = (feature as MunicipalityFeature).properties.id;
          layer.bindTooltip(() => tooltipHtml(state.current.entries.get(id), id), {
            sticky: true,
            className: 'sr-tooltip',
            direction: 'top',
            offset: [0, -8],
          });
          layer.on({
            mouseover: () => {
              if (id !== state.current.selectedId)
                (layer as L.Path).setStyle({ weight: 2, color: INK });
            },
            mouseout: () => (layer as L.Path).setStyle(style(feature)),
            click: () => state.current.onSelect(id),
          });
        },
      },
    ).addTo(map);
    const lakes = L.geoJSON(geo.lakes, {
      interactive: false,
      style: { fillColor: LAKE, fillOpacity: 1, color: LAKE, weight: 0.5 },
    }).addTo(map);
    const borders = L.geoJSON(geo.cantonBorders, {
      interactive: false,
      style: { color: '#ffffff', weight: 1.6, opacity: 0.95 },
    }).addTo(map);
    layerRef.current = municipalities;
    return () => {
      municipalities.remove();
      lakes.remove();
      borders.remove();
      layerRef.current = null;
    };
  }, [geo, map, style]);

  // Restyle when data, selection or filter change.
  useEffect(() => {
    layerRef.current?.setStyle(style);
    if (selectedId !== null) {
      layerRef.current?.eachLayer((layer) => {
        const id = ((layer as L.GeoJSON).feature as MunicipalityFeature | undefined)?.properties.id;
        if (id === selectedId) (layer as L.Path).bringToFront();
      });
    }
  }, [entries, scale, selectedId, canton, style]);

  // Zoom to the canton when the filter changes.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    if (canton === null) {
      map.flyToBounds(SWITZERLAND, { duration: 0.6 });
      return;
    }
    const bounds = L.latLngBounds([]);
    layer.eachLayer((l) => {
      const id = ((l as L.GeoJSON).feature as MunicipalityFeature | undefined)?.properties.id;
      if (id !== undefined && state.current.entries.get(id)?.canton === canton) {
        bounds.extend((l as L.Polygon).getBounds());
      }
    });
    if (bounds.isValid()) map.flyToBounds(bounds, { padding: [24, 24], duration: 0.6 });
  }, [canton, map, geo]);

  // Centre on a municipality selected from outside the map (search, URL).
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || selectedId === null) return;
    layer.eachLayer((l) => {
      const id = ((l as L.GeoJSON).feature as MunicipalityFeature | undefined)?.properties.id;
      if (id !== selectedId) return;
      const bounds = (l as L.Polygon).getBounds();
      if (!map.getBounds().contains(bounds) || map.getZoom() < 9) {
        map.flyToBounds(bounds, { maxZoom: 10, padding: [40, 40], duration: 0.6 });
      }
    });
  }, [selectedId, map, geo]);

  return null;
}
