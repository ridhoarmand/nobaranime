import { cached, invalidateCache, refreshCache, TTL } from '../../lib/cache.js';
import { scrapeAnimeDetail } from './anime.scraper.js';
import { scrapeBatchPage, scrapeEpisodePage } from './episode.scraper.js';
import { scrapeGenreAnime, scrapeGenreList } from './genre.scraper.js';
import {
  scrapeAnimeDirectory,
  scrapeCompletedPage,
  scrapeOngoingPage,
} from './list.scraper.js';
import { scrapeSchedule } from './schedule.scraper.js';
import { searchAnime } from './search.scraper.js';
import {
  checkDomainStatus,
  getBaseUrl,
  normalizeThumbUrl,
  setBaseUrl,
} from './domain.service.js';
import type {
  ScrapedAnimeItem,
  ScrapedBatchDetail,
  ScrapedEpisodeDetail,
  ScrapedGenre,
  ScrapedListResult,
  ScrapedSchedule,
} from './types.js';

const summarizeAnime = (anime: ScrapedAnimeItem): ScrapedAnimeItem => ({
  id: anime.id,
  title: anime.title,
  endpoint: anime.endpoint,
  thumb: anime.thumb ?? null,
  status: anime.status,
  score: anime.score ?? null,
  type: anime.type ?? null,
  duration: anime.duration ?? null,
  season: anime.season ?? null,
  total_eps: anime.total_eps ?? null,
  total_episodes: anime.total_episodes ?? null,
  available_eps: anime.available_eps ?? null,
  genres: anime.genres,
});

export const getOngoing = (page = 1): Promise<ScrapedListResult> =>
  cached(`ongoing:${page}`, TTL.LIST, () => scrapeOngoingPage(page));

// The homepage has no pagination; ongoing pages are the freshest release list.
export const getLatest = (page = 1): Promise<ScrapedListResult> => getOngoing(page);

export const getCompleted = (page = 1): Promise<ScrapedListResult> =>
  cached(`completed:${page}`, TTL.LIST, () => scrapeCompletedPage(page));

export const getAnimeDirectory = (): Promise<ScrapedAnimeItem[]> =>
  cached('directory', TTL.DIRECTORY, scrapeAnimeDirectory);

export const getAnimeDetail = (endpoint: string): Promise<ScrapedAnimeItem | null> =>
  cached(`anime:${endpoint}`, TTL.DETAIL, () => scrapeAnimeDetail(endpoint));

const loadEpisodeDetail = async (endpoint: string): Promise<ScrapedEpisodeDetail | null> => {
  const episode = await scrapeEpisodePage(endpoint);
  if (!episode) return null;

  let anime: ScrapedAnimeItem | null = null;
  if (episode.parent_endpoint) {
    anime = await getAnimeDetail(episode.parent_endpoint).catch(() => null);
  }

  let prev_episode: string | null = null;
  let next_episode: string | null = null;
  let date = episode.date;

  if (anime?.episodes) {
    const index = anime.episodes.findIndex((item) => item.endpoint === endpoint);
    if (index >= 0) {
      date = anime.episodes[index].date ?? date;
      if (index > 0) prev_episode = anime.episodes[index - 1].endpoint;
      if (index < anime.episodes.length - 1) next_episode = anime.episodes[index + 1].endpoint;
    }
  }

  return {
    ...episode,
    anime_id: anime?.id ?? 0,
    date,
    anime: anime ? summarizeAnime(anime) : null,
    prev_episode,
    next_episode,
  };
};

export const getEpisodeDetail = (endpoint: string): Promise<ScrapedEpisodeDetail | null> =>
  cached(`episode:${endpoint}`, TTL.EPISODE, () => loadEpisodeDetail(endpoint));

export const getBatchDetail = (endpoint: string): Promise<ScrapedBatchDetail | null> =>
  cached(`batch:${endpoint}`, TTL.BATCH, async () => {
    const batch = await scrapeBatchPage(endpoint);
    if (!batch) return null;

    let anime: ScrapedAnimeItem | null = null;
    if (batch.parent_endpoint) {
      anime = await getAnimeDetail(batch.parent_endpoint).catch(() => null);
    }

    return {
      ...batch,
      anime_id: anime?.id ?? 0,
      anime: anime ? summarizeAnime(anime) : null,
    };
  });

export const getGenres = (): Promise<ScrapedGenre[]> =>
  cached('genres', TTL.GENRE, scrapeGenreList);

export const getGenreAnime = (name: string, page = 1): Promise<ScrapedListResult> =>
  cached(`genre:${name.toLowerCase()}:${page}`, TTL.LIST, () => scrapeGenreAnime(name, page));

export const getSchedule = async (refresh = false): Promise<ScrapedSchedule> => {
  if (refresh) invalidateCache('schedule');

  const schedule = await cached('schedule', TTL.SCHEDULE, scrapeSchedule);
  const hasItems = Object.values(schedule).some((items) => items.length > 0);

  if (!hasItems) {
    invalidateCache('schedule');
    throw new Error('Jadwal rilis tidak tersedia dari sumber');
  }

  return schedule;
};

export const getSearch = (query: string, limit = 50): Promise<ScrapedAnimeItem[]> =>
  cached(`search:${query.toLowerCase()}:${limit}`, TTL.SEARCH, () => searchAnime(query, limit));

export const syncAnime = async (endpoint: string) => {
  const data = await refreshCache(`anime:${endpoint}`, TTL.DETAIL, () => scrapeAnimeDetail(endpoint));

  if (data) {
    invalidateCache('ongoing:');
    invalidateCache('completed:');
    invalidateCache('schedule');
    invalidateCache('search:');
    invalidateCache('directory');
  }

  return data;
};

export const syncEpisode = async (endpoint: string) => {
  const data = await refreshCache(`episode:${endpoint}`, TTL.EPISODE, () => loadEpisodeDetail(endpoint));

  if (data?.parent_endpoint) {
    invalidateCache(`anime:${data.parent_endpoint}`);
  }

  return data;
};

export const ScraperService = {
  checkDomainStatus,
  getBaseUrl,
  setBaseUrl,
  normalizeThumbUrl,
  getOngoing,
  getLatest,
  getCompleted,
  getAnimeDirectory,
  getAnimeDetail,
  getEpisodeDetail,
  getBatchDetail,
  getGenres,
  getGenreAnime,
  getSchedule,
  getSearch,
  syncAnime,
  syncEpisode,
};

export {
  checkDomainStatus,
  getBaseUrl,
  setBaseUrl,
  normalizeThumbUrl,
};
