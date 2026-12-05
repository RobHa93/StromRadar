import type {
  ApiError,
  ClientConfig,
  CompareResponse,
  HistoryResponse,
  LocationsResponse,
  MetadataResponse,
  MunicipalityDetailResponse,
  ReverseLocationResponse,
  TariffsResponse,
} from '@stromradar/shared';
import type { Topology } from 'topojson-specification';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      response.status,
      body?.error.code ?? 'HTTP_ERROR',
      body?.error.message ?? `Anfrage fehlgeschlagen (HTTP ${response.status}).`,
    );
  }
  return (await response.json()) as T;
}

/**
 * Tariff data changes at most once a day, so identical requests within a visit are
 * answered from memory. Failed requests are forgotten and retried next time.
 * Requests are not aborted on unmount: another component may be waiting for the same answer.
 */
const memory = new Map<string, Promise<unknown>>();
const MAX_MEMORY = 80;

function cached<T>(path: string): Promise<T> {
  let entry = memory.get(path) as Promise<T> | undefined;
  if (!entry) {
    entry = request<T>(path);
    entry.catch(() => memory.delete(path));
    memory.set(path, entry);
    if (memory.size > MAX_MEMORY) memory.delete(memory.keys().next().value as string);
  }
  return entry;
}

const query = (params: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();

export const api = {
  config: () => cached<ClientConfig>('/api/config'),
  metadata: () => cached<MetadataResponse>('/api/metadata'),

  locations: (q: string, signal?: AbortSignal) =>
    request<LocationsResponse>(`/api/locations?${query({ q })}`, signal),
  reverse: (lat: number, lng: number) =>
    request<ReverseLocationResponse>(`/api/locations/reverse?${query({ lat, lng })}`),

  tariffs: (year: number, category: string) =>
    cached<TariffsResponse>(`/api/tariffs?${query({ year, category })}`),
  municipality: (id: number, year: number, category: string) =>
    cached<MunicipalityDetailResponse>(`/api/municipalities/${id}?${query({ year, category })}`),
  history: (id: number, category: string) =>
    cached<HistoryResponse>(`/api/municipalities/${id}/history?${query({ category })}`),
  compare: (ids: number[], year: number, category: string) =>
    cached<CompareResponse>(
      `/api/tariffs/compare?${query({ municipalities: ids.join(','), year, category })}`,
    ),
  geo: (year: number) => cached<Topology>(`/api/geo/municipalities?${query({ year })}`),
};
