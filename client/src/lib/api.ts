import { AnimeResponse, Anime, Episode, Schedule, Genre, Batch } from '../types/anime';
const API_BASE_URL = import.meta.env.VITE_ANIME_API_BASE_URL || '/api';


export class AnimeApi {
  private static async fetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
      ...(options?.headers as Record<string, string>),
    };

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      cache: 'no-store',
    });

    if (!res.ok) {
      let message = `Anime API Error: ${res.status} ${res.statusText}`;

      try {
        const errorData = await res.json();
        if (typeof errorData?.message === 'string' && errorData.message.trim()) {
          message = errorData.message;
        }
      } catch {
        // Keep the HTTP status message when the response body is not JSON.
      }

      throw new Error(message);
    }

    const data = await res.json();
    return data;
  }

  static async getOngoing(page = 1) {
    return this.fetch<AnimeResponse<Anime[]>>(`/ongoing?page=${page}`);
  }

  static async getLatestEpisodes(page = 1) {
    return this.fetch<AnimeResponse<Anime[]>>(`/latest-episodes?page=${page}`);
  }

  static async getCompleted(page = 1) {
    return this.fetch<AnimeResponse<Anime[]>>(`/completed?page=${page}`);
  }

  static async getSearch(query: string, limit?: number) {
    const limitQuery = limit ? `&limit=${limit}` : '';
    return this.fetch<AnimeResponse<Anime[]>>(`/search?q=${encodeURIComponent(query)}${limitQuery}`);
  }

  static async syncAnime(slug: string) {
    return this.fetch<AnimeResponse<Anime>>(`/anime/${slug}/sync`, { method: 'POST' });
  }

  static async syncEpisode(slug: string) {
    return this.fetch<AnimeResponse<Episode>>(`/episode/${slug}/sync`, { method: 'POST' });
  }

  static async getAnimeList(page = 1, initial = 'A') {
    return this.fetch<AnimeResponse<Anime[]>>(`/anime-list?page=${page}&initial=${encodeURIComponent(initial)}`);
  }

  static async getDetail(slug: string) {
    return this.fetch<AnimeResponse<Anime>>(`/anime/${slug}`);
  }

  static async getBatch(slug: string) {
     
    return this.fetch<AnimeResponse<Batch>>(`/batch/${slug}`);
  }

  static async getEpisode(slug: string) {
    return this.fetch<AnimeResponse<Episode>>(`/episode/${slug}`);
  }

  static async getSchedule(refresh = false) {
    return this.fetch<AnimeResponse<Schedule>>(`/schedule${refresh ? '?refresh=1' : ''}`);
  }

  static async getGenres() {
    return this.fetch<AnimeResponse<Genre[]>>(`/genres`);
  }

  static async getByGenre(genre: string, page = 1) {
    return this.fetch<AnimeResponse<Anime[]>>(`/genres/${genre}?page=${page}`);
  }
}
