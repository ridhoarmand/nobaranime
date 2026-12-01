export interface ScrapedGenre {
  id: number;
  name: string;
  slug?: string;
}

export interface ScrapedEpisodeSummary {
  id: number;
  title: string;
  episode_number: number | null;
  endpoint: string;
  date: string | null;
}

export interface ScrapedBatchSummary {
  id: number;
  title: string;
  endpoint: string;
}

export interface ScrapedRecommendation {
  id: number;
  title: string;
  endpoint: string;
  thumb?: string | null;
}

export interface ScrapedAnimeItem {
  id: number;
  title: string;
  endpoint: string;
  japanese_title?: string | null;
  thumb?: string | null;
  status: 'Ongoing' | 'Completed';
  score?: number | null;
  producer?: string | null;
  type?: string | null;
  studio?: string | null;
  duration?: string | null;
  season?: string | null;
  release_date?: string | null;
  total_eps?: number | null;
  total_episodes?: number | null;
  available_eps?: number | null;
  broadcast_day?: string | null;
  synopsis?: string | null;
  last_episode_number?: number | null;
  last_episode_date?: string | null;
  last_episode_slug?: string | null;
  genres?: ScrapedGenre[];
  episodes?: ScrapedEpisodeSummary[];
  batches?: ScrapedBatchSummary[];
  recommendations?: ScrapedRecommendation[];
}

export interface ScrapedStream {
  id: number;
  provider: string;
  quality: string;
  url: string | null;
  direct_url: string | null;
  is_default: number;
}

export interface ScrapedDownload {
  provider: string;
  format: string;
  size: string | null;
  url: string;
}

export interface ScrapedEpisodeDetail {
  id: number;
  anime_id?: number;
  title: string;
  episode_number: number | null;
  endpoint: string;
  credit: string | null;
  encoder: string | null;
  date: string | null;
  parent_endpoint: string | null;
  anime?: ScrapedAnimeItem | null;
  streams: ScrapedStream[];
  downloads: Record<string, ScrapedDownload[]>;
  prev_episode: string | null;
  next_episode: string | null;
}

export interface ScrapedBatchDetail {
  id: number;
  anime_id?: number;
  title: string;
  endpoint: string;
  parent_endpoint?: string | null;
  download_links: Record<string, Array<{ title: string; url: string; size: string | null }>>;
  anime?: ScrapedAnimeItem | null;
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  [key: string]: unknown;
}

export interface ScrapedListResult {
  items: ScrapedAnimeItem[];
  meta: PaginationMeta;
}

export type ScrapedSchedule = Record<string, ScrapedAnimeItem[]>;
