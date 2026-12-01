import { useSyncExternalStore } from 'react';

export interface AnimePreferenceItem {
  slug: string;
  title: string;
  thumb: string;
  status?: 'Ongoing' | 'Completed';
  updatedAt: number;
}

interface AnimePreferencesState {
  followed: AnimePreferenceItem[];
  liked: AnimePreferenceItem[];
}

const STORAGE_KEY = 'nobaranime_anime_preferences';
const EMPTY_STATE: AnimePreferencesState = { followed: [], liked: [] };

function dedupeBySlug(items: AnimePreferenceItem[]): AnimePreferenceItem[] {
  const map = new Map<string, AnimePreferenceItem>();
  for (const item of items) {
    map.set(item.slug, item);
  }
  return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

function loadPreferences(): AnimePreferencesState {
  if (typeof window === 'undefined') return EMPTY_STATE;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;

    const parsed = JSON.parse(raw) as Partial<AnimePreferencesState>;
    return {
      followed: dedupeBySlug(parsed.followed || []),
      liked: dedupeBySlug(parsed.liked || []),
    };
  } catch {
    return EMPTY_STATE;
  }
}

let state: AnimePreferencesState = loadPreferences();
const listeners = new Set<() => void>();
let storageListenerAttached = false;

const notify = () => {
  for (const listener of listeners) listener();
};

const persist = (next: AnimePreferencesState) => {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  notify();
};

const handleStorage = (event: StorageEvent) => {
  if (event.key !== STORAGE_KEY) return;
  state = loadPreferences();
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

const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY_STATE;

export const isFollowedSlug = (slug: string) => state.followed.some((item) => item.slug === slug);

export const isLikedSlug = (slug: string) => state.liked.some((item) => item.slug === slug);

export const toggleFollow = (item: Omit<AnimePreferenceItem, 'updatedAt'>) => {
  const exists = state.followed.some((entry) => entry.slug === item.slug);
  persist({
    ...state,
    followed: exists
      ? state.followed.filter((entry) => entry.slug !== item.slug)
      : dedupeBySlug([{ ...item, updatedAt: Date.now() }, ...state.followed]),
  });
};

export const toggleLike = (item: Omit<AnimePreferenceItem, 'updatedAt'>) => {
  const exists = state.liked.some((entry) => entry.slug === item.slug);
  persist({
    ...state,
    liked: exists
      ? state.liked.filter((entry) => entry.slug !== item.slug)
      : dedupeBySlug([{ ...item, updatedAt: Date.now() }, ...state.liked]),
  });
};

export const updatePreferenceMetadata = (
  slug: string,
  patch: Partial<Pick<AnimePreferenceItem, 'title' | 'thumb' | 'status'>>,
) => {
  const hasMatch = state.followed.some((item) => item.slug === slug) || state.liked.some((item) => item.slug === slug);
  if (!hasMatch) return;

  const update = (items: AnimePreferenceItem[]) =>
    items.map((item) => (item.slug === slug ? { ...item, ...patch } : item));

  persist({
    followed: update(state.followed),
    liked: update(state.liked),
  });
};

export function useAnimePreferences() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return {
    followed: snapshot.followed,
    liked: snapshot.liked,
    isFollowed: isFollowedSlug,
    isLiked: isLikedSlug,
    toggleFollow,
    toggleLike,
    updatePreferenceMetadata,
    user: null,
    isLoaded: true,
  };
}
