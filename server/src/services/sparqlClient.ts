import { z } from 'zod';
import { fetchJson } from '../utils/http.ts';

// Minimal SPARQL 1.1 SELECT client. Queries come only from server/src/queries.

const termSchema = z.object({
  type: z.string(),
  value: z.string(),
  datatype: z.string().optional(),
});

const resultsSchema = z.object({
  results: z.object({ bindings: z.array(z.record(z.string(), termSchema)) }),
});

export type Binding = Record<string, z.infer<typeof termSchema>>;

export interface SparqlClient {
  select(query: string): Promise<Binding[]>;
}

export function createSparqlClient(endpoint: string, timeoutMs: number): SparqlClient {
  return {
    async select(query) {
      const body = await fetchJson(endpoint, resultsSchema, timeoutMs, {
        method: 'POST',
        headers: {
          Accept: 'application/sparql-results+json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ query }).toString(),
      });
      return body.results.bindings;
    },
  };
}

// --- Reading values from bindings -------------------------------------------------------

/** String value, or null when unbound or empty. */
export function text(binding: Binding, name: string): string | null {
  const value = binding[name]?.value.trim();
  return value ? value : null;
}

/** Numeric value, or null when unbound, empty (cube:Undefined) or not a finite number. */
export function decimal(binding: Binding, name: string): number | null {
  const value = text(binding, name);
  if (value === null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** Last path segment of an IRI: ".../municipality/4163" → "4163". */
export function iriId(binding: Binding, name: string): string | null {
  const value = text(binding, name);
  if (value === null) return null;
  const id = value.slice(value.lastIndexOf('/') + 1);
  return id || null;
}
