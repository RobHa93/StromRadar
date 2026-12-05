import { CachedResource, type Snapshot } from './cachedResource.ts';

/**
 * One CachedResource per key (e.g. "2027|H4"): TTL, shared in-flight loads and stale
 * fallback per key. At most `maxEntries` keys are kept; the least recently used goes first.
 */
export class KeyedResource<T> {
  private readonly resources = new Map<string, CachedResource<T>>();
  private readonly maxEntries: number;
  private readonly onError: (key: string, error: unknown) => void;

  constructor(maxEntries: number, onError: (key: string, error: unknown) => void) {
    this.maxEntries = maxEntries;
    this.onError = onError;
  }

  get(key: string, load: () => Promise<T>, ttlMs: number): Promise<Snapshot<T>> {
    let resource = this.resources.get(key);
    if (resource) {
      this.resources.delete(key);
    } else {
      resource = new CachedResource(load, ttlMs, (error) => this.onError(key, error));
    }
    this.resources.set(key, resource);
    if (this.resources.size > this.maxEntries) {
      const oldest = this.resources.keys().next().value;
      if (oldest !== undefined) this.resources.delete(oldest);
    }
    return resource.get();
  }

  get size(): number {
    return this.resources.size;
  }
}
