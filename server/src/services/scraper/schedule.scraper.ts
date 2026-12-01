import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import { cleanEndpoint, stableId } from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import { scrapeOngoingPage } from './list.scraper.js';
import type { ScrapedAnimeItem, ScrapedSchedule } from './types.js';

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu', 'Random'];
const DAY_BY_LOWER = new Map(DAYS.map((day) => [day.toLowerCase(), day]));
const MAX_ENRICH_PAGES = 8;
const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_AFTER_DAYS = 21;

const createEmptySchedule = (): ScrapedSchedule =>
  Object.fromEntries(DAYS.map((day) => [day, []])) as ScrapedSchedule;

const normalizeDay = (raw: string): string | null => {
  const cleaned = raw.replace(/[^a-zA-Z]/g, '').toLowerCase();
  if (!cleaned) return null;
  if (cleaned.includes('random')) return 'Random';
  return DAY_BY_LOWER.get(cleaned) ?? null;
};

const countItems = (schedule: ScrapedSchedule): number =>
  Object.values(schedule).reduce((total, items) => total + items.length, 0);

const parseReleaseDate = (value?: string | null): number | null => {
  if (!value) return null;

  const parts = value.split(' ')[0].match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timestamp = parts
    ? Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : Date.parse(value);

  return Number.isNaN(timestamp) ? null : timestamp;
};

const isStaleEntry = (item: ScrapedAnimeItem): boolean => {
  const timestamp = parseReleaseDate(item.last_episode_date);
  if (timestamp === null) return false;

  return Date.now() - timestamp > STALE_AFTER_DAYS * DAY_MS;
};

// Otakudesu keeps finished anime in its weekly list. Drop entries that have
// not released an episode for three weeks so the schedule stays current.
const removeStaleEntries = (schedule: ScrapedSchedule): ScrapedSchedule => {
  for (const day of DAYS) {
    schedule[day] = schedule[day].filter((item) => !isStaleEntry(item));
  }

  return schedule;
};

const createScheduleItem = (title: string, endpoint: string, day: string): ScrapedAnimeItem => ({
  id: stableId(endpoint),
  title,
  endpoint,
  thumb: null,
  status: 'Ongoing',
  available_eps: 0,
  total_eps: null,
  total_episodes: null,
  broadcast_day: day,
});

const addScheduleItem = (schedule: ScrapedSchedule, day: string, title: string, href: string | undefined) => {
  const endpoint = cleanEndpoint(href);
  if (!title || !endpoint) return;
  if (schedule[day].some((item) => item.endpoint === endpoint)) return;
  schedule[day].push(createScheduleItem(title, endpoint, day));
};

const parseSchedulePage = (html: string): ScrapedSchedule => {
  const $ = cheerio.load(html);
  const schedule = createEmptySchedule();

  $('.kglist321').each((_: number, block: any) => {
    const day = normalizeDay($(block).find('h2').first().text());
    if (!day) return;

    $(block).find('ul li a').each((_: number, link: any) => {
      addScheduleItem(schedule, day, $(link).text().trim(), $(link).attr('href'));
    });
  });

  if (countItems(schedule) === 0) {
    // Fallback for the older markup where every day heading is followed by a list.
    $('h2').each((_: number, header: any) => {
      const day = normalizeDay($(header).text());
      if (!day) return;

      $(header).nextAll('ul').first().find('li a').each((_: number, link: any) => {
        addScheduleItem(schedule, day, $(link).text().trim(), $(link).attr('href'));
      });
    });
  }

  return schedule;
};

const collectOngoing = async (): Promise<Map<string, ScrapedAnimeItem>> => {
  const byEndpoint = new Map<string, ScrapedAnimeItem>();

  try {
    const firstPage = await scrapeOngoingPage(1);
    for (const item of firstPage.items) byEndpoint.set(item.endpoint, item);

    const totalPages = Math.min(firstPage.meta.total_pages || 1, MAX_ENRICH_PAGES);
    if (totalPages > 1) {
      const pages = Array.from({ length: totalPages - 1 }, (_, index) => index + 2);
      const results = await Promise.allSettled(pages.map((page) => scrapeOngoingPage(page)));

      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        for (const item of result.value.items) byEndpoint.set(item.endpoint, item);
      }
    }
  } catch (error: any) {
    console.warn('[Schedule] Gagal melengkapi data jadwal dari daftar ongoing:', error?.message || error);
  }

  return byEndpoint;
};

const enrichSchedule = (schedule: ScrapedSchedule, byEndpoint: Map<string, ScrapedAnimeItem>) => {
  for (const day of DAYS) {
    schedule[day] = schedule[day]
      .map((item) => {
        const match = byEndpoint.get(item.endpoint);
        if (!match) return item;

        return {
          ...item,
          thumb: match.thumb ?? null,
          status: match.status,
          score: match.score ?? null,
          type: match.type ?? null,
          available_eps: match.available_eps ?? item.available_eps,
          total_eps: match.total_eps ?? null,
          total_episodes: match.total_episodes ?? match.total_eps ?? null,
          last_episode_number: match.last_episode_number ?? null,
          last_episode_date: match.last_episode_date ?? null,
          last_episode_slug: match.last_episode_slug ?? null,
          broadcast_day: day,
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }
};

const buildFallbackSchedule = (byEndpoint: Map<string, ScrapedAnimeItem>): ScrapedSchedule => {
  const schedule = createEmptySchedule();

  for (const item of byEndpoint.values()) {
    const day = normalizeDay(item.broadcast_day || '') ?? 'Random';
    schedule[day].push({ ...item, broadcast_day: day });
  }

  for (const day of DAYS) {
    schedule[day].sort((a, b) => a.title.localeCompare(b.title));
  }

  return schedule;
};

export const scrapeSchedule = async (): Promise<ScrapedSchedule> => {
  const baseUrl = getBaseUrl();
  let schedule = createEmptySchedule();

  try {
    const response: any = await liveFetch(`${baseUrl}/jadwal-rilis/`, { maxRetries: 1 });

    if (response.status === 200 && typeof response.data === 'string') {
      schedule = parseSchedulePage(response.data);
    } else {
      console.warn(`[Schedule] Halaman jadwal tidak tersedia (HTTP ${response.status || 'error'}).`);
    }
  } catch (error: any) {
    console.warn('[Schedule] Gagal mengambil halaman jadwal:', error?.message || error);
  }

  const byEndpoint = await collectOngoing();

  if (countItems(schedule) > 0) {
    enrichSchedule(schedule, byEndpoint);
    removeStaleEntries(schedule);

    if (countItems(schedule) > 0) return schedule;
  }

  const fallback = removeStaleEntries(buildFallbackSchedule(byEndpoint));
  if (countItems(fallback) > 0) {
    console.warn('[Schedule] Memakai jadwal fallback dari daftar ongoing.');
    return fallback;
  }

  throw new Error('Jadwal rilis kosong dan data ongoing tidak tersedia');
};
