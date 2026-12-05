import { describe, expect, it, vi } from 'vitest';
import { KeyedResource } from './keyedResource.ts';

describe('KeyedResource', () => {
  it('loads each key once and shares concurrent loads', async () => {
    const cache = new KeyedResource<string>(10, vi.fn());
    const load = vi.fn(async () => 'value');
    await Promise.all([cache.get('a', load, 60_000), cache.get('a', load, 60_000)]);
    await cache.get('a', load, 60_000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('evicts the least recently used key', async () => {
    const cache = new KeyedResource<string>(2, vi.fn());
    const load = vi.fn(async () => 'value');
    await cache.get('a', load, 60_000);
    await cache.get('b', load, 60_000);
    await cache.get('a', load, 60_000); // a is now the most recent
    await cache.get('c', load, 60_000); // evicts b
    expect(cache.size).toBe(2);
    await cache.get('a', load, 60_000);
    expect(load).toHaveBeenCalledTimes(3);
    await cache.get('b', load, 60_000);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('reports errors with the key', async () => {
    const onError = vi.fn();
    const cache = new KeyedResource<string>(2, onError);
    await expect(cache.get('x', () => Promise.reject(new Error('down')), 1000)).rejects.toThrow();
    expect(onError).toHaveBeenCalledWith('x', expect.any(Error));
  });
});
