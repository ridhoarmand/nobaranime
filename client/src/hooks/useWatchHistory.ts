import { useCallback, useSyncExternalStore } from 'react';

export interface WatchHistoryItem {
  animeSlug: string;
  animeTitle: string;
  animeThumb: string;
  episodeNumber: number;
  episodeSlug: string;
  watchedAt: number;
  lastSeenAt: number;
  progressPercent: number;
  watchedDurationSec: number;
  estimatedDurationSec: number;
  completed: boolean;
}

export type UpdateWatchPayload = {
  animeSlug: string;
  animeTitle: string;
  animeThumb?: string;
  episodeNumber?: number;
  episodeSlug?: string;
  progressPercent: number;
  watchedDurationSec?: number;
  estimatedDurationSec?: number;
  completed?: boolean;
};

export type ToggleWatchedPayload = {
  animeSlug: string;
  animeTitle: string;
  animeThumb?: string;
  episodeNumber?: number;
  episodeSlug?: string;
};

const STORAGE_KEY = 'nobaranime_watch_history';
const MAX_HISTORY = 200;
const WATCH_COMPLETE_THRESHOLD = 80;
const EMPTY_HISTORY: WatchHistoryItem[] = [];

const episodeKey = (animeSlug: string, episodeSlug: string) => `${animeSlug}::${episodeSlug}`;

type WatchHistoryLegacyItem = {
  animeSlug: string;
  animeTitle: string;
  animeThumb: string;
  episodeNumber?: number;
  episodeSlug?: string;
  watchedAt?: number;
  lastSeenAt?: number;
  progressPercent?: number;
  watchedDurationSec?: number;
  estimatedDurationSec?: number;
  completed?: boolean;
};

function normalizeHistoryItem(item: WatchHistoryLegacyItem): WatchHistoryItem {
  const watchedAt = item.watchedAt ?? Date.now();
  const progressPercent = Math.max(0, Math.min(100, item.progressPercent ?? (item.completed ? 100 : 0)));
  const completed = item.completed ?? progressPercent >= WATCH_COMPLETE_THRESHOLD;

  return {
    animeSlug: item.animeSlug,
    animeTitle: item.animeTitle,
    animeThumb: item.animeThumb || '',
    episodeNumber: item.episodeNumber ?? 0,
    episodeSlug: item.episodeSlug ?? item.animeSlug,
    watchedAt,
    lastSeenAt: item.lastSeenAt ?? watchedAt,
    progressPercent,
    watchedDurationSec: item.watchedDurationSec ?? 0,
    estimatedDurationSec: item.estimatedDurationSec ?? 0,
    completed,
  };
}

function loadHistory(): WatchHistoryItem[] {
  if (typeof window === 'undefined') return EMPTY_HISTORY;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return EMPTY_HISTORY;

    const parsed = JSON.parse(stored) as WatchHistoryLegacyItem[];
    if (!Array.isArray(parsed)) return EMPTY_HISTORY;

    const deduped = new Map<string, WatchHistoryItem>();

    for (const raw of parsed) {
      if (!raw || !raw.animeSlug) continue;

      const item = normalizeHistoryItem(raw);
      const key = episodeKey(item.animeSlug, item.episodeSlug);
      const existing = deduped.get(key);

      if (!existing || existing.lastSeenAt <= item.lastSeenAt) {
        deduped.set(key, item);
      }
    }

    return Array.from(deduped.values())
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, MAX_HISTORY);
  } catch (error) {
    console.error('Failed to load watch history:', error);
    return EMPTY_HISTORY;
  }
}

function sortHistory(items: WatchHistoryItem[]): WatchHistoryItem[] {
  return [...items].sort((a, b) => b.lastSeenAt - a.lastSeenAt).slice(0, MAX_HISTORY);
}

let historyState: WatchHistoryItem[] | null = null;
const listeners = new Set<() => void>();
let storageListenerAttached = false;

const notify = () => {
  for (const listener of listeners) listener();
};

const getSnapshot = () => {
  if (historyState === null) historyState = loadHistory();
  return historyState;
};

const getServerSnapshot = () => EMPTY_HISTORY;

const persist = (next: WatchHistoryItem[]) => {
  historyState = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.error('Failed to save watch history to localStorage:', error);
  }
  notify();
};

const handleStorage = (event: StorageEvent) => {
  if (event.key !== STORAGE_KEY) return;
  historyState = loadHistory();
  notify();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  if (!storageListenerAttached && typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
    storageListenerAttached = true;
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && storageListenerAttached) {
      window.removeEventListener('storage', handleStorage);
      storageListenerAttached = false;
    }
  };
};

export function updateWatchProgress(item: UpdateWatchPayload) {
  const now = Date.now();
  const progressPercent = Math.max(0, Math.min(100, Math.round(item.progressPercent)));
  const episodeSlug = item.episodeSlug ?? item.animeSlug;
  const episodeNumber = item.episodeNumber ?? 0;
  const requestedCompleted = item.completed ?? progressPercent >= WATCH_COMPLETE_THRESHOLD;

  const prev = getSnapshot();
  const key = episodeKey(item.animeSlug, episodeSlug);
  const existing = prev.find((entry) => episodeKey(entry.animeSlug, entry.episodeSlug) === key);

  const completed = existing?.completed ? true : requestedCompleted;
  const effectiveProgress = completed
    ? Math.max(existing?.progressPercent ?? 0, requestedCompleted ? 100 : progressPercent)
    : progressPercent;

  const nextItem: WatchHistoryItem = {
    animeSlug: item.animeSlug,
    animeTitle: item.animeTitle || existing?.animeTitle || 'Unknown',
    animeThumb: item.animeThumb || existing?.animeThumb || '',
    episodeNumber,
    episodeSlug,
    progressPercent: effectiveProgress,
    watchedDurationSec: item.watchedDurationSec ?? existing?.watchedDurationSec ?? 0,
    estimatedDurationSec: item.estimatedDurationSec ?? existing?.estimatedDurationSec ?? 0,
    completed,
    watchedAt: existing?.watchedAt ?? now,
    lastSeenAt: now,
  };

  const remaining = prev.filter((entry) => episodeKey(entry.animeSlug, entry.episodeSlug) !== key);
  persist(sortHistory([nextItem, ...remaining]));
}

export function toggleEpisodeWatched(item: ToggleWatchedPayload) {
  const now = Date.now();
  const episodeSlug = item.episodeSlug ?? item.animeSlug;
  const episodeNumber = item.episodeNumber ?? 0;

  const prev = getSnapshot();
  const key = episodeKey(item.animeSlug, episodeSlug);
  const existing = prev.find((entry) => episodeKey(entry.animeSlug, entry.episodeSlug) === key);

  if (existing?.completed) {
    persist(prev.filter((entry) => episodeKey(entry.animeSlug, entry.episodeSlug) !== key));
    return;
  }

  const nextItem: WatchHistoryItem = {
    animeSlug: item.animeSlug,
    animeTitle: item.animeTitle || existing?.animeTitle || 'Unknown',
    animeThumb: item.animeThumb || existing?.animeThumb || '',
    episodeNumber,
    episodeSlug,
    progressPercent: 100,
    watchedDurationSec: existing?.watchedDurationSec ?? 0,
    estimatedDurationSec: existing?.estimatedDurationSec ?? 0,
    completed: true,
    watchedAt: existing?.watchedAt ?? now,
    lastSeenAt: now,
  };

  const remaining = prev.filter((entry) => episodeKey(entry.animeSlug, entry.episodeSlug) !== key);
  persist(sortHistory([nextItem, ...remaining]));
}

export function useWatchHistory() {
  const history = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const getLatestWatchedForAnime = useCallback(
    (animeSlug: string) => {
      const animeHistory = history.filter((item) => item.animeSlug === animeSlug);
      if (animeHistory.length === 0) return null;
      return animeHistory.reduce((latest, item) => (item.lastSeenAt > latest.lastSeenAt ? item : latest));
    },
    [history],
  );

  const getEpisodeProgress = useCallback(
    (animeSlug: string, episodeSlug?: string, episodeNumber?: number) => {
      const animeHistory = history.filter((item) => item.animeSlug === animeSlug);
      if (animeHistory.length === 0) return null;

      const item =
        !episodeSlug && episodeNumber === undefined
          ? animeHistory[0]
          : animeHistory.find(
              (entry) =>
                (!!episodeSlug && entry.episodeSlug === episodeSlug) ||
                (episodeNumber !== undefined && entry.episodeNumber === episodeNumber),
            );

      return item
        ? {
            episodeSlug: item.episodeSlug,
            episodeNumber: item.episodeNumber,
            progressPercent: item.progressPercent,
            completed: item.completed,
            lastSeenAt: item.lastSeenAt,
          }
        : null;
    },
    [history],
  );

  const getWatchedEpisodesForAnime = useCallback(
    (animeSlug: string) => {
      const watched = new Set<number>();
      for (const item of history) {
        if (item.animeSlug === animeSlug && item.completed && item.episodeNumber > 0) {
          watched.add(item.episodeNumber);
        }
      }
      return Array.from(watched).sort((a, b) => a - b);
    },
    [history],
  );

  const isWatched = useCallback(
    (animeSlug: string) => history.some((item) => item.animeSlug === animeSlug && item.completed),
    [history],
  );

  return {
    history,
    isLoaded: true,
    user: null,
    updateWatchProgress,
    toggleEpisodeWatched,
    getLatestWatchedForAnime,
    getEpisodeProgress,
    getWatchedEpisodesForAnime,
    isWatched,
  };
}
