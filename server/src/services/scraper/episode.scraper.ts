import * as cheerio from 'cheerio';
import { liveFetch } from '../../lib/request.js';
import {
  cleanEndpoint,
  extractSize,
  parseEpisodeNumber,
  stableId,
} from '../../lib/helpers.js';
import { getBaseUrl } from './domain.service.js';
import type {
  ScrapedBatchDetail,
  ScrapedDownload,
  ScrapedEpisodeDetail,
  ScrapedStream,
} from './types.js';

const MIRROR_ACTION = '2a3505c93b0035d3f455df82bf976b84';
const NONCE_ACTION = 'aa1208d27f29ca340c92c66d1926f13f';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIRROR_CONCURRENCY = 5;
const AJAX_TIMEOUT_MS = 3000;
const DIRECT_VIDEO_TIMEOUT_MS = 4000;
const DIRECT_VIDEO_HOSTS = ['desustream.net', 'desustream.info', 'desustream.me', 'desustream.com'];
const DIRECT_VIDEO_PATTERNS = [
  /<video[^>]+src=["']([^"']+)["']/gi,
  /<source[^>]+src=["']([^"']+)["']/gi,
  /\bfile\s*:\s*["']([^"']+)["']/gi,
  /\b(?:videoUrl|video_url|videoURL)\s*[=:]\s*["']([^"']+)["']/gi,
];

const normalizeEmbeddedUrl = (value: string): string => {
  const decoded = value
    .replace(/&amp;/g, '&')
    .replace(/&#0*38;/g, '&')
    .replace(/\\\//g, '/')
    .trim();

  return decoded.startsWith('//') ? `https:${decoded}` : decoded;
};

const extractDirectVideoUrl = (html: string): string | null => {
  const candidates: string[] = [];

  for (const pattern of DIRECT_VIDEO_PATTERNS) {
    for (const match of html.matchAll(pattern)) {
      candidates.push(match[1]);
    }
  }

  for (const raw of candidates) {
    const url = normalizeEmbeddedUrl(raw);
    if (!/^https?:\/\//i.test(url)) continue;
    if (!/\.(mp4|webm)(?:[?#]|$)/i.test(url) && !/videoplayback/i.test(url)) continue;
    return url;
  }

  return null;
};

const resolveDirectVideoUrl = async (embedUrl: string, referer: string): Promise<string | null> => {
  try {
    const hostname = new URL(embedUrl).hostname.toLowerCase();
    const isSupported = DIRECT_VIDEO_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`),
    );
    if (!isSupported) return null;

    const response = await fetch(embedUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Referer: referer,
      },
      signal: AbortSignal.timeout(DIRECT_VIDEO_TIMEOUT_MS),
    });

    if (!response.ok) return null;
    return extractDirectVideoUrl(await response.text());
  } catch {
    return null;
  }
};

const mapLimit = async <T>(items: T[], limit: number, fn: (item: T) => Promise<void>) => {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await fn(current);
    }
  });
  await Promise.all(workers);
};

export const scrapeEpisodePage = async (endpointStr: string): Promise<ScrapedEpisodeDetail | null> => {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/episode/${endpointStr}`;

  try {
    const response: any = await liveFetch(url);
    if (!response || response.status === false) {
      throw new Error(`Gagal mengambil episode "${endpointStr}": ${response?.message || 'network error'}`);
    }
    if (response.status === 404) return null;
    if (response.status !== 200) {
      throw new Error(`Gagal mengambil episode "${endpointStr}" (HTTP ${response.status})`);
    }

    const $ = cheerio.load(response.data);
    const pageTitle = $('title').text() || '';
    if (pageTitle.includes('One moment, please') || pageTitle.includes('Just a moment...') || pageTitle.includes('Attention Required!')) {
      throw new Error(`Cloudflare challenge saat mengambil episode "${endpointStr}"`);
    }

    let cookies = '';
    if (response.headers && typeof response.headers.get === 'function') {
      cookies = response.headers.get('set-cookie') || '';
    }

    const streams: ScrapedStream[] = [];
    const streamLink =
      $('#lightsVideo').find('#embed_holder').find('.responsive-embed-stream iframe, iframe').attr('src') ||
      $('#stream1 iframe, .responsive-embed-stream iframe, .stream-frame iframe, iframe').first().attr('src') ||
      '';

    if (streamLink) {
      streams.push({
        id: stableId(`default:${endpointStr}`),
        provider: 'Default',
        quality: 'Unknown',
        url: streamLink,
        direct_url: null,
        is_default: 1,
      });
    }

    const getNonce = async (): Promise<string> => {
      try {
        const params = new URLSearchParams();
        params.append('action', NONCE_ACTION);
        const res = await fetch(`${baseUrl}/wp-admin/admin-ajax.php`, {
          method: 'POST',
          headers: {
            'User-Agent': USER_AGENT,
            Referer: url,
            Origin: baseUrl,
            'X-Requested-With': 'XMLHttpRequest',
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            Cookie: cookies,
          },
          body: params,
          signal: AbortSignal.timeout(AJAX_TIMEOUT_MS),
        });
        if (!res.ok) return '';
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          return json.data || '';
        } catch {
          return '';
        }
      } catch {
        return '';
      }
    };

    const nonce = await getNonce();

    const processMirrorLink = async (a: any, quality: string) => {
      const provider = $(a).text().trim();
      const dataContent = $(a).attr('data-content') || null;
      let finalUrl = '';

      if (dataContent) {
        try {
          const decoded = Buffer.from(dataContent, 'base64').toString('utf-8');
          if (decoded.trim().startsWith('{')) {
            const payload = JSON.parse(decoded);
            try {
              const params = new URLSearchParams();
              params.append('id', payload.id);
              params.append('i', payload.i);
              params.append('q', payload.q);
              params.append('nonce', nonce);
              params.append('action', MIRROR_ACTION);

              const res = await fetch(`${baseUrl}/wp-admin/admin-ajax.php`, {
                method: 'POST',
                headers: {
                  'User-Agent': USER_AGENT,
                  Referer: url,
                  Origin: baseUrl,
                  'X-Requested-With': 'XMLHttpRequest',
                  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                  Cookie: cookies,
                  Accept: '*/*',
                  'Sec-Fetch-Dest': 'empty',
                  'Sec-Fetch-Mode': 'cors',
                  'Sec-Fetch-Site': 'same-origin',
                },
                body: params,
                signal: AbortSignal.timeout(AJAX_TIMEOUT_MS),
              });

              if (res.ok) {
                let responseData = await res.text();
                if (responseData && !responseData.includes('<iframe')) {
                  try {
                    responseData = Buffer.from(responseData, 'base64').toString('utf-8');
                  } catch {}
                }
                if (responseData && responseData.includes('<iframe')) {
                  const srcMatch = responseData.match(/src="([^"]+)"/);
                  if (srcMatch) finalUrl = srcMatch[1];
                }
              }
            } catch {}
          } else if (decoded.includes('<iframe')) {
            const srcMatch = decoded.match(/src="([^"]+)"/);
            if (srcMatch) finalUrl = srcMatch[1];
          } else {
            finalUrl = decoded;
          }
        } catch {}
      }

      if (provider) {
        streams.push({
          id: stableId(`${endpointStr}:${provider}:${quality}`),
          provider,
          quality,
          url: finalUrl && finalUrl !== '#' && !finalUrl.startsWith('javascript') ? finalUrl : null,
          direct_url: null,
          is_default: 0,
        });
      }
    };

    const mirrorTasks: Array<{ a: any; quality: string }> = [];
    const mirrorElements = $('.mirrorstream').find('ul');
    if (mirrorElements.length > 0) {
      for (let i = 0; i < mirrorElements.length; i++) {
        const ul = mirrorElements[i];
        const className = $(ul).attr('class') || '';
        let quality = 'Unknown';
        if (className.includes('m360p')) quality = '360p';
        else if (className.includes('m480p')) quality = '480p';
        else if (className.includes('m720p')) quality = '720p';
        else if (className.includes('m1080p')) quality = '1080p';

        for (const a of $(ul).find('li a').toArray()) {
          mirrorTasks.push({ a, quality });
        }
      }
    } else {
      for (const a of $('.mirrorstream').find('a').toArray()) {
        mirrorTasks.push({ a, quality: 'Unknown' });
      }
    }

    await mapLimit(mirrorTasks, MIRROR_CONCURRENCY, ({ a, quality }) => processMirrorLink(a, quality));

    const directCache = new Map<string, Promise<string | null>>();
    await mapLimit(streams, MIRROR_CONCURRENCY, async (stream) => {
      if (!stream.url) return;

      const absoluteUrl = stream.url.startsWith('//') ? `https:${stream.url}` : stream.url;
      if (!/^https?:\/\//i.test(absoluteUrl)) return;

      if (!directCache.has(absoluteUrl)) {
        directCache.set(absoluteUrl, resolveDirectVideoUrl(absoluteUrl, `${baseUrl}/`));
      }

      stream.direct_url = await directCache.get(absoluteUrl)!;
    });

    let epCredit: string | null = null;
    let epEncoder: string | null = null;
    const infoTexts = $('.infoepisode p, .info-eps p, .infozingle p, .kategoz p, .info p')
      .toArray()
      .map((el: any) => $(el).text());

    for (const text of infoTexts) {
      const [key, ...valueParts] = text.split(':');
      if (!key || valueParts.length === 0) continue;
      const value = valueParts.join(':').trim();
      if (key.toLowerCase().includes('credit') || key.toLowerCase().includes('fansub')) {
        epCredit = value.slice(0, 100);
      } else if (key.toLowerCase().includes('encoder')) {
        epEncoder = value.slice(0, 100);
      }
    }

    const downloads: Record<string, ScrapedDownload[]> = {};
    $('.download ul li, .download-eps ul li, .moredl ul li').each((_: number, li: any) => {
      const lineText = $(li).text();
      const size = extractSize(lineText);
      const rawResolution = $(li).find('strong').text().trim();
      if (!rawResolution) return;

      const parts = rawResolution.split(/\s+/);
      let format = '';
      let resolution = rawResolution;
      if (parts.length >= 2) {
        format = parts[0];
        resolution = parts.slice(1).join(' ');
      }

      $(li)
        .find('a')
        .each((_: number, link: any) => {
          const provider = $(link).text().trim();
          const downloadUrl = $(link).attr('href');
          if (!provider || !downloadUrl) return;
          if (!downloads[resolution]) downloads[resolution] = [];
          downloads[resolution].push({ provider, format, size, url: downloadUrl });
        });
    });

    if (streams.length === 0 && Object.keys(downloads).length === 0) {
      console.warn(`[Episode] "${endpointStr}" tidak punya stream/download, dianggap gagal.`);
      return null;
    }

    const title = $('.venutama > h1').text().trim() || endpointStr;
    const parentHref =
      $('.flir a[href*="/anime/"]').first().attr('href') ||
      $('.theseries a').first().attr('href') ||
      $('a[href*="/anime/"]').first().attr('href') ||
      '';

    return {
      id: stableId(endpointStr),
      title,
      episode_number: parseEpisodeNumber(title, endpointStr),
      endpoint: endpointStr,
      credit: epCredit,
      encoder: epEncoder,
      date: null,
      parent_endpoint: cleanEndpoint(parentHref) || null,
      streams,
      downloads,
      prev_episode: null,
      next_episode: null,
    };
  } catch (error: any) {
    console.error(`Error scraping episode (${endpointStr}):`, error.message);
    throw error;
  }
};

export const scrapeBatchPage = async (endpointStr: string): Promise<ScrapedBatchDetail | null> => {
  const baseUrl = getBaseUrl();

  try {
    const primaryUrl = endpointStr.includes('lengkap') ? `${baseUrl}/lengkap/${endpointStr}` : `${baseUrl}/batch/${endpointStr}`;
    let response: any = await liveFetch(primaryUrl);

    if (!response || response.status === false || response.status === 404) {
      const fallbackUrl = endpointStr.includes('lengkap') ? `${baseUrl}/batch/${endpointStr}` : `${baseUrl}/lengkap/${endpointStr}`;
      response = await liveFetch(fallbackUrl);
    }

    if (!response || response.status === false) {
      throw new Error(`Gagal mengambil batch "${endpointStr}": ${response?.message || 'network error'}`);
    }
    if (response.status === 404) return null;
    if (response.status !== 200) {
      throw new Error(`Gagal mengambil batch "${endpointStr}" (HTTP ${response.status})`);
    }

    const $ = cheerio.load(response.data);
    let title = $('.batchlink > h4').first().text().trim() || endpointStr;
    if (title.length > 255) title = `${title.substring(0, 252)}...`;

    const download_links: Record<string, Array<{ title: string; url: string; size: string | null }>> = {};

    $('.batchlink > ul > li').each((_: number, li: any) => {
      const lineText = $(li).text();
      const size = extractSize(lineText);
      const rawResolution = $(li).find('strong').text().trim();
      if (!rawResolution) return;

      const parts = rawResolution.split(/\s+/);
      let resolution = rawResolution;
      if (parts.length >= 2) resolution = parts.slice(1).join(' ');

      $(li)
        .find('a')
        .each((_: number, link: any) => {
          const provider = $(link).text().trim();
          const downloadUrl = $(link).attr('href');
          if (!provider || !downloadUrl) return;
          if (!download_links[resolution]) download_links[resolution] = [];
          download_links[resolution].push({ title: provider, url: downloadUrl, size });
        });
    });

    if (Object.keys(download_links).length === 0) {
      console.warn(`[Batch] "${endpointStr}" tidak punya link download, dianggap gagal.`);
      return null;
    }

    const parentHref =
      $('.theseries a').first().attr('href') ||
      $('.flir a[href*="/anime/"]').first().attr('href') ||
      $('a[href*="/anime/"]').first().attr('href') ||
      '';

    return {
      id: stableId(endpointStr),
      title,
      endpoint: endpointStr,
      parent_endpoint: cleanEndpoint(parentHref) || null,
      download_links,
    };
  } catch (error: any) {
    console.error(`Error scraping batch (${endpointStr}):`, error.message);
    throw error;
  }
};
