interface CacheEntry {
  data: unknown;
  expiresAt: number;
  staleUntil: number;
}

const MAX_ENTRIES = 500;
const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const generations = new Map<string, number>();

export const TTL = {
  LIST: 5 * 60 * 1000,
  DETAIL: 10 * 60 * 1000,
  EPISODE: 5 * 60 * 1000,
  BATCH: 30 * 60 * 1000,
  DIRECTORY: 60 * 60 * 1000,
  GENRE: 60 * 60 * 1000,
  SCHEDULE: 30 * 60 * 1000,
  SEARCH: 10 * 60 * 1000,
};

const STALE_MS = 24 * 60 * 60 * 1000;

const evictIfNeeded = () => {
  while (store.size > MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
};

export async function cached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  staleMs = STALE_MS,
): Promise<T> {
  const now = Date.now();
  const entry = store.get(key);
  if (entry && entry.expiresAt > now) {
    // Refresh insertion order so the 500-entry cap evicts the least recently used key.
    store.delete(key);
    store.set(key, entry);
    return entry.data as T;
  }

  const pending = inflight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const generation = (generations.get(key) ?? 0) + 1;
  generations.set(key, generation);

  const promise = (async () => {
    try {
      const data = await fetcher();

      if (generations.get(key) !== generation) {
        return data;
      }

      const storedAt = Date.now();
      store.delete(key);
      store.set(key, {
        data,
        expiresAt: storedAt + ttlMs,
        staleUntil: storedAt + ttlMs + staleMs,
      });
      evictIfNeeded();
      return data;
    } catch (error) {
      if (entry && entry.staleUntil > now) {
        console.warn(`[Cache] Upstream gagal, memakai data lama untuk "${key}".`);
        return entry.data as T;
      }
      throw error;
    } finally {
      if (generations.get(key) === generation) {
        inflight.delete(key);
        generations.delete(key);
      }
    }
  })();

  inflight.set(key, promise);
  return promise;
}

export async function refreshCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  staleMs = STALE_MS,
): Promise<T> {
  store.delete(key);
  inflight.delete(key);
  return cached(key, ttlMs, fetcher, staleMs);
}

export const invalidateCache = (prefix: string) => {
  for (const key of [...store.keys()]) {
    if (key.startsWith(prefix)) store.delete(key);
  }

  // Requests already in flight must not repopulate the cache after this point.
  for (const key of [...inflight.keys()]) {
    if (!key.startsWith(prefix)) continue;
    inflight.delete(key);
    generations.set(key, (generations.get(key) ?? 0) + 1);
  }
};

export const clearCache = () => {
  store.clear();
  inflight.clear();
  generations.clear();
};
