import type { z } from 'zod';
import { errorMessage } from './logger.ts';

export const USER_AGENT = 'StromRadar/0.1 (open-data electricity price comparison)';

export class UpstreamError extends Error {
  override name = 'UpstreamError';
}

/** Fetch JSON with a timeout and validate it against `schema`. */
export async function fetchJson<S extends z.ZodType>(
  url: string,
  schema: S,
  timeoutMs: number,
  init: RequestInit = {},
): Promise<z.infer<S>> {
  const method = init.method ?? 'GET';
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...init.headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new UpstreamError(`${method} ${url} failed: ${errorMessage(error)}`, { cause: error });
  }
  if (!response.ok) {
    throw new UpstreamError(`${method} ${url} returned HTTP ${response.status}`);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throw new UpstreamError(`${method} ${url} returned invalid JSON`, { cause: error });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new UpstreamError(`${method} ${url} returned unexpected data: ${parsed.error.message}`);
  }
  return parsed.data;
}
