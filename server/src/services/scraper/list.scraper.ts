import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import {
  cleanEndpoint,
  parseIndonesianDate,
  parseNumber,
  parsePagination,
  stableId,
} from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type { ScrapedAnimeItem, ScrapedListResult } from './types.js';

const parseDetpostCards = ($: any, status: 'Ongoing' | 'Completed'): ScrapedAnimeItem[] => {
  const cards = $('.rapi ul li, .venz ul li, .rseries ul li').toArray();
  const seen = new Set<string>();
  const items: ScrapedAnimeItem[] = [];

  for (const el of cards) {
    const href =
      $(el).find('.thumb > a').attr('href') ||
      $(el).find('h2 a').attr('href') ||
      $(el).find('a[href*="/anime/"]').first().attr('href') ||
      '';
    const endpoint = cleanEndpoint(href);
    if (!endpoint || seen.has(endpoint)) continue;
    seen.add(endpoint);

    const title = $(el).find('h2, .jdlflm').text().trim();
    if (!title) continue;

    const thumb = $(el).find('img').attr('src') || null;
    const epz = $(el).find('.epz').text().trim();
    const newnime = $(el).find('.newnime').text().trim();
    const epztipe = $(el).find('.epztipe').text().trim();
    const available = parseNumber(epz);
    const date = parseIndonesianDate(newnime);
    const isCompleted = status === 'Completed';
    const score = isCompleted ? parseFloat(epztipe) : null;

    items.push({
      id: stableId(endpoint),
      title,
      thumb,
      endpoint,
      status,
      available_eps: available ?? 0,
      total_eps: isCompleted ? available : null,
      total_episodes: isCompleted ? available : null,
      score: score !== null && !isNaN(score) ? score : null,
      release_date: isCompleted ? date : null,
      last_episode_number: isCompleted ? null : available,
      last_episode_date: date,
      last_episode_slug: null,
      broadcast_day: isCompleted ? null : epztipe || null,
    });
  }

  return items;
};

const scrapeListPage = async (path: string, page: number, status: 'Ongoing' | 'Completed'): Promise<ScrapedListResult> => {
  const baseUrl = getBaseUrl();
  const url = page === 1 ? `${baseUrl}${path}` : `${baseUrl}${path}page/${page}/`;
  const response: any = await liveFetch(url);

  if (response.status !== 200) {
    throw new Error(`Gagal mengambil halaman ${status.toLowerCase()} (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const items = parseDetpostCards($, status);
  return { items, meta: parsePagination($, page, items.length) };
};

export const scrapeOngoingPage = (page = 1) => scrapeListPage('/ongoing-anime/', page, 'Ongoing');

export const scrapeCompletedPage = (page = 1) => scrapeListPage('/complete-anime/', page, 'Completed');

export const scrapeAnimeDirectory = async (): Promise<ScrapedAnimeItem[]> => {
  const baseUrl = getBaseUrl();
  const response: any = await liveFetch(`${baseUrl}/anime-list/`);

  if (response.status !== 200) {
    throw new Error(`Gagal mengambil direktori anime (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const seen = new Set<string>();
  const items: ScrapedAnimeItem[] = [];

  $('a[href*="/anime/"]').each((_: number, el: any) => {
    const href = $(el).attr('href') || '';
    const endpoint = cleanEndpoint(href);
    const title = $(el).text().trim();
    if (!endpoint || !title || endpoint.includes('anime-list') || seen.has(endpoint)) return;

    seen.add(endpoint);
    items.push({
      id: stableId(endpoint),
      title,
      thumb: null,
      endpoint,
      status: 'Completed',
      available_eps: 0,
      total_eps: null,
      total_episodes: null,
    });
  });

  return items.sort((a, b) => a.title.localeCompare(b.title));
};
