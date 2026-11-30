import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import {
  cleanEndpoint,
  parseEpisodeNumber,
  parseIndonesianDate,
  parseNumber,
  stableId,
} from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type {
  ScrapedAnimeItem,
  ScrapedBatchSummary,
  ScrapedEpisodeSummary,
  ScrapedGenre,
  ScrapedRecommendation,
} from './types.js';

export const scrapeAnimeDetail = async (endpointStr: string): Promise<ScrapedAnimeItem | null> => {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/anime/${endpointStr}/`;

  try {
    const response: any = await liveFetch(url);
    if (!response || response.status === false) {
      throw new Error(`Gagal mengambil detail anime "${endpointStr}": ${response?.message || 'network error'}`);
    }
    if (response.status === 404) return null;
    if (response.status !== 200) {
      throw new Error(`Gagal mengambil detail anime "${endpointStr}" (HTTP ${response.status})`);
    }

    const $ = cheerio.load(response.data);
    const pageTitle = $('title').text() || '';
    const isCloudflare =
      pageTitle.includes('One moment, please') ||
      pageTitle.includes('Just a moment...') ||
      pageTitle.includes('Attention Required!');
    const infoElement = $('.fotoanime');
    const episodeElement = $('.episodelist');
    const hasAnimeInfo = infoElement.length > 0 || $('.infozin, .infozings').length > 0;
    const hasEpisodeList = episodeElement.length > 0;

    if (isCloudflare) {
      throw new Error(`Cloudflare challenge saat mengambil detail anime "${endpointStr}"`);
    }
    if (!hasAnimeInfo && !hasEpisodeList) {
      console.error(`[Scraper Guard] Response for "${endpointStr}" is not a valid anime detail page.`);
      return null;
    }

    const thumb = infoElement.find('img').attr('src') || null;

    const synopsisParts: string[] = [];
    infoElement.find('.sinopc > p, .sinopc, .sinop p, .sinopsis p').each((_: number, el: any) => {
      const text = $(el).text().trim();
      if (text && !synopsisParts.includes(text)) synopsisParts.push(text);
    });

    const details: Record<string, string> = {};
    let broadcast_day: string | null = null;

    $('.infozingle > p, .infozin > p, .infozings > p, .infozingle p, .infozin p, .infozings p').each((_: number, el: any) => {
      const text = $(el).text();
      const [key, ...valueParts] = text.split(':');
      if (!key || valueParts.length === 0) return;
      const value = valueParts.join(':').trim();
      details[key.trim().toLowerCase()] = value;

      if (key.toLowerCase().includes('jadwal') || key.toLowerCase().includes('tayang')) {
        const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu', 'Random'];
        for (const day of days) {
          if (value.toLowerCase().includes(day.toLowerCase())) {
            broadcast_day = day;
            break;
          }
        }
      }
    });

    const title =
      details['judul'] ||
      $('.jdlrx > h1').text().trim() ||
      $('.jdlnd').text().trim() ||
      endpointStr.replace(/-/g, ' ');

    const rawStatus = (details['status'] || '').toLowerCase();
    let status: 'Ongoing' | 'Completed' = 'Completed';
    if (rawStatus.includes('ongoing') || rawStatus.includes('berjalan')) status = 'Ongoing';
    else if (rawStatus.includes('completed') || rawStatus.includes('tamat') || rawStatus.includes('selesai')) status = 'Completed';

    const genres: ScrapedGenre[] = [];
    if (details['genre'] && details['genre'] !== 'Unknown') {
      for (const rawName of details['genre'].split(',')) {
        const name = rawName.trim();
        if (!name) continue;
        genres.push({ id: stableId(`genre:${name.toLowerCase()}`), name });
      }
    }

    const episodes: ScrapedEpisodeSummary[] = [];
    const batches: ScrapedBatchSummary[] = [];
    const seenEpisodes = new Set<string>();
    const seenBatches = new Set<string>();

    episodeElement.find('li').each((_: number, el: any) => {
      const aTag = $(el).find('span > a').length > 0 ? $(el).find('span > a') : $(el).find('a').first();
      const episodeTitle = aTag.text().trim();
      const href = aTag.attr('href') || '';
      const episodeEndpoint = cleanEndpoint(href);
      if (!episodeEndpoint) return;

      const isBatch = href.includes('/batch/') || href.includes('/lengkap/') || episodeEndpoint.includes('batch') || episodeEndpoint.includes('lengkap');
      if (isBatch) {
        if (seenBatches.has(episodeEndpoint)) return;
        seenBatches.add(episodeEndpoint);
        batches.push({ id: stableId(episodeEndpoint), title: episodeTitle, endpoint: episodeEndpoint });
        return;
      }

      if (seenEpisodes.has(episodeEndpoint)) return;
      seenEpisodes.add(episodeEndpoint);
      episodes.push({
        id: stableId(episodeEndpoint),
        title: episodeTitle,
        episode_number: parseEpisodeNumber(episodeTitle, episodeEndpoint),
        endpoint: episodeEndpoint,
        date: parseIndonesianDate($(el).find('.zeebr, .newep').text().trim()),
      });
    });

    episodes.sort((a, b) => (a.episode_number ?? 0) - (b.episode_number ?? 0));

    const recommendations: ScrapedRecommendation[] = [];
    const seenRecommendations = new Set<string>();

    $('.isi-recommend-anime-series .isi-konten, .relat .isi-konten, .isi-anime-terkait .isi-konten, .isi-konten').each((_: number, el: any) => {
      const aTag = $(el).find('.judul-anime a, a[href*="/anime/"]').first();
      const recEndpoint = cleanEndpoint(aTag.attr('href'));
      const recTitle = aTag.text().trim() || $(el).find('.judul-anime').text().trim();
      const recThumb = $(el).find('img').attr('src') || null;

      if (!recEndpoint || !recTitle || recEndpoint === endpointStr || seenRecommendations.has(recEndpoint)) return;
      seenRecommendations.add(recEndpoint);
      recommendations.push({ id: stableId(recEndpoint), title: recTitle, endpoint: recEndpoint, thumb: recThumb });
    });

    const lastEpisodeTitle = episodes.length > 0 ? episodes[episodes.length - 1].title : '';
    if (/\((end|tamat|selesai)\)/i.test(lastEpisodeTitle)) status = 'Completed';

    const totalEpisodeText = details['total episode'];
    const total_eps = totalEpisodeText ? parseNumber(totalEpisodeText) : episodes.length || null;
    const score = parseFloat(details['skor']);

    return {
      id: stableId(endpointStr),
      title,
      japanese_title: details['japanese'] || null,
      thumb,
      endpoint: endpointStr,
      status,
      score: isNaN(score) ? null : score,
      producer: details['produser'] || null,
      type: details['tipe'] || null,
      studio: details['studio'] || null,
      duration: details['durasi'] || null,
      season: details['musim'] || details['season'] || details['musim tayang'] || null,
      release_date: parseIndonesianDate(details['tanggal rilis']),
      total_eps,
      total_episodes: total_eps,
      available_eps: episodes.length,
      broadcast_day,
      synopsis: synopsisParts.join('\n') || null,
      last_episode_number: episodes.length > 0 ? episodes[episodes.length - 1].episode_number : null,
      last_episode_date: episodes.length > 0 ? episodes[episodes.length - 1].date : null,
      last_episode_slug: episodes.length > 0 ? episodes[episodes.length - 1].endpoint : null,
      genres,
      episodes,
      batches,
      recommendations,
    };
  } catch (error: any) {
    console.error(`Error scraping anime detail (${endpointStr}):`, error.message);
    throw error;
  }
};
