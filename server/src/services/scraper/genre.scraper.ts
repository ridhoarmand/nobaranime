import * as cheerio from 'cheerio';
import { cached, TTL } from '../../lib/cache.js';
import { liveFetch } from '../../lib/request.js';
import {
  cleanEndpoint,
  parseNumber,
  parsePagination,
  slugify,
  stableId,
} from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type { ScrapedAnimeItem, ScrapedGenre, ScrapedListResult } from './types.js';

export const scrapeGenreList = async (): Promise<ScrapedGenre[]> => {
  const baseUrl = getBaseUrl();
  const response: any = await liveFetch(`${baseUrl}/genre-list/`);

  if (response.status !== 200) {
    throw new Error(`Gagal mengambil daftar genre (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const seen = new Set<string>();
  const genres: ScrapedGenre[] = [];

  $('a[href*="/genres/"]').each((_: number, el: any) => {
    const href = $(el).attr('href') || '';
    const slugMatch = href.match(/\/genres\/([^\/?#]+)/i);
    const name = $(el).text().trim();
    if (!slugMatch || !name) return;

    const slug = slugMatch[1];
    if (seen.has(slug)) return;
    seen.add(slug);
    genres.push({ id: stableId(`genre:${slug}`), name, slug });
  });

  return genres.sort((a, b) => a.name.localeCompare(b.name));
};

export const scrapeGenreAnime = async (nameOrSlug: string, page = 1): Promise<ScrapedListResult> => {
  const baseUrl = getBaseUrl();
  const genres = await cached('genres', TTL.GENRE, scrapeGenreList);
  const normalized = nameOrSlug.toLowerCase().trim();
  const genre =
    genres.find((item) => item.name.toLowerCase() === normalized) ||
    genres.find((item) => item.slug === normalized) ||
    genres.find((item) => item.name.toLowerCase().replace(/\s+/g, '-') === normalized);

  const slug = genre?.slug || slugify(nameOrSlug);
  const url = page === 1 ? `${baseUrl}/genres/${slug}/` : `${baseUrl}/genres/${slug}/page/${page}/`;
  const response: any = await liveFetch(url);

  if (response.status !== 200) {
    throw new Error(`Gagal mengambil genre "${nameOrSlug}" (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const items: ScrapedAnimeItem[] = [];
  const seen = new Set<string>();

  $('.col-anime').each((_: number, el: any) => {
    const aTag = $(el).find('.col-anime-title a').first();
    const endpoint = cleanEndpoint(aTag.attr('href'));
    const title = aTag.text().trim();
    if (!endpoint || !title || seen.has(endpoint)) return;
    seen.add(endpoint);

    const available = parseNumber($(el).find('.col-anime-eps').text().trim());
    const score = parseFloat($(el).find('.col-anime-rating').text().trim());
    const genreNames = $(el)
      .find('.col-anime-genre a')
      .toArray()
      .map((g: any) => $(g).text().trim())
      .filter(Boolean);

    items.push({
      id: stableId(endpoint),
      title,
      thumb: $(el).find('.col-anime-cover img').attr('src') || null,
      endpoint,
      status: 'Completed',
      score: isNaN(score) ? null : score,
      studio: $(el).find('.col-anime-studio').text().trim() || null,
      season: $(el).find('.col-anime-date').text().trim() || null,
      available_eps: available ?? 0,
      total_eps: available,
      total_episodes: available,
      genres: genreNames.map((name) => ({ id: stableId(`genre:${name.toLowerCase()}`), name })),
    });
  });

  return {
    items,
    meta: {
      ...parsePagination($, page, items.length, 15),
      genre: genre?.name || nameOrSlug,
    },
  };
};
