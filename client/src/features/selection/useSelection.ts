import type { MetadataResponse } from '@stromradar/shared';
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { useAsync } from '../../hooks/useAsync';
import { api } from '../../services/api';

/** URL parameters shared by all pages, so every view can be linked and reloaded. */
export const YEAR_PARAM = 'jahr';
export const CATEGORY_PARAM = 'kategorie';

export function useMetadata() {
  return useAsync('metadata', api.metadata);
}

/** Valid year and category from the URL, falling back to the defaults of the data source. */
export function resolveSelection(
  params: URLSearchParams,
  metadata: MetadataResponse,
): { year: number; category: string } {
  const year = Number(params.get(YEAR_PARAM));
  const category = params.get(CATEGORY_PARAM)?.toUpperCase();
  return {
    year: metadata.years.some((y) => y.year === year) ? year : metadata.defaultYear,
    category:
      category && metadata.categories.some((c) => c.id === category)
        ? category
        : metadata.defaultCategory,
  };
}

/** Builds a link that keeps year and category. */
export function linkWith(
  path: string,
  selection: { year: number; category: string },
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    [YEAR_PARAM]: String(selection.year),
    [CATEGORY_PARAM]: selection.category,
    ...extra,
  });
  return `${path}?${params}`;
}

export function useSelection() {
  const metadata = useMetadata();
  const [params, setParams] = useSearchParams();
  const selection = metadata.data ? resolveSelection(params, metadata.data) : null;

  const update = useCallback(
    (key: string, value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return {
    metadata,
    selection,
    setYear: (year: number) => update(YEAR_PARAM, String(year)),
    setCategory: (category: string) => update(CATEGORY_PARAM, category),
  };
}
