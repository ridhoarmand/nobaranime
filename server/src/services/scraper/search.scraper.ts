import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import { cleanEndpoint, stableId } from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type { ScrapedAnimeItem } from './types.js';

export const searchAnime = async (query: string, limit = 50): Promise<ScrapedAnimeItem[]> => {
  const baseUrl = getBaseUrl();
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const response: any = await liveFetch(`${baseUrl}/?s=${encodeURIComponent(cleanQuery)}&post_type=anime`);

  if (response.status !== 200) {
    throw new Error(`Gagal mencari anime "${cleanQuery}" (HTTP ${response.status || 'error'})`);
  }

  const $ = cheerio.load(response.data);
  const results: ScrapedAnimeItem[] = [];
  const seen = new Set<string>();

  $('.chivsrc li, ul.chivsrc > li, .page .chivsrc li').each((_: number, el: any) => {
    const aTag = $(el).find('h2 a').length > 0 ? $(el).find('h2 a') : $(el).find('a').first();
    const title = aTag.text().trim();
    const endpoint = cleanEndpoint(aTag.attr('href'));
    if (!title || !endpoint || seen.has(endpoint)) return;
    seen.add(endpoint);

    let status: 'Ongoing' | 'Completed' = 'Completed';
    let score: number | null = null;
    const genreNames: string[] = [];

    $(el).find('.set').each((_: number, setEl: any) => {
      const text = $(setEl).text().trim();
      const [key, ...valueParts] = text.split(':');
      if (!key || valueParts.length === 0) return;
      const value = valueParts.join(':').trim();

      if (key.toLowerCase().includes('status')) {
        status = value.toLowerCase().includes('ongoing') ? 'Ongoing' : 'Completed';
      } else if (key.toLowerCase().includes('rating') || key.toLowerCase().includes('skor')) {
        const parsed = parseFloat(value);
        if (!isNaN(parsed)) score = parsed;
      } else if (key.toLowerCase().includes('genre')) {
        $(setEl).find('a').each((_: number, genreEl: any) => {
          const name = $(genreEl).text().trim();
          if (name) genreNames.push(name);
        });
      }
    });

    results.push({
      id: stableId(endpoint),
      title,
      endpoint,
      thumb: $(el).find('img').attr('src') || null,
      status,
      score,
      genres: genreNames.map((name) => ({ id: stableId(`genre:${name.toLowerCase()}`), name })),
    });
  });

  return results.slice(0, Math.max(1, limit));
};
