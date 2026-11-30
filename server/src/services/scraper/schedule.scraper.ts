import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import { cleanEndpoint, stableId } from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type { ScrapedAnimeItem, ScrapedSchedule } from './types.js';

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu', 'Random'];

export const scrapeSchedule = async (): Promise<ScrapedSchedule> => {
  const baseUrl = getBaseUrl();
  const response: any = await liveFetch(`${baseUrl}/jadwal-rilis/`);

  if (response.status !== 200) {
    throw new Error(`Gagal mengambil jadwal rilis (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const schedule: ScrapedSchedule = {};
  for (const day of DAYS) schedule[day] = [];

  $('h2').each((_: number, header: any) => {
    let day = $(header).text().trim();
    if (/random/i.test(day)) day = 'Random';
    if (!DAYS.includes(day)) return;

    const list = $(header).nextAll('ul').first();
    list.find('li a').each((_: number, link: any) => {
      const title = $(link).text().trim();
      const endpoint = cleanEndpoint($(link).attr('href'));
      if (!title || !endpoint) return;

      const item: ScrapedAnimeItem = {
        id: stableId(endpoint),
        title,
        endpoint,
        thumb: null,
        status: 'Ongoing',
        available_eps: 0,
        total_eps: null,
        total_episodes: null,
        broadcast_day: day,
      };

      if (!schedule[day].some((existing) => existing.endpoint === endpoint)) {
        schedule[day].push(item);
      }
    });
  });

  return schedule;
};
